import { hash2 } from '../core/rng';
import { crescent, type Athanor } from './athanor';
import type { BuildingPicture, BuildingPlan, Site } from './buildings';
import { dim, mix } from './colour';
import { knotwork } from './knot';
import { clouds } from './noise';

// The great buildings of Athanor. Half of them come from the old cities of the inner sea: temples on steps, a domed
// library, a theatre, an aqueduct, ship sheds and a light at the end of the harbour. The other half are the timber halls
// of the green country: steep roofs, carved gables and bands of knotwork. All of it white, blue and a little gold.

const MARBLE = 0xf2eef0;
const WARM = 0xe9dfcf;
const DEEP = 0x2c56b0;
const SKY = 0x5a8ad8;
const GOLD = 0xe8c060;
const SLATE = 0x5f7cb0;
const GREEN = 0x4e8a4a;
const ROSE = 0xf07a90;
type Paint = (x: number, y: number) => number;

const blocks = (s: Site, colour = MARBLE, bw = 24, bh = 11, seed = 3): Paint => (x, y) => {
  const row = Math.floor(y / bh);
  const X = x + (row & 1 ? bw / 2 : 0);
  const col = Math.floor(X / bw);
  if (X - col * bw < 1 || y - row * bh < 1) return dim(colour, 0.8);
  const v = Math.abs(clouds(x * 0.05, y * 0.07, s.plan.look + seed, 3) - 0.5);
  return dim(v < 0.016 ? 0xc8c4d4 : colour, 0.92 + hash2(col, row, seed) * 0.09 + (y - row * bh > bh - 2 ? 0.03 : 0));
};
/** Limewash over rough stone: hardly a line in it, only light and a little weather. */
const lime = (s: Site, colour = 0xf4f0ea): Paint => (x, y) => dim(colour, 0.9 + clouds(x * 0.06, y * 0.05, s.plan.look + 7, 3) * 0.14 - (y < 7 ? (7 - y) * 0.02 : 0));
/** How bright a round thing is at `k`, from -1 on its left edge to 1 on its right. */
const round = (k: number): number => 0.64 + 0.46 * Math.max(0, Math.cos((k + 0.42) * 1.32));

function shaft(s: Site, x: number, y0: number, y1: number, wide: number, colour = MARBLE): void {
  const high = y1 - y0;
  for (let y = 0; y < high; y++) {
    // A foot, a body that swells a little, and a head with two scrolls
    const foot = y < 3;
    const head = y > high - 6;
    const half = foot || y > high - 3 ? wide / 2 + 1.4 : head ? wide / 2 + 0.6 : (wide / 2) * (1 - 0.14 * (y / high) ** 1.6);
    for (let i = -half; i < half; i++) {
      const k = i / half;
      const flute = foot || head ? 1 : [0.92, 1.04][Math.floor((k + 1) * wide * 0.36) & 1]!;
      s.put(x + i, y0 + y, dim(colour, round(k) * flute * (head && y < high - 3 ? 0.84 : 1.04)));
    }
  }
  for (const e of [-1, 1]) s.put(x + e * (wide / 2 + 0.6), y1 - 5, dim(GOLD, 0.95));
}
/** Steps all round, the widest at the bottom. Returns how high they are. */
function steps(s: Site, wide: number, n: number, over: number, rise = 4): number {
  for (let k = 0; k < n; k++) {
    const o = over * (1 - k / n);
    s.box(-o, k * rise, wide + o * 2, rise, (x, y) => dim(MARBLE, (y === rise - 1 ? 1.05 : y === rise - 2 ? 0.94 : 0.74) + hash2((x + k * 9) >> 4, k, 3) * 0.05));
  }
  return n * rise;
}
/** The beam above the columns: a plain band, then a frieze of blue bars and white pictures. */
function frieze(s: Site, x0: number, wide: number, y0: number, high: number, gold = false): void {
  const low = Math.round(high * 0.36);
  s.box(x0, y0, wide, high, (x, y) => {
    if (y < low) return dim(MARBLE, y === 0 ? 0.62 : y === low - 1 ? 1.06 : 0.92);
    if (y > high - 3) return dim(gold ? GOLD : MARBLE, y === high - 1 ? 1.08 : 0.8);
    const cell = 18;
    const i = (((x - wide / 2 + 5) % cell) + cell) % cell;
    if (i < 9) return i % 3 === 0 ? dim(DEEP, 0.6) : dim(DEEP, 1.08);
    // In between somebody fights somebody: a few light shapes are enough
    const n = Math.floor((x - wide / 2 + 5) / cell);
    const u = i - 9;
    const v = y - low;
    const figure = Math.abs(u - 2.5 - Math.sin(v * 0.7 + n) * 1.2) < 1.3 || Math.abs(u - 6 + Math.cos(v * 0.8 + n * 2) * 1.1) < 1.2;
    return dim(gold && figure ? GOLD : MARBLE, figure ? 1.05 : 0.68);
  });
}
/** A low gable with figures in it, gilded at the corners and at the top. */
function pediment(s: Site, x0: number, wide: number, y0: number, slope: number, sign: number): number {
  const mid = wide / 2;
  const apex = y0 + mid * slope;
  for (let x = 0; x < wide; x++) {
    const top = (mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let y = 0; y < top + 5; y++) {
      const rim = top + 5 - y;
      s.put(x0 + x, y0 + y, rim < 6 ? dim(MARBLE, rim < 2 ? 1.08 : rim < 5 ? 0.95 : 0.62) : y < 2 ? dim(MARBLE, 0.8) : dim(0x3560b8, 0.86 + (y / top) * 0.2));
    }
    // Those who stand and those who lie, smaller toward the corners
    const n = Math.round((x - mid) / 15);
    const u = x - mid - n * 15;
    const room = (mid - Math.abs(n * 15)) * slope - 7;
    if (Math.abs(n) < 2 || room < 6) continue;
    for (let v = 0; v < room; v++) {
      const body = v < room * 0.62 ? 2.6 + Math.sin(v * 0.9 + n) * 0.7 : v < room * 0.72 ? 1 : v < room * 0.98 ? 1.9 : 0;
      const arm = Math.abs(v - room * 0.52) < 1.1 && Math.sign(u) === Math.sign(-n) && Math.abs(u) < 6;
      if (Math.abs(u) < body || arm) s.put(x0 + x, y0 + 2 + v, dim(MARBLE, u < 0 ? 1.05 : 0.8));
    }
  }
  if (sign) crescent((x, y, c) => s.put(x, y, c), Math.round(x0 + mid), Math.round(y0 + mid * slope * 0.44), sign);
  // Palm leaves of gold
  for (const [x, y, k] of [[x0 + mid, apex + 4, 1.2], [x0 + 2, y0 + 5, 0.9], [x0 + wide - 3, y0 + 5, 0.9]] as const) for (let v = 0; v < 11 * k; v++) for (let u = -5; u <= 5; u++) {
    const leaf = Math.abs(u) < (1 - (v / (11 * k)) ** 2) * 4.4 * k && (u + 9) % 2 === Math.round(v * 0.2) % 2;
    if (leaf || u === 0) s.put(x + u, y + v, dim(GOLD, u < 0 ? 1.1 : 0.82));
  }
  return apex;
}
/** A roof of thin tiles that slopes toward us. */
function eaves(s: Site, x0: number, wide: number, y0: number, deep: number, colour: number, over = 4): void {
  for (let t = 0; t < deep; t++) for (let x = -over; x < wide + over; x++) {
    const col = Math.floor((x + 90) / 7);
    const i = x + 90 - col * 7;
    const row = Math.floor(t / 5);
    const r = hash2(col, row, s.plan.look + 5);
    const k = (i === 0 ? 0.62 : i === 1 ? 1.16 : i === 6 ? 0.86 : 1) * (t % 5 === 0 ? 0.8 : 1) * (0.84 + (t / deep) * 0.26 + r * 0.12);
    s.put(x0 + x, y0 + t, t < 2 ? dim(colour, 0.5) : t > deep - 3 ? dim(mix(colour, 0xffffff, 0.3), 1.05) : dim(mix(colour, 0x9ab0d8, r * 0.3), k));
  }
}
/** A dome with ribs, on a drum with small windows, and something golden on top. */
function dome(s: Site, cx: number, y0: number, r: number, drum: number, colour = DEEP): number {
  for (let y = 0; y < drum; y++) for (let x = -r; x <= r; x++) {
    const k = x / (r + 0.2);
    const bend = Math.round((1 - Math.sqrt(1 - k * k)) * r * 0.2);
    const a = Math.asin(k) * 9;
    const gap = ((a % 2) + 2) % 2;
    const glass = gap < 0.9 && y > 4 && y < drum - 5;
    s.put(cx + x, y0 + y + bend, y > drum - 4 ? dim(MARBLE, round(k) * 1.12) : glass ? mix(0x24407c, 0x9ac8f4, (y / drum) * 0.8) : dim(MARBLE, round(k) * (y < 3 ? 0.8 : 1)));
  }
  const R = r - 1;
  for (let x = -R; x <= R; x++) for (let y = -R * 0.2; y <= R * 1.02; y++) {
    const flat = Math.sqrt(Math.max(0, 1 - (x / (R + 0.3)) ** 2));
    const low = (1 - flat) * R * 0.2;
    if (y < low || y > flat * R * 1.02) continue;
    const up = y / (R * 1.02);
    // Ribs run together at the top
    const wide = Math.sqrt(Math.max(0.0001, 1 - up * up));
    const u = Math.asin(Math.max(-1, Math.min(1, x / R / wide))) * 6;
    const rib = Math.abs(u - Math.round(u)) < 0.12;
    const lit = 0.62 + 0.62 * Math.max(0, 0.62 * up + 0.7 * Math.cos((x / R + 0.5) * 1.35));
    s.put(cx + x, y0 + drum + y, rib ? dim(GOLD, lit * 0.95) : dim(colour, lit * (Math.floor(up * 13) & 1 ? 1.05 : 0.95)));
  }
  const top = y0 + drum + R * 1.02;
  for (let y = 0; y < 13; y++) for (let x = -3; x <= 3; x++) if (y < 4 ? Math.abs(x) < 3 : Math.hypot(x, y - 7) < 3 || (x === 0 && y > 9)) s.put(cx + x, top + y, dim(GOLD, x < 0 ? 1.14 : 0.84));
  return top + 13;
}
/** A window with a round top. `lit` glows. */
function arched(s: Site, x: number, y: number, w: number, h: number, frame = MARBLE): void {
  const lit = hash2(x | 0, y | 0, s.plan.look + 3) > 0.7;
  for (let j = -2; j <= h + 1; j++) for (let i = -2; i <= w + 1; i++) {
    const over = Math.max(0, j - (h - w / 2));
    const d = Math.hypot(i + 0.5 - w / 2, over);
    if (d > w / 2 + 2) continue;
    const edge = j < 0 || d > w / 2;
    const bar = i === w >> 1 || j === Math.round(h * 0.45);
    s.put(x + i, y + j, edge ? dim(frame, j < 0 ? 1.06 : i < w / 2 ? 0.98 : 0.8) : bar ? 0xe8e4ec : lit ? mix(0xffc870, 0xffe8b0, j / h) : mix(0x2c4c8c, 0xa8d0f4, (j / h) * 0.6 + (i < w / 2 ? 0.12 : 0)));
    if (!edge && !bar && lit) s.shine(x + i, y + j, 0xffb860, 130);
  }
}
function gateway(s: Site, x: number, y: number, w: number, h: number, wood = DEEP): void {
  s.entry(x + w / 2, y);
  for (let j = 0; j <= h + 3; j++) for (let i = -3; i <= w + 2; i++) {
    const over = Math.max(0, j - (h - w / 2));
    const d = Math.hypot(i + 0.5 - w / 2, over);
    if (d > w / 2 + 3) continue;
    if (d > w / 2) s.put(x + i, y + j, dim(MARBLE, d > w / 2 + 2 ? 0.76 : 1.04));
    else s.put(x + i, y + j, i === w >> 1 ? dim(wood, 0.4) : Math.abs((j % 11) - 5) < 1 && (i % 5 === 2) ? GOLD : dim(wood, 0.82 + (Math.floor(i / 5) & 1) * 0.14 + (j % 11 === 0 ? -0.2 : 0)));
  }
}
/** Something green that hangs or climbs, with flowers in it. */
function climb(s: Site, x0: number, w: number, y0: number, h: number, flower: number, down = false): void {
  for (let x = 0; x < w; x++) {
    const long = h * (0.35 + clouds((x0 + x) * 0.13, y0 * 0.1 + 2, s.plan.look + 5, 2) * 0.85);
    for (let y = 0; y < long; y++) {
      // Leaves in clumps, thinner toward the tips, and blossoms two or three together
      const r = clouds((x0 + x) * 0.26, (y + y0) * 0.24, 4, 2) + (hash2(x0 + x, y + y0, 4) - 0.5) * 0.24;
      if (r < 0.3 + (y / long) * 0.24) continue;
      const bud = hash2((x0 + x) >> 1, (y + y0) >> 1, 6) > 0.86;
      s.put(x0 + x, down ? y0 - y : y0 + y, bud ? dim(flower, 0.9 + hash2(x, y, 5) * 0.2) : dim(GREEN, 0.6 + r * 0.6 + hash2(x >> 1, y >> 1, 9) * 0.2));
    }
  }
}
/** A roof garden: a low wall, slabs, pots with little trees. */
function terrace(s: Site, x0: number, wide: number, y0: number, deep: number): void {
  s.box(x0 - 2, y0, wide + 4, deep, (x, y) => {
    if (y < 5) return dim(MARBLE, y === 4 ? 1.05 : y === 0 ? 0.66 : 0.92);
    if (y > deep - 4 || x < 4 || x > wide - 1) return dim(MARBLE, y > deep - 2 ? 0.98 : 1.03);
    return dim(WARM, ((Math.floor(x / 9) + Math.floor(y / 7)) & 1 ? 0.9 : 0.97) * (x < 9 || y > deep - 8 ? 0.8 : 1));
  });
  const n = Math.max(1, Math.round(wide / 26));
  for (let i = 0; i < n; i++) {
    const x = x0 + wide * ((i + 0.5) / n) + (hash2(i, s.plan.look, 2) - 0.5) * 9;
    const y = y0 + 8 + hash2(i, s.plan.look, 3) * Math.max(0, deep - 22);
    const r = 5 + hash2(i, s.plan.look, 4) * 3;
    s.box(Math.round(x) - 3, Math.round(y), 6, 4, (u) => dim(0xb8684a, u < 3 ? 1.05 : 0.8));
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.hypot(a, b) < r) {
      const v = hash2((a + 20) >> 1, (b + 20) >> 1, i + 6);
      s.put(x + a, y + 4 + r + b, v > 0.9 ? ROSE : dim(GREEN, 0.62 + (b + r) * 0.04 - a * 0.02 + v * 0.24));
    }
  }
}

/** The temple above the city: eight columns, a gable full of figures, and a golden light behind the doors. */
function greatTemple(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 12 * 0.8);
  const slope = 0.38;
  const mid = wide / 2;
  // The roof behind the gable, white tiles with a gilded ridge
  for (let x = -9; x < wide + 9; x++) {
    const edge = wall + 20 + Math.max(0, mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let t = 0; t < deep; t++) {
      const u = Math.floor(t / 6);
      s.put(x, edge + t, t > deep - 3 ? dim(GOLD, 0.9) : dim(0xd8dcec, (x < mid ? 1.04 : 0.8) * (t % 6 === 0 ? 0.8 : 1) * (Math.floor(x / 5) & 1 ? 0.95 : 1.02) * (0.92 + hash2(u, Math.floor(x / 5), 3) * 0.1)));
    }
  }
  const foot = steps(s, wide, 7, 16);
  // A broad flight in the middle, with two lions of stone beside it
  s.box(mid - 44, 0, 88, foot, (x, y) => dim(WARM, (y % 3 === 2 ? 1.06 : y % 3 === 1 ? 0.92 : 0.76) * (x < 2 || x > 85 ? 0.8 : 1)));
  const stone = blocks(s);
  s.box(6, foot, wide - 12, wall - foot, (x, y) => dim(mix(stone(x, y), 0x8a9ac8, 0.24), 0.5 + (y / wall) * 0.1));
  // The door stands open. Whoever looks closely sees somebody of gold in there.
  for (let y = 0; y < wall * 0.66; y++) for (let x = -19; x <= 19; x++) {
    const X = mid + x;
    const Y = foot + y;
    if (Math.abs(x) > 16 || y > wall * 0.66 - 4) s.put(X, Y, dim(GOLD, 0.7 + (Math.abs(x) > 17 ? 0.3 : 0)));
    else {
      const glow = 1 - Math.hypot(x / 16, (y - wall * 0.3) / (wall * 0.4));
      const c = mix(0x4a2c30, 0xffd890, Math.max(0, glow) * 0.9);
      s.put(X, Y, c);
      s.shine(X, Y, 0xffb850, 60 + Math.max(0, glow) * 120);
      const v = y - 8;
      const robe = v >= 0 && v < 40 && Math.abs(x) < 6 - v * 0.05;
      const head = Math.hypot(x, v - 46) < 4;
      const wing = v > 18 && v < 50 && Math.abs(Math.abs(x) - 9 + (v - 18) * 0.05) < 2.8 - Math.abs(v - 34) * 0.1;
      if (robe || head || wing) s.put(X, Y, dim(GOLD, x < 0 ? 1.16 : 0.86));
    }
  }
  for (const k of [0.17, 0.83]) arched(s, Math.round(wide * k) - 5, foot + 18, 11, Math.round(wall * 0.34));
  const n = 8;
  for (let i = 0; i < n; i++) shaft(s, 11 + ((wide - 22) / (n - 1)) * i, foot, wall, 14);
  frieze(s, -5, wide + 10, wall, 20, true);
  pediment(s, -7, wide + 14, wall + 20, slope, 17);
  for (const e of [-1, 1]) s.fire(mid + e * 56, foot + 8, 'small');
  for (const e of [-1, 1]) s.box(Math.round(mid + e * 56) - 5, foot - 4, 10, 12, (x, y) => dim(GOLD, (x < 5 ? 1.05 : 0.76) * (y > 8 ? 1.1 : 0.84)));
  return s.outline();
}

/** The library: a walk of arches, a walk of columns on top of it, and a blue dome over the reading room. */
function library(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const half = Math.round(wall * 0.5);
  const deep = Math.round(s.plan.d * 12 * 0.6);
  terrace(s, 0, wide, wall + 8, deep);
  dome(s, wide / 2, wall + 8 + deep * 0.36, wide * 0.2, 20);
  const stone = blocks(s, WARM);
  const foot = steps(s, wide, 3, 7);
  s.box(0, foot, wide, wall - foot, (x, y) => stone(x, y));
  const n = Math.max(5, Math.round(wide / 34) | 1);
  for (let i = 0; i < n; i++) {
    const cx = (wide / n) * (i + 0.5);
    const w = wide / n - 9;
    const mid = i === n >> 1;
    if (mid) gateway(s, Math.round(cx - w / 2) + 2, foot, Math.round(w) - 4, half - 14 - foot);
    else for (let y = 0; y < half - 12; y++) for (let x = -w / 2; x < w / 2; x++) {
      const over = Math.max(0, y - (half - 12 - w / 2));
      const d = Math.hypot(x + 0.5, over);
      if (d > w / 2) continue;
      // Shade under the arches, shelves at the back
      const shelf = y > 9 && y < half - 26 && Math.abs(x) < w / 2 - 4;
      s.put(cx + x, foot + y, d > w / 2 - 1.6 ? dim(MARBLE, 1.04) : shelf ? (y % 9 === 0 ? 0x5a4030 : dim([0x9a4a3a, 0x3a5a9a, 0xb8944a, 0x4a7a5a][Math.floor(hash2((cx + x) >> 1, Math.floor(y / 9), 3) * 4)]!, 0.62)) : dim(0x7884a8, 0.6 + (y / half) * 0.4));
    }
  }
  s.box(-3, half, wide + 6, 9, (x, y) => (y < 2 || y > 6 ? dim(MARBLE, y > 6 ? 1.06 : 0.74) : knotwork(x, y - 2, 5, 0xe8eefc, DEEP)));
  s.box(5, half + 9, wide - 10, wall - half - 18, (_x, y) => dim(0x8c98bc, 0.66 + (y / half) * 0.36));
  const m = n * 2 + 1;
  for (let i = 0; i < m - 1; i++) arched(s, Math.round(8 + ((wide - 16) / (m - 1)) * (i + 0.5)) - 3, half + 14, 6, Math.round((wall - half) * 0.5));
  for (let i = 0; i < m; i++) shaft(s, 8 + ((wide - 16) / (m - 1)) * i, half + 9, wall - 8, 7);
  frieze(s, -4, wide + 8, wall - 8, 17);
  climb(s, 0, Math.round(wide * 0.16), foot, half * 0.9, ROSE);
  return s.outline();
}

/** A round temple with columns all the way round. */
function tholos(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const r = wide / 2;
  const bend = (k: number): number => (1 - Math.sqrt(Math.max(0, 1 - k * k))) * r * 0.26;
  for (let q = 0; q < 3; q++) for (let x = -r - 8 + q * 3; x <= r + 8 - q * 3; x++) {
    const k = x / (r + 8.2 - q * 3);
    for (let y = 0; y < 5; y++) s.put(r + x, q * 4 + y + bend(k), dim(MARBLE, (y === 4 ? 1.06 : 0.8) * (0.86 + round(k) * 0.16)));
  }
  const stone = blocks(s);
  for (let x = -r * 0.72; x <= r * 0.72; x++) {
    const k = x / (r * 0.74);
    for (let y = 12; y < wall; y++) {
      const door = Math.abs(x) < 9 && y < wall * 0.72;
      s.put(r + x, y + bend(k) * 0.7 + 4, door ? mix(0x2a1c30, 0xffcf80, Math.max(0, 1 - y / wall) * 0.8) : dim(stone(Math.asin(k) * r + 90, y), 0.6 * (0.7 + round(k) * 0.4)));
      if (door) s.shine(r + x, y + 4, 0xffb050, 110);
    }
  }
  for (let i = 0; i <= 8; i++) {
    const a = ((i / 8) * 2 - 1) * 1.42;
    const k = Math.sin(a);
    shaft(s, r + k * (r - 6), 12 + bend(k), wall + bend(k), 5 + Math.cos(a) * 6);
  }
  for (let x = -r - 3; x <= r + 3; x++) {
    const k = x / (r + 3.2);
    for (let y = 0; y < 14; y++) s.put(r + x, wall + y + bend(k), y < 4 || y > 11 ? dim(MARBLE, round(k) * (y === 0 ? 0.7 : 1.1)) : dim(knotwork(Math.asin(k) * r + 200, y - 4, 8, GOLD, DEEP), 0.5 + round(k) * 0.55));
  }
  const tall = r * 0.95;
  for (let y = 0; y < tall; y++) {
    const w = (r + 5) * (1 - (y / tall) ** 1.25);
    for (let x = -w; x <= w; x++) {
      const k = x / (w || 1);
      const u = Math.asin(Math.max(-1, Math.min(1, k))) * 7;
      s.put(r + x, wall + 13 + y + bend(k) * (1 - y / tall), dim(SLATE, round(k) * (y % 5 === 0 ? 0.78 : 1.04) * (Math.abs(u - Math.round(u)) < 0.12 ? 1.25 : 1)));
    }
  }
  for (let y = 0; y < 16; y++) for (let x = -2; x <= 2; x++) if (y < 9 ? Math.hypot(x, (y - 5) * 0.6) < 2.6 : x === 0) s.put(r + x, wall + 11 + tall + y, dim(GOLD, x < 0 ? 1.15 : 0.85));
  return s.outline();
}

/** A great hall of the green country: timber and white clay, a steep roof, and dragons' heads where the gable boards cross. */
function longhall(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 12 * 0.8);
  const { look } = s.plan;
  const mid = wide / 2;
  const slope = 1.28;
  const wood = look % 2 ? 0x34549c : 0x6a4a34;
  const straw = look % 3 !== 1;
  for (let x = -9; x < wide + 9; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
    const left = x + 0.5 < mid;
    for (let t = 0; t < deep; t++) {
      const up = (mid + 9 - Math.abs(x + 0.5 - mid)) * 1.4;
      const lay = clouds(t * 0.4, up * 0.05, look + 3, 2);
      const c = straw ? dim(mix(0xc8a050, 0x8a6a38, lay * 0.8), (left ? 1.12 : 0.76) * (0.74 + lay * 0.4) * (Math.abs((up % 21) - 10) < 1 ? 0.72 : 1)) : dim(SLATE, (left ? 1.08 : 0.74) * (Math.floor(up) % 5 === 0 ? 0.7 : 0.94 + hash2(Math.floor(t / 6), Math.floor(up / 5), 3) * 0.12));
      s.put(x, edge + t, t > deep - 4 ? dim(c, 0.66) : c);
    }
  }
  const clay = lime(s, 0xf6f0e2);
  const apex = wall + mid * slope;
  for (let x = 0; x < wide; x++) {
    const top = apex - Math.abs(x + 0.5 - mid) * slope;
    for (let y = 0; y < top; y++) {
      if (y < 9) {
        s.put(x, y, blocks(s, 0xc8c0bc, 14, 5)(x, y));
        continue;
      }
      // Posts, rails and slanting braces
      const cell = wide / Math.round(wide / 26);
      const u = x - Math.floor(x / cell) * cell;
      const post = u < 3 || x > wide - 4;
      const rail = Math.abs(y - wall) < 3 || Math.abs(y - wall * 0.52) < 1.6 || Math.abs(y - wall - mid * slope * 0.44) < 1.6;
      const brace = y > wall + 3 && Math.abs(Math.abs(x + 0.5 - mid) - (y - wall) * 0.62) < 1.6;
      s.put(x, y, post || rail || brace ? dim(wood, (post ? (u === 0 ? 1.2 : 0.92) : 1.04) * (0.9 + hash2(x >> 2, y >> 3, 5) * 0.2)) : clay(x, y));
    }
    // Carved boards along the gable
    for (let t = -2; t < 6; t++) s.put(x, top - t, t < 0 || t === 5 ? dim(GOLD, 0.9) : knotwork(x < mid ? x : wide - x, t, 5, 0xf0e8d0, look % 2 ? DEEP : 0x7a2c34));
  }
  // Where they cross, two dragons look out over the street
  for (const e of [-1, 1]) for (let k = 0; k < 26; k++) {
    const x = mid + e * (k * 0.52);
    const y = apex - 3 + k * 0.95;
    for (let w = -2; w <= 2; w++) s.put(x + w * 0.8, y - w * e * 0.4, dim(k > 22 ? GOLD : wood, w < 0 ? 1.15 : 0.84));
    if (k > 18) for (let j = 0; j < 7 - (k - 18) * 0.4; j++) s.put(x + e * j, y - j * 0.5 + 1, dim(k === 21 && j === 2 ? 0x201420 : GOLD, 1.02));
  }
  gateway(s, Math.round(mid) - 10, 0, 20, Math.round(wall * 0.72), wood);
  // A beam with beasts over the door, and shields along the wall
  s.box(Math.round(mid) - 20, Math.round(wall * 0.72) + 4, 40, 7, (x, y) => (y === 0 || y === 6 ? GOLD : knotwork(x, y - 1, 5, 0xf4ecd8, 0x7a2c34)));
  const n = Math.max(1, Math.floor((mid - 24) / 24));
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
    const cx = mid + e * (30 + i * 24);
    if (i % 2) arched(s, Math.round(cx) - 4, 16, 8, 16, wood);
    else for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
      const d = Math.hypot(x, y);
      if (d > 7.4) continue;
      const q = (x > 0) === (y > 0);
      s.put(cx + x, wall * 0.36 + y, d > 6.2 ? 0xb8bccc : d < 2.2 ? dim(GOLD, 1.05) : dim([[DEEP, 0xf0ecf0], [0xb03a34, 0xf0ecf0], [0x3a7a54, GOLD]][(i + look) % 3]![q ? 0 : 1]!, 1 - y * -0.02));
    }
  }
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (Math.hypot(x, y) < 9.4) s.put(mid + x, wall + mid * slope * 0.62 + y, Math.hypot(x, y) > 7.6 ? GOLD : dim(DEEP, 1.02));
  crescent((x, y, c) => s.put(x, y, c), Math.round(mid), Math.round(wall + mid * slope * 0.62), 6);
  s.p.smoke.push({ x: mid, y: apex + deep * 0.6 });
  return s.outline();
}

/** White houses, two or three floors high, each a little different: roof gardens, balconies, blue shutters and roses. */
function townhouse(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const { look } = s.plan;
  const deep = Math.round(s.plan.d * 12 * 0.72);
  const flat = look % 3 !== 0;
  const tint = [0xf6f2ec, 0xf4ead8, 0xeef0f6, 0xf8ece4, 0xf2f0e4][look % 5]!;
  const blue = [DEEP, 0x3a78b8, 0x2f6a8c, 0x4a5ab0][look % 4]!;
  if (flat) {
    terrace(s, 0, wide, wall, deep);
    if (look % 4 === 1) {
      // A frame with vines over it, up on the roof
      for (const x of [6, wide - 26]) s.box(x, wall + 5, 3, 26, () => 0xe8e0d4);
      for (let y = 0; y < 9; y++) for (let x = 2; x < wide - 18; x++) if (hash2(x >> 1, y >> 1, look) > 0.22) s.put(x, wall + 29 + y + Math.sin(x * 0.3) * 1.4, dim(hash2(x, y, 3) > 0.92 ? 0xb890d8 : GREEN, 0.7 + hash2(x, y, 4) * 0.4));
    }
  } else eaves(s, 0, wide, wall, deep, look % 2 ? SLATE : 0xc0745a, 5);
  const face = lime(s, tint);
  s.box(0, 0, wide, wall, (x, y) => dim(face(x, y), x < 2 ? 1.05 : x > wide - 4 ? 0.86 : 1));
  for (const x of [0, wide - 5]) s.box(x, 0, 5, wall, (u, y) => dim(MARBLE, (Math.floor(y / 7) & 1 ? 0.9 : 1.02) * (u === 4 ? 0.86 : 1)));
  s.box(-2, wall - 3, wide + 4, 4, (_x, y) => dim(MARBLE, y > 2 ? 1.06 : y === 0 ? 0.7 : 0.94));
  const floors = Math.max(2, Math.round(s.plan.h / 2.4));
  const tall = wall / floors;
  const n = Math.max(2, Math.round(wide / 25));
  const way = look % n;
  for (let f = 0; f < floors; f++) {
    const y = Math.round(f * tall);
    if (f) s.box(0, y - 2, wide, 5, (x, v) => (v === 0 || v === 4 ? dim(MARBLE, v ? 1.04 : 0.8) : look % 2 ? knotwork(x, v - 1, 3, 0xe8eefc, blue) : dim(mix(blue, 0xffffff, (Math.floor(x / 4) & 1) * 0.72), 1)));
    for (let i = 0; i < n; i++) {
      const cx = Math.round((wide / n) * (i + 0.5));
      if (!f && i === way) {
        gateway(s, cx - 6, 0, 12, Math.round(tall * 0.74), blue);
        continue;
      }
      if (!f && look % 3 === 1 && i === (way + 1) % n) {
        // A shop with a striped awning
        s.box(cx - 10, 8, 20, 16, (x, v) => (v < 3 ? 0x8a5a38 : hash2(x >> 1, v >> 1, look) > 0.6 ? [0xe8a03c, 0xc84a3a, 0x7ab04a, 0xe8dc9a][(x >> 2) & 3]! : 0x4a3830));
        for (let v = 0; v < 8; v++) for (let x = -13; x <= 13; x++) s.put(cx + x, 22 + v, dim(Math.floor((x + 15) / 4) & 1 ? 0xf6f2ec : blue, 1.05 - (7 - v) * 0.04));
        continue;
      }
      arched(s, cx - 4, y + 9, 8, Math.round(tall * 0.5));
      if (f || look % 2) for (const e of [-1, 1]) s.box(cx + (e < 0 ? -11 : 6), y + 8, 5, Math.round(tall * 0.46), (x, v) => dim(blue, (v % 3 === 0 ? 0.74 : 1.04) * (x === 0 ? 1.12 : 1)));
      for (let k = -7; k < 8; k++) if (f) for (let v = 0; v < 3; v++) if (hash2(k, v + i, look + 2) > 0.24) s.put(cx + k, y + 5 + v, hash2(k + i, v, 5) > 0.55 ? [ROSE, 0xf4f0f8, 0xe8b040, 0xa878d8][(i + look) % 4]! : dim(GREEN, 0.9));
    }
  }
  if (look % 3 === 2 && wide > 70) {
    // A wooden balcony, painted blue
    const y = Math.round(tall) + 2;
    s.box(Math.round(wide * 0.3), y - 5, Math.round(wide * 0.42), 4, (_x, v) => dim(blue, v > 2 ? 1.1 : 0.6));
    s.box(Math.round(wide * 0.3), y - 1, Math.round(wide * 0.42), 12, (x, v) => (v > 9 || v < 1 || x % 4 === 0 ? dim(blue, v > 9 ? 1.18 : 0.94) : face(x, v + y)));
  }
  if (look % 2 === 0) climb(s, look % 4 ? 0 : Math.round(wide * 0.68), Math.round(wide * 0.32), 0, wall * 0.95, look % 4 ? 0xe0509a : 0xc890e8);
  if (!flat) {
    const x = Math.round(wide * 0.7);
    s.box(x, wall + deep - 6, 9, 18, (u, v) => dim(tint, v > 14 ? 0.7 : u < 3 ? 1.04 : 0.84));
    s.p.smoke.push({ x: x + 4, y: wall + deep + 13 });
  }
  return s.outline();
}

/** An open walk of two floors, columns over columns, that closes a square. */
function gallery(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 12 * 0.8);
  const half = Math.round(wall * 0.54);
  eaves(s, 0, wide, wall, deep, SLATE, 6);
  s.box(0, 0, wide, 6, (_x, y) => dim(MARBLE, y > 4 ? 1.05 : 0.8));
  const n = Math.max(3, Math.round(wide / 24));
  s.box(3, 6, wide - 6, half - 6, (x, y) => mix(0x5c6894, 0xa4b0d0, (y / half) * 0.6 + (Math.abs(((x + 12) % 24) - 12) < 5 && y < half * 0.6 ? -0.2 : 0)));
  // Somebody sells something in every second bay
  for (let i = 0; i < n - 1; i++) if (hash2(i, s.plan.look, 4) > 0.45) {
    const x0 = Math.round(8 + ((wide - 12) / (n - 1)) * i) + 5;
    s.box(x0, 6, 13, 8, (x, y) => (y > 5 ? [0xc84a3a, 0xe8a03c, 0x4a8ab8, 0xe8dcc0][(x >> 1) % 4]! : dim(0x8a5a38, x % 5 === 0 ? 0.7 : 1)));
  }
  for (let i = 0; i < n; i++) shaft(s, 7 + ((wide - 14) / (n - 1)) * i, 6, half - 5, 9);
  s.box(-3, half - 5, wide + 6, 11, (x, y) => (y < 2 || y > 8 ? dim(MARBLE, y > 8 ? 1.06 : 0.72) : knotwork(x, y - 2, 6, 0xe8eefc, DEEP)));
  s.box(3, half + 6, wide - 6, wall - half - 6, (_x, y) => mix(0x6c78a4, 0xb0bcd8, y / half));
  s.box(0, half + 6, wide, 9, (x, y) => (y > 6 ? dim(MARBLE, 1.05) : x % 5 < 2 ? dim(MARBLE, 0.9) : 0x7a86ac));
  const m = n * 2 - 1;
  for (let i = 0; i < m; i++) shaft(s, 6 + ((wide - 12) / (m - 1)) * i, half + (i % 2 ? 15 : 6), wall - 3, 6);
  s.box(-4, wall - 4, wide + 8, 6, (_x, y) => dim(MARBLE, y > 3 ? 1.06 : y === 0 ? 0.7 : 0.94));
  return s.outline();
}

/** The light at the end of the harbour: a square tower, an eight-sided one on top, a round one on top of that, and a fire. */
function lighthouse(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const mid = wide / 2;
  const stone = blocks(s, MARBLE, 18, 9);
  const tiers: [number, number, number, number][] = [[0, wall * 0.5, wide, 0.93], [wall * 0.5, wall * 0.83, wide * 0.68, 0.9], [wall * 0.83, wall, wide * 0.44, 0.94]];
  for (const [i, [y0, y1, w, taper]] of tiers.entries()) {
    for (let y = y0; y < y1; y++) {
      const half = (w / 2) * (1 - (1 - taper) * ((y - y0) / (y1 - y0)));
      for (let x = -half; x < half; x++) {
        const k = x / half;
        const lit = i === 0 ? (k > 0.82 ? 0.76 : 1) : i === 1 ? (k < -0.42 ? 0.94 : k < 0.42 ? 1.06 : 0.72) : round(k) * 1.02;
        s.put(mid + x, y, dim(stone(x + 90, y), lit));
      }
    }
    const half = (w / 2) * taper + 5;
    for (let y = 0; y < 11; y++) for (let x = -half; x < half; x++) s.put(mid + x, y1 - 4 + y, y < 3 ? dim(MARBLE, 0.72 + y * 0.1) : y > 8 ? dim(GOLD, 0.95) : y > 4 && Math.floor(x + 99) % 5 > 1 ? 0x7a86ac : dim(MARBLE, 1.04));
  }
  for (const [x, y] of [[-0.2, 0.12], [0.16, 0.26], [-0.12, 0.38], [0, 0.6], [0, 0.72]] as const) arched(s, Math.round(mid + wide * x) - 3, Math.round(wall * y), 6, 13);
  gateway(s, Math.round(mid) - 8, 0, 16, 28);
  s.box(Math.round(mid) - 20, Math.round(wall * 0.3), 40, 9, (x, y) => (y === 0 || y === 8 ? GOLD : knotwork(x, y - 1, 7, 0xe8eefc, DEEP)));
  // Four thin columns, the fire, and a cap over it
  const top = wall + 7;
  for (let y = 0; y < 25; y++) for (let x = -10; x <= 10; x++) {
    const c = mix(0x5a2820, 0xffe09a, Math.max(0, 1 - Math.hypot(x / 11, (y - 8) / 15)));
    s.put(mid + x, top + y, c);
    s.shine(mid + x, top + y, 0xffb450, 200);
  }
  for (const x of [-11, -4, 4, 11]) for (let y = 0; y < 25; y++) for (let k = -1; k <= 1; k++) s.put(mid + x + k, top + y, dim(MARBLE, k < 0 ? 1.04 : 0.76));
  s.fire(mid, top + 3, 'medium');
  for (let y = 0; y < 17; y++) for (let x = -15; x <= 15; x++) if (Math.abs(x) < 15 * (1 - (y / 17) ** 1.7)) s.put(mid + x, top + 25 + y, dim(DEEP, round(x / 15) * 1.1));
  for (let y = 0; y < 10; y++) s.put(mid, top + 41 + y, GOLD);
  return s.outline();
}

/** A shed for one ship out of the water: a gable on two pillars, and in the shade the ram and the painted eye. */
function shipshed(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 12 * 0.86);
  const mid = wide / 2;
  const slope = 0.62;
  for (let x = -4; x < wide + 4; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let t = 0; t < deep; t++) s.put(x, edge + t, dim(SLATE, (x < mid ? 1.08 : 0.76) * (Math.floor((mid + 4 - Math.abs(x - mid)) * 1.1) % 5 === 0 ? 0.74 : 0.96 + hash2(Math.floor(t / 6), x >> 3, 3) * 0.1)));
  }
  const top = (x: number): number => wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
  for (let x = 0; x < wide; x++) for (let y = 0; y < top(x); y++) s.put(x, y, dim(0x2c3050, 0.5 + (y / wall) * 0.6 + (Math.abs(((x + 200) % 16) - 8) < 1 ? 0.14 : 0)));
  // The bow of a trireme on its blocks
  for (let y = 6; y < wall + 6; y++) {
    const v = (y - 6) / wall;
    const half = 3 + Math.sin(Math.min(1, v * 1.1) * 1.5) * mid * 0.46;
    for (let x = -half; x <= half; x++) {
      const k = Math.abs(x) / half;
      const plank = Math.floor((y + k * 9) / 5);
      const c = v > 0.88 ? DEEP : v > 0.8 ? GOLD : v < 0.24 ? 0x3a4a6a : dim(0xb88a58, 0.92 + (plank & 1) * 0.1);
      s.put(mid + x, y, dim(c, (x < 0 ? 0.98 : 0.74) * (1 - k * 0.22)));
    }
  }
  for (const e of [-1, 1]) for (let y = -3; y <= 3; y++) for (let x = -5; x <= 5; x++) if (Math.hypot(x / 5, y / 3) < 1) s.put(mid + e * 12 + x, wall * 0.56 + y, Math.hypot(x, y) < 1.8 ? 0x181420 : Math.hypot(x, y) < 3 ? SKY : 0xffffff);
  for (let y = 0; y < 9; y++) for (let x = -7 + y * 0.3; x <= 7 - y * 0.3; x++) s.put(mid + x, 10 + y, dim(0xc88a3c, (y === 4 ? 0.6 : 1.05) * (x < 0 ? 1.1 : 0.8)));
  for (let y = 0; y < wall + 26; y++) for (let x = -2; x <= 2; x++) s.put(mid + x, 14 + y, dim(y > wall ? GOLD : 0x9a6a3c, x < 0 ? 1.12 : 0.8));
  for (const x of [5, wide - 6]) shaft(s, x, 0, wall - 2, 11);
  for (let x = -3; x < wide + 3; x++) for (let t = 0; t < 8; t++) s.put(x, top(Math.max(0, Math.min(wide - 1, x))) - 5 + t, t === 0 || t === 7 ? dim(MARBLE, t ? 1.06 : 0.7) : knotwork(x < mid ? x : wide - x, t - 1, 6, 0xe8eefc, DEEP));
  return s.outline();
}

/** The great arch at the foot of the avenue. The middle is open. */
function arch(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const mid = wide / 2;
  const half = wide * 0.22;
  const spring = wall * 0.44;
  const stone = blocks(s);
  const deep = Math.round(s.plan.d * 12 * 0.6);
  s.box(-2, wall + 16, wide + 4, deep, (x, y) => (y > deep - 4 || x < 4 || x > wide - 1 ? 0xf6f2f6 : dim(0xdcd8e2, (Math.floor(x / 12) + Math.floor(y / 9)) & 1 ? 0.96 : 1.02)));
  const open = (x: number, y: number): boolean => Math.hypot(x + 0.5 - mid, Math.max(0, y - spring)) < half;
  for (let y = 0; y < wall; y++) for (let x = 0; x < wide; x++) {
    if (open(x, y)) {
      // The vault, seen from below, with a little of the blue sky painted in it
      const d = Math.hypot(x + 0.5 - mid, Math.max(0, y - spring));
      if (y > spring && d > half - 9) s.put(x, y, dim(Math.floor(Math.atan2(y - spring, x - mid) * 7) & 1 ? DEEP : 0xc8d0e4, 0.72));
      continue;
    }
    const d = Math.hypot(x + 0.5 - mid, Math.max(0, y - spring));
    const ring = y > spring && d < half + 9;
    s.put(x, y, ring ? dim(MARBLE, (Math.floor(Math.atan2(y - spring, x - mid) * 9) & 1 ? 0.9 : 1.05) * (d < half + 1.4 ? 0.7 : 1)) : dim(stone(x, y), Math.abs(x - mid) < half + 3 ? 0.9 : 1));
  }
  for (const e of [-1, 1]) for (const k of [0.52, 0.94]) shaft(s, mid + e * (half + (mid - half) * k - 3), 10, wall - 9, 11);
  for (const e of [-1, 1]) s.box(Math.round(mid + e * (half + (mid - half) * 0.5)) - Math.round((mid - half) * 0.5), 0, Math.round(mid - half), 10, (_x, y) => dim(MARBLE, y > 7 ? 1.06 : 0.82));
  // Round pictures over the sides
  for (const e of [-1, 1]) for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
    const d = Math.hypot(x, y);
    if (d > 10.4) continue;
    s.put(mid + e * (half + (mid - half) * 0.73 - 3) + x, wall * 0.62 + y, d > 8.4 ? GOLD : dim(DEEP, 1.04));
  }
  for (const e of [-1, 1]) crescent((x, y, c) => s.put(x, y, c), Math.round(mid + e * (half + (mid - half) * 0.73 - 3)), Math.round(wall * 0.62), 6);
  frieze(s, -4, wide + 8, wall - 9, 15);
  s.box(0, wall + 6, wide, 20, (x, y) => (y === 0 || y > 17 ? dim(MARBLE, y ? 1.06 : 0.74) : y < 4 ? dim(MARBLE, 0.96) : y > 6 && y < 14 && x > wide * 0.16 && x < wide * 0.84 ? knotwork(x, y - 6, 8, GOLD, DEEP) : dim(MARBLE, 0.95)));
  // She stands on top, wings open, and holds the crescent up
  for (let v = 0; v < 54; v++) for (let x = -34; x <= 34; x++) {
    const robe = v < 32 && Math.abs(x) < 7 - v * 0.1 + Math.sin(v * 0.6) * 0.5;
    const head = Math.hypot(x, v - 38) < 4;
    const w = Math.abs(x) - 4;
    const wing = w > 0 && w < 28 && v > 18 + w * 0.34 && v < 33 + Math.sin(Math.min(1, w / 24) * 2.4) * 15 - (w % 5 > 3 ? 3 : 0) - Math.max(0, w - 20) * 1.4;
    const arm = Math.abs(x) < 2 && v > 40 && v < 50;
    if (robe || head || wing || arm) s.put(mid + x, wall + 26 + v, dim(arm || head ? GOLD : MARBLE, (x < 0 ? 1.06 : 0.82) * (wing && w % 5 === 0 ? 0.76 : 1) * (robe && (x + 20) % 3 === 0 ? 0.86 : 1)));
  }
  crescent((x, y, c) => s.put(x, y, c), Math.round(mid), wall + 26 + 56, 6);
  return s.outline();
}

/** Water for the whole city comes over these arches from the hills. */
function aqueduct(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const stone = blocks(s, WARM, 16, 8);
  const low = Math.round(wall * 0.62);
  const tier = (y0: number, y1: number, n: number, pier: number): void => {
    const cell = wide / n;
    for (let y = y0; y < y1; y++) for (let x = 0; x < wide; x++) {
      const u = x - Math.floor(x / cell) * cell - cell / 2;
      const r = cell / 2 - pier;
      const spring = y1 - 8 - r;
      const d = Math.hypot(u, Math.max(0, y - spring));
      if (d < r) {
        // The inside of the arch on its shaded side
        if (u > r - 5 && y < spring) s.put(x, y, dim(WARM, 0.56));
        else if (d > r - 4 && y >= spring) s.put(x, y, dim(WARM, 0.62));
        continue;
      }
      s.put(x, y, dim(stone(x, y), d < r + 4 && y > spring - 2 ? 1.08 : 0.96));
    }
    s.box(0, y1 - 5, wide, 5, (_x, y) => dim(MARBLE, y > 3 ? 1.05 : y === 0 ? 0.66 : 0.92));
  };
  tier(0, low, Math.round(wide / 64), 8);
  tier(low, wall, Math.round(wide / 32), 4);
  s.box(0, wall, wide, 9, (x, y) => (y < 4 ? dim(MARBLE, 0.94) : y > 7 ? dim(MARBLE, 0.86) : (x + y * 3) % 23 < 5 ? 0xd8f0ff : 0x4a8ad0));
  climb(s, Math.round(wide * 0.1), 40, low, low * 0.6, 0xf4f0f8, true);
  return s.outline();
}

/** Rows of marble seats round a half circle, cut into the side of the hill. */
function theatre(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const R = wide / 2;
  const deep = s.plan.d * 12;
  const high = s.plan.h * 16;
  const inner = R * 0.36;
  const rows = 11;
  // The stand itself, solid down to the ground
  for (let x = -R; x <= R; x++) for (let y = 0; y < Math.sqrt(Math.max(0, 1 - (x / R) ** 2)) * deep + high; y++) if (Math.abs(x) > inner || y > 20) s.put(R + x, y, dim(blocks(s, WARM, 16, 8)(x + R, y), 0.72));
  // From the back row down to the front one, so every row stands in front of the one behind it
  for (let i = rows; i >= 0; i--) {
    const r = inner + ((R - inner) * (i + 1)) / (rows + 1);
    const y0 = (high * i) / rows;
    const rise = high / rows;
    for (let x = -r; x <= r; x++) {
      const back = Math.sqrt(Math.max(0, r * r - x * x)) / R;
      const base = back * deep;
      const a = Math.atan2(back * R, x);
      // Stairs between the blocks of seats
      const q = a / (Math.PI / 7);
      const stair = Math.abs(q - Math.round(q)) < 0.045 && i < rows;
      const stone = 0.88 + hash2(Math.round(a * 26), i, 3) * 0.1;
      const lit = 0.8 + 0.24 * Math.max(0, Math.cos(a - 2.2));
      const tread = ((R - inner) / (rows + 1) / R) * deep;
      for (let t = 0; t < tread + 1; t++) s.put(R + x, base + y0 - t, dim(i === rows ? 0xf6f2f6 : WARM, stone * lit * (stair ? 0.82 : 1)));
      for (let v = 0; v < rise + 1; v++) s.put(R + x, base + y0 - tread - v, dim(WARM, stone * lit * (stair ? (v % 3 === 0 ? 1 : 0.7) : 0.7)));
    }
  }
  // A wall and small columns behind the last row
  for (let k = -9; k <= 9; k++) {
    const x = R + (k / 9.4) * R;
    const back = Math.sqrt(Math.max(0, 1 - (k / 9.4) ** 2)) * deep;
    shaft(s, x, high + back - 2, high + back + 24, 6);
  }
  for (let x = -R + 3; x <= R - 3; x++) {
    const back = Math.sqrt(Math.max(0, 1 - (x / R) ** 2)) * deep;
    for (let y = 0; y < 5; y++) s.put(R + x, high + back + 24 + y, dim(MARBLE, y > 3 ? 1.06 : y === 0 ? 0.7 : 0.92));
  }
  // The round floor in front, with the moon laid out in it
  for (let y = 0; y < (inner / R) * deep; y++) for (let x = -inner; x <= inner; x++) {
    const d = Math.hypot(x / inner, y / ((inner / R) * deep));
    if (d > 1) continue;
    s.put(R + x, y, d > 0.9 ? dim(DEEP, 1.02) : d > 0.84 ? GOLD : dim(MARBLE, ((Math.floor(Math.atan2(y, x) * 6) + Math.floor(d * 5)) & 1 ? 0.9 : 1)));
  }
  return s.outline();
}

/** The wall that holds the upper city: blind arches, a railing on top, and green that hangs over the edge. */
function bastion(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const stone = blocks(s, 0xe6e0dc, 22, 10);
  const n = Math.max(1, Math.round(wide / 58));
  const cell = wide / n;
  for (let y = 0; y < wall; y++) for (let x = 0; x < wide; x++) {
    const u = x - Math.floor(x / cell) * cell - cell / 2;
    const r = cell / 2 - 12;
    const d = Math.hypot(u, Math.max(0, y - (wall - 16 - r)));
    const pier = Math.abs(u) > cell / 2 - 5;
    s.put(x, y, d < r ? dim(stone(x, y), d > r - 3 ? 0.62 : 0.78) : dim(stone(x, y), pier ? 1.06 : d < r + 4 && y > wall - 18 - r ? 1.04 : 0.96));
  }
  // Water runs from a lion's mouth into a basin, in one arch of three
  for (let i = 0; i < n; i++) {
    if ((i + s.plan.look) % 3 !== 1) continue;
    const cx = Math.round(cell * (i + 0.5));
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (Math.hypot(x, y) < 6.4) s.put(cx + x, wall * 0.5 + y, dim(GOLD, Math.hypot(x, y) > 4.4 ? 0.74 : Math.abs(Math.abs(x) - 2) < 0.8 && y === 1 ? 0.3 : 1.02));
    for (let y = 8; y < wall * 0.5 - 4; y++) for (let x = -2; x <= 2; x++) s.put(cx + x, y, (y + x * 2) % 5 < 2 ? 0xe8f6ff : 0x8ac0f0);
    s.box(cx - 17, 0, 34, 10, (x, y) => (y > 7 ? (x < 3 || x > 30 ? MARBLE : 0x5a9ae0) : dim(MARBLE, y === 0 ? 0.7 : 0.94)));
  }
  s.box(-2, wall - 5, wide + 4, 6, (_x, y) => dim(MARBLE, y > 4 ? 1.06 : y === 0 ? 0.66 : 0.92));
  s.box(0, wall + 1, wide, 13, (x, y) => (y > 9 || y < 2 ? dim(MARBLE, y > 11 ? 1.06 : 0.92) : x % 7 < 4 ? dim(MARBLE, [0.86, 1.02, 0.96, 0.74][x % 7]!) : 0x8a96b4));
  for (let i = 0; i < n + 1; i++) s.box(Math.round(i * cell) - (i === n ? 8 : 0), wall + 1, 8, 17, (x, y) => dim(MARBLE, y > 13 ? 1.08 : x < 4 ? 1.02 : 0.82));
  for (let i = 0; i < n; i++) if (hash2(i, s.plan.look, 7) > 0.35) climb(s, Math.round(cell * (i + 0.12)), Math.round(cell * 0.5), wall + 9, wall * 0.62, [ROSE, 0xf4f0f8, 0xc890e8][i % 3]!, true);
  return s.outline();
}

/** Three vaults side by side, warm air over them. */
function baths(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 12 * 0.7);
  const third = wide / 3;
  for (let i = 0; i < 3; i++) for (let x = 0; x < third; x++) {
    const k = ((x + 0.5) / third) * 2 - 1;
    const bow = Math.sqrt(Math.max(0, 1 - k * k)) * third * 0.42;
    for (let t = 0; t < deep; t++) s.put(i * third + x, wall + bow + t, dim(SLATE, round(k) * 1.12 * (t % 7 === 0 ? 0.8 : 1) * (0.94 + hash2(Math.floor(k * 9), Math.floor(t / 7), i) * 0.1)));
  }
  const foot = steps(s, wide, 3, 6);
  const stone = blocks(s, WARM);
  for (let x = 0; x < wide; x++) {
    const i = Math.min(2, Math.floor(x / third));
    const k = ((x - i * third + 0.5) / third) * 2 - 1;
    const top = wall + Math.sqrt(Math.max(0, 1 - k * k)) * third * 0.42;
    for (let y = foot; y < top; y++) s.put(x, y, top - y < 4 ? dim(MARBLE, top - y < 2 ? 1.08 : 0.8) : stone(x, y));
    // Half-round windows with coloured glass
    const d = Math.hypot(k * third * 0.5, Math.max(0, 1));
    for (let y = 0; y < third * 0.3; y++) if (Math.hypot(k * third * 0.5, y) < third * 0.3) s.put(x, wall - 2 + y, Math.hypot(k * third * 0.5, y) > third * 0.27 || Math.abs(k) < 0.02 ? MARBLE : [0x5a9ae0, 0x9ad0f0, 0xe8c060, 0x4a78c8][Math.floor((Math.atan2(y, k) / Math.PI) * 8) & 3]!);
    void d;
  }
  for (let i = 0; i < 3; i++) (i === 1 ? gateway(s, Math.round(third * 1.5) - 10, foot, 20, Math.round(wall * 0.56)) : arched(s, Math.round(third * (i + 0.5)) - 6, foot + 9, 12, Math.round(wall * 0.42)));
  for (let i = 0; i < 4; i++) shaft(s, Math.min(wide - 6, Math.max(6, third * i)), foot, wall - 4, 9);
  s.box(-3, wall - 8, wide + 6, 8, (x, y) => (y < 1 || y > 6 ? dim(MARBLE, y ? 1.06 : 0.7) : knotwork(x, y - 1, 6, 0xe8eefc, DEEP)));
  s.p.smoke.push({ x: third * 0.5, y: wall + deep * 0.7 }, { x: third * 2.5, y: wall + deep * 0.7 });
  return s.outline();
}

/** Marble people on tall stones: 0 the one with wings, 1 a rider, 2 a captain with a spear. */
function monument(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const mid = wide / 2;
  const { look } = s.plan;
  const base = Math.round(s.plan.h * 16 * 0.42);
  s.box(0, 0, wide, 6, (_x, y) => dim(MARBLE, y > 4 ? 1.06 : 0.8));
  s.box(4, 6, wide - 8, base - 6, (x, y) => (y > 6 && y < 13 && x > 3 && x < wide - 12 ? knotwork(x, y - 6, 7, GOLD, DEEP) : dim(blocks(s)(x, y), x > wide * 0.62 ? 0.82 : 1)));
  s.box(1, base, wide - 2, 5, (_x, y) => dim(MARBLE, y > 3 ? 1.08 : y === 0 ? 0.7 : 0.94));
  const y0 = base + 5;
  const put = (x: number, y: number, k = 1, c = MARBLE): void => s.put(mid + x, y0 + y, dim(c, k));
  if (look === 1) {
    // A horse on three legs, and somebody who sits on it as if born there
    for (let y = 0; y < 14; y++) for (const [x, bend] of [[-9, 0.1], [-6, -0.05], [8, 0.02], [11, 0.5]] as const) for (let w = 0; w < 3; w++) if (!(x === 11 && y < 6)) put(x + w + bend * (y - 7), y, w === 0 ? 1.05 : 0.8);
    for (let y = -7; y <= 7; y++) for (let x = -13; x <= 13; x++) if (Math.hypot(x / 13, y / 6.4) < 1) put(x, 19 + y, 0.9 + y * 0.025 - x * 0.008);
    for (let k = 0; k < 15; k++) for (let w = -4; w <= 4; w++) if (Math.abs(w) < 4.4 - k * 0.12) put(11 + k * 0.42 + w * 0.6, 22 + k, w < 0 ? 1.06 : 0.8);
    for (let x = 0; x < 10; x++) for (let y = -2; y < 3 - x * 0.18; y++) put(16 + x, 34 + y - x * 0.4, 0.96);
    for (let y = 0; y < 17; y++) for (let x = -4; x <= 4; x++) if (Math.abs(x) < 4.4 - y * 0.06) put(x - 1, 25 + y, x < 0 ? 1.06 : 0.8);
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (Math.hypot(x, y) < 3.8) put(x - 1, 45 + y, x < 0 ? 1.08 : 0.84);
    for (let k = 0; k < 24; k++) put(4 + k * 0.5, 34 + k * 0.9, 1, GOLD);
  } else {
    for (let y = 0; y < 40; y++) for (let x = -9; x <= 9; x++) {
      const w = y < 24 ? 7.4 - y * 0.12 + Math.sin(y * 0.4) * 0.5 : 5.2 - Math.abs(y - 32) * 0.12;
      if (Math.abs(x) < w) put(x, y, (x < -1 ? 1.08 : x > 3 ? 0.74 : 0.95) * (y < 24 && (x + 20) % 3 === 0 ? 0.84 : 1));
    }
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (Math.hypot(x, y) < 4.6) put(x, 46 + y, x < 0 ? 1.08 : 0.82);
    if (look === 0) {
      for (const e of [-1, 1]) for (let w = 0; w < 24; w++) for (let y = 0; y < 34; y++) {
        const top = 38 + Math.sin(Math.min(1, w / 20) * 2.3) * 17;
        const low = 20 + w * 0.7 + (w % 5 > 2 ? 2 : 0);
        const Y = low + y;
        if (Y < top) put(e * (5 + w), Y, (e < 0 ? 1.04 : 0.8) * (w % 5 === 0 ? 0.76 : 1) * (y % 9 === 0 ? 0.9 : 1));
      }
      for (let y = 0; y < 13; y++) put(0, 51 + y, 1, GOLD);
      crescent((x, y, c) => s.put(x, y, c), Math.round(mid), y0 + 68, 5);
    } else {
      for (let y = 0; y < 62; y++) for (let w = 0; w < 2; w++) put(11 + w, y, w ? 0.8 : 1.05, y > 54 ? GOLD : MARBLE);
      for (let y = -9; y <= 9; y++) for (let x = -7; x <= 7; x++) if (Math.hypot(x / 7, y / 9) < 1) put(x - 10, 20 + y, Math.hypot(x / 7, y / 9) > 0.8 ? 0.8 : 1, Math.hypot(x / 7, y / 9) > 0.8 ? GOLD : DEEP);
      for (let y = 0; y < 7; y++) for (let x = -3; x <= 3; x++) if (Math.abs(x) < 3.4 - y * 0.3) put(x, 50 + y, 1, GOLD);
    }
  }
  return s.outline();
}

/** A walk under vines: thin white columns, beams, and grapes. */
function pergola(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 12);
  const n = Math.max(3, Math.round(wide / 28));
  for (let i = 0; i < n; i++) shaft(s, 5 + ((wide - 10) / (n - 1)) * i, deep, wall + deep, 5, 0xc8c8d8);
  s.box(0, wall, wide, deep, (x, y) => {
    const beam = x % 12 < 2 || y % 11 < 2;
    const r = clouds(x * 0.11, y * 0.13, s.plan.look + 3, 2) + hash2(x >> 1, y >> 1, 4) * 0.34;
    if (r > 0.5) return hash2(x, y, 8) > 0.94 ? 0xf4f0f8 : hash2(x >> 1, y >> 1, 6) > 0.9 ? 0x8a5ab8 : dim(GREEN, 0.6 + hash2(x >> 1, y >> 1, 9) * 0.56);
    return beam ? 0xe4dccc : dim(0x6a8a5a, 0.72);
  });
  for (let i = 0; i < n; i++) shaft(s, 5 + ((wide - 10) / (n - 1)) * i, 0, wall, 6);
  s.box(-2, wall - 3, wide + 4, 4, (x, y) => dim(0xe8e0d0, (y > 2 ? 1.06 : 0.84) * (x % 14 === 0 ? 0.8 : 1)));
  climb(s, 0, wide, wall, 17, 0x9a6ac8, true);
  // A marble seat in the shade
  s.box(Math.round(wide * 0.36), 0, Math.round(wide * 0.28), 7, (x, y) => (y > 4 ? dim(MARBLE, 1.02) : x < 4 || x > wide * 0.28 - 5 ? dim(MARBLE, 0.8) : 0x5a7a50));
  return s.outline();
}

type Style = { make: Athanor; tall: (p: BuildingPlan) => number };
export const WHITE_CITY: Partial<Record<BuildingPlan['style'], Style>> = {
  great_temple: { make: greatTemple, tall: (p) => p.h * 16 + p.w * 8 * 0.38 + p.d * 9.6 + 44 },
  library: { make: library, tall: (p) => p.h * 16 + p.d * 7.2 + p.w * 16 * 0.21 + 60 },
  tholos: { make: tholos, tall: (p) => p.h * 16 + p.w * 8 * 1.3 + 40 },
  longhall: { make: longhall, tall: (p) => p.h * 16 + p.w * 8 * 1.28 + p.d * 9.6 + 14 },
  townhouse: { make: townhouse, tall: (p) => p.h * 16 + p.d * 8.64 + 44 },
  gallery: { make: gallery, tall: (p) => p.h * 16 + p.d * 9.6 + 8 },
  lighthouse: { make: lighthouse, tall: (p) => p.h * 16 + 74 },
  shipshed: { make: shipshed, tall: (p) => p.h * 16 + p.w * 8 * 0.62 + p.d * 10.4 + 34 },
  arch: { make: arch, tall: (p) => p.h * 16 + 110 },
  aqueduct: { make: aqueduct, tall: (p) => p.h * 16 + 12 },
  theatre: { make: theatre, tall: (p) => p.h * 16 + p.d * 12 + 34 },
  upper_wall: { make: bastion, tall: (p) => p.h * 16 + 22 },
  baths: { make: baths, tall: (p) => p.h * 16 + p.w * 2.4 + p.d * 8.4 + 16 },
  monument: { make: monument, tall: (p) => p.h * 16 * 0.42 + 92 },
  pergola: { make: pergola, tall: (p) => p.h * 16 + p.d * 12 + 10 },
};
