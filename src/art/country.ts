import { hash2 } from '../core/rng';
import { fieldAt, fieldEdge, hillAt, isFord, mood, pavedEdge, pondEdge, roadEdge, wornEdge, type GrowPlan } from '../world/grow';
import type { MapData, MapObject } from '../world/map';
import { building, type BuildingPicture, type BuildingPlan } from './buildings';
import { dim, mix } from './colour';
import { clouds } from './noise';
import { TH, TW } from './tiles';
import { BURNT, GRASS, LEAVES, SHADE, tree, type Plant } from './wilds';

// The ground of open country, painted piece by piece by the background workers: meadows, roads, fields, hills, rivers and
// the shade under the trees. Every pixel only depends on where it is, so the pieces fit together without a seam.

/** One piece of the country. `wet` is the water in it: its colours, and in the fourth number how deep it is. */
export interface Country {
  px: Uint8ClampedArray;
  wet: Uint8Array | null;
}

const STEP = 4;
const houses = new Map<string, BuildingPicture>();
const trees = new Map<string, Plant>();
const styleOf = (o: MapObject): BuildingPlan => ({ style: o.style as BuildingPlan['style'], w: Math.round(Number(o.w) * 16) / 16, d: Number(o.d), h: Math.round(Number(o.h) * 16) / 16, look: Number(o.look ?? 0), burn: Number(o.burn ?? 0) });

export function paintCountry(map: MapData, x0: number, y0: number, w: number, h: number): Country {
  const plan = map.grow!;
  const { seed } = plan;
  const px = new Uint8ClampedArray(w * h * 4);
  const put = (x: number, y: number, c: number): void => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    px[i] = c >> 16;
    px[i + 1] = (c >> 8) & 255;
    px[i + 2] = c & 255;
    px[i + 3] = 255;
  };
  // ---- The slow shapes, on a coarse grid that begins at the same places in every piece
  const gx = Math.floor(x0 / STEP);
  const gy = Math.floor(y0 / STEP);
  const gw = Math.ceil(w / STEP) + 3;
  const gh = Math.ceil((h + 14) / STEP) + 3;
  const grid = (f: (x: number, y: number) => number): Float32Array => {
    const g = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) g[y * gw + x] = f(((gx + x) * STEP) / TW, ((gy + y) * STEP) / TH);
    return g;
  };
  const at = (g: Float32Array, x: number, y: number): number => {
    const fx = (x0 + x) / STEP - gx;
    const fy = (y0 + y) / STEP - gy;
    const [cx, cy] = [Math.floor(fx), Math.floor(fy)];
    const i = cy * gw + cx;
    const [u, v] = [fx - cx, fy - cy];
    return (g[i]! * (1 - u) + g[i + 1]! * u) * (1 - v) + (g[i + gw]! * (1 - u) + g[i + gw + 1]! * u) * v;
  };
  const rose = plan.rose ?? 1;
  const roadG = grid((x, y) => roadEdge(plan, x, y) + (clouds(x * 0.9, y * 0.9, seed + 2, 2) - 0.5) * 0.9);
  const pondG = grid((x, y) => pondEdge(plan, x, y) + (clouds(x * 0.8, y * 0.8, seed + 3, 2) - 0.5) * 0.12);
  const moodG = grid((x, y) => mood(x, y, seed) * rose);
  const toneG = grid((x, y) => clouds(x * 0.35, y * 0.4, seed + 8, 3));
  const goldG = grid((x, y) => clouds(x * 0.13 + 3, y * 0.15, seed + 12, 2));
  const cropG = plan.fields ? grid((x, y) => fieldEdge(plan, x, y) + (clouds(x * 0.7, y * 0.7, seed + 4, 2) - 0.5) * 1.1) : null;
  const streets = plan.roads.some((r) => r.paved) || plan.worn?.some((q) => q.paved);
  const paveG = streets ? grid((x, y) => pavedEdge(plan, x, y) + (clouds(x * 1.3, y * 1.3, seed + 6, 2) - 0.5) * 0.7) : null;
  const wornG = plan.worn ? grid((x, y) => wornEdge(plan, x, y) + (clouds(x * 0.6, y * 0.6, seed + 7, 2) - 0.5) * 1.8) : null;
  const hillG = plan.hills ? grid((x, y) => hillAt(plan, x, y) + (clouds(x * 0.16, y * 0.2, seed + 9, 3) - 0.5) * 0.5) : null;
  // ---- Shade. Everything that stands here throws a long shadow to the lower right
  const shadeG = new Float32Array(gw * gh);
  const cast = (x: number, y: number, rx: number, ry: number, k: number): void => {
    const a0 = Math.max(0, Math.floor(((x - rx) * TW) / STEP - gx));
    const a1 = Math.min(gw - 1, Math.ceil(((x + rx) * TW) / STEP - gx));
    const b0 = Math.max(0, Math.floor(((y - ry) * TH) / STEP - gy));
    const b1 = Math.min(gh - 1, Math.ceil(((y + ry) * TH) / STEP - gy));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const dx = (((gx + a) * STEP) / TW - x) / rx;
      const dy = (((gy + b) * STEP) / TH - y - dx * rx * 0.24) / ry;
      const d = Math.hypot(dx, dy) + (hash2(gx + a, gy + b, 31) - 0.5) * 0.22;
      if (d < 1) shadeG[b * gw + a] = Math.max(shadeG[b * gw + a]!, k * Math.min(1, (1 - d) * 4));
    }
  };
  const [mx0, my0, mx1, my1] = [x0 / TW - 9, y0 / TH - 9, (x0 + w) / TW + 9, (y0 + h) / TH + 12];
  const close = map.objects.filter((o) => o.x > mx0 - Number(o.w ?? 0) && o.x < mx1 && o.y > my0 && o.y < my1);
  for (const o of close) {
    if (o.type === 'tree') {
      if (o.kind === 'charred') {
        cast(o.x + 0.2, o.y + 0.1, 0.9, 0.4, 0.5);
        cast(o.x + 1.6, o.y + 0.6, 1.7, 0.2, 0.34);
        continue;
      }
      const size = o.kind === 'pine' || o.kind === 'apple' ? 0.8 : 1;
      cast(o.x + 0.2, o.y + 0.1, 1.5, 0.9, 0.6);
      cast(o.x + 1.3, o.y + 0.5, 1.5, 0.3, 0.5);
      cast(o.x + 3.1 * size, o.y + 1.05, 2.1 * size, 1.15 * size, 0.55);
    } else if (o.type === 'bush') cast(o.x + 0.7, o.y + 0.3, 1.5, 0.6, 0.55);
    else if (o.type === 'building' || o.type === 'tower') {
      // A house: dark at its foot, and a broad shadow beside it
      const [ow, od, oh] = [Number(o.w), Number(o.d ?? o.w), Number(o.h)];
      cast(o.x + ow / 2, o.y + 0.1, ow * 0.62, 0.8, 0.62);
      cast(o.x + ow + oh * 0.3, o.y - od * 0.25, oh * 0.62, od * 0.56, 0.58);
    } else if (SHADE[o.type]) cast(o.x + SHADE[o.type]! * 0.8, o.y + 0.35, SHADE[o.type]! * 1.5, SHADE[o.type]! * 0.5, 0.5);
  }
  const G = plan.burnt ? BURNT : GRASS;
  // `k` (0 to 1) decides close calls, so one kind of grass thins out slowly into the next
  const kindAt = (x: number, y: number, k: number): string => (at(moodG, x, y) > 0.05 + k * 0.9 ? 'rose' : at(goldG, x, y) > 0.47 + (1 - rose) * 0.08 + k * 0.16 ? 'gold' : 'green');
  const bare = new Uint8Array(w * h);
  let wet: Uint8Array | null = null;
  const stony = (x: number, y: number): boolean => !!plan.stone?.some((s) => Math.hypot(x - s.x, y - s.y) < s.r);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = [x0 + x, y0 + y];
    const [mx, my] = [X / TW, Y / TH];
    const r = at(roadG, x, y);
    const q = at(pondG, x, y);
    const t = at(toneG, x, y);
    const m = at(moodG, x, y);
    const grain = hash2(X, Y, 21);
    const worn = wornG ? at(wornG, x, y) : 9;
    const paved = paveG ? at(paveG, x, y) : 9;
    const crop = cropG ? at(cropG, x, y) : -9;
    let c: number;
    let free = false;
    if (q < 1.05 && roadEdge(plan, mx, my) < 0.3 && plan.rivers && r < 0.7) {
      c = stony(mx, my) ? cobbles(X, Y, seed, roadEdge(plan, mx, my) > -0.5 ? 0xb0a490 : 0xa89c8c) : plank(X, Y, roadEdge(plan, mx, my), seed, grain);
    } else if (q < 1) {
      wet ??= new Uint8Array(w * h * 4);
      const depth = Math.max(0, Math.min(1, isFord(plan, mx, my) ? (1 - q) * 0.32 : (1 - q) * 1.12));
      c = water(plan, X, Y, depth, grain);
      wet.set([c >> 16, (c >> 8) & 255, c & 255, 60 + Math.round(depth * 195)], (y * w + x) * 4);
    } else if (q < (plan.fords ? 1.16 : 1.07)) {
      // The bank: wet mud, then pebbles, then sand
      const k = (q - 1) / (plan.fords ? 0.16 : 0.07);
      const pebble = clouds(X * 0.4, Y * 0.5, seed + 18, 2) > 0.6 - k * 0.1;
      c = plan.fords ? (pebble ? dim(0xa89c90, 0.7 + grain * 0.4) : mix(plan.burnt ? 0x3a302c : 0x5a4a38, plan.burnt ? 0x5a4c40 : 0xa08a60, k + (grain - 0.5) * 0.2)) : grain > 0.5 ? 0x4c4166 : 0x6e6188;
      if (k < 0.24) c = dim(c, 0.72);
    } else if (paved < 0) {
      c = cobbles(X, Y, seed, plan.burnt ? 0x7a7068 : 0xa89c8a);
      if (paved > -0.16) c = dim(c, 0.78);
      if (!plan.burnt && t > 0.6 && grain > 0.84) c = 0x6a8a44;
    } else if (r < 0) {
      const rut = Math.abs(((r + 9) % 0.8) - 0.4) < 0.1 && t > 0.45;
      // After the Legion the road is ash and mud. In the valley it is pale and dry
      const dry = rose < 0.5;
      c = plan.burnt ? mix(mix(0x7a6858, 0x6a5e58, m), 0x3a302e, 0.2 + (0.6 - t) * 0.9) : dry ? mix(0xb89a6c, 0x7a5c3c, 0.2 + (0.62 - t) * 0.9) : mix(mix(0x7a4a3c, 0x8e4468, m), 0x4c2c3c, 0.25 + (0.6 - t) * 0.9);
      if (rut) c = dim(c, 0.82);
      if (grain > 0.965) c = mix(c, 0xd8b8b0, 0.6);
      else if (grain < 0.05) c = dim(c, 0.78);
      if (r > -0.12) c = dim(c, 0.72);
    } else if (crop > 0) c = soil(plan, mx, my, X, Y, t, at(goldG, x, y), grain);
    else if (worn < 0) {
      c = plan.burnt ? mix(0x5a4c44, 0x342a2a, 0.3 + (0.6 - t)) : mix(0xb09468, 0x7c6244, 0.3 + (0.6 - t) * 0.9);
      if (grain > 0.95) c = mix(c, 0xe0ccac, 0.5);
      else if (grain < 0.06) c = dim(c, 0.8);
      // Blades of grass come back at the edges
      if (worn > -0.7 && hash2(X >> 1, Y >> 1, 17) > 0.5 - worn * 0.7) c = G.green![1 + (X & 1)]!;
    } else {
      const g = G[kindAt(x, y, hash2(X >> 1, Y >> 1, 5))]!;
      c = mix(g[1]!, g[2]!, t);
      if (grain > 0.8) c = g[2]!;
      else if (grain < 0.2) c = g[0]!;
      free = true;
    }
    if (hillG && q > 1.1) {
      // Light on the slope that looks to the upper left
      const slope = (at(hillG, x + 7, y + 6) - at(hillG, x, y)) * 2.6;
      if (Math.abs(slope) > 0.02) c = slope > 0 ? mix(c, 0xfff0b8, Math.min(0.26, slope * 0.5)) : dim(c, Math.max(0.62, 1 + slope * 0.8));
    }
    if (!free) bare[y * w + x] = 1;
    const s = q < 1 ? 0 : at(shadeG, x, y);
    if (s > 0) c = mix(c, 0x121038, Math.min(0.62, s));
    put(x, y, c);
  }
  if (wet) mirror(map, wet, x0, y0, w, h);
  // ---- Blades of grass, from the far side to the near side, so they overlap the right way
  const deep = (c: number, s: number): number => (s > 0 ? mix(c, 0x121038, Math.min(0.62, s)) : c);
  const cell = 9;
  for (let y = 0; y < h + 9; y++) {
    const Y = y0 + y;
    for (let j = Math.floor((x0 - 2) / cell); j <= (x0 + w + 2) / cell; j++) {
      const X = j * cell + Math.floor(hash2(j, Y, 41) * cell);
      const x = X - x0;
      const [bx, by] = [Math.max(0, Math.min(w - 1, x)), Math.min(h - 1, y)];
      // Below the edge of this piece the neighbour's rules are asked instead
      if (y < h ? bare[by * w + bx] && hash2(X, Y, 43) > 0.02 : at(roadG, bx, y) < 0 || at(pondG, bx, y) < 1.1 || (cropG && at(cropG, bx, y) > 0) || (wornG && at(wornG, bx, y) < 0) || (paveG && at(paveG, bx, y) < 0)) continue;
      if (at(roadG, bx, y) < hash2(X, Y, 44) * 0.4 - 0.1) continue;
      const g = G[kindAt(bx, y, hash2(X, Y, 45))]!;
      const tone = at(toneG, bx, y);
      const tall = 2 + Math.floor((tone + hash2(X, Y, 46)) * 3.4);
      const s = at(shadeG, bx, y);
      for (let k = 0; k < tall; k++) {
        const c = g[Math.min(k === tall - 1 && X % 5 === 0 ? 4 : 3, 1 + Math.floor((k / tall) * 3 + tone * 0.7))]!;
        put(x + (k === tall - 1 && X % 3 === 0 ? 1 : 0), y - k, deep(c, s));
      }
    }
  }
  // ---- Flowers in drifts, and petals fallen under the trees that lose them
  if (!plan.burnt) {
    const COLOURS = rose < 0.5 ? [0xf8f2ff, 0xffe06a, 0xf0f0ff, 0xf07a8a, 0xb0b8ff] : [0xf8f2ff, 0xc9a2ff, 0xff9ccc, 0xffd27a, 0xff6a6a];
    for (let Y = y0 - 2; Y < y0 + h + 2; Y += 3) for (let X = Math.floor((x0 - 2) / 5) * 5; X < x0 + w + 2; X += 5) {
      if (hash2(X, Y, 51) > 0.22) continue;
      const [fx, fy] = [X + Math.floor(hash2(X, Y, 52) * 5) - x0, Y + Math.floor(hash2(X, Y, 53) * 3) - y0];
      if (fx < 0 || fy < 0 || fx >= w || fy >= h || bare[fy * w + fx]) continue;
      if (clouds((X / TW) * 0.4, (Y / TH) * 0.4, seed + 30, 2) < 0.55) continue;
      const c = COLOURS[Math.floor(clouds((X / TW) * 0.25, (Y / TH) * 0.25, seed + 33, 2) * 9) % 5]!;
      const s = 1 - at(shadeG, fx, fy) * 0.6;
      put(fx, fy, dim(c, s));
      put(fx, fy + 1, dim(c, s * 0.62));
      if (X % 3 === 0) put(fx + 1, fy, dim(c, s * 0.86));
    }
    for (const o of close) {
      if (o.type !== 'tree' || !['rose', 'crimson', 'amber', 'blossom'].includes(String(o.kind))) continue;
      const ramp = LEAVES[String(o.kind)]!;
      for (let k = 0; k < 34; k++) {
        const a = hash2(k, Math.round(o.x * 16), 61) * 6.283;
        const d = Math.sqrt(hash2(k, Math.round(o.y * 12), 62)) * 3;
        const [fx, fy] = [Math.round((o.x + Math.cos(a) * d) * TW) - x0, Math.round((o.y + Math.sin(a) * d) * TH) - y0];
        put(fx, fy, ramp[3 + (k % 3)]!);
        if (k % 2) put(fx + 1, fy, ramp[2]!);
      }
    }
  }
  return { px, wet };
}

/** Stones laid by hand, each a little different, with grass and sand between them. */
function cobbles(X: number, Y: number, seed: number, colour: number): number {
  const [cw, ch] = [7, 5];
  const row = Math.floor(Y / ch);
  const x = X + (row & 1) * 3.5 + hash2(row, 3, seed) * 3;
  const col = Math.floor(x / cw);
  const [ix, iy] = [x - col * cw, Y - row * ch];
  const r = hash2(col, row, seed + 1);
  const off = Math.hypot((ix - cw / 2) / (cw / 2), (iy - ch / 2) / (ch / 2));
  if (off > 1.02 + r * 0.14) return dim(colour, 0.5 + hash2(X, Y, 3) * 0.16);
  return dim(mix(colour, r > 0.8 ? 0x8a7a70 : r < 0.2 ? 0x8c94a4 : colour, 0.5), 0.8 + r * 0.26 + (iy < 1.6 ? 0.12 : iy > 3.4 ? -0.12 : 0) + (hash2(X, Y, 4) - 0.5) * 0.08);
}
function plank(X: number, Y: number, r: number, seed: number, grain: number): number {
  const board = Math.floor(X / 6);
  if (r > 0.12) return grain > 0.4 ? 0x3a2620 : 0x5a3c2c;
  return dim(mix(0x9a7450, 0x7a5a40, hash2(board, 3, seed)), X % 6 === 0 ? 0.5 : 0.84 + hash2(X, Y >> 2, seed) * 0.26);
}
/** Ploughed land, stubble, or the bare earth under standing corn. After the war half of it is black. */
function soil(plan: GrowPlan, mx: number, my: number, X: number, Y: number, t: number, gold: number, grain: number): number {
  const row = (Y + Math.round(Math.sin(X * 0.02) * 2)) % 7;
  if (plan.burnt) {
    const black = gold > 0.5;
    const c = dim(mix(black ? 0x2e2426 : 0x5c4434, black ? 0x443436 : 0x86664a, t), row < 2 ? 0.62 : row > 5 ? 1.18 : 1);
    return grain > 0.97 ? (black ? 0x8a3a20 : 0xc8a868) : c;
  }
  const crop = fieldAt(plan, mx, my)?.crop ?? 'plough';
  if (crop === 'wheat') return dim(mix(0x9a7634, 0xc49a48, t), (row < 2 ? 0.74 : 1) * (0.9 + grain * 0.2));
  if (crop === 'stubble') return row < 2 && grain > 0.3 ? 0xe0c878 : dim(mix(0xb08c50, 0xc8a868, t), 0.86 + grain * 0.2);
  if (crop === 'green') return row < 3 ? (grain > 0.25 ? [0x4c8238, 0x6aa04a, 0x8abc5c][Math.floor(grain * 2.99)]! : 0x35602c) : dim(0x7a5a3c, 0.84 + grain * 0.24);
  return dim(mix(0x7a563a, 0x9a7450, t), (row < 2 ? 0.66 : row > 5 ? 1.16 : 1) * (0.94 + grain * 0.12));
}
/** Water, clear at the edge and dark in the middle. What lies on the bottom shows where it is shallow. */
function water(plan: GrowPlan, X: number, Y: number, depth: number, grain: number): number {
  if (!plan.fords) {
    // The still pond of the old forest
    const k = Y * 0.02 + clouds(X * 0.05, Y * 0.3, 4, 2) * 1.6;
    const c = mix(0x3a3f8a, 0xa58ade, 0.5 + 0.5 * Math.sin(k * 2.1));
    return mix(0x1c1a48, c, Math.min(1, depth * 5));
  }
  const bed = clouds(X * 0.22, Y * 0.3, 8, 2);
  const stones = bed > 0.6 ? 0xa8a090 : bed > 0.48 ? 0x8a8468 : 0x74705a;
  const [clear, mid, deep] = plan.burnt ? [0x6a7078, 0x3e4a5c, 0x1e2634] : [0x84b8ac, 0x4488a0, 0x1c4a70];
  let c = depth < 0.4 ? mix(clear, mid, depth / 0.4) : mix(mid, deep, Math.min(1, (depth - 0.4) / 0.6));
  c = mix(c, dim(stones, 0.8 + grain * 0.3), Math.max(0, 0.62 - depth * 1.9));
  return dim(c, 0.95 + (clouds(X * 0.05, Y * 0.05, 9, 2) - 0.5) * 0.2);
}

/** What stands at the water also stands in it, upside down. */
function mirror(map: MapData, wet: Uint8Array, x0: number, y0: number, w: number, h: number): void {
  const plan = map.grow!;
  const things = map.objects.filter((o) => (o.type === 'building' || o.type === 'tree') && o.x * TW < x0 + w + 60 && (o.x + Number(o.w ?? 0)) * TW > x0 - 60 && o.y * TH < y0 + h + 4 && o.y * TH > y0 - 130).sort((a, b) => a.y - b.y);
  for (const o of things) {
    const cx = o.type === 'building' ? o.x + Number(o.w) / 2 : o.x;
    // Only what is close to the water below it
    let near = false;
    for (let d = 0.5; d < 7 && !near; d += 0.7) if (pondEdge(plan, cx, o.y + d) < 1) near = true;
    if (!near) continue;
    let pic: { w: number; h: number; px: Uint8ClampedArray; ox: number; oy: number };
    if (o.type === 'building') {
      const p = styleOf(o);
      const key = JSON.stringify(p);
      let b = houses.get(key);
      if (!b) houses.set(key, (b = building(p)));
      pic = b;
    } else {
      const key = `${String(o.kind)}/${Number(o.look)}`;
      let b = trees.get(key);
      if (!b) trees.set(key, (b = tree(String(o.kind), Number(o.look))));
      pic = b;
    }
    const [bx, by] = [Math.round(o.x * TW) - pic.ox - x0, Math.round(o.y * TH) - y0];
    const fire = o.type === 'building' && Number(o.burn) === 1;
    for (let j = 0; j < pic.oy; j++) {
      const y = by + Math.round(j * 0.86) + 1;
      if (y < 0 || y >= h) continue;
      const fade = 0.5 * (1 - (j / pic.oy) * 0.55) * (fire ? 1.25 : 1);
      for (let i = 0; i < pic.w; i++) {
        const x = bx + i;
        if (x < 0 || x >= w) continue;
        const q = (y * w + x) * 4;
        if (!wet[q + 3]) continue;
        const p = ((pic.oy - j) * pic.w + i) * 4;
        if (pic.px[p + 3]! < 200) continue;
        for (let k = 0; k < 3; k++) wet[q + k] = Math.round(wet[q + k]! * (1 - fade) + pic.px[p + k]! * 0.82 * fade);
      }
    }
  }
  // Fires by the water run over it in long red stripes
  for (const o of map.objects) {
    if ((o.type !== 'building' && o.type !== 'blaze') || (o.type === 'building' && Number(o.burn) !== 1)) continue;
    const [fx, fy] = [(o.x + Number(o.w ?? 0) / 2) * TW - x0, o.y * TH - y0];
    if (fx < -200 || fy < -200 || fx > w + 200 || fy > h + 200) continue;
    for (let y = Math.max(0, Math.floor(fy)); y < Math.min(h, fy + 150); y++) for (let x = Math.max(0, Math.floor(fx - 90)); x < Math.min(w, fx + 90); x++) {
      const q = (y * w + x) * 4;
      if (!wet[q + 3]) continue;
      const k = Math.max(0, 1 - Math.hypot((x - fx) / 90, (y - fy) / 150)) * (0.3 + 0.5 * (hash2(0, (y0 + y) >> 1, 7) > 0.5 ? 1 : 0.3));
      const c = [255, 122, 46];
      for (let n = 0; n < 3; n++) wet[q + n] = Math.min(255, Math.round(wet[q + n]! + (c[n]! - wet[q + n]! * 0.5) * k * 0.7));
    }
  }
}
