import { mat, turnAxes, type Axes, type Material, type Shape, type V3 } from './bake';
import { noise3 } from './noise';
import { hash2 } from '../core/rng';

// What grows, lies and is worked on in the open world: everything one can gather, the undergrowth of a deep forest, what the
// sea washes up, and the work places of the small settlements. Sizes in metres; y points toward us, z up.

const grain = (colour: number, seed = 3): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 4, v * 16, w * 16, seed) - 0.5) * 0.42 });
const rough = (colour: number, seed = 9, k = 0.55): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 5, v * 5, w * 5, seed) - 0.5) * k });
const bark = grain(0x6a4c3a, 4);
const pale = grain(0xb08a5c, 5);
const oak = grain(0x7a5638, 6);
const grey = grain(0x8c8274, 7);
const stone = rough(0x86847e);
const moss = rough(0x587a3c, 12, 0.5);
const leaf = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 11, v * 11, w * 11, 5) - 0.5) * 0.5 });
const iron = mat(0x52565e, { shine: 0.6 });
const rope = grain(0xa89468, 2);
const box = (c: V3, r: V3, m: Material, part: number, axes?: Axes): Shape => ({ k: 'box', c, r, m, part, axes });
const egg = (c: V3, r: V3, m: Material, part: number): Shape => ({ k: 'egg', c, r, m, part });
const tube = (a: V3, b: V3, ra: number, rb: number, m: Material, part: number): Shape => ({ k: 'tube', a, b, ra, rb, m, part });
const dab = (c: V3, r: number, m: Material): Shape => ({ k: 'dab', c, r, m });

/** Discs that look to the side, and discs that look at us. */
const LYING = turnAxes(([x, y, z]) => [z, y, -x]);
const FACING = turnAxes(([x, y, z]) => [x, z, -y]);

// ---- To gather

/** A dead tree that still stands, with the mark of an axe. Or the stump of it. */
export function timber(full: boolean): Shape[] {
  if (!full) return [{ k: 'drum', c: [0, 0, 0.16], r: 0.25, h: 0.32, m: bark, part: 1, top: 0.94 }, { k: 'drum', c: [0, 0, 0.325], r: 0.2, h: 0.02, m: pale, part: 2 }, tube([0.2, 0.08, 0.06], [0.46, 0.2, 0.02], 0.07, 0.03, bark, 3), tube([-0.2, 0.04, 0.06], [-0.42, -0.06, 0.02], 0.07, 0.03, bark, 4), egg([0.5, 0.3, 0.03], [0.07, 0.03, 0.02], pale, 5), egg([-0.34, 0.34, 0.03], [0.06, 0.03, 0.02], pale, 6)];
  const s: Shape[] = [tube([0, 0, 0], [0.04, 0, 1.7], 0.21, 0.13, bark, 1), tube([0.04, 0, 1.7], [-0.05, 0, 2.5], 0.13, 0.06, bark, 1), tube([0.02, 0, 1.3], [0.52, 0.02, 1.95], 0.07, 0.025, bark, 2), tube([0.36, 0.01, 1.72], [0.66, 0, 1.78], 0.03, 0.014, bark, 2), tube([0.02, 0, 1.55], [-0.46, 0.04, 2.1], 0.06, 0.02, bark, 3), tube([-0.02, 0, 2.1], [0.2, 0, 2.6], 0.035, 0.014, bark, 4), tube([0.17, 0.06, 0.05], [0.4, 0.16, 0.01], 0.07, 0.03, bark, 5), tube([-0.17, 0.04, 0.05], [-0.36, 0.1, 0.01], 0.07, 0.03, bark, 6)];
  s.push(egg([0.1, 0.16, 0.62], [0.12, 0.07, 0.09], pale, 7), dab([0.1, 0.22, 0.62], 0.05, mat(0xe0bc84)));
  return s;
}
/** Loose stone, or a rock with a vein in it. `vein` is null for plain stone. */
export function ore(vein: number | null, full: boolean): Shape[] {
  const s: Shape[] = [];
  const lumps: [number, number, number, number][] = full ? [[0, 0, 0.34, 0.46], [0.44, 0.1, 0.22, 0.3], [-0.42, 0.06, 0.24, 0.32], [0.1, -0.22, 0.52, 0.34]] : [[0.24, 0.02, 0.1, 0.2], [-0.26, 0.06, 0.09, 0.17], [0, -0.14, 0.12, 0.22], [0.02, 0.2, 0.06, 0.11], [0.5, 0.16, 0.05, 0.09]];
  lumps.forEach(([x, y, z, r], i) => s.push(egg([x, y, z * 0.8], [r, r * 0.8, r * 0.82], stone, 1 + i)));
  if (!full || vein === null) return s;
  const shine = mat(vein, { shine: 1.1, glow: 0.12 });
  for (const [x, y, z, r] of [[-0.1, 0.36, 0.42, 0.07], [0.02, 0.38, 0.34, 0.08], [0.14, 0.37, 0.28, 0.07], [0.22, 0.34, 0.4, 0.05], [-0.22, 0.32, 0.5, 0.05], [0.46, 0.33, 0.26, 0.06], [-0.46, 0.3, 0.28, 0.06], [0.06, 0.06, 0.78, 0.07], [0.18, 0.04, 0.74, 0.05]] as const) s.push(dab([x, y, z], r, shine));
  return s;
}
/** Herbs, each with its own head. What is left are short stalks. */
export function herb(kind: 'yarrow' | 'heartleaf' | 'moonwort' | 'flax' | 'cut'): Shape[] {
  const s: Shape[] = [];
  const green = leaf(kind === 'moonwort' ? 0x5c7a86 : 0x5a8a44);
  const n = { yarrow: 6, heartleaf: 8, moonwort: 6, flax: 11, cut: 7 }[kind];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + hash2(i, 3, 4);
    const r = 0.06 + hash2(i, 5, 4) * 0.2;
    const high = kind === 'cut' ? 0.1 : kind === 'flax' ? 0.62 + hash2(i, 7, 4) * 0.24 : kind === 'heartleaf' ? 0.2 + hash2(i, 7, 4) * 0.14 : 0.4 + hash2(i, 7, 4) * 0.18;
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r * 0.7];
    const top: V3 = [x * 1.9, y * 1.7, high];
    s.push(tube([x * 0.6, y * 0.6, 0], top, 0.022, 0.016, green, 1));
    if (kind === 'yarrow') s.push(egg(top, [0.11, 0.09, 0.035], leaf(0xfaf6e4), 2 + i), dab([top[0], top[1] + 0.05, top[2] + 0.02], 0.03, mat(0xf0d878)));
    if (kind === 'heartleaf') s.push(egg([top[0] - 0.04, top[1], top[2]], [0.09, 0.08, 0.03], leaf(0x4c9c4a), 2 + i), egg([top[0] + 0.05, top[1] + 0.01, top[2] + 0.01], [0.08, 0.08, 0.03], leaf(0x74c05c), 2 + i), dab([top[0], top[1] + 0.06, top[2] + 0.03], 0.024, mat(0xe0607a)));
    if (kind === 'moonwort') s.push(egg(top, [0.06, 0.055, 0.075], mat(0xc8c4ff, { glow: 0.75 }), 2 + i), egg([top[0] * 0.8, top[1] * 0.8, high * 0.55], [0.07, 0.06, 0.02], green, 20 + i));
    if (kind === 'flax') s.push(egg(top, [0.045, 0.04, 0.04], mat(i % 3 ? 0x7a9ae8 : 0xb8c8f4), 2 + i));
  }
  return s;
}
export function berries(full: boolean): Shape[] {
  const s: Shape[] = [egg([0, 0, 0.3], [0.5, 0.36, 0.3], leaf(0x3c6a34), 1), egg([-0.3, 0.06, 0.24], [0.28, 0.26, 0.22], leaf(0x4a7c3c), 2), egg([0.32, 0.08, 0.26], [0.28, 0.26, 0.24], leaf(0x467838), 3), egg([0.04, -0.04, 0.5], [0.3, 0.24, 0.2], leaf(0x5a8e46), 4)];
  if (full) for (let i = 0; i < 13; i++) s.push(dab([-0.48 + hash2(i, 1, 6) * 0.96, 0.24 + hash2(i, 2, 6) * 0.14, 0.14 + hash2(i, 3, 6) * 0.46], 0.05, mat(i % 3 ? 0xc22c48 : 0xe85a6a, { shine: 0.8 })));
  return s;
}
/** Brown caps in a ring. */
export function caps(full: boolean): Shape[] {
  const s: Shape[] = [];
  for (const [i, [x, y, k]] of ([[0, 0, 1], [0.24, 0.1, 0.7], [-0.24, 0.06, 0.78], [0.1, 0.24, 0.55], [-0.12, -0.14, 0.6], [0.34, -0.06, 0.5]] as const).entries()) {
    s.push(tube([x, y, 0], [x, y, full ? 0.2 * k : 0.05], 0.05 * k, 0.045 * k, mat(0xe8dcc4), 1 + i));
    if (full) s.push(egg([x, y, 0.22 * k], [0.15 * k, 0.13 * k, 0.08 * k], rough(i % 2 ? 0xa8683a : 0x8e5430, 3, 0.4), 10 + i));
  }
  return s;
}

// ---- The floor of a deep forest

export function fern(look: number): Shape[] {
  const s: Shape[] = [];
  const n = 8 + look;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + look;
    const l = 0.42 + hash2(i, look, 8) * 0.2;
    const [dx, dy] = [Math.cos(a), Math.sin(a) * 0.7];
    const m = leaf([0x3e7038, 0x4c8040, 0x5c9048][i % 3]!);
    let from: V3 = [0, 0, 0.04];
    for (let k = 1; k <= 4; k++) {
      const u = k / 4;
      const to: V3 = [dx * l * u, dy * l * u, 0.04 + Math.sin(u * 2.2) * 0.34];
      s.push(tube(from, to, 0.05 * (1.2 - u), 0.05 * (1.05 - u), m, 1 + i));
      if (k < 4) for (const e of [-1, 1]) s.push(egg([to[0] - dy * 0.07 * e, to[1] + dx * 0.07 * e, to[2] - 0.01], [0.055, 0.045, 0.02], m, 1 + i));
      from = to;
    }
  }
  return s;
}
/** A tree that fell long ago. Moss on top, and small things that live on it. */
export function fallenLog(): Shape[] {
  const s: Shape[] = [tube([-1.1, 0.1, 0.24], [1.0, -0.06, 0.22], 0.25, 0.2, bark, 1), egg([-0.5, 0.06, 0.42], [0.5, 0.2, 0.09], moss, 2), egg([0.35, 0, 0.38], [0.42, 0.18, 0.08], moss, 3), { k: 'drum', c: [-1.12, 0.1, 0.24], r: 0.19, h: 0.03, m: pale, part: 4, axes: LYING }, tube([0.3, 0, 0.36], [0.52, 0.02, 0.7], 0.05, 0.02, bark, 5)];
  for (const [x, z, k] of [[-0.1, 0.24, 1], [0.06, 0.16, 0.8], [0.62, 0.24, 0.9]] as const) s.push(egg([x, 0.24, z], [0.1 * k, 0.08 * k, 0.035 * k], mat(0xe0a060), 6));
  return s;
}
export function mossRock(look: number): Shape[] {
  const k = look ? 0.8 : 1;
  return [egg([0, 0, 0.26 * k], [0.56 * k, 0.42 * k, 0.36 * k], stone, 1), egg([0.34 * k, 0.16, 0.15], [0.26 * k, 0.22 * k, 0.2 * k], stone, 2), egg([-0.08, -0.05, 0.47 * k], [0.42 * k, 0.32 * k, 0.15 * k], moss, 3), egg([0.36 * k, 0.12, 0.29 * k], [0.18 * k, 0.14 * k, 0.06 * k], moss, 4)];
}
/** What is left of a wall that somebody built here once. */
export function ruin(look: number): Shape[] {
  const s: Shape[] = [];
  const high = look ? [0.5, 0.9, 1.5, 1.1, 0.4] : [1.3, 1.7, 1.0, 0.5, 0.3];
  high.forEach((h, i) => {
    for (let z = 0; z < h; z += 0.3) s.push(box([-1.1 + i * 0.55 + (Math.round(z / 0.3) % 2) * 0.08, 0, z + 0.15], [0.27, 0.2, 0.145], rough([0x8a867c, 0x7c7a72, 0x96907f][(i + Math.round(z * 3)) % 3]!, 9 + i), 1 + i * 8 + Math.round(z / 0.3)));
    if (i % 2 === 0) s.push(egg([-1.1 + i * 0.55, 0.02, h + 0.02], [0.3, 0.2, 0.07], moss, 60 + i));
  });
  s.push(egg([0.9, 0.34, 0.1], [0.2, 0.16, 0.12], stone, 70), egg([-0.7, 0.36, 0.08], [0.16, 0.13, 0.1], stone, 71));
  return s;
}

// ---- What the sea leaves

export function driftwood(look: number): Shape[] {
  const s: Shape[] = [tube([-0.9, 0.1, 0.1], [0.3, -0.04, 0.16], 0.12, 0.1, grey, 1), tube([0.3, -0.04, 0.16], [0.95, 0.1, 0.34], 0.1, 0.04, grey, 1), tube([-0.1, 0, 0.16], [0.14, 0.02, 0.55], 0.05, 0.018, grey, 2), tube([0.5, 0.02, 0.22], [0.6, 0.18, 0.06], 0.04, 0.02, grey, 3)];
  if (look) s.push(tube([-0.6, 0.34, 0.07], [0.5, 0.44, 0.07], 0.07, 0.05, grey, 4), egg([-0.8, 0.2, 0.12], [0.16, 0.1, 0.05], leaf(0x4a5a30), 5));
  return s;
}
/** The ribs of a ship that did not come home. */
export function wreckRibs(): Shape[] {
  const s: Shape[] = [tube([-2.3, 0, 0.14], [2.3, 0.1, 0.1], 0.14, 0.12, oak, 1)];
  for (let i = 0; i < 7; i++) {
    const x = -1.9 + i * 0.62;
    const h = [1.0, 1.5, 1.8, 1.9, 1.5, 0.9, 0.5][i]!;
    s.push(tube([x, 0, 0.1], [x + 0.06, -0.5, h * 0.55], 0.08, 0.07, oak, 2 + i), tube([x + 0.06, -0.5, h * 0.55], [x + 0.1, -0.6, h], 0.07, 0.04, oak, 2 + i));
    if (i !== 2 && i !== 5) s.push(tube([x, 0, 0.1], [x - 0.04, 0.44, h * 0.3], 0.08, 0.06, oak, 12 + i));
  }
  for (const [z, a, b] of [[0.5, -1.9, 0.5], [0.8, -1.3, 1.2], [1.1, -0.8, 0.2]] as const) s.push(box([(a + b) / 2, -0.54, z], [(b - a) / 2, 0.03, 0.09], grey, 30 + Math.round(z * 10)));
  s.push(egg([-1.2, 0.4, 0.08], [0.5, 0.2, 0.06], leaf(0x46562e), 40), tube([1.7, 0.3, 0.06], [2.6, 0.6, 0.05], 0.1, 0.08, grey, 41));
  return s;
}
export function crabPot(): Shape[] {
  const s: Shape[] = [];
  for (const z of [0.08, 0.24, 0.4]) for (let i = 0; i < 10; i++) {
    const [a, b] = [(i / 10) * 6.283, ((i + 1) / 10) * 6.283];
    const r = 0.3 - z * 0.2;
    s.push(tube([Math.cos(a) * r, Math.sin(a) * r * 0.8, z], [Math.cos(b) * r, Math.sin(b) * r * 0.8, z], 0.025, 0.025, rope, 1));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283;
    s.push(tube([Math.cos(a) * 0.3, Math.sin(a) * 0.24, 0.02], [Math.cos(a) * 0.1, Math.sin(a) * 0.08, 0.48], 0.018, 0.018, rope, 2));
  }
  s.push(egg([0.42, 0.14, 0.07], [0.1, 0.09, 0.08], mat(0xc84a34, { shine: 0.5 }), 3));
  return s;
}
/** Fish on a frame, in the wind. */
export function fishRack(): Shape[] {
  const s: Shape[] = [];
  for (const x of [-0.95, 0.95]) s.push(tube([x, -0.2, 0], [x, 0, 1.35], 0.05, 0.04, oak, 1), tube([x, 0.2, 0], [x, 0, 1.35], 0.05, 0.04, oak, 1));
  for (const z of [1.3, 0.8]) s.push(tube([-1.05, 0, z], [1.05, 0, z], 0.035, 0.035, oak, 2));
  for (const z of [1.26, 0.76]) for (let i = 0; i < 8; i++) {
    const x = -0.82 + i * 0.235;
    s.push(egg([x, 0.05, z - 0.17], [0.05, 0.03, 0.15], mat(i % 2 ? 0xc8ccc4 : 0xb0aa98, { shine: 0.5 }), 3 + i), egg([x, 0.05, z - 0.34], [0.045, 0.02, 0.04], mat(0x8a8878), 3 + i));
  }
  return s;
}
/** Two posts with a rope between them, at the edge of a pier. */
export function pierPost(): Shape[] {
  return [tube([0, 0, -0.2], [0, 0, 0.75], 0.09, 0.08, oak, 1), { k: 'drum', c: [0, 0, 0.78], r: 0.1, h: 0.06, m: grey, part: 2 }, tube([-0.1, 0.08, 0.5], [0.1, 0.08, 0.5], 0.05, 0.05, rope, 3), tube([-0.1, 0.08, 0.42], [0.1, 0.08, 0.42], 0.05, 0.05, rope, 3)];
}

// ---- Settlements

/** Trunks with points, driven into the ground. `along` stands one behind the other. */
export function palisade(along = false): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 7; i++) {
    const q = -0.9 + i * 0.3;
    const h = 1.5 + hash2(i, 4, 7) * 0.3;
    const [x, y] = along ? [0, q] : [q, 0];
    s.push(tube([x, y, 0], [x, y, h], 0.14, 0.13, grain([0x7a5a40, 0x6c4e38, 0x86664a][i % 3]!, i + 2), 1 + i), tube([x, y, h], [x, y, h + 0.24], 0.12, 0.01, pale, 1 + i));
  }
  for (const z of [0.5, 1.1]) s.push(along ? tube([0.14, -1, z], [0.14, 1, z], 0.04, 0.04, oak, 20) : tube([-1, 0.15, z], [1, 0.15, z], 0.04, 0.04, oak, 20));
  return s;
}
export function logPile(): Shape[] {
  const s: Shape[] = [];
  [[0, 0], [1, 0], [2, 0], [3, 0], [0.5, 1], [1.5, 1], [2.5, 1], [1, 2], [2, 2]].forEach(([i, j], n) => {
    const [y, z] = [-0.45 + i! * 0.31, 0.16 + j! * 0.27];
    s.push(tube([-1.15, y, z], [1.15, y, z], 0.155, 0.155, grain([0x7a5840, 0x8a6648, 0x6c4c38][n % 3]!, n + 2), 1 + n), { k: 'drum', c: [1.16, y, z], r: 0.13, h: 0.02, m: pale, part: 20 + n, axes: LYING });
  });
  for (const x of [-0.8, 0.8]) s.push(tube([x, 0.66, 0], [x, 0.66, 0.5], 0.05, 0.04, oak, 40));
  return s;
}
export function sawHorse(): Shape[] {
  const s: Shape[] = [tube([-1, 0, 0.72], [1, 0, 0.72], 0.15, 0.13, bark, 1), { k: 'drum', c: [1.01, 0, 0.72], r: 0.12, h: 0.02, m: pale, part: 2, axes: LYING }];
  for (const x of [-0.6, 0.6]) s.push(tube([x, -0.3, 0], [x, 0.24, 0.86], 0.045, 0.045, oak, 3), tube([x, 0.3, 0], [x, -0.24, 0.86], 0.045, 0.045, oak, 4));
  s.push(box([0.14, 0.02, 0.98], [0.015, 0.34, 0.1], iron, 5), tube([0.14, 0.36, 0.98], [0.14, 0.36, 1.14], 0.03, 0.03, oak, 6));
  for (let i = 0; i < 6; i++) s.push(egg([-0.1 + hash2(i, 1, 9) * 0.5, 0.2 + hash2(i, 2, 9) * 0.3, 0.02], [0.08, 0.05, 0.02], pale, 7));
  return s;
}
/** A hole in the hill, held open by beams. */
export function mineMouth(): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (i / 12);
    const r = 1.9 + hash2(i, 5, 3) * 0.3;
    s.push(egg([Math.cos(a) * r, -0.5 - hash2(i, 6, 3) * 0.3, 0.3 + Math.sin(a) * r * 0.95], [0.62, 0.5, 0.55], rough([0x77756e, 0x6a6862, 0x848178][i % 3]!, 9 + i), 1 + i));
  }
  s.push(egg([0, -0.9, 2.5], [1.7, 0.6, 0.6], rough(0x6c7050, 4), 20), box([0, -0.5, 1], [1.05, 0.1, 1], mat(0x0c0a0c), 21));
  for (const x of [-1.05, 1.05]) s.push(box([x, 0, 0.95], [0.12, 0.12, 0.95], oak, 22));
  s.push(box([0, 0, 1.98], [1.34, 0.14, 0.13], oak, 23), box([0, 0.05, 0.03], [0.05, 0.6, 0.03], iron, 24));
  for (const x of [-0.34, 0.34]) s.push(tube([x, -0.4, 0.05], [x, 0.9, 0.05], 0.03, 0.03, iron, 25));
  for (const y of [-0.1, 0.3, 0.7]) s.push(box([0, y, 0.02], [0.5, 0.06, 0.02], oak, 26));
  s.push(tube([0.85, 0.12, 1.5], [0.85, 0.3, 1.5], 0.02, 0.02, iron, 27), egg([0.85, 0.3, 1.36], [0.07, 0.07, 0.1], mat(0xffc060, { glow: 0.9 }), 28));
  return s;
}
export function oreCart(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.5], [0.5, 0.34, 0.24], iron, 1), box([0, 0, 0.52], [0.52, 0.36, 0.05], grain(0x5a4030), 2)];
  for (const x of [-0.32, 0.32]) for (const y of [-0.34, 0.36]) s.push({ k: 'drum', c: [x, y, 0.17], r: 0.16, h: 0.06, m: iron, part: 3, axes: FACING });
  for (let i = 0; i < 9; i++) s.push(egg([-0.34 + (i % 4) * 0.22, -0.16 + Math.floor(i / 4) * 0.16, 0.78 + hash2(i, 1, 5) * 0.08], [0.15, 0.13, 0.12], i % 3 ? stone : rough(0xa06a4a), 4 + i));
  return s;
}
/** A place to work with wood, cloth and leather. */
export function workbench(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.78], [0.95, 0.36, 0.06], pale, 1)];
  for (const x of [-0.8, 0.8]) for (const y of [-0.26, 0.28]) s.push(box([x, y, 0.37], [0.06, 0.06, 0.37], oak, 2));
  s.push(box([0, 0, 0.26], [0.82, 0.28, 0.03], oak, 3), box([-0.95, 0.1, 0.9], [0.1, 0.12, 0.1], oak, 4), tube([-0.4, 0.1, 0.9], [0.05, 0.16, 0.88], 0.03, 0.03, oak, 5), box([0.1, 0.17, 0.9], [0.07, 0.05, 0.06], iron, 6), box([0.45, -0.08, 0.86], [0.24, 0.16, 0.02], mat(0x9a6a44), 7), tube([0.3, 0.2, 0.87], [0.7, 0.24, 0.87], 0.018, 0.018, mat(0xd8c8a0), 8), egg([0.72, 0.24, 0.88], [0.05, 0.03, 0.02], iron, 9));
  s.push(egg([-0.3, 0, 0.4], [0.24, 0.18, 0.13], rough(0xc8b890), 10), tube([0.2, 0, 0.36], [0.6, 0.02, 0.36], 0.07, 0.07, bark, 11));
  return s;
}
/** Coals, bellows, and an anvil before it. The coals glow. */
export function smithFire(): Shape[] {
  const s: Shape[] = [box([0, -0.2, 0.36], [0.72, 0.44, 0.36], stone, 1), box([0, -0.2, 0.74], [0.78, 0.5, 0.05], rough(0x96928a), 2), box([0, -0.5, 1.3], [0.6, 0.16, 0.55], stone, 3), box([0, -0.5, 2.05], [0.36, 0.16, 0.3], stone, 4)];
  for (let i = 0; i < 9; i++) s.push(egg([-0.32 + (i % 5) * 0.16, -0.24 + Math.floor(i / 5) * 0.2, 0.82], [0.1, 0.09, 0.07], mat(i % 2 ? 0xff7a2a : 0xffb04a, { glow: 0.95 }), 5 + i));
  s.push(egg([-0.98, -0.1, 0.62], [0.22, 0.2, 0.3], mat(0x7a4c34), 20), tube([-0.82, -0.14, 0.66], [-0.6, -0.18, 0.74], 0.05, 0.03, iron, 21));
  s.push({ k: 'drum', c: [0.62, 0.52, 0.22], r: 0.2, h: 0.44, m: bark, part: 22 }, box([0.62, 0.52, 0.56], [0.3, 0.11, 0.09], iron, 23), box([0.62, 0.52, 0.46], [0.13, 0.08, 0.05], iron, 24), tube([0.9, 0.52, 0.58], [1.06, 0.52, 0.6], 0.07, 0.01, iron, 25), tube([0.44, 0.62, 0.68], [0.72, 0.56, 0.68], 0.02, 0.02, oak, 26), box([0.74, 0.56, 0.69], [0.06, 0.04, 0.05], iron, 27));
  return s;
}
export function alchemyTable(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.74], [0.82, 0.34, 0.05], oak, 1)];
  for (const x of [-0.7, 0.7]) for (const y of [-0.24, 0.26]) s.push(box([x, y, 0.35], [0.05, 0.05, 0.35], oak, 2));
  const glass = (c: number): Material => mat(c, { shine: 1.2, glow: 0.35 });
  s.push(egg([-0.5, 0.06, 0.92], [0.12, 0.12, 0.13], glass(0x6ac46a), 3), tube([-0.5, 0.06, 1.02], [-0.5, 0.06, 1.16], 0.04, 0.04, glass(0xb8e0c8), 4));
  s.push(egg([-0.05, -0.06, 1.06], [0.15, 0.15, 0.15], glass(0xd05068), 5), tube([0.05, -0.06, 1.18], [0.34, 0, 1.3], 0.03, 0.025, glass(0xe0b0b8), 6), tube([0.34, 0, 1.3], [0.4, 0.04, 0.96], 0.025, 0.02, glass(0xe0b0b8), 6), egg([0.42, 0.06, 0.88], [0.08, 0.08, 0.1], glass(0x7aa0f0), 7));
  for (const a of [0, 2.1, 4.2]) s.push(tube([-0.05 + Math.cos(a) * 0.14, -0.06 + Math.sin(a) * 0.1, 0.8], [-0.05 + Math.cos(a) * 0.1, -0.06 + Math.sin(a) * 0.08, 0.96], 0.015, 0.015, iron, 8));
  s.push(egg([-0.05, -0.05, 0.86], [0.05, 0.05, 0.07], mat(0xffb040, { glow: 1 }), 9), { k: 'drum', c: [0.66, 0.1, 0.84], r: 0.1, h: 0.12, m: stone, part: 10 }, tube([0.66, 0.1, 0.9], [0.74, 0.12, 1.06], 0.025, 0.02, stone, 11));
  s.push(box([0.24, 0.2, 0.81], [0.14, 0.1, 0.02], mat(0xe0d4b0), 12), egg([-0.3, 0.24, 0.82], [0.12, 0.05, 0.04], leaf(0x6a9a4a), 13));
  return s;
}
/** A pot on three legs. The fire under it is a real one. */
export function cookPot(): Shape[] {
  const s: Shape[] = [];
  for (const a of [0.5, 2.6, 4.7]) s.push(tube([Math.cos(a) * 0.62, Math.sin(a) * 0.46, 0], [0, 0, 1.5], 0.035, 0.03, oak, 1));
  s.push(tube([0, 0, 1.45], [0, 0, 0.92], 0.012, 0.012, iron, 2), egg([0, 0, 0.68], [0.3, 0.27, 0.24], iron, 3), { k: 'drum', c: [0, 0, 0.84], r: 0.26, h: 0.05, m: iron, part: 4 }, { k: 'drum', c: [0, 0.01, 0.87], r: 0.21, h: 0.02, m: mat(0xb87a3c), part: 5 });
  for (const [x, a] of [[-0.3, 0.3], [0.24, -0.4], [0, 0.1]] as const) s.push(tube([x - 0.2, a * 0.5, 0.06], [x + 0.2, -a * 0.5, 0.08], 0.05, 0.04, bark, 6));
  for (let i = 0; i < 8; i++) s.push(egg([Math.cos(i * 0.785) * 0.56, Math.sin(i * 0.785) * 0.42, 0.06], [0.11, 0.1, 0.08], stone, 7 + i));
  return s;
}
