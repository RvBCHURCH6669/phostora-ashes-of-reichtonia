import { hash2 } from '../core/rng';
import { GUIDE } from '../world/guide';
import type { Site } from './buildings';
import { dim, mix } from './colour';
import { ashlar, carving, rubble, slate, turf, thatch, type Paint } from './masonry';
import { ablaze, bartizan, drape, gable, plankDoor, signboard, slope, stack, type Roof } from './midstad';
import { clouds } from './noise';

// The streets of the two inner rings of Midstad, as docs/buildings.md describes them. The old town is Edinburgh, Stirling and
// Culross; the ring by the river is medieval Dublin, Kilkenny and Galway. Nothing here is younger than the year 1550.

const PALE = 0xb4a898;
const OAK = [0x3c2a1e, 0x46301f, 0x35281f, 0x4e3826];
const FIRE = [0x7a1c14, 0xd8481c, 0xff9a34, 0xffe08a];

/** Clay tiles, each a small wave. */
function pantile(colour: number, seed: number): Roof {
  return (u, t, lit) => {
    const row = Math.floor(t / 6);
    const k = (((u + row) % 5) + 5) % 5;
    const moss = clouds(u * 0.05, t * 0.08, seed + 9, 2) > 0.7;
    const v = [0.7, 0.98, 1.18, 1.04, 0.82][Math.floor(k)]! * (((t % 6) + 6) % 6 < 1 ? 0.66 : 1) * (0.86 + hash2(Math.floor((u + row) / 5), row, seed) * 0.26);
    return dim(moss ? mix(colour, 0x5c6a38, 0.5) : colour, v * lit);
  };
}
/** Slabs of brown stone, large below and small at the ridge. */
function stoneTile(colour: number, seed: number): Roof {
  return (u, t, lit) => {
    const row = Math.floor(t / 7);
    const wide = 8 + Math.floor(hash2(row, 3, seed) * 5);
    const X = u + hash2(row, 7, seed) * 20;
    const edge = ((X % wide) + wide) % wide < 1 || ((t % 7) + 7) % 7 < 1;
    const moss = clouds(u * 0.06, t * 0.07, seed + 4, 2) > 0.66;
    return dim(moss ? mix(colour, 0x5a6838, 0.45) : colour, (edge ? 0.58 : 0.84 + hash2(Math.floor(X / wide), row, seed + 1) * 0.34) * lit);
  };
}
/** The roof the guide names for this kind of house. */
function roofOf(id: string, look: number): Roof {
  const list = GUIDE[id]!.roofs;
  const r = list[look % list.length]!;
  if (r.kind === 'pantile') return pantile(r.colour ?? 0xa8583c, look);
  if (r.kind === 'stone') return stoneTile(r.colour ?? 0x7a6c5c, look);
  if (r.kind === 'thatch') return thatch(r.colour ?? 0x9a8450, look);
  if (r.kind === 'turf') return turf(look);
  return slate(r.colour ?? 0x4e586c, look);
}
const toneOf = (id: string, look: number): number => {
  const list = GUIDE[id]!.walls;
  return list[(look * 5 + 1) % list.length]!;
};
/** Old lime wash over rubble: a little uneven, thin at the foot, and off in a few places. */
function limed(colour: number, seed: number): Paint {
  const under = rubble(0x8a8078, seed + 3, 11, 7);
  return (x, y) => {
    const n = clouds(x * 0.05, y * 0.06, seed + 20, 3);
    if (n > 0.74 - Math.max(0, 12 - y) * 0.016) return dim(under(x, y), 0.96);
    const rain = clouds(x * 0.22, y * 0.02, seed + 31, 2);
    return dim(colour, 0.88 + n * 0.16 - (rain > 0.62 ? 0.07 : 0) - (n > 0.7 ? 0.1 : 0) + hash2(x | 0, y | 0, 6) * 0.05);
  };
}

/** Small and deep: leaded glass in the upper half, a wooden shutter in the lower. Some are shut altogether. */
function casement(s: Site, x: number, y: number, w: number, h: number, frame = PALE): void {
  const { burn, look } = s.plan;
  const r = hash2(x | 0, y | 0, look + 3);
  const lit = burn === 1 || (burn !== 2 && burn !== 4 && r > 0.64);
  const shut = !burn && r < 0.2;
  if (burn === 1 || burn === 2) for (let j = 0; j < 12; j++) for (let i = -1; i <= w; i++) if (hash2(x + i, y + j, 5) > 0.3 + j * 0.055) s.put(x + i, y + h + 1 + j, mix(0x1c1218, 0x4a3a40, j / 14));
  const wood = OAK[(look + (x >> 3)) & 3]!;
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    if (i < 0 || j < 0 || i >= w || j >= h) {
      s.put(x + i, y + j, dim(frame, j >= h ? 1.12 : j < 0 ? 1.02 : i < 0 ? 0.92 : 0.68));
      continue;
    }
    if (shut || (j < h * 0.42 && burn !== 1)) {
      s.put(x + i, y + j, burn === 2 ? 0x140c0e : j === Math.floor(h * 0.42) - 1 || (shut && j === h - 2) ? dim(wood, 0.6) : dim(wood, (i % 3 === 2 ? 0.8 : 1.3) + hash2(i, x, 2) * 0.2));
      continue;
    }
    const lead = (i + j) % 3 === 0 || (i - j + 30) % 3 === 0;
    if (lit) {
      const c = burn === 1 ? FIRE[Math.min(3, Math.floor((hash2(x + i, y + j, 9) * 0.4 + (1 - j / h) * 0.7) * 3.4))]! : lead ? 0xb06c28 : 0xffc468;
      s.put(x + i, y + j, c);
      s.shine(x + i, y + j, 0xffa840, burn ? 255 : lead ? 60 : 130);
    } else s.put(x + i, y + j, burn === 2 ? 0x120a10 : lead ? 0x4c4a4c : j > h - 2 ? 0x141218 : 0x262632);
  }
}
/** Two pointed lights side by side with a carved hood over them. */
function paired(s: Site, cx: number, y: number, h: number, frame = 0xc4bcac): void {
  const { burn, look } = s.plan;
  const lit = burn === 1 || (burn !== 2 && burn !== 4 && hash2(cx | 0, y | 0, look + 5) > 0.5);
  for (let j = -1; j < h + 4; j++) for (let i = -7; i <= 7; i++) {
    const u = Math.abs(i) - 3.2;
    const open = Math.abs(u) + Math.max(0, j - h * 0.62) ** 1.3 * 0.42 < 2.4 && j >= 0 && Math.abs(i) > 0.6;
    if (open) {
      const lead = (i + j + 30) % 3 === 0;
      const c = burn === 1 ? FIRE[1 + (j & 1)]! : lit ? (lead ? 0xb06c28 : 0xffc468) : lead ? 0x4a484c : 0x22222e;
      s.put(cx + i, y + j, c);
      if (lit) s.shine(cx + i, y + j, 0xffa840, burn ? 230 : 120);
    } else if (Math.abs(i) < 7 && j < h + 1) s.put(cx + i, y + j, dim(frame, j < 0 ? 1.08 : i === 0 ? 0.96 : i < 0 ? 0.98 : 0.76));
    else if (j === h + 1 || (j === h + 2 && Math.abs(i) < 6) || (Math.abs(i) === 7 && j > h - 3 && j <= h + 1)) s.put(cx + i, y + j, dim(frame, j > h + 1 ? 1.16 : 0.62));
  }
}
/** One floor of black oak and lime. It rests on the ends of its own beams. */
function framed(s: Site, x0: number, wide: number, y0: number, h: number, lime: number, seed: number): void {
  const oak = OAK[seed & 3]!;
  const wash = limed(lime, seed);
  const bay = 11;
  s.box(x0, y0, wide, h, (x, y) => {
    if (y < 3) return y < 2 && ((x + 40) % 7) < 3 ? dim(0x7a5a3c, 0.9) : dim(oak, y === 2 ? 1.25 : 0.7);
    if (y > h - 3) return dim(oak, y === h - 1 ? 1.3 : 0.9);
    const u = x % bay;
    if (u < 2 || x > wide - 3) return dim(oak, u === 0 ? 1.28 : 0.92);
    // Braces in the outer bays, and a cross here and there
    const k = Math.floor(x / bay);
    const n = Math.floor(wide / bay);
    const t = (y - 3) / (h - 6);
    if ((k === 0 && Math.abs(u / bay - t) < 0.14) || (k === n - 1 && Math.abs(1 - u / bay - t) < 0.14)) return dim(oak, 1.02);
    if (hash2(k, seed, 4) > 0.72 && k > 0 && k < n - 1 && (Math.abs(u / bay - t) < 0.12 || Math.abs(1 - u / bay - t) < 0.12)) return dim(oak, 1.06);
    return dim(wash(x, y + y0), (y > h - 6 ? 0.72 : 1) * (x > wide - 7 ? 0.84 : 1));
  });
}
/** A floor faced with upright boards, as they built them out over the Lawnmarket. */
function boarded(s: Site, x0: number, wide: number, y0: number, h: number, seed: number): void {
  const oak = [0x5a4230, 0x4c3a2e, 0x64492f][seed % 3]!;
  s.box(x0, y0, wide, h, (x, y) => {
    if (y < 3) return y < 2 && ((x + 40) % 8) < 3 ? dim(0x7e6044, 0.86) : dim(oak, y === 2 ? 1.2 : 0.56);
    if (y > h - 3) return dim(oak, 1.3);
    const plank = Math.floor(x / 5);
    return dim(oak, (x % 5 === 0 ? 0.6 : 0.84 + hash2(plank, seed, 3) * 0.3 + hash2(x, y >> 2, 5) * 0.07) * (x > wide - 5 ? 0.78 : 1));
  });
}
/** A wooden booth in the ground floor: a counter that folds down, a flap that folds up, and whatever is sold there. */
function booth(s: Site, x: number, w: number, seed: number): void {
  const { burn } = s.plan;
  const oak = OAK[seed & 3]!;
  const h = 25;
  s.box(x, 0, w, h, (i, j) => {
    if (i < 2 || i > w - 3 || j > h - 3) return dim(oak, i === 0 || j === h - 1 ? 1.35 : 0.9);
    if (j < 9) return dim(oak, (i % 5 === 0 ? 0.62 : 1.05) + (j === 8 ? 0.5 : 0));
    return burn === 2 ? 0x120c10 : mix(0x6a3e1c, 0x1c1210, Math.min(1, Math.hypot((i - w / 2) / (w * 0.6), (j - 15) / 13)));
  });
  if (burn === 2) return;
  if (burn !== 4) for (let j = 10; j < h - 3; j++) for (let i = 3; i < w - 3; i++) if (Math.hypot((i - w / 2) / (w * 0.5), (j - 15) / 9) < 1) s.shine(x + i, j, 0xd87828, 46);
  // The goods: loaves, cloth, pots, or candles
  const goods = [[0xc89450, 0xb07a38], [0x8a3438, 0x3a5a7a], [0xb0623c, 0x7a4430], [0xe4d8b8, 0xc8b48c]][seed % 4]!;
  for (let k = 0; k * 7 + 9 < w; k++) s.box(x + 4 + k * 7, 9, 5, 3 + ((k + seed) % 2), (i, j) => dim(goods[k % 2]!, i === 0 ? 1.15 : j === 0 ? 0.7 : 0.95));
  // The flap, propped up with two sticks
  for (let j = 0; j < 5; j++) for (let i = -1; i < w + 1; i++) s.put(x + i, h - 2 - j * 0.7 + 1, dim(oak, (i % 6 === 0 ? 0.8 : 1.5) - j * 0.12));
}
/** A stone stair along the front, up to a door on the first floor. */
function outsideStair(s: Site, x: number, w: number, high: number, left: boolean, stone: Paint): void {
  for (let i = 0; i < w; i++) {
    const k = left ? i / w : 1 - i / w;
    const steps = Math.round(high / 3.4);
    const land = 0.72;
    const top = Math.round((k > land ? 1 : Math.ceil((k / land) * steps) / steps) * high);
    for (let j = 0; j < top; j++) s.put(x + i, j, j > top - 2 ? dim(PALE, 1.14) : j > top - 4 ? dim(PALE, 0.72) : dim(stone(x + i + 50, j), 0.84));
    // A low arch under the landing, where the peat lies
    const u = left ? w - i : i;
    if (u > 4 && u < 15 && high > 16) for (let j = 0; j < 11 - Math.abs(u - 9.5) * 0.7; j++) s.put(x + i, j, j < 4 && hash2(i >> 1, j, 3) > 0.4 ? 0x4a3626 : 0x120e12);
  }
}
/** A dark way through the house, with a lantern in it. */
function passage(s: Site, cx: number, w: number, h: number): void {
  const half = w / 2;
  for (let y = 0; y < h + 4; y++) for (let x = -half - 3; x <= half + 3; x++) {
    const e = Math.hypot(x, Math.max(0, y - (h - half)));
    if (e <= half) {
      const glow = s.plan.burn ? 0 : Math.max(0, 1 - Math.hypot(x / 7, (y - h * 0.62) / 9));
      s.put(cx + x, y, mix(0x0c080c, 0x8a5420, glow * 0.8));
      if (glow > 0.2) s.shine(cx + x, y, 0xffa040, Math.round(glow * 90));
    } else if (e <= half + 3) s.put(cx + x, y, dim(PALE, Math.floor((Math.atan2(Math.max(0, y - (h - half)), x) + 4) * 5) & 1 ? 0.88 : 1.1));
  }
  if (!s.plan.burn) s.box(Math.round(cx) - 1, Math.round(h * 0.56), 3, 5, (i, j) => (i === 1 && j > 0 && j < 4 ? 0xffd070 : 0x2c241e));
}
/** A carved finial and plain coping on a gable. */
function finial(s: Site, cx: number, y: number): void {
  for (let j = 0; j < 9; j++) for (let i = -3; i <= 3; i++) if ((Math.abs(i) < 1.2 && j < 9) || (j > 3 && j < 7 && Math.abs(i) < 3.4 - Math.abs(j - 5))) s.put(cx + i, y + j, dim(0xc4bcac, i < 0 ? 1.14 : 0.8));
}

// ---- The old town: Edinburgh, Stirling, Culross ----

/** Six floors of grey stone with a skin of oak boards on the upper ones, crow steps, and booths on the street. */
export function land(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const storey = 17;
  const floors = Math.max(3, Math.round((s.plan.h * 16) / storey));
  const wall = floors * storey + 8;
  const deep = Math.round(d * 12);
  const tone = toneOf('land', look);
  const stone = look % 3 === 1 ? rubble(tone, look + 8, 11, 7) : ashlar(tone, look + 3, 12, 7, 0.62);
  const apex = gable(s, 0, wide, wall, 1.16, Math.round(deep * 0.82), roofOf('land', look), stone, look % 2 ? 6 : 5);
  s.box(0, 0, wide, wall, (x, y) => dim(stone(x, y), x < 2 ? 1.12 : x > wide - 4 ? 0.7 : 1));
  if (apex - wall > 30) casement(s, Math.round(wide / 2) - 3, wall + 20, 6, 8);
  casement(s, Math.round(wide / 2) - 3, wall + 5, 6, 8);
  stack(s, Math.round(wide / 2) - 8, Math.round(apex + deep * 0.36), 16, 15, 2, stone);
  // Which floors wear boards: always some, never the lowest
  const from = 1 + (look % 2);
  const to = Math.min(floors - 1, from + 1 + (look % 3 === 0 ? 1 : 0));
  const n = Math.max(2, Math.round(wide / 22));
  for (let f = 1; f < floors; f++) {
    const y = 8 + f * storey;
    const out = f >= from && f <= to ? 2 + (f - from) : 0;
    if (out) boarded(s, -out, wide + out * 2, y - 3, storey, look + f);
    for (let i = 0; i < n; i++) if (hash2(i, f, look + 2) > 0.14) casement(s, Math.round((wide / n) * (i + 0.5)) - 3, y + 3, 6, 9, out ? 0x7a5c40 : PALE);
  }
  // Under the boards it is dark
  for (let x = 0; x < wide; x++) for (let y = 0; y < 3; y++) s.put(x, 8 + from * storey - 4 - y, dim(stone(x, y), 0.5 + y * 0.12));
  const half = Math.round(wide * 0.58);
  const left = look % 2 === 0;
  booth(s, left ? wide - half - 2 : 2, half, look);
  plankDoor(s, left ? 5 : wide - 17, 11, 21, OAK[(look + 1) & 3]!, true);
  if (look % 4 === 0) s.box(left ? 3 : wide - 19, 27, 16, 6, carving(16, 6, PALE, look));
  if (look % 3 === 0) signboard(s, left ? wide - half - 6 : half - 8, 25, look);
  if (look % 5 === 2) bartizan(s, left ? 2 : wide - 3, Math.round(wall * 0.5), 8, Math.round(wall * 0.54), stone, roofOf('land', look), 24);
  if (look % 7 === 4) drape(s, wide * 0.5, wall - 4, 'knot');
  ablaze(s, wide, wall + 8, deep);
}

/** Ochre or cream, with a stair outside and red tiles: how people live who have a boat and three daughters. */
export function forestair(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const storey = 20;
  const floors = Math.max(3, Math.round((s.plan.h * 16) / storey));
  const wall = floors * storey - 2;
  const deep = Math.round(d * 12);
  const wash = limed(toneOf('forestair', look), look);
  const rough = rubble(0x8c8480, look + 2, 11, 7);
  const roof = roofOf('forestair', look);
  const along = look % 3 === 1 && wide > 84;
  if (along) {
    slope(s, 0, wide, wall - 3, Math.round(deep * 0.86), roof, 3);
    s.box(0, 0, wide, wall, (x, y) => dim(wash(x, y), x < 2 ? 1.08 : x > wide - 5 ? 0.74 : y > wall - 5 ? 0.78 : 1));
    // Two small dormers push up through the tiles
    for (const k of [0.26, 0.74]) {
      gable(s, Math.round(wide * k) - 9, 18, wall - 3, 1.1, 14, roof, wash, 4);
      casement(s, Math.round(wide * k) - 3, wall, 6, 8);
    }
    for (const x of [3, wide - 14]) stack(s, x, wall + Math.round(deep * 0.6), 11, 15, 1, rough);
  } else {
    const apex = gable(s, 0, wide, wall, 1.04, Math.round(deep * 0.84), roof, wash, 5);
    s.box(0, 0, wide, wall, (x, y) => dim(wash(x, y), x < 2 ? 1.08 : x > wide - 5 ? 0.76 : 1));
    casement(s, Math.round(wide / 2) - 3, wall + 8, 6, 9);
    stack(s, Math.round(wide / 2) - 6, Math.round(apex + deep * 0.34), 12, 13, 1, rough);
  }
  // Stone at the corners and around every opening
  for (let y = 0; y < wall; y++) for (const e of [0, 1]) for (let x = 0; x < (Math.floor(y / 7) & 1 ? 6 : 4); x++) s.put(e ? wide - 1 - x : x, y, dim(0xa09484, (y % 7 === 0 ? 0.66 : 1) * (e ? 0.78 : 1.06)));
  const n = Math.max(2, Math.round(wide / 28));
  for (let f = 1; f < floors; f++) for (let i = 0; i < n; i++) if (hash2(i, f, look + 4) > 0.12) casement(s, Math.round((wide / n) * (i + 0.5)) - 3, 7 + f * storey, 7, 10);
  const left = look % 2 === 0;
  const long = Math.round(wide * 0.56);
  const x0 = left ? wide - long - 3 : 3;
  // The door on the first floor stands on the landing of the stair
  plankDoor(s, left ? wide - 18 : 7, 11, 20, [0x4a3a2c, 0x3a4438, 0x5a3a2c][look % 3]!, false, storey);
  s.box(left ? wide - 21 : 4, storey + 23, 17, 6, carving(17, 6, 0xa89c8a, look + 2));
  outsideStair(s, x0, long, storey, left, rough);
  plankDoor(s, left ? 8 : wide - 21, 12, 21, OAK[look & 3]!, true);
  if (look % 4 === 3) signboard(s, left ? 22 : wide - 40, 22, look);
  ablaze(s, wide, wall, deep);
}

/** Two gables, a turret with a stair in it, and between them the dark mouth of a close. */
export function closehouse(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const storey = 18;
  const floors = Math.max(4, Math.round((s.plan.h * 16) / storey));
  const wall = floors * storey + 4;
  const deep = Math.round(d * 12);
  const stone = ashlar(toneOf('closehouse', look), look + 5, 12, 7, 0.7);
  const roof = roofOf('closehouse', look);
  const cut = Math.round(wide * (look % 2 ? 0.44 : 0.56));
  // One half a floor higher than the other
  const low = wall - (look % 3) * 7;
  gable(s, 0, cut, wall, 1.18, Math.round(deep * 0.8), roof, stone, 5);
  gable(s, cut, wide - cut, low, 1.18, Math.round(deep * 0.8), roof, stone, 5);
  s.box(0, 0, cut, wall, (x, y) => dim(stone(x, y), x < 2 ? 1.12 : 1));
  s.box(cut, 0, wide - cut, low, (x, y) => dim(stone(x + cut, y), x > wide - cut - 4 ? 0.68 : x < 2 ? 0.8 : 0.94));
  stack(s, cut - 8, Math.min(wall, low) + 16, 15, 34, 2, stone);
  for (const [x0, ww, top] of [[0, cut, wall], [cut, wide - cut, low]] as const) {
    casement(s, x0 + (ww >> 1) - 3, top + 6, 6, 9);
    const n = Math.max(1, Math.round(ww / 24));
    for (let f = 2; f * storey + 14 < top; f++) for (let i = 0; i < n; i++) casement(s, Math.round(x0 + (ww / n) * (i + 0.5)) - 3, 6 + f * storey, 6, 9);
  }
  for (let x = 0; x < wide; x++) for (let y = 0; y < 3; y++) s.put(x, 2 * storey - 1 + y, dim(PALE, y === 2 ? 1.05 : 0.7 + y * 0.1));
  passage(s, cut, 20, 28);
  s.box(cut - 9, 32, 18, 5, carving(18, 5, PALE, look));
  plankDoor(s, 6, 11, 22, OAK[look & 3]!, true);
  if (wide - cut > 40) booth(s, wide - 30, 26, look + 1);
  else plankDoor(s, wide - 18, 11, 22, OAK[(look + 2) & 3]!, true);
  const e = look % 2 === 0;
  bartizan(s, e ? wide - 3 : 3, Math.round(low * 0.38), 9, Math.round(low * 0.66), stone, roof, 28);
  if (look % 4 === 1) drape(s, cut, low - 10, 'knot');
  ablaze(s, wide, wall, deep);
}

// ---- By the river: medieval Dublin, Kilkenny, Galway ----

/** A merchant's house in grey limestone: he sells under the arches and counts it upstairs. */
export function arcade(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(s.plan.h * 16);
  const deep = Math.round(d * 12);
  const stone = ashlar(toneOf('arcade', look), look + 2, 13, 7, 0.34);
  const roof = roofOf('arcade', look);
  const apex = gable(s, 0, wide, wall, 1.22, Math.round(deep * 0.84), roof, stone, 0, 0xc4bcac);
  s.box(0, 0, wide, wall, (x, y) => dim(stone(x, y), x < 2 ? 1.12 : x > wide - 4 ? 0.72 : 1));
  finial(s, Math.round(wide / 2), Math.round(apex) + 1);
  stack(s, look % 2 ? 4 : wide - 16, wall + Math.round(deep * 0.62), 12, 17, 2, stone);
  // The arches, with a dark walk behind them
  const n = wide > 90 ? 3 : 2;
  const span = wide / n;
  for (let y = 0; y < 27; y++) for (let x = 3; x < wide - 3; x++) {
    const u = ((x - 0.5) % span) - span / 2;
    const r = span / 2 - 4;
    const e = Math.hypot(u, Math.max(0, y - (24 - r)));
    if (e < r) {
      const deepIn = Math.min(1, (r - Math.abs(u)) / 6);
      s.put(x, y, s.plan.burn === 2 ? 0x100c10 : mix(0x3a2c24, 0x140e10, deepIn * (0.4 + y / 40)));
    } else if (e < r + 2.6 && y < 26) s.put(x, y, dim(0xc4bcac, Math.floor((Math.atan2(Math.max(0, y - (24 - r)), u) + 4) * 4.4) & 1 ? 0.84 : 1.06));
  }
  plankDoor(s, Math.round(span / 2) - 6, 11, 18, OAK[look & 3]!, true, 0, 0x7a7468);
  if (!s.plan.burn) for (let k = 1; k < n; k++) for (let i = 0; i < 3; i++) s.box(Math.round(span * k + span / 2) - 9 + i * 6, 0, 5, 6 + (i & 1) * 2, (a, b) => dim([0xc89450, 0x8a4a3a, 0x6a7a58][(i + look) % 3]!, a === 0 ? 1.15 : b === 0 ? 0.6 : 0.9));
  // A string course, then the windows in pairs, and an oriel in the middle of some houses
  for (let x = 0; x < wide; x++) for (let y = 0; y < 3; y++) s.put(x, 29 + y, dim(0xc4bcac, y === 2 ? 1.12 : 0.64 + y * 0.14));
  const m = Math.max(2, Math.round(wide / 34));
  for (let f = 0; 38 + f * 23 < wall - 14; f++) for (let i = 0; i < m; i++) paired(s, Math.round((wide / m) * (i + 0.5)), 37 + f * 23, 11);
  paired(s, Math.round(wide / 2), wall + 6, 11);
  if (look % 3 === 1) {
    const cx = Math.round(wide / 2);
    for (let j = 0; j < 7; j++) for (let x = -3 - j; x <= 3 + j; x++) s.put(cx + x, 30 + j, dim(stone(x + 40, j), 0.6 + j * 0.06));
    s.box(cx - 11, 37, 22, 20, (x, y) => (x < 2 || x > 19 || y < 2 || y > 17 || x === 10 || x === 11 ? dim(0xc4bcac, x > 16 ? 0.76 : 1.02) : (x + y) % 3 === 0 ? 0x4a484c : s.plan.burn ? 0x181018 : 0xe8a850));
    if (!s.plan.burn) for (let y = 40; y < 53; y++) for (let x = -8; x < 9; x++) s.shine(cx + x, y, 0xffa840, 70);
    for (let j = 0; j < 8; j++) for (let x = -12 + j; x <= 12 - j; x++) s.put(cx + x, 57 + j, roof(x + 30, j, x < 0 ? 1.1 : 0.76));
  }
  if (look % 4 === 2) s.box(Math.round(wide / 2) - 10, 31, 20, 6, carving(20, 6, 0xb8b0a0, look));
  if (look % 5 === 3) drape(s, wide * 0.5, wall - 2, 'knot');
  ablaze(s, wide, wall, deep);
}

/** Black oak and lime over a floor of stone. Every storey looks a little further down at the street. */
export function cagework(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const deep = Math.round(d * 12);
  const base = 27;
  const up = 23;
  const floors = Math.max(2, Math.round((s.plan.h * 16 - base) / up));
  const wall = base + floors * up;
  const lime = toneOf('cagework', look);
  const stone = rubble(0x8e8a88, look + 4, 11, 7);
  const roof = roofOf('cagework', look);
  const out = floors * 2;
  const x0 = -out;
  const ww = wide + out * 2;
  // The gable is framed as well, with carved boards along its edges
  const apex = gable(s, x0, ww, wall, 1.18, Math.round(deep * 0.82), roof, (x, y) => {
    const t = y - wall;
    if (t < 3) return dim(OAK[look & 3]!, 1.1);
    const u = Math.abs(x + 0.5 - ww / 2);
    if (x % 11 < 2 || t % 15 < 2 || Math.abs(u - t * 0.4 - 6) < 1.2) return dim(OAK[look & 3]!, 1);
    return limed(lime, look)(x, y);
  }, 0, OAK[(look + 1) & 3]!);
  finial(s, Math.round(wide / 2), Math.round(apex) + 1);
  stack(s, look % 2 ? wide - 13 : 2, wall + Math.round(deep * 0.6), 12, 16, 1, stone);
  s.box(0, 0, wide, base, (x, y) => dim(stone(x, y), x < 2 ? 1.1 : x > wide - 4 ? 0.7 : y > base - 5 ? 0.6 : 0.96));
  for (let f = 0; f < floors; f++) {
    const o = (f + 1) * 2;
    framed(s, -o, wide + o * 2, base + f * up, up, lime, look + f);
    const n = Math.max(2, Math.round(wide / 26));
    for (let i = 0; i < n; i++) if (hash2(i, f, look + 6) > 0.1) casement(s, Math.round((wide / n) * (i + 0.5)) - 5, base + f * up + 7, 10, 10, 0x5a4230);
  }
  casement(s, Math.round(wide / 2) - 4, wall + 8, 8, 9, 0x5a4230);
  const half = Math.round(wide * 0.56);
  const left = look % 2 === 0;
  booth(s, left ? wide - half - 2 : 2, half, look + 2);
  plankDoor(s, left ? 5 : wide - 17, 11, 20, OAK[(look + 1) & 3]!, true);
  if (look % 3 !== 1) signboard(s, left ? 14 : wide - 34, 20, look + 1);
  ablaze(s, wide, wall, deep);
}

/** Lynch would have liked it: a castle that is only as wide as a house. */
export function towncastle(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(s.plan.h * 16);
  const deep = Math.round(d * 12);
  const stone = ashlar(toneOf('towncastle', look), look + 6, 13, 8, 0.4);
  const roof = roofOf('towncastle', look);
  slope(s, 5, wide - 10, wall + 2, Math.round(deep * 0.66), roof, 0);
  s.box(0, 0, wide, wall, (x, y) => dim(stone(x, y), x < 2 ? 1.12 : x > wide - 5 ? 0.68 : 1));
  // Battlements in steps, on a row of corbels, with two stone beasts that spit rain
  for (let x = -2; x < wide + 2; x++) for (let y = 0; y < 6; y++) if (y > 3 || (x + 40) % 8 < 4) s.put(x, wall - 6 + y, dim(0xc4bcac, y > 4 ? 1.1 : y > 3 ? 0.62 : 0.8));
  for (let k = 0; k * 14 + 7 <= wide; k++) s.box(-2 + k * 14, wall, 9, 13, (i, j) => (j > 10 ? dim(0xc4bcac, 1.1) : i > 1 && i < 7 && j > 5 && j < 8 ? 0x1c1820 : dim(stone(i + k * 14, j), i > 6 ? 0.7 : 1.02)));
  for (let k = 0; k * 14 + 12 <= wide + 2; k++) s.box(7 + k * 14, wall, 5, 6, (i, j) => dim(stone(i + k * 14 + 9, j), j > 4 ? 1.1 : 0.84));
  for (const x of [-4, wide]) s.box(x, wall - 8, 4, 3, () => 0x8a8478);
  for (const y of [Math.round(wall * 0.36), Math.round(wall * 0.68)]) for (let x = 0; x < wide; x++) for (let j = 0; j < 3; j++) s.put(x, y + j, dim(0xc4bcac, j === 2 ? 1.12 : 0.62 + j * 0.16));
  // Coats of arms and knots, cut into the stone
  s.box(Math.round(wide / 2) - 11, Math.round(wall * 0.36) + 6, 22, 17, (x, y) => (x < 2 || y < 2 || x > 19 || y > 14 ? dim(0xc4bcac, x < 2 || y > 14 ? 1.1 : 0.7) : carving(18, 13, 0xa8a090, look)(x - 2, y - 2)));
  for (const k of [0.17, 0.83]) for (const y of [0.42, 0.75]) if (wall * y + 14 < wall - 8) paired(s, Math.round(wide * k), Math.round(wall * y), 9);
  casement(s, Math.round(wide / 2) - 4, Math.round(wall * 0.75), 8, 10);
  // A door for people who were asked to come
  const cx = Math.round(wide * (look % 2 ? 0.3 : 0.7));
  for (let y = 0; y < 32; y++) for (let x = -11; x <= 11; x++) {
    const e = Math.abs(x) + Math.max(0, y - 17) ** 1.35 * 0.34;
    if (e < 6.6) s.put(cx + x, y, s.plan.burn === 2 ? 0x120c10 : Math.abs(x) < 1 ? 0x1a1210 : dim(0x4a3426, (x + 30) % 4 === 0 ? 0.62 : y % 9 === 4 ? 1.5 : 1));
    else if (e < 10.4) s.put(cx + x, y, dim(0xc4bcac, Math.floor(e) % 2 ? 0.7 : 1.12));
  }
  casement(s, Math.round(wide * (look % 2 ? 0.72 : 0.22)) - 4, 11, 8, 9);
  if (look % 2 === 0) drape(s, wide * 0.5, Math.round(wall * 0.68) - 1, 'knot');
  ablaze(s, wide, wall, deep);
}

/** The street goes on through this house. Whoever lives above it hears every quarrel twice. */
export function slip(s: Site): void {
  const { w, d, look } = s.plan;
  const wide = Math.round(w * 16);
  const wall = Math.round(s.plan.h * 16);
  const deep = Math.round(d * 12);
  const wash = limed(toneOf('slip', look), look + 1);
  const stone = ashlar(0xa09a90, look + 3, 12, 7, 0.4);
  const roof = roofOf('slip', look);
  const low = 32;
  const along = look % 2 === 1;
  const face: Paint = (x, y) => (y < low ? stone(x, y) : wash(x, y));
  if (along) {
    slope(s, 0, wide, wall - 3, Math.round(deep * 0.86), roof, 3);
    for (const x of [2, wide - 14]) stack(s, x, wall + Math.round(deep * 0.58), 12, 15, 1, stone);
  } else {
    const apex = gable(s, 0, wide, wall, 1.1, Math.round(deep * 0.84), roof, face, 5);
    stack(s, Math.round(wide / 2) - 6, Math.round(apex + deep * 0.34), 13, 13, 1, stone);
    casement(s, Math.round(wide / 2) - 4, wall + 7, 8, 9);
  }
  s.box(0, 0, wide, wall, (x, y) => dim(face(x, y), x < 2 ? 1.1 : x > wide - 4 ? 0.72 : along && y > wall - 5 ? 0.76 : 1));
  for (let x = 0; x < wide; x++) for (let y = 0; y < 3; y++) s.put(x, low + y, dim(0xb8b0a0, y === 2 ? 1.1 : 0.66 + y * 0.12));
  const cx = Math.round(wide * [0.5, 0.34, 0.66][look % 3]!);
  passage(s, cx, 19, 27);
  for (const [x, on] of [[7, cx > wide * 0.42], [wide - 19, cx < wide * 0.58]] as const) if (on) plankDoor(s, x, 11, 21, OAK[(look + x) & 3]!, true);
  // The oriel above the arch: three small lights on a wooden bracket
  for (let j = 0; j < 6; j++) for (let x = -4 - j; x <= 4 + j; x++) s.put(cx + x, low + 3 + j, dim(OAK[1]!, 0.7 + j * 0.1));
  s.box(cx - 11, low + 9, 23, 17, (x, y) => (x % 7 < 2 || y < 5 || y > 14 ? dim(0x5a4230, x > 18 ? 0.72 : y < 5 && x % 3 === 0 ? 0.76 : 1.1) : (x + y) % 3 === 0 ? 0x4a484c : s.plan.burn ? 0x181018 : 0xe8a850));
  if (!s.plan.burn) for (let y = low + 14; y < low + 23; y++) for (let x = -8; x < 9; x++) s.shine(cx + x, y, 0xffa840, 64);
  for (let j = 0; j < 7; j++) for (let x = -13 + j; x <= 13 - j; x++) s.put(cx + x, low + 26 + j, roof(x + 30, j, x < 0 ? 1.1 : 0.76));
  for (const k of [0.14, 0.86]) if (Math.abs(wide * k - cx) > 19) casement(s, Math.round(wide * k) - 4, low + 12, 8, 10);
  if (wall > low + 46) for (const k of [0.24, 0.76]) casement(s, Math.round(wide * k) - 3, wall - 16, 7, 9);
  ablaze(s, wide, wall, deep);
}
