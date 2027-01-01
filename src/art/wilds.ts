import { hash2, Rng } from '../core/rng';
import { charred } from './wagon';
import { bake, type Picture } from './bake';
import { dim } from './colour';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/** A picture that stands on the ground. `ox`, `oy` is the spot where it touches. */
export interface Plant extends Picture {
  ox: number;
  oy: number;
}

export const LEAVES: Record<string, readonly number[]> = {
  rose: [0x3f0d3a, 0x6f1550, 0xa8226c, 0xd63a88, 0xf264a6, 0xff98c4, 0xffcfe2],
  crimson: [0x360a1c, 0x651022, 0x981a28, 0xc72d30, 0xe6523c, 0xf78a58, 0xffc28e],
  amber: [0x40150f, 0x782a14, 0xb04a1a, 0xda7224, 0xf09a3a, 0xffc463, 0xffe8a4],
  green: [0x10241e, 0x1b3d2a, 0x2d5a34, 0x497b3e, 0x709f4c, 0x9fc264, 0xd2e48e],
  ash: [0x1a1418, 0x2c2226, 0x443438, 0x5c484a, 0x786060, 0x94807a, 0xb4a298],
  snow: [0x14222e, 0x1e3a44, 0x34525c, 0x6e8c9a, 0xb0c4d4, 0xdce8f2, 0xffffff],
  apple: [0x1c3a1c, 0x2c5a28, 0x437a34, 0x5f9a42, 0x86b854, 0xb4d674, 0xe0f0a8],
  blossom: [0x4a3038, 0x8a6070, 0xc08898, 0xe0b0bc, 0xf4ccd4, 0xfce4e8, 0xffffff],
  olive: [0x1c2a24, 0x33463a, 0x52664c, 0x748a62, 0x98aa7c, 0xbcc89c, 0xdee4c4],
  pine: [0x0b1c26, 0x11303a, 0x1b484c, 0x2b645c, 0x45846e, 0x6fa688, 0xa6cda6],
};
/** What grows here after the fire. */
export const BURNT: Record<string, readonly number[]> = {
  green: [0x24291e, 0x3c4230, 0x565a3c, 0x74744c, 0xb8aa80],
  gold: [0x33261c, 0x57422c, 0x7c6038, 0xa88650, 0xe0c890],
  rose: [0x231c1e, 0x3a2e2e, 0x524240, 0x6e5a52, 0xa08c7c],
};
const BARK = [0x1c0f1e, 0x38202c, 0x563440, 0x7a4d50, 0xa06f64];
export const GRASS: Record<string, readonly number[]> = {
  green: [0x1a3626, 0x2f5c34, 0x4f8646, 0x84ae56, 0xe2d8a0],
  gold: [0x3a321e, 0x6a582c, 0x9c823a, 0xceb05a, 0xf4e6b0],
  rose: [0x163840, 0x265c58, 0x448474, 0x7cb094, 0xe0dcc0],
  ash: [0x231c1e, 0x3a2e2e, 0x54423e, 0x786258, 0xa8968a],
  wheat: [0x7a5a20, 0xa87c2c, 0xd0a040, 0xe8c45c, 0xfbe69a],
  reed: [0x24402c, 0x3c6438, 0x5e8a48, 0x90a85c, 0x8a5a34],
};

/** How big a shadow camp things and stones throw. */
export const SHADE: Record<string, number> = { rock: 0.7, tent: 1.6, cart: 1.4, lamp: 0.6, waystone: 0.7, board: 1.1, trader: 0.7, hay: 0.7, pots: 0.5 };

const plant = (w: number, h: number): Plant => ({ ...blank(w, h), ox: w >> 1, oy: h - 3 });

/** Draws a dark line around everything already in the picture. */
function outline(p: Picture, c: number): void {
  const full = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < p.w && y < p.h && p.px[(y * p.w + x) * 4 + 3] === 255;
  const spots: [number, number][] = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (!full(x, y) && (full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1))) spots.push([x, y]);
  for (const [x, y] of spots) dot(p, x, y, c, 254);
}

interface Puff {
  x: number;
  y: number;
  r: number;
}

/** Separate clumps of leaves. Each is lit from the upper left and has a dark underside, so the gaps between them show. */
function foliage(p: Picture, puffs: Puff[], ramp: readonly number[], seed: number): void {
  const top = Math.min(...puffs.map((q) => q.y - q.r));
  const low = Math.max(...puffs.map((q) => q.y + q.r));
  for (const q of [...puffs].sort((a, b) => a.y - b.y)) {
    for (let y = Math.floor(q.y - q.r - 1); y <= q.y + q.r + 1; y++) {
      for (let x = Math.floor(q.x - q.r - 1); x <= q.x + q.r + 1; x++) {
        const nx = (x - q.x) / q.r;
        const ny = (y - q.y) / (q.r * 0.86);
        const d = Math.hypot(nx, ny);
        const leaf = hash2((x + (y >> 1)) >> 1, y >> 1, seed);
        if (d + (leaf - 0.5) * 0.42 > 0.98) continue;
        const height = 1 - (y - top) / (low - top);
        let v = 0.4 - nx * 0.24 - ny * 0.4 + (height - 0.5) * 0.34 + (leaf - 0.5) * 0.36;
        if (hash2(x, y, seed + 3) > 0.92) v += 0.18;
        // The rim of a clump falls into shadow, most of all underneath
        if (d > 0.74) v -= 0.16 + Math.max(0, ny) * 0.42;
        dot(p, x, y, ramp[Math.max(0, Math.min(6, Math.round(v * 7)))]!);
      }
    }
  }
}

function trunk(p: Plant, tall: number, wide: number, seed: number): void {
  for (let i = 0; i < tall; i++) {
    const k = i / tall;
    const half = wide * (0.5 + 0.6 * (1 - k) ** 6 + 0.12 * k);
    const mid = p.ox + Math.sin(k * 2.4 + seed) * 1.6;
    for (let x = Math.floor(mid - half); x <= mid + half; x++) {
      const u = (x - mid) / half;
      const v = 0.55 - u * 0.4 + (hash2(x, i >> 2, seed) - 0.5) * 0.5 - (k > 0.65 ? 0.3 : 0);
      dot(p, x, p.oy - i, BARK[Math.max(0, Math.min(4, Math.round(v * 4)))]!);
    }
  }
}

export function tree(kind: string, look: number): Plant {
  const rng = new Rng(kind.length * 97 + kind.charCodeAt(0) * 13 + look * 1009);
  if (kind === 'charred') {
    const o = { w: 46, h: 58, ox: 23, oy: 51 };
    return { ...bake(charred(look), { ...o, ppm: 19 }), glow: null, ox: o.ox, oy: o.oy };
  }
  const ramp = LEAVES[kind] ?? LEAVES.green!;
  if (kind === 'pine' || kind === 'snow') return pine(ramp, rng, look);
  if (kind === 'cypress') return cypress(look);
  const fruit = kind === 'apple' || kind === 'blossom';
  const size = [1, 1.2, 0.84][look]! * (fruit ? 0.72 : 1);
  const p = plant(Math.round(80 * size), Math.round(98 * size));
  const tall = Math.round((fruit ? 21 : 30) * size);
  trunk(p, tall + 12, 4 * size, look);
  const cy = p.oy - tall - 23 * size;
  const puffs: Puff[] = [];
  // A round crown on a clear trunk: clumps spread over a ball, never twice in one spot
  for (let tries = 0; tries < 400 && puffs.length < 22; tries++) {
    const a = rng.range(0, Math.PI * 2);
    const d = Math.sqrt(rng.next());
    const q = { x: p.ox + Math.cos(a) * d * 25 * size, y: cy + Math.sin(a) * d * 20 * size, r: rng.range(7, 10.5) * size };
    if (puffs.some((o) => Math.hypot(o.x - q.x, (o.y - q.y) * 1.15) < (o.r + q.r) * 0.56)) continue;
    puffs.push(q);
  }
  // Dark leaves deep inside, so the sky does not shine through
  for (let y = -17 * size; y <= 17 * size; y++) for (let x = -21 * size; x <= 21 * size; x++) if ((x / (21 * size)) ** 2 + (y / (17 * size)) ** 2 < 1) dot(p, Math.round(p.ox + x), Math.round(cy + y), hash2((x + 99) >> 1, (y + 99) >> 1, look) > 0.6 ? ramp[1]! : ramp[0]!);
  foliage(p, puffs, ramp, look * 7 + kind.length);
  if (kind === 'apple' || kind === 'blossom') for (const q of puffs) for (let n = 0; n < 3; n++) {
    // Fruit, or flowers in spring
    const x = Math.round(q.x + rng.range(-q.r, q.r) * 0.7);
    const y = Math.round(q.y + rng.range(-q.r, q.r) * 0.6);
    if (kind === 'apple') for (const [dx, dy, c] of [[0, 0, 0xe8483a], [1, 0, 0xc42c2c], [0, 1, 0xa8202a], [1, 1, 0x7a141e]] as const) dot(p, x + dx, y + dy, c);
    else for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) dot(p, x + dx, y + dy, rng.chance(0.6) ? 0xfff0f4 : 0xf4b8c8);
  }
  outline(p, dim(ramp[0]!, 0.55));
  return p;
}

/** A dark flame of a tree, as they stand along the roads of the south. */
function cypress(look: number): Plant {
  const size = [1, 1.2, 0.84][look]!;
  const high = Math.round(82 * size);
  const p = plant(Math.round(30 * size), high + 14);
  trunk(p, Math.round(12 * size), 2.2 * size, look);
  const ramp = [0x10261e, 0x1a3a2a, 0x27523a, 0x376a46, 0x4c8252];
  for (let i = 0; i < high; i++) {
    const k = i / high;
    const half = 9.5 * size * Math.sin(Math.min(1, 0.16 + k * 1.02) ** 0.62 * Math.PI) ** 0.7 + (hash2(i >> 2, look, 3) - 0.5) * 1.4;
    for (let x = -half; x <= half; x++) {
      const u = x / (half || 1);
      // Every branch grows straight up, close to the trunk
      const strand = clouds(x * 0.42 + look * 9, i * 0.07, 5, 2);
      const v = 0.52 - u * 0.4 + (strand - 0.5) * 1.1 + (k - 0.5) * 0.2;
      dot(p, Math.round(p.ox + x), p.oy - Math.round(7 * size) - i, ramp[Math.max(0, Math.min(4, Math.round(v * 4)))]!);
    }
  }
  outline(p, 0x0c1a18);
  return p;
}

function pine(ramp: readonly number[], rng: Rng, look: number): Plant {
  const size = [1, 1.25, 0.8][look]!;
  const p = plant(Math.round(44 * size), Math.round(88 * size));
  trunk(p, Math.round(14 * size), 2.6 * size, look);
  const top = 4;
  const bottom = p.oy - 8 * size;
  const tiers = 6;
  for (let y = top; y < bottom; y++) {
    const k = (y - top) / (bottom - top);
    const tier = k * tiers;
    const inTier = tier - Math.floor(tier);
    const wide = (3 + k * 17 * size) * (0.55 + inTier * 0.5);
    for (let x = -Math.ceil(wide); x <= wide; x++) {
      const tooth = hash2(x >> 1, Math.floor(tier), look) * 5;
      if (Math.abs(x) + (inTier > 0.72 ? tooth * (inTier - 0.72) * 5 : tooth * 0.3) > wide) continue;
      const v = 0.36 - (x / wide) * 0.26 + (inTier - 0.55) * 0.42 + (hash2(p.ox + x, y >> 1, look + 5) - 0.5) * 0.34;
      dot(p, p.ox + x, y, ramp[Math.max(0, Math.min(6, Math.round(v * 7)))]!);
    }
  }
  void rng;
  outline(p, 0x060e16);
  return p;
}

/** The crown of a tree that stands behind the camera, or whose trunk one cannot see: leaves that hang over the way. */
export function crown(kind: string, look: number): Plant {
  const p = plant(104, 58);
  const rng = new Rng(kind.length * 61 + kind.charCodeAt(0) * 7 + look * 733);
  const puffs: Puff[] = [];
  for (let i = 0; i < 17; i++) {
    const a = rng.range(0, 6.283);
    const r = Math.sqrt(rng.next());
    puffs.push({ x: 52 + Math.cos(a) * r * 38, y: 28 + Math.sin(a) * r * 15, r: rng.range(7.5, 12.5) });
  }
  foliage(p, puffs, LEAVES[kind] ?? LEAVES.green!, 400 + look * 17);
  // A few twigs that hang out of it
  for (let i = 0; i < 9; i++) {
    const x = Math.round(rng.range(16, 88));
    const long = rng.int(3, 8);
    for (let k = 0; k < long; k++) dot(p, x + Math.round(Math.sin(k * 0.7 + i) * 1), 44 + k, (LEAVES[kind] ?? LEAVES.green!)[k % 3 ? 2 : 3]!);
  }
  outline(p, 0x0c1412);
  return p;
}
export function bush(kind: string, look: number): Plant {
  const rng = new Rng(look * 77 + kind.charCodeAt(0));
  const p = plant(44, 32);
  const puffs: Puff[] = Array.from({ length: 7 }, (_, i) => ({ x: p.ox - 13 + i * 4.3 + rng.range(-2, 2), y: p.oy - 8 - Math.sin((i / 6) * Math.PI) * 9 + rng.range(-1, 2), r: rng.range(5.5, 8) }));
  // Fill the middle down to the ground, or the bush looks like an arch
  for (let i = 0; i < 5; i++) puffs.push({ x: p.ox - 9 + i * 4.5, y: p.oy - 6 - (i % 2) * 3, r: rng.range(5.5, 7) });
  foliage(p, puffs, LEAVES[kind]!, look + 60);
  outline(p, dim(LEAVES[kind]![0]!, 0.55));
  return p;
}

export function rock(look: number): Plant {
  const p = plant(26, 20);
  const ramp = [0x1d1630, 0x3a3052, 0x5c5078, 0x82769e, 0xb0a5c8];
  const rng = new Rng(look + 5);
  const bits = [[0, 7, 8], [-6, 5, 5.5], [6, 4.5, 5]] as const;
  for (const [x0, y0, r] of bits) {
    const lean = rng.range(-0.2, 0.2);
    for (let y = -r; y <= r; y++) {
      for (let x = -r * 1.2; x <= r * 1.2; x++) {
        const d = Math.max(Math.abs(x / 1.2) * 0.8 + Math.abs(y) * 0.45, Math.abs(y)) / r + (hash2(x + 20, y + 20, look) - 0.5) * 0.12;
        if (d > 1 || y0 - y < 0) continue;
        const v = 0.5 - (x / r) * 0.22 - (y / r) * 0.4 + lean + (hash2((x + 40) >> 1, (y + 40) >> 1, look) - 0.5) * 0.24;
        const moss = y < -r * 0.35 && hash2((x + 30) >> 1, y + 9, look + 2) > 0.45;
        dot(p, Math.round(p.ox + x0 + x), Math.round(p.oy - y0 + y), moss ? (v > 0.7 ? 0x86b25c : 0x4c7a44) : ramp[Math.max(0, Math.min(4, Math.round(v * 4)))]!);
      }
    }
  }
  outline(p, 0x0c0716);
  return p;
}

export function mushroom(look: number): Plant {
  const p = plant(16, 14);
  for (const [dx, tall, r] of look === 0 ? [[-3, 4, 3], [3, 6, 4]] : look === 1 ? [[0, 7, 5]] : [[-4, 5, 3], [0, 3, 2], [4, 6, 3]]) {
    for (let i = 0; i < tall!; i++) for (const x of [0, 1]) dot(p, p.ox + dx! + x, p.oy - i, x ? 0xbfa8b0 : 0xf4e6dc);
    for (let y = -r!; y <= 0; y++) for (let x = -r!; x <= r! + 1; x++) if ((x - 0.5) ** 2 + (y * 1.3) ** 2 <= r! ** 2 + 1) dot(p, p.ox + dx! + x, p.oy - tall! + y + 1, hash2(x + 9, y + 9, look) > 0.82 ? 0xffe6da : x + y < -2 ? 0xff6a5a : y > -1 ? 0x8a1428 : 0xd22a34);
  }
  outline(p, 0x1a0814);
  return p;
}

/** One tuft of tall grass with pale seed heads, drawn in front of or behind whoever walks past. */
/** Heather: a low dark cushion covered with small bells. */
function heather(look: number): Plant {
  const p = plant(30, 18);
  const rng = new Rng(look * 17 + 5);
  const bell = [[0x6a3a78, 0x9a5aa8, 0xc488c8], [0x7a3a68, 0xa85a90, 0xd090b8], [0x5a3a70, 0x8a5aa0, 0xb484c4], [0x7a6a48, 0xa87aa0, 0xd8a8cc]][look % 4]!;
  const stems = Array.from({ length: 34 }, () => ({ x: rng.range(-12, 12), t: rng.range(5, 12), l: rng.range(-0.2, 0.2) })).sort((a, b) => b.t - a.t);
  for (const b of stems) {
    const tall = b.t * (1 - Math.abs(b.x) / 19);
    for (let y = 0; y < tall; y++) {
      const x = Math.round(p.ox + b.x + b.l * y);
      const k = y / tall;
      dot(p, x, p.oy - y, k > 0.4 ? bell[k > 0.8 ? 2 : (x + y) % 2]! : (x + y) % 3 ? 0x3c4a30 : 0x52603a);
      if (k > 0.55 && y % 2) dot(p, x + (b.l > 0 ? 1 : -1), p.oy - y, bell[1]!);
    }
  }
  return p;
}
export function tuft(kind: string, look: number): Plant {
  if (kind === 'lupin') return lupin(look);
  if (kind === 'poppy') return poppy(look);
  if (kind === 'reed') return reed(look);
  if (kind === 'wheat') return wheat(look);
  if (kind === 'heather') return heather(look);
  const p = plant(26, 24);
  const ramp = GRASS[kind]!;
  const rng = new Rng(look * 31 + kind.length);
  const blades = Array.from({ length: 22 }, () => ({ x: rng.range(-8, 8), t: rng.range(8, 19), l: rng.range(-0.16, 0.16), seed: rng.chance(0.55) })).sort((a, b) => b.t - a.t);
  for (const b of blades) {
    const x0 = p.ox + b.x;
    const tall = b.t * (1 - Math.abs(b.x) / 15);
    const lean = b.x * 0.06 + b.l;
    for (let y = 0; y < tall; y++) {
      const k = y / tall;
      const x = Math.round(x0 + lean * y * k);
      dot(p, x, p.oy - y, k > 0.8 && b.seed ? ramp[4]! : ramp[Math.min(3, Math.floor(0.4 + k * 3.7))]!);
      if (k > 0.82 && b.seed && y % 2) dot(p, x + (b.l > 0 ? 1 : -1), p.oy - y, dim(ramp[4]!, 0.86));
    }
  }
  return p;
}

/** Ears of corn, heavy enough to bow. */
function wheat(look: number): Plant {
  const p = plant(20, 24);
  const rng = new Rng(look * 71 + 3);
  const g = GRASS.wheat!;
  for (const b of Array.from({ length: 13 }, () => ({ x: rng.range(-6.5, 6.5), t: rng.range(12, 18), l: rng.range(-0.1, 0.16) })).sort((a, c) => c.t - a.t)) for (let y = 0; y < b.t; y++) {
    const k = y / b.t;
    const x = Math.round(p.ox + b.x + b.l * y * k);
    dot(p, x, p.oy - y, k > 0.66 ? g[k > 0.86 ? 4 : 3]! : g[k < 0.3 ? 0 : 1 + (x & 1)]!);
    if (k > 0.68 && y % 2) dot(p, x + (b.l > 0 ? 1 : -1), p.oy - y, g[2]!);
  }
  return p;
}
/** Reeds with brown heads, at the edge of the water. */
function reed(look: number): Plant {
  const p = plant(22, 32);
  const rng = new Rng(look * 83 + 9);
  const g = GRASS.reed!;
  for (const b of Array.from({ length: 12 }, () => ({ x: rng.range(-7, 7), t: rng.range(13, 27), l: rng.range(-0.1, 0.1), head: rng.chance(0.4) })).sort((a, c) => c.t - a.t)) for (let y = 0; y < b.t; y++) {
    const k = y / b.t;
    const x = Math.round(p.ox + b.x + b.l * y);
    const top = b.head && k > 0.76 && k < 0.95;
    dot(p, x, p.oy - y, top ? g[4]! : g[Math.min(3, Math.floor(0.5 + k * 3))]!);
    if (top) dot(p, x + 1, p.oy - y, dim(g[4]!, 0.7));
  }
  return p;
}
/** Poppies, a handful of red in the green. */
function poppy(look: number): Plant {
  const p = plant(22, 20);
  const rng = new Rng(look * 59 + 1);
  for (let i = 0; i < 16; i++) {
    const x = p.ox + rng.int(-7, 7);
    for (let y = 0; y < rng.int(4, 9); y++) dot(p, x + (y > 5 ? rng.int(-1, 1) : 0), p.oy - y, GRASS.green![rng.int(1, 3)]!);
  }
  for (let i = 0; i < 4 + (look % 3); i++) {
    const [x, y] = [p.ox + rng.int(-7, 6), p.oy - rng.int(8, 14)];
    for (let j = y; j < p.oy; j += 1) dot(p, x, j, GRASS.green![2]!);
    for (const [dx, dy, c] of [[-1, 0, 0xc4222c], [0, 0, 0x3a1018], [1, 0, 0xe03a34], [0, -1, 0xf05a48], [-1, -1, 0xe84438], [1, -1, 0xf06a50], [0, 1, 0xa01824], [-2, 0, 0xb01c28], [2, 0, 0xc82a2c]] as const) dot(p, x + dx, y + dy, c);
  }
  return p;
}

/** Tall spires of small flowers, blue to violet. */
function lupin(look: number): Plant {
  const p = plant(24, 26);
  const rng = new Rng(look * 53 + 7);
  const colours = [[0x2c2a78, 0x4a4fc0, 0x7f8cf0, 0xc4ccff], [0x4a1f70, 0x7a3cb0, 0xb06ee8, 0xe4bcff]][look % 2]!;
  for (let i = 0; i < 12; i++) {
    const x = p.ox + rng.int(-7, 7);
    for (let y = 0; y < rng.int(3, 7); y++) dot(p, x + rng.int(-1, 1), p.oy - y, GRASS.green![rng.int(1, 3)]!);
  }
  for (let i = 0; i < 4 + (look % 3); i++) {
    const x = p.ox - 7 + i * 3 + rng.int(-1, 1);
    const tall = rng.int(12, 21);
    for (let y = 0; y < tall; y++) {
      if (y < tall * 0.35) dot(p, x, p.oy - y, GRASS.green![2]!);
      else {
        const k = (y - tall * 0.35) / (tall * 0.65);
        const wide = k > 0.75 ? 0 : 1;
        for (let d = -wide; d <= wide; d++) if (hash2(x + d, y, look) > 0.16) dot(p, x + d, p.oy - y, colours[Math.min(3, Math.floor(k * 2 + (d < 0 ? 1.3 : 0.3) + hash2(x + d, y, 4)))]!);
      }
    }
  }
  outline(p, 0x120a2a);
  return p;
}

/** Soft drifting mist that repeats without a seam. */
export function paintMist(n = 256): Picture {
  const p = blank(n, n);
  const f = (x: number, y: number): number => clouds(x * 0.018, y * 0.03, 77, 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const k = (f(x, y) * (1 - u) + f(x - n, y) * u) * (1 - v) + (f(x, y - n) * (1 - u) + f(x - n, y - n) * u) * v;
      dot(p, x, y, 0xe6d4ff, Math.round(Math.max(0, Math.min(1, (k - 0.47) * 4.4)) * 120));
    }
  }
  return p;
}
