import { hash2 } from '../core/rng';
import { dim, mix } from './colour';
import { knotwork } from './knot';
import { clouds } from './noise';
import type { BuildingPicture, BuildingPlan } from './buildings';
import type { Site } from './buildings';

// Athanor, the first city of Aeriador: marble halls as in the oldest cities of the sea, and among them the tall
// gabled houses of the green country behind the coast. White stone, slate and blue. `burn: 3` is a house that was
// hit once and will be mended.

const MARBLE = 0xf2eef0;
const SLATE = 0x6c86b4;
const DEEP = 0x2c56b0;
const SILVER = [0x9aa8c8, 0xd8e0f0, 0xffffff];

const marble = (s: Site, seed = 3): ((x: number, y: number) => number) => (x, y) => {
  const row = Math.floor(y / 11);
  const X = x + (row & 1 ? 12 : 0);
  if (X % 24 === 0 || y % 11 === 0) return dim(MARBLE, 0.82);
  // Thin grey veins
  const v = Math.abs(clouds(x * 0.05, y * 0.07, s.plan.look + seed, 3) - 0.5);
  return dim(v < 0.018 ? 0xc8c4d4 : MARBLE, 0.93 + hash2(Math.floor(X / 24), row, seed) * 0.08);
};
/** The crescent moon and the dagger. */
export function crescent(put: (x: number, y: number, c: number) => void, cx: number, cy: number, r: number): void {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.hypot(x, y);
    if (d <= r && Math.hypot(x - r * 0.42, y) > r * 0.8) put(cx + x, cy + y, SILVER[x + y < 0 ? 2 : 1]!);
    // The blade stands in the open side of the moon, point down
    const dx = x - r * 0.3;
    if (Math.abs(dx) < 1 && y > -r * 0.8 && y < r * 0.72) put(cx + x, cy - y, SILVER[2]!);
    if (Math.abs(dx) < r * 0.28 && Math.abs(y + r * 0.36) < 0.9) put(cx + x, cy - y, SILVER[1]!);
  }
}

function slate(s: Site, colour: number, u: number, t: number, lit: number): number {
  const row = Math.floor(t / 4);
  const col = Math.floor((u + (row & 1) * 3) / 6);
  const r = hash2(col, row, s.plan.look + 8);
  const iu = (((u + (row & 1) * 3) % 6) + 6) % 6;
  const it = ((t % 4) + 4) % 4;
  return dim(mix(colour, 0x9ab0d8, r * 0.35), lit * (0.88 + r * 0.16) * (it < 1 ? 0.7 : it > 2.6 ? 1.1 : 1) * (iu < 1 ? 0.86 : 1));
}

/** A tall window with a pointed top, blue glass and thin bars. */
function lancet(s: Site, x: number, y: number, w: number, h: number): void {
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const top = h - Math.abs(i + 0.5 - w / 2) * 1.3;
    if (j > top) continue;
    const edge = i < 0 || j < 0 || i >= w || j >= top - 1;
    s.put(x + i, y + j, edge ? 0xb8b4c4 : i === w >> 1 || j % 6 === 5 ? 0xdcd8e4 : mix(0x3a62b0, 0xa8d0f8, (j / h) * 0.7 + (i < w / 2 ? 0.15 : 0)));
  }
}
function door(s: Site, x: number, w: number, h: number): void {
  s.entry(x + w / 2, 0);
  for (let j = 0; j < h; j++) for (let i = -2; i < w + 2; i++) {
    const top = h - (w / 2 - Math.sqrt(Math.max(0, (w / 2 + 0.6) ** 2 - (i + 0.5 - w / 2) ** 2)));
    if (j > top + 2) continue;
    s.put(x + i, j, i < 0 || i >= w || j > top ? 0xc4c0d0 : i % 4 === 0 ? 0x1c3a78 : dim(DEEP, 0.85 + (j % 8 === 0 ? 0.3 : 0)));
  }
  s.put(x + w - 4, Math.round(h * 0.45), 0xf0d080);
}
/** A column with flutes, from y0 to y1. */
function column(s: Site, x: number, y0: number, y1: number, wide = 10): void {
  for (let y = y0; y < y1; y++) for (let k = 0; k < wide; k++) {
    const cap = y < y0 + 4 || y > y1 - 5;
    if (!cap && (k < 1 || k > wide - 2)) continue;
    const round = [0.66, 0.88, 1.05, 0.9, 1.04, 0.86, 0.96, 0.78, 0.68, 0.6][Math.floor((k / wide) * 10)]!;
    s.put(x + k, y, dim(MARBLE, cap ? 1 : round));
  }
}
/** Ivy and roses that climb a wall. */
function ivy(s: Site, x0: number, w: number, h: number): void {
  for (let x = 0; x < w; x++) {
    const top = h * (0.4 + clouds(x * 0.14, 2, s.plan.look, 2) * 0.7);
    for (let y = 0; y < top; y++) {
      const r = hash2(x0 + x, y, 4);
      if (r > 0.34 + (y / top) * 0.4) s.put(x0 + x, y, r > 0.965 ? 0xf4a0b0 : dim(0x4e8a4a, 0.7 + hash2(x, y >> 1, 9) * 0.5));
    }
  }
}

function gableRoof(s: Site, wide: number, wall: number, slope: number, deep: number, over: number, colour: number): void {
  const mid = wide / 2;
  const apex = wall + mid * slope;
  for (let x = -over; x < wide + over; x++) {
    const edge = apex - Math.abs(x + 0.5 - mid) * slope;
    for (let t = 0; t < deep; t++) {
      const up = (over + mid - Math.abs(x + 0.5 - mid)) * 1.2;
      s.put(x, edge + t, t > deep - 3 ? dim(colour, 0.6) : slate(s, colour, t, up, x + 0.5 < mid ? 1.12 : 0.82));
    }
  }
}

/** The gabled houses: white stone below and above, slate roofs, tall windows. */
export function manor(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const slope = 1.2;
  const deep = Math.round(s.plan.d * 12 * 0.92);
  gableRoof(s, wide, wall, slope, deep, 5, SLATE);
  const stone = marble(s);
  const apex = wall + (wide / 2) * slope;
  for (let x = 0; x < wide; x++) {
    const top = apex - Math.abs(x + 0.5 - wide / 2) * slope;
    for (let y = 0; y < top; y++) s.put(x, y, x < 5 || x > wide - 6 ? dim(0xdcd2c4, (Math.floor(y / 7) & 1 ? 0.92 : 1.02)) : stone(x, y));
    for (let t = 0; t < 4; t++) s.put(x, top - t, t === 3 ? 0xb4b0c0 : 0xfaf8fc);
  }
  // A carved band runs around the house between its floors
  s.box(0, Math.round(wall * 0.48) - 2, wide, 7, (x, y) => (y === 0 || y === 6 ? 0xffffff : knotwork(x, y - 1, 5, 0xe8eefc, DEEP)));
  const n = Math.max(2, Math.floor((wide - 8) / 24));
  const way = s.rng.int(0, n - 1);
  for (let i = 0; i < n; i++) {
    const x = Math.round((wide / n) * (i + 0.5));
    if (i === way) door(s, x - 7, 14, 25);
    else lancet(s, x - 4, 8, 9, 19);
    lancet(s, x - 4, Math.round(wall * 0.48) + 8, 9, 19);
    // Flower boxes
    for (let k = -6; k < 7; k++) s.put(x + k, Math.round(wall * 0.48) + 6 + (hash2(k, i, 2) > 0.5 ? 1 : 0), hash2(k, i, 5) > 0.5 ? 0xf07a90 : 0x4e8a4a);
  }
  if (wide > 60) {
    // A round window with the sign in it
    const [cx, cy] = [Math.round(wide / 2), Math.round(wall + 16)];
    for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) if (Math.hypot(x, y) < 12.4) s.put(cx + x, cy + y, Math.hypot(x, y) > 10.4 ? 0xc4c0d0 : dim(DEEP, 1 - y * 0.02));
  }
  if (wide > 60) crescent((x, y, c) => s.put(x, y, c), Math.round(wide / 2), Math.round(wall + 16), 8);
  if (s.plan.look % 2) ivy(s, 0, Math.round(wide * 0.3), wall * 0.8);
  s.box(Math.round(wide * 0.72), wall + deep - 4, 8, 20, (x, y) => dim(0xdcd6e0, y > 16 ? 1.05 : x < 2 ? 1 : 0.84));
  return mended(s, wide, wall + (wide / 2) * slope + deep * 0.5);
}

/** A hall with columns in front, and the sign of Aeriador in the gable. */
export function hall(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const slope = 0.4;
  const over = 8;
  const deep = Math.round(s.plan.d * 12 * 0.95);
  const great = s.plan.style === 'hall';
  gableRoof(s, wide, wall, slope, deep, over, SLATE);
  for (let k = 0; k < 5; k++) s.box(-over + k * 2, k * 4, wide + over * 2 - k * 4, 4, (x, y) => dim(MARBLE, y > 2 ? 1.02 : 0.76 + hash2(x >> 3, k, 3) * 0.08));
  const stone = marble(s, 9);
  s.box(3, 20, wide - 6, wall - 32, (x, y) => dim(stone(x, y), 0.72));
  const n = Math.max(4, Math.round(wide / (great ? 30 : 22)));
  for (let i = 0; i < n - 1; i++) {
    const x = Math.round(3 + ((wide - 14) / (n - 1)) * (i + 0.5));
    const mid = Math.abs(i - (n - 2) / 2) < 0.6;
    if (mid) {
      // Tall doors that stand open, with warm light behind them
      for (let y = 20; y < wall - 24; y++) for (let k = -3; k < 14; k++) s.put(x + k, y, k < -1 || k > 11 ? DEEP : mix(0xffe8b0, 0xc88a4a, (y - 20) / wall));
    } else lancet(s, x + 1, 28, 9, Math.round(wall * 0.42));
  }
  for (let i = 0; i < n; i++) column(s, Math.round(3 + ((wide - 17) / (n - 1)) * i), 20, wall - 12, great ? 12 : 10);
  s.box(-4, wall - 12, wide + 8, 12, (x, y) => (y < 2 || y > 9 ? dim(MARBLE, y > 9 ? 1.06 : 0.76) : great ? knotwork(x, y - 2, 8, 0xe8c060, DEEP) : knotwork(x, y - 2, 8, 0xe8eefc, DEEP)));
  const mid = wide / 2;
  for (let x = 0; x < wide; x++) {
    const top = wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let y = wall; y < top; y++) s.put(x, y, top - y < 5 ? dim(MARBLE, top - y > 3 ? 0.82 : 1.05) : y < wall + 2 ? dim(MARBLE, 0.72) : 0x3560b8);
  }
  crescent((x, y, c) => s.put(x, y, c), Math.round(mid), Math.round(wall + mid * slope * 0.42), great ? 16 : 9);
  // Banners between the columns
  if (great) for (const k of [0.2, 0.8]) {
    const x0 = Math.round(wide * k) - 9;
    for (let y = 0; y < 48; y++) for (let x = 0; x < 19; x++) if (y > 4 + Math.abs(x - 9) * 0.5) s.put(x0 + x, wall - 62 + y, x < 1 || x > 17 ? 0xd8e0f0 : dim(DEEP, 0.9 + Math.sin(x * 0.7) * 0.14));
    crescent((x, y, c) => s.put(x, y, c), x0 + 9, wall - 32, 6);
  }
  return mended(s, wide, wall + deep * 0.6);
}

/** An open walk of columns under a flat roof with a garden on it. */
export function stoa(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 12);
  s.box(-3, wall, wide + 6, deep, (x, y) => (y > deep - 4 || x < 4 || x > wide + 1 || y < 4 ? 0xf6f2f6 : (Math.floor(x / 12) + Math.floor(y / 12)) & 1 ? 0xdcd8e2 : 0xe8e4ec));
  for (let i = 0; i < wide / 9; i++) {
    const x = Math.round(8 + hash2(i, 2, s.plan.look) * (wide - 18));
    const y = wall + 7 + Math.round(hash2(i, 3, s.plan.look) * (deep - 18));
    for (let b = -4; b <= 4; b++) for (let a = -5; a <= 5; a++) if (Math.hypot(a / 5, b / 4) < 1) s.put(x + a, y + b, hash2(a + i, b, 6) > 0.86 ? 0xf08aa0 : dim(0x58964e, 0.75 + (b + 4) * 0.06 + hash2(a, b + i, 7) * 0.2));
  }
  s.box(0, 0, wide, 5, (_x, y) => dim(MARBLE, y > 3 ? 1.02 : 0.78));
  s.box(2, 5, wide - 4, wall - 15, (x, y) => mix(0x5a6488, 0x98a4c4, (y / wall) * 0.6 + (x % 26 < 13 ? 0.06 : 0)));
  const n = Math.max(3, Math.round(wide / 20));
  for (let i = 0; i < n; i++) column(s, Math.round(1 + ((wide - 12) / (n - 1)) * i), 5, wall - 10);
  s.box(-3, wall - 10, wide + 6, 10, (x, y) => (y < 2 || y > 7 ? dim(MARBLE, y > 7 ? 1.06 : 0.76) : knotwork(x, y - 2, 6, 0xe8eefc, DEEP)));
  return mended(s, wide, wall + deep * 0.5);
}

/** A white tower with a blue hood. */
export function spire(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const r = wide / 2;
  const stone = marble(s, 5);
  const bend = (k: number): number => Math.round(Math.sqrt(Math.max(0, 1 - k * k)) * r * 0.24);
  for (let y = 0; y < wall; y++) for (let x = 0; x < wide; x++) {
    const k = (x + 0.5 - r) / r;
    const light = 0.7 + 0.42 * Math.max(0, Math.cos((k + 0.4) * 1.3));
    const low = Math.round(r * 0.24) - bend(k);
    if (y >= low) s.put(x, y, dim(stone(Math.round(Math.asin(k) * r + 90), y - low), light));
  }
  for (const [u, v] of [[0.34, 0.24], [0.6, 0.44], [0.36, 0.66]] as const) lancet(s, Math.round(wide * u) - 3, Math.round(wall * v), 7, 17);
  // A gallery, and the hood above it
  for (let y = -3; y < 11; y++) for (let x = -5; x < wide + 5; x++) {
    const k = (x + 0.5 - r) / (r + 5);
    const low = Math.round(r * 0.24) - bend(k);
    if (Math.abs(k) < 1) s.put(x, wall - 6 + y + low, y > 7 ? 0xffffff : y > 0 && y < 7 ? knotwork(x, y - 1, 6, 0xe8eefc, DEEP) : dim(MARBLE, 0.9 + 0.2 * Math.max(0, Math.cos((k + 0.4) * 1.3)) - 0.1));
  }
  const tall = Math.round(r * 2.9);
  for (let y = 0; y < tall; y++) {
    const w = (r + 3) * (1 - y / tall) ** 0.86;
    for (let x = -w; x <= w; x++) s.put(r + x, wall + 5 + y + Math.round((1 - (x / (w || 1)) ** 2) * -2), slate(s, 0x4a70b8, x * 1.4 + 60, y, 0.72 + 0.46 * Math.max(0, Math.cos((x / (w || 1) + 0.4) * 1.3))));
  }
  for (let y = 0; y < 15; y++) s.put(r, wall + 4 + tall + y, 0xd8c070);
  for (let x = 0; x < 13; x++) for (let y = 0; y < 6 - x * 0.35; y++) s.put(r + 1 + x, wall + 14 + tall - y + Math.round(Math.sin(x * 0.7)), DEEP);
  return mended(s, wide, wall + tall * 0.4);
}

/** Soot, cracks and a few missing tiles, on a house that was hit once. */
function mended(s: Site, wide: number, high: number): BuildingPicture {
  const p = s.outline();
  if (s.plan.burn !== 3) return p;
  const cx = wide * (0.25 + hash2(s.plan.look, 1, 3) * 0.5);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = (y * p.w + x) * 4;
    if (!p.px[i + 3]) continue;
    const X = x - p.ox;
    const Y = p.oy - y;
    const d = Math.hypot((X - cx) / (wide * 0.3), (Y - high) / 34) + (clouds(X * 0.09, Y * 0.09, 5, 3) - 0.5) * 1.1;
    let k = d < 0.42 ? 0.24 : d < 0.8 ? 0.5 : d < 1.05 ? 0.78 : 1;
    // One long crack down the wall
    const line = cx + Math.sin(Y * 0.13) * 5 + Math.sin(Y * 0.41) * 2.4;
    if (Y < high * 0.72 && Y > 6 && Math.abs(X - line) < 0.8) k = Math.min(k, 0.5);
    if (k < 1) for (let c = 0; c < 3; c++) p.px[i + c] = p.px[i + c]! * k + (c === 0 ? 6 : 3) * (1 - k);
  }
  return p;
}
export type Athanor = (s: Site) => BuildingPicture;
export const ATHANOR: Partial<Record<BuildingPlan['style'], { make: Athanor; tall: (p: BuildingPlan) => number }>> = {
  manor: { make: manor, tall: (p) => p.h * 16 + p.w * 8 * 1.2 + p.d * 11 + 26 },
  villa: { make: hall, tall: (p) => p.h * 16 + p.w * 8 * 0.4 + p.d * 11.4 + 14 },
  hall: { make: hall, tall: (p) => p.h * 16 + p.w * 8 * 0.4 + p.d * 11.4 + 14 },
  stoa: { make: stoa, tall: (p) => p.h * 16 + p.d * 12 + 10 },
  spire: { make: spire, tall: (p) => p.h * 16 + p.w * 8 * 2.9 + 34 },
};
