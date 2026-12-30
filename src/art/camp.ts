import { glowing, mat, turnAxes, type Shape, type V3 } from './bake';
import { noise3 } from './noise';

const wood = mat(0x7a4a34, { pattern: (u, v, w) => (noise3(u * 5, v * 14, w * 5, 3) - 0.5) * 0.4 });
const darkWood = mat(0x4e2c2a, { pattern: (u, v, w) => (noise3(u * 5, v * 14, w * 5, 8) - 0.5) * 0.4 });
const iron = mat(0x4a4562, { shine: 0.5 });
const lampLight = glowing(0xffc05a);
const slope = (a: number) => turnAxes((p: V3): V3 => [p[0] * Math.cos(a) - p[2] * Math.sin(a), p[1], p[0] * Math.sin(a) + p[2] * Math.cos(a)]);

/** A soldier's tent of waxed canvas, open toward the viewer, with a lantern inside. */
export function tent(): Shape[] {
  const cloth = mat(0xc77a68, { pattern: (u, v, w) => (noise3(u * 3, v * 5, w * 3, 5) - 0.5) * 0.35 + (Math.abs(((v * 2.2 + 9) % 1) - 0.5) < 0.05 ? -0.18 : 0) });
  const inside = mat(0x5a1f34);
  const s: Shape[] = [];
  for (const x of [-1, 1]) {
    s.push({ k: 'box', c: [x * 0.52, 0, 0.72], r: [0.045, 1.05, 0.88], axes: slope(x * 0.62), m: cloth, part: x > 0 ? 1 : 2 });
    s.push({ k: 'tube', a: [x * 0.98, 1.02, 0.02], b: [x * 0.02, 1.02, 1.48], ra: 0.045, rb: 0.045, m: wood, part: 3 });
    s.push({ k: 'tube', a: [x * 1.0, 0.95, 0.1], b: [x * 1.35, 1.3, 0], ra: 0.018, rb: 0.018, m: wood, part: 4 });
  }
  // The dark inside, stepped so it follows the slope of the cloth
  for (let i = 0; i < 6; i++) s.push({ k: 'box', c: [0, -0.2, 0.12 + i * 0.22], r: [Math.max(0.04, 0.9 - i * 0.165), 0.6, 0.12], m: inside, part: 5 });
  s.push({ k: 'tube', a: [0, -1.1, 1.46], b: [0, 1.12, 1.46], ra: 0.05, rb: 0.05, m: wood, part: 6 });
  s.push({ k: 'egg', c: [0.12, 0.72, 0.3], r: [0.1, 0.1, 0.13], m: lampLight, part: 7 });
  s.push({ k: 'box', c: [-0.3, 0.75, 0.08], r: [0.28, 0.2, 0.07], m: mat(0x6a4bb0), part: 8 });
  return s;
}

/** A pedlar's cart: striped roof, hanging goods and two wheels. */
export function cart(): Shape[] {
  const roof = mat(0xb0263c, { pattern: (u) => (Math.floor((u + 8) * 3.2) % 2 ? 0.3 : -0.1) });
  const s: Shape[] = [];
  s.push({ k: 'box', c: [0, 0, 0.62], r: [0.95, 0.5, 0.24], m: wood, part: 1 });
  s.push({ k: 'box', c: [0, 0.03, 0.88], r: [1.0, 0.55, 0.04], m: darkWood, part: 2 });
  for (const x of [-1, 1]) for (const y of [-0.42, 0.42]) s.push({ k: 'tube', a: [x * 0.88, y, 0.85], b: [x * 0.88, y, 1.78], ra: 0.045, rb: 0.045, m: darkWood, part: 3 });
  for (const y of [-1, 1]) s.push({ k: 'box', c: [0, y * 0.33, 1.92], r: [1.14, 0.42, 0.05], axes: turnAxes((p: V3): V3 => [p[0], p[1] * 0.86 + p[2] * 0.5 * y, p[2] * 0.86 - p[1] * 0.5 * y]), m: roof, part: y > 0 ? 4 : 5 });
  const wheel = turnAxes((p: V3): V3 => [p[0], p[2], -p[1]]);
  for (const x of [-0.62, 0.62]) {
    s.push({ k: 'drum', c: [x, 0.58, 0.36], r: 0.36, h: 0.05, axes: wheel, m: darkWood, part: 6 });
    s.push({ k: 'drum', c: [x, 0.62, 0.36], r: 0.24, h: 0.05, axes: wheel, m: wood, part: 7 });
    s.push({ k: 'drum', c: [x, 0.66, 0.36], r: 0.08, h: 0.05, axes: wheel, m: iron, part: 8 });
  }
  // Goods: jars, a loaf, a bundle, and a lantern on the corner
  const jars: [number, number][] = [[-0.66, 0x3f8df0], [-0.42, 0x6cc23a], [-0.16, 0xe04a5e], [0.1, 0xf0bd5e]];
  jars.forEach(([x, c], i) => s.push({ k: 'egg', c: [x, 0.35, 1.04], r: [0.1, 0.1, 0.13], m: mat(c, { shine: 0.6 }), part: 10 + i }));
  s.push({ k: 'egg', c: [0.52, 0.3, 1.02], r: [0.26, 0.17, 0.12], m: mat(0xd49a56), part: 15 });
  s.push({ k: 'box', c: [0.1, -0.35, 1.3], r: [0.8, 0.05, 0.36], m: darkWood, part: 16 });
  s.push({ k: 'tube', a: [1.0, 0.5, 1.6], b: [1.0, 0.5, 1.42], ra: 0.02, rb: 0.02, m: iron, part: 17 });
  s.push({ k: 'egg', c: [1.0, 0.5, 1.3], r: [0.11, 0.11, 0.14], m: lampLight, part: 18 });
  return s;
}

/** A road lantern. Travellers light one for the next. */
export function lamp(): Shape[] {
  return [
    { k: 'tube', a: [0, 0, 0], b: [0, 0, 1.45], ra: 0.06, rb: 0.045, m: darkWood, part: 1 },
    { k: 'tube', a: [0, 0, 1.42], b: [0.3, 0.05, 1.48], ra: 0.035, rb: 0.03, m: darkWood, part: 1 },
    { k: 'box', c: [0.3, 0.05, 1.3], r: [0.13, 0.13, 0.03], m: iron, part: 2 },
    { k: 'box', c: [0.3, 0.05, 1.16], r: [0.1, 0.1, 0.12], m: lampLight, part: 3 },
    { k: 'box', c: [0.3, 0.05, 1.02], r: [0.13, 0.13, 0.03], m: iron, part: 4 },
    { k: 'egg', c: [0, 0, 0.03], r: [0.17, 0.15, 0.08], m: mat(0x5c5078), part: 5 },
  ];
}

/** An old marker stone with a phoenix rune that still glows. */
export function waystone(): Shape[] {
  const stone = mat(0x7d729c, { pattern: (u, v, w) => (noise3(u * 7, v * 7, w * 5, 9) - 0.5) * 0.45 });
  const rune = glowing(0xb48cff);
  const s: Shape[] = [
    { k: 'box', c: [0, 0, 0.78], r: [0.27, 0.17, 0.8], axes: slope(0.05), m: stone, part: 1 },
    { k: 'egg', c: [0.04, 0, 1.52], r: [0.25, 0.16, 0.2], m: stone, part: 1 },
    { k: 'egg', c: [0, 0, 0.04], r: [0.42, 0.32, 0.12], m: mat(0x4c7a44), part: 2 },
  ];
  const marks: [number, number, number][] = [[0, 1.42, 0.05], [0, 1.26, 0.05], [-0.1, 1.32, 0.04], [0.1, 1.32, 0.04], [-0.16, 1.42, 0.035], [0.16, 1.42, 0.035], [0, 1.08, 0.04], [-0.07, 0.98, 0.035], [0.07, 0.98, 0.035], [0, 0.72, 0.035], [0, 0.6, 0.035], [0.08, 0.66, 0.03]];
  for (const [x, z, r] of marks) s.push({ k: 'dab', c: [x + 0.03, 0.18, z], r, m: rune });
  return s;
}

/** A ring of stones with charred logs. The fire on top is a separate moving sprite. */
export function campfire(): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    s.push({ k: 'egg', c: [Math.cos(a) * 0.48, Math.sin(a) * 0.44, 0.07], r: [0.13, 0.12, 0.1], m: mat(i % 3 ? 0x6e6188 : 0x8a7ca8), part: 1 + i });
  }
  const coal = mat(0x2a1420, { glowColour: 0xff7a24 });
  for (const a of [0.4, 1.5, 2.6]) s.push({ k: 'tube', a: [Math.cos(a) * 0.38, Math.sin(a) * 0.36, 0.08], b: [-Math.cos(a) * 0.38, -Math.sin(a) * 0.36, 0.2], ra: 0.07, rb: 0.06, m: i3(a) ? coal : darkWood, part: 20 });
  s.push({ k: 'egg', c: [0, 0, 0.08], r: [0.22, 0.2, 0.08], m: glowing(0xff8a34), part: 30 });
  return s;
}
const i3 = (a: number): boolean => a > 1;

/** A split log to sit on. */
export function log(): Shape[] {
  return [
    { k: 'tube', a: [-0.75, 0, 0.15], b: [0.75, 0.05, 0.15], ra: 0.16, rb: 0.15, m: darkWood, part: 1 },
    { k: 'tube', a: [-0.77, 0, 0.16], b: [-0.74, 0, 0.16], ra: 0.12, rb: 0.12, m: wood, part: 2 },
    { k: 'tube', a: [0.74, 0.05, 0.16], b: [0.77, 0.05, 0.16], ra: 0.12, rb: 0.12, m: wood, part: 2 },
  ];
}
