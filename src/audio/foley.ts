import { settings } from '../core/settings';
import { ownSound } from './chime';

/** What is under somebody's feet. */
export type Ground = 'stone' | 'grass' | 'wood' | 'sand' | 'snow' | 'water' | 'earth';
export type Noise = 'sing' | 'step' | 'swing' | 'heavy' | 'hit' | 'crit' | 'hurt' | 'block' | 'parry' | 'roll' | 'bow' | 'bolt' | 'fire' | 'blast' | 'death' | 'coin' | 'pickup' | 'potion' | 'level' | 'quest' | 'door' | 'heal' | 'stomp' | 'splash' | 'chop' | 'mine' | 'pluck' | 'reel' | 'craft' | 'spell' | 'growl' | 'crumble' | 'danger';

/** How each ground answers to a foot: the height of the noise, how long it lasts, how loud, and a low thud below it. */
const FEET: Record<Ground, { hz: number; q: number; long: number; loud: number; low: number }> = {
  stone: { hz: 1900, q: 0.9, long: 0.045, loud: 0.5, low: 0.34 },
  wood: { hz: 720, q: 1.6, long: 0.07, loud: 0.6, low: 0.62 },
  earth: { hz: 620, q: 0.8, long: 0.06, loud: 0.5, low: 0.4 },
  grass: { hz: 3100, q: 0.5, long: 0.1, loud: 0.3, low: 0.2 },
  sand: { hz: 2300, q: 0.4, long: 0.13, loud: 0.34, low: 0.16 },
  snow: { hz: 1500, q: 0.9, long: 0.15, loud: 0.46, low: 0.14 },
  water: { hz: 950, q: 0.7, long: 0.17, loud: 0.5, low: 0.12 },
};
/** The shortest time between two of the same kind, in seconds, so that a crowd does not turn into one long noise. */
const GAP: Partial<Record<Noise, number>> = { hit: 0.05, swing: 0.05, death: 0.09, blast: 0.08, coin: 0.05, step: 0.12, block: 0.05, growl: 1.1, bow: 0.05, stomp: 0.12, splash: 0.15 };

/** Every sound of hands, feet and steel. All of it is made here, from noise and a few tones; a file in `sfx` with the same name takes its place. */
export class Foley {
  /** How often each was heard, for the tests. */
  readonly played: Partial<Record<Noise, number>> = {};
  private readonly last = new Map<Noise, number>();
  private noise: AudioBuffer | null = null;
  private out: DynamicsCompressorNode | null = null;
  private made: AudioContext | null = null;
  private voices = 0;
  constructor(private readonly context: () => AudioContext | null) {}

  /** `far` is the distance in metres from the hero, `side` from -1 (left) to 1, `power` how hard. */
  play(id: Noise, far = 0, side = 0, power = 1, ground: Ground = 'stone'): void {
    const c = this.context();
    const near = Math.max(0, 1 - far / 15) ** 1.6;
    const loud = settings.master * settings.effects * near;
    if (!c || c.state !== 'running' || loud <= 0.015) return;
    const now = c.currentTime;
    if (now - (this.last.get(id) ?? -9) < (GAP[id] ?? 0.03) || this.voices > 34) return;
    this.last.set(id, now);
    this.played[id] = (this.played[id] ?? 0) + 1;
    if (this.made !== c) this.build(c);
    const pan = c.createStereoPanner();
    pan.pan.value = Math.max(-0.8, Math.min(0.8, side));
    const g = c.createGain();
    g.gain.value = loud * 0.55;
    g.connect(pan).connect(this.out!);
    const own = ownSound(id);
    if (own) {
      const a = new Audio(own);
      a.volume = Math.min(1, loud);
      void a.play().catch(() => undefined);
      return;
    }
    this.make(id, c, g, power, ground);
  }

  private build(c: AudioContext): void {
    this.made = c;
    const n = Math.round(c.sampleRate * 1.2);
    this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.out = c.createDynamicsCompressor();
    this.out.threshold.value = -16;
    this.out.ratio.value = 5;
    this.out.connect(c.destination);
  }

  private make(id: Noise, c: AudioContext, to: AudioNode, power: number, ground: Ground): void {
    const t0 = c.currentTime + 0.004;
    const any = (a: number, b: number): number => a + Math.random() * (b - a);
    const voice = (n: AudioScheduledSourceNode, at: number, long: number): void => {
      this.voices++;
      n.onended = () => void this.voices--;
      n.start(at);
      n.stop(at + long + 0.03);
    };
    /** Air, cloth, stone: noise through a filter that may slide. */
    const air = (at: number, long: number, loud: number, hz: number, end = hz, type: BiquadFilterType = 'bandpass', q = 1, rise = 0.005): void => {
      const s = c.createBufferSource();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      s.buffer = this.noise;
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(hz, t0 + at);
      f.frequency.exponentialRampToValueAtTime(Math.max(40, end), t0 + at + long);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud), t0 + at + rise);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + long);
      s.connect(f).connect(g).connect(to);
      this.voices++;
      s.onended = () => void this.voices--;
      s.start(t0 + at, Math.random() * 0.6);
      s.stop(t0 + at + long + 0.03);
    };
    const tone = (at: number, long: number, loud: number, hz: number, end = hz, type: OscillatorType = 'sine', rise = 0.004): void => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(hz, t0 + at);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + at + long);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud), t0 + at + rise);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + long);
      o.connect(g).connect(to);
      voice(o, t0 + at, long);
    };
    /** Steel that rings: crooked overtones that die one after the other. */
    const steel = (at: number, hz: number, loud: number, long: number): void => {
      for (const [k, part, last] of [[1, 1, 1], [2.32, 0.7, 0.8], [3.87, 0.5, 0.55], [5.43, 0.34, 0.36], [7.9, 0.2, 0.2]] as const) tone(at, long * last, loud * part, hz * k * any(0.99, 1.01), hz * k, 'triangle', 0.002);
    };
    switch (id) {
      case 'step': {
        const f = FEET[ground];
        air(0, f.long * any(0.85, 1.2), f.loud * 0.42 * power, f.hz * any(0.8, 1.2), f.hz * 0.6, 'bandpass', f.q);
        tone(0, 0.06, f.low * 0.34 * power, any(92, 118), 52);
        if (ground === 'snow' || ground === 'sand') air(0.05, f.long, f.loud * 0.2, f.hz * 1.3, f.hz * 0.8, 'bandpass', f.q);
        if (ground === 'water') tone(0.02, 0.12, 0.08, any(420, 640), any(700, 1000));
        return;
      }
      case 'sing': {
        // One breath of her song: a third, a fifth, and something that is not quite either
        const root = [392, 440, 523.3, 587.3][Math.floor(Math.random() * 4)]!;
        for (const [i, k] of [1, 1.2, 1.498].entries()) tone(i * 0.07, 0.9 - i * 0.12, 0.13 * power, root * k, root * k * 0.985, 'sine', 0.06);
        return air(0, 0.5, 0.04 * power, root * 2, root * 2.6, 'bandpass', 6, 0.1);
      }
      case 'swing':
        return air(0, 0.15, 0.34 * power, any(700, 900), any(2200, 2900), 'bandpass', 1.1, 0.06);
      case 'heavy':
        air(0, 0.28, 0.5, 340, 1700, 'bandpass', 0.9, 0.12);
        return tone(0.04, 0.24, 0.2, 96, 58);
      case 'hit':
        air(0, 0.07, 0.72 * power, any(1300, 1900), 380, 'lowpass', 0.8, 0.002);
        air(0.008, 0.1, 0.34 * power, any(420, 560), 180, 'bandpass', 1.4);
        return tone(0, 0.11, 0.6 * power, any(150, 185), 58);
      case 'crit':
        air(0, 0.11, 1, 2600, 300, 'lowpass', 0.8, 0.002);
        tone(0, 0.2, 0.95, 190, 42);
        steel(0, any(840, 960), 0.13, 0.26);
        return air(0.03, 0.18, 0.4, 620, 150, 'bandpass', 1.2);
      case 'hurt':
        air(0, 0.08, 0.6, 900, 240, 'lowpass', 0.9, 0.002);
        tone(0, 0.14, 0.75, 128, 46);
        return tone(0.015, 0.16, 0.15, any(210, 250), 150, 'sawtooth', 0.02);
      case 'block':
        steel(0, any(520, 640), 0.34 * power, 0.42);
        air(0, 0.05, 0.6, 3600, 1200, 'bandpass', 0.8, 0.002);
        return tone(0, 0.12, 0.5, 170, 70);
      case 'parry':
        steel(0, any(900, 1010), 0.5, 1.05);
        steel(0.012, 1390, 0.24, 0.8);
        air(0, 0.06, 0.9, 5200, 1700, 'bandpass', 0.8, 0.002);
        return tone(0, 0.2, 0.7, 210, 60);
      case 'danger':
        // A blade drawn across a stone, and under it something that growls
        steel(0, any(300, 340), 0.2 * power, 0.5);
        air(0, 0.34, 0.34 * power, 900, 3400, 'bandpass', 1.6, 0.12);
        return tone(0, 0.4, 0.3 * power, 96, 62, 'sawtooth', 0.1);
      case 'roll':
        air(0, 0.24, 0.3, 420, 900, 'bandpass', 0.7, 0.07);
        return air(0.16, 0.14, 0.26, 700, 260, 'lowpass', 0.8);
      case 'bow':
        tone(0, 0.09, 0.34, any(190, 220), 92, 'triangle');
        return air(0, 0.2, 0.26, 2400, 900, 'bandpass', 1.3, 0.02);
      case 'bolt':
      case 'spell':
        tone(0, 0.26, 0.16, any(520, 640), 1180, 'sine', 0.05);
        tone(0.02, 0.24, 0.1, 780, 1760, 'triangle', 0.05);
        return air(0, 0.24, 0.16, 2600, 5200, 'bandpass', 2, 0.08);
      case 'fire':
        return air(0, 0.42, 0.46, 520, 1300, 'lowpass', 0.7, 0.07);
      case 'blast':
        air(0, 0.62 * Math.min(1.4, power), 0.95, 1600, 90, 'lowpass', 0.7, 0.004);
        return tone(0, 0.5, 0.85, 120, 30);
      case 'death':
        air(0, 0.3, 0.42, 760, 170, 'bandpass', 1.2, 0.02);
        tone(0, 0.34, 0.24, any(160, 240), any(54, 76), 'sawtooth', 0.02);
        return air(0.12, 0.16, 0.4, 420, 120, 'lowpass', 0.8);
      case 'growl':
        for (let i = 0; i < 3; i++) tone(i * 0.05, 0.4, 0.11, any(64, 92), any(48, 60), 'sawtooth', 0.09);
        return air(0, 0.42, 0.16, 300, 180, 'bandpass', 2, 0.1);
      case 'coin':
        tone(0, 0.06, 0.13, 1560, 1560, 'square');
        return tone(0.045, 0.18, 0.12, any(2080, 2120), 2080, 'square');
      case 'pickup':
        tone(0, 0.09, 0.2, 440, 520, 'triangle');
        return tone(0.06, 0.16, 0.2, 660, 740, 'triangle');
      case 'potion':
        for (let i = 0; i < 3; i++) tone(i * 0.11, 0.1, 0.24, any(260, 320), any(440, 560), 'sine', 0.02);
        return air(0, 0.08, 0.2, 2100, 1500, 'bandpass', 4);
      case 'heal':
        for (const [i, hz] of [523, 659, 784].entries()) tone(i * 0.07, 0.5, 0.12, hz, hz, 'sine', 0.05);
        return;
      case 'level':
        for (const [i, hz] of [392, 494, 587, 784, 988].entries()) {
          tone(i * 0.09, 1.1, 0.2, hz, hz, 'triangle', 0.02);
          tone(i * 0.09, 1.3, 0.1, hz * 2, hz * 2, 'sine', 0.03);
        }
        return air(0.1, 1.2, 0.08, 4200, 7600, 'bandpass', 1.4, 0.4);
      case 'quest':
        for (const [at, hz] of [[0, 294], [0.16, 440], [0.34, 587]] as const) {
          tone(at, 0.9, 0.2, hz, hz, 'triangle', 0.03);
          tone(at, 0.9, 0.06, hz * 1.5, hz * 1.5, 'sawtooth', 0.08);
        }
        return;
      case 'door':
        for (let i = 0; i < 5; i++) tone(i * 0.055 + any(0, 0.02), 0.07, 0.09, any(240, 330), any(200, 260), 'sawtooth', 0.01);
        air(0.3, 0.1, 0.4, 500, 180, 'lowpass', 1);
        return tone(0.3, 0.14, 0.5, 105, 56);
      case 'stomp':
        air(0, 0.4, 0.75 * power, 600, 80, 'lowpass', 0.7, 0.004);
        return tone(0, 0.42, 0.95 * power, 86, 28);
      case 'splash':
        air(0, 0.3, 0.42, 1800, 600, 'bandpass', 0.6, 0.02);
        for (let i = 0; i < 3; i++) tone(0.05 + i * 0.05, 0.08, 0.1, any(500, 900), any(800, 1300));
        return;
      case 'chop':
        air(0, 0.07, 0.7, 1500, 500, 'bandpass', 1.3, 0.002);
        return tone(0, 0.13, 0.8, any(205, 235), 110, 'triangle');
      case 'mine':
        steel(0, any(1300, 1560), 0.22, 0.24);
        return air(0, 0.06, 0.7, 2900, 1100, 'bandpass', 0.9, 0.002);
      case 'pluck':
        air(0, 0.1, 0.4, 3400, 1900, 'bandpass', 1.2, 0.01);
        return tone(0.03, 0.06, 0.16, 300, 210, 'triangle');
      case 'reel':
        for (let i = 0; i < 8; i++) air(i * 0.05, 0.02, 0.24, 3200, 3000, 'bandpass', 5, 0.002);
        return tone(0.42, 0.14, 0.16, 520, 900);
      case 'craft':
        steel(0, 760, 0.2, 0.3);
        steel(0.24, 820, 0.24, 0.3);
        return tone(0.5, 0.5, 0.16, 660, 660, 'triangle', 0.02);
      case 'crumble':
        for (let i = 0; i < 7; i++) air(i * 0.06, 0.12, 0.34, any(300, 1200), any(150, 400), 'bandpass', 1.2);
        return;
    }
  }

  /** The soft tick of a letter. `voice` is how high somebody speaks, from 0 to 1. */
  letter(voice: number): void {
    const c = this.context();
    const loud = settings.master * settings.effects * 0.045;
    if (!c || c.state !== 'running' || loud <= 0) return;
    const o = c.createOscillator();
    const g = c.createGain();
    const t = c.currentTime;
    o.type = 'triangle';
    const hz = 150 + voice * 190 + Math.random() * 26;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(hz * 0.8, t + 0.04);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.06);
    this.played.step ??= 0;
  }
}
