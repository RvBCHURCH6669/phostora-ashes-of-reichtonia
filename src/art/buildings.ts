import { hash2, Rng } from '../core/rng';
import { ATHANOR } from './athanor';
import { GREAT_HALL } from './greatHall';
import { HOUSES } from './houses';
import { MIDSTAD } from './midstad';
import { RURAL } from './rural';
import { WHITE_CITY } from './whiteCity';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/** Houses, temples and gates of Tripolis: Roman stone among steep northern roofs. Drawn from the front, a little from above. */
export interface BuildingPlan {
  style: 'timber' | 'row' | 'insula' | 'temple' | 'jail' | 'gate' | 'wall' | 'manor' | 'villa' | 'hall' | 'stoa' | 'spire' | 'clanhall' | 'deephall' | 'sunhouse' | 'glasshouse' | 'legate'
    | 'hall_end' | 'upper_wall' | 'great_temple' | 'library' | 'tholos' | 'longhall' | 'townhouse' | 'gallery' | 'lighthouse' | 'shipshed' | 'arch' | 'aqueduct' | 'theatre' | 'terrace' | 'baths' | 'monument' | 'pergola'
    | 'farmhouse' | 'cottage' | 'homestead' | 'bigbarn' | 'stable' | 'mill' | 'chapel' | 'watchtower' | 'bakehouse' | 'forge' | 'shed'
    | 'blackhouse' | 'croft' | 'towerhouse' | 'broch' | 'barracks' | 'granary' | 'smithy' | 'kirk' | 'store' | 'tenement' | 'tolbooth' | 'land' | 'forestair' | 'closehouse' | 'arcade' | 'cagework' | 'towncastle' | 'slip' | 'cathedral' | 'roundtower' | 'castle' | 'bastion' | 'gatetower';
  /** Width, depth and height of the walls, in metres. */
  w: number;
  d: number;
  h: number;
  look: number;
  /** 0 is whole, 1 burns, 2 is a burnt-out shell, 3 was hit once and will be mended. */
  burn: number;
  /** The banner on it, if there is one. */
  flag?: string;
}
export interface BuildingPicture extends Picture {
  /** Where on the picture the left end of the front line is. */
  ox: number;
  oy: number;
  /** Flames, in pixels from that point, with their size. */
  fires: { x: number; y: number; size: 'small' | 'medium' | 'large' }[];
  /** Poles with a flag that moves in the wind, on top of towers and roofs. They are drawn by themselves, always in front of what they stand on. */
  flags: { x: number; y: number; kind: string }[];
  /** Chimneys that smoke, in pixels from that point. */
  smoke: { x: number; y: number }[];
  /** The middle of every door at street level, in pixels from that point. */
  doors: number[];
}

const INK = 0x140c18;
const FIRE = [0x7a1c14, 0xd8481c, 0xff9a34, 0xffe08a];

export class Site {
  readonly p: BuildingPicture;
  readonly rng: Rng;
  readonly W: number;
  readonly H: number;
  constructor(
    readonly plan: BuildingPlan,
    W: number,
    H: number,
    ox: number,
  ) {
    this.W = W = Math.ceil(W);
    this.H = H = Math.ceil(H);
    const b = blank(W, H);
    this.p = { ...b, glow: new Uint8ClampedArray(W * H * 4), ox, oy: H - 2, fires: [], flags: [], smoke: [], doors: [] };
    this.rng = new Rng(plan.look * 97 + 13);
  }
  /** x runs from the left end of the front, y upward from the ground. */
  put(x: number, y: number, c: number): void {
    const X = Math.round(this.p.ox + x);
    const Y = Math.round(this.p.oy - y);
    dot(this.p, X, Y, c);
    // Whatever is painted later stands in front of the glow
    if (X >= 0 && Y >= 0 && X < this.W && Y < this.H) this.p.glow![(Y * this.W + X) * 4 + 3] = 0;
  }
  shine(x: number, y: number, c: number, a = 255): void {
    const X = Math.round(this.p.ox + x);
    const Y = Math.round(this.p.oy - y);
    if (X < 0 || Y < 0 || X >= this.W || Y >= this.H) return;
    const i = (Y * this.W + X) * 4;
    this.p.glow!.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, a], i);
  }
  box(x: number, y: number, w: number, h: number, c: (x: number, y: number) => number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c(i, j));
  }
  fire(x: number, y: number, size: 'small' | 'medium' | 'large'): void {
    this.p.fires.push({ x, y, size });
  }

  // ---- Surfaces ----

  stone(colour: number, bw = 14, bh = 8): (x: number, y: number) => number {
    const s = this.plan.look;
    return (x, y) => {
      const row = Math.floor(y / bh);
      const X = x + (row & 1 ? bw >> 1 : 0);
      const ix = X % bw;
      const iy = y % bh;
      const r = hash2(Math.floor(X / bw), row, s);
      if (ix === 0 || iy === 0) return dim(colour, 0.46);
      return dim(mix(colour, 0x8a7a94, r * 0.3), (0.82 + r * 0.26) * (iy === bh - 1 ? 1.14 : 1) * (ix === 1 ? 1.08 : 1) * (0.94 + hash2(x, y, s) * 0.1));
    };
  }
  plaster(colour: number): (x: number, y: number) => number {
    const s = this.plan.look;
    return (x, y) => {
      const v = clouds(x * 0.09, y * 0.13, s, 2);
      if (v > 0.7) return dim(0xa8705a, 0.7 + hash2(x >> 2, y >> 1, s) * 0.3);
      return dim(colour, 0.84 + v * 0.26 - (hash2(x, y, s) > 0.94 ? 0.1 : 0));
    };
  }
  /** Rows of clay tiles. `t` counts up the roof, `u` along it, `lit` is how much light falls on this side. */
  tile(colour: number, u: number, t: number, lit: number): number {
    const row = Math.floor(t / 5);
    const col = Math.floor((u + (row & 1) * 3) / 6);
    const r = hash2(col, row, this.plan.look + 3);
    const iu = (((u + (row & 1) * 3) % 6) + 6) % 6;
    const it = ((t % 5) + 5) % 5;
    let k = lit * (0.82 + r * 0.3);
    if (it < 1) k *= 0.5;
    else if (it > 3.4) k *= 1.2;
    if (iu < 1) k *= 0.72;
    return dim(mix(colour, 0x3a2030, r > 0.9 ? 0.5 : 0), k);
  }

  // ---- Openings ----

  /** Remembers a door that somebody can walk up to. */
  entry(x: number, y: number): void {
    if (y < 5) this.p.doors.push(Math.round(x));
  }

  /** A window. In a burning house there is fire behind it, and soot above. */
  window(x: number, y: number, w: number, h: number, arched = false): void {
    const { burn } = this.plan;
    const lit = burn === 1 || (burn === 0 && this.rng.chance(0.22));
    if (burn) for (let j = 0; j < 16; j++) for (let i = -1; i <= w; i++) if (hash2(x + i, y + j, 5) > 0.28 + j * 0.045) this.put(x + i, y + h + j, mix(0x1c1218, 0x4a3a40, j / 18));
    for (let j = -1; j <= h; j++) {
      for (let i = -1; i <= w; i++) {
        const top = arched ? h - 1 - (w / 2 - Math.sqrt(Math.max(0, (w / 2) ** 2 - (i + 0.5 - w / 2) ** 2))) : h;
        if (j > top) continue;
        const edge = i < 0 || j < 0 || i >= w || j >= top - 0.5;
        if (edge) this.put(x + i, y + j, 0x4a342e);
        else if (lit) {
          const v = hash2(x + i, y + j, 9) * 0.4 + (1 - j / h) * 0.7;
          const c = FIRE[Math.min(3, Math.floor(v * 3.4))]!;
          this.put(x + i, y + j, c);
          this.shine(x + i, y + j, c, burn ? 255 : 150);
        } else this.put(x + i, y + j, burn ? 0x120a10 : j > h - 3 ? 0x1c1626 : 0x2a2438);
        if (!burn && !edge && (i === w >> 1 || j === h >> 1)) this.put(x + i, y + j, 0x4a342e);
      }
    }
    if (burn === 1 && this.rng.chance(0.55)) this.fire(x + w / 2, y + 2, 'small');
  }
  door(x: number, y: number, w: number, h: number, arched: boolean): void {
    this.entry(x + w / 2, y);
    const open = this.plan.burn > 0;
    for (let j = 0; j < h; j++) {
      for (let i = -2; i < w + 2; i++) {
        const top = arched ? h - (w / 2 - Math.sqrt(Math.max(0, (w / 2 + 0.6) ** 2 - (i + 0.5 - w / 2) ** 2))) : h - 1;
        if (i < 0 || i >= w || j >= top - 1) {
          if (j < top + 2 && (arched ? Math.hypot(i + 0.5 - w / 2, Math.max(0, j - (h - w / 2))) < w / 2 + 2.5 : true)) this.put(x + i, y + j, 0xa89a94);
          continue;
        }
        this.put(x + i, y + j, open ? (hash2(i, j, 2) > 0.7 - (1 - j / h) * 0.4 ? 0x5a1c14 : 0x1a0c10) : i % 4 === 0 ? 0x3a2220 : dim(0x7a4c34, 0.85 + (j % 9 === 0 ? -0.3 : 0)));
      }
    }
    if (!open) for (const j of [Math.round(h * 0.25), Math.round(h * 0.7)]) for (let i = 1; i < w - 1; i++) this.put(x + i, y + j, 0x5a5f74);
  }
  /** Black lines around everything that was drawn. */
  outline(): BuildingPicture {
    const { px } = this.p;
    const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < this.W && y < this.H && px[(y * this.W + x) * 4 + 3]! > 0;
    const rim: [number, number][] = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) rim.push([x, y]);
    for (const [x, y] of rim) dot(this.p, x, y, INK);
    return this.p;
  }
}

const ROOFS = [0xb0483a, 0x9a3c44, 0xa85a3a, 0x6a5a78, 0x8a4638];
const PLASTER = [0xe0c49a, 0xd8b088, 0xcfa890, 0xe4d2b0, 0xc89c88];

/** A burnt hole in a roof. Returns true where the roof is gone. */
function gone(s: Site, x: number, t: number, wide: number, deep: number): boolean {
  if (!s.plan.burn) return false;
  const v = clouds(x * 0.055 + s.plan.look * 3, t * 0.07, s.plan.look + 40, 2);
  const mid = 1 - Math.hypot((x / wide - 0.5) * 1.5, (t / deep - 0.55) * 1.3);
  return v * 0.7 + mid * (s.plan.burn === 2 ? 0.95 : 0.6) > (s.plan.burn === 2 ? 0.72 : 0.7);
}
/** What shows through the hole: black beams, and fire below them. */
function inside(s: Site, x: number, y: number, u: number, t: number): void {
  const beam = Math.abs((u % 13) - 6) < 1.4 || Math.abs((t % 17) - 8) < 1.2;
  const hot = clouds(u * 0.12, t * 0.12, 71, 2);
  const c = beam ? 0x1c1016 : s.plan.burn === 2 ? mix(0x1a0e14, 0x5a1c18, Math.max(0, hot - 0.4) * 1.6) : FIRE[Math.min(3, Math.floor(hot * 4.2))]!;
  s.put(x, y, c);
  if (!beam && (s.plan.burn === 1 || hot > 0.62)) s.shine(x, y, c, s.plan.burn === 1 ? 230 : 130);
}

/** A steep roof whose ridge runs away from us, over a front with a gable. */
function gabled(s: Site, wide: number, wall: number, slope: number, deep: number, roof: number, over: number): void {
  const mid = wide / 2;
  const apex = wall + mid * slope;
  for (let x = -over; x < wide + over; x++) {
    const edge = apex - Math.abs(x + 0.5 - mid) * slope;
    const left = x + 0.5 < mid;
    for (let t = 0; t < deep; t++) {
      const y = edge + t;
      const u = t;
      const up = (over + mid - Math.abs(x + 0.5 - mid)) * 1.2;
      if (t > 4 && t < deep - 3 && gone(s, x + over, t, wide + over * 2, deep)) {
        inside(s, x, y, x + 40, t);
        continue;
      }
      s.put(x, y, t > deep - 3 ? dim(roof, 0.5) : s.tile(roof, u, up, left ? 1.12 : 0.74));
    }
  }
}

function timber(plan: BuildingPlan): BuildingPicture {
  const wide = plan.w * 16;
  const wall = plan.h * 16;
  const slope = 1.15;
  const over = 5;
  const deep = Math.round(plan.d * 12 * 0.92);
  const s = new Site(plan, wide + over * 2 + 4, Math.round(wall + (wide / 2) * slope + deep) + 8, over + 2);
  const roof = ROOFS[plan.look % ROOFS.length]!;
  const face = PLASTER[(plan.look * 3) % PLASTER.length]!;
  gabled(s, wide, wall, slope, deep, roof, over);
  const base = Math.round(wall * 0.42);
  const plaster = s.plaster(face);
  const wood = (x: number, y: number): number => dim(0x5a3426, 0.8 + hash2(x >> 1, y >> 2, plan.look) * 0.4);
  // Gable and upper floor: plaster between dark beams
  const apex = wall + (wide / 2) * slope;
  for (let x = 0; x < wide; x++) {
    const top = apex - Math.abs(x + 0.5 - wide / 2) * slope;
    for (let y = base; y < top; y++) {
      const cell = 18;
      const k = x % cell;
      const floor = (y - base) % 26;
      const flip = (Math.floor(x / cell) + plan.look) % 2 === 0;
      const cross = Math.abs((flip ? k : cell - k) - floor * 0.7) < 1.5 && floor < 25;
      const beam = k < 3 || floor < 3 || x > wide - 4 || top - y < 5 || (y < wall && cross);
      s.put(x, y, beam ? wood(x, y) : plaster(x, y));
    }
    // The overhang throws a shadow, and the barge boards shine a little
    for (let t = 0; t < 3; t++) s.put(x, top - t, t === 0 ? 0x8a5a3c : 0x3a2220);
  }
  s.box(0, 0, wide, base, s.stone(0x9a8e98));
  for (let x = 0; x < wide; x++) s.put(x, base, 0x2c1a1c);
  const n = Math.max(1, Math.floor((wide - 8) / 26));
  const door = s.rng.int(0, n - 1);
  for (let i = 0; i < n; i++) {
    const x = Math.round((wide / n) * (i + 0.5));
    if (i === door) s.door(x - 7, 0, 14, Math.min(base - 3, 25), true);
    else if (base > 18) s.window(x - 5, base - 17, 10, 11, true);
    s.window(x - 5, base + 9, 10, 13);
  }
  if (wide > 70) s.window(Math.round(wide / 2) - 4, Math.round(wall + 12), 8, 12);
  if (plan.burn === 1) {
    s.fire(wide * 0.3, wall + 26 + deep * 0.3, 'large');
    s.fire(wide * 0.68, wall + 20 + deep * 0.55, 'large');
    s.fire(wide * 0.5, wall + (wide / 2) * slope + deep * 0.4, 'large');
  } else if (plan.burn === 2) s.fire(wide * 0.6, wall + 14 + deep * 0.4, 'medium');
  return s.outline();
}

/** A long house or a Roman block: the roof slopes toward us. */
function long(plan: BuildingPlan): BuildingPicture {
  const roman = plan.style === 'insula';
  const wide = plan.w * 16;
  const wall = plan.h * 16;
  const over = roman ? 4 : 5;
  const deep = Math.round(plan.d * 12 * (roman ? 0.98 : 1.06));
  const s = new Site(plan, wide + over * 2 + 4, wall + deep + 20, over + 2);
  const roof = roman ? 0xb8583c : ROOFS[(plan.look + 2) % ROOFS.length]!;
  for (let t = 0; t < deep; t++) {
    for (let x = -over; x < wide + over; x++) {
      const y = wall - 4 + t;
      if (t > 6 && t < deep - 4 && gone(s, x + over, t, wide + over * 2, deep)) {
        inside(s, x, y, x + 40, t);
        continue;
      }
      const c = t < 3 ? dim(roof, 0.42) : t > deep - 4 ? dim(roof, 1.25) : roman && x % 8 < 3 ? dim(s.tile(roof, x, t, 1), 1.18) : s.tile(roof, x, t, 0.86 + (t / deep) * 0.34);
      s.put(x, y, c);
    }
  }
  if (roman) {
    // Shops under arches, a painted band, and two floors of small windows
    const base = Math.min(38, Math.round(wall * 0.46));
    s.box(0, 0, wide, wall - 4, s.plaster(PLASTER[plan.look % PLASTER.length]!));
    s.box(0, 0, wide, base, s.stone(0xb8a89c, 16, 9));
    s.box(0, base, wide, 3, (x) => (x % 6 < 4 ? 0xe8dcd0 : 0x8a7c80));
    s.box(0, base + 3, wide, 7, (_x, y) => (y < 1 || y > 5 ? 0x6a1c24 : 0x9a3034));
    const n = Math.max(1, Math.floor(wide / 30));
    for (let i = 0; i < n; i++) {
      const x = Math.round((wide / n) * (i + 0.5));
      if (i % 3 === plan.look % 3) s.door(x - 9, 0, 18, 31, true);
      else s.window(x - 8, 5, 16, 24, true);
      for (let f = 0; base + 18 + f * 24 < wall - 16; f++) s.window(x - 4, base + 16 + f * 24, 9, 13);
    }
  } else {
    s.box(0, 0, wide, wall - 4, s.stone(0xa89a9c));
    s.box(0, Math.round(wall * 0.5), wide, Math.round(wall * 0.5) - 4, (x, y) => (x % 20 < 3 || y < 3 ? dim(0x5a3426, 0.8 + hash2(x, y >> 2, 4) * 0.4) : s.plaster(PLASTER[plan.look % PLASTER.length]!)(x, y)));
    const n = Math.max(1, Math.floor(wide / 28));
    for (let i = 0; i < n; i++) {
      const x = Math.round((wide / n) * (i + 0.5));
      if (i === plan.look % n) s.door(x - 7, 0, 14, 24, false);
      else if (wall > 40) s.window(x - 5, 7, 10, 12);
      s.window(x - 5, Math.round(wall * 0.5) + 7, 10, 11);
    }
    // A chimney
    s.box(Math.round(wide * 0.76), wall + deep - 12, 9, 18, s.stone(0x7a6a78, 6, 4));
  }
  if (plan.burn === 1) {
    for (let i = 0; i < Math.max(2, plan.w / 2.4); i++) s.fire(wide * (0.18 + s.rng.next() * 0.64), wall + deep * (0.2 + s.rng.next() * 0.5), 'large');
  } else if (plan.burn === 2) s.fire(wide * 0.4, wall + deep * 0.3, 'medium');
  return s.outline();
}

/** A temple: steps, a row of columns, a gable with a golden sun. */
function temple(plan: BuildingPlan): BuildingPicture {
  const wide = plan.w * 16;
  const wall = plan.h * 16;
  const slope = 0.42;
  const over = 7;
  const deep = Math.round(plan.d * 12 * 0.95);
  const s = new Site(plan, wide + over * 2 + 4, Math.round(wall + (wide / 2) * slope + deep) + 12, over + 2);
  const marble = 0xe4d8d2;
  gabled(s, wide, wall, slope, deep, 0xb05a44, over);
  // Steps
  for (let k = 0; k < 4; k++) s.box(-over + k * 2, k * 4, wide + over * 2 - k * 4, 4, (x, y) => dim(marble, y > 2 ? 1.02 : 0.7 + hash2(x >> 3, k, 3) * 0.12));
  // The dark hall behind the columns
  const lit = plan.burn === 1;
  for (let y = 16; y < wall - 12; y++) for (let x = 2; x < wide - 2; x++) {
    const v = clouds(x * 0.08, y * 0.09, plan.look, 2) + (1 - (y - 16) / wall) * 0.4;
    const c = lit ? FIRE[Math.min(3, Math.floor(v * 3))]! : mix(0x1a1222, 0x3a2a3a, v * 0.5);
    s.put(x, y, c);
    if (lit) s.shine(x, y, c, 90);
  }
  const n = Math.max(4, Math.round(wide / 20));
  for (let i = 0; i < n; i++) {
    const x = 3 + ((wide - 16) / (n - 1)) * i;
    const broken = plan.burn && hash2(i, plan.look, 6) > 0.72;
    const top = broken ? 16 + (wall - 28) * (0.35 + hash2(i, 5) * 0.3) : wall - 12;
    for (let y = 16; y < top; y++) for (let k = 0; k < 10; k++) {
      const cap = y < 20 || (!broken && y > top - 4);
      if (!cap && (k < 1 || k > 8)) continue;
      s.put(x + k, y, dim(marble, cap ? 1 : [0.6, 0.86, 1.06, 0.82, 1, 0.78, 0.9, 0.66, 0.56, 0.5][k]!));
    }
  }
  // Beam and gable
  s.box(-3, wall - 12, wide + 6, 12, (x, y) => (y < 2 || y > 9 ? dim(marble, y > 9 ? 1.05 : 0.6) : x % 10 < 5 ? dim(marble, 0.92) : 0x9a3034));
  const mid = wide / 2;
  for (let x = 0; x < wide; x++) {
    const top = wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let y = wall; y < top; y++) s.put(x, y, top - y < 4 ? dim(marble, 1.04) : y < wall + 2 ? dim(marble, 0.6) : 0x8a3440);
  }
  const cy = wall + mid * slope * 0.42;
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) {
    const d = Math.hypot(x, y);
    const ray = Math.abs((((Math.atan2(y, x) / Math.PI) * 6 + 12) % 1) - 0.5) > 0.3;
    if (d < 4 || (d < 8.5 && d > 5 && ray)) s.put(mid + x, cy + y, x + y < 0 ? 0xf0bd5e : 0xc88a34);
  }
  if (plan.burn === 1) for (const [x, y] of [[0.25, 0.35], [0.55, 0.6], [0.8, 0.3]] as const) s.fire(wide * x, wall + 10 + deep * y, 'large');
  return s.outline();
}

/** A round tower on a square foot. */
function tower(s: Site, cx: number, y0: number, r: number, h: number, colour: number): void {
  const stone = s.stone(colour, 12, 8);
  for (let y = 0; y < h; y++) for (let x = -r; x <= r; x++) {
    const k = x / r;
    const bend = Math.round(Math.sqrt(Math.max(0, 1 - k * k)) * 4);
    const light = 0.62 + 0.55 * Math.max(0, Math.cos((k + 0.45) * 1.35));
    if (y + 4 - bend >= 0) s.put(cx + x, y0 + y + 4 - bend, dim(stone(Math.round(Math.asin(Math.max(-1, Math.min(1, k))) * r + 60), y), light));
  }
  // The platform on top, with its teeth
  for (let y = -Math.round(r * 0.5); y <= r * 0.5; y++) for (let x = -r - 2; x <= r + 2; x++) {
    const d = Math.hypot(x / (r + 2), y / (r * 0.5 + 0.1));
    if (d > 1) continue;
    s.put(cx + x, y0 + h + y + 4, d > 0.82 ? dim(colour, 1.2) : dim(0x8a86a4, 0.8 + hash2(x >> 2, y >> 1, 4) * 0.2));
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    const X = cx + Math.cos(a) * (r + 1);
    const Y = y0 + h + 4 + Math.sin(a) * r * 0.5;
    for (let y = 0; y < 7; y++) for (let x = -2; x <= 2; x++) s.put(X + x, Y + y, y > 5 ? dim(colour, 1.35) : dim(colour, x < 0 ? 1.1 : 0.8));
  }
  for (const [x, y] of [[-r * 0.45, h * 0.6], [r * 0.4, h * 0.42]] as const) for (let j = 0; j < 11; j++) for (let i = 0; i < 4; i++) s.put(cx + x + i, y0 + y + j, i === 0 || j === 10 ? 0x2a2838 : 0x100c18);
}

/** The front of the jail: dark blocks, a barred gate between pale columns, a round tower behind. */
function jail(plan: BuildingPlan): BuildingPicture {
  const wide = plan.w * 16;
  const wall = plan.h * 16;
  const deep = Math.round(plan.d * 12);
  const s = new Site(plan, wide + 24, wall + deep + 66, 12);
  const blue = 0x5a6684;
  // The roof is a walkway of slabs
  s.box(0, wall, wide, deep, (x, y) => (x % 20 === 0 || y % 14 === 0 ? 0x5a5876 : dim(0x8a88a8, 0.86 + hash2(Math.floor(x / 20), Math.floor(y / 14), 6) * 0.22)));
  tower(s, wide / 2, wall + deep * 0.35, 30, 52, blue);
  s.box(0, 0, wide, wall, s.stone(blue, 16, 9));
  s.box(-3, wall - 5, wide + 6, 5, (x, y) => dim(0x9cb0c8, y > 3 ? 1.1 : 0.72 - (x % 9 === 0 ? 0.1 : 0)));
  for (let x = 0; x < wide; x += 14) s.box(x, wall, 8, 8, (_x, y) => dim(blue, y > 6 ? 1.5 : 1.05));
  // A pale porch with an arch
  const mid = wide / 2;
  s.box(Math.round(mid - 38), 0, 76, wall - 5, s.stone(0xb8a48e, 14, 8));
  for (let j = 0; j < 44; j++) for (let i = -19; i < 19; i++) {
    const top = 26 + Math.sqrt(Math.max(0, 19 * 19 - (i + 0.5) ** 2));
    if (j > top) continue;
    const bar = (i + 40) % 6 < 2 || j % 12 < 2;
    s.put(mid + i, j, j > top - 3 ? 0x7a6a64 : bar ? ((i + 40) % 6 === 0 ? 0x9cb8d8 : 0x4a5a78) : 0x140e18);
  }
  for (const x of [-52, -32, 22, 42]) for (let y = 0; y < wall + 4; y++) for (let k = 0; k < 11; k++) {
    const cap = y < 5 || y > wall - 3;
    if (!cap && (k < 1 || k > 9)) continue;
    s.put(mid + x + k, y, dim(0xd8ccc8, cap ? 1 : [0.6, 0.84, 1.04, 1.08, 0.96, 0.9, 0.82, 0.72, 0.62, 0.55, 0.5][k]!));
  }
  for (let x = 12; x < mid - 60; x += 26) s.window(x, 16, 6, 18);
  for (let x = wide - 18; x > mid + 60; x -= 26) s.window(x, 16, 6, 18);
  return s.outline();
}

/** The last gateway: two square towers and an arch wide enough for a cart. The arch itself is open. */
function gate(plan: BuildingPlan): BuildingPicture {
  const wide = plan.w * 16;
  const wall = plan.h * 16;
  const deep = Math.round(plan.d * 12);
  const s = new Site(plan, wide + 16, wall + deep + 40, 8);
  const stone = s.stone(0xa0949c, 16, 9);
  const side = Math.round(wide * 0.29);
  const teeth = (x0: number, w: number, y: number): void => {
    for (let x = x0; x < x0 + w; x += 13) s.box(x, y, 8, 8, (_x, j) => dim(0xa0949c, j > 6 ? 1.3 : 0.9));
  };
  for (const x0 of [0, wide - side]) {
    s.box(x0, wall + 18, side, deep, (x, y) => (x % 16 === 0 || y % 12 === 0 ? 0x5a5468 : 0x8a849a));
    teeth(x0, side, wall + 18 + deep - 4);
    s.box(x0, 0, side, wall + 18, stone);
    s.box(x0 - 2, wall + 14, side + 4, 4, (_x, y) => dim(0xc8bcc4, y > 2 ? 1.05 : 0.7));
    teeth(x0, side, wall + 18);
    s.window(x0 + Math.round(side / 2) - 4, Math.round(wall * 0.62), 8, 17, true);
  }
  if (plan.burn === 2) return broken(s, wide, wall, side);
  // The bridge over the arch
  const a = side;
  const w = wide - side * 2;
  for (let x = 0; x < w; x++) {
    const low = wall * 0.52 + Math.sqrt(Math.max(0, (w / 2) ** 2 - (x + 0.5 - w / 2) ** 2)) * 0.42;
    for (let y = Math.round(low); y < wall; y++) s.put(a + x, y, y < low + 7 ? ((x + y) % 11 < 2 ? 0x5a5060 : 0xcabcb8) : stone(a + x, y));
    for (let y = 0; y < deep; y++) s.put(a + x, wall + y, y % 12 === 0 || x % 16 === 0 ? 0x5a5468 : 0x8a849a);
  }
  teeth(a, w, wall);
  return s.outline();
}

/** What is left of it: two torn towers, and the arch in pieces on the ground. */
function broken(s: Site, wide: number, wall: number, side: number): BuildingPicture {
  const { p } = s;
  for (let x = -4; x < wide + 4; x++) {
    // The nearer to the middle, the more is missing
    const near = Math.min(1, Math.max(0, 1 - Math.min(Math.abs(x - side), Math.abs(x - (wide - side))) / (side * 0.8)));
    const inner = x > side - 1 && x < wide - side + 1;
    const top = inner ? 0 : wall + 18 - near * (wall * 0.62) + clouds(x * 0.12, 3, 9, 3) * 26 - 13 + (near < 0.1 ? 60 : 0);
    for (let y = Math.max(0, Math.round(top)); y < p.h; y++) {
      const X = Math.round(p.ox + x);
      const Y = Math.round(p.oy - y);
      if (X < 0 || Y < 0 || X >= p.w || Y >= p.h) continue;
      p.px[(Y * p.w + X) * 4 + 3] = 0;
      p.glow![(Y * p.w + X) * 4 + 3] = 0;
    }
  }
  const lump = (cx: number, cy: number, r: number, c: number): void => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.abs(x) + Math.abs(y) * 1.2 < r * (1.1 + hash2(cx + x, cy, 3) * 0.2)) s.put(cx + x, cy + y, dim(c, x + y < 0 ? 0.62 : 0.95 + hash2(cx + x, cy + y, 5) * 0.15));
  };
  for (let n = 0; n < 34; n++) {
    const u = hash2(n, 1, 7);
    const x = side - 26 + u * (wide - side * 2 + 52);
    const mid = Math.abs(u - 0.5) * 2;
    lump(Math.round(x), Math.round(3 + hash2(n, 2, 7) * 18 * mid), Math.round(3 + hash2(n, 3, 7) * 6), hash2(n, 4, 7) > 0.8 ? 0xcabcb8 : 0xa0949c);
  }
  s.fire(side - 10, 20, 'large');
  s.fire(wide - side + 12, 26, 'large');
  s.fire(side * 0.4, wall + 20, 'medium');
  return s.outline();
}

/** The city wall: stone below, a walkway with teeth above. */
function wall(plan: BuildingPlan): BuildingPicture {
  const wide = plan.w * 16;
  const high = plan.h * 16;
  const deep = Math.round(plan.d * 12);
  const s = new Site(plan, wide + 8, high + deep + 14, 4);
  s.box(0, high, wide, deep, (x, y) => (x % 18 === 0 || y % 12 === 0 ? 0x5a5468 : dim(0x8a849a, 0.88 + hash2(Math.floor(x / 18), Math.floor(y / 12), 3) * 0.2)));
  for (let x = 2; x < wide - 6; x += 13) s.box(x, high + deep - 4, 8, 8, (_x, y) => dim(0xa0949c, y > 6 ? 1.2 : 0.8));
  s.box(0, 0, wide, high, s.stone(0x847682, 16, 9));
  s.box(-1, high - 4, wide + 2, 4, (_x, y) => dim(0xc8bcc4, y > 2 ? 1.05 : 0.7));
  for (let x = 2; x < wide - 6; x += 13) s.box(x, high, 8, 8, (_x, y) => dim(0xa0949c, y > 6 ? 1.35 : 0.95));
  return s.outline();
}

export function building(asked: BuildingPlan): BuildingPicture {
  // Whole pixels only, whatever the map says
  const plan = { ...asked, w: Math.round(asked.w * 16) / 16, h: Math.round(asked.h * 16) / 16 };
  const far = RURAL[plan.style] ?? ATHANOR[plan.style] ?? WHITE_CITY[plan.style] ?? HOUSES[plan.style] ?? MIDSTAD[plan.style] ?? GREAT_HALL[plan.style];
  if (far) return far.make(new Site(plan, plan.w * 16 + 44, Math.round(far.tall(plan)) + 8, 22));
  switch (plan.style) {
    case 'timber':
      return timber(plan);
    case 'temple':
      return temple(plan);
    case 'jail':
      return jail(plan);
    case 'gate':
      return gate(plan);
    case 'wall':
      return wall(plan);
    default:
      return long(plan);
  }
}
