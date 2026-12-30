import type { Picture } from './bake';
import { mix } from './colour';
import { blank, dot } from './tiles';

/**
 * The flag of the free Empire of Reichtonia: a golden phoenix in a laurel wreath on purple. It flies from the day
 * Joseph frees his people. Before that, crimson hangs in Tripolis.
 */
const PURPLE = [0x2a1048, 0x43206e, 0x5c2c96, 0x7a3fc0];
const GOLD = [0x7a4a1c, 0xb8792c, 0xeeb550, 0xffe7a6];

/** W is lit, o is gold, x is in shadow. */
const PHOENIX = [
  'W...............W',
  'Wo.....WW......oW',
  'WWo....WWo....oWW',
  'xWWo...oo....oWWx',
  'WoWWo..Wo...oWWoW',
  '.xWoWo.WWo.oWoWx.',
  '..WxoWWWWooWoxW..',
  '...xWoWWWooWox...',
  '....xooWWooox....',
  '......oWWoo......',
  '.....ooWoox......',
  '....o.oWoxo......',
  '...o..oWo.xo.....',
  '..o...o.o..xo....',
  '......o..x...o...',
  '.....o....x......',
];
const INK: Record<string, number> = { W: 3, o: 2, x: 1 };

/** Where the gold of the sign lies: from 1 (shadow) to 3 (lit), or 0. */
function sign(w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const put = (x: number, y: number, v: number): void => {
    const X = Math.round(x);
    const Y = Math.round(y);
    if (X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = v;
  };
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  // Two branches that meet at the bottom and stay open at the top
  const leaf = (x: number, y: number, turn: number, v: number): void => {
    const c = Math.cos(turn);
    const n = Math.sin(turn);
    for (let j = Math.floor(y - 4); j <= y + 4; j++) {
      for (let i = Math.floor(x - 4); i <= x + 4; i++) {
        const u = (i - x) * c + (j - y) * n;
        const t = -(i - x) * n + (j - y) * c;
        if ((u / 2.5) ** 2 + (t / 1.05) ** 2 <= 1) put(i, j, v);
      }
    }
  };
  for (const side of [-1, 1]) {
    const at = (a: number): readonly [number, number] => [cx + side * Math.cos(a) * 14.6, cy + Math.sin(a) * 13];
    for (let i = 0; i <= 60; i++) put(...at(Math.PI / 2 - (i / 60) * 1.98), 1);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 - 0.34 - i * 0.325;
      const [x, y] = at(a);
      const up = Math.atan2(-Math.cos(a) * 13, side * Math.sin(a) * 14.6);
      const o = [side * Math.cos(a), Math.sin(a)] as const;
      leaf(x + o[0] * 2.1, y + o[1] * 2.1, up + side * 0.5, 3);
      leaf(x - o[0] * 2, y - o[1] * 2, up - side * 0.55, 2);
    }
  }
  const bw = PHOENIX[0]!.length;
  PHOENIX.forEach((row, j) => [...row].forEach((c, i) => INK[c] && put(cx - (bw - 1) / 2 + i, cy - (PHOENIX.length - 1) / 2 + j - 1, INK[c]!)));
  return out;
}
const BIG = { w: 37, h: 33, on: sign(37, 33) };

/** One pixel of the cloth. `light` runs from 0 to 1 with the folds; x and y are inside the cloth. */
function weave(x: number, y: number, w: number, light: number, middle: number): number {
  const s = BIG;
  const v = Math.max(0, Math.min(0.999, light));
  const i = x - Math.floor((w - s.w) / 2);
  const j = y - Math.round(middle - s.h / 2);
  const gold = i >= 0 && j >= 0 && i < s.w && j < s.h ? s.on[j * s.w + i]! : 0;
  if (gold) return mix(GOLD[gold]!, v > 0.5 ? 0xffffff : 0x3a1240, Math.abs(v - 0.5) * 0.3);
  if (x === 0 || x === w - 1 || y === 0) return GOLD[v > 0.6 ? 3 : v > 0.3 ? 2 : 1]!;
  return PURPLE[Math.floor(v * 4)]!;
}

/** A banner hanging from a pole, with a golden fringe. `phase` runs from 0 to 1 and moves the cloth. */
export function hanging(phase: number, w = 41, h = 44): Picture {
  const p = blank(w + 8, h + 9);
  // The pole and the cords that hold it
  for (let x = 1; x < w + 7; x++) for (let k = 0; k < 2; k++) dot(p, x, 1 + k, x < 3 || x > w + 4 ? GOLD[3 - k]! : k ? 0x4a2430 : 0x8a5a44);
  for (let y = 0; y < h; y++) {
    const a = y * 0.17 - phase * Math.PI * 2;
    const push = Math.sin(a) * (y / h) * 1.8;
    for (let x = 0; x < w; x++) {
      const fold = 0.42 + 0.2 * Math.cos(a + x * 0.2) + 0.13 * Math.sin(x * 0.52 + 0.8) - (y / h) * 0.06;
      dot(p, Math.round(4 + x + push), 3 + y, weave(x, y, w, fold, h * 0.48));
    }
  }
  // Fringe
  for (let x = 0; x < w; x++) {
    const push = Math.sin(h * 0.17 - phase * Math.PI * 2) * 1.8;
    const long = 3 + ((x * 7) % 3 ? 1 : 0);
    for (let k = 0; k < long; k++) dot(p, Math.round(4 + x + push * (1 + k * 0.05)), 3 + h + k, GOLD[k === 0 ? 3 : x % 2 ? 2 : 1]!);
  }
  return p;
}

/** The same cloth on a pole in the wind, blown to the right. */
export function flying(phase: number): Picture {
  const w = 42;
  const h = 35;
  const p = blank(w + 9, h + 24);
  for (let y = 3; y < h + 24; y++) dot(p, 3, y, y % 2 ? 0x6a3c3a : 0x4a2430);
  for (const [x, y] of [[3, 0], [3, 1], [2, 1], [4, 1], [3, 2], [2, 2], [4, 2]] as const) dot(p, x, y, GOLD[y ? 2 : 3]!);
  for (let x = 0; x < w; x++) {
    const a = x * 0.3 - phase * Math.PI * 2;
    const lift = Math.sin(a) * (x / w) * 3.2 + x * 0.06;
    for (let y = 0; y < h; y++) dot(p, 4 + x, Math.round(4 + y + lift), weave(x, y, w, 0.46 + 0.34 * Math.cos(a), h * 0.5));
  }
  return p;
}
