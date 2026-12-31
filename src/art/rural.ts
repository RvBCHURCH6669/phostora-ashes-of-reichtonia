import { hash2 } from '../core/rng';
import type { BuildingPicture, BuildingPlan, Site } from './buildings';
import { dim, mix } from './colour';
import type { FlagKind } from './flags';
import { rubble, thatch, type Paint } from './masonry';
import { ablaze, clutter, drape, inside, lost, plankDoor, slope, stack, type Roof } from './midstad';
import { clouds } from './noise';

// The villages of Reichtonia: Roman stone below, northern timber above, and red tiles over both. Every building of the
// village kit is painted here. docs/villages.md lists them all, and what each is made of.

const PALE = 0xd8ccb4;
const FIRE = [0x7a1c14, 0xd8481c, 0xff9a34, 0xffe08a];
const TILES = [0xb8503a, 0xa84838, 0xc05c3c, 0xb0563e];
const LIME = [0xeadcbc, 0xe0cca4, 0xe8d4b8, 0xd8c49c];
const WOOD = 0x5c3a28;
const SHUTTER = [0x4a6a4a, 0x7a3c34, 0x3f5c78, 0x8a6a34];

const tiles = (s: Site, colour: number): Roof => (u, t, lit) => {
  // Half-round tiles: every row a line of small arches
  const c = s.tile(colour, u, t, lit);
  const iu = (((u + (Math.floor(t / 5) & 1) * 3) % 6) + 6) % 6;
  return iu > 1.6 && iu < 3.6 ? dim(c, 1.13) : c;
};
/** Plaster that has seen a few winters, over a foot of field stones. */
const limed = (s: Site, colour: number, foot: number): Paint => {
  const stone = rubble(0xa09488, s.plan.look + 2, 12, 8);
  return (x, y) => {
    const v = clouds(x * 0.06, y * 0.08, s.plan.look + 4, 3);
    if (y < foot + (v - 0.5) * 7 || v > 0.74) return dim(stone(x, y), 0.96);
    return dim(colour, 0.9 + v * 0.16 - (hash2(x | 0, y | 0, 7) > 0.95 ? 0.09 : 0) - Math.max(0, 1 - (y - foot) / 14) * 0.12);
  };
};
const beam = (x: number, y: number, seed = 3): number => dim(WOOD, 0.78 + hash2(x >> 1, y >> 2, seed) * 0.42);

/**
 * A window with shutters. By day the glass is dark or shows a little light. At night all of them glow: the glow is in the
 * second picture, which the game makes brighter when it gets dark.
 */
function glass(s: Site, x: number, y: number, w: number, h: number, o: { shutters?: number; round?: boolean; flowers?: boolean } = {}): void {
  const { burn, look } = s.plan;
  const dead = burn === 2;
  const warm = burn === 0 && hash2(x, y, look + 3) > 0.5;
  if (o.shutters !== undefined && !dead) for (const e of [-1, 1]) for (let j = 0; j < h; j++) for (let i = 0; i < 4; i++) {
    const X = e < 0 ? x - 5 + i : x + w + 1 + i;
    s.put(X, y + j, i === 0 || i === 3 || j === 0 || j === h - 1 ? dim(o.shutters, 0.66) : j % 3 === 0 ? dim(o.shutters, 0.8) : dim(o.shutters, 1.12));
  }
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const up = o.round ? Math.max(0, j - (h - w / 2)) : 0;
    const out = o.round && up > 0 ? Math.hypot(i + 0.5 - w / 2, up) > w / 2 : i < 0 || i >= w || j < 0 || j >= h;
    if (out) {
      if (!o.round || i < 0 || i >= w || j < 0 || Math.hypot(i + 0.5 - w / 2, up) < w / 2 + 1.6) s.put(x + i, y + j, dim(PALE, j < 0 ? 1.06 : i < 0 ? 0.92 : 0.74));
      continue;
    }
    const bar = i === w >> 1 || j === Math.round(h * 0.5);
    if (burn === 1) {
      const c = FIRE[Math.min(3, Math.floor((hash2(x + i, y + j, 9) * 0.4 + (1 - j / h) * 0.7) * 3.4))]!;
      s.put(x + i, y + j, c);
      s.shine(x + i, y + j, c, 255);
    } else {
      s.put(x + i, y + j, dead ? 0x120a10 : bar ? 0x6a5240 : warm ? (j > h * 0.5 ? 0xd8a860 : 0xc08a48) : j > h - 2 ? 0x1c2030 : i + j < 4 ? 0x5a6a80 : 0x343c50);
      if (!dead && !bar) s.shine(x + i, y + j, j > h * 0.55 ? 0xffc060 : 0xff9a40, 210);
    }
  }
  if (burn === 1 && hash2(x, y, 4) > 0.5) s.fire(x + w / 2, y + 2, 'small');
  if (burn) for (let j = 0; j < 14; j++) for (let i = -1; i <= w; i++) if (hash2(x + i, y + j, 5) > 0.3 + j * 0.05) s.put(x + i, y + h + 1 + j, mix(0x1c1218, 0x4a3a40, j / 16));
  if (o.flowers && !burn) {
    s.box(x - 2, y - 5, w + 4, 3, (i, j) => dim(0x7a4c30, j > 1 ? 1.1 : i % 5 === 0 ? 0.7 : 0.9));
    for (let i = -2; i < w + 2; i++) for (let j = 0; j < 4; j++) {
      const r = hash2(x + i, j, look + 8);
      if (r > 0.18 + j * 0.16) s.put(x + i, y - 2 + j, r > 0.72 ? [0xe04858, 0xf0a0b8, 0xf0d060, 0xe8e8f4][(look + (r > 0.86 ? 1 : 0)) % 4]! : r > 0.45 ? 0x5a8a3c : 0x3c6a30);
    }
  }
}
/** An upper floor of dark beams with plaster between them. */
function framed(s: Site, x0: number, y0: number, wide: number, high: number, lime: number, cell = 17): void {
  const { look, burn } = s.plan;
  const plaster = s.plaster(lime);
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const n = Math.floor(x / cell);
    const k = x % cell;
    const kind = hash2(n, look, 6);
    const u = kind > 0.5 ? k : cell - k;
    const brace = kind > 0.26 && Math.abs(u - 2 - (y / high) * (cell - 3)) < 1.2;
    const wood = k < 3 || x >= wide - 3 || y < 3 || y > high - 4 || brace || (kind < 0.16 && Math.abs(y - high * 0.5) < 1.4);
    let c = wood ? beam(x0 + x, y0 + y) : plaster(x0 + x, y0 + y);
    if (burn === 2) c = mix(c, 0x1a1216, 0.35 + clouds(x * 0.08, y * 0.08, 3, 2) * 0.6);
    // The floor above throws a shadow, and so does the edge of the roof
    s.put(x0 + x, y0 + y, y > high - 8 ? dim(c, 0.78) : c);
  }
}
/** A round arch, open or with a wooden gate in it. */
function archway(s: Site, x: number, w: number, h: number, in_: (i: number, j: number) => number, y0 = 0): void {
  const r = w / 2;
  for (let j = 0; j < h + 4; j++) for (let i = -4; i < w + 4; i++) {
    const up = Math.max(0, j - (h - r));
    const d = Math.hypot(i + 0.5 - r, up);
    if (d <= r) s.put(x + i, y0 + j, in_(i, j));
    else if (d <= r + 4) s.put(x + i, y0 + j, dim(PALE, (up ? Math.floor(Math.atan2(up, i + 0.5 - r) * 4.2) : Math.floor(j / 7)) & 1 ? 0.86 : 1.06));
  }
}
const gateWood = (h: number) => (i: number, j: number): number => (i % 5 === 0 ? dim(0x6a4630, 0.56) : Math.abs((j % Math.round(h * 0.5)) - 5) < 1.4 ? 0x3a3438 : dim(0x7a5236, 0.84 + hash2(i, j >> 3, 4) * 0.26));
/** A small house on the roof with a window in it. */
function dormer(s: Site, x: number, y: number, roof: Roof): void {
  const w = 16;
  s.box(x, y, w, 11, (i, j) => (i < 2 || i > w - 3 || j < 2 ? beam(i, j) : s.plaster(LIME[1]!)(i, j)));
  glass(s, x + 5, y + 3, 6, 7);
  for (let j = 0; j < 12; j++) for (let i = -2 + j * 0.8; i < w + 2 - j * 0.8; i++) s.put(x + i, y + 10 + j, j < 1 ? 0x4a2418 : dim(roof(i + 20, j, i < w / 2 ? 1.12 : 0.8), 1));
}
/** Grapes or roses that climb a wall. */
function climbs(s: Site, x: number, y: number, w: number, h: number, bloom: number): void {
  if (s.plan.burn) return;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const v = clouds((x + i) * 0.13, (y + j) * 0.13, s.plan.look + 14, 2) + (1 - Math.abs(i / w - 0.5) * 2) * 0.22 - (j / h) * 0.1;
    if (v < 0.58) continue;
    const r = hash2(x + i, y + j, 15);
    s.put(x + i, y + j, r > 0.9 ? bloom : r > 0.55 ? 0x6c9a44 : r > 0.25 ? 0x4c7a38 : 0x33582c);
  }
}

// ---- The buildings ----

/** Two floors: a stone kitchen below with a round door, timber rooms above, a dormer and a chimney that smokes. */
function farmhouse(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12 * 1.04)];
  const roof = tiles(s, TILES[look % 4]!);
  slope(s, 0, wide, wall - 4, deep, roof, 6);
  const base = Math.round(wall * 0.5);
  const stone = rubble(0xa89a8a, look + 5, 14, 8);
  framed(s, 0, base, wide, wall - 4 - base, LIME[look % 4]!);
  s.box(0, 0, wide, base, (x, y) => dim(stone(x, y), (x < 3 ? 1.12 : x > wide - 5 ? 0.72 : 0.98) * (y > base - 4 ? 0.82 : 1)));
  // The timber floor sticks out a little over the stone
  s.box(-2, base - 1, wide + 4, 4, (x, y) => (y > 2 ? dim(WOOD, 1.2) : (x + 2) % 11 < 4 ? dim(WOOD, 0.9) : dim(WOOD, 0.55)));
  const n = Math.max(2, Math.floor((wide - 6) / 27));
  const door = look % n;
  for (let i = 0; i < n; i++) {
    const x = Math.round((wide / n) * (i + 0.5));
    if (i === door) plankDoor(s, x - 7, 14, Math.min(base - 3, 25), [0x4a6a4a, 0x7a4c34, 0x3f5c78][look % 3]!, true, 0, PALE);
    else glass(s, x - 5, Math.max(7, base - 19), 10, 11, { shutters: SHUTTER[look % 4]!, flowers: true });
    glass(s, x - 5, base + 9, 9, 11, { shutters: SHUTTER[(look + 1) % 4]!, flowers: (i + look) % 2 === 0 });
  }
  climbs(s, look % 2 ? 0 : wide - 26, 3, 26, wall - 12, look % 3 ? 0xc84860 : 0x7a4a90);
  if (!s.plan.burn && wide > 76) dormer(s, Math.round(wide * (look % 2 ? 0.26 : 0.6)), wall + Math.round(deep * 0.22), roof);
  stack(s, Math.round(wide * (look % 2 ? 0.74 : 0.2)), wall + deep - 14, 12, 19, 2, rubble(0x9a8a80, 5, 7, 5));
  if (look % 3 === 0) clutter(s, Math.round((wide / n) * (door + 0.5)) + 14, 2);
  ablaze(s, wide, wall, deep);
}

/** One room and a loft, its gable to the lane. Limewash, and tiles or thatch. */
function cottage(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  const straw = look % 3 === 1;
  const roof: Roof = straw ? thatch(0xb8965a, look) : tiles(s, TILES[(look + 1) % 4]!);
  const face = limed(s, LIME[look % 4]!, 10);
  const mid = wide / 2;
  const pitch = 1.04;
  const over = 5;
  for (let x = -over; x < wide + over; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let t = 0; t < deep; t++) {
      if (t > 4 && t < deep - 3 && lost(s, x + over, t, wide + over * 2, deep)) inside(s, x, edge + t, x + 40, t);
      else s.put(x, edge + t, t > deep - 3 ? dim(roof(x, t, 1), 0.5) : roof(t + 30, (mid + over - Math.abs(x + 0.5 - mid)) * 1.2, x + 0.5 < mid ? 1.12 : 0.74));
    }
  }
  for (let x = 0; x < wide; x++) {
    const top = wall + (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let y = 0; y < top; y++) {
      // The gable is timber: a king post, two braces and a tie beam
      const g = y - wall;
      const u = Math.abs(x + 0.5 - mid);
      const wood = y > wall && (u < 1.6 || g < 3 || Math.abs(u - g * 0.8 - 3) < 1.4);
      s.put(x, y, dim(wood ? beam(x, y) : face(x, y), (x > wide - 5 && y < wall ? 0.76 : 1) * (top - y < 6 ? 0.76 : 1)));
    }
    for (let t = 0; t < 4; t++) s.put(x, top - t + 1, t === 0 ? dim(WOOD, 1.5) : dim(WOOD, 0.8));
  }
  plankDoor(s, Math.round(mid - 6 + (look % 2 ? -wide * 0.2 : 0)), 12, Math.min(wall - 3, 24), [0x7a4c34, 0x4a6a4a, 0x8a5a34][look % 3]!, look % 2 === 0, 0, PALE);
  for (const x of look % 2 ? [wide * 0.62] : [wide * 0.12, wide * 0.72]) if (wide > 52) glass(s, Math.round(x), 12, 9, 10, { shutters: SHUTTER[look % 4]!, flowers: true });
  glass(s, Math.round(mid - 3), wall + 6, 7, 9);
  climbs(s, wide - 20, 2, 20, wall, 0xe8a0b8);
  stack(s, Math.round(mid + 6), Math.round(wall + mid * pitch + deep * 0.66), 10, 14, 1, rubble(0x9a8a80, 4, 7, 5));
  ablaze(s, wide, wall + mid * 0.5, deep);
}

/** The hall of a rich farm: white walls, a porch on round arches, tiles as far as one can see, and a small tower for doves. */
function homestead(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  const roof = tiles(s, TILES[look % 4]!);
  slope(s, 0, wide, wall - 4, deep, roof, 7);
  const face = limed(s, 0xf0e6d0, 8);
  s.box(0, 0, wide, wall - 4, (x, y) => dim(face(x, y), x > wide - 6 ? 0.76 : 1));
  s.box(-2, wall - 9, wide + 4, 5, (x, y) => (y > 3 ? 0x6a2c24 : y < 1 ? 0x8a7a68 : (x + 2) % 9 < 5 ? 0xb8503a : 0xe8d8b8));
  const n = Math.max(3, Math.floor(wide / 26));
  for (let i = 0; i < n; i++) glass(s, Math.round((wide / n) * (i + 0.5)) - 5, Math.round(wall * 0.58), 9, 13, { shutters: SHUTTER[(look + 2) % 4]!, flowers: i % 2 === 0, round: true });
  // The porch
  const high = Math.round(wall * 0.5);
  slope(s, 6, wide - 12, high, 17, roof, 5, true);
  s.box(4, 0, wide - 8, high, (_x, y) => mix(0x3a2a28, 0x6a5044, y / high));
  plankDoor(s, Math.round(wide / 2 - 9), 18, high - 6, 0x7a4c34, true, 2, PALE);
  for (const k of [0.2, 0.8]) glass(s, Math.round(wide * k) - 5, 10, 10, 11);
  const arches = Math.max(3, Math.round((wide - 12) / 24));
  const span = (wide - 12) / arches;
  for (let i = 0; i < arches; i++) {
    const x0 = 6 + i * span;
    for (let y = 0; y < high; y++) for (let x = 0; x < span; x++) {
      const r = span / 2 - 3;
      const up = Math.max(0, y - (high - r - 4));
      if (Math.hypot(x + 0.5 - span / 2, up) > r) s.put(x0 + x, y, dim(0xf0e6d4, (up > 0 && Math.hypot(x + 0.5 - span / 2, up) < r + 2.4 ? 0.84 : 1.02) * (x > span / 2 ? 0.86 : 1) * (y < 4 ? 0.8 : 1)));
    }
  }
  climbs(s, 2, high - 4, wide - 4, 20, 0x8a4a98);
  // Doves
  const [tx, tw] = [Math.round(wide * (look % 2 ? 0.08 : 0.74)), 26];
  const y0 = wall + Math.round(deep * 0.5);
  s.box(tx, y0, tw, 32, (x, y) => ((x % 7 === 3 && y % 8 > 4 && y > 6) ? 0x1c1620 : dim(face(x + 90, y + 40), x > tw - 5 ? 0.74 : 1)));
  for (let j = 0; j < 17; j++) for (let i = -3 + j * 0.95; i < tw + 3 - j * 0.95; i++) s.put(tx + i, y0 + 31 + j, roof(i + 20, j, i < tw / 2 ? 1.14 : 0.72));
  stack(s, Math.round(wide * 0.46), wall + deep - 12, 14, 17, 3, rubble(0x9a8a80, 5, 7, 5));
  ablaze(s, wide, wall, deep);
}

/** The great barn: boards and posts, a gate a hay cart fits through, and a hoist under the gable. */
function bigbarn(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  const roof = tiles(s, TILES[(look + 2) % 4]!);
  const mid = wide / 2;
  const pitch = 0.74;
  const over = 6;
  const boards: Paint = (x, y) => (x % 7 === 0 ? 0x3a2418 : dim(mix(0x8a5c3c, 0x9a8a78, clouds(x * 0.1, y * 0.03, look, 2) * 0.6), 0.78 + hash2(Math.floor(x / 7), y >> 4, look) * 0.3));
  for (let x = -over; x < wide + over; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let t = 0; t < deep; t++) {
      if (t > 4 && t < deep - 3 && lost(s, x + over, t, wide + over * 2, deep)) inside(s, x, edge + t, x + 40, t);
      else s.put(x, edge + t, t > deep - 3 ? dim(roof(x, t, 1), 0.5) : roof(t + 30, (mid + over - Math.abs(x + 0.5 - mid)) * 1.1, x + 0.5 < mid ? 1.1 : 0.72));
    }
  }
  const stone = rubble(0xa09488, look, 14, 8);
  for (let x = 0; x < wide; x++) {
    const top = wall + (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let y = 0; y < top; y++) {
      const post = x < 5 || x > wide - 6 || Math.abs(x - wide * 0.24) < 2.4 || Math.abs(x - wide * 0.76) < 2.4 || Math.abs(y - wall) < 2.5;
      s.put(x, y, dim(y < 11 ? stone(x, y) : post ? beam(x, y) : boards(x, y), top - y < 7 ? 0.74 : 1));
    }
    for (let t = 0; t < 4; t++) s.put(x, top - t + 1, t === 0 ? 0xa8785a : 0x5a3828);
  }
  const g = Math.round(Math.min(wide * 0.44, 46));
  archway(s, Math.round(mid - g / 2), g, Math.min(wall - 6, 38), s.plan.burn ? (i, j) => mix(0xff8a34, 0x1c1016, Math.min(1, 0.3 + Math.hypot((i - g / 2) / g, j / 40) * 1.2)) : look % 2 ? (i, j) => (j < 9 + hash2(i, 2, 5) * 5 ? dim(0xd8b45a, 0.7 + hash2(i, j, 6) * 0.4) : mix(0x2a1c1c, 0x4a3428, j / 40)) : gateWood(38));
  // The loft: hay looks out, and a rope hangs from its beam
  s.box(Math.round(mid - 8), wall + 8, 16, 17, (i, j) => (i < 2 || i > 13 || j < 2 || j > 14 ? 0x5a3828 : j < 9 + hash2(i, 3, 4) * 4 ? dim(0xd8b45a, 0.7 + hash2(i, j, 5) * 0.4) : 0x1c1418));
  s.box(Math.round(mid - 2), wall + 27, 4, 5, () => 0x4a3024);
  for (let y = 0; y < 26; y++) s.put(mid + 1, wall + 26 - y, 0xa89468);
  if (!s.plan.burn) {
    // Wheels and a rake lean at the wall
    for (const [cx, r] of [[wide * 0.13, 9]] as const) for (let a = 0; a < 40; a++) for (const q of [r, r - 1]) s.put(cx + Math.cos(a * 0.157) * q, r + Math.sin(a * 0.157) * q, 0x6a4a34);
    s.box(Math.round(wide * 0.8), 0, 15, 12, (i, j) => (j < 11 - Math.abs(i - 7) * 0.7 ? dim(0xd8b45a, 0.72 + hash2(i, j >> 1, 6) * 0.42) : 0x5a3828));
  }
  ablaze(s, wide, wall + 12, deep);
}

/** Boxes for horses, open to the yard. */
function stable(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  slope(s, 0, wide, wall - 3, deep, look % 2 ? tiles(s, TILES[(look + 1) % 4]!) : thatch(0xb8965a, look), 6);
  s.box(0, 0, wide, wall - 3, (x, y) => mix(0x1c1418, 0x3a2820, y / wall + (x % 9 === 0 ? -0.1 : 0)));
  const n = Math.max(2, Math.round(wide / 34));
  for (let i = 0; i < n; i++) {
    const x0 = (wide / n) * i;
    const x1 = (wide / n) * (i + 1);
    // Straw, half a door, and somebody with long ears who looks over it
    for (let x = Math.round(x0) + 4; x < x1 - 4; x++) {
      for (let y = 0; y < 4 + hash2(x, 2, look) * 5; y++) s.put(x, y, dim(0xd0ac58, 0.66 + hash2(x, y, 5) * 0.4));
      for (let y = 0; y < 17; y++) if (y > 14 || y < 3 || (x - x0) % 6 < 5) s.put(x, y, y > 14 || y < 3 ? dim(0x8a6040, 1.05) : dim(0x7a5236, 0.8 + hash2(x >> 2, y >> 2, 3) * 0.24));
    }
    if (!s.plan.burn && hash2(i, look, 7) > 0.3) {
      const coat = [0x7a4a2c, 0x4a3024, 0xb8a894, 0x2c2228][(i + look) % 4]!;
      const [cx, e] = [Math.round((x0 + x1) / 2), (i + look) % 2 ? 1 : -1];
      for (let j = 0; j < 12; j++) for (let k = -3; k <= 3; k++) s.put(cx + k - e * j * 0.2, 15 + j, dim(coat, 0.9 - k * 0.06 * e));
      for (let k = 0; k < 11; k++) for (let j = -2; j <= 2 - (k > 6 ? 1 : 0); j++) s.put(cx + e * k, 26 - k * 0.55 + j, dim(coat, k > 8 ? 0.7 : 1.08));
      for (const k of [-1, 2]) for (let j = 0; j < 4; j++) s.put(cx + k * e, 28 + j, dim(coat, 0.8));
      s.put(cx + e * 4, 25, 0x140c10);
      for (let j = 0; j < 11; j++) s.put(cx - e * 4, 17 + j, dim(coat, 0.5));
    }
  }
  for (let i = 0; i <= n; i++) s.box(Math.round((wide / n) * i) - (i === n ? 5 : i ? 2 : 0), 0, 5, wall - 3, (x, y) => dim(WOOD, (x < 2 ? 1.25 : 0.86) * (0.9 + hash2(i, y >> 2, 3) * 0.2)));
  s.box(0, wall - 9, wide, 6, (x, y) => dim(WOOD, y > 4 ? 1.3 : 0.9 + hash2(x >> 2, y, 4) * 0.2));
  ablaze(s, wide, wall, deep);
}

/** The mill: stone up to the first floor, timber above. The wheel turns beside it and is a thing of its own. */
function mill(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  const roof = tiles(s, TILES[look % 4]!);
  const mid = wide / 2;
  const pitch = 0.94;
  const over = 6;
  for (let x = -over; x < wide + over; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let t = 0; t < deep; t++) {
      if (t > 4 && t < deep - 3 && lost(s, x + over, t, wide + over * 2, deep)) inside(s, x, edge + t, x + 40, t);
      else s.put(x, edge + t, t > deep - 3 ? dim(roof(x, t, 1), 0.5) : roof(t + 30, (mid + over - Math.abs(x + 0.5 - mid)) * 1.15, x + 0.5 < mid ? 1.12 : 0.74));
    }
  }
  const base = Math.round(wall * 0.56);
  const stone = rubble(0x9c9288, look + 5, 14, 9);
  s.box(0, 0, wide, base, (x, y) => dim(mix(stone(x, y), 0x5a7048, Math.max(0, 1 - y / 14) * 0.5), x < 3 ? 1.14 : x > wide - 5 ? 0.7 : 0.98));
  framed(s, 0, base, wide, wall - base + 2, LIME[(look + 1) % 4]!);
  for (let x = 0; x < wide; x++) {
    const top = (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let y = 0; y < top; y++) s.put(x, wall + y, dim(Math.abs(x - mid) < 2 || y < 3 || Math.abs(Math.abs(x + 0.5 - mid) - y * 0.8 - 2) < 1.4 ? beam(x, y) : s.plaster(LIME[(look + 1) % 4]!)(x, y), top - y < 6 ? 0.74 : 1));
    for (let t = 0; t < 4; t++) s.put(x, wall + top - t + 1, t === 0 ? 0xa8785a : 0x5a3828);
  }
  plankDoor(s, Math.round(wide * 0.2), 15, 26, 0x7a4c34, true, 0, PALE);
  glass(s, Math.round(wide * 0.62), 12, 10, 12, { round: true });
  for (const k of [0.2, 0.62]) glass(s, Math.round(wide * k), base + 8, 9, 11, { shutters: SHUTTER[look % 4]!, flowers: true });
  // The door where sacks go up
  s.box(Math.round(mid - 7), wall + 4, 14, 16, (i, j) => (i < 2 || i > 11 || j < 2 || j > 13 ? 0x5a3828 : 0x1c1418));
  s.box(Math.round(mid - 2), wall + 23, 4, 4, () => 0x4a3024);
  if (!s.plan.burn) {
    for (let y = 0; y < 34; y++) s.put(mid + 1, wall + 22 - y, 0xa89468);
    s.box(Math.round(mid - 4), wall - 24, 11, 11, (i, j) => (i + j > 1 && i - j < 9 ? dim(0xe0d0a8, i > 7 ? 0.72 : 1) : beam(i, j)));
    for (const [x, k] of [[wide * 0.44, 0], [wide * 0.5, 7]] as const) s.box(Math.round(x), k, 12, 8, (i, j) => dim(0xe0d0a8, (j === 0 || i === 11 ? 0.66 : 0.98) + (i === 5 && j > 5 ? -0.3 : 0)));
  }
  stack(s, Math.round(wide * 0.72), Math.round(wall + mid * pitch + deep * 0.4), 11, 15, 1, rubble(0x9a8a80, 5, 7, 5));
  ablaze(s, wide, wall + 14, deep);
}

/** The village church: a Roman front with four columns, a nave behind it, and a square tower with a bell. */
function chapel(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  const roof = tiles(s, TILES[look % 4]!);
  const marble = 0xe8dcc8;
  const mid = wide / 2;
  const pitch = 0.62;
  const stone = s.stone(0xd8c8ae, 15, 9);
  // The tower stands behind the nave, to one side
  const [tw, tx] = [Math.round(wide * 0.34), Math.round(wide * 0.62)];
  const th = wall + deep + 46;
  s.box(tx, wall, tw, th - wall, (x, y) => dim(stone(x, y), x < 3 ? 1.14 : x > tw - 6 ? 0.66 : 0.94));
  for (let x = -2; x < tw + 2; x++) for (let y = 0; y < 4; y++) s.put(tx + x, th - 26 + y, dim(marble, y > 2 ? 1.05 : 0.7));
  for (const k of [0.3, 0.7]) archway2(s, Math.round(tx + tw * k) - 4, th - 20, 8, 15, s.plan.burn ? 0x1a1016 : 0x241c28);
  if (s.plan.burn !== 2) for (let y = -4; y <= 3; y++) for (let x = -3; x <= 3; x++) if (Math.abs(x) < 3.6 - Math.max(0, y) * 0.6) s.put(tx + tw * 0.3 + x, th - 11 + y, x < 0 ? 0xe8b850 : 0xa87828);
  for (let j = 0; j < 27; j++) for (let i = -4 + j * (tw + 8) / 54; i < tw + 4 - j * (tw + 8) / 54; i++) if (s.plan.burn !== 2 || j < 9 + hash2(i | 0, 3, 5) * 6) s.put(tx + i, th + j, roof(i + 20, j, i < tw / 2 ? 1.14 : 0.7));
  if (s.plan.burn !== 2) for (let y = 0; y < 14; y++) { s.put(tx + tw / 2, th + 25 + y, 0xf0c860); if (y === 9) for (let x = -3; x <= 3; x++) s.put(tx + tw / 2 + x, th + 25 + y, 0xf0c860); }
  // The nave
  const over = 6;
  for (let x = -over; x < wide + over; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let t = 0; t < deep; t++) {
      if (t > 4 && t < deep - 3 && lost(s, x + over, t, wide + over * 2, deep)) inside(s, x, edge + t, x + 40, t);
      else s.put(x, edge + t, t > deep - 3 ? dim(roof(x, t, 1), 0.5) : roof(t + 30, (mid + over - Math.abs(x + 0.5 - mid)) * 1.1, x + 0.5 < mid ? 1.12 : 0.74));
    }
  }
  for (let k = 0; k < 3; k++) s.box(-4 + k * 2, k * 4, wide + 8 - k * 4, 4, (x, y) => dim(marble, y > 2 ? 1.04 : 0.72 + hash2(x >> 3, k, 3) * 0.12));
  s.box(2, 12, wide - 4, wall - 22, (x, y) => dim(stone(x, y), 0.7));
  archway(s, Math.round(mid - 9), 18, Math.round(wall * 0.52), s.plan.burn ? (i, j) => mix(0xff8a34, 0x1c1016, Math.min(1, 0.3 + Math.hypot((i - 9) / 18, j / 30))) : gateWood(28), 12);
  for (const k of [0.2, 0.8]) glass(s, Math.round(wide * k) - 4, 24, 8, 15, { round: true });
  for (let i = 0; i < 4; i++) {
    const x = Math.round(3 + ((wide - 15) / 3) * i);
    for (let y = 12; y < wall - 10; y++) for (let k = 0; k < 9; k++) {
      const cap = y < 15 || y > wall - 14;
      if (cap || (k > 0 && k < 8)) s.put(x + k, y, dim(marble, cap ? 1.02 : [0, 0.86, 1.08, 1.0, 0.92, 0.84, 0.72, 0.6][k]!));
    }
  }
  s.box(-3, wall - 10, wide + 6, 10, (x, y) => (y < 2 || y > 7 ? dim(marble, y > 7 ? 1.06 : 0.66) : x % 11 < 6 ? dim(marble, 0.94) : 0xa03c34));
  for (let x = 0; x < wide; x++) {
    const top = (mid - Math.abs(x + 0.5 - mid)) * pitch;
    for (let y = 0; y < top; y++) s.put(x, wall + y, top - y < 4 ? dim(marble, 1.05) : y < 2 ? dim(marble, 0.62) : 0xb0503c);
  }
  // A golden cross in a ring of rays
  const cy = wall + mid * pitch * 0.4;
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
    const q = Math.hypot(x, y);
    if ((Math.abs(x) < 1.4 && y > -7) || (Math.abs(y - 2) < 1.4 && Math.abs(x) < 5) || (q > 6.4 && q < 7.8)) s.put(mid + x, cy + y, x + y > 2 ? 0xffe09a : 0xe0a83c);
  }
  ablaze(s, wide, wall + 8, deep);
}
function archway2(s: Site, x: number, y: number, w: number, h: number, c: number): void {
  for (let j = -1; j < h + 2; j++) for (let i = -2; i < w + 2; i++) {
    const up = Math.max(0, j - (h - w / 2));
    const q = Math.hypot(i + 0.5 - w / 2, up);
    if (q <= w / 2) s.put(x + i, y + j, c);
    else if (q < w / 2 + 2) s.put(x + i, y + j, dim(PALE, 1.02));
  }
}

/** A square tower at the edge of the village: stone, a timber gallery, and somebody who stays awake. */
function watchtower(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  const stone = rubble(0xa4988c, look + 3, 14, 9);
  const roof = tiles(s, TILES[look % 4]!);
  s.box(0, 0, wide, wall, (x, y) => dim(stone(x, y), (x < 3 ? 1.16 : x > wide - 7 ? 0.64 : 0.96) * (0.84 + (0.2 * y) / wall)));
  plankDoor(s, Math.round(wide / 2 - 7), 14, 25, 0x6a4630, true, 0, PALE);
  for (const y of [40, 66]) if (y < wall - 18) s.box(Math.round(wide / 2 - 2), y, 4, 11, () => 0x14101a);
  // The gallery
  s.box(-5, wall - 2, wide + 10, 4, (x, y) => dim(WOOD, y > 2 ? 1.3 : x % 8 < 3 ? 0.9 : 0.5));
  if (s.plan.burn !== 2) {
    s.box(-3, wall + 2, wide + 6, 26, (x, y) => (y < 11 ? (x % 6 === 0 || y > 9 ? dim(WOOD, 1.15) : dim(0x7a5236, 0.86 + hash2(x >> 1, y >> 2, 3) * 0.2)) : (x + 3) % 15 < 3 ? dim(WOOD, 1) : 0x1c1620));
    s.box(Math.round(wide * 0.36), wall + 15, 5, 7, (i, j) => (i === 0 || i === 4 || j === 6 ? 0x4a3a30 : 0xffc870));
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) s.shine(Math.round(wide * 0.36) + i, wall + 15 + j, 0xffb050, 230);
    const r = (wide + 16) / 2;
    const tall = Math.max(18, Math.round(deep * 0.7));
    for (let j = 0; j < tall; j++) for (let i = (j / tall) * r; i < wide + 16 - (j / tall) * r; i++) {
      const x = i - 8;
      if (s.plan.burn === 1 && lost(s, i, j, wide + 16, tall)) inside(s, x, wall + 27 + j, x + 30, j);
      else s.put(x, wall + 27 + j, j < 1 ? 0x4a2418 : roof(i + 20, j, i < r ? 1.14 : 0.72));
    }
    for (let y = 0; y < 9; y++) s.put(wide / 2, wall + 26 + tall + y, 0xe8b850);
  } else for (let x = 0; x < wide; x++) for (let y = 0; y < 16 * hash2(x >> 2, 4, look); y++) s.put(x, wall + y, mix(stone(x, y), 0x1c1418, 0.5));
  drape(s, wide * 0.5, wall - 6, (s.plan.flag ?? 'empire') as FlagKind);
  ablaze(s, wide, wall, deep * 0.4);
}

/** Bread since before the empire: a brick oven like a beehive, an open counter, and a warm smell. */
function bakehouse(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  const roof = tiles(s, TILES[(look + 1) % 4]!);
  slope(s, 0, wide, wall - 4, deep, roof, 6);
  const face = limed(s, LIME[(look + 2) % 4]!, 9);
  s.box(0, 0, wide, wall - 4, (x, y) => dim(face(x, y), x > wide - 5 ? 0.76 : 1));
  // The counter: loaves on boards, and light from the oven behind them
  const [a, b] = [Math.round(wide * 0.36), Math.round(wide * 0.86)];
  const shut = s.plan.burn > 0;
  for (let y = 14; y < 34; y++) for (let x = a; x < b; x++) {
    const k = Math.hypot((x - wide * 0.72) / (wide * 0.2), (y - 20) / 13);
    s.put(x, y, x < a + 2 || x > b - 3 || y > 31 ? beam(x, y) : shut ? 0x140c10 : mix(0xe8843a, 0x3a221c, Math.min(1, k * 0.8)));
    if (!shut && k < 0.8) s.shine(x, y, 0xff8a34, Math.round(150 * (1 - k)));
  }
  s.box(a - 3, 10, b - a + 6, 5, (x, y) => (y > 3 ? 0xb07c4c : dim(0x8a5c3c, x % 11 === 0 ? 0.6 : 0.95)));
  if (!shut) for (let i = 0; i < (b - a) / 10 - 1; i++) for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) if (Math.hypot((x - 3.5) / 4, (y - 1) / 3.6) < 1) s.put(a + 4 + i * 10 + x, 15 + y, dim(0xd8984c, 1.1 - x * 0.04 - (y < 1 ? 0.2 : 0)));
  // A cloth against the sun
  for (let t = 0; t < 11; t++) for (let x = a - 5; x < b + 5; x++) s.put(x, 44 - t, shut && hash2(x >> 2, t, 5) > 0.5 ? 0x2a1c1c : dim(Math.floor((x - a) / 7) & 1 ? 0xf0e4cc : 0xc0503c, 1.1 - t * 0.03));
  plankDoor(s, Math.round(wide * 0.1), 14, 25, 0x4a6a4a, true, 0, PALE);
  glass(s, Math.round(wide * 0.12) + 1, wall - 19, 9, 10, { shutters: SHUTTER[look % 4]!, flowers: true });
  stack(s, Math.round(wide * 0.66), wall + deep - 18, 17, 24, 2, rubble(0xa86a50, 5, 6, 4));
  ablaze(s, wide, wall, deep);
}

/** The smith works in the open, under a roof on posts. */
function forge(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  slope(s, 0, wide, wall - 3, deep, tiles(s, TILES[(look + 3) % 4]!), 6);
  const stone = rubble(0x968c84, look, 14, 8);
  s.box(0, 0, wide, wall - 3, (x, y) => dim(stone(x, y), 0.52 + (y / wall) * 0.16));
  const live = s.plan.burn !== 2;
  const cx = Math.round(wide * 0.68);
  // The hearth, the hood over it, and tools on the wall
  s.box(cx - 17, 0, 34, 17, (x, y) => dim(stone(x + 60, y), y > 14 ? 1.2 : 0.95));
  for (let y = 0; y < wall - 34; y++) for (let x = -Math.max(5, 16 - y * 0.6); x <= Math.max(5, 16 - y * 0.6); x++) s.put(cx + x, 30 + y, dim(stone(x + 90, y), x < 0 ? 0.92 : 0.64));
  for (let y = 0; y < 13; y++) for (let x = -12; x <= 12; x++) {
    const k = Math.hypot(x / 12, y / 13);
    const c = live ? FIRE[Math.max(0, Math.min(3, Math.floor((1.15 - k) * 3.6)))]! : 0x140c10;
    s.put(cx + x, 17 + y, c);
    if (live) s.shine(cx + x, 17 + y, c, Math.round(255 * Math.max(0.1, 1 - k)));
  }
  if (live) s.fire(cx, 18, 'small');
  for (const [i, x] of [wide * 0.1, wide * 0.17, wide * 0.24, wide * 0.32].entries()) for (let y = 0; y < 12 + (i % 2) * 4; y++) s.put(x, 34 - y, y > 8 ? 0x9aa2b4 : 0x6a4a34);
  s.box(Math.round(wide * 0.12), 0, 13, 14, (i, j) => (j % 6 === 1 ? 0x4a4450 : dim(0x7a5236, [0.7, 0.9, 1.05, 1.15, 1.1, 1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.45][i]!)));
  for (const x of [0, Math.round(wide * 0.42), wide - 6]) s.box(x, 0, 6, wall - 3, (i, y) => dim(WOOD, (i < 2 ? 1.3 : i > 4 ? 0.7 : 1) * (0.9 + hash2(x, y >> 2, 3) * 0.2)));
  s.box(0, wall - 9, wide, 6, (x, y) => dim(WOOD, y > 4 ? 1.3 : 0.9 + hash2(x >> 2, y, 4) * 0.2));
  stack(s, cx - 8, wall + deep - 14, 16, 22, 1, stone);
  ablaze(s, wide, wall, deep);
}

/** Boards, a crooked door and whatever does not fit anywhere else. Hens live here, too. */
function shed(s: Site): void {
  const { w, d, h, look } = s.plan;
  const [wide, wall, deep] = [Math.round(w * 16), Math.round(h * 16), Math.round(d * 12)];
  slope(s, 0, wide, wall - 3, deep, look % 2 ? thatch(0xb8965a, look) : tiles(s, TILES[look % 4]!), 4);
  s.box(0, 0, wide, wall - 3, (x, y) => (x % 6 === 0 ? 0x3a2418 : dim(mix(0x8a6446, 0xa09484, hash2(Math.floor(x / 6), 2, look) * 0.6), 0.76 + hash2(Math.floor(x / 6), y >> 3, look) * 0.28)));
  plankDoor(s, Math.round(wide * 0.3), 11, Math.min(wall - 5, 20), 0x6a4630);
  if (wide > 40) s.box(Math.round(wide * 0.66), 9, 9, 8, (i, j) => (i === 0 || j === 0 || i === 8 || j === 7 ? 0x4a3024 : i === 4 ? 0x4a3024 : 0x1c1620));
  ablaze(s, wide, wall, deep);
}

const tall = (more: (p: BuildingPlan) => number) => (p: BuildingPlan): number => p.h * 16 + p.d * 12.6 + more(p);
export const RURAL: Partial<Record<BuildingPlan['style'], { make: (s: Site) => BuildingPicture; tall: (p: BuildingPlan) => number }>> = Object.fromEntries(
  Object.entries({
    farmhouse: [farmhouse, tall(() => 34)], cottage: [cottage, tall((p) => p.w * 8.4 + 34)], homestead: [homestead, tall(() => 62)], bigbarn: [bigbarn, tall((p) => p.w * 6 + 14)], stable: [stable, tall(() => 16)],
    mill: [mill, tall((p) => p.w * 7.6 + 30)], chapel: [chapel, tall((p) => p.w * 5 + 96)], watchtower: [watchtower, tall(() => 70)], bakehouse: [bakehouse, tall(() => 34)], forge: [forge, tall(() => 34)], shed: [shed, tall(() => 14)],
  } as Record<string, [(s: Site) => void, (p: BuildingPlan) => number]>).map(([id, [paint, high]]) => [id, { make: (s: Site) => { paint(s); return s.outline(); }, tall: high }]),
);
/** Their windows glow at night, and hardly at all by day. */
export const GLOWS = new Set<string>(Object.keys(RURAL));
