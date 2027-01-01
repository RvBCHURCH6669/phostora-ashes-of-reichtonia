import { dim, mix } from '../art/colour';
import { clouds } from '../art/noise';
import { hash2 } from '../core/rng';

/** How large a material is, in pixels. One of them covers four metres, unless the builder says something else. */
export const SKIN = 64;
/** Those below `HOLES` may have gaps in them. In all others a pixel that is not quite solid shines: a lit window. */
export const HOLES = 8;
const NAMES = [
  'columns', 'lattice', 'ragged', 'rigging', 'oars', 'arches', 'h6', 'h7',
  'ashlar', 'rubble', 'marble', 'white', 'blueroof', 'clayroof', 'slate', 'thatch', 'timber', 'planks', 'cobble', 'rock', 'snow', 'gold', 'plain', 'insula', 'deck', 'hull', 'sail', 'paving', 'dark', 'peak', 'dome', 'gate', 'castle', 'pediment', 'crescent', 'paper', 'carpet', 'cloth',
] as const;
export type Skin = (typeof NAMES)[number];
export const skin = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Skin, number>;

type Paint = (x: number, y: number) => number;
/** Shines, if it is added to a colour. */
const LIT = 0x1000000;
const NONE = -1;

/** Rows of stones, each a little different, with a dark line under every one. `row` high, `long` wide. */
const stones = (base: number, row: number, long: number, seed: number, o: { mortar?: number; vary?: number; warm?: number } = {}): Paint => (x, y) => {
  const j = Math.floor(y / row);
  const shift = Math.floor(hash2(j, 3, seed) * long);
  const at = (x + shift) % SKIN;
  const i = Math.floor(at / long);
  const [u, v] = [at % long, y % row];
  const edge = u === 0 || v === row - 1;
  const lit = v === 0 || u === long - 1 ? 1.13 : 1;
  const k = hash2(i, j, seed);
  let c = mix(base, o.warm ?? 0x9a8470, hash2(i, j, seed + 1) * 0.28);
  c = dim(c, (1 - (o.vary ?? 0.2) / 2 + k * (o.vary ?? 0.2)) * lit * (0.94 + hash2(x, y, seed + 2) * 0.12));
  return edge ? dim(c, o.mortar ?? 0.62) : c;
};
/** Roof tiles in rows that lie over each other. */
const tiles = (base: number, row: number, wide: number, seed: number, round = true): Paint => (x, y) => {
  const j = Math.floor(y / row);
  const at = (x + (j % 2 ? wide / 2 : 0)) % SKIN;
  const i = Math.floor(at / wide);
  const [u, v] = [at % wide, y % row];
  let k = 0.86 + hash2(i, j, seed) * 0.26;
  if (v === row - 1) k *= 0.6;
  else if (v === 0) k *= 1.16;
  if (round && (u === 0 || (v === row - 2 && (u === 1 || u === wide - 1)))) k *= 0.72;
  return dim(base, k * (0.95 + hash2(x, y, seed) * 0.1));
};
const window4 = (x: number, y: number, x0: number, y0: number, w: number, h: number, frame: number, glass: number, arch = false): number | null => {
  const [u, v] = [x - x0, y - y0];
  if (u < -1 || v < -1 || u > w || v > h) return null;
  if (arch && v < w / 2 && Math.hypot(u - (w - 1) / 2, v - w / 2) > w / 2 + 0.6) return null;
  if (u < 0 || v < 0 || u >= w || v >= h) return frame;
  if (u === Math.floor(w / 2) || v === Math.floor(h * 0.45)) return dim(frame, 0.7);
  return glass;
};

const PAINT: Record<Skin, Paint> = {
  // A row of pillars with nothing behind them. One picture is four metres wide and four high
  columns: (x, y) => {
    if (y < 7) return dim(0xf2ead8, y === 6 ? 0.66 : y === 0 ? 1.04 : y === 3 ? 0.84 : 0.97);
    if (y > 60) return dim(0xf0e6d2, y === 61 ? 1 : 0.8);
    const u = x % 16;
    const top = y < 11 ? 1.6 : 0;
    if (Math.abs(u - 7.5) > 3.4 + top) return NONE;
    const k = (u - 7.5) / 3.6;
    return dim(0xf4ecda, (1.02 - k * 0.24) * ((u % 2) ? 1 : 0.92) * (y < 11 ? 1.03 : 1));
  },
  lattice: (x, y) => ((x + y) % 10 < 2 || (x - y + 640) % 10 < 2 || x < 2 || x > 61 || y < 2 || y > 61 ? dim(0x4a3a34, 0.8 + hash2(x, y, 3) * 0.3) : NONE),
  // The upper edge of something that has been broken off
  ragged: (x, y) => (y < 10 + clouds(x * 0.14, 2, 5, 3) * 44 ? NONE : stones(0x7a7682, 8, 13, 8)(x, y)),
  rigging: (x, y) => (Math.abs(x - 32 - (y - 32) * 0) < 1 || (y % 12 === 0 && Math.abs(x - 32) < y * 0.45) || Math.abs(Math.abs(x - 32) - y * 0.45) < 0.8 ? 0x3a2a22 : NONE),
  oars: (x, y) => ((x + (y >> 1)) % 9 < 2 ? (y > 52 ? 0xc8a878 : 0x8a6238) : NONE),
  arches: (x, y) => {
    const u = x % 32;
    if (y > 16 ? Math.abs(u - 15.5) < 10.5 : Math.hypot(u - 15.5, y - 16.5) < 10.5) return y < 18 && Math.hypot(u - 15.5, y - 16.5) > 9.4 ? 0x5a4c44 : NONE;
    return stones(0xe6dcc6, 8, 16, 9, { warm: 0xd8c4a0, vary: 0.12, mortar: 0.8 })(x, y);
  },
  h6: () => 0xffffff,
  h7: () => 0xffffff,
  ashlar: stones(0xb4b4bc, 8, 16, 1, { warm: 0xb0a894, vary: 0.16, mortar: 0.7 }),
  rubble: (x, y) => {
    const n = clouds(x * 0.3, y * 0.36, 11, 2);
    const e = Math.abs(clouds(x * 0.17, y * 0.24, 13, 2) - 0.5);
    return dim(mix(0x827e88, 0x9a8a74, clouds(x * 0.06, y * 0.06, 15, 2)), (e < 0.03 ? 0.58 : 0.8 + n * 0.42) * (0.94 + hash2(x, y, 4) * 0.12));
  },
  marble: stones(0xe8e2d4, 8, 21, 2, { mortar: 0.82, vary: 0.1, warm: 0xe0ceb0 }),
  // A white house: a door, and windows with blue shutters above it. Some of them are lit
  white: (x, y) => {
    let c = dim(0xf0e8d8, 0.95 + clouds(x * 0.08, y * 0.08, 21, 2) * 0.1);
    for (const [wx, wy] of [[8, 9], [28, 9], [48, 9]] as const) {
      const w = window4(x, y, wx, wy, 8, 12, 0xd2c4a8, wx === 28 ? 0xffd98a + LIT : 0x3a4a68, true);
      if (w !== null) return w;
      if (y >= wy && y < wy + 12 && ((x >= wx - 5 && x < wx - 1) || (x > wx + 8 && x <= wx + 12))) return dim(0x3a68b0, y % 2 ? 0.82 : 1.05);
    }
    for (const wx of [8, 48]) {
      const w = window4(x, y, wx, 38, 8, 11, 0xd2c4a8, wx === 8 ? 0x3a4a68 : 0xffd98a + LIT);
      if (w !== null) return w;
    }
    if (x > 26 && x < 38 && y > 36) return x === 27 || x === 37 || y === 37 ? 0xc8b894 : dim(0x2c56a0, (x % 3 ? 1 : 0.8) * (y > 60 ? 0.7 : 1));
    if (y === 30 || y === 31) c = 0xd8ccb2;
    if (y > 60) c = 0xc0b498;
    return c;
  },
  blueroof: tiles(0x3a5f9e, 6, 8, 31),
  clayroof: tiles(0xb8593a, 6, 8, 33),
  slate: tiles(0x4a5262, 5, 7, 35, false),
  thatch: (x, y) => dim(0x9a7c46, 0.66 + hash2(x >> 1, y >> 3, 5) * 0.4 + (y % 16 === 15 ? -0.2 : 0) + hash2(x, y, 6) * 0.1),
  // Dark beams with pale clay between them, and windows with a light behind them
  timber: (x, y) => {
    const beam = 0x3c2a24;
    if (y % 32 < 3 || x % 21 < 2 || (y % 32 > 18 && Math.abs((x % 21) - (y % 32) + 12) < 1.4)) return dim(beam, 0.85 + hash2(x, y, 7) * 0.4);
    const col = Math.floor(x / 21);
    const w = window4(x, y, col * 21 + 7, Math.floor(y / 32) * 32 + 8, 8, 9, 0x4a342a, (col + Math.floor(y / 32)) % 3 === 0 ? 0xffc860 + LIT : 0x2a2838);
    if (w !== null) return w;
    return dim(0xc8b294, 0.86 + clouds(x * 0.1, y * 0.1, 23, 2) * 0.24);
  },
  planks: (x, y) => dim(0x7a5638, (y % 8 === 7 ? 0.55 : 0.84 + hash2(y >> 3, (x + (y >> 3) * 23) >> 5, 5) * 0.26) * (0.92 + hash2(x >> 2, y, 8) * 0.16)),
  cobble: (x, y) => {
    const [i, j] = [(x + ((y >> 3) % 2) * 4) >> 3, y >> 3];
    const d = Math.hypot(((x + (j % 2) * 4) % 8) - 3.5, (y % 8) - 3.5);
    return dim(0x827a80, d > 3.7 ? 0.56 : 0.82 + hash2(i, j, 9) * 0.3 - d * 0.03);
  },
  rock: (x, y) => dim(mix(0x6a6470, 0x857a72, clouds(x * 0.06, y * 0.06, 41, 3)), 0.6 + clouds(x * 0.16 + y * 0.06, y * 0.11, 43, 3) * 0.72),
  snow: (x, y) => (clouds(x * 0.09, y * 0.05, 45, 3) > 0.5 ? dim(0xe8eefa, 0.9 + hash2(x, y, 3) * 0.12) : dim(0x6a6876, 0.72 + clouds(x * 0.2, y * 0.16, 47, 2) * 0.5)),
  gold: (x, y) => dim(0xf0b84a, 0.72 + clouds(x * 0.12, y * 0.12, 51, 2) * 0.5 + (y % 16 === 0 ? 0.2 : 0)),
  plain: () => 0xffffff,
  // A tall house of the south: four floors, small windows, some of them lit
  insula: (x, y) => {
    let c = dim(0xc89a78, 0.86 + clouds(x * 0.07, y * 0.05, 61, 3) * 0.28);
    const [i, j] = [Math.floor(x / 16), Math.floor(y / 16)];
    const w = window4(x, y, i * 16 + 5, j * 16 + 4, 6, 8, 0x8a5a44, hash2(i, j, 62) > 0.62 ? 0xffb858 + LIT : 0x2c2230, true);
    if (w !== null) return w;
    if (y % 16 === 15) c = dim(c, 0.7);
    if (y % 16 === 14) c = dim(c, 1.15);
    if (clouds(x * 0.12, y * 0.12, 63, 2) > 0.68) c = 0xa8604a;
    return c;
  },
  deck: (x, y) => dim(0xa07c50, (x % 6 === 5 ? 0.6 : 0.88 + hash2(x / 6, (y + (Math.floor(x / 6) % 3) * 21) >> 5, 5) * 0.24) * (0.94 + hash2(x, y >> 2, 3) * 0.1)),
  hull: (x, y) => {
    if (y < 8) return dim(0xe0b050, y === 7 ? 0.6 : 0.9 + hash2(x >> 3, 1, 4) * 0.2);
    if (y < 18) return dim(0x2c56a0, y === 17 ? 0.6 : 0.92);
    return dim(0x6a4228, (y % 9 === 8 ? 0.55 : 0.86 + hash2(y, x >> 4, 5) * 0.24) * (0.94 + hash2(x, y, 6) * 0.1));
  },
  sail: (x, y) => (Math.floor(x / 11) % 2 ? dim(0xeae0cc, 0.9 + (x % 11) * 0.012) : dim(0x2f5cae, 0.9 + (x % 11) * 0.014)) - (y % 21 === 0 ? 0x141414 : 0),
  paving: (x, y) => {
    const [i, j] = [x >> 4, y >> 4];
    return dim((i + j) % 2 ? 0xe4dac6 : 0xd6cab2, (x % 16 === 0 || y % 16 === 0 ? 0.8 : 0.96) + hash2(i, j, 71) * 0.07);
  },
  dark: stones(0x4c4856, 8, 16, 5),
  peak: (x, y) => dim(0xffffff, 0.86 + clouds(x * 0.07 + y * 0.05, y * 0.05, 73, 3) * 0.26),
  dome: (x, y) => dim(0x3f78b8, (x % 8 === 0 ? 0.72 : 0.92 + ((x % 8) - 4) * 0.03) * (y % 16 === 15 ? 0.8 : 1)),
  gate: (x, y) => dim(0x5c4030, (x % 10 === 0 ? 0.56 : 0.9) * (y % 21 < 3 ? 0.62 : 1) * (0.9 + hash2(x, y, 7) * 0.18)),
  castle: (x, y) => {
    for (const [wx, wy] of [[10, 12], [34, 12], [22, 38], [48, 38]] as const) {
      const w = window4(x, y, wx, wy, 5, 11, 0x6a6470, hash2(wx, wy, 3) > 0.4 ? 0xffcf70 + LIT : 0x262432, true);
      if (w !== null) return w;
    }
    return stones(0xc2bec2, 8, 16, 6, { warm: 0xc8b698, vary: 0.14, mortar: 0.74 })(x, y);
  },
  pediment: (x, y) => (y > 56 ? 0xd8ccb4 : dim(0xe8dec8, 0.92 + clouds(x * 0.2, y * 0.2, 81, 2) * 0.16 - (Math.hypot(x - 32, y - 40) < 9 ? 0.18 : 0))),
  // Deep blue, with the white moon of Aeriador
  crescent: (x, y) => {
    const [u, v] = [x - 31.5, y - 29];
    const moon = Math.hypot(u, v) < 17 && Math.hypot(u - 7.5, v - 2.5) > 14;
    return dim(moon ? 0xecf2ff : 0x2f5cba, (x % 11 === 0 ? 0.84 : 0.94 + hash2(x, y >> 2, 5) * 0.08) * (y % 32 === 31 ? 0.86 : 1));
  },
  paper: (x, y) => dim(0xe2c892, 0.82 + clouds(x * 0.09, y * 0.09, 91, 3) * 0.3),
  carpet: (x, y) => (x < 5 || x > 58 ? 0xd8a848 : dim(0x6a2436, 0.86 + ((x + y) % 8 < 2 ? 0.16 : 0))),
  cloth: (x, y) => dim(0xffffff, 0.8 + 0.2 * Math.sin(x * 0.4) + hash2(x, y, 5) * 0.05),
};

let painted: Uint8ClampedArray[] | null = null;
/** All materials, in the order of their numbers. They are painted once. */
export function skins(): Uint8ClampedArray[] {
  return (painted ??= NAMES.map((name, layer) => {
    const px = new Uint8ClampedArray(SKIN * SKIN * 4);
    for (let y = 0; y < SKIN; y++) for (let x = 0; x < SKIN; x++) {
      const c = PAINT[name](x, y);
      const i = (y * SKIN + x) * 4;
      if (c === NONE) {
        // The colour of the neighbours, so that small copies have no dark edges
        px.set([200, 190, 170, 0], i);
        continue;
      }
      const lit = c >= LIT;
      px.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, lit && layer >= HOLES ? 128 : 255], i);
    }
    return px;
  }));
}
