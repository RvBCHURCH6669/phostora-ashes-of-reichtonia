import type { GearData } from '../core/data';
import type { GoodData } from '../core/items';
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
export function vial(big: boolean, colour?: number): Picture {
  const k = big ? 1.45 : 1;
  const BLOOD2 = colour === undefined ? BLOOD : mat(colour, { shine: 0.8 });
  const s: Shape[] = [
    { k: 'egg', c: [0, 0, 0.13 * k], r: [0.13 * k, 0.12 * k, 0.13 * k], m: BLOOD2, part: 1 },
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
    case 'shield':
      return [
        { k: 'egg', c: [0, 0, 0.22], r: [0.27, 0.07, 0.34], m: mat(0x8a90a8, { shine: 0.7 }), part: 1 },
        { k: 'egg', c: [0, 0.03, 0.22], r: [0.23, 0.07, 0.3], m: cloth(c), part: 2 },
        { k: 'egg', c: [0, 0.08, 0.24], r: [0.08, 0.05, 0.08], m: GOLD, part: 3 },
        ...[-1, 1].map((x): Shape => ({ k: 'tube', a: [x * 0.11, 0.09, 0.24], b: [x * 0.17, 0.08, 0.24], ra: 0.02, rb: 0.014, m: GOLD, part: 4 })),
        ...[-1, 1].map((z): Shape => ({ k: 'tube', a: [0, 0.09, 0.24 + z * 0.11], b: [0, 0.08, 0.24 + z * 0.2], ra: 0.02, rb: 0.014, m: GOLD, part: 4 })),
      ];
    case 'quiver':
      return [
        { k: 'tube', a: [0.12, 0, -0.1], b: [-0.08, 0, 0.36], ra: 0.09, rb: 0.12, m: cloth(c), part: 1 },
        { k: 'drum', c: [-0.07, 0, 0.34], r: 0.13, h: 0.03, m: GOLD, part: 2 },
        ...[-0.07, 0, 0.07].flatMap((x, i): Shape[] => [{ k: 'tube', a: [-0.08 + x, 0, 0.36], b: [-0.16 + x, 0, 0.56 + (i % 2) * 0.05], ra: 0.016, rb: 0.014, m: CORK, part: 3 + i }, { k: 'tube', a: [-0.13 + x, 0, 0.47], b: [-0.17 + x, 0, 0.6 + (i % 2) * 0.05], ra: 0.04, rb: 0.03, m: mat(0xf0ece4), part: 3 + i }]),
      ];
    case 'tome':
      return [
        { k: 'box', c: [0, 0, 0.2], r: [0.22, 0.09, 0.28], m: cloth(c), part: 1 },
        { k: 'box', c: [0.03, 0.02, 0.2], r: [0.21, 0.065, 0.25], m: mat(0xe8dcc0), part: 2 },
        { k: 'box', c: [-0.01, 0.08, 0.2], r: [0.2, 0.02, 0.27], m: cloth(c), part: 3 },
        { k: 'dab', c: [0, 0.12, 0.22], r: 0.09, m: GOLD },
        ...[[-0.17, 0.42], [0.15, 0.42], [-0.17, -0.02], [0.15, -0.02]].map(([x, z]): Shape => ({ k: 'dab', c: [x!, 0.12, z!], r: 0.045, m: GOLD })),
      ];
    case 'orb':
      return [
        { k: 'egg', c: [0, 0, 0.26], r: [0.21, 0.2, 0.21], m: glowing(c), part: 1 },
        { k: 'dab', c: [-0.07, 0.18, 0.35], r: 0.06, m: glowing(0xffffff) },
        { k: 'drum', c: [0, 0, 0.0], r: 0.17, h: 0.05, top: 0.7, m: GOLD, part: 2 },
        ...[-1, 1].map((x): Shape => ({ k: 'tube', a: [x * 0.13, 0.04, 0.02], b: [x * 0.22, 0.05, 0.2], ra: 0.035, rb: 0.02, m: GOLD, part: 3 })),
      ];
    case 'helm':
      return [
        { k: 'egg', c: [0, 0, 0.26], r: [0.23, 0.2, 0.24], m: main, part: 1 },
        { k: 'box', c: [0, 0.18, 0.2], r: [0.15, 0.05, 0.035], m: mat(0x1a1026), part: 2 },
        { k: 'box', c: [0, 0.19, 0.08], r: [0.03, 0.05, 0.11], m: GOLD, part: 3 },
        ...[-1, 1].map((x): Shape => ({ k: 'egg', c: [x * 0.17, 0.1, 0.06], r: [0.06, 0.09, 0.13], m: main, part: 4 })),
        ...[0, 1, 2, 3, 4].map((i): Shape => ({ k: 'tube', a: [-0.12 + i * 0.06, 0, 0.46], b: [-0.17 + i * 0.085, -0.02, 0.62], ra: 0.05, rb: 0.03, m: mat(0xc02a3a), part: 5 })),
      ];
    case 'hood':
      return [
        { k: 'egg', c: [0, 0, 0.26], r: [0.24, 0.21, 0.28], m: cloth(c), part: 1 },
        { k: 'tube', a: [0, 0, 0.02], b: [0, 0, 0.1], ra: 0.27, rb: 0.2, m: cloth(c), part: 2 },
        { k: 'egg', c: [0, 0.13, 0.24], r: [0.14, 0.12, 0.18], m: mat(0x1a1026), part: 3 },
        { k: 'dab', c: [0, 0.24, 0.03], r: 0.045, m: GOLD },
      ];
    case 'circlet': {
      const s: Shape[] = [];
      for (let i = 0; i < 14; i++) {
        const at = (q: number): V3 => [Math.cos(q) * 0.24, Math.sin(q) * 0.2, 0.2];
        s.push({ k: 'tube', a: at((i / 14) * Math.PI * 2), b: at(((i + 1) / 14) * Math.PI * 2), ra: 0.045, rb: 0.045, m: GOLD, part: 1 });
      }
      for (const x of [-0.17, 0, 0.17]) s.push({ k: 'tube', a: [x, 0.17, 0.22], b: [x * 1.1, 0.17, x ? 0.36 : 0.45], ra: 0.045, rb: 0.014, m: GOLD, part: 2 });
      s.push({ k: 'egg', c: [0, 0.23, 0.25], r: [0.06, 0.05, 0.07], m: glowing(c), part: 3 });
      return s;
    }
    case 'gloves':
    case 'gauntlets': {
      const m = g.picture === 'gloves' ? cloth(c) : main;
      return [-1, 1].flatMap((x): Shape[] => [
        { k: 'tube', a: [x * 0.17, 0, -0.06], b: [x * 0.14, 0, 0.2], ra: 0.12, rb: 0.08, m, part: 1 + x },
        { k: 'egg', c: [x * 0.13, 0.02, 0.3], r: [0.1, 0.07, 0.1], m, part: 3 + x },
        ...[-0.055, 0, 0.055].map((d): Shape => ({ k: 'tube', a: [x * 0.13 + d, 0.03, 0.36], b: [x * 0.13 + d * 1.2, 0.05, 0.48], ra: 0.032, rb: 0.024, m, part: 5 + x })),
        { k: 'tube', a: [x * 0.06, 0.03, 0.28], b: [x * 0.01, 0.06, 0.37], ra: 0.032, rb: 0.024, m, part: 5 + x },
        { k: 'drum', c: [x * 0.165, 0, 0.0], r: 0.125, h: 0.022, m: GOLD, part: 7 + x },
      ]);
    }
    case 'greaves':
      return [-1, 1].flatMap((x): Shape[] => [
        { k: 'tube', a: [x * 0.13, 0, 0.5], b: [x * 0.13, 0, 0.26], ra: 0.115, rb: 0.09, m: cloth(0x4a3a48), part: 1 + x },
        { k: 'tube', a: [x * 0.13, 0, 0.22], b: [x * 0.13, 0, -0.1], ra: 0.105, rb: 0.08, m: main, part: 3 + x },
        { k: 'egg', c: [x * 0.13, 0.06, 0.24], r: [0.09, 0.08, 0.085], m: main, part: 5 + x },
        { k: 'dab', c: [x * 0.13, 0.13, 0.25], r: 0.035, m: GOLD },
      ]);
    case 'boots':
      return [-1, 1].flatMap((x): Shape[] => [
        { k: 'tube', a: [x * 0.15, 0, 0.42], b: [x * 0.15, 0, 0.06], ra: 0.105, rb: 0.09, m: cloth(c), part: 1 + x },
        { k: 'egg', c: [x * 0.17, 0.1, 0.0], r: [0.1, 0.19, 0.08], m: cloth(c), part: 1 + x },
        { k: 'drum', c: [x * 0.15, 0, 0.4], r: 0.115, h: 0.035, m: mat(0xd8c8a8), part: 3 + x },
        { k: 'dab', c: [x * 0.15, 0.1, 0.17], r: 0.035, m: GOLD },
      ]);
    case 'cloak':
      return [
        { k: 'tube', a: [0, 0, 0.5], b: [0, 0, -0.12], ra: 0.13, rb: 0.3, m: cloth(c), part: 1 },
        ...[-0.17, -0.06, 0.06, 0.17].map((x, i): Shape => ({ k: 'tube', a: [x * 0.5, 0.12, 0.44], b: [x * 1.25, 0.24, -0.12], ra: 0.05, rb: 0.075, m: cloth(c), part: 2 + (i % 2) })),
        { k: 'dab', c: [0, 0.18, 0.47], r: 0.055, m: GOLD },
      ];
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
  if (g.slot === 'weapon') return weaponPicture(g.picture, ['wand', 'daggers', 'handaxe', 'twin'].includes(g.picture) ? 26 : 17, g.colour);
  return bake(shapes(g), { w: 24, h: 24, ox: 12, oy: 17, ppm: 24, camera: 0.15 });
}

/** Everything that is not worn: food, herbs, letters, keys and so on. */
function goodShapes(g: GoodData): Shape[] {
  const c = g.colour;
  const m = cloth(c);
  const hard = mat(c, { shine: 0.6 });
  switch (g.picture) {
    case 'bread':
      return [{ k: 'egg', c: [0, 0, 0.14], r: [0.3, 0.17, 0.15], m, part: 1 }, ...[-0.13, 0, 0.13].map((x, i): Shape => ({ k: 'tube', a: [x - 0.04, 0.12, 0.2], b: [x + 0.05, 0.02, 0.28], ra: 0.022, rb: 0.022, m: mat(0xf0d0a0), part: 2 + i }))];
    case 'cheese':
      return [{ k: 'drum', c: [0, 0, 0.12], r: 0.27, h: 0.09, m, part: 1 }, { k: 'box', c: [0.12, 0.16, 0.12], r: [0.12, 0.14, 0.095], m: mat(0xffe8a0), part: 2 }, ...[[0.06, 0.12], [0.16, 0.17]].map(([x, z]): Shape => ({ k: 'dab', c: [x!, 0.31, z!], r: 0.03, m: mat(0xb88a2c) }))];
    case 'apple':
      return [{ k: 'egg', c: [0, 0, 0.18], r: [0.21, 0.2, 0.19], m: hard, part: 1 }, { k: 'tube', a: [0, 0, 0.34], b: [0.03, 0, 0.46], ra: 0.018, rb: 0.014, m: CORK, part: 2 }, { k: 'egg', c: [0.1, 0.02, 0.43], r: [0.09, 0.04, 0.035], m: mat(0x5aa84a), part: 3 }];
    case 'fish':
      return [{ k: 'egg', c: [0, 0, 0.18], r: [0.3, 0.07, 0.12], m: hard, part: 1 }, { k: 'tube', a: [-0.24, 0, 0.18], b: [-0.4, 0, 0.32], ra: 0.05, rb: 0.03, m: hard, part: 2 }, { k: 'tube', a: [-0.24, 0, 0.18], b: [-0.4, 0, 0.05], ra: 0.05, rb: 0.03, m: hard, part: 2 }, { k: 'dab', c: [0.2, 0.06, 0.22], r: 0.028, m: mat(0x1a1026) }];
    case 'meat':
      return [{ k: 'egg', c: [0.03, 0, 0.2], r: [0.24, 0.16, 0.18], m, part: 1 }, { k: 'tube', a: [-0.12, 0, 0.12], b: [-0.34, 0, -0.02], ra: 0.05, rb: 0.04, m: mat(0xf0e4d0), part: 2 }, { k: 'egg', c: [-0.36, 0, -0.03], r: [0.06, 0.05, 0.06], m: mat(0xf0e4d0), part: 3 }];
    case 'map':
      return [{ k: 'box', c: [0, 0, 0.2], r: [0.3, 0.02, 0.21], m: mat(c), part: 1 }, { k: 'tube', a: [-0.3, 0.02, -0.02], b: [-0.3, 0.02, 0.42], ra: 0.045, rb: 0.045, m: mat(0xb08a58), part: 2 }, { k: 'tube', a: [0.3, 0.02, -0.02], b: [0.3, 0.02, 0.42], ra: 0.045, rb: 0.045, m: mat(0xb08a58), part: 2 }, ...[[-0.15, 0.12], [-0.06, 0.2], [0.03, 0.17], [0.11, 0.26]].map(([x, z]): Shape => ({ k: 'dab', c: [x!, 0.03, z!], r: 0.024, m: mat(0x7a4a2c) })), { k: 'dab', c: [0.19, 0.03, 0.31], r: 0.045, m: mat(0xc02a3a) }];
    case 'herb':
      return [...[-0.16, -0.05, 0.07, 0.18].flatMap((x, i): Shape[] => [{ k: 'tube', a: [x * 0.25, 0, -0.06], b: [x, 0, 0.34 + (i % 2) * 0.08], ra: 0.016, rb: 0.014, m: mat(0x4a8a3c), part: 1 + i }, { k: 'egg', c: [x, 0.01, 0.38 + (i % 2) * 0.08], r: [0.075, 0.06, 0.055], m, part: 5 + i }, { k: 'egg', c: [x * 0.7, 0.03, 0.16], r: [0.06, 0.03, 0.03], m: mat(0x5aa84a), part: 9 + i }]), { k: 'drum', c: [0, 0, 0.0], r: 0.06, h: 0.025, m: CORK, part: 14 }];
    case 'pelt':
      return [{ k: 'egg', c: [0, 0, 0.2], r: [0.26, 0.05, 0.24], m: cloth(c), part: 1 }, ...[[-0.26, 0.4], [0.26, 0.4], [-0.27, 0.0], [0.27, 0.0]].map(([x, z]): Shape => ({ k: 'tube', a: [x! * 0.5, 0, 0.2 + (z! - 0.2) * 0.5], b: [x!, 0, z!], ra: 0.08, rb: 0.05, m: cloth(c), part: 1 })), { k: 'egg', c: [0, 0.04, 0.2], r: [0.12, 0.05, 0.17], m: mat(mixed(c)), part: 2 }];
    case 'tusk':
      return [{ k: 'tube', a: [-0.16, 0, 0.0], b: [0.0, 0, 0.08], ra: 0.075, rb: 0.065, m: hard, part: 1 }, { k: 'tube', a: [0.0, 0, 0.08], b: [0.14, 0, 0.24], ra: 0.065, rb: 0.045, m: hard, part: 1 }, { k: 'tube', a: [0.14, 0, 0.24], b: [0.18, 0, 0.46], ra: 0.045, rb: 0.008, m: hard, part: 1 }];
    case 'ingot':
      return [[-0.12, 0.02, 0.04], [0.14, 0.04, 0.05], [0.02, 0.0, 0.2]].map(([x, y, z], i): Shape => ({ k: 'egg', c: [x!, y!, z!], r: [0.16, 0.12, 0.11], m: hard, part: 1 + i }));
    case 'feather':
      return [-0.14, 0, 0.14].flatMap((x, i): Shape[] => [{ k: 'tube', a: [x * 0.3, 0, -0.08], b: [x, 0, 0.42], ra: 0.012, rb: 0.01, m: mat(0xb8b0a8), part: 1 + i }, { k: 'egg', c: [x * 0.85, 0.01, 0.26], r: [0.065, 0.03, 0.2], m, part: 4 + i }]);
    case 'arrows':
      return [-0.12, -0.04, 0.05, 0.13].flatMap((x, i): Shape[] => [{ k: 'tube', a: [x * 0.7, 0, -0.1], b: [x * 1.1, 0, 0.44], ra: 0.018, rb: 0.016, m, part: 1 + i }, { k: 'tube', a: [x * 1.1, 0, 0.42], b: [x * 1.15, 0, 0.54], ra: 0.04, rb: 0.006, m: mat(0xaab6d4, { shine: 0.8 }), part: 5 + i }, { k: 'tube', a: [x * 0.7, 0, -0.1], b: [x * 0.78, 0, 0.02], ra: 0.045, rb: 0.03, m: mat(0xf0ece4), part: 9 + i }]);
    case 'bundle':
      return [{ k: 'egg', c: [0, 0, 0.15], r: [0.25, 0.18, 0.18], m, part: 1 }, { k: 'tube', a: [-0.24, 0.05, 0.15], b: [0.24, 0.05, 0.17], ra: 0.03, rb: 0.03, m: CORK, part: 2 }, { k: 'tube', a: [0, 0.18, 0.02], b: [0, 0.14, 0.32], ra: 0.026, rb: 0.026, m: CORK, part: 2 }, { k: 'egg', c: [0, 0.05, 0.34], r: [0.07, 0.05, 0.05], m, part: 3 }];
    case 'letter':
      return [{ k: 'box', c: [0, 0, 0.18], r: [0.28, 0.018, 0.18], m, part: 1 }, { k: 'tube', a: [-0.26, 0.03, 0.34], b: [0, 0.03, 0.17], ra: 0.014, rb: 0.014, m: mat(0xb89a6a), part: 2 }, { k: 'tube', a: [0.26, 0.03, 0.34], b: [0, 0.03, 0.17], ra: 0.014, rb: 0.014, m: mat(0xb89a6a), part: 2 }, { k: 'dab', c: [0, 0.04, 0.16], r: 0.07, m: mat(0xc02a3a, { shine: 0.6 }) }];
    case 'doll':
      return [{ k: 'egg', c: [0, 0, 0.4], r: [0.11, 0.1, 0.11], m: mat(0xf0d8b8), part: 1 }, { k: 'tube', a: [0, 0, 0.3], b: [0, 0, 0.02], ra: 0.08, rb: 0.17, m, part: 2 }, ...[-1, 1].map((x): Shape => ({ k: 'tube', a: [x * 0.08, 0, 0.26], b: [x * 0.23, 0, 0.14], ra: 0.045, rb: 0.04, m: mat(0xf0d8b8), part: 3 })), { k: 'dab', c: [-0.04, 0.1, 0.42], r: 0.024, m: mat(0x1a1026) }, { k: 'dab', c: [0.05, 0.1, 0.42], r: 0.03, m: mat(0x34509c) }, { k: 'egg', c: [0, -0.02, 0.47], r: [0.12, 0.1, 0.08], m: mat(0x8a5a2c), part: 4 }];
    case 'wheel': {
      const s: Shape[] = [];
      for (let i = 0; i < 14; i++) {
        const at = (q: number): V3 => [Math.cos(q) * 0.26, 0, 0.22 + Math.sin(q) * 0.26];
        s.push({ k: 'tube', a: at((i / 14) * Math.PI * 2), b: at(((i + 1) / 14) * Math.PI * 2), ra: 0.045, rb: 0.045, m: hard, part: 1 });
      }
      for (let i = 0; i < 4; i++) s.push({ k: 'tube', a: [Math.cos((i * Math.PI) / 4) * 0.24, 0, 0.22 + Math.sin((i * Math.PI) / 4) * 0.24], b: [-Math.cos((i * Math.PI) / 4) * 0.24, 0, 0.22 - Math.sin((i * Math.PI) / 4) * 0.24], ra: 0.022, rb: 0.022, m: CORK, part: 2 });
      s.push({ k: 'egg', c: [0, 0.03, 0.22], r: [0.07, 0.06, 0.07], m: mat(0x5a5464, { shine: 0.6 }), part: 3 });
      return s;
    }
    case 'key':
      return [...Array.from({ length: 10 }, (_, i): Shape => {
        const at = (q: number): V3 => [Math.cos(q) * 0.1, 0, 0.4 + Math.sin(q) * 0.1];
        return { k: 'tube', a: at((i / 10) * Math.PI * 2), b: at(((i + 1) / 10) * Math.PI * 2), ra: 0.032, rb: 0.032, m: hard, part: 1 };
      }), { k: 'tube', a: [0, 0, 0.3], b: [0, 0, -0.1], ra: 0.032, rb: 0.03, m: hard, part: 1 }, { k: 'box', c: [0.07, 0, -0.06], r: [0.06, 0.024, 0.022], m: hard, part: 1 }, { k: 'box', c: [0.06, 0, 0.03], r: [0.05, 0.024, 0.02], m: hard, part: 1 }];
    case 'logs':
      return [[-0.13, 0.08], [0.13, 0.08], [0, 0.28]].flatMap(([x, z], i): Shape[] => [{ k: 'tube', a: [x!, -0.2, z!], b: [x!, 0.2, z!], ra: 0.125, rb: 0.125, m, part: 1 + i }, { k: 'egg', c: [x!, 0.2, z!], r: [0.1, 0.03, 0.1], m: mat(0xe0bc88), part: 5 + i }, { k: 'dab', c: [x!, 0.235, z!], r: 0.035, m: mat(0xb08a58) }]);
    case 'stone':
      return [[-0.13, 0.0, 0.08, 0.17], [0.15, 0.04, 0.07, 0.14], [0.0, -0.02, 0.24, 0.15]].map(([x, y, z, r], i): Shape => ({ k: 'egg', c: [x!, y!, z!], r: [r!, r! * 0.8, r! * 0.8], m, part: 1 + i }));
    case 'berries':
      return [[-0.13, 0.06], [0.02, 0.02], [0.15, 0.08], [-0.05, 0.2], [0.1, 0.22]].map(([x, z], i): Shape => ({ k: 'egg', c: [x!, 0.02 * i, z!], r: [0.095, 0.09, 0.095], m: hard, part: 1 + i } as Shape)).concat([{ k: 'egg', c: [0, 0, 0.36], r: [0.16, 0.05, 0.05], m: mat(0x5aa84a), part: 9 }]);
    case 'mushroom':
      return [[-0.1, 1], [0.15, 0.72]].flatMap(([x, k], i): Shape[] => [{ k: 'tube', a: [x!, 0, -0.06], b: [x!, 0, 0.22 * k!], ra: 0.07 * k!, rb: 0.055 * k!, m: mat(0xf0e4cc), part: 1 + i }, { k: 'egg', c: [x!, 0.01, 0.26 * k!], r: [0.19 * k!, 0.15 * k!, 0.11 * k!], m, part: 5 + i }]);
    case 'bowl':
      return [{ k: 'egg', c: [0, 0, 0.1], r: [0.27, 0.2, 0.17], m: mat(0x8a5a38), part: 1 }, { k: 'drum', c: [0, 0.01, 0.2], r: 0.24, h: 0.03, m: mat(0x6a4028), part: 2 }, { k: 'drum', c: [0, 0.03, 0.225], r: 0.2, h: 0.03, m, part: 3 }, { k: 'egg', c: [-0.06, 0.08, 0.25], r: [0.06, 0.05, 0.035], m: mat(mixed(c)), part: 4 }, { k: 'egg', c: [0.08, 0.05, 0.25], r: [0.05, 0.05, 0.03], m: mat(0x6a9a4a), part: 5 }, { k: 'tube', a: [0.1, 0, 0.24], b: [0.3, 0, 0.48], ra: 0.025, rb: 0.022, m: CORK, part: 6 }];
    case 'hatchet':
    case 'pickaxe':
    case 'sickle': {
      const s: Shape[] = [{ k: 'tube', a: [-0.18, 0, -0.08], b: [0.12, 0, 0.44], ra: 0.035, rb: 0.03, m: CORK, part: 1 }];
      if (g.picture === 'hatchet') s.push({ k: 'box', c: [0.17, 0, 0.36], r: [0.12, 0.03, 0.1], m: hard, part: 2 }, { k: 'box', c: [0.28, 0, 0.35], r: [0.03, 0.02, 0.13], m: mat(0xe8eef8, { shine: 1 }), part: 3 });
      if (g.picture === 'pickaxe') s.push({ k: 'tube', a: [0.1, 0, 0.42], b: [0.36, 0, 0.26], ra: 0.045, rb: 0.01, m: hard, part: 2 }, { k: 'tube', a: [0.1, 0, 0.42], b: [-0.2, 0, 0.46], ra: 0.045, rb: 0.01, m: hard, part: 2 });
      if (g.picture === 'sickle') for (let i = 0; i < 7; i++) {
        const at = (q: number): V3 => [0.06 + Math.cos(q) * 0.2, 0, 0.38 + Math.sin(q) * 0.16];
        s.push({ k: 'tube', a: at(3.6 - i * 0.55), b: at(3.05 - i * 0.55), ra: 0.035 * (1 - i * 0.11), rb: 0.035 * (0.89 - i * 0.11), m: hard, part: 2 });
      }
      return s;
    }
    case 'rod':
      return [{ k: 'tube', a: [-0.26, 0, -0.08], b: [0.2, 0, 0.52], ra: 0.03, rb: 0.012, m, part: 1 }, { k: 'tube', a: [0.2, 0, 0.52], b: [0.26, 0, 0.1], ra: 0.01, rb: 0.01, m: mat(0xe8e4d8), part: 2 }, { k: 'egg', c: [0.26, 0, 0.1], r: [0.045, 0.04, 0.05], m: mat(0xd03a3a, { shine: 0.6 }), part: 3 }, { k: 'egg', c: [-0.14, 0.04, 0.06], r: [0.06, 0.05, 0.06], m: mat(0x5a5464, { shine: 0.6 }), part: 4 }];
    case 'bead':
      return [[-0.2, 0.1], [-0.1, 0.02], [0.02, -0.01], [0.14, 0.03], [0.22, 0.12], [-0.02, 0.2]].map(([x, z], i): Shape => ({ k: 'egg', c: [x!, 0, z! + 0.1], r: [0.075, 0.07, 0.075], m: i % 2 ? hard : mat(0x3a68c4, { shine: 0.8 }), part: 1 + i }));
    case 'shard':
      return [{ k: 'box', c: [0, 0, 0.26], r: [0.055, 0.02, 0.24], m: hard, part: 1 }, { k: 'tube', a: [0.03, 0, 0.48], b: [-0.05, 0, 0.6], ra: 0.05, rb: 0.01, m: hard, part: 1 }, { k: 'box', c: [0, 0, 0.0], r: [0.13, 0.03, 0.03], m: GOLD, part: 2 }, { k: 'tube', a: [0, 0, 0], b: [0, 0, -0.14], ra: 0.035, rb: 0.035, m: CORK, part: 3 }];
    case 'horse':
      return [{ k: 'egg', c: [0, 0, 0.24], r: [0.2, 0.09, 0.1], m: hard, part: 1 }, { k: 'tube', a: [0.13, 0, 0.28], b: [0.24, 0, 0.46], ra: 0.07, rb: 0.055, m: hard, part: 1 }, { k: 'tube', a: [0.23, 0, 0.46], b: [0.34, 0, 0.4], ra: 0.055, rb: 0.035, m: hard, part: 1 }, ...[-0.14, -0.08, 0.08, 0.14].map((x, i): Shape => ({ k: 'tube', a: [x, i % 2 ? 0.05 : -0.05, 0.2], b: [x * 1.05, i % 2 ? 0.05 : -0.05, -0.08], ra: 0.036, rb: 0.03, m: i === 1 ? mat(0xd8b078) : hard, part: 2 }))];
    default:
      return [{ k: 'egg', c: [0, 0, 0.2], r: [0.2, 0.16, 0.2], m: hard, part: 1 }];
  }
}
const mixed = (c: number): number => (((c >> 16) + 255) >> 1 << 16) | ((((c >> 8) & 255) + 240) >> 1 << 8) | (((c & 255) + 220) >> 1);
export function goodPicture(g: GoodData): Picture {
  if (g.picture === 'potion') return vial(true, g.colour);
  if (g.picture === 'scroll') return scrollPicture();
  if (g.picture === 'coin') return coin(0.35);
  if (g.picture === 'ring') return bake(shapes({ picture: 'ring', colour: g.colour } as GearData), { w: 24, h: 24, ox: 12, oy: 17, ppm: 24, camera: 0.15 });
  if (g.picture === 'book') return bake(shapes({ picture: 'tome', colour: g.colour } as GearData), { w: 24, h: 24, ox: 12, oy: 17, ppm: 24, camera: 0.15 });
  return bake(goodShapes(g), { w: 24, h: 24, ox: 12, oy: 17, ppm: 24, camera: 0.15 });
}
