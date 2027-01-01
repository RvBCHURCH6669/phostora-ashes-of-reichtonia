import { settings } from '../core/settings';
import type { Music } from './music';

type Bed = 'rumble' | 'wind' | 'fire' | 'sea' | 'rain' | 'battle' | 'horde' | 'crowd';
/** A bed of noise: how it is filtered, and how it swells. */
const BEDS: Record<Bed, { kind: BiquadFilterType; hz: number; q: number; loud: number; swell: number; every: number; brown: number }> = {
  rumble: { kind: 'lowpass', hz: 95, q: 0.8, loud: 1.5, swell: 0.3, every: 2.6, brown: 0.985 },
  wind: { kind: 'bandpass', hz: 420, q: 0.7, loud: 0.5, swell: 0.6, every: 5.5, brown: 0.6 },
  fire: { kind: 'lowpass', hz: 900, q: 0.4, loud: 0.42, swell: 0.4, every: 1.1, brown: 0.86 },
  sea: { kind: 'lowpass', hz: 640, q: 0.4, loud: 0.5, swell: 0.75, every: 6.5, brown: 0.7 },
  rain: { kind: 'highpass', hz: 2600, q: 0.3, loud: 0.12, swell: 0.1, every: 3, brown: 0 },
  battle: { kind: 'bandpass', hz: 900, q: 0.4, loud: 0.42, swell: 0.4, every: 0.9, brown: 0.5 },
  horde: { kind: 'bandpass', hz: 230, q: 0.8, loud: 1.1, swell: 0.5, every: 1.7, brown: 0.8 },
  crowd: { kind: 'bandpass', hz: 760, q: 0.7, loud: 0.3, swell: 0.4, every: 2.1, brown: 0.5 },
};
const LONG = 7;
/** Points a second. Deep noise needs few of them; only rain is bright enough to need all. */
const rate = (id: Bed): number => (id === 'rain' ? 48000 : 16000);
const made = new Map<Bed, Float32Array<ArrayBuffer>>();
/** The noise of a bed, seven seconds that go round. It needs no sound device, so it can be made while something is being loaded. */
function noiseOf(id: Bed): Float32Array<ArrayBuffer> {
  const old = made.get(id);
  if (old) return old;
  const B = BEDS[id];
  const fs = rate(id);
  const d = new Float32Array(fs * LONG);
  // The same darkness and the same loudness, however many points there are
  const few = fs / 48000;
  const keep = B.brown ** (1 / few);
  const loud = (1 / Math.max(0.12, 1 - B.brown) ** 0.55) * Math.sqrt(few);
  const fade = 0.985 ** (1 / few);
  const n = Math.round(LONG / B.every);
  let low = 0;
  let crack = 0;
  let swell = 1;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    low = low * keep + w * (1 - keep);
    // It swells slowly, so now and then is often enough
    if ((i & 127) === 0) swell = loud * (1 - B.swell * (0.5 + 0.5 * Math.cos((i / d.length) * Math.PI * 2 * n)));
    let v = low * swell;
    if (id === 'fire') {
      if (Math.random() < 0.0007 / few) crack = 1;
      crack *= fade;
      v += w * crack * 1.6;
    }
    d[i] = v;
  }
  // Both ends are the same, so that nobody hears where it begins again
  for (let i = 0; i < fs / 8; i++) {
    d[i]! *= (i * 8) / fs;
    d[d.length - 1 - i]! *= (i * 8) / fs;
  }
  made.set(id, d);
  return d;
}

/** One bar of war drums: when, how high, and how hard. */
const BAR: Record<'slow' | 'march' | 'charge', { long: number; hits: readonly (readonly [number, number, number])[] }> = {
  slow: { long: 2.4, hits: [[0, 44, 1], [0.34, 44, 0.5]] },
  march: { long: 1.2, hits: [[0, 52, 1], [0.6, 46, 0.7], [0.9, 62, 0.35]] },
  charge: { long: 0.96, hits: [[0, 50, 1], [0.24, 62, 0.45], [0.48, 50, 0.85], [0.72, 62, 0.45], [0.84, 70, 0.4]] },
};

/**
 * Everything one hears in a great film besides the music: the ground that shakes, drums, feet in step, steel on steel, fire,
 * wind and water. Nothing is a recording. The beds go on until they are told to be quiet; the rest happens once.
 */
export class Score {
  private readonly beds = new Map<Bed, { gain: GainNode; stop: () => void }>();
  private made: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private drum: { how: 'slow' | 'march' | 'charge'; k: number; next: number } | null = null;
  private feet: { k: number; next: number } | null = null;
  private steel = 0;
  private nextSteel = 0;
  private timer = 0;
  /** What is going on, for the tests. */
  readonly level: Partial<Record<Bed, number>> = {};

  constructor(private readonly music: Music) {}
  private silent = false;
  /** While the game is paused. */
  mute(on: boolean): void {
    if (on === this.silent) return;
    this.silent = on;
    this.open();
  }

  /** The clock and the way out, or null while the device is silent. */
  private open(): { c: AudioContext; out: GainNode; now: number } | null {
    const c = this.music.context;
    if (!c || c.state !== 'running') return null;
    if (this.made !== c) {
      this.made = c;
      this.beds.clear();
      this.out = c.createGain();
      const press = c.createDynamicsCompressor();
      press.threshold.value = -14;
      press.ratio.value = 5;
      this.out.connect(press).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.out!.gain.value = this.silent ? 0 : settings.master * settings.effects;
    if (!this.timer) this.timer = window.setInterval(() => this.watch(), 90);
    return { c, out: this.out!, now: c.currentTime };
  }

  /** Makes the noise of these beds before anybody has to hear it. Without a list it is all of them. */
  static warm(ids: readonly Bed[] = Object.keys(BEDS) as Bed[]): void {
    for (const id of ids) noiseOf(id);
  }
  /** How loud a bed is from now on, from 0 to 1, and how long it takes to get there. */
  bed(id: Bed, k: number, seconds = 1.2): void {
    this.level[id] = k;
    const a = this.open();
    if (!a) return;
    let g = this.beds.get(id)?.gain;
    if (!g) {
      if (k <= 0) return;
      const { c } = a;
      const B = BEDS[id];
      const d = noiseOf(id);
      const b = c.createBuffer(1, d.length, rate(id));
      b.copyToChannel(d, 0);
      const src = c.createBufferSource();
      src.buffer = b;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = B.kind;
      f.frequency.value = B.hz;
      f.Q.value = B.q;
      g = c.createGain();
      g.gain.value = 0.0001;
      src.connect(f).connect(g).connect(a.out);
      src.start();
      this.beds.set(id, { gain: g, stop: () => src.stop() });
    }
    g.gain.cancelScheduledValues(a.now);
    g.gain.setTargetAtTime(Math.max(0.0001, k * BEDS[id].loud), a.now, seconds / 3);
  }
  /** War drums, over and over. With 0 they stop. */
  drums(how: 'slow' | 'march' | 'charge', k: number): void {
    if (k <= 0) return void (this.drum = null);
    if (this.drum?.how === how) this.drum.k = k;
    else this.drum = { how, k, next: 0 };
    this.open();
  }
  /** A thousand boots in step. */
  march(k: number): void {
    this.feet = k > 0 ? { k, next: this.feet?.next ?? 0 } : null;
    this.open();
  }
  /** Steel on steel, near and far. */
  clash(k: number): void {
    this.steel = k;
    this.bed('battle', k * 0.8);
  }

  private watch(): void {
    const c = this.made;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime;
    const d = this.drum;
    if (d) {
      if (d.next < now) d.next = now + 0.05;
      while (d.next < now + 0.35) {
        for (const [at, hz, k] of BAR[d.how].hits) this.thud(d.next + at, hz, k * d.k);
        d.next += BAR[d.how].long;
      }
    }
    const f = this.feet;
    if (f) {
      if (f.next < now) f.next = now + 0.05;
      while (f.next < now + 0.35) {
        this.hiss(f.next, 0.09, 420, 0.5 * f.k, 'bandpass');
        this.thud(f.next, 66, 0.3 * f.k, 0.12);
        f.next += 0.5;
      }
    }
    if (this.steel > 0 && now > this.nextSteel) {
      this.nextSteel = now + 0.05 + Math.random() * 0.16 / this.steel;
      this.ring(now + 0.02, 1500 + Math.random() * 2600, this.steel * (0.03 + Math.random() * 0.08));
      if (Math.random() < 0.2) this.shout(now + 0.03, this.steel * 0.09);
    }
  }

  /** A blow on a great skin. */
  private thud(at: number, hz: number, k: number, long = 0.55): void {
    const c = this.made!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(hz * 2.1, at);
    o.frequency.exponentialRampToValueAtTime(hz, at + 0.05);
    o.frequency.exponentialRampToValueAtTime(hz * 0.7, at + long);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, k * 0.9), at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(g).connect(this.out!);
    o.start(at);
    o.stop(at + long + 0.05);
    if (long > 0.3) this.hiss(at, 0.05, 900, k * 0.3, 'lowpass');
  }
  private hiss(at: number, long: number, hz: number, k: number, kind: BiquadFilterType, slide = 1): void {
    const c = this.made!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = kind;
    f.frequency.setValueAtTime(hz, at);
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(hz * slide, at + long);
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, k), at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    s.connect(f).connect(g).connect(this.out!);
    s.start(at, Math.random() * 2);
    s.stop(at + long + 0.05);
  }
  private ring(at: number, hz: number, k: number): void {
    const c = this.made!;
    for (const [m, a] of [[1, 1], [1.51, 0.6], [2.43, 0.4]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = hz * m;
      g.gain.setValueAtTime(Math.max(0.0002, k * a), at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      o.connect(g).connect(this.out!);
      o.start(at);
      o.stop(at + 0.2);
    }
  }
  /** One throat among many. */
  private shout(at: number, k: number, hz = 110 + Math.random() * 160, long = 0.35 + Math.random() * 0.4): void {
    const c = this.made!;
    const o = c.createOscillator();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz, at);
    o.frequency.linearRampToValueAtTime(hz * 1.4, at + long * 0.4);
    o.frequency.linearRampToValueAtTime(hz * 0.9, at + long);
    f.type = 'bandpass';
    f.frequency.value = 700 + Math.random() * 500;
    f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, k), at + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(f).connect(g).connect(this.out!);
    o.start(at);
    o.stop(at + long + 0.05);
  }

  // ---- Things that happen once ----

  /** Two armies meet: wood, steel and bodies, all at once. */
  impact(k = 1): void {
    const a = this.open();
    if (!a) return;
    this.thud(a.now + 0.01, 36, 1.3 * k, 1.6);
    this.hiss(a.now, 1.3, 2600, 0.8 * k, 'lowpass', 0.12);
    for (let i = 0; i < 16; i++) this.ring(a.now + Math.random() * 0.5, 1100 + Math.random() * 3000, 0.09 * k);
    for (let i = 0; i < 7; i++) this.shout(a.now + Math.random() * 0.4, 0.1 * k);
  }
  /** Old wood under weight: a ship that leans. */
  creak(k = 1): void {
    const a = this.open();
    if (!a) return;
    const long = 0.7 + Math.random() * 0.5;
    const o = a.c.createOscillator();
    const f = a.c.createBiquadFilter();
    const g = a.c.createGain();
    o.type = 'sawtooth';
    const hz = 34 + Math.random() * 22;
    o.frequency.setValueAtTime(hz, a.now);
    o.frequency.linearRampToValueAtTime(hz * 1.7, a.now + long * 0.6);
    o.frequency.linearRampToValueAtTime(hz * 1.2, a.now + long);
    f.type = 'bandpass';
    f.frequency.value = 520 + Math.random() * 260;
    f.Q.value = 7;
    g.gain.setValueAtTime(0.0001, a.now);
    g.gain.exponentialRampToValueAtTime(0.2 * k, a.now + long * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, a.now + long);
    o.connect(f).connect(g).connect(a.out);
    o.start(a.now);
    o.stop(a.now + long + 0.05);
  }
  /** People far away, over the water. One hears that they are many, and nothing else. */
  cries(k = 1): void {
    const a = this.open();
    if (!a) return;
    for (let i = 0; i < 5; i++) this.shout(a.now + Math.random() * 1.1, 0.022 * k, 300 + Math.random() * 260, 0.6 + Math.random() * 0.7);
  }
  /** Stone that breaks and comes down, for so many seconds. */
  collapse(seconds: number, k = 1): void {
    const a = this.open();
    if (!a) return;
    this.hiss(a.now, seconds, 1400, 0.95 * k, 'lowpass', 0.08);
    for (let i = 0; i < seconds * 9; i++) {
      const at = a.now + (i / 9) * (0.7 + Math.random() * 0.6);
      const left = 1 - (at - a.now) / (seconds * 1.4);
      this.thud(at, 34 + Math.random() * 46, Math.max(0.1, left) * 0.8 * k, 0.4 + Math.random() * 0.5);
    }
  }
  /** Powder in the rock. */
  blast(k = 1): void {
    const a = this.open();
    if (!a) return;
    this.thud(a.now, 40, 1.2 * k, 1.3);
    this.hiss(a.now, 0.9, 3200, 0.8 * k, 'lowpass', 0.06);
  }
  /** A great army shouts, all together. */
  cheer(k = 1, seconds = 2.4): void {
    const a = this.open();
    if (!a) return;
    for (let i = 0; i < 26; i++) this.shout(a.now + Math.random() * 0.35, 0.075 * k, 95 + Math.random() * 190, seconds * (0.6 + Math.random() * 0.5));
    this.hiss(a.now, seconds, 900, 0.22 * k, 'bandpass', 0.8);
  }
  /** Voices far away that hold a chord. The notes are half steps above A. */
  choir(notes: readonly number[], seconds: number, k = 1): void {
    const a = this.open();
    if (!a) return;
    const { c, out, now } = a;
    for (const n of notes) for (const off of [-6, 0, 7]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 110 * 2 ** (n / 12);
      o.detune.value = off + Math.random() * 3;
      const shake = c.createOscillator();
      const deep = c.createGain();
      shake.frequency.value = 4.6 + Math.random();
      deep.gain.value = 7;
      shake.connect(deep).connect(o.detune);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045 * k, now + seconds * 0.35);
      g.gain.setValueAtTime(0.045 * k, now + seconds * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, now + seconds);
      // Two hollows in the sound make a mouth of it
      for (const [hz, q] of [[620, 5], [1080, 7]] as const) {
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = hz;
        f.Q.value = q;
        o.connect(f).connect(g);
      }
      g.connect(out);
      o.start(now);
      shake.start(now);
      o.stop(now + seconds + 0.1);
      shake.stop(now + seconds + 0.1);
    }
  }
  /** Many horns together, from one side of the valley to the other. `k` is how near they are. */
  horns(kind: 'legion' | 'highland' | 'deep', k = 1): void {
    const a = this.open();
    if (!a) return;
    const { c, out, now } = a;
    const T = {
      legion: [[0, 0.5, 220], [0.5, 0.5, 220], [1, 2.2, 329.6]],
      highland: [[0, 1.4, 174.6], [1.2, 2.6, 261.6]],
      deep: [[0, 3.2, 87.3], [1.8, 3.4, 116.5]],
    } as const;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 500 + 1300 * k;
    const g0 = c.createGain();
    g0.gain.value = 0.2 + 0.5 * k;
    const echo = c.createDelay(2);
    echo.delayTime.value = 0.48;
    const back = c.createGain();
    back.gain.value = 0.36;
    f.connect(g0).connect(out);
    g0.connect(echo).connect(back).connect(echo);
    back.connect(out);
    for (const [at, long, hz] of T[kind]) for (const [m, off, loud] of [[1, -8, 0.24], [1, 7, 0.24], [1.5, 3, 0.1], [2, -3, 0.08], [0.5, 0, 0.16]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      const s = now + at + Math.random() * 0.04;
      o.type = 'sawtooth';
      o.detune.value = off;
      o.frequency.setValueAtTime(hz * m * 0.95, s);
      o.frequency.exponentialRampToValueAtTime(hz * m, s + 0.14);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(loud, s + 0.12);
      g.gain.setValueAtTime(loud, s + long * 0.75);
      g.gain.linearRampToValueAtTime(0.0001, s + long);
      o.connect(g).connect(f);
      o.start(s);
      o.stop(s + long + 0.05);
    }
  }
  /** A blade through the air, and what it meets. */
  blade(k = 1): void {
    const a = this.open();
    if (!a) return;
    this.hiss(a.now, 0.22, 900, 0.5 * k, 'bandpass', 5);
    this.hiss(a.now + 0.2, 0.3, 700, 0.8 * k, 'lowpass', 0.3);
    this.thud(a.now + 0.2, 70, 0.7 * k, 0.3);
  }
  /** Great wings, one beat. */
  wing(k = 1): void {
    const a = this.open();
    if (a) this.hiss(a.now, 0.5, 260, 0.7 * k, 'bandpass', 0.5);
  }
  bell(k = 1, hz = 392): void {
    const a = this.open();
    if (!a) return;
    const { c, out, now } = a;
    for (const [m, v, long] of [[0.5, 0.5, 5], [1, 0.6, 4], [1.19, 0.32, 3], [1.5, 0.2, 2.4], [2, 0.36, 2], [2.74, 0.16, 1.2]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = hz * m;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(v * 0.16 * k, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + long);
      o.connect(g).connect(out);
      o.start(now);
      o.stop(now + long + 0.05);
    }
  }
  gulls(k = 1): void {
    const a = this.open();
    if (!a) return;
    for (let i = 0; i < 4; i++) {
      const at = a.now + i * 0.28 + Math.random() * 0.06;
      const o = a.c.createOscillator();
      const g = a.c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1500, at);
      o.frequency.exponentialRampToValueAtTime(980, at + 0.2);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.05 * k, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      o.connect(g).connect(a.out);
      o.start(at);
      o.stop(at + 0.25);
    }
  }

  /** Quiet, everything. */
  hush(seconds = 0.6): void {
    this.drum = this.feet = null;
    this.steel = 0;
    for (const id of this.beds.keys()) this.bed(id, 0, seconds);
  }
  /** The film is over. The noise is thrown away, so that nothing goes on running that nobody hears. */
  close(): void {
    this.silent = false;
    if (!this.made) return;
    this.hush(0.4);
    clearInterval(this.timer);
    this.timer = 0;
    const { beds } = this;
    const old = [...beds.values()];
    beds.clear();
    setTimeout(() => old.forEach((b) => b.stop()), 1500);
  }
}
