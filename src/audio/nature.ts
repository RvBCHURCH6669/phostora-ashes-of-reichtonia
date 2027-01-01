import { settings } from '../core/settings';

/** What there is to hear around the hero. Every number goes from 0 (nothing) to 1 (right beside it). */
export interface Around {
  water: number;
  wind: number;
  fire: number;
  night: number;
  /** Is anything alive here besides demons? Crickets, birds and owls stay away from a war. */
  peace: boolean;
  /** People who talk, far and near. */
  people?: number;
  rain?: number;
  /** Under the open sky. */
  outside: boolean;
}
type Bed = 'water' | 'wind' | 'fire' | 'crickets' | 'murmur' | 'rain';

/** Running water, wind, a fire that eats a roof, crickets, birds, and an owl. All of it is made here, from noise and a few tones. */
export class Nature {
  private readonly beds = new Map<Bed, GainNode>();
  private made: AudioContext | null = null;
  private wait = 0;
  private bird = 4;
  private owl = 9;
  private frog = 6;
  /** What can be heard now, for the tests. */
  readonly level: Record<Bed, number> = { water: 0, wind: 0, fire: 0, crickets: 0, murmur: 0, rain: 0 };

  constructor(private readonly context: () => AudioContext | null) {}

  /** Four times a second is enough to listen around. */
  due(dt: number): boolean {
    return (this.wait -= dt) <= 0;
  }
  update(dt: number, a: Around | null): void {
    if (!this.due(dt)) return;
    const step = 0.25;
    this.wait = step;
    const loud = a ? settings.master * settings.effects : 0;
    const L = this.level;
    L.water = a ? a.water ** 1.6 * 0.5 : 0;
    L.wind = a?.outside ? 0.02 + a.wind * 0.12 : 0;
    L.fire = a ? a.fire * 0.3 : 0;
    L.murmur = a ? (a.people ?? 0) * 0.16 : 0;
    L.rain = a ? (a.rain ?? 0) * 0.16 : 0;
    L.crickets = a?.peace && a.outside ? Math.max(0, a.night - 0.35) * 0.09 : 0;
    const c = this.context();
    if (!c || c.state !== 'running') return;
    if (this.made !== c) this.build(c);
    for (const [id, g] of this.beds) g.gain.setTargetAtTime(L[id] * loud, c.currentTime, 0.5);
    if (!a?.peace || !a.outside || loud <= 0) return;
    if (a.night < 0.25) {
      if ((this.bird -= step) < 0) {
        this.bird = 2.5 + Math.random() * 7;
        this.sing(c, loud * 0.05);
      }
    } else if (a.night > 0.6) {
      if ((this.owl -= step) < 0) {
        this.owl = 16 + Math.random() * 26;
        this.hoot(c, loud * 0.1);
      }
      if (a.water > 0.3 && (this.frog -= step) < 0) {
        this.frog = 3 + Math.random() * 8;
        this.croak(c, loud * 0.07 * a.water);
      }
    }
  }

  private build(c: AudioContext): void {
    this.made = c;
    this.beds.clear();
    /** Some seconds of sound that begin and end the same way, so they can go round for ever. */
    const loop = (seconds: number, fill: (d: Float32Array, rate: number) => void): AudioBufferSourceNode => {
      const n = Math.round(c.sampleRate * seconds);
      const b = c.createBuffer(1, n, c.sampleRate);
      const d = b.getChannelData(0);
      fill(d, c.sampleRate);
      const seam = Math.round(c.sampleRate * 0.4);
      for (let i = 0; i < seam; i++) d[i] = d[i]! * (i / seam) + d[n - seam + i]! * (1 - i / seam);
      const s = c.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.loopEnd = seconds - 0.4;
      s.start();
      return s;
    };
    const filter = (type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode => {
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = frequency;
      f.Q.value = q;
      return f;
    };
    const bed = (id: Bed, from: AudioNode, ...through: AudioNode[]): void => {
      const g = c.createGain();
      g.gain.value = 0;
      let last = from;
      for (const t of [...through, g, c.destination]) last = last.connect(t);
      this.beds.set(id, g);
    };
    const brown = (d: Float32Array): void => {
      let v = 0;
      for (let i = 0; i < d.length; i++) {
        v = (v + (Math.random() * 2 - 1) * 0.06) / 1.006;
        d[i] = v * 1.6;
      }
    };
    // A river: a low rush, and many small bubbles above it
    bed('water', loop(7, (d, rate) => {
      let v = 0;
      for (let i = 0; i < d.length; i++) {
        v = v * 0.86 + (Math.random() * 2 - 1) * 0.14;
        d[i] = v * (1.1 + 0.35 * Math.sin((i / rate) * 1.8) + 0.2 * Math.sin((i / rate) * 5.4));
      }
      for (let n = 0; n < 210; n++) {
        const at = Math.floor(Math.random() * (d.length - 4000));
        const f = 420 + Math.random() * 900;
        const long = 700 + Math.random() * 1800;
        for (let i = 0; i < long; i++) d[at + i]! += Math.sin((i / rate) * 6.283 * f * (1 + (i / long) * 0.5)) * Math.sin((i / long) * 3.14) * 0.055;
      }
    }), filter('highpass', 180), filter('lowpass', 2600));
    bed('wind', loop(9, (d, rate) => {
      brown(d);
      for (let i = 0; i < d.length; i++) d[i]! *= 0.6 + 0.4 * Math.sin((i / rate) * 0.73) * Math.sin((i / rate) * 1.9 + 1);
    }), filter('bandpass', 420, 0.5));
    bed('fire', loop(6, (d) => {
      brown(d);
      for (let i = 0; i < d.length; i++) d[i]! *= 0.5;
      // Wood that splits
      for (let n = 0; n < 130; n++) {
        const at = Math.floor(Math.random() * (d.length - 900));
        const k = 0.15 + Math.random() ** 3 * 0.8;
        for (let i = 0; i < 700; i++) d[at + i]! += (Math.random() * 2 - 1) * k * Math.exp(-i / 90);
      }
    }), filter('highpass', 90));
    // A market, two streets away: many voices, and none of them can be understood
    bed('murmur', loop(8, (d, rate) => {
      for (let k = 0; k < 9; k++) {
        const pitch = 92 + k * 17 + Math.random() * 20;
        const pace = 2.3 + Math.random() * 2.2;
        const off = Math.random() * 9;
        let phase = 0;
        for (let i = 0; i < d.length; i++) {
          const t = i / rate;
          const speaks = Math.sin(t * 0.7 + off) > -0.2 ? 1 : 0.1;
          const beat = Math.max(0, Math.sin((t * pace + off) * 6.283)) ** 0.6;
          phase += (pitch * (1 + 0.09 * Math.sin(t * 1.9 + off) + 0.05 * Math.sin(t * 5.3 + off))) / rate;
          const saw = (phase % 1) * 2 - 1;
          d[i]! += saw * beat * speaks * 0.085;
        }
      }
    }), filter('bandpass', 430, 0.6), filter('lowpass', 1150));
    bed('rain', loop(6, (d) => {
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.3;
      for (let n = 0; n < 420; n++) {
        const at = Math.floor(Math.random() * (d.length - 500));
        const k = 0.2 + Math.random() * 0.5;
        for (let i = 0; i < 260; i++) d[at + i]! += (Math.random() * 2 - 1) * k * Math.exp(-i / 40);
      }
    }), filter('highpass', 900), filter('lowpass', 7200));
    bed('crickets', loop(5.4, (d, rate) => {
      for (const [f, beat, off, k] of [[4300, 2.1, 0, 1], [4720, 1.7, 0.4, 0.7], [3900, 2.6, 0.9, 0.5]] as const) for (let i = 0; i < d.length; i++) {
        const t = i / rate + off;
        const chirp = (t * beat) % 1;
        if (chirp > 0.42) continue;
        const pulse = Math.max(0, Math.sin(t * 6.283 * 34));
        d[i]! += Math.sin(t * 6.283 * f) * pulse * Math.sin((chirp / 0.42) * 3.14) * 0.3 * k;
      }
    }));
  }

  /** One tone that slides from one height to another. */
  private tone(c: AudioContext, at: number, long: number, from: number, to: number, loud: number, side: number, kind: OscillatorType = 'sine'): void {
    const o = c.createOscillator();
    o.type = kind;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + long);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud), at + long * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    const p = c.createStereoPanner();
    p.pan.value = side;
    o.connect(g).connect(p).connect(c.destination);
    o.start(at);
    o.stop(at + long + 0.02);
  }
  private sing(c: AudioContext, loud: number): void {
    const side = Math.random() * 1.6 - 0.8;
    const high = 2300 + Math.random() * 1700;
    const n = 2 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) this.tone(c, c.currentTime + 0.05 + i * 0.13, 0.09, high * (0.85 + Math.random() * 0.4), high * (0.8 + Math.random() * 0.6), loud, side);
  }
  private hoot(c: AudioContext, loud: number): void {
    const side = Math.random() * 1.4 - 0.7;
    for (const [at, long] of [[0, 0.32], [0.55, 0.16], [0.78, 0.62]] as const) this.tone(c, c.currentTime + 0.05 + at, long, 360, 330, loud, side);
  }
  private croak(c: AudioContext, loud: number): void {
    const side = Math.random() * 1.4 - 0.7;
    for (let i = 0; i < 2 + Math.random() * 3; i++) this.tone(c, c.currentTime + 0.05 + i * 0.2, 0.12, 190, 120, loud, side, 'sawtooth');
  }
}
