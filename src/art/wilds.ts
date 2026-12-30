import { hash2, Rng } from '../core/rng';
import type { GameMap } from '../world/map';
import { fieldEdge, mood, pondEdge, roadEdge } from '../world/grow';
import { charred } from './wagon';
import { bake, type Picture } from './bake';
import { dim, mix } from './colour';
import { clouds } from './noise';
import { blank, dot, TH, TW } from './tiles';

/** A picture that stands on the ground. `ox`, `oy` is the spot where it touches. */
export interface Plant extends Picture {
  ox: number;
  oy: number;
}

const LEAVES: Record<string, readonly number[]> = {
  rose: [0x3f0d3a, 0x6f1550, 0xa8226c, 0xd63a88, 0xf264a6, 0xff98c4, 0xffcfe2],
  crimson: [0x360a1c, 0x651022, 0x981a28, 0xc72d30, 0xe6523c, 0xf78a58, 0xffc28e],
  amber: [0x40150f, 0x782a14, 0xb04a1a, 0xda7224, 0xf09a3a, 0xffc463, 0xffe8a4],
  green: [0x10241e, 0x1b3d2a, 0x2d5a34, 0x497b3e, 0x709f4c, 0x9fc264, 0xd2e48e],
  ash: [0x1a1418, 0x2c2226, 0x443438, 0x5c484a, 0x786060, 0x94807a, 0xb4a298],
  snow: [0x14222e, 0x1e3a44, 0x34525c, 0x6e8c9a, 0xb0c4d4, 0xdce8f2, 0xffffff],
  olive: [0x1c2a24, 0x33463a, 0x52664c, 0x748a62, 0x98aa7c, 0xbcc89c, 0xdee4c4],
  pine: [0x0b1c26, 0x11303a, 0x1b484c, 0x2b645c, 0x45846e, 0x6fa688, 0xa6cda6],
};
/** What grows here after the fire. */
const BURNT: Record<string, readonly number[]> = {
  green: [0x24291e, 0x3c4230, 0x565a3c, 0x74744c, 0xb8aa80],
  gold: [0x33261c, 0x57422c, 0x7c6038, 0xa88650, 0xe0c890],
  rose: [0x231c1e, 0x3a2e2e, 0x524240, 0x6e5a52, 0xa08c7c],
};
const BARK = [0x1c0f1e, 0x38202c, 0x563440, 0x7a4d50, 0xa06f64];
const GRASS: Record<string, readonly number[]> = {
  green: [0x1a3626, 0x2f5c34, 0x4f8646, 0x84ae56, 0xe2d8a0],
  gold: [0x3a321e, 0x6a582c, 0x9c823a, 0xceb05a, 0xf4e6b0],
  rose: [0x163840, 0x265c58, 0x448474, 0x7cb094, 0xe0dcc0],
  ash: [0x231c1e, 0x3a2e2e, 0x54423e, 0x786258, 0xa8968a],
};

/** How big a shadow camp things and stones throw. */
const SHADE: Record<string, number> = { rock: 0.7, tent: 1.6, cart: 1.4, lamp: 0.6, waystone: 0.7, board: 1.1, trader: 0.7, hay: 0.7, pots: 0.5 };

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
  const size = [1, 1.2, 0.84][look]!;
  const p = plant(Math.round(80 * size), Math.round(98 * size));
  const tall = Math.round(30 * size);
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

/** The whole meadow as one picture: grass, road, water, flowers and the shade under the trees. */
export function paintMeadow(map: GameMap): Picture {
  const plan = map.data.grow!;
  const seed = plan.seed;
  const p = blank(map.w * TW, map.h * TH);
  const road = new Float32Array(p.w * p.h);
  const tone = new Float32Array(p.w * p.h);
  // The slow shapes are worked out on a coarse grid and blended in between
  const STEP = 4;
  const gw = Math.ceil(p.w / STEP) + 2;
  const gh = Math.ceil(p.h / STEP) + 2;
  const grid = (f: (x: number, y: number) => number): Float32Array => {
    const g = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) g[y * gw + x] = f((x * STEP) / TW, (y * STEP) / TH);
    return g;
  };
  const at = (g: Float32Array, x: number, y: number): number => {
    const fx = x / STEP;
    const fy = y / STEP;
    const i = Math.floor(fy) * gw + Math.floor(fx);
    const u = fx % 1;
    const v = fy % 1;
    return (g[i]! * (1 - u) + g[i + 1]! * u) * (1 - v) + (g[i + gw]! * (1 - u) + g[i + gw + 1]! * u) * v;
  };
  const roadG = grid((x, y) => roadEdge(plan, x, y) + (clouds(x * 0.9, y * 0.9, seed + 2, 2) - 0.5) * 0.9);
  const pondG = grid((x, y) => pondEdge(plan, x, y) + (clouds(x * 0.8, y * 0.8, seed + 3, 2) - 0.5) * 0.12);
  const moodG = grid((x, y) => mood(x, y, seed));
  const toneG = grid((x, y) => clouds(x * 0.35, y * 0.4, seed + 8, 3));
  const G = plan.burnt ? BURNT : GRASS;
  const cropG = plan.fields ? grid((x, y) => fieldEdge(plan, x, y) + (clouds(x * 0.7, y * 0.7, seed + 4, 2) - 0.5) * 1.1) : null;
  const goldG = grid((x, y) => clouds(x * 0.13 + 3, y * 0.15, seed + 12, 2));
  // Long shadows, cast to the lower right by a low sun
  const shadeG = new Float32Array(gw * gh);
  const cast = (x: number, y: number, rx: number, ry: number, k: number): void => {
    const x0 = Math.max(0, Math.floor(((x - rx) * TW) / STEP));
    const x1 = Math.min(gw - 1, Math.ceil(((x + rx) * TW) / STEP));
    const y0 = Math.max(0, Math.floor(((y - ry) * TH) / STEP));
    const y1 = Math.min(gh - 1, Math.ceil(((y + ry) * TH) / STEP));
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const dx = ((gx * STEP) / TW - x) / rx;
        const dy = ((gy * STEP) / TH - y - dx * rx * 0.24) / ry;
        const d = Math.hypot(dx, dy) + (hash2(gx, gy, 31) - 0.5) * 0.22;
        if (d < 1) shadeG[gy * gw + gx] = Math.max(shadeG[gy * gw + gx]!, k * Math.min(1, (1 - d) * 4));
      }
    }
  };
  for (const o of map.data.objects) {
    if (o.type === 'tree') {
      if (o.kind === 'charred') {
        cast(o.x + 0.2, o.y + 0.1, 0.9, 0.4, 0.5);
        cast(o.x + 1.6, o.y + 0.6, 1.7, 0.2, 0.34);
        continue;
      }
      const size = o.kind === 'pine' ? 0.8 : 1;
      cast(o.x + 0.2, o.y + 0.1, 1.5, 0.9, 0.6);
      cast(o.x + 1.3, o.y + 0.5, 1.5, 0.3, 0.5);
      cast(o.x + 3.1 * size, o.y + 1.05, 2.1 * size, 1.15 * size, 0.55);
    } else if (o.type === 'bush') cast(o.x + 0.7, o.y + 0.3, 1.5, 0.6, 0.55);
    else if (SHADE[o.type]) cast(o.x + SHADE[o.type]! * 0.8, o.y + 0.35, SHADE[o.type]! * 1.5, SHADE[o.type]! * 0.5, 0.5);
  }
  // `k` (0 to 1) decides close calls, so one kind of grass thins out slowly into the next
  const kindAt = (x: number, y: number, k: number): string => (at(moodG, x, y) > 0.05 + k * 0.9 ? 'rose' : at(goldG, x, y) > 0.47 + k * 0.16 ? 'gold' : 'green');
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x;
      const r = at(roadG, x, y);
      const w = at(pondG, x, y);
      const t = at(toneG, x, y);
      const m = at(moodG, x, y);
      road[i] = Math.min(r, (w - 1) * 5);
      tone[i] = t;
      const grain = hash2(x, y, 21);
      let c: number;
      if (w < 1.05 && r < 0.45 && plan.rivers) {
        // A bridge of planks, with a rail on both sides
        const board = Math.floor(x / 6);
        const edge = r > 0.22;
        c = edge ? (grain > 0.4 ? 0x3a2620 : 0x5a3c2c) : dim(mix(0x8a6448, 0x6a4a38, hash2(board, 3, seed)), x % 6 === 0 ? 0.5 : 0.84 + hash2(x, y >> 2, seed) * 0.26);
      } else if (w < 1 && plan.rivers) {
        // Running water, grey with ash
        const run = Math.sin(y * 0.22 + clouds(x * 0.08, y * 0.03, 4, 2) * 9);
        c = mix(0x2c3850, 0x5a7090, 0.4 + run * 0.35);
        if (hash2(x, y >> 2, 6) > 0.95) c = 0xb8c8d8;
        c = mix(0x141a28, c, Math.min(1, (1 - w) * 9));
      } else if (w < 1) {
        // Still water that holds the evening sky
        const k = (y / p.h) * 9 + clouds(x * 0.05, y * 0.3, 4, 2) * 1.6;
        c = mix(0x3a3f8a, 0xa58ade, 0.5 + 0.5 * Math.sin(k * 2.1));
        if (hash2(x >> 3, y, 6) > 0.93) c = 0xd9ccff;
        c = mix(0x1c1a48, c, Math.min(1, (1 - w) * 5));
      } else if (w < 1.07) c = grain > 0.5 ? 0x4c4166 : 0x6e6188;
      else if (r < 0) {
        const rut = Math.abs(((r + 9) % 0.8) - 0.4) < 0.1 && t > 0.45;
        // After the Legion the road is ash and mud
        c = plan.burnt ? mix(mix(0x7a6858, 0x6a5e58, m), 0x3a302e, 0.2 + (0.6 - t) * 0.9) : mix(mix(0x7a4a3c, 0x8e4468, m), 0x4c2c3c, 0.25 + (0.6 - t) * 0.9);
        if (rut) c = dim(c, 0.82);
        if (grain > 0.965) c = mix(c, 0xd8b8b0, 0.6);
        else if (grain < 0.05) c = dim(c, 0.78);
        if (r > -0.12) c = dim(c, 0.72);
      } else if (cropG && at(cropG, x, y) > 0) {
        // Furrows. Half of the field is black.
        const row = (y + Math.round(Math.sin(x * 0.02) * 2)) % 7;
        const black = at(goldG, x, y) > 0.5;
        c = dim(mix(black ? 0x2e2426 : 0x5c4434, black ? 0x443436 : 0x86664a, t), row < 2 ? 0.62 : row > 5 ? 1.18 : 1);
        if (grain > 0.97) c = black ? 0x8a3a20 : 0xc8a868;
      } else {
        const g = G[kindAt(x, y, hash2(x >> 1, y >> 1, 5))]!;
        c = mix(g[1]!, g[2]!, t);
        if (grain > 0.8) c = g[2]!;
        else if (grain < 0.2) c = g[0]!;
      }
      const s = at(shadeG, x, y);
      if (s > 0) c = mix(c, 0x121038, Math.min(0.62, s));
      dot(p, x, y, c);
    }
  }
  const deep = (c: number, s: number): number => mix(c, 0x121038, Math.min(0.62, s));
  // Blades of grass, from the far side to the near side, so they overlap the right way
  const rng = new Rng(seed + 1);
  for (let y = 2; y < p.h; y++) {
    const n = Math.floor(p.w / 9);
    for (let j = 0; j < n; j++) {
      const x = rng.int(0, p.w - 1);
      const i = y * p.w + x;
      if (road[i]! < rng.range(-0.12, 0.3)) continue;
      if (cropG && at(cropG, x, y) > 0) continue;
      const g = G[kindAt(x, y, rng.next())]!;
      const tall = 2 + Math.floor((tone[i]! + rng.next()) * 3.4);
      const s = at(shadeG, x, y);
      for (let k = 0; k < tall; k++) {
        let c = g[Math.min(k === tall - 1 && x % 5 === 0 ? 4 : 3, 1 + Math.floor((k / tall) * 3 + tone[i]! * 0.7))]!;
        if (s > 0) c = deep(c, s);
        dot(p, x + (k === tall - 1 && x % 3 === 0 ? 1 : 0), y - k, c);
      }
    }
  }
  // Flowers in drifts, and petals fallen under the rose trees
  const COLOURS = [0xf8f2ff, 0xc9a2ff, 0xff9ccc, 0xffd27a, 0xff6a6a];
  for (let k = 0; k < (plan.burnt ? 0 : p.w * p.h * 0.013); k++) {
    const x = rng.int(0, p.w - 1);
    const y = rng.int(4, p.h - 2);
    const i = y * p.w + x;
    if (road[i]! < 0.15) continue;
    const patch = clouds((x / TW) * 0.4, (y / TH) * 0.4, seed + 30, 2);
    if (patch < 0.55) continue;
    const c = COLOURS[Math.floor(clouds((x / TW) * 0.25, (y / TH) * 0.25, seed + 33, 2) * 9) % 5]!;
    const s = 1 - at(shadeG, x, y) * 0.6;
    dot(p, x, y, dim(c, s));
    dot(p, x, y + 1, dim(c, s * 0.62));
    if (k % 3 === 0) dot(p, x + 1, y, dim(c, s * 0.86));
  }
  for (const o of map.data.objects) {
    if (o.type !== 'tree' || o.kind === 'pine' || o.kind === 'green' || o.kind === 'charred') continue;
    const ramp = LEAVES[String(o.kind)]!;
    for (let k = 0; k < 34; k++) {
      const a = rng.range(0, 6.28);
      const d = Math.sqrt(rng.next()) * 3;
      const x = Math.round((o.x + Math.cos(a) * d) * TW);
      const y = Math.round((o.y + Math.sin(a) * d) * TH);
      dot(p, x, y, ramp[rng.int(3, 5)]!);
      if (k % 2) dot(p, x + 1, y, ramp[2]!);
    }
  }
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
