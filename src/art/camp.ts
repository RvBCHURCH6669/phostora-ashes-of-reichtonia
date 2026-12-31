import { add, glowing, mat, turnAxes, type Shape, type V3 } from './bake';
import { noise3 } from './noise';
import { person, type PersonLook } from './people';
import { personPose } from './skeleton';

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
export function lamp(lit = true): Shape[] {
  return [
    { k: 'tube', a: [0, 0, 0], b: [0, 0, 1.45], ra: 0.06, rb: 0.045, m: darkWood, part: 1 },
    { k: 'tube', a: [0, 0, 1.42], b: [0.3, 0.05, 1.48], ra: 0.035, rb: 0.03, m: darkWood, part: 1 },
    { k: 'box', c: [0.3, 0.05, 1.3], r: [0.13, 0.13, 0.03], m: iron, part: 2 },
    { k: 'box', c: [0.3, 0.05, 1.16], r: [0.1, 0.1, 0.12], m: lit ? lampLight : mat(0x2a2834, { shine: 0.5 }), part: 3 },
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

/** A notice board under a shingled roof, with papers pinned to it. */
export function board(): Shape[] {
  const shingle = mat(0xb01f34, { pattern: (u, v, w) => (Math.floor((v + 9 + w) * 9) % 2 ? 0.06 : -0.06) + (Math.abs((((u + 9) * 5 + (Math.floor((v + 9 + w) * 9) % 2) * 0.5) % 1) - 0.5) < 0.09 ? -0.3 : 0) });
  const paper = mat(0xf2e2c4);
  const ink = mat(0x7a5c6a, {}, 3);
  const s: Shape[] = [];
  for (const x of [-1, 1]) s.push({ k: 'tube', a: [x * 0.68, 0, 0], b: [x * 0.68, 0, 1.35], ra: 0.075, rb: 0.065, m: darkWood, part: 1 });
  for (let i = 0; i < 4; i++) s.push({ k: 'box', c: [0, 0.02, 0.52 + i * 0.2], r: [0.72, 0.05, 0.095], m: wood, part: 2 + (i % 2) });
  for (const y of [-1, 1]) s.push({ k: 'box', c: [0, y * 0.2, 1.42], r: [0.92, 0.3, 0.05], axes: turnAxes((p: V3): V3 => [p[0], p[1] * 0.78 + p[2] * 0.62 * y, p[2] * 0.78 - p[1] * 0.62 * y]), m: shingle, part: y > 0 ? 6 : 7 });
  s.push({ k: 'tube', a: [-0.9, 0, 1.6], b: [0.9, 0, 1.6], ra: 0.05, rb: 0.05, m: darkWood, part: 8 });
  const notes: [number, number, number, number][] = [[-0.42, 0.86, 0.16, 0.18], [-0.08, 0.74, 0.14, 0.27], [0.28, 0.94, 0.17, 0.13], [0.44, 0.62, 0.14, 0.15], [-0.44, 0.52, 0.14, 0.1]];
  notes.forEach(([x, z, w, h], i) => {
    s.push({ k: 'box', c: [x, 0.09, z], r: [w, 0.015, h], m: paper, part: 10 + i });
    for (let l = 0; l < 3; l++) for (let k = -1; k <= 1; k++) s.push({ k: 'dab', c: [x + k * w * 0.5, 0.12, z + h * 0.35 - l * h * 0.42], r: 0.028, m: ink });
    s.push({ k: 'dab', c: [x, 0.12, z + h * 0.85], r: 0.03, m: mat(0xd22a44) });
  });
  s.push({ k: 'egg', c: [0.6, 0.18, 1.58], r: [0.16, 0.1, 0.08], m: mat(0x6f9c4a), part: 20 }, { k: 'egg', c: [-0.5, 0.2, 1.54], r: [0.2, 0.1, 0.07], m: mat(0x5c8a44), part: 20 });
  return s;
}

export function hay(): Shape[] {
  const straw = mat(0xd8a84a, { pattern: (u, v, w) => (noise3(u * 5, v * 20, w * 20, 4) - 0.5) * 0.8 });
  const cord = mat(0x7a4a2c);
  const s: Shape[] = [{ k: 'box', c: [0, 0, 0.27], r: [0.5, 0.3, 0.27], m: straw, part: 1 }];
  for (const x of [-0.24, 0.24]) s.push({ k: 'box', c: [x, 0, 0.27], r: [0.03, 0.315, 0.285], m: cord, part: 2 });
  // Loose straw around the foot
  for (const [x, y] of [[-0.5, 0.3], [0.42, 0.36], [0.56, 0.1], [-0.1, 0.38]] as const) s.push({ k: 'egg', c: [x, y, 0.03], r: [0.14, 0.07, 0.04], m: straw, part: 3 });
  return s;
}

export function pots(): Shape[] {
  const clay = (c: number) => mat(c, { shine: 0.4, pattern: (_u, _v, w) => (Math.abs(((w * 6 + 9) % 1) - 0.5) < 0.08 ? 0.2 : 0) });
  const pot = (x: number, y: number, k: number, c: number, part: number): Shape[] => [
    { k: 'egg', c: [x, y, 0.22 * k], r: [0.22 * k, 0.2 * k, 0.23 * k], m: clay(c), part },
    { k: 'drum', c: [x, y, 0.46 * k], r: 0.12 * k, h: 0.04 * k, m: clay(c), part },
    { k: 'drum', c: [x, y, 0.5 * k], r: 0.085 * k, h: 0.02 * k, m: mat(0x1c1020), part: part + 1 },
  ];
  return [...pot(-0.22, -0.1, 1.15, 0x9c5a4a, 1), ...pot(0.24, 0, 0.95, 0x4f6fa8, 4), ...pot(0.02, 0.24, 0.66, 0xb8864a, 7)];
}

const GOBLIN: PersonLook = {
  body: 'm', skin: 0x7fae4e, hair: 0x3a2c28, hairStyle: 'bald', beard: false, cloth: 0x5a4634, trim: 0xe8b84e, armour: 0x6a4a34, metal: false, cloak: null, weight: 'light', scarf: 0xc8402e, coat: 0x3f7a4c,
};

/** The lantern-lighter: a goblin pedlar with a hat too wide, a pack too big, and a forked stick. */
export function trader(t: number, frame: number): Shape[] {
  const q = { ...personPose('idle', t, frame), armR: [1.0, 0.25, 0.5] as [number, number, number] };
  const straw = mat(0xe0b45e, { pattern: (u, v, w) => (noise3(u * 16, v * 16, w * 16, 2) - 0.5) * 0.35 });
  const band = mat(0xc22a3a);
  const pack = mat(0x7a4a34, { pattern: (u, v, w) => (noise3(u * 8, v * 8, w * 8, 7) - 0.5) * 0.4 });
  return person(GOBLIN, q, (j) => {
    const on = (p: V3): V3 => add(j.head, j.face(p));
    const at = (p: V3): V3 => add(j.chest, j.body(p));
    const s: Shape[] = [
      { k: 'drum', c: on([0, 0, 0.13]), r: 0.47, h: 0.025, axes: j.faceAxes, m: straw, part: 60 },
      { k: 'egg', c: on([0, -0.02, 0.2]), r: [0.25, 0.25, 0.2], axes: j.faceAxes, m: straw, part: 61 },
      { k: 'drum', c: on([0, -0.02, 0.19]), r: 0.255, h: 0.035, axes: j.faceAxes, m: band, part: 62 },
      { k: 'egg', c: on([0, 0.26, -0.07]), r: [0.055, 0.1, 0.06], axes: j.faceAxes, m: mat(0x8fbe5a), part: 63 },
      { k: 'egg', c: at([0, -0.34, 0.06]), r: [0.36, 0.26, 0.42], m: pack, part: 70 },
      { k: 'tube', a: at([-0.42, -0.34, 0.5]), b: at([0.42, -0.34, 0.5]), ra: 0.1, rb: 0.1, m: mat(0x4f6fb8), part: 71 },
      { k: 'tube', a: at([-0.14, 0.17, 0.14]), b: at([0.16, 0.2, -0.24]), ra: 0.03, rb: 0.03, m: darkWood, part: 72 },
    ];
    // Ears
    for (const x of [-1, 1]) s.push({ k: 'tube', a: on([x * 0.2, 0, -0.03]), b: on([x * 0.5, -0.06, 0.05]), ra: 0.07, rb: 0.015, m: mat(0x7fae4e), part: 64 });
    // Unsold lanterns hang from the pack
    for (const [x, z] of [[-0.44, 0.2], [0.44, 0.16], [0.4, -0.16]] as const) {
      s.push({ k: 'tube', a: at([x, -0.34, z + 0.24]), b: at([x, -0.34, z + 0.1]), ra: 0.015, rb: 0.015, m: iron, part: 73 });
      s.push({ k: 'egg', c: at([x, -0.34, z]), r: [0.08, 0.08, 0.1], m: lampLight, part: 74 });
    }
    const hand = j.hand[1];
    const stick = darkWood;
    s.push({ k: 'tube', a: [hand[0], hand[1] + 0.02, 0.02], b: [hand[0], hand[1] + 0.02, 1.3], ra: 0.04, rb: 0.04, m: stick, part: 80 });
    for (const x of [-1, 1]) s.push({ k: 'tube', a: [hand[0], hand[1] + 0.02, 1.28], b: [hand[0] + x * 0.15, hand[1] + 0.02, 1.52], ra: 0.04, rb: 0.02, m: stick, part: 80 });
    return s;
  });
}
