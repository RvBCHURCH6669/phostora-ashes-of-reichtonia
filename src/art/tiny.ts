import type { Bytes } from './atlas';
import { dim } from './colour';
import { blank, dot } from './tiles';

// Soldiers as small as a thumbnail, for the one picture that needs thousands of them. Every kind has three pictures of walking
// and one of striking, all looking to the right. They are painted dot by dot, so they stay sharp and cost next to nothing.

export type Tiny =
  | 'legion' | 'legion_b' | 'eagle' | 'rider' | 'rider_b' | 'dwarf' | 'dwarf_b' | 'azure' | 'azure_b' | 'crescent' | 'hammer' | 'nolan'
  | 'thrall' | 'thrall_b' | 'imp' | 'armour' | 'brute' | 'hexer' | 'fiend';
export const TINY_W = 30;
export const TINY_H = 32;
/** Where the feet are. */
const FOOT = 29;

type Put = (x: number, y: number, c: number) => void;
const box = (put: Put, x: number, y: number, w: number, h: number, c: number, light = true): void => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, light ? dim(c, i === 0 ? 1.18 : i === w - 1 && w > 2 ? 0.74 : j === h - 1 ? 0.86 : 1) : c);
};
/** Two legs in the middle of a step. */
const legs = (put: Put, x: number, y: number, h: number, f: number, c: number, wide = 1): void => {
  const step = [[0, 0], [2, -2], [-1, 1], [1, -1]][f % 4]!;
  for (const [n, at] of [[0, x - wide], [1, x + wide]] as const) for (let j = 0; j < h; j++) {
    const k = j / Math.max(1, h - 1);
    const dx = Math.round(step[n]! * k);
    put(at + dx, y + j, dim(c, n ? 0.7 : 1));
    put(at + dx + 1, y + j, dim(c, n ? 0.6 : 0.86));
  }
};

const KINDS: Record<Tiny, (put: Put, f: number) => void> = {
  legion: (p, f) => man(p, f, { cloth: 0x5c2c96, metal: 0xc8ccd8, skin: 0xd8a878, crest: 0xb02a3a, shield: 0x7a3fc0, rim: 0xeeb550, arm: 'spear' }),
  legion_b: (p, f) => man(p, f, { cloth: 0x4a2478, metal: 0xa8b0c0, skin: 0xb8845a, crest: 0x5c2c96, shield: 0x5c2c96, rim: 0xeeb550, arm: 'sword' }),
  eagle: (p, f) => man(p, f, { cloth: 0x5c2c96, metal: 0xeeb550, skin: 0xd8a878, crest: 0xeeb550, banner: [0x5c2c96, 0xeeb550] }),
  crescent: (p, f) => man(p, f, { cloth: 0x2c56b0, metal: 0xd4def2, skin: 0xe8c0a0, crest: 0xd4def2, banner: [0x2c56b0, 0xd4def2] }),
  hammer: (p, f) => man(p, f, { cloth: 0x544a58, metal: 0xe08a50, skin: 0xd8a080, crest: 0xb8602c, banner: [0x544a58, 0xe08a50], short: true }),
  azure: (p, f) => man(p, f, { cloth: 0x2c56b0, metal: 0xd8e0f0, skin: 0xe8c0a0, crest: 0x4478d8, shield: 0x3f6ad0, rim: 0xf0f4ff, arm: 'sword' }),
  azure_b: (p, f) => man(p, f, { cloth: 0x24489a, metal: 0xc0cce0, skin: 0xd0a080, crest: 0xe8d070, arm: 'spear' }),
  dwarf: (p, f) => man(p, f, { cloth: 0x6a4a38, metal: 0x9a9aa8, skin: 0xd8a080, crest: 0xb8602c, beard: 0xb8602c, shield: 0x8a5a34, rim: 0xe08a50, arm: 'axe', short: true }),
  dwarf_b: (p, f) => man(p, f, { cloth: 0x3a3848, metal: 0xb07a4a, skin: 0xc89070, crest: 0x6a6a78, beard: 0xd8d0c0, shield: 0x4a4a58, rim: 0xe08a50, arm: 'axe', short: true }),
  nolan: (p, f) => {
    man(p, f, { cloth: 0x2c56b0, metal: 0xf4f8ff, skin: 0xe8c0a0, crest: 0xf0d070, arm: 'sword', cape: 0x4478d8 });
    // His blade burns blue
    for (let k = 0; k < 9; k++) for (const [dx, c] of [[-1, 0x3f8df0], [0, 0xd8f4ff], [1, 0x6fc3ff]] as const) p(20 + Math.round(k * 0.7) + dx, FOOT - 17 - k, c);
  },
  rider: (p, f) => horse(p, f, 0x6a4630, 0x5c2c96),
  rider_b: (p, f) => horse(p, f, 0xd8d0c4, 0x7a3fc0),
  thrall: (p, f) => demon(p, f, 0x8a3230, 1),
  thrall_b: (p, f) => demon(p, f, 0x6a2a34, 1.1),
  imp: (p, f) => demon(p, f, 0xb8502c, 0.72),
  armour: (p, f) => {
    demon(p, f, 0x2c2430, 1.16);
    for (const [x, y] of [[13, 14], [15, 17], [12, 19], [16, 13]] as const) p(x, FOOT - 29 + y, 0xff8a34);
  },
  brute: (p, f) => {
    legs(p, 14, FOOT - 7, 8, f, 0x6a2620, 3);
    box(p, 8, FOOT - 20, 14, 14, 0x8e3a2c);
    box(p, 13, FOOT - 25, 7, 6, 0x9c4632);
    for (const x of [12, 20]) for (let k = 0; k < 4; k++) p(x + (x < 15 ? -1 : 1) * (k > 1 ? 1 : 0), FOOT - 25 - k, 0xe8dcc0);
    p(17, FOOT - 22, 0xffd040);
    box(p, 20 + (f % 3 === 1 ? 1 : 0), FOOT - 17, 4, 11, 0x7a3026);
    box(p, 23, FOOT - 22, 3, 14, 0x4a3a34);
    for (let k = 0; k < 4; k++) p(8 + k * 3, FOOT - 21, 0x3a1a18);
  },
  hexer: (p, f) => {
    demon(p, f, 0x4a2450, 1.05);
    for (let k = 0; k < 15; k++) p(21, FOOT - 5 - k, 0x4a3426);
    for (const [dx, dy, c] of [[0, 0, 0xe8a0ff], [1, 0, 0xb060e0], [-1, 0, 0xb060e0], [0, -1, 0xffffff], [0, 1, 0x8030b0]] as const) p(21 + dx, FOOT - 21 + dy, c);
  },
  fiend: (p, f) => {
    const up = [4, -1, -4, 1][f % 4]!;
    for (let k = 0; k < 9; k++) for (let j = 0; j < 4; j++) {
      p(12 - k, FOOT - 16 - Math.round((up * k) / 9) + j, dim(0x4a1c28, 1 - k * 0.05 + (j === 0 ? 0.3 : 0)));
      p(17 + k, FOOT - 16 - Math.round((up * k) / 9) + j, dim(0x3a1420, 1 - k * 0.04 + (j === 0 ? 0.3 : 0)));
    }
    box(p, 13, FOOT - 18, 4, 8, 0x7a2a34);
    box(p, 14, FOOT - 21, 3, 3, 0x8e3440);
    p(16, FOOT - 20, 0xffd040);
  },
};

interface Look { cloth: number; metal: number; skin: number; crest: number; shield?: number; rim?: number; arm?: 'spear' | 'sword' | 'axe'; banner?: [number, number]; beard?: number; short?: boolean; cape?: number }
function man(p: Put, f: number, l: Look): void {
  const low = l.short ? 4 : 0;
  const strike = f === 3;
  const y = FOOT - 17 + low;
  if (l.cape) for (let j = 0; j < 12; j++) for (let i = 0; i < 4; i++) p(10 - Math.round(j * 0.3) + i, y + 2 + j, dim(l.cape, i === 0 ? 1.1 : 0.7));
  legs(p, 14, FOOT - 5, 6, f, dim(l.cloth, 0.62), l.short ? 2 : 1);
  box(p, l.short ? 11 : 12, y + 4, l.short ? 7 : 5, 9 - (l.short ? 1 : 0), l.metal);
  box(p, l.short ? 11 : 12, y + 9, l.short ? 7 : 5, 4 - (l.short ? 1 : 0), l.cloth);
  box(p, 13, y, 4, 4, l.skin);
  box(p, 12, y - 1, 5, 2, l.metal);
  for (let k = 0; k < 4; k++) p(12 + k, y - 2 - (k === 1 || k === 2 ? 1 : 0), l.crest);
  if (l.beard) for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - (j > 2 ? 2 : 0); i++) p(14 + i, y + 3 + j, dim(l.beard, 1 - j * 0.1));
  if (l.banner) {
    for (let k = 0; k < 23; k++) p(19, FOOT - 7 - k, 0x8a6a4a);
    p(19, FOOT - 30 + 0, 0xffe7a6);
    const [cloth, sign] = l.banner;
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) p(9 + i, FOOT - 28 + j + (((i + f * 2) >> 1) % 2), dim(i > 2 && i < 6 && j > 2 && j < 6 ? sign : cloth, 0.86 + (((i + f * 2) % 4) * 0.12)));
    return;
  }
  if (l.arm === 'spear') {
    const [x, up] = strike ? [18, 1] : [18, 3];
    for (let k = -5; k < 12; k++) p(x + Math.round(k * (strike ? 0.95 : 0.24)), y + 7 - Math.round((k * up) / 3), k > 9 ? 0xeef2ff : 0x8a6a4a);
  } else if (l.arm) for (let k = 0; k < 8; k++) {
    const c = k < 2 ? 0x8a5a34 : 0xe4eaf6;
    const [x, yy] = strike ? [18 + k, y + 6] : [18 + Math.round(k * 0.5), y + 6 - k];
    p(x, yy, c);
    if (l.arm === 'axe' && k > 4) for (const d of [-1, 1, 2]) p(strike ? x : x + d, strike ? yy + d : yy, 0xc8ccd8);
  }
  if (l.shield) {
    const h = l.short ? 7 : 10;
    for (let j = 0; j < h; j++) for (let i = 0; i < 5; i++) p(15 + i, y + 4 + j, i === 0 || i === 4 || j === 0 || j === h - 1 ? dim(l.rim!, i === 4 ? 0.7 : 1) : (i === 2 && Math.abs(j - h / 2) < 1.6) ? l.rim! : dim(l.shield, 1.05 - i * 0.06));
  }
}
function horse(p: Put, f: number, coat: number, cape: number): void {
  // At a gallop: all four feet, one after the other
  const reach = [[-3, 3, 2, -2], [2, -2, -3, 3], [0, 1, 0, -1], [3, -3, 3, -3]][f % 4]!;
  for (const [n, x] of [[0, 7], [1, 10], [2, 18], [3, 21]] as const) for (let j = 0; j < 7; j++) {
    p(x + Math.round((reach[n]! * j) / 6), FOOT - 6 + j, dim(coat, n % 2 ? 0.62 : 0.84));
    p(x + 1 + Math.round((reach[n]! * j) / 6), FOOT - 6 + j, dim(coat, n % 2 ? 0.5 : 0.7));
  }
  const bob = f % 2;
  box(p, 6, FOOT - 13 - bob, 17, 7, coat);
  for (let k = 0; k < 7; k++) for (let i = 0; i < 4; i++) p(20 + Math.round(k * 0.6) + i, FOOT - 13 - bob - k, dim(coat, i ? 1 : 0.7));
  box(p, 24, FOOT - 20 - bob, 5, 3, coat);
  for (let k = 0; k < 6; k++) p(20 + Math.round(k * 0.6), FOOT - 14 - bob - k, 0x2a1c14);
  for (let k = 0; k < 6; k++) p(5 - (k >> 1), FOOT - 12 - bob + k, 0x2a1c14);
  // The rider, low over the neck
  for (let j = 0; j < 9; j++) for (let i = 0; i < 6; i++) p(8 - Math.round(j * 0.2) + i, FOOT - 20 - bob + j, dim(cape, i === 0 ? 1.2 : 0.8));
  box(p, 13, FOOT - 21 - bob, 4, 8, 0xc8ccd8);
  box(p, 14, FOOT - 25 - bob, 4, 4, 0xd8a878);
  box(p, 13, FOOT - 26 - bob, 5, 2, 0xc8ccd8);
  for (let k = 0; k < 4; k++) p(13 + k, FOOT - 27 - bob, 0xb02a3a);
  for (let k = -6; k < 13; k++) p(17 + k, FOOT - 17 - bob - Math.round(k * (f === 3 ? 0 : 0.3)), k > 10 ? 0xf4f8ff : 0x8a6a4a);
}
function demon(p: Put, f: number, skin: number, size: number): void {
  const h = Math.round(16 * size);
  const y = FOOT - h;
  const strike = f === 3;
  legs(p, 14, FOOT - Math.round(5 * size), Math.round(5 * size) + 1, f, dim(skin, 0.7), 2);
  const lean = 1;
  for (let j = 0; j < h - 5; j++) for (let i = 0; i < Math.round(5 * size); i++) p(12 + i + (j < 4 ? lean : 0), y + 3 + j, dim(skin, i === 0 ? 1.2 : i > 3 ? 0.7 : 0.9 + ((i + j) % 3) * 0.08));
  box(p, 14, y, Math.max(3, Math.round(4 * size)), 4, dim(skin, 1.1));
  // Horns, and an eye that glows
  p(14, y - 1, 0xd8c8a8);
  p(13, y - 2, 0xd8c8a8);
  p(16, y - 1, 0xd8c8a8);
  p(17, y - 2, 0xe8dcc0);
  p(16, y + 1, 0xffd040);
  // Claws
  for (let k = 0; k < 5; k++) p(17 + k, y + 6 + (strike ? -k : k > 2 ? 1 : 0), k > 3 ? 0xe8dcc0 : dim(skin, 0.95));
  for (let k = 0; k < 3; k++) p(11 - k, y + 6 + k, dim(skin, 0.8));
}

/** All pictures of one kind: three steps and a blow. */
export function tinyFrames(kind: Tiny): Bytes[] {
  return [0, 1, 2, 3].map((f) => {
    const b = blank(TINY_W, TINY_H);
    const put: Put = (x, y, c) => dot(b, Math.round(x), Math.round(y), c);
    KINDS[kind](put, f);
    // A dark line around it, so that it stands out from the thousand others
    const solid = new Uint8Array(TINY_W * TINY_H);
    for (let i = 0; i < solid.length; i++) solid[i] = b.px[i * 4 + 3]! ? 1 : 0;
    for (let y = 0; y < TINY_H; y++) for (let x = 0; x < TINY_W; x++) {
      if (solid[y * TINY_W + x]) continue;
      if ((x > 0 && solid[y * TINY_W + x - 1]) || (x < TINY_W - 1 && solid[y * TINY_W + x + 1]) || (y > 0 && solid[(y - 1) * TINY_W + x]) || (y < TINY_H - 1 && solid[(y + 1) * TINY_W + x])) dot(b, x, y, 0x120a10);
    }
    return b;
  });
}
export const TINIES: Tiny[] = Object.keys(KINDS) as Tiny[];
