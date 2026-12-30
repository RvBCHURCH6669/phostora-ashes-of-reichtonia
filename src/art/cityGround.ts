import { hash2 } from '../core/rng';
import { GROUNDS, type City, type GroundKind } from '../world/city';
import { dim, mix } from './colour';
import { clouds } from './noise';

// The ground of Midstad. Every kind of ground is painted once as a large tile that fits onto itself, and a piece of the
// city is put together from those tiles, with soft edges where grass meets mud and shade at the foot of the walls.

const TW = 16;
const TH = 12;
export const W = 192;
export const H = 144;
export type Dot = (x: number, y: number) => number;

/** Noise that repeats at the edges of the tile. */
const around = (f: (x: number, y: number) => number): Dot => (x, y) => {
  const u = x / W;
  const v = y / H;
  return (f(x, y) * (1 - u) + f(x - W, y) * u) * (1 - v) + (f(x, y - H) * (1 - u) + f(x - W, y - H) * u) * v;
};
export const soft = (fx: number, fy: number, seed: number, layers = 2): Dot => around((x, y) => clouds(x * fx + 50, y * fy + 50, seed, layers));
/** Stones in rows, all of whole numbers so that the tile closes. */
export function paved(colours: readonly number[], bw: number, bh: number, joint: number, seed: number, round = 0): Dot {
  const cols = W / bw;
  const rows = H / bh;
  const worn = soft(0.05, 0.07, seed + 3);
  return (x, y) => {
    const row = Math.floor(y / bh) % rows;
    const X = (x + (row & 1 ? bw / 2 : 0)) % W;
    const col = Math.floor(X / bw) % cols;
    const ix = X - col * bw;
    const iy = y - row * bh;
    const r = hash2(col, row, seed);
    const corner = round && (ix < 1 || ix >= bw - 2) && (iy < 1 || iy >= bh - 2);
    if (ix >= bw - 1 || iy >= bh - 1 || corner) return dim(joint, 0.9 + hash2(x, y, seed) * 0.2);
    const c = mix(colours[Math.floor(r * colours.length)]!, colours[(Math.floor(r * colours.length) + 1) % colours.length]!, (r * 7) % 1);
    return dim(c, (0.84 + r * 0.24) * (iy === 0 ? 1.12 : iy >= bh - 2 ? 0.84 : 1) * (0.86 + worn(x, y) * 0.28) * (0.96 + hash2(x, y, seed + 1) * 0.08));
  };
}
export const blades = (low: number, high: number, bare: number, seed: number, stripes = 0): Dot => {
  const v = soft(0.05, 0.08, seed, 3);
  return (x, y) => {
    const k = v(x, y);
    const b = hash2(x, y >> 1, seed + 1);
    if (k < 0.3) return dim(bare, 0.82 + b * 0.3);
    const stripe = stripes ? (Math.floor(x / stripes) & 1 ? 1.07 : 0.95) : 1;
    return dim(mix(low, high, Math.max(0, k - 0.36) * 1.8), (0.76 + b * 0.38) * stripe);
  };
};
const MAKE: Record<GroundKind, () => Dot> = {
  grass: () => blades(0x4c6a36, 0x7c8444, 0x6a5a44, 3),
  lawn: () => blades(0x4a7a3a, 0x6a9448, 0x5a7a3c, 5, 24),
  heather: () => {
    const v = soft(0.06, 0.1, 11, 3);
    const f = soft(0.12, 0.16, 13);
    return (x, y) => {
      const b = hash2(x, y >> 1, 12);
      const k = v(x, y);
      if (f(x, y) > 0.52 && b > 0.42) return dim(hash2(x, y, 14) > 0.5 ? 0x8a5a92 : 0x6e4a78, 0.8 + b * 0.36);
      return dim(mix(0x4e5a38, 0x7a6a48, k), 0.7 + b * 0.42);
    };
  },
  cobble: () => paved([0x7e7680, 0x8a7f80, 0x706a76, 0x948a84], 8, 6, 0x3c343e, 21, 1),
  setts: () => paved([0x9a8c86, 0xa89a8c, 0x8c807e, 0xb0a08c], 12, 6, 0x4c4248, 23, 1),
  flags: () => paved([0xa8a29e, 0xb4aea6, 0x9c969a, 0xaca498], 24, 16, 0x6a6468, 25),
  quay: () => paved([0xb8ae9c, 0xc4b8a4, 0xaca294], 32, 12, 0x746a60, 27),
  dirt: () => {
    const v = soft(0.045, 0.07, 31, 3);
    return (x, y) => {
      const g = hash2(x, y, 32);
      const c = mix(0x64503e, 0x8a7052, v(x, y));
      return g > 0.965 ? dim(0xa89a8a, 0.9) : g < 0.05 ? dim(c, 0.76) : dim(c, 0.94 + g * 0.1);
    };
  },
  yard: () => {
    const v = soft(0.05, 0.08, 35, 3);
    return (x, y) => {
      const g = hash2(x >> 2, y, 36);
      const c = mix(0x7a6248, 0xa08660, v(x, y));
      // Straw, trodden in
      return g > 0.94 ? 0xc8a85c : dim(c, 0.92 + hash2(x, y, 37) * 0.14);
    };
  },
  water: () => {
    const v = soft(0.04, 0.12, 41);
    return (x, y) => {
      const wave = Math.sin((y / H) * Math.PI * 24 + Math.sin((x / W) * Math.PI * 4) * 1.6 + v(x, y) * 7);
      return wave > 0.86 ? 0x7a9cc8 : wave > 0.5 ? 0x3e5e90 : mix(0x24406c, 0x32527e, v(x, y));
    };
  },
};
const tiles = new Map<GroundKind, Uint32Array>();
function tile(kind: GroundKind): Uint32Array {
  let t = tiles.get(kind);
  if (t) return t;
  const at = MAKE[kind]();
  t = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[y * W + x] = at(x, y);
  tiles.set(kind, t);
  return t;
}
/** How far each kind runs over into its neighbours: mud and grass do, laid stones hardly. */
const LOOSE: Record<GroundKind, number> = { grass: 9, lawn: 3, heather: 10, cobble: 4, setts: 3, flags: 3, quay: 3, dirt: 9, yard: 9, water: 0 };

/** A rectangle of the ground, in pixels of the map. */
export function paintGround(c: City, x0: number, y0: number, w: number, h: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  const all = GROUNDS.map(tile);
  const { fort } = c;
  // Things that change slowly are worked out on a coarse net and blended
  const N = 8;
  const gw = Math.ceil(w / N) + 2;
  const gh = Math.ceil(h / N) + 2;
  const net = (f: (x: number, y: number) => number): Float32Array => {
    const g = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = f(x0 + i * N, y0 + j * N);
    return g;
  };
  const read = (g: Float32Array, x: number, y: number): number => {
    const i = (y >> 3) * gw + (x >> 3);
    const u = (x & 7) / N;
    const v = (y & 7) / N;
    return (g[i]! * (1 - u) + g[i + 1]! * u) * (1 - v) + (g[i + gw]! * (1 - u) + g[i + gw + 1]! * u) * v;
  };
  const dx = net((x, y) => clouds(x * 0.06, y * 0.08, 51, 2) - 0.5);
  const dy = net((x, y) => clouds(x * 0.06, y * 0.08, 57, 2) - 0.5);
  const tone = net((x, y) => 0.86 + clouds(x * 0.009, y * 0.013, 61, 3) * 0.3);
  const wall = net((x, y) => Math.min(1, 0.58 + Math.max(0, fort.gap(x / TW, y / TH)) * 0.2));
  const at = (X: number, Y: number): number => {
    const cx = Math.max(0, Math.min(c.w - 1, Math.floor(X / TW)));
    const cy = Math.max(0, Math.min(c.h - 1, Math.floor(Y / TH)));
    return c.ground[cy * c.w + cx]!;
  };
  const [WATER, QUAY] = [GROUNDS.indexOf('water'), GROUNDS.indexOf('quay')];
  let watery = false;
  for (let y = Math.floor(y0 / TH) - 1; y <= (y0 + h) / TH + 1; y++) for (let x = Math.floor(x0 / TW) - 1; x <= (x0 + w) / TW + 1; x++) if (at(x * TW, y * TH) === WATER) watery = true;
  const burnt = Object.keys(c.hurt.rings ?? {}).length > 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x0 + x;
    const Y = y0 + y;
    let g = at(X, Y);
    const loose = LOOSE[GROUNDS[g]!];
    if (loose) {
      const n = hash2(X, Y, 5) - 0.5;
      const q = at(X + (read(dx, x, y) * 4.4 + n * 0.5) * loose, Y + (read(dy, x, y) * 3.4 + n * 0.4) * loose);
      // Loose ground creeps over loose ground. It does not climb onto the water or the quay
      if (LOOSE[GROUNDS[q]!]) g = q;
    }
    // The river has a smooth bank, whatever the squares say
    if (watery) {
      const wet = c.wet((X + 0.5) / TW, (Y + 0.5) / TH);
      if (wet) g = WATER;
      else if (g === WATER) g = QUAY;
    }
    let v = all[g]![(((Y % H) + H) % H) * W + (((X % W) + W) % W)]!;
    let k = read(tone, x, y) * read(wall, x, y);
    if (GROUNDS[g] === 'water') {
      // The quay throws its shadow on the river, and there is a rim of wet stone
      if (!c.wet(X / TW, (Y - 14) / TH)) {
        const deep = [3, 7, 11, 14].findIndex((d) => !c.wet(X / TW, (Y - d) / TH));
        if (deep === 0) v = 0x8a8274;
        else if (deep === 1) v = 0x5c564e;
        else k *= 0.7;
      }
      k = Math.max(k, 0.8);
    }
    if (burnt) {
      const s = c.hurt.rings?.[fort.section(X / TW, Y / TH)?.ring.id ?? ''] ?? 0;
      if (s > 0 && clouds(X * 0.018, Y * 0.026, 71, 2) > 0.8 - s * 0.36) {
        v = mix(v, 0x1c1618, 0.62);
        if (hash2(X, Y, 73) > 0.992) v = 0xe0702a;
      }
    }
    const i = (y * w + x) * 4;
    px[i] = ((v >> 16) & 255) * k;
    px[i + 1] = ((v >> 8) & 255) * k;
    px[i + 2] = (v & 255) * k;
    px[i + 3] = 255;
  }
  return px;
}
