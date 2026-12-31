import { add, glowing, mat, turnAxes, type Axes, type Material, type Shape, type V3 } from './bake';
import { noise3 } from './noise';

/** What stands in the jail, in the streets of Tripolis and on its docks. Sizes in metres. */

const grain = (colour: number, seed = 3): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 4, v * 16, w * 16, seed) - 0.5) * 0.42 });
const wood = grain(0x8a5636);
const dark = grain(0x5a3426, 8);
const pale = grain(0xb0804e, 5);
const iron = mat(0x5a6078, { shine: 0.6 });
const steel = mat(0xb4bccf, { shine: 0.9 });
const gold = mat(0xe8b04a, { shine: 0.8 });
const straw = mat(0xd0a850, { pattern: (u, v, w) => (noise3(u * 9, v * 26, w * 26, 4) - 0.5) * 0.9 });
const stone = mat(0x9a92a4, { pattern: (u, v, w) => (noise3(u * 6, v * 6, w * 6, 9) - 0.5) * 0.45 });
const cloth = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 5, v * 7, w * 7, 6) - 0.5) * 0.4 });
const tilt = (a: number) => turnAxes((p: V3): V3 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]]);
const box = (c: V3, r: V3, m: Material, part: number, axes?: Axes): Shape => ({ k: 'box', c, r, m, part, axes });

/** Three beds, one above the other, with thin blankets. */
export function bunk(): Shape[] {
  const s: Shape[] = [];
  for (const x of [-0.92, 0.92]) for (const y of [-0.34, 0.34]) s.push(box([x, y, 1.02], [0.055, 0.055, 1.02], dark, 1));
  [0.3, 0.98, 1.66].forEach((z, i) => {
    s.push(box([0, 0, z - 0.08], [0.92, 0.34, 0.05], wood, 2 + i));
    s.push({ k: 'egg', c: [0.12, 0.02, z + 0.03], r: [0.74, 0.33, 0.13], m: cloth([0x9a6458, 0x8a5e66, 0x7a6a58][i]!), part: 10 + i });
    s.push({ k: 'egg', c: [-0.68, 0.02, z + 0.07], r: [0.2, 0.27, 0.11], m: cloth(0xd8ccb4), part: 14 + i });
  });
  return s;
}
/** A plank on two legs. That is the bed. */
export function cot(): Shape[] {
  return [box([0, 0, 0.3], [0.86, 0.32, 0.05], wood, 1), box([-0.66, 0, 0.13], [0.05, 0.28, 0.14], dark, 2), box([0.66, 0, 0.13], [0.05, 0.28, 0.14], dark, 2), { k: 'egg', c: [0.15, 0.0, 0.4], r: [0.6, 0.28, 0.09], m: cloth(0x7a6656), part: 3 }, { k: 'egg', c: [-0.62, 0, 0.42], r: [0.17, 0.22, 0.09], m: straw, part: 4 }];
}
export function bucket(): Shape[] {
  return [{ k: 'drum', c: [0, 0, 0.19], r: 0.17, top: 1.25, h: 0.19, m: grain(0x6a5464), part: 1 }, { k: 'drum', c: [0, 0, 0.375], r: 0.175, h: 0.012, m: mat(0x2a2030), part: 2 }, { k: 'drum', c: [0, 0, 0.11], r: 0.195, h: 0.02, m: iron, part: 3 }, { k: 'tube', a: [-0.2, 0, 0.36], b: [0.05, 0.22, 0.27], ra: 0.015, rb: 0.015, m: iron, part: 4 }];
}
/** The guards' table, with a game of cards that nobody will finish. */
export function cards(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.72], [1.35, 0.55, 0.06], wood, 1), box([0, 0.5, 0.64], [1.3, 0.04, 0.06], dark, 2)];
  for (const x of [-1.2, 1.2]) for (const y of [-0.4, 0.42]) s.push(box([x, y, 0.33], [0.06, 0.06, 0.34], dark, 3));
  const card = mat(0xf4ecd8);
  for (const [x, y, a, red] of [[-0.8, 0.2, 0.3, 1], [-0.62, 0.24, -0.2, 0], [-0.3, -0.1, 0.8, 1], [-0.1, 0.02, 0.1, 0], [0.1, -0.06, -0.5, 1], [0.6, 0.26, 0.2, 0], [0.8, 0.2, -0.35, 1]] as const) {
    s.push(box([x, y, 0.795], [0.075, 0.1, 0.008], card, 5, tilt(a)), { k: 'dab', c: [x, y, 0.81], r: 0.034, m: mat(red ? 0xc8203a : 0x2a2030) });
  }
  s.push({ k: 'tube', a: [1.05, -0.25, 0.78], b: [1.05, -0.25, 1.02], ra: 0.075, rb: 0.07, m: mat(0x8a6a4a, { shine: 0.4 }), part: 8 }, { k: 'tube', a: [-1.1, -0.28, 0.78], b: [-1.1, -0.28, 0.94], ra: 0.05, rb: 0.055, m: mat(0xe8e0d0), part: 9 }, { k: 'egg', c: [-1.1, -0.28, 1.0], r: [0.03, 0.03, 0.055], m: glowing(0xffc05a), part: 10 });
  return s;
}
export function stool(): Shape[] {
  return [{ k: 'drum', c: [0, 0, 0.42], r: 0.2, h: 0.04, m: wood, part: 1 }, ...[[-0.12, -0.1], [0.12, -0.1], [0, 0.13]].map(([x, y]): Shape => ({ k: 'tube', a: [x!, y!, 0.4], b: [x! * 1.4, y! * 1.4, 0], ra: 0.035, rb: 0.03, m: dark, part: 2 }))];
}
/** A long board on trestles, with whatever is left of dinner. `bare`: near the end there is nothing on it. */
export function longTable(bare = false): Shape[] {
  const s: Shape[] = [box([0, 0, 0.74], [1.9, 0.42, 0.05], wood, 1), box([0, 0.4, 0.66], [1.84, 0.03, 0.05], dark, 2)];
  for (const x of [-1.5, 0, 1.5]) s.push(box([x, 0, 0.36], [0.05, 0.32, 0.36], dark, 3), box([x, 0, 0.06], [0.07, 0.4, 0.05], dark, 3));
  for (const y of [-0.78, 0.78]) {
    s.push(box([0, y, 0.42], [1.8, 0.14, 0.035], pale, 4));
    for (const x of [-1.5, 1.5]) s.push(box([x, y, 0.2], [0.05, 0.12, 0.2], dark, 5));
  }
  const mug = mat(0x8a6a4a, { shine: 0.4 });
  const cups: [number, number][] = bare ? [[-1.1, 0.1], [0.9, -0.16]] : [[-1.6, 0.18], [-1.1, -0.2], [-0.5, 0.2], [0.35, -0.22], [0.9, 0.16], [1.5, -0.12]];
  for (const [x, y] of cups) s.push({ k: 'tube', a: [x, y, 0.79], b: [x, y, 0.96], ra: 0.065, rb: 0.06, m: mug, part: 6 });
  if (!bare) {
    for (const [x, y] of [[-0.8, 0.02], [1.2, 0.02]] as const) s.push({ k: 'drum', c: [x, y, 0.82], r: 0.2, h: 0.02, m: mat(0xc8c0b8, { shine: 0.5 }), part: 7 }, { k: 'egg', c: [x, y, 0.88], r: [0.13, 0.1, 0.08], m: mat(0xc8904a), part: 8 });
    s.push({ k: 'egg', c: [0, -0.04, 0.9], r: [0.2, 0.13, 0.12], m: mat(0x9a5a34, { shine: 0.5 }), part: 9 });
  }
  for (const x of [-0.25, 0.62]) s.push({ k: 'tube', a: [x, 0.05, 0.78], b: [x, 0.05, bare ? 0.86 : 1.0], ra: 0.035, rb: 0.03, m: mat(0xe8e0d0), part: 10 }, { k: 'egg', c: [x, 0.05, bare ? 0.91 : 1.06], r: [0.028, 0.028, 0.055], m: glowing(0xffc05a), part: 11 });
  return s;
}
/** The seat of the kings of Brandaria: black oak, a wolf's fur, and antlers over it. */
export function highSeat(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.28], [0.42, 0.36, 0.28], wood, 1), box([0, 0.3, 1.0], [0.42, 0.07, 0.75], dark, 2), box([0, 0.26, 1.1], [0.3, 0.05, 0.5], mat(0x1f6a40, { pattern: (u, v) => (Math.abs(Math.sin(u * 14) * Math.sin(v * 14)) > 0.7 ? 0.5 : 0) }), 3)];
  for (const x of [-0.42, 0.42]) s.push(box([x, 0.02, 0.7], [0.06, 0.34, 0.05], pale, 4), box([x, -0.26, 0.48], [0.055, 0.055, 0.24], dark, 5), { k: 'egg', c: [x, -0.32, 0.74], r: [0.08, 0.09, 0.08], m: gold, part: 6 });
  s.push({ k: 'egg', c: [0, -0.06, 0.6], r: [0.38, 0.3, 0.07], m: mat(0x8a8490, { pattern: (u, v, w) => (noise3(u * 20, v * 12, w * 20, 5) - 0.5) * 0.8 }), part: 7 });
  for (const e of [-1, 1]) {
    s.push({ k: 'tube', a: [e * 0.12, 0.28, 1.72], b: [e * 0.5, 0.26, 2.0], ra: 0.04, rb: 0.032, m: gold, part: 8 }, { k: 'tube', a: [e * 0.5, 0.26, 2.0], b: [e * 0.44, 0.26, 2.36], ra: 0.032, rb: 0.015, m: gold, part: 8 });
    s.push({ k: 'tube', a: [e * 0.36, 0.27, 1.9], b: [e * 0.24, 0.27, 2.2], ra: 0.025, rb: 0.012, m: gold, part: 8 }, { k: 'tube', a: [e * 0.5, 0.26, 2.04], b: [e * 0.72, 0.26, 2.2], ra: 0.025, rb: 0.012, m: gold, part: 8 });
  }
  return s;
}
/** A straw bed on the floor for somebody who was carried in. */
export function pallet(): Shape[] {
  return [box([0, 0, 0.07], [0.95, 0.36, 0.07], straw, 1), { k: 'egg', c: [0.2, 0, 0.18], r: [0.68, 0.32, 0.07], m: cloth(0x8a7a6a), part: 2 }, { k: 'egg', c: [-0.74, 0, 0.18], r: [0.16, 0.24, 0.08], m: cloth(0xd0c4ac), part: 3 }];
}
/** One small room in a small house: boards, a plaster wall, four coats on their hooks. */
export function familyRoom(): Shape[] {
  const s: Shape[] = [];
  const planks = [grain(0x6e4630, 11), grain(0x7a4e34, 12), grain(0x644030, 13)];
  for (let i = 0; i < 20; i++) s.push(box([0, 0.21 + i * 0.42, -0.03], [3.7, 0.2, 0.03], planks[(i * 5) % 3]!, 1 + (i % 2)));
  const plaster = mat(0x8a7c70, { pattern: (u, v, w) => (noise3(u * 3, v * 3, w * 3, 14) - 0.5) * 0.4 });
  s.push(box([0, -0.12, 1.15], [3.7, 0.08, 1.15], plaster, 4), box([0, -0.03, 0.12], [3.7, 0.04, 0.12], dark, 5), box([0, -0.03, 2.24], [3.7, 0.06, 0.09], dark, 5));
  for (const x of [-3.62, -1.3, 1.3, 3.62]) s.push(box([x, -0.02, 1.15], [0.09, 0.06, 1.15], dark, 6));
  s.push(box([2.4, -0.02, 1.35], [0.42, 0.04, 0.4], mat(0x1c2038), 7), box([2.4, 0.01, 1.35], [0.03, 0.03, 0.4], pale, 8), box([2.4, 0.01, 1.35], [0.42, 0.03, 0.03], pale, 8));
  // Two large coats and two small ones
  [[-3.1, 0.5, 0x4a5a6a], [-2.6, 0.46, 0x6a3a3a], [-2.15, 0.3, 0x3a6a4a], [-1.76, 0.24, 0x8a6a3a]].forEach(([x, tall, c], i) => s.push({ k: 'egg', c: [x!, 0.06, 1.62 - tall!], r: [0.15 + tall! * 0.1, 0.07, tall!], m: cloth(c!), part: 9 + i }));
  s.push(box([0, 0.0, 1.5], [0.7, 0.12, 0.03], wood, 14));
  for (const [x, c] of [[-0.45, 0x8a94a8], [-0.1, 0xa06a4a], [0.2, 0x8a94a8], [0.5, 0x6a7a5a]] as const) s.push({ k: 'egg', c: [x, 0.04, 1.62], r: [0.1, 0.08, 0.11], m: mat(c, { shine: 0.4 }), part: 15 });
  return s;
}
/** The jailer's desk: the book of names, an ink pot, a candle. */
export function desk(): Shape[] {
  const page = mat(0xf2e8cc);
  const ink = mat(0x5a4a5a, {}, 3);
  const s: Shape[] = [box([0, 0, 0.74], [1.0, 0.48, 0.05], wood, 1), box([0, 0.42, 0.42], [0.96, 0.04, 0.3], dark, 2), box([-0.9, 0, 0.36], [0.06, 0.4, 0.36], dark, 3), box([0.9, 0, 0.36], [0.06, 0.4, 0.36], dark, 3)];
  s.push(box([0, 0.05, 0.8], [0.34, 0.24, 0.02], mat(0x8a2434), 4), box([-0.155, 0.05, 0.83], [0.15, 0.2, 0.014], page, 5, turnAxes((p: V3): V3 => [p[0], p[1], p[2] - p[0] * 0.12])), box([0.155, 0.05, 0.83], [0.15, 0.2, 0.014], page, 6));
  for (let i = 0; i < 4; i++) for (const x of [-0.2, -0.12, 0.12, 0.2]) s.push({ k: 'dab', c: [x, -0.06 + i * 0.07, 0.86], r: 0.024, m: ink });
  s.push({ k: 'egg', c: [-0.62, -0.05, 0.84], r: [0.07, 0.07, 0.07], m: mat(0x2a2438, { shine: 0.6 }), part: 7 }, { k: 'tube', a: [-0.62, -0.05, 0.88], b: [-0.5, -0.1, 1.16], ra: 0.012, rb: 0.03, m: mat(0xe8e0f0), part: 8 });
  s.push({ k: 'tube', a: [0.72, -0.15, 0.78], b: [0.72, -0.15, 0.98], ra: 0.045, rb: 0.04, m: mat(0xe8e0d0), part: 9 }, { k: 'egg', c: [0.72, -0.15, 1.04], r: [0.03, 0.03, 0.06], m: glowing(0xffc05a), part: 10 });
  return s;
}
export function shelf(): Shape[] {
  const s: Shape[] = [box([0, 0, 1.05], [0.78, 0.2, 1.05], dark, 1), box([0, 0.03, 1.02], [0.7, 0.2, 0.96], mat(0x2c1a20), 2)];
  const colours = [0xb03a3a, 0xe0d4b8, 0x6a4a9a, 0x2f7a5a, 0x3a6ab0, 0xd08a3a, 0x8a3a6a, 0x4a4a6a];
  [0.22, 0.78, 1.34].forEach((z, r) => {
    s.push(box([0, 0.06, z - 0.05], [0.74, 0.21, 0.035], wood, 3));
    for (let i = 0; i < 9; i++) {
      if ((i * 7 + r * 3) % 8 === 0) continue;
      const tall = 0.17 + ((i * 5 + r) % 4) * 0.022;
      s.push(box([-0.58 + i * 0.145, 0.16, z + tall], [0.052, 0.08, tall], mat(colours[(i * 3 + r * 5) % 8]!), 10 + r * 9 + i, i % 4 === 3 ? turnAxes((p: V3): V3 => [p[0] * 0.98 - p[2] * 0.18, p[1], p[2] * 0.98 + p[0] * 0.18]) : undefined));
    }
  });
  s.push(box([0, 0.02, 2.1], [0.84, 0.25, 0.06], wood, 4));
  return s;
}
/** Swords and spears of the garrison. */
export function rack(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.95], [0.8, 0.06, 0.05], wood, 1), box([0, 0.02, 0.35], [0.8, 0.09, 0.05], wood, 1)];
  for (const x of [-0.78, 0.78]) s.push(box([x, 0, 0.6], [0.06, 0.12, 0.62], dark, 2));
  for (const [x, i] of [[-0.5, 0], [-0.17, 1], [0.17, 0], [0.5, 1]] as const) {
    if (i) s.push({ k: 'tube', a: [x, 0.1, 0.02], b: [x, 0.0, 1.55], ra: 0.026, rb: 0.026, m: pale, part: 3 }, { k: 'tube', a: [x, 0, 1.52], b: [x, 0, 1.82], ra: 0.05, rb: 0.006, m: steel, part: 4 });
    else s.push(box([x, 0.09, 0.72], [0.04, 0.014, 0.42], steel, 5), box([x, 0.09, 1.14], [0.12, 0.025, 0.026], gold, 6), { k: 'tube', a: [x, 0.09, 1.14], b: [x, 0.09, 1.34], ra: 0.028, rb: 0.028, m: dark, part: 6 });
  }
  return s;
}
export function crate(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.36], [0.4, 0.36, 0.36], pale, 1)];
  for (const z of [0.06, 0.66]) s.push(box([0, 0, z], [0.425, 0.385, 0.05], wood, 2));
  for (const x of [-0.37, 0.37]) s.push(box([x, 0.355, 0.36], [0.05, 0.03, 0.34], wood, 2));
  s.push({ k: 'tube', a: [-0.33, 0.38, 0.1], b: [0.33, 0.38, 0.62], ra: 0.045, rb: 0.045, m: wood, part: 3 });
  return s;
}
export function barrel(): Shape[] {
  const s: Shape[] = [{ k: 'drum', c: [0, 0, 0.23], r: 0.27, top: 1.2, h: 0.23, m: wood, part: 1 }, { k: 'drum', c: [0, 0, 0.68], r: 0.325, top: 0.84, h: 0.23, m: wood, part: 1 }, { k: 'drum', c: [0, 0, 0.92], r: 0.255, h: 0.012, m: pale, part: 2 }];
  for (const [z, r] of [[0.12, 0.29], [0.42, 0.33], [0.8, 0.3]] as const) s.push({ k: 'drum', c: [0, 0, z], r, h: 0.026, m: iron, part: 3 });
  return s;
}
/** Broken beams and blocks. The city comes down piece by piece. */
export function rubble(): Shape[] {
  const s: Shape[] = [];
  const spots: [number, number, number, number, number][] = [[-0.7, 0.1, 0.2, 0.3, 0.3], [-0.1, -0.12, 0.34, 0.36, -0.4], [0.6, 0.06, 0.24, 0.3, 0.9], [0.15, 0.4, 0.14, 0.2, 0.2], [-0.45, 0.46, 0.11, 0.17, 1.2], [0.85, 0.42, 0.1, 0.15, 0.5], [-1.05, 0.35, 0.09, 0.14, 0.1]];
  spots.forEach(([x, y, z, r, a], i) => s.push(box([x, y, z], [r, r * 0.8, r * 0.72], i % 3 === 1 ? mat(0x9a5a48, { pattern: (u, v, w) => (noise3(u * 7, v * 7, w * 7, 5) - 0.5) * 0.4 }) : stone, i + 1, tilt(a))));
  s.push({ k: 'tube', a: [-1.1, 0.3, 0.12], b: [0.45, -0.1, 0.92], ra: 0.08, rb: 0.07, m: mat(0x2c1c20), part: 20 }, { k: 'tube', a: [1.1, 0.25, 0.1], b: [0.0, 0.1, 0.72], ra: 0.075, rb: 0.065, m: mat(0x34201f), part: 21 });
  s.push({ k: 'egg', c: [0.42, -0.08, 0.93], r: [0.05, 0.05, 0.05], m: glowing(0xff7a2a), part: 22 }, { k: 'egg', c: [0.05, 0.2, 0.62], r: [0.04, 0.04, 0.04], m: glowing(0xff9a3a), part: 22 });
  return s;
}
/** Carts, planks and spears turned into a wall in a hurry. */
export function barricade(): Shape[] {
  const s: Shape[] = [];
  for (const x of [-1.05, -0.35, 0.35, 1.05]) {
    s.push({ k: 'tube', a: [x - 0.3, 0.32, 0.04], b: [x + 0.18, -0.12, 1.25], ra: 0.055, rb: 0.018, m: wood, part: 1 }, { k: 'tube', a: [x + 0.3, 0.3, 0.04], b: [x - 0.18, -0.1, 1.15], ra: 0.055, rb: 0.018, m: dark, part: 2 });
  }
  s.push({ k: 'tube', a: [-1.45, 0.1, 0.55], b: [1.45, 0.1, 0.62], ra: 0.075, rb: 0.075, m: wood, part: 3 }, box([-0.6, 0.02, 0.3], [0.55, 0.05, 0.14], pale, 4, turnAxes((p: V3): V3 => [p[0] * 0.98 - p[2] * 0.2, p[1], p[2] * 0.98 + p[0] * 0.2])), box([0.65, 0.05, 0.36], [0.6, 0.05, 0.13], pale, 5));
  return s;
}
/** A marble column. `broken` ones end in a jagged stump. */
export function column(broken = false): Shape[] {
  const marble = mat(0xe0d4cc, { pattern: (u, v, w) => (Math.sin(Math.atan2(u, v) * 9) > 0.45 ? -0.2 : 0.05) + (noise3(u * 5, v * 5, w * 3, 4) - 0.5) * 0.18 });
  const plain = mat(0xe4d8ce, { pattern: (u, v, w) => (noise3(u * 5, v * 5, w * 3, 4) - 0.5) * 0.2 });
  const h = broken ? 0.62 : 1.5;
  const s: Shape[] = [box([0, 0, 0.09], [0.44, 0.4, 0.09], plain, 1), { k: 'drum', c: [0, 0, 0.24], r: 0.37, h: 0.07, m: plain, part: 2 }, { k: 'drum', c: [0, 0, 0.3 + h], r: 0.31, top: 0.9, h, m: marble, part: 3 }];
  if (!broken) s.push({ k: 'drum', c: [0, 0, 3.36], r: 0.3, top: 1.35, h: 0.08, m: plain, part: 4 }, box([0, 0, 3.52], [0.44, 0.4, 0.09], plain, 5));
  else s.push({ k: 'egg', c: [0.08, 0.02, 1.56], r: [0.2, 0.22, 0.16], m: plain, part: 4 }, { k: 'egg', c: [-0.14, 0.05, 1.5], r: [0.12, 0.16, 0.1], m: plain, part: 4 }, { k: 'tube', a: [0.55, 0.45, 0.22], b: [1.35, 0.25, 0.24], ra: 0.25, rb: 0.24, m: marble, part: 6 });
  return s;
}
/** The fountain on the square. The water in it has turned the colour of the sky. */
/** The same fountain where the city still stands: clear water that runs over the upper bowl and never stops. */
export function spring(t: number): Shape[] {
  const TAU = Math.PI * 2;
  const wet = (seed: number, fine: number) => mat(0x3f8fdc, { shine: 0.75, glow: 0.12, pattern: (u, v) => {
    const r = Math.hypot(u, v);
    // Rings that run outward, and small waves across them
    const ring = Math.sin(r * fine - t * TAU * 2);
    return ring * 0.2 + Math.sin(u * 11 + v * 6 + t * TAU + seed) * 0.12 + (ring > 0.86 ? 0.3 : 0);
  } });
  const clear = mat(0x7cc4f4, { shine: 0.9, glow: 0.2 });
  const foam = mat(0xeaf8ff, { shine: 0.6, glow: 0.3 });
  const s = fountain().map((q): Shape => (q.k !== 'drum' ? q : q.part === 2 ? { ...q, m: wet(0, 13) } : q.part === 5 ? { ...q, m: wet(2, 17) } : q));
  // Eight threads of water that fall from the rim of the bowl
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    for (let n = 0; n < 6; n++) {
      const k = (n + t * 2 + i * 0.37) % 6 / 6;
      const at = (q: number): V3 => [Math.sin(a) * (0.74 + 0.42 * q), Math.cos(a) * (0.74 + 0.42 * q), 1.32 - 0.88 * q * q];
      s.push({ k: 'tube', a: at(k), b: at(Math.min(1, k + 0.12)), ra: 0.034, rb: 0.026, m: n % 3 ? clear : foam, part: 20 });
    }
    // Where it lands the water jumps
    const j = (t * 2 + i * 0.29) % 1;
    for (const e of [-1, 1]) s.push({ k: 'dab', c: [Math.sin(a) * 1.18 + e * 0.1 * j, Math.cos(a) * 1.18, 0.44 + Math.sin(j * Math.PI) * 0.14], r: 0.034, m: foam });
  }
  // And a little spring around the foot of the phoenix
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const j = (t * 2 + i / 6) % 1;
    s.push({ k: 'dab', c: [Math.sin(a) * (0.16 + 0.36 * j), Math.cos(a) * (0.16 + 0.36 * j), 1.36 + Math.sin(j * Math.PI) * 0.34], r: 0.036, m: j > 0.5 ? foam : clear });
  }
  return s;
}
export function fountain(): Shape[] {
  const marble = mat(0xd4c8c4, { pattern: (u, v, w) => (noise3(u * 4, v * 4, w * 4, 4) - 0.5) * 0.3 });
  const water = mat(0xb04a4a, { shine: 0.6, glow: 0.25, pattern: (u, v) => Math.sin(u * 9 + v * 7) * 0.16 });
  return [
    { k: 'drum', c: [0, 0, 0.2], r: 1.75, top: 1.03, h: 0.2, m: marble, part: 1 }, { k: 'drum', c: [0, 0, 0.41], r: 1.55, h: 0.012, m: water, part: 2 },
    { k: 'drum', c: [0, 0, 0.75], r: 0.24, h: 0.4, m: marble, part: 3 }, { k: 'drum', c: [0, 0, 1.2], r: 0.5, top: 1.55, h: 0.1, m: marble, part: 4 }, { k: 'drum', c: [0, 0, 1.305], r: 0.7, h: 0.01, m: water, part: 5 },
    { k: 'tube', a: [0, 0, 1.3], b: [0, 0, 1.75], ra: 0.12, rb: 0.09, m: marble, part: 6 },
    // The phoenix on top has lost a wing
    { k: 'egg', c: [0, 0, 1.92], r: [0.14, 0.12, 0.2], m: gold, part: 7 }, { k: 'tube', a: [0, 0.02, 2.05], b: [0.05, 0.08, 2.26], ra: 0.075, rb: 0.055, m: gold, part: 7 }, { k: 'tube', a: [0.05, 0.1, 2.27], b: [0.07, 0.22, 2.24], ra: 0.04, rb: 0.01, m: gold, part: 7 },
    { k: 'tube', a: [-0.1, 0, 2.0], b: [-0.5, -0.05, 2.42], ra: 0.1, rb: 0.03, m: gold, part: 8 }, { k: 'tube', a: [-0.14, 0, 1.95], b: [-0.56, -0.05, 2.2], ra: 0.08, rb: 0.03, m: gold, part: 8 }, { k: 'tube', a: [0.1, 0, 2.0], b: [0.2, 0, 2.06], ra: 0.08, rb: 0.05, m: gold, part: 9 },
  ];
}
/** A market stall somebody left in the middle of a sentence. */
export function stall(cloth = 0xb0303c, goods = [0xd04040, 0xe0a040, 0x7aa04a]): Shape[] {
  const s: Shape[] = [box([0, 0, 0.45], [1.0, 0.42, 0.45], wood, 1), box([0, 0.02, 0.92], [1.06, 0.47, 0.04], pale, 2)];
  for (const x of [-0.98, 0.98]) s.push({ k: 'tube', a: [x, -0.36, 0], b: [x, -0.36, 2.0], ra: 0.045, rb: 0.045, m: dark, part: 3 }, { k: 'tube', a: [x, 0.42, 0], b: [x, 0.42, 1.72], ra: 0.045, rb: 0.045, m: dark, part: 3 });
  s.push(box([0, 0.05, 1.88], [1.16, 0.56, 0.03], mat(cloth, { pattern: (u) => (Math.floor((u + 8) * 3.4) % 2 ? 0.34 : -0.1) }), 4, turnAxes((p: V3): V3 => [p[0], p[1] * 0.96 + p[2] * 0.3, p[2] * 0.96 - p[1] * 0.3])));
  for (const [x, y, c] of [[-0.7, 0.1, 0], [-0.55, 0.2, 0], [-0.62, -0.02, 0], [-0.15, 0.12, 1], [0.02, 0.2, 1], [-0.06, 0.0, 1], [0.5, 0.1, 2], [0.68, 0.18, 2]] as const) s.push({ k: 'egg', c: [x, y, 1.02], r: [0.1, 0.1, 0.09], m: mat(goods[c]!, { shine: 0.4 }), part: 6 });
  return s;
}
export function bollard(): Shape[] {
  const rope = mat(0xc8a86a, { pattern: (u) => (Math.sin(u * 60) > 0 ? 0.14 : -0.16) });
  return [{ k: 'drum', c: [0, 0, 0.3], r: 0.17, h: 0.3, m: iron, part: 1 }, { k: 'drum', c: [0, 0, 0.62], r: 0.23, top: 0.8, h: 0.07, m: iron, part: 2 }, { k: 'drum', c: [0, 0, 0.24], r: 0.215, h: 0.09, m: rope, part: 3 }, { k: 'tube', a: [0.15, 0.1, 0.2], b: [0.6, 0.7, 0.02], ra: 0.045, rb: 0.045, m: rope, part: 4 }];
}
/** Goods stacked for a ship that will carry people instead. */
export function cargo(): Shape[] {
  const at = (s: Shape[], d: V3, base: number): Shape[] => s.map((q): Shape => (q.k === 'tube' ? { ...q, a: add(q.a, d), b: add(q.b, d), part: (q.part ?? 0) + base } : { ...q, c: add(q.c, d), part: ('part' in q ? (q.part ?? 0) : 0) + base }) as Shape);
  return [...at(crate(), [-0.55, 0, 0], 0), ...at(crate(), [0.42, 0.05, 0], 20), ...at(crate(), [-0.1, -0.05, 0.72], 40), ...at(barrel(), [1.15, 0.15, 0], 60)];
}
/** An iron torch on a wall. */
export function torch(): Shape[] {
  return [{ k: 'tube', a: [0, -0.05, 0.9], b: [0, 0.16, 1.15], ra: 0.035, rb: 0.05, m: iron, part: 1 }, { k: 'drum', c: [0, 0.18, 1.2], r: 0.09, top: 1.3, h: 0.06, m: iron, part: 2 }, { k: 'egg', c: [0, 0.18, 1.28], r: [0.075, 0.075, 0.05], m: glowing(0xff8a34), part: 3 }];
}
/** Somebody who has been chained to this wall for a very long time. */
export function chained(): Shape[] {
  const bone = mat(0xd8ccb0, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 2) - 0.5) * 0.4 });
  const pit = mat(0x1c1420);
  const s: Shape[] = [];
  for (const x of [-1, 1]) s.push({ k: 'tube', a: [x * 0.52, -0.05, 1.75], b: [x * 0.4, 0.02, 1.12], ra: 0.022, rb: 0.022, m: iron, part: 1 }, { k: 'tube', a: [x * 0.4, 0.02, 1.12], b: [x * 0.16, 0.05, 0.74], ra: 0.035, rb: 0.03, m: bone, part: 2 }, { k: 'tube', a: [x * 0.1, 0.05, 0.16], b: [x * 0.24, 0.42, 0.2], ra: 0.045, rb: 0.035, m: bone, part: 3 }, { k: 'tube', a: [x * 0.24, 0.42, 0.2], b: [x * 0.18, 0.7, 0.04], ra: 0.035, rb: 0.03, m: bone, part: 3 });
  s.push({ k: 'egg', c: [0, 0.02, 0.62], r: [0.18, 0.11, 0.17], m: mat(0x5a4a48, { pattern: (_u, _v, w) => (Math.sin(w * 60) > 0 ? 0.3 : -0.2) }), part: 4 }, { k: 'tube', a: [0, 0, 0.5], b: [0, 0.03, 0.14], ra: 0.05, rb: 0.11, m: bone, part: 4 });
  s.push({ k: 'egg', c: [0.03, 0.1, 0.92], r: [0.12, 0.13, 0.13], m: bone, part: 5 }, { k: 'dab', c: [-0.02, 0.22, 0.93], r: 0.034, m: pit }, { k: 'dab', c: [0.08, 0.215, 0.93], r: 0.034, m: pit });
  return s;
}
