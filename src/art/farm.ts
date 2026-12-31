import { hash2 } from '../core/rng';
import { glowing, mat, pitch, turnAxes, type Material, type Shape, type V3 } from './bake';
import { noise3 } from './noise';

// Small things of a village: what people sit on, drink from, push, grow and hang out to dry.

const wood = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 7, v * 22, w * 22, 5) - 0.5) * 0.34 });
const rock = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 5) - 0.5) * 0.36 });
const cloth = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 3) - 0.5) * 0.3 });
const leaf = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 13, v * 13, w * 13, 4) - 0.5) * 0.8 });
const straw = mat(0xd8b45a, { pattern: (u, v, w) => (noise3(u * 34, v * 34, w * 9, 5) - 0.5) * 0.6 });
const IRON = mat(0x5a5a68, { shine: 0.6 });

/** The great wheel beside a mill, seen from the side. It turns with the water. */
export function millwheel(t: number): Shape[] {
  const s: Shape[] = [];
  const m = wood(0x7a5a40);
  const wet = wood(0x54443a);
  const R = 1.5;
  const turn = (t / 8) * Math.PI * 2;
  const at = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, 1.25 + Math.sin(a) * r];
  for (const y of [-0.3, 0.3]) {
    for (let i = 0; i < 16; i++) s.push({ k: 'tube', a: at((i / 16) * Math.PI * 2, R, y), b: at(((i + 1) / 16) * Math.PI * 2, R, y), ra: 0.075, rb: 0.075, m, part: y < 0 ? 1 : 5 });
    for (let i = 0; i < 4; i++) s.push({ k: 'tube', a: at(turn + (i * Math.PI) / 4, R, y), b: at(turn + (i * Math.PI) / 4 + Math.PI, R, y), ra: 0.05, rb: 0.05, m, part: y < 0 ? 2 : 6 });
  }
  for (let i = 0; i < 8; i++) {
    const a = turn + (i / 8) * Math.PI * 2;
    s.push({ k: 'box', c: at(a, R + 0.02, 0), r: [0.17, 0.33, 0.035], axes: turnAxes((p: V3): V3 => [p[0] * Math.cos(a) - p[2] * Math.sin(a), p[1], p[0] * Math.sin(a) + p[2] * Math.cos(a)]), m: Math.sin(a) < -0.2 ? wet : m, part: 3 });
  }
  s.push({ k: 'tube', a: [0, -0.7, 1.25], b: [0, 0.5, 1.25], ra: 0.13, rb: 0.13, m: wood(0x5a4030), part: 7 }, { k: 'egg', c: [0, 0.52, 1.25], r: [0.1, 0.06, 0.1], m: IRON, part: 8 });
  return s;
}
export function bench(): Shape[] {
  const m = wood(0x8a6a4c);
  return [{ k: 'box', c: [0, 0, 0.42], r: [0.72, 0.2, 0.045], m, part: 1 }, ...[-0.55, 0.55].map((x): Shape => ({ k: 'box', c: [x, 0, 0.2], r: [0.06, 0.17, 0.2], m: rock(0x9a9088), part: 2 }))];
}
export function trough(): Shape[] {
  return [
    { k: 'box', c: [0, 0, 0.26], r: [0.8, 0.27, 0.2], m: rock(0x9a9490), part: 1 }, { k: 'box', c: [0, 0, 0.45], r: [0.7, 0.18, 0.02], m: mat(0x5a88a8, { shine: 0.9 }), part: 2 },
    ...[-0.6, 0.6].map((x): Shape => ({ k: 'box', c: [x, 0, 0.05], r: [0.12, 0.24, 0.07], m: rock(0x7a7470), part: 3 })),
  ];
}
/** Straw skeps on a board, and somebody small who is always busy. */
export function beehive(): Shape[] {
  const s: Shape[] = [{ k: 'box', c: [0, 0, 0.4], r: [0.72, 0.24, 0.04], m: wood(0x7a5a40), part: 1 }, ...[-0.6, 0.6].map((x): Shape => ({ k: 'tube', a: [x, 0, 0], b: [x, 0, 0.4], ra: 0.05, rb: 0.05, m: wood(0x6a4a34), part: 2 }))];
  for (const x of [-0.36, 0.36]) for (const [z, r] of [[0.52, 0.27], [0.66, 0.25], [0.8, 0.19], [0.92, 0.1]] as const) s.push({ k: 'egg', c: [x, 0, z], r: [r, r * 0.92, 0.09], m: straw, part: 3 + Math.round(z * 10) });
  for (const x of [-0.36, 0.36]) s.push({ k: 'dab', c: [x, 0.25, 0.54], r: 0.05, m: mat(0x1c1418) });
  return s;
}
export function handcart(): Shape[] {
  const m = wood(0x8a6040);
  const s: Shape[] = [{ k: 'box', c: [0, 0, 0.55], r: [0.6, 0.36, 0.06], m, part: 1 }];
  for (const y of [-0.36, 0.36]) s.push({ k: 'box', c: [0, y, 0.72], r: [0.6, 0.03, 0.14], m, part: 2 });
  for (const x of [-0.6, 0.6]) s.push({ k: 'box', c: [x, 0, 0.7], r: [0.03, 0.36, 0.12], m, part: 3 });
  for (let i = 0; i < 12; i++) {
    const p = (q: number): V3 => [-0.18 + Math.cos(q) * 0.36, 0.42, 0.37 + Math.sin(q) * 0.36];
    s.push({ k: 'tube', a: p((i / 12) * 6.283), b: p(((i + 1) / 12) * 6.283), ra: 0.045, rb: 0.045, m: wood(0x5a4030), part: 4 });
  }
  for (let i = 0; i < 3; i++) s.push({ k: 'tube', a: [-0.18 + Math.cos(i * 1.05) * 0.34, 0.42, 0.37 + Math.sin(i * 1.05) * 0.34], b: [-0.18 - Math.cos(i * 1.05) * 0.34, 0.42, 0.37 - Math.sin(i * 1.05) * 0.34], ra: 0.025, rb: 0.025, m: wood(0x6a4a34), part: 5 });
  for (const y of [-0.26, 0.26]) s.push({ k: 'tube', a: [0.55, y, 0.56], b: [1.15, y, 0.5], ra: 0.035, rb: 0.03, m, part: 6 });
  for (const [x, y, z, c] of [[-0.3, 0, 0.72, 0xd8703a], [0.02, 0.1, 0.76, 0x7a9a44], [0.3, -0.05, 0.74, 0xd8b45a], [-0.1, -0.16, 0.8, 0x9ab84c], [0.24, 0.16, 0.7, 0xc8503a]] as const) s.push({ k: 'egg', c: [x, y, z], r: [0.16, 0.14, 0.12], m: leaf(c), part: 7 });
  return s;
}
/** A wall of field stones without mortar, two metres of it. `along` runs away from us instead of across. */
export function drywall(along = false): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 9; i++) for (let row = 0; row < 3; row++) {
    const k = -0.92 + i * 0.23 + (row % 2) * 0.1;
    const r = 0.13 + hash2(i, row, 3) * 0.05;
    const p: V3 = along ? [(hash2(i, row, 5) - 0.5) * 0.1, k, 0.12 + row * 0.19] : [k, (hash2(i, row, 5) - 0.5) * 0.1, 0.12 + row * 0.19];
    s.push({ k: 'egg', c: p, r: along ? [0.17, r, 0.12] : [r, 0.17, 0.12], m: rock([0x9a9088, 0x8a8488, 0xa89c8c][(i + row) % 3]!), part: 1 + ((i + row * 2) % 5) });
  }
  return s;
}
/** Rails that run away from us, for the sides of a field. */
export function railside(broken = false): Shape[] {
  const m = wood(broken ? 0x5a4438 : 0x8a6a4c);
  const s: Shape[] = [];
  for (const y of [-0.92, 0, 0.92]) s.push({ k: 'tube', a: [0, y, 0], b: [broken && y > 0 ? 0.3 : 0, y, broken && y > 0 ? 0.3 : 0.72], ra: 0.06, rb: 0.05, m, part: 1 });
  for (const z of [0.56, 0.28]) s.push({ k: 'tube', a: [0.04, -1.02, z], b: [0.04, broken ? 0.1 : 1.02, broken ? z * 0.6 : z], ra: 0.042, rb: 0.042, m, part: 2 });
  return s;
}
/** A low wattle fence around a garden. */
export function wattle(): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 7; i++) s.push({ k: 'tube', a: [-0.96 + i * 0.32, 0, 0], b: [-0.96 + i * 0.32, 0, 0.56 + (i % 2) * 0.05], ra: 0.035, rb: 0.03, m: wood(0x6a4c38), part: 1 });
  for (let row = 0; row < 5; row++) s.push({ k: 'tube', a: [-1, row % 2 ? 0.035 : -0.02, 0.1 + row * 0.09], b: [1, row % 2 ? 0.035 : -0.02, 0.1 + row * 0.09], ra: 0.04, rb: 0.04, m: wood(row % 2 ? 0x9a7a56 : 0x866448), part: 2 + (row % 2) });
  return s;
}
/** Vines on wires: two metres of a vineyard. In autumn colours, with grapes on them, or burnt. */
export function vines(look: number): Shape[] {
  const s: Shape[] = [];
  const dead = look === 2;
  for (const x of [-0.9, 0, 0.9]) s.push({ k: 'tube', a: [x, 0, 0], b: [x, 0, 1.05], ra: 0.045, rb: 0.035, m: wood(dead ? 0x2e2426 : 0x6a4c38), part: 1 });
  if (dead) return [...s, { k: 'tube', a: [-0.9, 0, 0.8], b: [0.2, 0, 0.7], ra: 0.03, rb: 0.02, m: wood(0x2e2426), part: 2 }, { k: 'tube', a: [0.9, 0, 0.6], b: [0.5, 0, 0.3], ra: 0.03, rb: 0.02, m: wood(0x2e2426), part: 2 }];
  for (let i = 0; i < 16; i++) {
    const x = -0.98 + (i / 15) * 1.96;
    const z = 0.62 + Math.sin(i * 2.1) * 0.2 + hash2(i, look, 3) * 0.14;
    s.push({ k: 'egg', c: [x, (hash2(i, 2, 5) - 0.5) * 0.18, z], r: [0.17, 0.15, 0.16], m: leaf([0x5a8a3c, 0x6c9a40, 0x4c7a34][i % 3]!), part: 3 + (i % 3) });
  }
  for (let i = 0; i < 6; i++) s.push({ k: 'egg', c: [-0.8 + i * 0.32, 0.17, 0.44 + (i % 2) * 0.09], r: [0.07, 0.06, 0.12], m: mat(look ? 0x9ac04c : 0x5a2a7a, { shine: 0.5 }), part: 8 });
  return s;
}
/** A row of whatever the kitchen needs: cabbages, leeks, pumpkins. */
export function greens(look: number): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 5; i++) {
    const x = -0.8 + i * 0.4;
    if (look === 0) s.push({ k: 'egg', c: [x, 0, 0.13], r: [0.17, 0.16, 0.13], m: leaf(0x8ab85a), part: 1 + (i % 2) }, { k: 'egg', c: [x, 0.04, 0.2], r: [0.1, 0.1, 0.08], m: mat(0xc0dc90), part: 3 });
    else if (look === 1) for (const d of [-0.06, 0.02, 0.09]) s.push({ k: 'tube', a: [x + d, 0, 0], b: [x + d * 2.4, 0.02, 0.44], ra: 0.03, rb: 0.012, m: mat(0x5a9a50), part: 1 + (i % 2) });
    else s.push({ k: 'egg', c: [x, 0, 0.14], r: [0.17, 0.15, 0.13], m: mat(0xe0802c, { pattern: (u, v) => Math.sin(Math.atan2(u, v) * 8) * 0.24 }), part: 1 + (i % 2) }, { k: 'tube', a: [x, 0, 0.24], b: [x + 0.03, 0, 0.34], ra: 0.025, rb: 0.02, m: wood(0x5a7a38), part: 3 });
  }
  return s;
}
/** Sheaves that lean on each other. */
export function sheaves(): Shape[] {
  return [[-0.24, 0.05], [0.24, 0.02], [0, -0.16], [0.02, 0.2]].flatMap(([x, y], i): Shape[] => [
    { k: 'tube', a: [x! * 1.5, y! * 1.5, 0], b: [x! * 0.4, y! * 0.3, 0.72], ra: 0.2, rb: 0.1, m: straw, part: 1 + i }, { k: 'egg', c: [x! * 0.3, y! * 0.2, 0.86], r: [0.17, 0.15, 0.16], m: straw, part: 1 + i }, { k: 'drum', c: [x! * 0.75, y! * 0.7, 0.46], r: 0.15, h: 0.03, m: wood(0x8a6a3a), part: 6 },
  ]);
}
/** A haystack as tall as a man, with a pole through it. */
export function haystack(): Shape[] {
  return [{ k: 'egg', c: [0, 0, 0.5], r: [0.98, 0.8, 0.62], m: straw, part: 1 }, { k: 'egg', c: [0, 0, 1.05], r: [0.7, 0.58, 0.6], m: straw, part: 1 }, { k: 'egg', c: [0.02, 0, 1.55], r: [0.34, 0.3, 0.34], m: straw, part: 1 }, { k: 'tube', a: [0, 0, 1.6], b: [0.03, 0, 2.1], ra: 0.035, rb: 0.03, m: wood(0x6a4a34), part: 2 }];
}
/** A stone from a road of the old empire, with a number on it. */
export function milestone(): Shape[] {
  return [{ k: 'tube', a: [0, 0, 0], b: [0, 0, 0.9], ra: 0.2, rb: 0.17, m: rock(0xb8ae9c), part: 1 }, { k: 'egg', c: [0, 0, 0.9], r: [0.17, 0.17, 0.1], m: rock(0xb8ae9c), part: 1 }, ...[-0.06, 0, 0.06].map((x): Shape => ({ k: 'tube', a: [x, 0.19, 0.5], b: [x, 0.19, 0.68], ra: 0.014, rb: 0.014, m: mat(0x4a4038), part: 2 }))];
}
/** A finger post: a board with a point, for a fork in the road. */
export function waysign(): Shape[] {
  const m = wood(0x8a6a4c);
  return [{ k: 'tube', a: [0, 0, 0], b: [0, 0, 1.5], ra: 0.06, rb: 0.05, m, part: 1 }, { k: 'box', c: [-0.3, 0.05, 1.26], r: [0.42, 0.03, 0.11], m: wood(0xb08a5c), part: 2 }, { k: 'tube', a: [-0.7, 0.05, 1.26], b: [-0.86, 0.05, 1.26], ra: 0.1, rb: 0.01, m: wood(0xb08a5c), part: 2 }, { k: 'box', c: [-0.34, 0.09, 1.26], r: [0.28, 0.01, 0.02], m: mat(0x3a2418), part: 3 }, { k: 'egg', c: [0, 0, 1.52], r: [0.07, 0.07, 0.06], m, part: 1 }];
}
export function grave(look: number): Shape[] {
  const m = rock(look ? 0x9a9498 : 0xb0a89c);
  if (look) return [{ k: 'box', c: [0, 0, 0.34], r: [0.07, 0.06, 0.34], m, part: 1 }, { k: 'box', c: [0, 0, 0.5], r: [0.22, 0.06, 0.06], m, part: 1 }, { k: 'egg', c: [0.1, 0.2, 0.06], r: [0.08, 0.06, 0.06], m: leaf(0xd86a80), part: 2 }];
  return [{ k: 'box', c: [0, 0, 0.26], r: [0.22, 0.07, 0.26], m, part: 1 }, { k: 'egg', c: [0, 0, 0.52], r: [0.22, 0.07, 0.14], m, part: 1 }, { k: 'egg', c: [-0.08, 0.2, 0.06], r: [0.09, 0.06, 0.06], m: leaf(0xf0d060), part: 2 }];
}
/** For those who did not come back: a broken column with names, a wreath, and candles that somebody keeps burning. */
export function memorial(): Shape[] {
  const m = rock(0xd8ccb8);
  const s: Shape[] = [{ k: 'box', c: [0, 0, 0.12], r: [0.95, 0.7, 0.12], m, part: 1 }, { k: 'box', c: [0, 0, 0.34], r: [0.7, 0.5, 0.1], m, part: 2 }, { k: 'tube', a: [0, 0, 0.4], b: [0, 0, 1.9], ra: 0.34, rb: 0.3, m: mat(0xe0d4c0, { pattern: (u, v) => Math.sin(Math.atan2(u, v) * 12) * 0.2 }), part: 3 }, { k: 'egg', c: [0.08, 0, 1.92], r: [0.3, 0.3, 0.16], m, part: 4 }];
  for (let i = 0; i < 12; i++) s.push({ k: 'egg', c: [Math.cos((i / 12) * 6.283) * 0.26, 0.36, 1.2 + Math.sin((i / 12) * 6.283) * 0.26], r: [0.08, 0.05, 0.08], m: leaf(i % 3 ? 0x5a8a3c : 0xd8b44a), part: 5 });
  for (const [x, y] of [[-0.6, 0.55], [-0.36, 0.62], [0.42, 0.6], [0.64, 0.5]] as const) s.push({ k: 'drum', c: [x, y, 0.32], r: 0.05, h: 0.09, m: mat(0xf4ecd8), part: 6 }, { k: 'egg', c: [x, y, 0.46], r: [0.034, 0.034, 0.06], m: glowing(0xffd070), part: 7 });
  return s;
}
/** A tub of flowers in front of a door. */
export function flowers(look: number): Shape[] {
  const c = [[0xe04858, 0xf4a0b0], [0xf0d050, 0xf8f0d0], [0x7a6ad8, 0xc0b0f4]][look]!;
  const s: Shape[] = [{ k: 'tube', a: [0, 0, 0], b: [0, 0, 0.26], ra: 0.22, rb: 0.27, m: wood(0x8a5c3c), part: 1 }, { k: 'egg', c: [0, 0, 0.34], r: [0.28, 0.25, 0.16], m: leaf(0x4c8a38), part: 2 }];
  for (let i = 0; i < 11; i++) s.push({ k: 'egg', c: [Math.cos(i * 2.4) * 0.2, Math.sin(i * 2.4) * 0.16 + 0.04, 0.44 + hash2(i, look, 3) * 0.12], r: [0.06, 0.055, 0.055], m: mat(c[i % 2]!), part: 3 + (i % 3) });
  return s;
}
/** A rowing boat on the river, with its oars in. It rocks a little. */
export function rowboat(t: number): Shape[] {
  const up = Math.sin(t * 6.283) * 0.03;
  const plank = wood(0x9a6c48);
  const s: Shape[] = [{ k: 'box', c: [0, 0, 0.1 + up], r: [0.95, 0.3, 0.05], m: wood(0x6a4630), part: 1 }];
  // Two sides that meet at both ends, plank over plank
  const n = 9;
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
    const at = (k: number): V3 => [-1.2 + (k / n) * 2.4, e * 0.44 * Math.sin(Math.min(1, Math.max(0, k / n)) * Math.PI) ** 0.6, 0.24 + up + Math.abs(k / n - 0.5) ** 2 * 0.5];
    const [a, b] = [at(i), at(i + 1)];
    s.push({ k: 'tube', a, b, ra: 0.1, rb: 0.1, m: plank, part: e < 0 ? 2 : 5 }, { k: 'tube', a: [a[0], a[1], a[2] + 0.12], b: [b[0], b[1], b[2] + 0.12], ra: 0.045, rb: 0.045, m: wood(0xc09468), part: e < 0 ? 3 : 6 });
  }
  for (const x of [-0.42, 0.34]) s.push({ k: 'box', c: [x, 0, 0.27 + up], r: [0.11, 0.38, 0.025], m: wood(0xb08a5c), part: 4 });
  s.push({ k: 'tube', a: [-0.8, 0.06, 0.38 + up], b: [0.85, -0.08, 0.4 + up], ra: 0.03, rb: 0.026, m: wood(0xd0ac78), part: 7 });
  return s;
}
/** Flat stones at the edge of the water, a basket, and shirts that are nearly clean. */
export function washing(): Shape[] {
  return [
    { k: 'egg', c: [-0.4, 0.1, 0.08], r: [0.5, 0.34, 0.12], m: rock(0xa8a098), part: 1 }, { k: 'egg', c: [0.45, 0.02, 0.08], r: [0.42, 0.3, 0.12], m: rock(0x948c88), part: 2 }, { k: 'egg', c: [-0.45, 0.06, 0.22], r: [0.26, 0.2, 0.07], m: cloth(0xf4f0e8), part: 3 },
    { k: 'tube', a: [0.42, -0.02, 0.16], b: [0.42, -0.02, 0.42], ra: 0.17, rb: 0.23, m: straw, part: 4 }, { k: 'egg', c: [0.42, -0.02, 0.46], r: [0.2, 0.18, 0.1], m: cloth(0xc86a5a), part: 5 },
  ];
}
/** The stone edge of a bridge, one metre and a half of it, with a flat top. */
export function parapet(along = false): Shape[] {
  const m = rock(0xb0a494);
  const s: Shape[] = [];
  for (let i = 0; i < 4; i++) for (const z of [0.18, 0.5]) {
    const k = -0.57 + i * 0.38 + (z > 0.3 ? 0.08 : -0.06);
    s.push({ k: 'box', c: along ? [0, k, z] : [k, 0, z], r: along ? [0.2, 0.185, 0.155] : [0.185, 0.2, 0.155], m: rock([0xb0a494, 0xa09688, 0xbcb0a0][(i + (z > 0.3 ? 1 : 0)) % 3]!), part: 1 + ((i + (z > 0.3 ? 2 : 0)) % 4) });
  }
  s.push({ k: 'box', c: [0, 0, 0.71], r: along ? [0.26, 0.8, 0.06] : [0.8, 0.26, 0.06], m, part: 6 });
  return s;
}
/** Two posts and a rope over a wooden footbridge. */
export function handrail(): Shape[] {
  const m = wood(0x7a5a40);
  return [...[-0.9, 0, 0.9].map((x): Shape => ({ k: 'tube', a: [x, 0, 0], b: [x, 0, 0.8], ra: 0.05, rb: 0.04, m, part: 1 })), ...[-1, 1].map((e): Shape => ({ k: 'tube', a: [e < 0 ? -0.9 : 0, 0, 0.74], b: [e < 0 ? 0 : 0.9, 0, 0.74], ra: 0.028, rb: 0.028, m: wood(0xc0a070), part: 2 }))];
}
/** Hens go in here at night. */
export function coop(): Shape[] {
  const s: Shape[] = [{ k: 'box', c: [0, 0, 0.62], r: [0.55, 0.42, 0.3], m: mat(0x9a6c48, { pattern: (u) => (Math.abs(((u * 6 + 20) % 1) - 0.5) > 0.42 ? -0.4 : 0.02) }), part: 1 }];
  for (const x of [-0.48, 0.48]) s.push({ k: 'tube', a: [x, 0.3, 0], b: [x, 0.3, 0.36], ra: 0.05, rb: 0.05, m: wood(0x6a4a34), part: 2 });
  for (const e of [-1, 1]) s.push({ k: 'box', c: [0, e * 0.24, 1.04], r: [0.66, 0.32, 0.03], axes: turnAxes((p: V3): V3 => pitch(p, e * 0.55)), m: straw, part: 3 });
  s.push({ k: 'box', c: [0.12, 0.44, 0.58], r: [0.13, 0.02, 0.16], m: mat(0x1c1418), part: 4 }, { k: 'box', c: [0.14, 0.72, 0.2], r: [0.1, 0.36, 0.02], axes: turnAxes((p: V3): V3 => pitch(p, 0.62)), m: wood(0x8a6a4c), part: 5 });
  return s;
}
/** A lantern on a post that burns all night, with an iron arm. */
export function streetlight(): Shape[] {
  const m = wood(0x5a4232);
  return [{ k: 'tube', a: [0, 0, 0], b: [0, 0, 1.9], ra: 0.065, rb: 0.05, m, part: 1 }, { k: 'box', c: [0, 0, 0.12], r: [0.13, 0.13, 0.12], m: rock(0x9a9088), part: 2 }, { k: 'tube', a: [0, 0, 1.78], b: [0.42, 0.02, 1.84], ra: 0.03, rb: 0.026, m: IRON, part: 3 }, { k: 'tube', a: [0.4, 0.02, 1.84], b: [0.4, 0.02, 1.7], ra: 0.014, rb: 0.014, m: IRON, part: 3 }, { k: 'box', c: [0.4, 0.02, 1.55], r: [0.095, 0.095, 0.12], m: glowing(0xffc860), part: 4 }, { k: 'box', c: [0.4, 0.02, 1.7], r: [0.125, 0.125, 0.03], m: IRON, part: 5 }, { k: 'box', c: [0.4, 0.02, 1.41], r: [0.11, 0.11, 0.02], m: IRON, part: 5 }];
}
/** Something is buried or hidden here: an old chest, shut or open. */
export function chest(open: boolean): Shape[] {
  const m = wood(0x7a4c30);
  const band = mat(0xc8983c, { shine: 0.7 });
  const s: Shape[] = [{ k: 'box', c: [0, 0, 0.24], r: [0.42, 0.28, 0.22], m, part: 1 }];
  for (const x of [-0.32, 0, 0.32]) s.push({ k: 'box', c: [x, 0.01, 0.24], r: [0.04, 0.285, 0.225], m: band, part: 2 });
  if (open) s.push({ k: 'box', c: [0, -0.3, 0.66], r: [0.42, 0.05, 0.24], m, part: 3 }, { k: 'box', c: [0, 0, 0.44], r: [0.36, 0.22, 0.03], m: glowing(0xffd870), part: 4 });
  else s.push({ k: 'tube', a: [-0.42, 0, 0.46], b: [0.42, 0, 0.46], ra: 0.27, rb: 0.27, m, part: 3 }, ...[-0.32, 0, 0.32].map((x): Shape => ({ k: 'tube', a: [x - 0.04, 0, 0.46], b: [x + 0.04, 0, 0.46], ra: 0.285, rb: 0.285, m: band, part: 4 })), { k: 'box', c: [0, 0.29, 0.44], r: [0.06, 0.03, 0.08], m: band, part: 5 });
  return s;
}
/** Skins on a frame, for a camp of people who do not pay for things. */
export function hides(): Shape[] {
  const m = wood(0x5a4030);
  return [...[-0.8, 0.8].map((x): Shape => ({ k: 'tube', a: [x, 0, 0], b: [x * 0.94, 0, 1.35], ra: 0.05, rb: 0.04, m, part: 1 })), { k: 'tube', a: [-0.86, 0, 1.3], b: [0.86, 0, 1.3], ra: 0.04, rb: 0.04, m, part: 1 }, { k: 'egg', c: [0, 0.02, 0.8], r: [0.56, 0.04, 0.42], m: cloth(0x9a7250), part: 2 }, { k: 'egg', c: [0, 0.05, 0.8], r: [0.38, 0.04, 0.28], m: cloth(0xd8b894), part: 3 }];
}
