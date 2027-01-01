import { settings } from '../core/settings';

/** Sounds that somebody has put into the folder `sfx` take the place of the ones that are made here. */
const FILES = import.meta.glob<string>('../../sfx/*.{mp3,m4a,ogg,wav}', { query: '?url', import: 'default', eager: true });
/** The address of such a file, by its name without an ending. */
export const ownSound = (name: string): string | undefined => Object.entries(FILES).find(([path]) => path.split('/').pop()!.replace(/\.\w+$/, '') === name)?.[1];

/** The silver lantern: glass and silver that are touched very softly, air, a flame that catches, and a hum for as long as it burns. */
export class Chime {
  /** How often it was heard, for the tests. */
  played = 0;
  private hum: { gain: GainNode; stop: () => void } | null = null;
  private element: HTMLAudioElement | null = null;
  constructor(private readonly context: () => AudioContext | null) {}

  light(): void {
    this.out(0.1);
    this.played++;
    const c = this.context();
    const loud = settings.master * settings.effects;
    if (!c || c.state !== 'running' || loud <= 0) return;
    const file = ownSound('lantern');
    if (file) {
      this.element = new Audio(file);
      this.element.volume = Math.min(1, loud);
      void this.element.play().catch(() => undefined);
      return;
    }
    const now = c.currentTime + 0.03;
    const out = c.createGain();
    out.gain.value = loud * 0.3;
    // A little of it comes back from far away
    const echo = c.createDelay(1);
    echo.delayTime.value = 0.27;
    const back = c.createGain();
    back.gain.value = 0.34;
    const dull = c.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 3200;
    out.connect(c.destination);
    out.connect(echo).connect(dull).connect(back).connect(echo);
    back.connect(c.destination);
    // Bells of glass: one tone and its crooked overtones
    for (const [at, hz, k] of [[0, 1174.7, 0.5], [0.11, 1760, 0.34], [0.26, 2349.3, 0.22], [0.5, 1568, 0.2]] as const) {
      for (const [part, share, long] of [[1, 1, 2.3], [2.76, 0.28, 1.1], [5.4, 0.1, 0.5]] as const) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.frequency.value = hz * part;
        o.detune.value = Math.random() * 8 - 4;
        g.gain.setValueAtTime(0.0001, now + at);
        g.gain.exponentialRampToValueAtTime(k * share, now + at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + at + long);
        o.connect(g).connect(out);
        o.start(now + at);
        o.stop(now + at + long + 0.05);
      }
    }
    // Air, high and thin; and then the flame catches
    const n = Math.round(c.sampleRate * 1.8);
    const noise = c.createBuffer(1, n, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const air = (type: BiquadFilterType, from: number, to: number, at: number, long: number, k: number, q: number): void => {
      const s = c.createBufferSource();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      s.buffer = noise;
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(from, now + at);
      f.frequency.exponentialRampToValueAtTime(to, now + at + long);
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(k, now + at + long * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + long);
      s.connect(f).connect(g).connect(out);
      s.start(now + at);
      s.stop(now + at + long + 0.02);
    };
    air('bandpass', 5200, 8800, 0, 1.7, 0.07, 1.6);
    air('lowpass', 240, 900, 0.34, 0.62, 0.42, 0.7);
    // The hum of a flame that does not want to be noticed
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(loud * 0.05, now + 1.2);
    gain.connect(c.destination);
    const low = [[146.8, 1], [220.4, 0.5], [293.2, 0.2]].map(([hz, k]) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = hz!;
      g.gain.value = k!;
      o.connect(g).connect(gain);
      o.start(now);
      return o;
    });
    this.hum = { gain, stop: () => low.forEach((o) => o.stop()) };
  }
  /** The light goes, and its hum with it. */
  out(seconds = 0.5): void {
    const c = this.context();
    const { hum, element } = this;
    this.hum = this.element = null;
    if (element) setTimeout(() => element.pause(), 1500);
    if (!hum || !c) return;
    hum.gain.gain.cancelScheduledValues(c.currentTime);
    hum.gain.gain.setTargetAtTime(0, c.currentTime, seconds / 3);
    setTimeout(hum.stop, seconds * 1000 + 400);
  }
}
