import { hash2 } from '../core/rng';
import type { BuildingPicture, BuildingPlan, Site } from './buildings';
import { dim, mix } from './colour';
import { hanging, narrow, type FlagKind } from './flags';
import { ashlar, carving, drystone, mossy, rubble, slate, thatch, turf, type Paint } from './masonry';
import { clouds } from './noise';

// The houses of Midstad, each after a real place. The outer ring is the Highlands: thatch, turf, dry stone, tower houses
// and brochs. The second ring is the old town of Edinburgh: tall soot-black tenements with crow steps, corbelled turrets
// and forests of chimney pots. The third is Dublin: Georgian terraces, a cathedral, and round towers with pointed caps.

export type Roof = (u: number, t: number, lit: number) => number;
const FIRE = [0x7a1c14, 0xd8481c, 0xff9a34, 0xffe08a];
const PALE = 0xb4a898;

// ---- What every house needs ----

/** Has the fire eaten this part of the roof? */
export function lost(s: Site, x: number, t: number, wide: number, deep: number): boolean {
  const { burn, look } = s.plan;
  if (!burn || burn > 2) return burn === 3 && Math.hypot(x / wide - 0.62, (t / deep - 0.5) * 0.8) < 0.16 + clouds(x * 0.1, t * 0.1, look, 2) * 0.1;
  const v = clouds(x * 0.055 + look * 3, t * 0.07, look + 40, 2);
  const mid = 1 - Math.hypot((x / wide - 0.5) * 1.5, (t / deep - 0.55) * 1.3);
  return v * 0.7 + mid * (burn === 2 ? 0.95 : 0.6) > (burn === 2 ? 0.72 : 0.7);
}
export function inside(s: Site, x: number, y: number, u: number, t: number): void {
  const { burn } = s.plan;
  const beam = Math.abs((((u % 13) + 13) % 13) - 6) < 1.4 || Math.abs((((t % 17) + 17) % 17) - 8) < 1.2;
  const hot = clouds(u * 0.12, t * 0.12, 71, 2);
  const c = beam ? 0x1c1016 : burn === 1 ? FIRE[Math.min(3, Math.floor(hot * 4.2))]! : mix(0x1a0e14, 0x5a1c18, Math.max(0, hot - 0.4) * (burn === 2 ? 1.6 : 0.2));
  s.put(x, y, c);
  if (!beam && burn < 3 && (burn === 1 || hot > 0.62)) s.shine(x, y, c, burn === 1 ? 230 : 130);
}
/** Fires on what burns, soot and a hole on what has burnt. */
export function ablaze(s: Site, wide: number, wall: number, deep: number): void {
  const n = Math.max(2, Math.round(wide / 34));
  if (s.plan.burn === 1) for (let i = 0; i < n; i++) s.fire(wide * (0.16 + (0.68 * i) / Math.max(1, n - 1)), wall + deep * (0.2 + 0.45 * hash2(i, s.plan.look, 5)), i % 2 ? 'medium' : 'large');
  else if (s.plan.burn === 2) s.fire(wide * 0.45, wall + deep * 0.25, 'medium');
}
/** A small deep window with a stone frame. Some have light in them. */
export function pane(s: Site, x: number, y: number, w: number, h: number, frame = PALE, bars = true): void {
  const { burn } = s.plan;
  const lit = burn === 1 || (burn !== 2 && burn !== 4 && hash2(x | 0, y | 0, s.plan.look + 3) > 0.62);
  if (burn === 1 || burn === 2) for (let j = 0; j < 12; j++) for (let i = -1; i <= w; i++) if (hash2(x + i, y + j, 5) > 0.3 + j * 0.055) s.put(x + i, y + h + 1 + j, mix(0x1c1218, 0x4a3a40, j / 14));
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    if (i < 0 || j < 0 || i >= w || j >= h) {
      s.put(x + i, y + j, dim(frame, j >= h ? 1.12 : j < 0 ? 1.0 : i < 0 ? 0.9 : 0.66));
      continue;
    }
    const cross = bars && (i === w >> 1 || j === Math.round(h * 0.52));
    if (lit) {
      const c = burn === 1 ? FIRE[Math.min(3, Math.floor((hash2(x + i, y + j, 9) * 0.4 + (1 - j / h) * 0.7) * 3.4))]! : cross ? 0x8a5420 : j > h * 0.6 ? 0xffd88a : 0xffba5c;
      s.put(x + i, y + j, c);
      if (!cross) s.shine(x + i, y + j, 0xffb050, burn ? 255 : 150);
    } else s.put(x + i, y + j, burn === 2 ? 0x120a10 : cross ? 0x5a5450 : j > h - 2 ? 0x14121c : i < 1 ? 0x1c1a28 : 0x2c2c40);
  }
}
/** A plank door in a stone frame, with iron bands. */
export function plankDoor(s: Site, x: number, w: number, h: number, wood: number, round = false, y0 = 0, frame = PALE): void {
  const open = s.plan.burn === 2;
  for (let j = 0; j < h + 2; j++) for (let i = -2; i < w + 2; i++) {
    const up = round ? Math.max(0, j - (h - w / 2)) : 0;
    const d = Math.hypot(i + 0.5 - w / 2, up);
    const out = round ? d > w / 2 : i < 0 || i >= w || j >= h;
    if (out) {
      if (round ? d <= w / 2 + 2 : true) s.put(x + i, y0 + j, dim(frame, (round && up ? Math.floor(Math.atan2(up, i + 0.5 - w / 2) * 4) : Math.floor(j / 6)) & 1 ? 0.88 : 1.08));
      continue;
    }
    s.put(x + i, y0 + j, open ? 0x140c10 : i % 4 === 0 ? dim(wood, 0.55) : dim(wood, 0.82 + hash2(i, j >> 3, 4) * 0.28));
  }
  if (!open) {
    for (const k of [0.24, 0.72]) for (let i = 1; i < w - 1; i++) s.put(x + i, y0 + Math.round(h * k), 0x34343e);
    s.put(x + w - 3, y0 + Math.round(h * 0.45), 0xd8b050);
  }
}
/** A roof that slopes toward us, its ridge along the back. */
export function slope(s: Site, x0: number, wide: number, y0: number, deep: number, roof: Roof, over = 4, whole = false): void {
  for (let t = 0; t < deep; t++) for (let x = -over; x < wide + over; x++) {
    if (!whole && t > 5 && t < deep - 4 && lost(s, x + over, t, wide + over * 2, deep)) {
      inside(s, x0 + x, y0 + t, x + 40, t);
      continue;
    }
    const lit = 0.8 + (t / deep) * 0.36;
    s.put(x0 + x, y0 + t, t < 2 ? dim(roof(x + 60, t, 1), 0.46) : t > deep - 3 ? dim(roof(x + 60, t, 1), 1.24) : roof(x + 60, t, lit));
  }
}
/** A front with a gable: the ridge runs away from us. `step` is the size of the crow steps, 0 for a plain edge. */
export function gable(s: Site, x0: number, wide: number, wall: number, pitch: number, deep: number, roof: Roof, face: Paint, step: number, cap = PALE): number {
  const mid = wide / 2;
  const apex = wall + mid * pitch;
  for (let x = -3; x < wide + 3; x++) {
    const edge = apex - Math.abs(x + 0.5 - mid) * pitch;
    const left = x + 0.5 < mid;
    for (let t = 0; t < deep; t++) {
      if (t > 4 && t < deep - 3 && lost(s, x + 3, t, wide + 6, deep)) inside(s, x0 + x, edge + t, x + 40, t);
      else s.put(x0 + x, edge + t, t > deep - 3 ? dim(roof(x, t, 1), 0.5) : roof(t + 30, (mid + 3 - Math.abs(x + 0.5 - mid)) * 1.15, left ? 1.06 : 0.7));
    }
  }
  for (let x = 0; x < wide; x++) {
    const off = Math.abs(x + 0.5 - mid);
    const raw = (mid - off) * pitch;
    const top = step ? Math.ceil((mid - off) / step) * step * pitch + 3 : raw;
    for (let y = 0; y < top; y++) s.put(x0 + x, wall + y, step && y > top - 3 ? dim(cap, x + 0.5 < mid ? 1.12 : 0.92) : dim(face(x, wall + y), (x + 0.5 < mid ? 1 : 0.86) * (step && y > top - 5 ? 0.76 : 1)));
    if (!step) for (let t = 0; t < 3; t++) s.put(x0 + x, wall + top - t, t === 0 ? dim(cap, 1) : dim(cap, 0.55));
  }
  return apex;
}
/** A chimney with a row of clay pots, and a little smoke stain. */
export function stack(s: Site, x: number, y: number, w: number, h: number, pots: number, stone: Paint): void {
  if (!s.p.smoke.length) s.p.smoke.push({ x: x + w / 2, y: y + h + 5 });
  s.box(x, y, w, h, (i, j) => (j > h - 3 ? dim(PALE, j > h - 2 ? 1.05 : 0.7) : dim(stone(i + x, j + y), i < w * 0.5 ? 1 : 0.7)));
  for (let k = 0; k < pots; k++) {
    const px = Math.round(x + ((k + 0.5) / pots) * w - 1.5);
    s.box(px, y + h, 3, 5, (i, j) => dim(j > 3 ? 0x5a3428 : 0xb06a48, i === 0 ? 1.1 : i === 2 ? 0.66 : 0.92));
  }
}
/** A round corner turret that hangs on corbels, with a pointed slate cap. */
export function bartizan(s: Site, cx: number, y: number, r: number, h: number, stone: Paint, roof: Roof, high: number, light = true): void {
  for (let j = 0; j < h; j++) {
    const w = j < 11 ? 1.5 + (j / 11) * (r - 1.5) : r;
    for (let x = -w; x <= w; x++) s.put(cx + x, y + j, dim(stone(x * 1.3 + 90 + cx, y + j), (0.56 + 0.62 * Math.max(0, Math.cos((x / r + 0.4) * 1.3))) * (j < 11 && j % 4 === 0 ? 0.66 : 1)));
  }
  if (light) pane(s, Math.round(cx) - 1, y + Math.round(h * 0.55), 3, 6, PALE, false);
  spire(s, cx, y + h, r + 2, high, roof);
}
/** A pointed round roof with a gilded tip. */
export function spire(s: Site, cx: number, y: number, r: number, h: number, roof: Roof, bell = 0.92): void {
  for (let j = 0; j < h; j++) {
    const w = r * (1 - j / h) ** bell;
    for (let x = -w; x <= w; x++) s.put(cx + x, y + j - Math.sqrt(Math.max(0, 1 - (x / (r + 0.1)) ** 2)) * 2.4, roof(x * (r / Math.max(2, w)) + 40, j, 0.6 + 0.6 * Math.max(0, Math.cos((x / r + 0.45) * 1.4))));
  }
  for (let j = 0; j < 6; j++) s.put(cx, y + h - 1 + j, j > 3 ? 0xe8c060 : 0x8a6a30);
}
/** Hangs a flag or a narrow banner on a front. */
export function drape(s: Site, cx: number, top: number, kind: FlagKind, slim = true): void {
  const p = slim ? narrow(0.1, kind) : hanging(0.1, kind);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = (y * p.w + x) * 4;
    if (p.px[i + 3]) s.put(cx - p.w / 2 + x, top - y, (p.px[i]! << 16) | (p.px[i + 1]! << 8) | p.px[i + 2]!);
  }
}
/** A board with a picture, hung on an iron arm. */
export function signboard(s: Site, x: number, y: number, kind: number): void {
  for (let i = 0; i < 12; i++) s.put(x + i, y + 11, 0x26222a);
  const board = [0x2f6a44, 0x8a3030, 0x2c4a80, 0xa87828, 0x5a3a70][kind % 5]!;
  const ART = [['.####.', '#....#', '######', '#.##.#', '.####.'], ['..##..', '.####.', '######', '.####.', '..##..'], ['#....#', '##..##', '.####.', '..##..', '.####.'], ['######', '#.##.#', '#.##.#', '.####.', '..##..'], ['..#...', '.###..', '#####.', '..#...', '.###..']][kind % 5]!;
  s.box(x + 2, y, 10, 9, (i, j) => (i === 0 || j === 0 || i === 9 || j === 8 ? 0xd8b050 : ART[6 - j]?.[i - 2] === '#' ? 0xf0dca0 : board));
}
/** Barrels, crates and sacks beside a door. */
export function clutter(s: Site, x: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const r = hash2(k, x | 0, s.plan.look);
    if (r > 0.5) s.box(x + k * 9, 0, 8, 10, (i, j) => (j % 5 === 1 ? 0x4a4450 : dim(0x8a5c38, [0.7, 1, 1.15, 1.1, 1, 0.86, 0.7, 0.56][i]!)));
    else s.box(x + k * 9, 0, 9, 8, (i, j) => (i === 0 || j === 0 || i === 8 || j === 7 || i === j ? 0x5a3c28 : 0x9a7048));
  }
}

const SLATES = [0x4e586c, 0x5a5a68, 0x465462, 0x5c5464];
const HARL = [0xc8bca8, 0xb8a890, 0xccb898, 0xb4b0a8];

// ---- The outer ring: the Highlands ----

/** A long low house of dry stone with round corners. The thatch is held down with ropes and stones. */
function blackhouse(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12 * 1.02);
  const stone = mossy(drystone(0x8a8894, look + 3), wall, look, 1.3);
  const roof = look % 3 === 1 ? turf(look) : thatch([0x9a8250, 0x8a7648, 0xa08a58][look % 3]!, look);
  // The roof has round ends, and sits inside the thick wall
  for (let t = 0; t < deep; t++) {
    const k = t / deep;
    const cut = Math.max(0, 9 - t * 0.8) + (k > 0.6 ? ((k - 0.6) / 0.4) ** 2 * 13 : 0);
    for (let x = 3 + cut; x < wide - 3 - cut; x++) {
      if (t > 4 && t < deep - 4 && lost(s, x, t, wide, deep)) inside(s, x, wall - 3 + t, x, t);
      else s.put(x, wall - 3 + t, t < 2 ? 0x4a3c28 : roof(x, t, 0.78 + 0.5 * Math.sin(k * 2.3) * (1 - Math.abs(x / wide - 0.5) * 0.5)));
    }
  }
  if (!s.plan.burn) for (let i = 0; i < wide / 13; i++) {
    const x = 9 + i * 13;
    if (x < wide - 9) s.box(x, wall - 1, 4, 3, (a, b) => dim(0x8a8890, b > 1 ? 1.15 : a > 2 ? 0.6 : 0.86));
  }
  for (let y = 0; y < wall; y++) {
    const cut = y < 3 ? 1 : 0;
    for (let x = cut; x < wide - cut; x++) {
      // Round corners: the light turns away at both ends
      const e = Math.min(x, wide - 1 - x);
      s.put(x, y, dim(stone(x, y), (e < 9 ? (x < wide / 2 ? 0.82 + e * 0.03 : 0.52 + e * 0.05) : 1) * (y > wall - 3 ? 1.12 : 1)));
    }
  }
  const door = Math.round(wide * (0.3 + hash2(look, 4) * 0.35));
  plankDoor(s, door, 12, Math.min(wall - 4, 22), [0x6a4a34, 0x3a5a4a, 0x5a3a34][look % 3]!, false);
  for (const k of [0.12, 0.82]) if (Math.abs(wide * k - door) > 18) pane(s, Math.round(wide * k), Math.round(wall * 0.36), 6, 6);
  if (look % 2) clutter(s, door + 18, 2);
  if (!s.plan.burn) for (let i = 0; i < 5; i++) s.put(wide * 0.72 + i, wall + deep * 0.72 + (i % 2), 0x2a2224);
  ablaze(s, wide, wall, deep);
}

/** A cottage with its gable to the street, half sunk in its own turf. */
function croft(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const lime = look % 2 === 0;
  const laid = lime ? s.plaster(HARL[look % 4]!) : mossy(rubble(0x8c8a92, look + 5), wall, look);
  const roof = look % 3 === 0 ? turf(look) : look % 3 === 1 ? thatch(0x9a8450, look) : slate(SLATES[look % 4]!, look);
  gable(s, 0, wide, wall, 1.02, deep, roof, laid, 0, 0x7a6248);
  s.box(0, 0, wide, wall, (x, y) => (y < 7 ? dim(rubble(0x7c7a84, look, 9, 6)(x, y), 0.9) : dim(laid(x, y), x > wide - 5 ? 0.76 : 1)));
  const mid = wide / 2;
  plankDoor(s, Math.round(mid - 6), 12, Math.min(wall - 2, 23), [0x3a5a7a, 0x7a3a34, 0x4a6a44, 0x6a4a34][look % 4]!);
  if (wide > 58) for (const x of [7, wide - 14]) pane(s, x, 11, 7, 8);
  pane(s, Math.round(mid - 3), wall + 7, 6, 8);
  stack(s, Math.round(mid - 5), Math.round(wall + mid * 1.02 + deep * 0.72), 10, 11, 1, rubble(0x8a8890, 4, 7, 5));
  if (look % 3 === 2) clutter(s, wide - 20, 2);
  ablaze(s, wide, wall + mid * 0.6, deep);
}

/** A lord's tower: four floors of field stone, crow steps, two hanging turrets. */
function towerhouse(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = mossy(look % 2 ? rubble(0x9a9294, look + 2, 13, 8) : rubble(0x8a8a98, look + 2, 14, 9), wall, look, 0.9);
  const roof = slate(SLATES[look % 4]!, look);
  const g = wide - 16;
  gable(s, 8, g, wall, 1.0, Math.round(deep * 0.86), roof, stone, 6);
  s.box(0, 0, wide, wall, (x, y) => dim(stone(x, y), (x < 3 ? 1.14 : x > wide - 6 ? 0.66 : 1) * (0.78 + (0.28 * y) / wall)));
  // The edge of the roof walk, on corbels
  for (let x = -2; x < wide + 2; x++) for (let y = 0; y < 8; y++) if (y > 4 || (x + 40) % 9 < 5) s.put(x, wall - 7 + y, dim(PALE, y > 5 ? 1.08 : y > 4 ? 0.62 : 0.8));
  plankDoor(s, Math.round(wide * 0.36), 13, 24, 0x5a3c2c, true);
  s.box(Math.round(wide * 0.36) - 3, 28, 19, 9, carving(19, 9, mix(PALE, 0x9a9284, 0.4), look));
  const floors = Math.max(2, Math.floor((wall - 34) / 22));
  for (let f = 0; f < floors; f++) for (const k of [0.2, 0.66]) if (hash2(f, look + k * 9, 8) > 0.24) pane(s, Math.round(wide * k), 40 + f * 22, 6, 9);
  pane(s, Math.round(wide / 2 - 3), wall + 8, 6, 9);
  for (const [cx, on] of [[3, true], [wide - 4, look % 3 > 0]] as const) if (on) bartizan(s, cx, wall - 20, 9, 36, stone, roof, 20);
  stack(s, Math.round(wide / 2 - 8), Math.round(wall + g * 0.5 + deep * 0.62), 16, 14, 3, stone);
  if (look % 2 === 0) drape(s, wide * 0.8, wall * 0.72, 'knot');
  ablaze(s, wide, wall + 20, deep);
}

/** A tower of dry stone without a window, wider at the foot than at the top. Nobody remembers who built the brochs. */
function broch(s: Site): void {
  const { w, h, look } = s.plan;
  const r = w * 8;
  const top = Math.round(h * 16);
  const stone = mossy(drystone(0x8e8a90, look + 11), top, look, 1.4);
  for (let y = 0; y < top; y++) {
    const k = y / top;
    const rr = r * (1 - 0.3 * k ** 0.75 * (1.18 - 0.18 * k));
    // One side of an old broch has come down
    const gone = s.plan.burn ? Math.max(0, (k - 0.45) * 60) : 0;
    for (let x = -rr; x <= rr - gone; x++) {
      const q = x / rr;
      if (y < (1 - Math.sqrt(Math.max(0, 1 - q * q))) * 8) continue;
      s.put(r + x, y, dim(stone(Math.asin(Math.max(-1, Math.min(1, q))) * rr + 300, y), 0.52 + 0.68 * Math.max(0, Math.cos((q + 0.42) * 1.3))));
    }
  }
  const R = r * 0.7;
  if (!s.plan.burn) for (let y = -R * 0.32; y <= R * 0.32; y++) for (let x = -R; x <= R; x++) {
    const e = Math.hypot(x / R, y / (R * 0.32));
    if (e <= 1) s.put(r + x, top + y, e < 0.7 ? dim(0x221c28, 0.8 + (y / R) * 0.6 + hash2(x >> 1, y >> 1, 3) * 0.3) : dim(stone(x + 200, y + 50), 1.2));
  }
  for (let y = 0; y < 19; y++) for (let x = -7; x <= 7; x++) if (Math.abs(x) <= 7 - y * 0.1) s.put(r - 5 + x, y + 2, y > 15 ? dim(PALE, 1.0) : 0x100c16);
  for (const [x, k] of [[r * 0.3, 0.55], [-r * 0.35, 0.72]] as const) s.box(Math.round(r + x), Math.round(top * k), 3, 6, () => 0x14101a);
}

/** A long house for a company of soldiers: field stone, slate, a row of doors and a banner. */
function barracks(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = mossy(rubble(0x8c8a96, look + 9, 14, 8), wall, look, 0.8);
  slope(s, 0, wide, wall - 3, deep, slate(SLATES[look % 4]!, look));
  s.box(0, 0, wide, wall - 3, (x, y) => dim(stone(x, y), x > wide - 5 ? 0.72 : 0.96));
  for (let x = 0; x < wide; x++) for (let y = 0; y < 3; y++) s.put(x, wall - 6 + y, dim(PALE, 0.7 + y * 0.16));
  const n = Math.max(2, Math.round(wide / 34));
  for (let i = 0; i < n; i++) {
    const x = Math.round((wide / n) * (i + 0.5));
    if (i % 3 === 1) plankDoor(s, x - 7, 14, 24, 0x5a4030, true);
    else pane(s, x - 4, 9, 8, 10);
    if (wall > 52) pane(s, x - 3, 34, 6, 9);
  }
  for (const k of [0.14, 0.5, 0.86]) stack(s, Math.round(wide * k) - 7, wall + deep - 12, 14, 13, 2, rubble(0x8a8890, 5, 7, 5));
  drape(s, Math.round((wide / n) * 1.5), wall - 6, 'knot');
  ablaze(s, wide, wall, deep);
}

/** Where the grain of the whole city lies: tall and blind, with a hoist under the roof and hay at the door. */
function granary(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = mossy(rubble(0x988e88, look + 4, 13, 8), wall, look, 0.7);
  const apex = gable(s, 0, wide, wall, 0.86, deep, slate(SLATES[look % 4]!, look), stone, 7);
  s.box(0, 0, wide, wall, (x, y) => dim(stone(x, y), x < 3 ? 1.12 : x > wide - 5 ? 0.7 : 0.98));
  const mid = wide / 2;
  plankDoor(s, Math.round(mid - 13), 26, 30, 0x6a4c34, true);
  // A loading door on every floor, one above the other
  for (let y = 44; y < wall + 8; y += 26) {
    plankDoor(s, Math.round(mid - 7), 14, 17, 0x7a5638, false, y);
    for (const x of [Math.round(wide * 0.13), Math.round(wide * 0.8)]) for (let j = 0; j < 12; j++) s.box(x, y + 2 + j, 7, 1, () => (j % 3 === 0 ? 0x5a4634 : 0x1a141c));
  }
  s.box(Math.round(mid - 2), Math.round(apex - 14), 4, 5, () => 0x4a3428);
  for (let y = 0; y < 30; y++) s.put(mid + 1, apex - 16 - y, 0x8a7a58);
  s.box(Math.round(mid - 4), Math.round(apex - 54), 11, 9, (i, j) => dim(0xb89a60, 0.75 + (i > 6 ? -0.1 : 0.15) + (j > 6 ? 0.1 : 0)));
  for (const x of [4, wide - 22]) s.box(x, 0, 18, 9 + (x > 10 ? 5 : 0), (i, j) => dim(0xc8a452, 0.72 + hash2(i, j >> 1, 6) * 0.42));
  ablaze(s, wide, wall, deep);
}

/** Open to the street, with the fire inside for everybody to see. */
function smithy(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = mossy(rubble(0x84808a, look + 6, 14, 8), wall, look, 0.7);
  slope(s, 0, wide, wall - 3, deep, look % 2 ? slate(0x4a5060, look) : turf(look));
  s.box(0, 0, wide, wall - 3, (x, y) => dim(stone(x, y), 0.94));
  const a = Math.round(wide * 0.2);
  const b = Math.round(wide * 0.86);
  const glow = !s.plan.burn || s.plan.burn === 1;
  for (let y = 0; y < wall - 12; y++) for (let x = a; x < b; x++) {
    const k = Math.hypot((x - wide * 0.66) / (wide * 0.3), (y - 13) / 22);
    const c = glow ? mix(0xff8a34, 0x1c1016, Math.min(1, 0.25 + k * 0.9)) : 0x140e14;
    s.put(x, y, c);
    if (glow && k < 1.2) s.shine(x, y, 0xff8030, Math.round(170 * (1.2 - k)));
  }
  // The forge, its hood, an anvil and a rack of blades
  const f = Math.round(wide * 0.66);
  s.box(f - 13, 0, 26, 12, (i, j) => dim(rubble(0x6a646c, 3, 7, 5)(i, j), 1));
  if (glow) for (let i = -9; i <= 9; i++) for (let j = 0; j < 6 - Math.abs(i) * 0.4; j++) {
    const c = FIRE[Math.min(3, 1 + Math.floor(hash2(i, j, look) * 3))]!;
    s.put(f + i, 12 + j, c);
    s.shine(f + i, 12 + j, c);
  }
  for (let y = 24; y < wall - 12; y++) for (let x = -13 + (y - 24) * 0.4; x <= 13 - (y - 24) * 0.4; x++) s.put(f + x, y, dim(0x3a3440, x < 0 ? 1.1 : 0.7));
  s.box(a + 7, 0, 5, 6, () => 0x4a3020);
  s.box(a + 3, 6, 14, 4, (_, j) => (j > 2 ? 0xa8aab8 : 0x4c4c58));
  for (let i = 0; i < 4; i++) for (let y = 14; y < 26; y++) s.put(a + 4 + i * 4, y, y < 17 ? 0x6a4a30 : 0xa8b0c4);
  for (const x of [a - 3, b]) s.box(x, 0, 5, wall - 10, (i, j) => dim(0x5a4030, (i < 2 ? 1.1 : 0.76) - (j % 13 === 0 ? 0.2 : 0)));
  s.box(a - 3, wall - 13, b - a + 8, 5, (_, j) => dim(0x5a4030, j > 3 ? 1.2 : 0.8));
  stack(s, f - 9, wall + deep - 16, 18, 20, 2, stone);
  signboard(s, 2, wall - 22, 3);
  ablaze(s, wide, wall, deep);
}

/** A plain Highland chapel: one bell, one door, and a carved stone over it. */
function kirk(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = mossy(ashlar(0xa09890, look + 2, 15, 8, 0.25), wall, look, 0.8);
  const apex = gable(s, 0, wide, wall, 1.12, deep, slate(SLATES[1]!, look), stone, 6);
  s.box(0, 0, wide, wall, (x, y) => dim(stone(x, y), x < 3 ? 1.12 : x > wide - 5 ? 0.72 : 1));
  const mid = Math.round(wide / 2);
  plankDoor(s, mid - 8, 16, 27, 0x4a3828, true);
  s.box(mid - 13, 32, 26, 10, carving(26, 10, mix(PALE, 0xa49c8c, 0.4), 5));
  for (const x of [8, wide - 15]) pane(s, x, 14, 7, 18);
  // A round window with a cross of stone, and light behind it
  const cy = wall + 12;
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
    const e = Math.hypot(x, y);
    if (e > 8.5) continue;
    const bar = e > 6.6 || Math.abs(x) < 1 || Math.abs(y) < 1;
    s.put(mid + x, cy + y, bar ? dim(PALE, 0.95) : [0x3a6ac0, 0xc04a4a, 0xe0b04a, 0x3a9a6a][(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)]!);
    if (!bar) s.shine(mid + x, cy + y, 0xffd080, 90);
  }
  // The bell, in a little arch on the gable
  s.box(mid - 9, Math.round(apex) - 2, 18, 21, (x, y) => dim(PALE, (y > 18 ? 1.1 : 0.86) * (x > 14 ? 0.72 : 1)));
  for (let y = 3; y < 16; y++) for (let x = -5; x < 5; x++) s.put(mid + x, apex + y, Math.abs(x) < 2 + (15 - y) * 0.22 && y > 6 ? 0xc89a40 : 0x2a2632);
  for (let y = 0; y < 11; y++) s.put(mid, apex + 19 + y, 0xd8b050);
  for (let x = -3; x <= 3; x++) s.put(mid + x, apex + 26, 0xd8b050);
  ablaze(s, wide, wall + 10, deep);
}

/** A great shed for whatever comes in on carts. */
function store(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = rubble(0x8a7e7c, look + 5, 12, 7);
  slope(s, 0, wide, wall - 3, deep, look % 2 ? thatch(0x8e7a4a, look) : slate(SLATES[look % 4]!, look));
  const base = Math.round(wall * 0.45);
  s.box(0, 0, wide, wall - 3, (x, y) => (y < base ? stone(x, y) : x % 26 < 3 || y > wall - 7 ? dim(0x4a3428, 1) : dim(0x7a5a3e, x % 6 === 0 ? 0.6 : 0.82 + hash2(x, y >> 3, look) * 0.26)));
  const n = Math.max(1, Math.round(wide / 62));
  for (let i = 0; i < n; i++) plankDoor(s, Math.round((wide / n) * (i + 0.5)) - 14, 28, Math.min(34, wall - 10), 0x5c4632, true);
  clutter(s, 4, 2);
  clutter(s, wide - 28, 3);
  signboard(s, 3, wall - 18, look);
  ablaze(s, wide, wall, deep);
}

// ---- The second ring: the old town of Edinburgh ----

/** Tall and narrow, black with smoke, five to eight floors one on top of the other. */
function tenement(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const storey = 17;
  const floors = Math.max(3, Math.round(s.plan.h * 16 / storey));
  const wall = floors * storey + 8;
  const deep = Math.round(d * 12);
  const tone = [0x8c8688, 0xa89478, 0x7e7a84, 0x9c8a74, 0x8a7e78, 0x94908c][look % 6]!;
  const stone = ashlar(tone, look + 3, 12, 7, 0.62);
  const rough = rubble(dim(tone, 0.94), look + 8, 11, 7);
  const front: Paint = (x, y) => (look % 3 === 2 ? rough(x, y) : stone(x, y));
  const roof = slate(SLATES[(look + 1) % 4]!, look);
  const pends = look % 5 === 3;
  const twin = wide > 100 && look % 2 === 0;
  if (look % 4 === 1) {
    // The long side to the street, with two gabled dormers
    slope(s, 0, wide, wall - 3, Math.round(deep * 0.92), roof, 2);
    s.box(0, 0, wide, wall, (x, y) => dim(front(x, y), x < 2 ? 1.12 : x > wide - 4 ? 0.7 : 1));
    for (const k of [0.27, 0.73]) {
      const x0 = Math.round(wide * k) - 11;
      gable(s, x0, 22, wall - 2, 1.05, 16, roof, front, 4);
      pane(s, x0 + 8, wall + 2, 6, 8);
    }
    for (const k of [0.04, 0.88]) stack(s, Math.round(wide * k), wall + Math.round(deep * 0.55), 13, 24, 4, front);
  } else if (twin) {
    for (const x0 of [0, wide >> 1]) gable(s, x0, wide >> 1, wall, 1.14, Math.round(deep * 0.8), roof, front, 5);
    s.box(0, 0, wide, wall, (x, y) => dim(front(x, y), x < 2 ? 1.12 : x > wide - 4 ? 0.7 : 1));
    stack(s, (wide >> 1) - 9, wall + 14, 18, 34, 5, front);
    for (const k of [0.25, 0.75]) pane(s, Math.round(wide * k) - 3, wall + 6, 6, 9);
  } else {
    const apex = gable(s, 0, wide, wall, 1.1, Math.round(deep * 0.82), roof, front, look % 2 ? 6 : 5);
    s.box(0, 0, wide, wall, (x, y) => dim(front(x, y), x < 2 ? 1.12 : x > wide - 4 ? 0.7 : 1));
    pane(s, Math.round(wide / 2) - 8, wall + 7, 6, 9);
    pane(s, Math.round(wide / 2) + 2, wall + 7, 6, 9);
    if (apex - wall > 36) pane(s, Math.round(wide / 2) - 3, wall + 26, 6, 7);
    stack(s, Math.round(wide / 2) - 11, Math.round(apex + deep * 0.36), 22, 17, 5, front);
  }
  // String courses, then windows: every floor a little different from the one below
  for (let f = 1; f < floors; f++) if ((f + look) % 2) for (let x = 0; x < wide; x++) s.put(x, 7 + f * storey, dim(PALE, 0.84));
  const n = Math.max(2, Math.round(wide / 19));
  for (let f = 1; f < floors; f++) for (let i = 0; i < n; i++) {
    if (hash2(i, f, look + 2) < 0.1) continue;
    const x = Math.round((wide / n) * (i + 0.5)) - 3;
    pane(s, x, 11 + f * storey, 6, f > floors - 2 ? 7 : 9);
    // Washing, flowers and shutters
    const r = hash2(i, f, look + 7);
    if (r > 0.86 && !s.plan.burn) s.box(x - 1, 8 + f * storey, 8, 3, (a, b) => (b === 0 ? 0x5a3c28 : [0xc84a4a, 0x5a8a44, 0xe0b050][(a + f) % 3]!));
    else if (r < 0.16) for (const e of [-4, 7]) s.box(x + e, 11 + f * storey, 3, 9, (a) => dim([0x3a5a4a, 0x5a3a34, 0x34466a][look % 3]!, a === 1 ? 1.1 : 0.76));
  }
  // The ground floor is shops, or an arch into a close
  const shop = [0x7a2c30, 0x24583c, 0x2a4470, 0x8a6a2c, 0x4a3050][look % 5]!;
  if (pends) {
    const a = Math.round(wide * 0.5) - 11;
    for (let y = 0; y < 27; y++) for (let x = -3; x < 25; x++) {
      const e = Math.hypot(x + 0.5 - 11, Math.max(0, y - 15));
      if (e <= 11) s.put(a + x, y, mix(0x0e0a14, 0x38303c, Math.max(0, 1 - Math.hypot((x - 11) / 6, (y - 6) / 9))));
      else if (e <= 14) s.put(a + x, y, dim(PALE, Math.floor((Math.atan2(Math.max(0, y - 15), x - 11) + 4) * 5) & 1 ? 0.9 : 1.1));
    }
    s.box(a + 4, 30, 15, 6, (x, y) => (x === 0 || y === 0 || x === 14 || y === 5 ? 0xb89048 : (x + y) % 3 ? 0x241c1c : 0xe0cc98));
    plankDoor(s, 6, 11, 22, shop);
    if (wide > 70) pane(s, wide - 18, 8, 11, 12);
  } else {
    const half = Math.round(wide * 0.62);
    const at = look % 2 ? 0 : wide - half;
    s.box(at + 3, 0, half - 6, 25, (x, y) => (y > 20 ? dim(shop, y > 22 ? 1.3 : 0.9) : x % 14 < 2 || y < 5 ? dim(shop, 0.86) : y > 18 ? dim(shop, 0.7) : s.plan.burn === 2 ? 0x120c10 : mix(0xffc878, 0xa85c28, y < 9 ? 0.6 : 0.1)));
    if (s.plan.burn !== 2) for (let y = 6; y < 18; y++) for (let x = 0; x < half - 6; x++) if (x % 14 >= 2) s.shine(at + 3 + x, y, 0xffb050, 130);
    for (let x = 0; x < half - 8; x++) for (let y = 0; y < 5; y++) s.put(at + 4 + x, 25 - y * 0.9, x % 8 < 4 ? dim(0xe8dcc0, 1 - y * 0.05) : dim(shop, 1.2 - y * 0.05));
    plankDoor(s, look % 2 ? wide - 18 : 7, 11, 23, dim(shop, 0.8));
    signboard(s, look % 2 ? wide - 34 : 20, 27, look);
  }
  // A stair turret on the corner, corbelled out above the heads of the people
  if (look % 3 === 0) bartizan(s, look % 2 ? wide - 3 : 3, Math.round(wall * 0.42), 9, Math.round(wall * 0.62), front, roof, 27);
  if (look % 7 === 2) drape(s, wide * 0.5, wall - 6, 'knot');
  ablaze(s, wide, wall + 8, deep);
}

/** Where the taxes are paid and the thieves are kept: a clock tower with a pointed roof, and stairs up to the door. */
function tolbooth(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = ashlar(0xa09078, look + 1, 14, 8, 0.5);
  const roof = slate(SLATES[0]!, 3);
  slope(s, 0, wide, wall - 3, deep, roof);
  s.box(0, 0, wide, wall - 3, (x, y) => dim(stone(x, y), x > wide - 5 ? 0.72 : 1));
  for (let i = 0; i < 6; i++) {
    const x = Math.round((wide / 6) * (i + 0.5)) - 4;
    if (i !== 2) pane(s, x, 10, 7, 11, PALE, true);
    pane(s, x, 34, 7, 12);
    if (wall > 70) pane(s, x, 57, 6, 9);
  }
  // The tower
  const t = Math.round(wide * 0.36);
  const tw = 44;
  const high = wall + 74;
  s.box(t, 0, tw, high, (x, y) => dim(stone(x + 70, y), (x < 3 ? 1.16 : x > tw - 6 ? 0.64 : 1.02) * (0.84 + (y / high) * 0.2)));
  for (let x = -2; x < tw + 2; x++) for (let y = 0; y < 6; y++) if (y > 2 || (x + 20) % 8 < 5) s.put(t + x, high - 6 + y, dim(PALE, y > 3 ? 1.1 : 0.75));
  for (const cx of [t + 3, t + tw - 4]) bartizan(s, cx, high - 16, 7, 26, stone, roof, 18);
  for (let y = 0; y < 66; y++) {
    const r = 18 * (1 - y / 66);
    for (let x = -r; x <= r; x++) s.put(t + tw / 2 + x, high + 4 + y, roof(x + 40, y, x < 0 ? 1.06 : 0.7));
  }
  for (let y = 0; y < 14; y++) s.put(t + tw / 2, high + 68 + y, 0xe0b850);
  s.box(t + tw / 2 - 5, high + 78, 11, 3, (x) => (x > 6 ? 0xe0b850 : 0xb08830));
  // Two faces of the clock, one of them always wrong
  const cy = wall + 40;
  for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) {
    const e = Math.hypot(x, y);
    if (e > 12) continue;
    const tick = e > 8 && e < 10.4 && Math.abs((((Math.atan2(y, x) / Math.PI) * 6 + 12.5) % 1) - 0.5) < 0.16;
    const hand = (Math.abs(x) < 0.9 && y > -1 && y < 7.6) || (Math.abs(y + x * 0.4) < 1 && x > 0 && x < 6);
    s.put(t + tw / 2 + x, cy + y, e > 10.6 ? 0xc89a40 : tick || hand ? 0xf0d890 : 0x22304e);
    if (e <= 10.6 && (tick || hand)) s.shine(t + tw / 2 + x, cy + y, 0xffd890, 80);
  }
  // A stair in front of the door, and the green banner
  plankDoor(s, t + 14, 16, 27, 0x4a3426, true, 12);
  for (let k = 0; k < 4; k++) s.box(t + 6 - k * 5, k * 0, 32 + k * 10, 12 - k * 3, (_, y) => dim(PALE, y > 9 - k * 3 ? 1.08 : 0.7));
  drape(s, t - 14, wall - 8, 'knot');
  drape(s, t + tw + 14, wall - 8, 'knot');
  ablaze(s, wide, wall, deep);
}

// ---- The third ring: Dublin ----

const DOORS = [0xc02c34, 0x2458a8, 0x1f8a58, 0xe0a824, 0x7a3a90, 0x1a1a22, 0xd86a2c, 0x2a8a9a];
const BRICK = [0xa85a48, 0x9a5444, 0xb0705a, 0x8e5a50];
/** Houses in a row, all alike, except that no two neighbours have the same door. */
function terrace(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const n = Math.max(1, Math.round(w / 3.6));
  const unit = wide / n;
  slope(s, 0, wide, wall - 6, Math.round(deep * 0.86), slate(SLATES[(look + 2) % 4]!, look), 1);
  for (let k = 0; k < n; k++) {
    const x0 = Math.round(k * unit);
    const x1 = Math.round((k + 1) * unit);
    const brick = BRICK[(k + look) % 4]!;
    const plain = (k + look) % 4 === 3;
    s.box(x0, 0, x1 - x0, wall, (x, y) => {
      if (y < 24) return dim(ashlar(0xc4bab0, look + k, 13, 8, 0.2)(x, y), 1);
      if (y > wall - 6) return dim(0xd8d0c4, y > wall - 3 ? 1.04 : 0.74);
      if (plain) return dim(s.plaster(0xd8ccb4)(x + x0, y), 1);
      const row = Math.floor(y / 3);
      if (y % 3 === 0 || (x + (row & 1) * 3) % 7 === 0) return dim(brick, 0.72);
      return dim(brick, 0.86 + hash2(Math.floor((x + (row & 1) * 3) / 7), row, look + k) * 0.32);
    });
    for (let y = 0; y < wall; y++) s.put(x0, y, 0x4a3a40);
    // The door: panelled, bright, with pale pillars and a fan of glass above it
    const door = DOORS[(k * 3 + look * 5) % DOORS.length]!;
    const dx = x0 + (k % 2 ? Math.round(unit) - 22 : 7);
    s.box(dx - 4, 0, 21, 36, (x, y) => {
      const u = x - 10;
      if (y > 25) {
        const e = Math.hypot(u, y - 25);
        if (e > 10.4) return dim(0xe4dccc, e > 11.4 && y > 33 ? 0.8 : 1);
        if (e < 8.4) return Math.abs((((Math.atan2(y - 25, u) / Math.PI) * 6) % 1) - 0.5) > 0.36 || e < 2.4 ? 0xf0ead8 : 0xffd890;
        return 0xf4eee0;
      }
      if (x < 4 || x > 16) return dim(0xece4d4, x === 0 || x === 17 ? 1.04 : x === 3 || x === 20 ? 0.72 : 0.92);
      const panel = (x === 6 || x === 14 || x === 10 || y % 9 === 1) && y > 1;
      return panel ? dim(door, 0.66) : dim(door, x < 10 ? 1.12 : 0.94);
    });
    for (let y = 26; y < 33; y++) for (let x = -7; x < 8; x++) if (Math.hypot(x, y - 25) < 8.4) s.shine(dx + 6 + x, y, 0xffd890, 110);
    s.put(dx + 11, 12, 0xf0d070);
    s.box(dx - 5, 0, 23, 3, (_, y) => dim(0xb8b0a8, y > 1 ? 1.1 : 0.76));
    // Tall windows on the first floors, small ones under the roof
    const others = [x0 + (k % 2 ? 7 : Math.round(unit) - 15), x0 + Math.round(unit / 2) - 4];
    pane(s, others[0]!, 8, 9, 13, 0xe4dccc);
    for (let f = 0; 40 + f * 23 < wall - 12; f++) for (const x of [x0 + 8, x0 + Math.round(unit) - 16]) pane(s, x, 40 + f * 23, 8, f === 0 ? 15 : 12 - f * 2, 0xe4dccc);
    // An iron fence and steps down to the kitchen
    for (let x = x0 + 2; x < x1 - 2; x++) if (x < dx - 6 || x > dx + 20) for (let y = 0; y < 9; y++) if (x % 3 === 0 || y === 6) s.put(x, y, 0x1c1c26);
    stack(s, x1 - 10, wall + Math.round(deep * 0.5), 15, 17, 4, (x, y) => dim(brick, 0.8 + hash2(x >> 2, y >> 1, 3) * 0.3));
  }
  ablaze(s, wide, wall, deep);
}

/** The cathedral: a west front with three doors, a great round window, and a spire that can be seen from every wall. */
function cathedral(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = ashlar(0xb0a898, look + 1, 14, 8, 0.34);
  const roof = slate(0x546074, 3);
  const mid = Math.round(wide / 2);
  const nave = Math.round(wide * 0.46);
  const x0 = mid - (nave >> 1);
  // The long roof of the nave behind, and the lower ones beside it
  slope(s, 0, wide, wall * 0.52, Math.round(deep * 0.8), roof, 2);
  const apex = gable(s, x0, nave, wall, 1.25, Math.round(deep * 0.9), roof, stone, 0, 0xd8d0c0);
  s.box(0, 0, wide, Math.round(wall * 0.54), (x, y) => dim(stone(x, y), x < 3 ? 1.12 : x > wide - 6 ? 0.68 : 0.96));
  s.box(x0, 0, nave, wall, (x, y) => dim(stone(x + 30, y), x < 3 ? 1.14 : x > nave - 5 ? 0.74 : 1.02));
  // Buttresses with little spires
  for (const x of [1, x0 - 5, x0 + nave - 3, wide - 9]) {
    const top = x === 1 || x === wide - 9 ? wall * 0.6 : wall + 6;
    s.box(x, 0, 8, Math.round(top), (i, y) => dim(stone(i + x, y), (i < 3 ? 1.18 : 0.76) * (y % 40 < 3 ? 1.16 : 1)));
    for (let y = 0; y < 18; y++) for (let i = -4 + y * 0.24; i <= 4 - y * 0.24; i++) s.put(x + 4 + i, top + y, dim(0xc8c0b0, i < 0 ? 1.1 : 0.7));
  }
  // Three pointed doors, one inside the other
  for (const [cx, dw, dh, col] of [[mid, 26, 46, 0x5a3428], [Math.round(x0 * 0.5) + 2, 15, 30, 0x4a3028], [wide - Math.round(x0 * 0.5) - 2, 15, 30, 0x4a3028]] as const) {
    for (let y = 0; y < dh + 8; y++) for (let x = -dw / 2 - 6; x <= dw / 2 + 6; x++) {
      const up = Math.max(0, y - dh * 0.55) / (dh * 0.45);
      const e = Math.abs(x) + up ** 1.6 * dw * 0.5;
      if (e <= dw / 2) s.put(cx + x, y, Math.abs(x) < 1 ? 0x1c1416 : y > dh * 0.62 ? (hash2(x, y >> 1, 3) > 0.5 ? 0xb8a888 : 0x8a7c68) : dim(col, Math.floor(x + 40) % 4 === 0 ? 0.6 : 1));
      else if (e <= dw / 2 + 5) s.put(cx + x, y, dim(0xd0c6b4, Math.floor(e - dw / 2) % 2 ? 0.7 : 1.1));
    }
  }
  // The great window
  const cy = wall - 4;
  const R = Math.min(21, nave * 0.24);
  for (let y = -R - 3; y <= R + 3; y++) for (let x = -R - 3; x <= R + 3; x++) {
    const e = Math.hypot(x, y);
    if (e > R + 2.6) continue;
    const a = (Math.atan2(y, x) / Math.PI) * 6 + 12;
    const bar = e > R || Math.abs((a % 1) - 0.5) > 0.4 || Math.abs(e - R * 0.52) < 1 || e < 3;
    const c = bar ? dim(0xd0c6b4, e > R ? 1.05 : 0.8) : [0x3a62c8, 0xc83a4a, 0xe8b048, 0x2f9a6a, 0x7a48b8][(Math.floor(a) + (e > R * 0.52 ? 2 : 0)) % 5]!;
    s.put(mid + x, cy + y, s.plan.burn === 2 && !bar ? 0x140e16 : c);
    if (!bar && s.plan.burn !== 2) s.shine(mid + x, cy + y, c, 170);
  }
  for (const cx of [Math.round(x0 * 0.5) + 2, wide - Math.round(x0 * 0.5) - 2]) for (let y = 0; y < 24; y++) for (let x = -4; x <= 4; x++) {
    const e = Math.abs(x) + Math.max(0, y - 15) * 0.5;
    if (e < 3.4) s.put(cx + x, wall * 0.54 - 34 + y, [0x3a62c8, 0xc83a4a, 0xe8b048][(y >> 2) % 3]!);
    else if (e < 5) s.put(cx + x, wall * 0.54 - 34 + y, dim(0xd0c6b4, 0.95));
  }
  // The tower over the crossing, and the spire
  const tw = 36;
  const ty = Math.round(apex + deep * 0.34);
  const th = 52;
  s.box(mid - tw / 2, ty - 26, tw, th + 26, (x, y) => dim(stone(x + 11, y + 90), x < 3 ? 1.18 : x > tw - 5 ? 0.62 : 1.02));
  for (const cx of [-9, 9]) for (let y = 0; y < 30; y++) for (let x = -4; x <= 4; x++) if (Math.abs(x) + Math.max(0, y - 21) * 0.5 < 4.2) s.put(mid + cx + x, ty + 12 + y, y % 5 < 2 ? 0x6a6458 : 0x1c1824);
  for (const cx of [-tw / 2 + 2, tw / 2 - 3]) for (let y = 0; y < 26; y++) for (let x = -3 + y * 0.12; x <= 3 - y * 0.12; x++) s.put(mid + cx + x, ty + th + y, dim(0xc8c0b0, x < 0 ? 1.12 : 0.7));
  const peak = 118;
  for (let y = 0; y < peak; y++) {
    const r = (tw / 2 - 3) * (1 - y / peak);
    for (let x = -r; x <= r; x++) s.put(mid + x, ty + th + y, y % 21 < 2 ? dim(0xd8d0c0, x < 0 ? 1 : 0.7) : dim(stone(x + 200, y), x < -r * 0.3 ? 1.12 : x > r * 0.35 ? 0.62 : 0.94));
  }
  for (let y = 0; y < 16; y++) s.put(mid, ty + th + peak - 2 + y, 0xf0c860);
  for (let x = -4; x <= 4; x++) s.put(mid + x, ty + th + peak + 8, 0xf0c860);
  ablaze(s, wide, wall * 0.6, deep);
}

/** Thirty metres of round stone with a pointed cap. The door is far above the ground, so that nobody comes in who was not asked. */
function roundtower(s: Site): void {
  const { w, h, look } = s.plan;
  const r = w * 8;
  const top = Math.round(h * 16);
  const stone = ashlar(0xa8a094, look + 6, 11, 7, 0.3);
  const moss = mossy(stone, top, look, 0.5);
  for (let y = 0; y < top; y++) {
    const rr = r * (1 - 0.24 * (y / top));
    for (let x = -rr; x <= rr; x++) {
      const q = x / rr;
      if (y < (1 - Math.sqrt(Math.max(0, 1 - q * q))) * 6) continue;
      s.put(r + x, y, dim(moss(Math.asin(Math.max(-1, Math.min(1, q))) * rr + 100, y), (0.52 + 0.68 * Math.max(0, Math.cos((q + 0.42) * 1.3))) * (y % 44 < 2 ? 1.14 : 1)));
    }
  }
  const R = r * 0.76;
  for (let x = -R - 2; x <= R + 2; x++) for (let y = 0; y < 4; y++) s.put(r + x, top - 2 + y - Math.sqrt(Math.max(0, 1 - (x / (R + 2.1)) ** 2)) * 2, dim(PALE, x < 0 ? 1.1 : 0.7));
  const cap = Math.round(R * 2);
  for (let y = 0; y < cap; y++) {
    const rr = (R + 2) * (1 - y / cap);
    for (let x = -rr; x <= rr; x++) s.put(r + x, top + 2 + y - Math.sqrt(Math.max(0, 1 - (x / (R + 2.1)) ** 2)) * 2, dim(stone(x * 1.4 + 50, y + 30), (0.58 + 0.6 * Math.max(0, Math.cos((x / R + 0.45) * 1.4))) * (y % 7 < 1 ? 0.76 : 1)));
  }
  // The door, four windows that turn with the stairs, and four under the cap
  for (let y = 0; y < 19; y++) for (let x = -6; x <= 6; x++) {
    const e = Math.hypot(x, Math.max(0, y - 12));
    if (e < 4.4) s.put(r - 2 + x, 34 + y, 0x3a281e);
    else if (e < 6.4) s.put(r - 2 + x, 34 + y, dim(PALE, 1.1));
  }
  for (let y = 0; y < 34; y++) for (const x of [-5, 5]) s.put(r - 2 + x, y, 0x6a4c30);
  for (let y = 4; y < 34; y += 5) for (let x = -5; x <= 5; x++) s.put(r - 2 + x, y, 0x7a5a38);
  for (const [x, k] of [[-0.3, 0.5], [0.25, 0.63], [-0.1, 0.76]] as const) pane(s, Math.round(r + x * r), Math.round(top * k), 3, 7, PALE, false);
  for (const x of [-0.38, 0.22]) pane(s, Math.round(r + x * r), top - 17, 4, 9, PALE, false);
}

// ---- The palace on its rock ----

/** The castle in the middle of everything: a keep, a great hall, round towers and a half-moon of stone in front. */
function castle(s: Site): void {
  const { w, d, h, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(h * 16);
  const deep = Math.round(d * 12);
  const stone = rubble(0x9a948e, look + 2, 15, 9);
  const fine = ashlar(0xaaa092, look + 5, 14, 8, 0.36);
  const roof = slate(0x4a5670, 5);
  const green = slate(0x3f6a5c, 7);
  const mid = Math.round(wide / 2);
  const tooth = (x: number, y: number, n: number, tint: number, light = 1): void => {
    for (let k = 0; k < n; k++) s.box(x + k * 13, y, 8, 8, (i, j) => (j > 5 ? dim(PALE, 1.1) : dim(rubble(tint, 5, 7, 5)(i + k * 9, j), (i > 5 ? 0.66 : 1) * light)));
  };
  // ---- The great hall, to the left and behind: tall windows between buttresses, and a lantern on the ridge
  const hx = 14;
  const hw = Math.round(wide * 0.42);
  const hall = Math.round(wall * 0.98);
  slope(s, hx, hw, hall + 30, Math.round(deep * 0.66), roof, 4, true);
  s.box(hx, 24, hw, hall + 8, (x, y) => dim(fine(x, y), x < 3 ? 1.12 : x > hw - 5 ? 0.7 : 1));
  tooth(hx, hall + 31, Math.floor(hw / 13), 0xaaa092);
  for (let i = 0; i < 5; i++) {
    const x = Math.round(hx + (hw / 5) * (i + 0.5));
    for (let y = 0; y < 44; y++) for (let k = -7; k <= 7; k++) {
      const e = Math.abs(k) + Math.max(0, y - 30) ** 1.25 * 0.22;
      if (e < 5.4) {
        const bar = k === 0 || y % 11 === 0;
        s.put(x + k, wall * 0.36 + 24 + y, bar ? 0x5a5048 : y > 30 ? [0xc83a4a, 0x3a62c8][k > 0 ? 1 : 0]! : 0xffc868);
        if (!bar) s.shine(x + k, wall * 0.36 + 24 + y, 0xffc060, 170);
      } else if (e < 7.4) s.put(x + k, wall * 0.36 + 24 + y, dim(PALE, k < 0 ? 1.12 : 0.76));
    }
    if (i) s.box(Math.round(hx + (hw / 5) * i) - 4, 24, 8, Math.round(hall * 0.86), (k, y) => dim(fine(k, y), (k < 3 ? 1.16 : 0.72) * (y > hall * 0.82 ? 1.1 : 1)));
  }
  const lx = hx + hw / 2;
  s.box(Math.round(lx) - 9, hall + 30 + Math.round(deep * 0.6), 18, 17, (x, y) => (x % 6 < 2 || y > 14 ? dim(0xd8ccb4, 0.9) : 0xffc868));
  spire(s, lx, hall + 47 + Math.round(deep * 0.6), 12, 26, green);
  // ---- The keep: the oldest and the highest
  const kx = Math.round(wide * 0.56);
  const kw = Math.round(wide * 0.26);
  const keep = Math.round(wall * 1.72);
  s.box(kx, 24, kw, keep, (x, y) => dim(stone(x, y), (x < 4 ? 1.16 : x > kw - 7 ? 0.62 : 1) * (0.82 + (0.24 * y) / keep)));
  s.box(kx, 24 + keep, kw, Math.round(deep * 0.42), (x, y) => (x % 17 === 0 || y % 12 === 0 ? 0x5a5458 : dim(0x8a8488, 0.9 + hash2(Math.floor(x / 17), Math.floor(y / 12), 3) * 0.2)));
  tooth(kx, 24 + keep + Math.round(deep * 0.42) - 4, Math.floor(kw / 13), 0x9a948e, 0.8);
  for (let x = -3; x < kw + 3; x++) for (let y = 0; y < 9; y++) if (y > 5 || (x + 40) % 10 < 6) s.put(kx + x, keep + 15 + y, dim(PALE, y > 7 ? 1.1 : y > 5 ? 0.62 : 0.8));
  tooth(kx - 2, 24 + keep, Math.floor((kw + 6) / 13), 0x9a948e);
  for (let f = 0; f < 5; f++) for (const k of [0.18, 0.5, 0.8]) if (hash2(f, k * 10, 9) > 0.2) pane(s, Math.round(kx + kw * k) - 3, 70 + f * 27, 7, 12);
  for (const cx of [kx + 2, kx + kw - 3]) bartizan(s, cx, keep - 8, 11, 54, stone, roof, 30);
  drape(s, kx + kw / 2, keep - 4, 'brandaria', false);
  // ---- Round towers on both flanks
  const round = (cx: number, r: number, high: number, cap: Roof, seed: number): void => {
    const p = rubble(0x928c8a, seed, 13, 8);
    for (let y = 0; y < high; y++) for (let x = -r; x <= r; x++) {
      const q = x / r;
      if (y < (1 - Math.sqrt(Math.max(0, 1 - q * q))) * 7) continue;
      s.put(cx + x, y, dim(p(Math.asin(Math.max(-1, Math.min(1, q))) * r + 90, y), (0.52 + 0.66 * Math.max(0, Math.cos((q + 0.42) * 1.3))) * (y > high - 12 && y < high - 6 ? ((x + 60) % 7 < 4 ? 0.9 : 0.46) : 1)));
    }
    spire(s, cx, high, r + 4, Math.round(r * 2.1), cap);
    for (const [x, k] of [[-0.4, 0.35], [0.2, 0.54], [-0.2, 0.76]] as const) pane(s, Math.round(cx + x * r), Math.round(high * k), 4, 9, PALE, false);
  };
  round(20, 19, Math.round(wall * 1.18), roof, 31);
  round(wide - 21, 20, Math.round(wall * 1.24), roof, 37);
  round(Math.round(wide * 0.5), 14, Math.round(wall * 1.36), green, 41);
  // ---- The half-moon in front: a curved wall with a gate in the middle
  const front = Math.round(wall * 0.52);
  for (let x = 0; x < wide; x++) {
    const q = (x - mid) / (wide / 2);
    const lift = Math.round((1 - Math.sqrt(Math.max(0, 1 - q * q * 0.92))) * 26);
    const light = 0.6 + 0.52 * Math.max(0, Math.cos((q + 0.36) * 1.25));
    for (let y = 0; y < front; y++) s.put(x, y + lift, dim(mossy(stone, front, 5, 0.8)(Math.asin(q * 0.99) * (wide / 2) + 400, y), light * (y > front - 4 ? 1.24 : 1)));
    if ((x + 3) % 15 < 9) for (let y = 0; y < 9; y++) s.put(x, front + y + lift, dim(y > 6 ? PALE : stone(x, y + 300), light * ((x + 3) % 15 > 7 ? 0.7 : 1.1)));
  }
  plankDoor(s, mid - 13, 26, 38, 0x5a3c2a, true, 0, 0xc8bca8);
  s.box(mid - 27, 42, 54, 15, carving(54, 15, 0xb8ac98, 9));
  for (const x of [mid - 38, mid + 38]) drape(s, x, front - 6, 'knot');
  if (s.plan.burn === 1) for (const [x, y] of [[0.2, 0.9], [0.44, 0.7], [0.72, 1.5]] as const) s.fire(wide * x, wall * y, 'large');
  void look;
}

interface House {
  make(s: Site): BuildingPicture;
  /** How tall the picture has to be, in pixels. */
  tall(p: BuildingPlan): number;
}
/** The stone and the slates of each wall: 0 the outer one, 1 the middle one, 2 the divider, 3 the wall of the palace. */
const COURSE = (look: number): Paint => [mossy(rubble(0x8c8a96, 7, 13, 8), 90, 9, 0.9), ashlar(0x968c84, 5, 13, 8, 0.6), ashlar(0xb0a698, 8, 12, 7, 0.36), ashlar(0xa8a098, 11, 14, 8, 0.3)][look % 4]!;
function drum(s: Site, cx: number, r: number, top: number, look: number, y0 = 0): void {
  const stone = COURSE(look);
  const { burn } = s.plan;
  for (let y = y0; y < top; y++) for (let x = -r; x <= r; x++) {
    const q = x / r;
    if (y < (1 - Math.sqrt(Math.max(0, 1 - q * q))) * r * 0.62) continue;
    // A tower that was hit has lost its shoulder
    if (burn && y > top - 26 - clouds(x * 0.12, 3, s.plan.look, 2) * 30 + (x / r) * 16) continue;
    const u = Math.asin(Math.max(-1, Math.min(1, q))) * r + 300;
    s.put(cx + x, y, dim(stone(u, y), (0.5 + 0.7 * Math.max(0, Math.cos((q + 0.42) * 1.3))) * (0.8 + 0.24 * (y / top))));
  }
}
/** The open top of a tower: a ring of battlements around a floor of slabs. */
function crown(s: Site, cx: number, r: number, top: number, look: number): void {
  const stone = COURSE(look);
  const R = r + 3;
  const flat2 = r * 0.62;
  for (let y = 0; y < 9; y++) for (let x = -R; x <= R; x++) {
    const bend = Math.sqrt(Math.max(0, 1 - (x / R) ** 2));
    s.put(cx + x, top + y - bend * flat2 * 1.04 + flat2 * 0.05, dim(y > 6 ? PALE : y < 4 && (x + 60) % 8 > 4 ? 0x3a363e : stone(x + 80, y), 0.56 + 0.62 * Math.max(0, Math.cos((x / R + 0.42) * 1.3))));
  }
  for (let y = -flat2; y <= flat2; y++) for (let x = -R; x <= R; x++) if (Math.hypot(x / R, y / flat2) <= 1) s.put(cx + x, top + 9 + y, dim(0x8e888a, 0.8 + hash2(x >> 2, y >> 1, 3) * 0.24));
  const n = 14;
  const order = Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2).sort((a, b) => Math.sin(b) - Math.sin(a));
  for (const a of order) {
    const [X, Y] = [cx + Math.cos(a) * (R - 1), top + 9 + Math.sin(a) * flat2];
    for (let y = 0; y < 10; y++) for (let x = -3; x <= 3; x++) s.put(X + x, Y + y, y > 7 ? dim(PALE, 1.08) : dim(stone(X + x, y + 40), (x > 1 ? 0.66 : 1) * (Math.sin(a) > 0 ? 0.74 : 1.02)));
  }
}
/** A round tower on a city wall. Every other one has a roof. */
function bastion(s: Site): void {
  const { w, h, look, burn } = s.plan;
  const r = w * 8;
  const top = Math.round(h * 16);
  const wall = look % 4;
  drum(s, r, r, top, wall);
  if (burn) return;
  if (look >= 8) {
    for (let x = -r - 3; x <= r + 3; x++) for (let y = 0; y < 6; y++) s.put(r + x, top + y - Math.sqrt(Math.max(0, 1 - (x / (r + 3)) ** 2)) * r * 0.5, dim(PALE, (y > 3 ? 1.04 : 0.7) * (0.6 + 0.56 * Math.max(0, Math.cos((x / r + 0.42) * 1.2)))));
    spire(s, r, top + 4 - r * 0.24, r + 5, Math.round(r * 1.9), slate(SLATES[wall]!, look), 0.96);
  } else crown(s, r, r, top - 6, wall);
  for (const [x, k] of [[-0.34, 0.42], [0.3, 0.62]] as const) pane(s, Math.round(r + x * r), Math.round(top * k), 3, 9, PALE, false);
}
/** One of the two towers that stand beside a gate, with a banner and a high roof. */
function gatetower(s: Site): void {
  const { w, h, look, burn } = s.plan;
  const r = w * 8;
  const top = Math.round(h * 16);
  const wall = look % 4;
  drum(s, r, r, top, wall);
  if (!burn) {
    crown(s, r, r, top - 6, wall);
    // A smaller turret on top of the big one, with a roof like a hat
    const t = Math.round(r * 0.62);
    const stone = COURSE(wall);
    for (let y = 0; y < 24; y++) for (let x = -t; x <= t; x++) s.put(r + x, top + 4 + y - Math.sqrt(Math.max(0, 1 - (x / t) ** 2)) * 5, dim(stone(x * 1.2 + 70, y + 20), 0.54 + 0.64 * Math.max(0, Math.cos((x / t + 0.42) * 1.3))));
    pane(s, r - 2, top + 9, 4, 9, PALE, false);
    spire(s, r, top + 26, t + 5, Math.round(t * 2.4), slate(SLATES[wall]!, look), 0.94);
  }
  for (const [x, k] of [[-0.4, 0.4], [0.32, 0.58]] as const) pane(s, Math.round(r + x * r), Math.round(top * k), 3, 9, PALE, false);
  if (burn !== 2) drape(s, r, Math.round(top * 0.8), 'knot', wall === 1 || wall === 3);
}

const plain = (make: (s: Site) => void, tall: (p: BuildingPlan) => number): House => ({
  tall,
  make: (s) => {
    make(s);
    return s.outline();
  },
});
const low = (p: BuildingPlan): number => p.h * 16 + p.d * 12 * 1.1 + 34;
const pointed = (pitch: number, more: number) => (p: BuildingPlan): number => p.h * 16 + p.w * 8 * pitch + p.d * 12 + more;
export const MIDSTAD: Partial<Record<BuildingPlan['style'], House>> = {
  blackhouse: plain(blackhouse, low), croft: plain(croft, pointed(1.02, 24)), towerhouse: plain(towerhouse, pointed(1, 44)), broch: plain(broch, (p) => p.h * 16 + p.w * 3 + 10), barracks: plain(barracks, low), granary: plain(granary, pointed(0.86, 18)),
  smithy: plain(smithy, low), kirk: plain(kirk, pointed(1.12, 44)), store: plain(store, low), tenement: plain(tenement, pointed(1.14, 66)), tolbooth: plain(tolbooth, (p) => p.h * 16 + 190), terrace: plain(terrace, low),
  cathedral: plain(cathedral, (p) => p.h * 16 + p.w * 4.6 + p.d * 5 + 210), roundtower: plain(roundtower, (p) => p.h * 16 + p.w * 16 + 20), bastion: plain(bastion, (p) => p.h * 16 + p.w * 17 + 24), gatetower: plain(gatetower, (p) => p.h * 16 + p.w * 15 + 56), castle: plain(castle, (p) => p.h * 16 * 1.9 + p.d * 8 + 90),
};
