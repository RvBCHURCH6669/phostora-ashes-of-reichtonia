import { add, glowing, mat, turnAxes, pitch, type Material, type Shape, type V3 } from './bake';
import { dim } from './colour';
import { plaited, stepped } from './knot';
import { noise3 } from './noise';
import { LAND, WORLD } from './worldMap';

// Things of the road: horse and wagon, and what stands in burnt villages, on a cold beach and in a hall full of kings.

const TAU = Math.PI * 2;
const wood = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 5, v * 14, w * 5, 3) - 0.5) * 0.4 });
const fur = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 18, v * 9, w * 14, 6) - 0.5) * 0.28 });

/** A heavy horse in harness, its chest at `y`. */
function horse(clip: string, t: number, y: number, colour: number): Shape[] {
  const s: Shape[] = [];
  const coat = fur(colour);
  const dark = fur(dim(colour, 0.7));
  const mane = mat(0x2a2026, { pattern: (u, v) => (noise3(u * 9, v * 30, 2) - 0.5) * 0.4 });
  const strap = mat(0x4a2c20);
  const walk = clip === 'walk';
  const up = walk ? Math.abs(Math.sin(t * TAU)) * 0.02 : Math.sin(t * TAU) * 0.006;
  const B = (p: V3): V3 => add(p, [0, y, up]);
  s.push({ k: 'egg', c: B([0, -0.62, 0.84]), r: [0.24, 0.56, 0.25], m: coat, part: 1 }, { k: 'egg', c: B([0, -0.16, 0.88]), r: [0.24, 0.27, 0.29], m: coat, part: 1 }, { k: 'egg', c: B([0, -1.06, 0.88]), r: [0.25, 0.27, 0.27], m: coat, part: 1 });
  const nod = walk ? Math.sin(t * TAU * 2) * 0.03 : 0;
  s.push({ k: 'tube', a: B([0, -0.02, 0.98]), b: B([0, 0.3, 1.36 + nod]), ra: 0.19, rb: 0.115, m: coat, part: 2 });
  s.push({ k: 'tube', a: B([0, 0.27, 1.38 + nod]), b: B([0, 0.6, 1.14 + nod]), ra: 0.115, rb: 0.075, m: coat, part: 3 }, { k: 'egg', c: B([0, 0.61, 1.13 + nod]), r: [0.075, 0.07, 0.07], m: dark, part: 3 });
  for (const x of [-1, 1]) s.push({ k: 'tube', a: B([x * 0.06, 0.24, 1.46 + nod]), b: B([x * 0.08, 0.23, 1.58 + nod]), ra: 0.035, rb: 0.01, m: coat, part: 4 }, { k: 'dab', c: B([x * 0.1, 0.4, 1.34 + nod]), r: 0.025, m: mat(0x140c18) });
  for (let i = 0; i < 5; i++) s.push({ k: 'egg', c: B([0, 0.2 - i * 0.075, 1.45 - i * 0.075 + nod]), r: [0.045, 0.09, 0.09], m: mane, part: 5 });
  // Collar and traces
  s.push({ k: 'drum', c: B([0, 0.03, 1.0]), r: 0.25, h: 0.05, axes: turnAxes((p) => pitch(p, 0.7)), m: strap, part: 6 });
  for (const x of [-1, 1]) s.push({ k: 'tube', a: B([x * 0.27, 0.05, 0.9]), b: B([x * 0.36, -1.7, 0.62]), ra: 0.03, rb: 0.03, m: wood(0x7a5236), part: 7 });
  const legs: [number, number, number][] = [[0.14, -0.08, 0], [-0.14, -0.08, 0.5], [0.14, -1.06, 0.75], [-0.14, -1.06, 0.25]];
  legs.forEach(([x, yy, phase], i) => {
    const q = (t + phase) * TAU;
    const fwd = walk ? Math.sin(q) * 0.22 : 0;
    const lift = walk ? Math.max(0, Math.cos(q)) * 0.14 : 0;
    const back = i > 1;
    const top = B([x, yy, 0.72]);
    const knee: V3 = [x * 1.04, y + yy + fwd * 0.55 + (back ? -0.09 : 0.03), 0.4 + lift * 0.6];
    const heel: V3 = [x * 1.04, y + yy + fwd * 0.95 + (back ? -0.03 : 0), 0.12 + lift];
    s.push({ k: 'tube', a: top, b: knee, ra: 0.115, rb: 0.062, m: coat, part: 10 + i }, { k: 'tube', a: knee, b: heel, ra: 0.06, rb: 0.055, m: dark, part: 10 + i });
    s.push({ k: 'egg', c: add(heel, [0, 0.01, -0.04]), r: [0.085, 0.09, 0.07], m: fur(0xd8d0c8), part: 14 + i });
  });
  const wag = Math.sin(t * TAU) * 0.05;
  s.push({ k: 'tube', a: B([0, -1.3, 0.98]), b: B([wag, -1.46, 0.44]), ra: 0.07, rb: 0.04, m: mane, part: 8 });
  return s;
}

/** An open wagon with straw in it, wide enough for eight people who sit close. */
export function wagon(clip: string, t: number): Shape[] {
  const s = horse(clip, t, 1.72, 0x8a6a50);
  const plank = wood(0x8a6040);
  const dark = wood(0x5e4030);
  const iron = mat(0x4a4562, { shine: 0.5 });
  s.push({ k: 'box', c: [0, -1.02, 0.6], r: [0.52, 1.02, 0.045], m: dark, part: 40 });
  s.push({ k: 'box', c: [0, -1.02, 0.67], r: [0.47, 0.96, 0.035], m: mat(0xc8a45c, { pattern: (u, v) => (noise3(u * 40, v * 14, 2) - 0.5) * 0.6 }), part: 41 });
  for (const x of [-1, 1]) {
    s.push({ k: 'box', c: [x * 0.55, -1.02, 0.74], r: [0.03, 1.04, 0.13], m: plank, part: 42 + (x > 0 ? 1 : 0) });
    for (const y of [-1.98, -1.02, -0.06]) s.push({ k: 'box', c: [x * 0.585, y, 0.72], r: [0.02, 0.035, 0.2], m: iron, part: 44 });
    for (const y of [-1.62, -0.42]) {
      // Wheels: a rim, a hub and spokes that turn
      const c: V3 = [x * 0.68, y, 0.36];
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const b = ((i + 1) / n) * TAU;
        s.push({ k: 'tube', a: add(c, [0, Math.cos(a) * 0.33, Math.sin(a) * 0.33]), b: add(c, [0, Math.cos(b) * 0.33, Math.sin(b) * 0.33]), ra: 0.045, rb: 0.045, m: dark, part: 46 });
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI - (clip === 'walk' ? t * Math.PI * 0.66 : 0);
        s.push({ k: 'tube', a: add(c, [0, Math.cos(a) * 0.31, Math.sin(a) * 0.31]), b: add(c, [0, -Math.cos(a) * 0.31, -Math.sin(a) * 0.31]), ra: 0.026, rb: 0.026, m: plank, part: 47 });
      }
      s.push({ k: 'egg', c: add(c, [x * 0.02, 0, 0]), r: [0.06, 0.07, 0.07], m: iron, part: 48 });
    }
  }
  for (const y of [-2.06, 0.02]) s.push({ k: 'box', c: [0, y, 0.74], r: [0.55, 0.03, 0.13], m: plank, part: 45 });
  s.push({ k: 'box', c: [0, 0.12, 0.92], r: [0.44, 0.14, 0.03], m: plank, part: 49 });
  return s;
}

/** Where the little banners stand on the map, from 0 to 1 across and down: red is lost, blue and green still hold. */
const PINS: readonly (readonly [number, number, 'lost' | 'blue' | 'green'])[] = [
  [0.375, 0.485, 'lost'], [0.455, 0.54, 'lost'], [0.35, 0.645, 'lost'], [0.31, 0.755, 'lost'],
  [0.245, 0.545, 'green'], [0.225, 0.37, 'blue'], [0.58, 0.85, 'blue'], [0.84, 0.79, 'blue'], [0.7, 0.36, 'blue'],
];
const PENNONS = { lost: 0xd02432, blue: 0x3a78f0, green: 0x2fae58 };
/** The table in the Azure Sanctum: a ring of pale stone, and the map of the world let into it. */
export function roundTable(): Shape[] {
  const R = 2.4;
  const M = 2.1;
  const top = 0.835;
  const s: Shape[] = [];
  const stone = mat(0xd8d4e0, { pattern: (u, v, w) => (noise3(u * 6, v * 6, w * 6, 4) - 0.5) * 0.22 });
  s.push({ k: 'drum', c: [0, 0, 0.34], r: 1.8, h: 0.34, m: mat(0x9a96ac, { pattern: (u, v) => (Math.sin(Math.atan2(u, v) * 28) > 0.5 ? -0.22 : 0) }), part: 1 });
  const land = Object.fromEntries(Object.entries(LAND).map(([k, c]) => [k, [c, c, c, c, c, c, c]]));
  const gold = mat(0xd8b050).ramp;
  const blue = mat(0x3a62b8).ramp;
  s.push({
    k: 'drum', c: [0, 0, 0.76], r: R, h: 0.075, part: 2,
    m: { ...stone, paint: (u, v, w) => {
      const far = Math.hypot(u, v);
      if (w < 0.05) return null;
      if (far < M) return land[WORLD[Math.min(WORLD.length - 1, Math.floor(((v + M) / (2 * M)) * WORLD.length))]![Math.min(71, Math.floor(((u + M) / (2 * M)) * 72))]!]!;
      if (far < M + 0.05 || far > R - 0.04) return gold;
      return plaited(Math.atan2(u, v) * 38, (far - M - 0.05) * 21, 4.4) > 1 ? blue : null;
    } },
  });
  for (const [x, y, side] of PINS) {
    const [u, v] = [(x * 2 - 1) * M, (y * 2 - 1) * M];
    const cloth = mat(PENNONS[side], {}, 3);
    s.push({ k: 'tube', a: [u, v, top], b: [u, v, top + 0.36], ra: 0.022, rb: 0.022, m: mat(0x2a1c18), part: 20 });
    s.push({ k: 'box', c: [u + 0.095, v + 0.01, top + 0.28], r: [0.085, 0.02, 0.07], m: cloth, part: 21 });
  }
  // Candles on the rim
  for (const a of [0.55, 1.75, 2.75, 3.55, 4.55, 5.7]) {
    const [x, y] = [Math.sin(a) * (R - 0.13), Math.cos(a) * (R - 0.13)];
    s.push({ k: 'drum', c: [x, y, 0.92], r: 0.05, h: 0.09, m: mat(0xf4ecd8), part: 5 }, { k: 'egg', c: [x, y, 1.07], r: [0.034, 0.034, 0.06], m: glowing(0xffd070), part: 6 });
  }
  return s;
}

/** Two rails of a wooden fence. A broken one lies half on the ground. */
export function railing(broken = false): Shape[] {
  const s: Shape[] = [];
  const m = wood(broken ? 0x5a4438 : 0x8a6a4c);
  for (const x of [-0.92, 0, 0.92]) s.push({ k: 'tube', a: [x, 0, 0], b: [x + (broken && x > 0 ? 0.25 : 0), 0, broken && x > 0 ? 0.35 : 0.72], ra: 0.06, rb: 0.05, m, part: 1 });
  s.push({ k: 'tube', a: [-1, 0.04, 0.56], b: [broken ? 0.1 : 1, 0.04, broken ? 0.5 : 0.56], ra: 0.04, rb: 0.04, m, part: 2 }, { k: 'tube', a: [-1, 0.04, 0.28], b: [1, 0.04, broken ? 0.02 : 0.28], ra: 0.04, rb: 0.04, m, part: 3 });
  return s;
}
/** A well with a small roof. */
export function well(): Shape[] {
  const stone = mat(0x8a8494, { pattern: (u, v, w) => (Math.sin(Math.atan2(u, v) * 9) * Math.sin(w * 26) > 0.4 ? -0.2 : 0.02) });
  const s: Shape[] = [{ k: 'drum', c: [0, 0, 0.28], r: 0.62, h: 0.28, m: stone, part: 1 }, { k: 'drum', c: [0, 0, 0.56], r: 0.46, h: 0.02, m: mat(0x141020), part: 2 }];
  for (const x of [-1, 1]) s.push({ k: 'tube', a: [x * 0.56, 0, 0.4], b: [x * 0.56, 0, 1.4], ra: 0.05, rb: 0.05, m: wood(0x6a4a38), part: 3 }, { k: 'box', c: [0, x * 0.24, 1.52], r: [0.78, 0.34, 0.035], axes: turnAxes((p: V3): V3 => pitch(p, x * 0.62)), m: wood(0x7a3a30), part: 4 });
  s.push({ k: 'tube', a: [-0.56, 0, 1.2], b: [0.56, 0, 1.2], ra: 0.04, rb: 0.04, m: wood(0x6a4a38), part: 5 }, { k: 'tube', a: [0.1, 0, 1.2], b: [0.1, 0, 0.85], ra: 0.012, rb: 0.012, m: mat(0xc8b48a), part: 6 }, { k: 'drum', c: [0.1, 0, 0.78], r: 0.1, h: 0.09, m: wood(0x8a6040), part: 7 });
  return s;
}
/** A cross by the road, with flowers that somebody still brings. */
export function shrine(): Shape[] {
  const stone = mat(0xa8a0a8, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 5) - 0.5) * 0.3 });
  return [
    { k: 'box', c: [0, 0, 0.14], r: [0.42, 0.3, 0.14], m: stone, part: 1 }, { k: 'box', c: [0, 0, 0.36], r: [0.28, 0.2, 0.1], m: stone, part: 2 },
    { k: 'box', c: [0, 0, 1.1], r: [0.085, 0.075, 0.68], m: stone, part: 3 }, { k: 'box', c: [0, 0, 1.36], r: [0.34, 0.07, 0.08], m: stone, part: 4 },
    { k: 'egg', c: [-0.2, 0.3, 0.33], r: [0.07, 0.06, 0.06], m: mat(0xe86a7a), part: 5 }, { k: 'egg', c: [-0.08, 0.32, 0.32], r: [0.06, 0.05, 0.05], m: mat(0xf4d060), part: 6 }, { k: 'egg', c: [0.24, 0.28, 0.36], r: [0.05, 0.05, 0.09], m: glowing(0xffb050), part: 7 },
  ];
}
/** A figure of straw in a field. */
export function scarecrow(): Shape[] {
  const straw = mat(0xd8b05a, { pattern: (u, v, w) => (noise3(u * 40, v * 40, w * 10, 5) - 0.5) * 0.6 });
  const coat = mat(0x6a3a3a, { pattern: (u, v, w) => (noise3(u * 12, v * 12, w * 12, 4) - 0.5) * 0.3 });
  return [
    { k: 'tube', a: [0, 0, 0], b: [0, 0, 1.5], ra: 0.035, rb: 0.035, m: wood(0x6a4a38), part: 1 }, { k: 'tube', a: [-0.6, 0, 1.12], b: [0.6, 0, 1.16], ra: 0.03, rb: 0.03, m: wood(0x6a4a38), part: 1 },
    { k: 'egg', c: [0, 0, 0.95], r: [0.2, 0.13, 0.3], m: coat, part: 2 }, { k: 'tube', a: [0, 0, 1.12], b: [-0.46, 0, 1.1], ra: 0.09, rb: 0.08, m: coat, part: 3 }, { k: 'tube', a: [0, 0, 1.12], b: [0.46, 0, 1.13], ra: 0.09, rb: 0.08, m: coat, part: 3 },
    { k: 'egg', c: [-0.58, 0, 1.08], r: [0.1, 0.05, 0.06], m: straw, part: 4 }, { k: 'egg', c: [0.58, 0, 1.12], r: [0.1, 0.05, 0.06], m: straw, part: 4 },
    { k: 'egg', c: [0, 0.02, 1.42], r: [0.14, 0.14, 0.16], m: mat(0xc8a878), part: 5 }, { k: 'dab', c: [-0.05, 0.15, 1.45], r: 0.025, m: mat(0x140c18) }, { k: 'dab', c: [0.06, 0.15, 1.45], r: 0.025, m: mat(0x140c18) },
    { k: 'drum', c: [0, 0, 1.55], r: 0.26, h: 0.02, m: straw, part: 6 }, { k: 'egg', c: [0, 0, 1.62], r: [0.13, 0.13, 0.1], m: straw, part: 6 },
  ];
}
/** Fishing nets hung up to dry. */
export function nets(): Shape[] {
  const s: Shape[] = [];
  const net = mat(0x8a8a78, { pattern: (u, _v, w) => (Math.abs(((u * 9 + w * 9 + 40) % 1) - 0.5) < 0.14 || Math.abs(((u * 9 - w * 9 + 40) % 1) - 0.5) < 0.14 ? 0.25 : -0.55) });
  for (const x of [-0.95, 0.95]) s.push({ k: 'tube', a: [x, 0, 0], b: [x, 0, 1.3], ra: 0.045, rb: 0.035, m: wood(0x6a5040), part: 1 });
  s.push({ k: 'tube', a: [-1.05, 0, 1.26], b: [1.05, 0, 1.26], ra: 0.035, rb: 0.035, m: wood(0x7a5a44), part: 1 }, { k: 'box', c: [0, 0.02, 0.82], r: [0.86, 0.012, 0.42], m: net, part: 2 });
  for (const x of [-0.6, -0.1, 0.45]) s.push({ k: 'egg', c: [x, 0.06, 0.4], r: [0.07, 0.06, 0.06], m: mat(0xd87a3a), part: 3 });
  return s;
}
/** A rowing boat pulled up on the sand, seen from the front. */
export function beached(): Shape[] {
  const plank = wood(0x7a5642);
  return [
    { k: 'form', c: [0, 0, 0.32], r: [1.5, 0.56, 0.36], m: plank, part: 1, f: (x, y, z) => {
      const half = 0.52 * Math.sqrt(Math.max(0, 1 - (x / 1.45) ** 2)) * (0.62 + z * 1.1);
      const outside = Math.max(Math.abs(y) - half, Math.abs(z) - 0.3 - Math.abs(x) * 0.06);
      return z > -0.16 ? Math.max(outside, half - 0.09 - Math.abs(y)) : outside;
    } },
    { k: 'box', c: [-0.4, 0, 0.46], r: [0.09, 0.42, 0.025], m: wood(0x9a7452), part: 2 }, { k: 'box', c: [0.5, 0, 0.46], r: [0.09, 0.4, 0.025], m: wood(0x9a7452), part: 2 },
    { k: 'tube', a: [-1.1, 0.5, 0.62], b: [0.9, 0.62, 0.1], ra: 0.03, rb: 0.03, m: wood(0xa8845c), part: 3 },
  ];
}
/** The whole of one, seen from the field: twenty rungs against the outer wall of Midstad. */
export function siegeLadder(): Shape[] {
  const s: Shape[] = [];
  const pole = wood(0x4a3026);
  for (const x of [-0.34, 0.34]) s.push({ k: 'tube', a: [x, 1.5, 0], b: [x, 0.1, 4.9], ra: 0.07, rb: 0.06, m: pole, part: 1 });
  for (let i = 0; i < 13; i++) {
    const k = (i + 0.6) / 13;
    s.push({ k: 'tube', a: [-0.36, 1.5 - k * 1.4, k * 4.9], b: [0.36, 1.5 - k * 1.4, k * 4.9], ra: 0.045, rb: 0.045, m: wood(i % 4 ? 0x7a5438 : 0xb8a888), part: 2 });
  }
  for (const x of [-0.34, 0.34]) s.push({ k: 'tube', a: [x, 0.1, 4.85], b: [x, -0.24, 4.6], ra: 0.06, rb: 0.03, m: mat(0x4a4562, { shine: 0.5 }), part: 3 });
  return s;
}
/** The top of a ladder that somebody has put against the wall. */
export function ladder(): Shape[] {
  const s: Shape[] = [];
  const pole = wood(0x5a3a2c);
  for (const x of [-0.27, 0.27]) s.push({ k: 'tube', a: [x, -0.25, -0.1], b: [x, 0.1, 1.25], ra: 0.05, rb: 0.045, m: pole, part: 1 });
  for (let i = 0; i < 4; i++) s.push({ k: 'tube', a: [-0.27, -0.2 + i * 0.08, 0.12 + i * 0.3], b: [0.27, -0.2 + i * 0.08, 0.12 + i * 0.3], ra: 0.035, rb: 0.035, m: wood(0x7a5438), part: 2 });
  // Two iron hooks that bite into the stone
  for (const x of [-0.27, 0.27]) s.push({ k: 'tube', a: [x, 0.1, 1.2], b: [x, 0.34, 1.02], ra: 0.05, rb: 0.03, m: mat(0x4a4562, { shine: 0.5 }), part: 3 });
  return s;
}
/** What is left of a cart: the bed on its side, one wheel in the mud, and what fell out. */
export function wreck(): Shape[] {
  const s: Shape[] = [];
  const plank = wood(0x7a5438);
  const dark = wood(0x4a3228);
  const iron = mat(0x4a4562, { shine: 0.5 });
  const lean: V3 = [0.82, 0, 0.57];
  // The bed leans on the axle that is left
  for (let i = 0; i < 5; i++) {
    const y = -0.5 + i * 0.25;
    s.push({ k: 'tube', a: [-0.72, y, 0.06 + (i === 3 ? 0.1 : 0)], b: [0.5 - (i === 3 ? 0.5 : 0), y, 0.06 + 1.22 * lean[2]], ra: 0.115, rb: 0.115, m: i % 2 ? plank : dark, part: 1 + i });
  }
  s.push({ k: 'tube', a: [-0.3, -0.66, 0.4], b: [-0.3, 0.66, 0.4], ra: 0.05, rb: 0.05, m: dark, part: 7 }, { k: 'tube', a: [0.34, -0.66, 0.74], b: [0.34, 0.66, 0.74], ra: 0.05, rb: 0.05, m: dark, part: 7 });
  for (const [c, flat] of [[[-0.95, 0.72, 0.08], true], [[0.36, 0.76, 0.42], false]] as const) {
    const at = (a: number, r: number): V3 => (flat ? [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]] : [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r]);
    for (let i = 0; i < 10; i++) if (flat || i !== 2) s.push({ k: 'tube', a: at((i / 10) * TAU, 0.38), b: at(((i + 1) / 10) * TAU, 0.38), ra: 0.05, rb: 0.05, m: dark, part: 10 });
    for (let i = 0; i < 3; i++) s.push({ k: 'tube', a: at((i / 3) * Math.PI, 0.36), b: at((i / 3) * Math.PI + Math.PI, 0.36), ra: 0.028, rb: 0.028, m: plank, part: 11 });
    s.push({ k: 'egg', c: [...c] as V3, r: [0.07, 0.07, 0.07], m: iron, part: 12 });
  }
  // A shaft, a sack that burst, and a pot
  s.push({ k: 'tube', a: [0.4, -0.3, 0.5], b: [1.25, -0.55, 0.05], ra: 0.04, rb: 0.03, m: plank, part: 13 });
  s.push({ k: 'egg', c: [0.92, 0.45, 0.13], r: [0.26, 0.2, 0.14], m: mat(0xb8a078, { pattern: (u, v) => (noise3(u * 14, v * 14, 2) - 0.5) * 0.3 }), part: 14 });
  s.push({ k: 'egg', c: [-0.2, 0.95, 0.1], r: [0.13, 0.13, 0.11], m: mat(0x9a5a40, { shine: 0.3 }), part: 15 });
  return s;
}
/** A burnt tree: black, bare, and still a little warm inside. */
export function charred(look: number): Shape[] {
  const s: Shape[] = [];
  const bark = mat(0x2c2026, { pattern: (u, v, w) => (noise3(u * 9, v * 20, w * 9, 5 + look) > 0.68 ? 0.4 : -0.1) });
  const ember = glowing(0xff7a2a);
  const lean = (look - 1) * 0.12;
  const top: V3 = [lean, 0, 1.7 + (look % 2) * 0.35];
  s.push({ k: 'tube', a: [0, 0, 0], b: top, ra: 0.16, rb: 0.08, m: bark, part: 1 });
  const twigs: [number, number, number, number][] = look === 0 ? [[0.9, -0.7, 0.1, 0.6], [1.2, 0.6, 0.1, 0.7], [1.6, -0.35, 0, 0.7]] : look === 1 ? [[0.8, 0.75, 0, 0.5], [1.3, -0.6, 0.1, 0.6], [1.7, 0.4, 0, 0.7], [1.9, -0.3, 0, 0.5]] : [[0.7, -0.6, 0.2, 0.3], [1.3, 0.5, 0, 0.6]];
  for (const [z, x, y, up] of twigs) {
    const a: V3 = [lean * (z / top[2]), 0, z];
    const b: V3 = [a[0] + x, y, z + up];
    s.push({ k: 'tube', a, b, ra: 0.075, rb: 0.03, m: bark, part: 2 }, { k: 'tube', a: b, b: [b[0] + x * 0.35, y, b[2] + 0.3], ra: 0.03, rb: 0.012, m: bark, part: 2 }, { k: 'tube', a: [a[0] + x * 0.6, y * 0.6, z + up * 0.6], b: [a[0] + x * 0.75, y, z + up * 1.3], ra: 0.03, rb: 0.012, m: bark, part: 2 });
  }
  s.push({ k: 'dab', c: [0.03, 0.17, 0.5], r: 0.03, m: ember }, { k: 'dab', c: [-0.05, 0.16, 0.85], r: 0.025, m: ember });
  return s;
}

/** The throne of Aeriador: white stone and silver, blue cushions, and the crescent above the back. */
export function throne(): Shape[] {
  const stone = mat(0xf0ecf4, { shine: 0.35, pattern: (u, v, w) => (noise3(u * 7, v * 7, w * 7, 4) - 0.5) * 0.14 });
  const silver = mat(0xd0daf0, { shine: 0.9 });
  const gold = mat(0xe8b84a, { shine: 0.8 });
  const blue = mat(0x2c56b0, { pattern: (u, v) => Math.sin(u * 40) * Math.sin(v * 40) * 0.12 });
  const s: Shape[] = [
    { k: 'box', c: [0, 0, 0.17], r: [0.5, 0.36, 0.17], m: { ...stone, paint: (u, _v, w) => (Math.abs(w) < 0.1 ? mat(stepped((u + 1) * 26, (w + 0.1) * 26, 5.2)).ramp : null) }, part: 1 }, { k: 'box', c: [0, 0.03, 0.39], r: [0.36, 0.32, 0.055], m: blue, part: 2 },
    { k: 'box', c: [0, -0.34, 0.95], r: [0.42, 0.06, 0.78], m: stone, part: 3 }, { k: 'box', c: [0, -0.27, 0.92], r: [0.3, 0.02, 0.5], m: blue, part: 4 },
  ];
  for (const x of [-1, 1]) {
    s.push({ k: 'box', c: [x * 0.44, 0.02, 0.52], r: [0.075, 0.34, 0.2], m: stone, part: 5 }, { k: 'box', c: [x * 0.44, 0.02, 0.74], r: [0.095, 0.37, 0.035], m: gold, part: 6 }, { k: 'egg', c: [x * 0.44, 0.38, 0.72], r: [0.09, 0.07, 0.09], m: gold, part: 7 });
    s.push({ k: 'tube', a: [x * 0.4, -0.34, 1.6], b: [x * 0.4, -0.34, 1.92], ra: 0.05, rb: 0.025, m: silver, part: 8 }, { k: 'egg', c: [x * 0.4, -0.34, 1.97], r: [0.05, 0.05, 0.07], m: gold, part: 8 });
  }
  for (let i = 0; i < 14; i++) {
    const a = 0.75 + (i / 13) * 4.8;
    s.push({ k: 'egg', c: [Math.cos(a) * 0.2, -0.33, 1.98 + Math.sin(a) * 0.2], r: [0.028 + Math.sin((i / 13) * Math.PI) * 0.034, 0.035, 0.028 + Math.sin((i / 13) * Math.PI) * 0.034], m: silver, part: 9 });
  }
  return s;
}
