// Writes the game's own music: a slow men's chant with drone, bell, war drums, rain and thunder.
// Every sound is calculated here, so the music belongs to the game. Needs ffmpeg.
//   node tools/music.mjs chant   (the menu)
//   node tools/music.mjs march   (the places: heavier drums, the choir further away)
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const SR = 44100;
const MIX = {
  chant: { choir: 1, near: 0.62, drums: 0.62, from: 5, bell: 0.5, drone: 0.7, rain: 0.8, seed: 7 },
  march: { choir: 0.72, near: 0.34, drums: 1, from: 0, bell: 0.35, drone: 1, rain: 0.55, seed: 21 },
};
const name = process.argv[2] ?? 'chant';
const mix = MIX[name];
let seed = mix.seed;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const spread = (n) => (rnd() * 2 - 1) * n;

// ---- The song. Notes are half steps above the low D; lengths are beats; the letter is the vowel.
const BEAT = 1.12;
const D = 73.416;
const PHRASES = [
  { part: 'low', notes: [[12, 1.5, 'a'], [12, 1, 'e'], [15, 1, 'i'], [14, 1, 'a'], [12, 1, 'o'], [10, 1, 'o'], [12, 3.5, 'u']] },
  { part: 'low', notes: [[15, 1, 'o'], [17, 1, 'a'], [19, 2, 'a'], [17, 1, 'e'], [15, 1, 'i'], [13, 1, 'e'], [15, 1, 'o'], [14, 3.5, 'a']] },
  { part: 'fifth', notes: [[19, 1.5, 'a'], [19, 1, 'e'], [22, 1, 'i'], [19, 1, 'a'], [17, 1, 'o'], [15, 1, 'a'], [13, 2, 'e'], [12, 4, 'u']] },
  { part: 'fifth', notes: [[12, 1, 'e'], [15, 1, 'i'], [17, 1, 'o'], [19, 1, 'a'], [20, 2, 'a'], [19, 1, 'o'], [17, 1, 'e'], [19, 4, 'a']] },
  { part: 'all', notes: [[24, 2, 'a'], [22, 1, 'e'], [19, 1, 'a'], [20, 1, 'i'], [19, 1, 'o'], [17, 1, 'o'], [15, 1, 'a'], [17, 4, 'a']] },
  { part: 'all', notes: [[19, 1, 'a'], [22, 1, 'e'], [24, 2.5, 'a'], [25, 1, 'i'], [24, 1, 'a'], [22, 1, 'o'], [19, 1, 'e'], [19, 4.5, 'o']] },
  { part: 'all', notes: [[24, 1.5, 'a'], [22, 1, 'o'], [20, 1, 'a'], [19, 1, 'e'], [17, 1, 'i'], [15, 1, 'a'], [13, 2, 'e'], [12, 4.5, 'a']] },
  { part: 'low', notes: [[10, 1, 'o'], [12, 1, 'a'], [15, 1, 'e'], [13, 2, 'i'], [12, 5.5, 'u']] },
];
const LEAD = 9; // Seconds before the first voice
const REST = 1.9;
let clock = LEAD;
for (const p of PHRASES) {
  p.at = clock;
  p.long = p.notes.reduce((n, q) => n + q[1] * BEAT, 0);
  clock += p.long + REST * BEAT;
}
const LENGTH = clock + 9;
const N = Math.ceil(LENGTH * SR);
const buses = { choir: [new Float32Array(N), new Float32Array(N)], dry: [new Float32Array(N), new Float32Array(N)], hall: new Float32Array(N) };
const add = (bus, i, v, pan) => {
  bus[0][i] += v * Math.cos(((pan + 1) * Math.PI) / 4);
  bus[1][i] += v * Math.sin(((pan + 1) * Math.PI) / 4);
};

// ---- The choir: a buzzing throat behind five resonances that shape the vowel
const VOWELS = {
  a: [[600, 0, 60], [1040, -7, 70], [2250, -9, 110], [2450, -9, 120], [2750, -20, 130]],
  e: [[400, 0, 40], [1620, -12, 80], [2400, -9, 100], [2800, -12, 120], [3100, -18, 120]],
  i: [[250, 0, 60], [1750, -30, 90], [2600, -16, 100], [3050, -22, 120], [3340, -28, 120]],
  o: [[400, 0, 40], [750, -11, 80], [2400, -21, 100], [2600, -20, 120], [2900, -40, 120]],
  u: [[350, 0, 40], [600, -20, 80], [2400, -32, 100], [2675, -28, 120], [2950, -36, 120]],
};
function sing(phrase, shift, loud, pan) {
  const size = 1 + spread(0.055); // Longer and shorter throats
  const tune = 2 ** (spread(9) / 1200);
  const late = 0.05 + rnd() * 0.09;
  const rate = 4.7 + rnd() * 0.8;
  const wobble = 0.0035 + rnd() * 0.003;
  const breath = 0.012 + rnd() * 0.012;
  const start = Math.floor((phrase.at + late) * SR);
  const total = Math.floor((phrase.long + 0.5) * SR);
  const marks = [];
  let t = 0;
  for (const [n, len, v] of phrase.notes) {
    marks.push({ t: t + spread(0.03), f: D * 2 ** ((n + shift) / 12), v: VOWELS[v], long: len });
    t += len * BEAT;
  }
  const band = Array.from({ length: 5 }, () => ({ y1: 0, y2: 0, f: 500, g: 0, b: 80 }));
  let phase = rnd();
  let f = marks[0].f;
  let soft = 0;
  let k = 0;
  let drift = 0;
  let c = [];
  for (let i = 0; i < total; i++) {
    const s = i / SR;
    while (k + 1 < marks.length && s >= marks[k + 1].t) k++;
    if (i % 64 === 0) {
      drift = drift * 0.995 + spread(0.0004);
      const v = marks[k].v;
      c = band.map((q, j) => {
        const ease = 0.02;
        q.f += (v[j][0] * size - q.f) * ease * (i === 0 ? 50 : 1);
        q.g += (10 ** (v[j][1] / 20) - q.g) * ease * (i === 0 ? 50 : 1);
        q.b += (v[j][2] - q.b) * ease;
        const r = Math.exp((-Math.PI * q.b) / SR);
        return [2 * r * Math.cos((2 * Math.PI * q.f) / SR), -r * r, (1 - r) * Math.sqrt(1 - 2 * r * Math.cos((4 * Math.PI * q.f) / SR) + r * r) * q.g];
      });
    }
    f += (marks[k].f - f) * 0.00035; // The voice slides from note to note
    const held = Math.min(1, Math.max(0, (s - marks[k].t - 0.35) / 0.8));
    const hz = f * tune * (1 + drift + Math.sin(2 * Math.PI * rate * s) * wobble * held);
    const dt = hz / SR;
    phase += dt;
    if (phase >= 1) phase -= 1;
    // A saw without harsh corners, made darker, plus a little air
    let saw = 2 * phase - 1;
    if (phase < dt) saw -= -((phase / dt - 1) ** 2);
    else if (phase > 1 - dt) saw -= ((phase - 1) / dt + 1) ** 2;
    soft += (saw - soft) * 0.3;
    const x = soft + spread(breath);
    let y = 0;
    for (let j = 0; j < 5; j++) {
      const q = band[j];
      const o = c[j][2] * x + c[j][0] * q.y1 + c[j][1] * q.y2;
      q.y2 = q.y1;
      q.y1 = o;
      y += o;
    }
    // Swell in, dip a little between notes, fade out at the end of the breath
    const since = s - marks[k].t;
    const left = phrase.long + 0.3 - s;
    const env = Math.min(1, s / 0.28) * Math.max(0, Math.min(1, left / 0.9)) * (k ? 0.72 + 0.28 * Math.min(1, since / 0.16) : 1) * (1 + 0.16 * Math.sin(Math.min(1, since / (marks[k].long * BEAT)) * Math.PI));
    const at = start + i;
    if (at < N) add(buses.choir, at, y * env * loud, pan);
  }
}
for (const p of PHRASES) {
  // Basses carry the tune. Later others join a fifth or an octave away, as monks did.
  const rows = { low: [[0, 5, 1]], fifth: [[0, 5, 1], [-5, 3, 0.72]], all: [[0, 5, 1], [-5, 3, 0.75], [-12, 4, 1]] }[p.part];
  for (const [shift, voices, loud] of rows) for (let v = 0; v < voices; v++) sing(p, shift, loud * (0.8 + rnd() * 0.4), ((v + 0.5) / voices) * 1.5 - 0.75 + spread(0.1));
}

// ---- Drone: low strings that breathe
for (const [n, loud] of [[0, 1], [0.06, 0.9], [7, 0.5], [7.05, 0.42], [12, 0.3], [-12, 0.55]]) {
  const f = D * 2 ** (n / 12);
  const pan = spread(0.7);
  let ph = rnd();
  let l1 = 0;
  let l2 = 0;
  const slow = 0.03 + rnd() * 0.04;
  const off = rnd() * 6;
  for (let i = 0; i < N; i++) {
    const s = i / SR;
    ph = (ph + (f * (1 + 0.0012 * Math.sin(s * 0.7 + off))) / SR) % 1;
    const open = 0.012 + 0.012 * (0.5 + 0.5 * Math.sin(2 * Math.PI * slow * s + off));
    l1 += (2 * ph - 1 - l1) * open;
    l2 += (l1 - l2) * open;
    add(buses.dry, i, l2 * 0.34 * loud * mix.drone * Math.min(1, s / 4 + 0.25), pan);
  }
}

// ---- War drums, a bell, thunder
const boom = (at, loud, pitch = 1) => {
  const i0 = Math.floor(at * SR);
  let ph = 0;
  let skin = 0;
  const pan = spread(0.25);
  for (let i = 0; i < SR * 2.4 && i0 + i < N; i++) {
    const s = i / SR;
    ph += ((44 + 52 * Math.exp(-s * 17)) * pitch) / SR;
    skin += (spread(1) - skin) * 0.09;
    const v = (Math.sin(2 * Math.PI * ph) * Math.exp(-s * 2.6) * 0.9 + skin * Math.exp(-s * 26) * 1.5) * loud * Math.min(1, s / 0.004);
    add(buses.dry, i0 + i, v * 0.5, pan);
    buses.hall[i0 + i] += v * 0.34;
  }
};
const bell = (at, loud) => {
  const i0 = Math.floor(at * SR);
  const parts = [[0.5, 1, 0.22], [1, 0.8, 0.35], [1.19, 0.55, 0.5], [1.5, 0.35, 0.6], [2, 0.5, 0.7], [2.52, 0.24, 1.1], [3.01, 0.2, 1.5], [4.1, 0.12, 2.2]];
  for (let i = 0; i < SR * 9 && i0 + i < N; i++) {
    const s = i / SR;
    let v = 0;
    for (const [m, a, d] of parts) v += Math.sin(2 * Math.PI * D * 4 * m * s) * a * Math.exp(-s * d);
    v *= loud * 0.055 * Math.min(1, s / 0.003);
    add(buses.dry, i0 + i, v * 0.35, 0.35);
    buses.hall[i0 + i] += v;
  }
};
const thunder = (at, loud) => {
  const i0 = Math.floor(at * SR);
  let a = 0;
  let b = 0;
  const rolls = Array.from({ length: 7 }, () => [rnd() * 4.5, 0.3 + rnd() * 0.8, 0.4 + rnd() * 0.6]);
  const pan = spread(0.8);
  for (let i = 0; i < SR * 8 && i0 + i < N; i++) {
    const s = i / SR;
    a += (spread(1) - a) * 0.018;
    b += (a - b) * 0.03;
    let e = 0;
    for (const [t, w, l] of rolls) if (s > t) e += l * Math.min(1, (s - t) / 0.12) * Math.exp(-(s - t) / w);
    const v = b * e * loud * 7 * Math.min(1, (8 - s) / 2);
    add(buses.dry, i0 + i, v, pan);
    buses.hall[i0 + i] += v * 0.3;
  }
};
PHRASES.forEach((p, i) => {
  if (i % 2 === 0) bell(p.at - 2.2, mix.bell);
  if (i >= mix.from) {
    // One heavy step and two lighter ones, over and over
    const bar = BEAT * 4;
    const end = (PHRASES[i + 1]?.at ?? LENGTH - 7) - 0.05;
    for (let t = p.at; t < end; t += bar) {
      boom(t, mix.drums);
      if (t + BEAT * 2 < end) boom(t + BEAT * 2, mix.drums * 0.55, 1.12);
      if (t + BEAT * 2.5 < end) boom(t + BEAT * 2.5, mix.drums * 0.7, 1.06);
    }
  } else if (i >= mix.from - 2) boom(p.at, mix.drums * 0.8);
});
for (const [at, l] of [[1.2, 0.8], [LENGTH * 0.36, 0.55], [LENGTH * 0.61, 1], [LENGTH - 13, 0.75]]) thunder(at, l * mix.rain);

// ---- Rain and wind
for (const side of [0, 1]) {
  let hiss = 0;
  let wind = 0;
  let w2 = 0;
  const off = side * 2.1;
  for (let i = 0; i < N; i++) {
    const s = i / SR;
    const n = spread(1);
    hiss += (n - hiss) * 0.42;
    wind += (n - wind) * 0.02;
    w2 += (wind - w2) * 0.05;
    const gust = 0.6 + 0.4 * Math.sin(s * 0.21 + off) * Math.sin(s * 0.083 + 1);
    buses.dry[side][i] += ((n - hiss) * 0.012 * (0.75 + 0.25 * Math.sin(s * 0.13 + off)) + w2 * 0.5 * gust) * mix.rain;
  }
}

// ---- A stone hall: eight echoes that feed each other
function hall(input) {
  const long = [1557, 1789, 2053, 2311, 2617, 2903, 3251, 3571].map((n) => Math.round(n * 1.55));
  const lines = long.map((n) => new Float32Array(n));
  const at = long.map(() => 0);
  const low = long.map(() => 0);
  const out = [new Float32Array(N), new Float32Array(N)];
  const pre = Math.floor(0.045 * SR);
  for (let i = 0; i < N; i++) {
    const y = lines.map((l, j) => l[at[j]]);
    const sum = y.reduce((a, v) => a + v, 0) / 4;
    const x = i >= pre ? input[i - pre] : 0;
    for (let j = 0; j < 8; j++) {
      const back = y[j] - sum;
      low[j] += (back - low[j]) * 0.52;
      lines[j][at[j]] = x + low[j] * 0.945;
      at[j] = (at[j] + 1) % long[j];
    }
    out[0][i] = y[0] - y[2] + y[4] - y[6];
    out[1][i] = y[1] - y[3] + y[5] - y[7];
  }
  return out;
}
// Open the voices up: more of everything above the chest tone
for (const side of buses.choir) {
  let a = 0;
  let b = 0;
  for (let i = 0; i < N; i++) {
    a += (side[i] - a) * 0.075;
    b += (side[i] - b) * 0.018;
    side[i] += (side[i] - a) * 2.1 - b * 0.35;
  }
}
const send = new Float32Array(N);
for (let i = 0; i < N; i++) send[i] = (buses.choir[0][i] + buses.choir[1][i]) * 0.5 * mix.choir * 1.1 + buses.hall[i];
const wet = hall(send);

// ---- Mix, and tell how loud each part is
const rms = (a) => 20 * Math.log10(Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length) + 1e-9);
const parts = { choir: rms(buses.choir[0]) , dry: rms(buses.dry[0]), hall: rms(wet[0]) };
const CHOIR = 10 ** ((-21 - parts.choir) / 20);
const DRY = 10 ** ((-29.5 - parts.dry) / 20);
const WET = 10 ** ((-24 - parts.hall) / 20);
const out = new Int16Array(N * 2);
const both = [0, 1].map((s) => {
  const o = new Float32Array(N);
  for (let i = 0; i < N; i++) o[i] = buses.choir[s][i] * CHOIR * mix.near * 1.4 * mix.choir + buses.dry[s][i] * DRY + wet[s][i] * WET;
  return o;
});
let peak = 0;
for (const o of both) for (const v of o) peak = Math.max(peak, Math.abs(v));
for (let i = 0; i < N; i++) for (const s of [0, 1]) out[i * 2 + s] = Math.round(Math.tanh((both[s][i] / peak) * 1.5) * 0.9 * 32767);
console.log(`${name}: ${LENGTH.toFixed(1)} s, choir ${parts.choir.toFixed(1)}, dry ${parts.dry.toFixed(1)}, hall ${parts.hall.toFixed(1)} dB before mixing, peak ${peak.toFixed(2)}`);

const head = Buffer.alloc(44);
head.write('RIFF', 0); head.writeUInt32LE(36 + out.byteLength, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(out.byteLength, 40);
mkdirSync('music', { recursive: true });
writeFileSync(`music/${name}.wav`, Buffer.concat([head, Buffer.from(out.buffer)]));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `music/${name}.wav`, '-af', 'loudnorm=I=-18:TP=-2:LRA=11', '-ar', '44100', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', `music/${name}.m4a`]);
if (!process.argv.includes('keep')) rmSync(`music/${name}.wav`);
