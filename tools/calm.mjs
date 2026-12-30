// Writes the calm music for walking about: harp, low whistle, soft strings and wind. All of it is calculated here.
//   node tools/calm.mjs
import { chance, hall, save, SR } from './sound.mjs';

const rnd = chance(77);
const spread = (n) => (rnd() * 2 - 1) * n;
const D4 = 293.665;
const hz = (n) => D4 * 2 ** (n / 12);
const E = 0.315; // One eighth note. Six of them make a bar.
const BAR = E * 6;

// ---- The tune, in half steps above D, with lengths in eighths. An old-sounding scale: D dorian.
const A = [[[7, 3], [5, 1], [3, 2]], [[2, 4], [0, 2]], [[5, 3], [7, 1], [9, 2]], [[7, 6]], [[12, 3], [10, 1], [9, 2]], [[7, 3], [5, 3]], [[3, 2], [2, 2], [-2, 2]], [[0, 6]]];
const B = [[[12, 2], [14, 2], [15, 2]], [[14, 4], [10, 2]], [[12, 3], [9, 3]], [[7, 6]], [[9, 2], [10, 2], [12, 2]], [[7, 4], [5, 2]], [[3, 3], [2, 1], [-2, 2]], [[0, 6]]];
// Chords: the lowest note first, then what the harp picks from
const C = { Dm: [-12, 0, 3, 7], C: [-14, -2, 2, 5], G: [-19, -7, -3, 2], Am: [-17, -5, -2, 2], F: [-21, -9, 3, 7], Bb: [-16, -4, 0, 3] };
const CA = ['Dm', 'C', 'G', 'Am', 'F', 'C', 'Am', 'Dm'];
const CB = ['F', 'C', 'G', 'Dm', 'Bb', 'C', 'Am', 'Dm'];
const FORM = [
  { chords: ['Dm', 'Dm', 'C', 'Dm'], tune: null, harp: 0.8, strings: 0.35 },
  { chords: CA, tune: A, by: 'harp', harp: 0.75, strings: 0.45 },
  { chords: CA, tune: A, by: 'whistle', harp: 0.7, strings: 0.7 },
  { chords: CB, tune: B, by: 'whistle', harp: 0.75, strings: 1 },
  { chords: CB, tune: B, by: 'harp', harp: 0.6, strings: 0.6 },
  { chords: CA, tune: A, by: 'both', harp: 0.75, strings: 1 },
  { chords: ['Dm', 'C', 'Dm', 'Dm'], tune: null, harp: 0.65, strings: 0.45 },
];
const LEAD = 3;
const bars = FORM.reduce((n, f) => n + f.chords.length, 0);
const LENGTH = LEAD + bars * BAR + 7;
const N = Math.ceil(LENGTH * SR);
const dry = [new Float32Array(N), new Float32Array(N)];
const wetIn = new Float32Array(N);
const add = (i, v, pan, wet) => {
  dry[0][i] += v * Math.cos(((pan + 1) * Math.PI) / 4);
  dry[1][i] += v * Math.sin(((pan + 1) * Math.PI) / 4);
  wetIn[i] += v * wet;
};

/** A plucked string: a burst of noise that runs round and round and loses its edge. */
function pluck(at, n, loud, pan) {
  const f = hz(n);
  const size = SR / f;
  const len = Math.floor(size);
  const line = new Float32Array(len + 1);
  let soft = 0;
  for (let i = 0; i <= len; i++) {
    soft += (spread(1) - soft) * 0.42;
    line[i] = soft;
  }
  const i0 = Math.floor((at + spread(0.008)) * SR);
  const frac = size - len;
  const keep = 0.9985 - Math.max(0, n) * 0.00006;
  let p = 0;
  let last = 0;
  let body = 0;
  for (let i = 0; i < SR * 4.2 && i0 + i < N; i++) {
    const a = line[p];
    const b = line[(p + 1) % (len + 1)];
    const y = a * (1 - frac) + b * frac;
    line[p] = (y * 0.52 + last * 0.48) * keep;
    last = y;
    p = (p + 1) % (len + 1);
    body += (y - body) * 0.25;
    if (i0 + i >= 0) add(i0 + i, (y * 0.55 + body * 0.75) * loud * Math.min(1, i / 60), pan, 0.5);
  }
}

/** A low whistle: almost a pure tone, some breath, and a slow tremble on long notes. */
function whistle(at, n, long, loud, from) {
  const i0 = Math.floor(at * SR);
  const total = Math.floor((long + 0.12) * SR);
  let ph = 0;
  let f = hz(from ?? n);
  let air = 0;
  let air2 = 0;
  for (let i = 0; i < total && i0 + i < N; i++) {
    const s = i / SR;
    f += (hz(n) - f) * 0.0022;
    const held = Math.min(1, Math.max(0, (s - 0.35) / 0.5));
    ph += (f * (1 + 0.006 * held * Math.sin(2 * Math.PI * 5.1 * s))) / SR;
    const x = 2 * Math.PI * ph;
    air += (spread(1) - air) * 0.35;
    air2 += (air - air2) * 0.08;
    const env = Math.min(1, s / 0.07) * Math.min(1, Math.max(0, (long + 0.12 - s) / 0.14)) * (0.86 + 0.14 * Math.sin(2 * Math.PI * 4.6 * s) * held);
    add(i0 + i, (Math.sin(x) + 0.2 * Math.sin(2 * x) + 0.07 * Math.sin(3 * x) + (air - air2) * 0.22) * env * loud, 0.18, 0.85);
  }
}

/** Soft strings: three slightly different saws behind a dark filter. */
function strings(at, notes, long, loud) {
  const i0 = Math.floor((at - 0.35) * SR);
  const total = Math.floor((long + 1.1) * SR);
  notes.forEach((n, k) => {
    for (const d of [-0.07, 0.02, 0.08]) {
      let ph = rnd();
      let a = 0;
      let b = 0;
      const pan = (k - 1) * 0.5 + d * 3;
      const f = hz(n + d);
      for (let i = 0; i < total; i++) {
        const j = i0 + i;
        if (j < 0 || j >= N) continue;
        const s = i / SR;
        ph = (ph + (f * (1 + 0.002 * Math.sin(s * 28 + k))) / SR) % 1;
        a += (2 * ph - 1 - a) * 0.075;
        b += (a - b) * 0.075;
        add(j, b * 0.13 * loud * Math.min(1, s / 0.9) * Math.min(1, Math.max(0, (long + 1.1 - s) / 1)), pan, 0.8);
      }
    }
  });
}

let bar = 0;
for (const part of FORM) {
  part.chords.forEach((name, b) => {
    const t = LEAD + bar++ * BAR;
    const [low, one, two, three] = C[name];
    // The harp rolls up and comes back down
    pluck(t, low, 0.62 * part.harp, -0.15);
    const row = [one, two, three, one + 12, three, two];
    row.forEach((n, i) => (i || !part.tune) && pluck(t + i * E, n, (0.36 + (i === 3 ? 0.1 : 0)) * part.harp * (0.9 + rnd() * 0.2), -0.45 + i * 0.12));
    strings(t, [low + 12, one, two], BAR, part.strings);
    if (!part.tune) return;
    let at = t;
    let before = null;
    for (const [n, long] of part.tune[b]) {
      if (part.by !== 'whistle') pluck(at, n + 12, 0.6, 0.35);
      if (part.by !== 'harp') {
        // A quick step from above, the way pipers do it
        if (long >= 3 && rnd() < 0.75) whistle(at, n + 2, 0.055, 0.2, null);
        whistle(at + (long >= 3 ? 0.05 : 0), n, long * E * 0.97 - 0.03, 0.25, before);
        before = n;
      }
      at += long * E;
    }
  });
}
// ---- Wind over grass
for (const side of [0, 1]) {
  let a = 0;
  let b = 0;
  for (let i = 0; i < N; i++) {
    const s = i / SR;
    const open = 0.05 + 0.035 * Math.sin(s * 0.23 + side) * Math.sin(s * 0.11);
    a += (spread(1) - a) * open;
    b += (a - b) * open;
    dry[side][i] += b * 0.34 * (0.7 + 0.3 * Math.sin(s * 0.17 + side * 2));
  }
}
const wet = hall(wetIn);
const rms = (x) => Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length);
const k = (rms(dry[0]) / rms(wet[0])) * 0.55;
const both = [0, 1].map((s) => dry[s].map((v, i) => (v + wet[s][i] * k) * Math.min(1, i / SR / 1.5) * Math.min(1, (N - i) / SR / 4)));
save('calm', both, process.argv.includes('keep'));
console.log(`calm: ${LENGTH.toFixed(1)} s`);
