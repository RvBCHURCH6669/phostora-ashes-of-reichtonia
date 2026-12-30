// The instruments of the game. Nothing here is a recording: every sound is calculated, so the music belongs to the game.
import { chance, hall, save, SR } from './sound.mjs';

const TAU = Math.PI * 2;
/** Notes by name, in half steps above the root. Small letters are the lower octave of the pipes, capitals the upper. */
const NAMES = { g: -2, a: 0, b: 2, c: 3, C: 15, d: 5, D: 17, e: 7, E: 19, f: 9, F: 21, G: 10, A: 12, B: 14, x: 4, X: 16, h: 8, H: 20, z: null };
/** "a3 b1 c2 | e4 ..." : a letter, commas for octaves down, dots up, and the length. `z` is a rest, x is the major third, h the small sixth. */
export const tune = (text) => text.split(/[\s|]+/).filter(Boolean).map((w) => {
  const m = /^([a-zA-Z])([,']*)([\d.]+)$/.exec(w);
  const base = NAMES[m[1]];
  const by = [...m[2]].reduce((n, c) => n + (c === ',' ? -12 : 12), 0);
  return [base === null ? null : base + by, Number(m[3])];
});
export const CHORDS = { Am: [0, 3, 7], G: [-2, 2, 5], C: [3, 7, 10], D: [5, 9, 12], Em: [-5, -2, 2], F: [-4, 0, 3], A: [0, 4, 7], E: [-5, -1, 2], Dm: [5, 8, 12], Bm: [2, 5, 9], A5: [0, 7, 12], Bb: [1, 5, 8] };

/** One turn of a wave with these overtones. */
function wave(parts, seed = 5) {
  const rnd = chance(seed);
  const t = new Float32Array(2049);
  parts.forEach((a, k) => {
    const ph = rnd() * TAU;
    for (let i = 0; i < 2049; i++) t[i] += a * Math.sin((TAU * (k + 1) * i) / 2048 + ph);
  });
  let top = 0;
  for (const v of t) top = Math.max(top, Math.abs(v));
  return t.map((v) => v / top);
}
const REED = wave([0.55, 0.85, 1, 0.78, 0.86, 0.6, 0.42, 0.36, 0.24, 0.18, 0.12, 0.08, 0.05]);
const DRONE = wave(Array.from({ length: 26 }, (_, i) => (i % 2 ? 0.62 : 1) / (i + 1) ** 0.62), 9);
const BOW = wave(Array.from({ length: 22 }, (_, i) => 1 / (i + 1)), 3);

export class Band {
  constructor(length, seed = 1, root = 466.16) {
    this.length = length;
    this.N = Math.ceil(length * SR);
    this.rnd = chance(seed);
    this.root = root;
    this.dry = [new Float32Array(this.N), new Float32Array(this.N)];
    this.send = new Float32Array(this.N);
  }
  spread(n) {
    return (this.rnd() * 2 - 1) * n;
  }
  hz(n) {
    return this.root * 2 ** (n / 12);
  }
  put(i, v, pan, wet) {
    if (i < 0 || i >= this.N) return;
    const a = ((pan + 1) * Math.PI) / 4;
    this.dry[0][i] += v * Math.cos(a);
    this.dry[1][i] += v * Math.sin(a);
    this.send[i] += v * wet;
  }
  /** Calls `each(note, start, long, index)` for every note of a tune and returns where it ends. */
  walk(notes, at, unit, each) {
    notes.forEach(([n, long], i) => {
      if (n !== null) each(n, at, long * unit, i);
      at += long * unit;
    });
    return at;
  }

  // ---- The pipes ----

  /** The drones: one bass and two tenors that never stop. */
  drones(at, long, loud = 1, swell = 1.2) {
    for (const [n, a, pan, off] of [[-24, 0.85, -0.12, 0], [-12, 0.62, 0.2, 0.21], [-12, 0.6, -0.3, -0.17]]) {
      let ph = this.rnd();
      let low = 0;
      const f = this.hz(n) + off;
      const slow = 0.11 + this.rnd() * 0.1;
      for (let i = 0; i < long * SR; i++) {
        const s = i / SR;
        // The bag fills: the pitch creeps up into place
        const fill = Math.min(1, s / 0.5);
        ph = (ph + (f * (0.94 + 0.06 * fill) * (1 + 0.0009 * Math.sin(TAU * slow * s))) / SR) % 1;
        low += (DRONE[(ph * 2048) | 0] - low) * 0.36;
        this.put(Math.floor(at * SR) + i, low * 0.136 * a * loud * Math.min(1, s / swell) * Math.min(1, Math.max(0, (long - s) / 0.7)), pan, 0.4);
      }
    }
  }
  /**
   * The chanter. It cannot be silent and cannot play softer, so pipers part their notes with quick grace notes:
   * a high G before every note, two of them on a strong beat, and a rattle of low ones on a long low A.
   */
  pipe(notes, at, unit, loud = 1, pan = 0.1, ornaments = 1) {
    const marks = [];
    const end = this.walk(notes, at, unit, (n, t, long, i) => {
      const strong = long >= unit * 2.4;
      const g = 0.036;
      let q = t;
      if (ornaments && i) {
        const high = n >= 10 ? 12 : 10;
        marks.push([q, high]);
        q += g;
        if (strong && n < 9) {
          marks.push([q, n], [q + 0.07, n === 5 ? 3 : 5]);
          q += 0.07 + g;
        }
      }
      marks.push([q, n]);
      if (ornaments && n === 0 && long > 0.9) for (const k of [0.32, 0.41]) marks.push([t + long * 0.5 + k * 0.3, -2], [t + long * 0.5 + k * 0.3 + 0.03, 0]);
      if (ornaments && long > 1.3 && n !== 0) marks.push([t + long * 0.62, n >= 10 ? 12 : 10], [t + long * 0.62 + g, n]);
    });
    let k = 0;
    let f = this.hz(marks[0][1]);
    let ph = this.rnd();
    let bright = 0;
    const tuneBy = 2 ** (this.spread(4) / 1200);
    const i0 = Math.floor(at * SR);
    const total = Math.floor((end - at) * SR);
    for (let i = 0; i < total; i++) {
      const s = at + i / SR;
      while (k + 1 < marks.length && s >= marks[k + 1][0]) k++;
      f += (this.hz(marks[k][1]) - f) * 0.02;
      ph = (ph + (f * tuneBy * (1 + 0.0011 * Math.sin(TAU * 0.6 * s))) / SR) % 1;
      const v = REED[(ph * 2048) | 0];
      bright += (v - bright) * 0.3;
      const rest = (end - s) / 0.05;
      this.put(i0 + i, (v * 0.55 + (v - bright) * 0.5) * 0.216 * loud * Math.min(1, i / 900) * Math.min(1, rest), pan, 0.42);
    }
    return end;
  }

  // ---- Wind ----

  /** `kind`: whistle (thin and clear), ocarina (round and warm), flute (soft, with air in it). */
  blow(kind, notes, at, unit, loud = 1, pan = 0, octave = 0) {
    const K = { whistle: { h: [1, 0.22, 0.08], air: 0.2, rise: 0.05, v: 5.2, deep: 0.006, wet: 0.8 }, ocarina: { h: [1, 0.05, 0.03], air: 0.1, rise: 0.09, v: 4.3, deep: 0.007, wet: 0.95 }, flute: { h: [1, 0.34, 0.12], air: 0.36, rise: 0.08, v: 4.8, deep: 0.005, wet: 0.7 } }[kind];
    let from = null;
    return this.walk(notes, at, unit, (m, t, long) => {
      const n = m + octave;
      // Long notes are begun from the note above, as whistle players do
      if (long > unit * 2.5 && this.rnd() < 0.6 && kind !== 'ocarina') this.breath(K, n + 2, t, 0.06, loud * 0.8, pan, from);
      this.breath(K, n, t + (long > unit * 2.5 && kind !== 'ocarina' ? 0.05 : 0), long * 0.97, loud, pan, from ?? n - (kind === 'ocarina' ? 0.6 : 0));
      from = n;
    });
  }
  breath(K, n, at, long, loud, pan, from) {
    const i0 = Math.floor(at * SR);
    const total = Math.floor((long + 0.14) * SR);
    let ph = 0;
    let f = this.hz(from ?? n);
    let a1 = 0;
    let a2 = 0;
    for (let i = 0; i < total; i++) {
      const s = i / SR;
      f += (this.hz(n) - f) * 0.0026;
      const held = Math.min(1, Math.max(0, (s - 0.3) / 0.6));
      ph += (f * (1 + K.deep * held * Math.sin(TAU * K.v * s))) / SR;
      const x = TAU * ph;
      a1 += (this.spread(1) - a1) * 0.35;
      a2 += (a1 - a2) * 0.08;
      const env = Math.min(1, s / K.rise) * Math.min(1, Math.max(0, (long + 0.14 - s) / 0.16)) * (0.88 + 0.12 * Math.sin(TAU * (K.v - 0.4) * s) * held);
      this.put(i0 + i, (Math.sin(x) * K.h[0] + Math.sin(2 * x) * K.h[1] + Math.sin(3 * x) * K.h[2] + (a1 - a2) * K.air) * env * loud * 0.2, pan, K.wet);
    }
  }

  // ---- Strings ----

  /** A fiddle: a bowed string, the body of the instrument, and a hand that trembles on long notes. */
  fiddle(notes, at, unit, loud = 1, pan = -0.25, octave = 0) {
    let from = null;
    return this.walk(notes, at, unit, (m, t, long) => {
      const n = m + octave;
      const i0 = Math.floor(t * SR);
      const total = Math.floor((long + 0.06) * SR);
      let f = this.hz(from !== null && Math.abs(from - n) < 4 ? from : n - 0.5);
      from = n;
      let ph = this.rnd();
      const body = [[290, 6], [470, 7], [1150, 5], [2700, 4]].map(([hz, q]) => ({ c: 2 * Math.sin((Math.PI * hz) / SR), q: 1 / q, lo: 0, ba: 0 }));
      let hiss = 0;
      for (let i = 0; i < total; i++) {
        const s = i / SR;
        f += (this.hz(n) - f) * 0.0032;
        const held = Math.min(1, Math.max(0, (s - 0.18) / 0.35));
        ph = (ph + (f * (1 + 0.0062 * held * Math.sin(TAU * 5.6 * s))) / SR) % 1;
        hiss += (this.spread(1) - hiss) * 0.5;
        const x = BOW[(ph * 2048) | 0] + hiss * 0.09;
        let y = x * 0.32;
        for (const b of body) {
          b.lo += b.c * b.ba;
          b.ba += b.c * (x - b.lo - b.q * b.ba);
          y += b.ba * 0.4;
        }
        const env = Math.min(1, s / 0.06) * Math.min(1, Math.max(0, (long + 0.06 - s) / 0.08)) * (0.82 + 0.18 * Math.min(1, s / (long * 0.6)));
        this.put(i0 + i, y * env * loud * 0.13, pan, 0.6);
      }
    });
  }
  /** Many strings together, dark or bright, that swell and go. */
  strings(chord, at, long, loud = 1, bright = 0.08, octave = -12, rise = 0.9) {
    chord.forEach((m, k) => {
      for (const d of [-0.07, 0.02, 0.08]) {
        let ph = this.rnd();
        let a = 0;
        let b = 0;
        const f = this.hz(m + octave + d);
        const pan = (k - 1) * 0.42 + d * 3;
        const i0 = Math.floor((at - 0.2) * SR);
        const total = Math.floor((long + 0.9) * SR);
        for (let i = 0; i < total; i++) {
          const s = i / SR;
          ph = (ph + (f * (1 + 0.0022 * Math.sin(s * 29 + k * 2))) / SR) % 1;
          a += (2 * ph - 1 - a) * bright;
          b += (a - b) * bright;
          this.put(i0 + i, b * 0.043 * loud * Math.min(1, s / rise) * Math.min(1, Math.max(0, (long + 0.9 - s) / 0.9)), pan, 0.7);
        }
      }
    });
  }
  /** A plucked string. harp: long and round; lyre: gut, soon gone; lute: two strings side by side, plucked near the bridge. */
  pluck(kind, n, at, loud = 1, pan = 0) {
    const K = { harp: { soft: 0.42, keep: 0.9986, blend: 0.52, long: 4.2, body: 0.7, wet: 0.5, pair: 0 }, lyre: { soft: 0.3, keep: 0.9966, blend: 0.55, long: 2.4, body: 1, wet: 0.55, pair: 0 }, lute: { soft: 0.7, keep: 0.9972, blend: 0.6, long: 2.2, body: 0.45, wet: 0.36, pair: 0.07 }, bass: { soft: 0.2, keep: 0.998, blend: 0.5, long: 3.4, body: 1.2, wet: 0.3, pair: 0 } }[kind];
    for (const off of K.pair ? [-K.pair / 2, K.pair / 2] : [0]) {
      const size = SR / this.hz(n + off);
      const len = Math.floor(size);
      const line = new Float32Array(len + 1);
      let s0 = 0;
      const spot = Math.max(1, Math.floor(len * (kind === 'lute' ? 0.12 : 0.3)));
      for (let i = 0; i <= len; i++) {
        s0 += (this.spread(1) - s0) * K.soft;
        line[i] = s0;
      }
      if (kind === 'lute') for (let i = len; i >= spot; i--) line[i] -= line[i - spot] * 0.8;
      const i0 = Math.floor((at + (off > 0 ? 0.006 : 0)) * SR);
      const frac = size - len;
      let p = 0;
      let last = 0;
      let body = 0;
      for (let i = 0; i < SR * K.long; i++) {
        const y = line[p] * (1 - frac) + line[(p + 1) % (len + 1)] * frac;
        line[p] = (y * K.blend + last * (1 - K.blend)) * K.keep;
        last = y;
        p = (p + 1) % (len + 1);
        body += (y - body) * 0.22;
        this.put(i0 + i, (y * 0.5 + body * K.body) * loud * (K.pair ? 0.56 : kind === 'bass' ? 0.34 : 0.82) * Math.min(1, i / 50) * Math.min(1, (K.long * SR - i) / 3000), pan, K.wet);
      }
    }
  }
  /** Picks a chord note by note, up and down. */
  arpeggio(kind, chord, at, unit, pattern, loud = 1, octave = 0, pan = -0.3) {
    pattern.forEach((k, i) => {
      if (k === null) return;
      const n = chord[k % chord.length] + 12 * Math.floor(k / chord.length) + octave;
      this.pluck(kind, n, at + i * unit + this.spread(0.006), loud * (i ? 0.72 + this.rnd() * 0.16 : 1), pan + (i % 4) * 0.12);
    });
  }

  // ---- Brass and voices ----

  /** Horns: the louder, the brighter. Several players, never quite together. */
  horns(notes, at, unit, loud = 1, octave = -12, players = 4, bite = 1) {
    let end = at;
    for (let p = 0; p < players; p++) {
      const late = this.rnd() * 0.022;
      const by = 2 ** (this.spread(7) / 1200);
      const pan = players > 1 ? (p / (players - 1)) * 1.1 - 0.55 : 0;
      end = this.walk(notes, at, unit, (m, t, long) => {
        const i0 = Math.floor((t + late) * SR);
        const total = Math.floor((long + 0.1) * SR);
        const f = this.hz(m + octave) * by;
        let ph = this.rnd();
        let a = 0;
        let b = 0;
        for (let i = 0; i < total; i++) {
          const s = i / SR;
          const env = Math.min(1, s / 0.055) * (0.78 + 0.22 * Math.min(1, s / Math.max(0.2, long * 0.7))) * Math.min(1, Math.max(0, (long + 0.1 - s) / 0.13));
          ph = (ph + (f * (1 - 0.018 * Math.exp(-s * 34) + 0.0024 * Math.sin(TAU * 4.7 * s) * Math.min(1, s / 0.6))) / SR) % 1;
          const open = Math.min(0.6, (0.035 + env * env * 0.2 * bite) * (1 + 0.9 * Math.exp(-s * 13)));
          a += (2 * ph - 1 - a) * open;
          b += (a - b) * open;
          this.put(i0 + i, b * env * loud * 0.15, pan, 0.66);
        }
      });
    }
    return end;
  }
  /** Voices on one vowel, men low and women high. */
  choir(chord, at, long, loud = 1, vowel = 'a', octave = -12, each = 2, rise = 0.5) {
    const V = { a: [[640, 1, 80], [1080, 0.5, 90], [2500, 0.3, 130], [2900, 0.2, 140]], o: [[430, 1, 60], [780, 0.36, 80], [2500, 0.1, 110], [2800, 0.08, 120]], u: [[340, 1, 55], [620, 0.16, 80], [2400, 0.05, 110], [2700, 0.04, 120]] }[vowel];
    chord.forEach((m, k) => {
      for (let v = 0; v < each; v++) {
        const f = this.hz(m + octave) * 2 ** (this.spread(11) / 1200);
        const size = 1 + this.spread(0.06);
        const bands = V.map(([hz, g, w]) => {
          const r = Math.exp((-Math.PI * w) / SR);
          return { a: 2 * r * Math.cos((TAU * hz * size) / SR), b: -r * r, g: (1 - r) * Math.sqrt(1 - 2 * r * Math.cos((2 * TAU * hz * size) / SR) + r * r) * g, y1: 0, y2: 0 };
        });
        const i0 = Math.floor((at + this.rnd() * 0.05) * SR);
        const total = Math.floor((long + 0.5) * SR);
        const rate = 4.6 + this.rnd() * 0.9;
        const pan = ((k * each + v + 0.5) / (chord.length * each)) * 1.5 - 0.75;
        let ph = this.rnd();
        let soft = 0;
        for (let i = 0; i < total; i++) {
          const s = i / SR;
          ph = (ph + (f * (1 + 0.005 * Math.sin(TAU * rate * s) * Math.min(1, s / 0.7))) / SR) % 1;
          soft += (2 * ph - 1 - soft) * 0.34;
          const x = soft + this.spread(0.02);
          let y = 0;
          for (const q of bands) {
            const o = q.g * x + q.a * q.y1 + q.b * q.y2;
            q.y2 = q.y1;
            q.y1 = o;
            y += o;
          }
          this.put(i0 + i, y * loud * 0.165 * Math.min(1, s / rise) * Math.min(1, Math.max(0, (long + 0.5 - s) / 0.55)), pan, 0.95);
        }
      }
    });
  }

  // ---- Drums ----

  /** A drum: how high it begins and ends, how long it rings, how much skin one hears. */
  drum(at, loud, { from = 96, to = 44, fall = 17, ring = 2.6, skin = 1.5, edge = 26, pan = 0, wet = 0.36 } = {}) {
    const i0 = Math.floor(at * SR);
    let ph = 0;
    let hide = 0;
    for (let i = 0; i < SR * Math.min(2.6, 7 / ring); i++) {
      const s = i / SR;
      ph += (to + (from - to) * Math.exp(-s * fall)) / SR;
      hide += (this.spread(1) - hide) * 0.12;
      this.put(i0 + i, (Math.sin(TAU * ph) * Math.exp(-s * ring) * 0.9 + hide * Math.exp(-s * edge) * skin) * loud * 0.46 * Math.min(1, i / 120), pan, wet);
    }
  }
  /** The great drums of war. */
  war(at, loud = 1, pitch = 1) {
    this.drum(at, loud, { from: 98 * pitch, to: 45 * pitch, pan: this.spread(0.25), wet: 0.5 });
  }
  /** A bodhran: the hand behind the skin bends the note. `kind` d is the deep stroke, t the light one near the rim. */
  bodhran(at, loud = 1, kind = 'd') {
    if (kind === 'd') this.drum(at, loud * 1.35, { from: 132, to: 78, fall: 22, ring: 6.5, skin: 0.7, edge: 60, pan: 0.16, wet: 0.24 });
    else this.drum(at, loud * 0.75, { from: 260, to: 176, fall: 40, ring: 16, skin: 1.1, edge: 90, pan: 0.22, wet: 0.2 });
  }
  /** Bars of a drum pattern: D deep, t light, . nothing. */
  beat(pattern, at, unit, loud = 1, hit = (t, l, k) => this.bodhran(t, l, k === 'D' ? 'd' : 't')) {
    [...pattern.replace(/\s/g, '')].forEach((k, i) => k !== '.' && hit(at + i * unit + this.spread(0.005), loud * (0.88 + this.rnd() * 0.24), k));
  }
  /** A side drum with its rattle, as pipe bands have. */
  snare(at, loud = 1) {
    const i0 = Math.floor(at * SR);
    let low = 0;
    for (let i = 0; i < SR * 0.22; i++) {
      const s = i / SR;
      const n = this.spread(1);
      low += (n - low) * 0.22;
      this.put(i0 + i, ((n - low) * 0.5 * Math.exp(-s * 26) + Math.sin(TAU * (190 + 60 * Math.exp(-s * 60)) * s) * 0.4 * Math.exp(-s * 34)) * loud * 0.56, -0.18, 0.3);
    }
  }
  roll(at, long, from, to, hit = (t, l) => this.snare(t, l), every = 0.055) {
    for (let t = 0; t < long; t += every) hit(at + t + this.spread(0.004), from + (to - from) * (t / long));
  }
  /** A rain drum: tongues of steel, soft as water in a bowl. */
  drop(n, at, loud = 1, pan = 0) {
    const f = this.hz(n);
    const i0 = Math.floor(at * SR);
    for (let i = 0; i < SR * 3.2; i++) {
      const s = i / SR;
      this.put(i0 + i, (Math.sin(TAU * f * s) * Math.exp(-s * 1.7) + 0.3 * Math.sin(TAU * f * 2.01 * s) * Math.exp(-s * 3.4) + 0.12 * Math.sin(TAU * f * 3.02 * s) * Math.exp(-s * 7)) * loud * 0.21 * Math.min(1, i / 160), pan, 0.7);
    }
  }
  /** A rainstick turned over: thousands of seeds that run down through thorns. */
  rainstick(at, long, loud = 1) {
    const n = Math.floor(long * 210);
    for (let k = 0; k < n; k++) {
      const u = this.rnd();
      const t = at + u * long;
      const i0 = Math.floor(t * SR);
      const f = 2400 + this.rnd() * 4600;
      const e = Math.sin(Math.min(1, u * 1.1) * Math.PI) * loud * (0.3 + this.rnd() * 0.7) * 0.11;
      const pan = this.spread(0.7);
      for (let i = 0; i < 260; i++) this.put(i0 + i, Math.sin((TAU * f * i) / SR) * Math.exp(-i / 46) * e, pan, 0.3);
    }
  }
  /** Small bells and finger cymbals. */
  ting(at, loud = 1, f = 3100) {
    const i0 = Math.floor(at * SR);
    for (let i = 0; i < SR * 1.6; i++) {
      const s = i / SR;
      let v = 0;
      for (const [m, a, d] of [[1, 1, 4], [1.48, 0.6, 5], [2.31, 0.4, 7]]) v += Math.sin(TAU * f * m * s) * a * Math.exp(-s * d);
      this.put(i0 + i, v * loud * 0.03, 0.4, 0.6);
    }
  }
  bell(at, loud = 1, n = -12) {
    const f = this.hz(n);
    const i0 = Math.floor(at * SR);
    for (let i = 0; i < SR * 8; i++) {
      const s = i / SR;
      let v = 0;
      for (const [m, a, d] of [[0.5, 1, 0.24], [1, 0.8, 0.4], [1.19, 0.55, 0.55], [1.5, 0.35, 0.65], [2, 0.5, 0.8], [2.52, 0.24, 1.2], [3.01, 0.2, 1.6]]) v += Math.sin(TAU * f * m * s) * a * Math.exp(-s * d);
      this.put(i0 + i, v * loud * 0.05 * Math.min(1, i / 130), 0.3, 1);
    }
  }

  // ---- Weather, water, fire ----

  /** Noise between two filters that opens and closes slowly. `f(s)` answers how open it is, from 0 to 1. */
  air(loud, dark, f) {
    for (const side of [0, 1]) {
      let a = 0;
      let b = 0;
      for (let i = 0; i < this.N; i++) {
        const s = i / SR;
        const open = f(s, side);
        a += (this.spread(1) - a) * (dark * (0.4 + open));
        b += (a - b) * (dark * (0.4 + open));
        this.dry[side][i] += b * loud * (0.35 + open * 0.65);
      }
    }
  }
  wind(loud = 1) {
    this.air(0.32 * loud, 0.05, (s, k) => 0.5 + 0.5 * Math.sin(s * 0.23 + k) * Math.sin(s * 0.11 + 1));
  }
  waves(loud = 1) {
    this.air(0.3 * loud, 0.16, (s, k) => Math.max(0, Math.sin(s * 0.72 + k * 0.5)) ** 2);
  }
  /** Rain: hiss, and single drops close by. */
  rain(loud = 1) {
    this.air(0.05 * loud, 0.7, () => 0.8);
    for (let t = 0; t < this.length; t += this.rnd() * 0.16) this.click(t, 1500 + this.rnd() * 2600, 0.016 * loud, 70, this.spread(0.9));
  }
  click(at, f, loud, long, pan) {
    const i0 = Math.floor(at * SR);
    for (let i = 0; i < long * 6; i++) this.put(i0 + i, (Math.sin((TAU * f * i) / SR) + this.spread(0.8)) * Math.exp(-i / long) * loud, pan, 0.25);
  }
  /** Fire: a low flutter and wood that cracks. */
  fire(loud = 1, near = 1) {
    this.air(0.7 * loud, 0.035, (s, k) => 0.55 + 0.3 * Math.sin(s * 7.3 + k) * Math.sin(s * 3.1) + this.rnd() * 0.1);
    for (let t = 0; t < this.length; t += 0.03 + this.rnd() * 0.42) {
      const many = this.rnd() > 0.86 ? 5 : 1;
      for (let k = 0; k < many; k++) this.click(t + this.rnd() * 0.09, 700 + this.rnd() * 3400, (0.05 + this.rnd() * 0.16) * loud * near, 20 + this.rnd() * 60, this.spread(0.6));
    }
  }
  /** Somebody who breathes in the dark, and tries not to be heard. */
  breathing(loud = 1, every = 3.9) {
    let k = 0;
    for (let t = 0.7; t < this.length - 3; t += every * (0.94 + this.rnd() * 0.12)) {
      const shaky = k++ % 4 === 2;
      for (const [off, long, f, l] of [[0, 1.15, 1500, 0.8], [1.6, 1.7, 900, 1]]) {
        const i0 = Math.floor((t + off) * SR);
        const c = 2 * Math.sin((Math.PI * f) / SR);
        let lo = 0;
        let ba = 0;
        let lo2 = 0;
        let ba2 = 0;
        for (let i = 0; i < long * SR; i++) {
          const s = i / SR / long;
          const x = this.spread(1);
          lo += c * ba;
          ba += c * (x - lo - 0.5 * ba);
          lo2 += c * 2.1 * ba2;
          ba2 += c * 2.1 * (x - lo2 - 0.6 * ba2);
          const env = Math.sin(Math.min(1, s * (off ? 1.7 : 1.05)) * Math.PI * (s < 0.6 || !off ? 1 : 1)) ** 1.4;
          const shake = shaky ? 0.7 + 0.3 * Math.sin(TAU * 8 * (i / SR)) : 1;
          const e = off ? Math.sin(Math.min(1, s ** 0.7) * Math.PI) ** 1.3 : env;
          this.put(i0 + i, (ba * 0.5 + ba2 * 0.24) * e * shake * l * loud * 0.3, 0.05, 0.16);
        }
      }
    }
  }

  // ---- Done ----

  /** Mixes in the hall, fades both ends, and writes music/<name>.m4a. `room` is how much hall there is. */
  finish(name, { room = 0.55, fadeIn = 0.4, fadeOut = 3.2, loud = -18 } = {}) {
    const wet = hall(this.send);
    const rms = (x) => Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length) || 1;
    const k = (rms(this.dry[0]) / rms(wet[0])) * room;
    const both = [0, 1].map((s) => {
      const o = new Float32Array(this.N);
      for (let i = 0; i < this.N; i++) o[i] = (this.dry[s][i] + wet[s][i] * k) * Math.min(1, i / SR / fadeIn) * Math.min(1, (this.N - i) / SR / fadeOut);
      return o;
    });
    save(name, both, process.argv.includes('keep'), loud);
    console.log(`${name}: ${this.length.toFixed(1)} s`);
  }
}
