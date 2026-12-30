import { add, GLOW, glowing, lerp3, mat, STAIN, type Material, type Shape, type V3 } from './bake';
import { ramp } from './colour';
import { cracks, noise3 } from './noise';

/** What demons are made of: raw muscle, dead skin, wet bone, and what should have stayed inside. */
const BLOOD = ramp(0xa30f22, 7);
const SINEW = ramp(0xe2b3a0, 7);
const EMBER = 0xff7a26;

/** Dead skin soaked through with blood. `wet` is how much of it is covered. */
export const deadSkin = (colour: number, seed: number, wet = 0.4, size = 6): Material =>
  mat(colour, {
    stain: BLOOD,
    pattern: (u, v, w) => {
      const n = noise3(u * size, v * size, w * size, seed);
      const fine = noise3(u * size * 2, v * size * 2, w * size * 2, seed + 5) - 0.5;
      return n > 1 - wet ? STAIN + fine * 0.3 : fine * 0.26 - (n > 0.94 - wet ? 0.2 : 0);
    },
  });

/** Skinned muscle: dark red cords with pale sinew between them, and here and there a crack with fire inside. */
export const muscle = (colour: number, seed: number, size = 5, fire = 0, sinew = true): Material =>
  mat(colour, {
    stain: SINEW,
    glowColour: EMBER,
    shine: 0.35,
    pattern: (u, v, w) => {
      if (fire && cracks((u + w * 0.6) * size * 0.7, (v - w * 0.4) * size * 0.7, seed) < fire && noise3(u * size * 0.5, v * size * 0.5, w * size * 0.5, seed) > 0.55) return GLOW + 0.9;
      const cord = Math.sin((v * 1.4 + w + noise3(u * size * 0.4, v * size * 0.4, w * size * 0.4, seed) * 1.6) * size * 2.6);
      return sinew && cord > 0.9 ? STAIN - 0.12 : cord * 0.17 + (noise3(u * size, v * size, w * size, seed) - 0.5) * 0.22;
    },
  });

/** Bone that has not been clean for a long time. */
export const bone = (seed = 3, wet = 0.24, size = 4): Material =>
  mat(0xd8c6a0, {
    shine: 0.15,
    stain: BLOOD,
    pattern: (u, v, w) => (noise3(u * size, v * size, w * size, seed) > 1 - wet ? STAIN : (noise3(u * size * 1.8, v * size * 1.8, w * size * 1.8, seed + 1) - 0.5) * 0.24),
  });

export const PIT = mat(0x140409);
export const GORE = mat(0x8c0f20, { shine: 0.7 });
export const GUT = mat(0xb8586a, { shine: 0.8, stain: BLOOD, pattern: (u) => (Math.sin(u * 34) > 0.55 ? STAIN - 0.1 : 0) });
export const IRON = mat(0x4a4458, { shine: 0.5 });
export const TOOTH = mat(0xf0e2bd);
export const INNER = glowing(0xff6a22);

/** Loops of gut spilling from a wound and hanging down. */
export function guts(from: V3, loops: number, size: number, sway: number, part: number): Shape[] {
  const s: Shape[] = [];
  let p = from;
  for (let i = 0; i < loops; i++) {
    const side = i % 2 ? -1 : 1;
    const low = add(p, [side * size * 1.6 + sway * (i + 1) * 0.3, size * 0.5, -size * 2.3]);
    s.push({ k: 'tube', a: p, b: low, ra: size * 0.72, rb: size * 0.66, m: GUT, part: part + (i % 2) });
    p = low;
  }
  s.push({ k: 'tube', a: p, b: add(p, [sway * 0.5, 0, -size * 2.4]), ra: size * 0.4, rb: size * 0.12, m: GORE, part });
  return s;
}

/** An opened chest: a black hollow, a coal where the heart was, and ribs bent outward. */
export function openRibs(at: (p: V3) => V3, wide: number, deep: number, tall: number, rows: number, m: Material, part: number): Shape[] {
  const s: Shape[] = [
    { k: 'egg', c: at([0, deep * 0.72, 0]), r: [wide * 0.62, deep * 0.42, tall * 0.62], m: PIT, part },
    { k: 'dab', c: at([wide * 0.08, deep * 1.2, tall * 0.1]), r: wide * 0.26, m: INNER },
  ];
  for (let i = 0; i < rows; i++) {
    const z = tall * (0.55 - (i / (rows - 1)) * 1.1);
    for (const x of [-1, 1]) {
      const mid = at([x * wide * 0.92, deep * 0.72, z + 0.01]);
      s.push({ k: 'tube', a: at([x * wide * 0.98, deep * 0.1, z + 0.03]), b: mid, ra: wide * 0.11, rb: wide * 0.1, m, part: part + 1 });
      s.push({ k: 'tube', a: mid, b: at([x * wide * (0.34 + (i % 2) * 0.14), deep * 1.42, z - 0.02]), ra: wide * 0.1, rb: wide * 0.05, m, part: part + 1 });
    }
  }
  return s;
}

/** A row of needle teeth between two points, all pointing one way. */
export function teeth(a: V3, b: V3, n: number, way: V3, r: number, part: number): Shape[] {
  return Array.from({ length: n }, (_, i) => {
    const p = lerp3(a, b, n === 1 ? 0.5 : i / (n - 1));
    const k = 0.75 + ((i * 7) % 3) * 0.25;
    return { k: 'tube', a: p, b: add(p, [way[0] * k, way[1] * k, way[2] * k]), ra: r, rb: r * 0.25, m: TOOTH, part } as Shape;
  });
}

/** A human arm that is no longer attached to anyone alive. `bend` lets it claw at the air. */
export function deadArm(root: V3, out: V3, long: number, bend: number, m: Material, part: number): Shape[] {
  const elbow = add(root, [out[0] * long * 0.5, out[1] * long * 0.5, out[2] * long * 0.5]);
  const hand = add(elbow, [out[0] * long * 0.34, out[1] * long * 0.34 + bend * 0.1, out[2] * long * 0.34 + bend * long * 0.45]);
  const s: Shape[] = [
    { k: 'tube', a: root, b: elbow, ra: long * 0.13, rb: long * 0.09, m, part },
    { k: 'tube', a: elbow, b: hand, ra: long * 0.09, rb: long * 0.07, m, part },
    { k: 'egg', c: root, r: [long * 0.17, long * 0.17, long * 0.17], m: GORE, part: part + 1 },
  ];
  for (const f of [-1, 0, 1]) s.push({ k: 'tube', a: hand, b: add(hand, [out[0] * 0.05 + f * long * 0.1, f * long * 0.08, long * (0.16 + bend * 0.14)]), ra: long * 0.045, rb: long * 0.02, m, part });
  return s;
}

/** A human skull, about `r` metres across. */
export function skull(c: V3, r: number, turn: (p: V3) => V3, part: number, m: Material = bone(9, 0.25, 9)): Shape[] {
  const on = (p: V3): V3 => add(c, turn([p[0] * r, p[1] * r, p[2] * r]));
  const s: Shape[] = [
    { k: 'egg', c, r: [r * 0.52, r * 0.6, r * 0.55], m, part },
    { k: 'egg', c: on([0, 0.34, -0.42]), r: [r * 0.32, r * 0.28, r * 0.3], m, part },
    { k: 'dab', c: on([0, 0.66, -0.52]), r: r * 0.18, m: PIT },
  ];
  for (const x of [-1, 1]) s.push({ k: 'dab', c: on([x * 0.25, 0.58, -0.04]), r: r * 0.17, m: PIT });
  return s;
}
