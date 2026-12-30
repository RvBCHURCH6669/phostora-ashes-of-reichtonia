import { hash2, Rng } from '../core/rng';
import type { GameMap } from '../world/map';
import { mood, pondEdge, roadEdge } from '../world/grow';
import type { Picture } from './bake';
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
  pine: [0x0b1c26, 0x11303a, 0x1b484c, 0x2b645c, 0x45846e, 0x6fa688, 0xa6cda6],
};
const BARK = [0x1c0f1e, 0x38202c, 0x563440, 0x7a4d50, 0xa06f64];
const GRASS: Record<string, readonly number[]> = {
  green: [0x1d3a2c, 0x33603a, 0x55884a, 0x86b25c, 0xc0d97e],
  gold: [0x3e3420, 0x6e5a2c, 0xa2853a, 0xd0b154, 0xf0dc8a],
  rose: [0x173a40, 0x28605c, 0x47887a, 0x78b096, 0xb4d8b8],
};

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

/** A clump of leaves: many round puffs, lit from the upper left, with ragged edges. */
function foliage(p: Picture, puffs: Puff[], ramp: readonly number[], seed: number): void {
  const top = Math.min(...puffs.map((q) => q.y - q.r));
  const low = Math.max(...puffs.map((q) => q.y + q.r));
  for (const q of [...puffs].sort((a, b) => a.y - b.y)) {
    for (let y = Math.floor(q.y - q.r - 1); y <= q.y + q.r + 1; y++) {
      for (let x = Math.floor(q.x - q.r - 1); x <= q.x + q.r + 1; x++) {
        const nx = (x - q.x) / q.r;
        const ny = (y - q.y) / (q.r * 0.86);
        const d = Math.hypot(nx, ny);
        const leaf = hash2(x >> 1, y >> 1, seed);
        if (d + (leaf - 0.5) * 0.34 > 0.98) continue;
        const height = 1 - (y - top) / (low - top);
        let v = 0.36 - nx * 0.2 - ny * 0.34 + (height - 0.5) * 0.3 + (leaf - 0.5) * 0.3;
        if (hash2(x, y, seed + 3) > 0.9) v += 0.16;
        if (d > 0.82 && ny > 0) v -= 0.14;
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
  const ramp = LEAVES[kind]!;
  if (kind === 'pine') return pine(ramp, rng, look);
  const size = [1, 1.22, 0.86][look]!;
  const p = plant(Math.round(78 * size), Math.round(84 * size));
  const tall = Math.round(27 * size);
  trunk(p, tall + 8, 3.4 * size, look);
  const cy = p.oy - tall - 15 * size;
  const puffs: Puff[] = [];
  // A flat, spreading crown made of layered puffs
  const n = 15;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const k = i % 3 === 0 ? 0.45 : 1;
    puffs.push({ x: p.ox + Math.cos(a) * 23 * size * k, y: cy + Math.sin(a) * 11.5 * size * k + rng.range(-2, 2), r: rng.range(7.5, 11.5) * size });
  }
  puffs.push({ x: p.ox - 3, y: cy - 8 * size, r: 13 * size }, { x: p.ox + 5, y: cy + 3, r: 12 * size });
  foliage(p, puffs, ramp, look * 7 + kind.length);
  outline(p, dim(ramp[0]!, 0.55));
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

/** One tuft of tall grass, drawn in front of or behind whoever walks past. */
export function tuft(kind: string, look: number): Plant {
  const p = plant(20, 17);
  const ramp = GRASS[kind]!;
  const rng = new Rng(look * 31 + kind.length);
  for (let i = 0; i < 15; i++) {
    const x0 = p.ox + rng.range(-7, 7);
    const tall = rng.range(6, 13) * (1 - Math.abs(x0 - p.ox) / 16);
    const lean = (x0 - p.ox) * 0.07 + rng.range(-0.15, 0.15);
    for (let y = 0; y < tall; y++) dot(p, Math.round(x0 + lean * y * (y / tall)), p.oy - y, ramp[Math.min(4, 1 + Math.floor((y / tall) * 3.6))]!);
  }
  // Some carry flowers
  if (look % 2 === 1) {
    const c = kind === 'rose' ? 0xff8fc4 : kind === 'gold' ? 0xb48cff : 0xf6f0ff;
    for (let i = 0; i < 5; i++) {
      const x = p.ox + rng.int(-6, 6);
      const y = p.oy - rng.int(6, 11);
      dot(p, x, y, c);
      dot(p, x, y + 1, dim(c, 0.75));
      dot(p, x + 1, y, mix(c, 0xffffff, 0.5));
    }
  }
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
  const goldG = grid((x, y) => clouds(x * 0.13 + 3, y * 0.15, seed + 12, 2));
  const shadeG = grid((x, y) => {
    let k = 0;
    for (const o of map.data.objects) {
      if (o.type !== 'tree' && o.type !== 'bush') continue;
      const r = o.type === 'tree' ? 2.1 : 1.2;
      const d = Math.hypot((x - o.x - 0.5) / r, (y - o.y - 0.15) / (r * 0.75));
      if (d < 1) k = Math.max(k, 1 - d);
    }
    return k;
  });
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
      if (w < 1) {
        // Still water that holds the evening sky
        const k = (y / p.h) * 9 + clouds(x * 0.05, y * 0.3, 4, 2) * 1.6;
        c = mix(0x3a3f8a, 0xa58ade, 0.5 + 0.5 * Math.sin(k * 2.1));
        if (hash2(x >> 3, y, 6) > 0.93) c = 0xd9ccff;
        c = mix(0x1c1a48, c, Math.min(1, (1 - w) * 5));
      } else if (w < 1.07) c = grain > 0.5 ? 0x4c4166 : 0x6e6188;
      else if (r < 0) {
        const rut = Math.abs(((r + 9) % 0.8) - 0.4) < 0.1 && t > 0.45;
        c = mix(mix(0x7a4a3c, 0x8e4468, m), 0x4c2c3c, 0.25 + (0.6 - t) * 0.9);
        if (rut) c = dim(c, 0.82);
        if (grain > 0.965) c = mix(c, 0xd8b8b0, 0.6);
        else if (grain < 0.05) c = dim(c, 0.78);
        if (r > -0.12) c = dim(c, 0.72);
      } else {
        const g = GRASS[kindAt(x, y, hash2(x >> 1, y >> 1, 5))]!;
        c = mix(g[1]!, g[2]!, t);
        if (grain > 0.8) c = g[2]!;
        else if (grain < 0.2) c = g[0]!;
      }
      const s = at(shadeG, x, y);
      if (s > 0) c = mix(c, 0x150c2c, Math.min(0.62, s * 1.1));
      dot(p, x, y, c);
    }
  }
  // Blades of grass, from the far side to the near side, so they overlap the right way
  const rng = new Rng(seed + 1);
  for (let y = 2; y < p.h; y++) {
    const n = Math.floor(p.w / 9);
    for (let j = 0; j < n; j++) {
      const x = rng.int(0, p.w - 1);
      const i = y * p.w + x;
      if (road[i]! < rng.range(-0.12, 0.3)) continue;
      const g = GRASS[kindAt(x, y, rng.next())]!;
      const tall = 2 + Math.floor((tone[i]! + rng.next()) * 2.6);
      const s = at(shadeG, x, y);
      for (let k = 0; k < tall; k++) {
        let c = g[Math.min(4, 1 + Math.floor((k / tall) * 3 + tone[i]! * 0.9))]!;
        if (s > 0) c = mix(c, 0x150c2c, Math.min(0.6, s));
        dot(p, x + (k === tall - 1 && x % 3 === 0 ? 1 : 0), y - k, c);
      }
    }
  }
  // Flowers in drifts, and petals fallen under the rose trees
  const COLOURS = [0xf8f2ff, 0xc9a2ff, 0xff9ccc, 0xffd27a, 0xff6a6a];
  for (let k = 0; k < p.w * p.h * 0.013; k++) {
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
    if (o.type !== 'tree' || o.kind === 'pine' || o.kind === 'green') continue;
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
