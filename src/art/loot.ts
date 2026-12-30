import type { GearData } from '../core/data';
import { bake, glowing, mat, type Material, type Picture, type Shape, type V3 } from './bake';
import { noise3 } from './noise';
import { weaponPicture } from './people';

/** Small pictures of the things demons drop and heroes wear. */
const GOLD = mat(0xf0bd4e, { shine: 0.9 });
const GLASS = mat(0xe8dcf4, { shine: 0.9 });
const BLOOD = mat(0xe0203c, { shine: 0.8 });
const CORK = mat(0x7a4a2c);
const cloth = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 3) - 0.5) * 0.3 });

export function coin(turn: number): Picture {
  const wide = Math.max(0.08, Math.abs(Math.cos(turn)));
  return bake([{ k: 'egg', c: [0, 0, 0], r: [0.17 * wide, 0.06, 0.17], m: GOLD }, { k: 'dab', c: [0, 0.06, 0.01], r: 0.05 * wide, m: mat(0x9a6420) }], { w: 9, h: 9, ox: 4, oy: 4, ppm: 18, camera: 0 });
}
export function vial(big: boolean): Picture {
  const k = big ? 1.45 : 1;
  const s: Shape[] = [
    { k: 'egg', c: [0, 0, 0.13 * k], r: [0.13 * k, 0.12 * k, 0.13 * k], m: BLOOD, part: 1 },
    { k: 'tube', a: [0, 0, 0.22 * k], b: [0, 0, 0.32 * k], ra: 0.05 * k, rb: 0.05 * k, m: GLASS, part: 2 },
    { k: 'egg', c: [0, 0, 0.36 * k], r: [0.055 * k, 0.05 * k, 0.045 * k], m: CORK, part: 3 },
  ];
  return bake(s, { w: 14, h: 16, ox: 7, oy: 13, ppm: 20, camera: 0.2 });
}

/** A rolled spell with a violet seal. */
export function scrollPicture(): Picture {
  const paper = mat(0xf0e2bc, { pattern: (u) => (Math.sin(u * 40) > 0.75 ? -0.14 : 0) });
  const s: Shape[] = [
    { k: 'tube', a: [-0.24, 0, 0.12], b: [0.24, 0, 0.2], ra: 0.085, rb: 0.085, m: paper, part: 1 },
    { k: 'egg', c: [-0.25, 0, 0.118], r: [0.03, 0.105, 0.105], m: mat(0xb88a48, { shine: 0.5 }), part: 2 },
    { k: 'egg', c: [0.25, 0, 0.202], r: [0.03, 0.105, 0.105], m: mat(0xb88a48, { shine: 0.5 }), part: 2 },
    { k: 'dab', c: [0, 0.09, 0.16], r: 0.07, m: glowing(0xa070ff) },
  ];
  return bake(s, { w: 16, h: 14, ox: 8, oy: 10, ppm: 22, camera: 0.25 });
}

function shapes(g: GearData): Shape[] {
  const c = g.colour;
  const main = mat(c, { shine: 0.7 });
  switch (g.picture) {
    case 'plate':
      return [
        { k: 'egg', c: [0, 0, 0.3], r: [0.27, 0.16, 0.27], m: main, part: 1 },
        { k: 'egg', c: [0, 0.03, 0.06], r: [0.2, 0.14, 0.15], m: main, part: 2 },
        ...[-1, 1].map((x): Shape => ({ k: 'egg', c: [x * 0.31, 0, 0.46], r: [0.13, 0.12, 0.11], m: main, part: 3 })),
        { k: 'drum', c: [0, 0, 0.1], r: 0.22, h: 0.03, m: GOLD, part: 4 },
        { k: 'dab', c: [0, 0.17, 0.36], r: 0.055, m: GOLD },
        { k: 'dab', c: [0, 0.17, 0.27], r: 0.035, m: GOLD },
        { k: 'egg', c: [0, 0.05, 0.56], r: [0.1, 0.1, 0.05], m: mat(0x1a1026), part: 5 },
      ];
    case 'coat':
    case 'robe': {
      const m = cloth(c);
      const long = g.picture === 'robe';
      return [
        { k: 'tube', a: [0, 0, 0.45], b: [0, 0, long ? -0.12 : 0.04], ra: 0.19, rb: long ? 0.32 : 0.24, m, part: 1 },
        ...[-1, 1].map((x): Shape => ({ k: 'tube', a: [x * 0.17, 0, 0.46], b: [x * 0.38, 0, 0.12], ra: 0.1, rb: 0.1, m, part: 2 })),
        { k: 'tube', a: [0, 0.2, 0.44], b: [0, 0.3, long ? -0.12 : 0.04], ra: 0.025, rb: 0.03, m: GOLD, part: 3 },
        { k: 'drum', c: [0, 0, 0.2], r: 0.24, h: 0.03, m: mat(0x3a2028), part: 4 },
        { k: 'egg', c: [0, 0.02, 0.52], r: [0.12, 0.12, 0.08], m: mat(0x1a1026), part: 5 },
      ];
    }
    case 'ring': {
      const s: Shape[] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const b = ((i + 1) / 16) * Math.PI * 2;
        const at = (q: number): V3 => [Math.cos(q) * 0.2, 0, 0.2 + Math.sin(q) * 0.2];
        s.push({ k: 'tube', a: at(a), b: at(b), ra: 0.05, rb: 0.05, m: GOLD, part: 1 });
      }
      s.push({ k: 'egg', c: [0, 0.02, 0.45], r: [0.1, 0.09, 0.085], m: glowing(c), part: 2 });
      return s;
    }
    case 'fang':
      return [
        { k: 'tube', a: [0.02, 0, 0.48], b: [-0.08, 0, 0.18], ra: 0.13, rb: 0.09, m: mat(c, { pattern: (u, v, w) => (noise3(u * 8, v * 8, w * 8, 5) - 0.5) * 0.3 }), part: 1 },
        { k: 'tube', a: [-0.08, 0, 0.18], b: [0.06, 0, -0.14], ra: 0.09, rb: 0.012, m: mat(c), part: 1 },
        { k: 'egg', c: [0.03, 0.02, 0.54], r: [0.15, 0.12, 0.07], m: mat(0xa01a2c, { shine: 0.5 }), part: 2 },
      ];
    default: {
      // A charm on a cord
      const s: Shape[] = [];
      for (const x of [-1, 1]) s.push({ k: 'tube', a: [x * 0.03, 0, 0.3], b: [x * 0.19, 0, 0.58], ra: 0.022, rb: 0.022, m: CORK, part: 1 });
      s.push({ k: 'egg', c: [0, 0, 0.14], r: [0.19, 0.1, 0.19], m: GOLD, part: 2 }, { k: 'egg', c: [0, 0.07, 0.14], r: [0.11, 0.07, 0.11], m: glowing(c), part: 3 });
      return s;
    }
  }
}

/** The picture of one piece of gear, for the ground, the bag and the pickup card. */
export function gearPicture(g: GearData): Picture {
  if (g.slot === 'weapon') return weaponPicture(g.picture, 17, g.colour);
  return bake(shapes(g), { w: 24, h: 24, ox: 12, oy: 17, ppm: 24, camera: 0.15 });
}
