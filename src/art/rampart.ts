import { hash2 } from '../core/rng';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { flying, hanging, type FlagKind } from './flags';
import { carving, drystone, mossy, rubble, slate } from './masonry';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/** A wall that people can stand on: the wall itself, the teeth in front of everybody on top, and the gate when it is shut. */
export interface Rampart {
  body: Picture;
  rail: Picture;
  doors: Picture;
  /** The left end of the front line, on every one of the three pictures. */
  ox: number;
  oy: number;
  /** Fires, in pixels from there. */
  fires: { x: number; y: number }[];
}
export interface RampartPlan {
  /** Width, height and depth in metres, and where the gate is. */
  w: number;
  h: number;
  d: number;
  gate: number;
  stone: number;
  snow: boolean;
  flag: FlagKind;
}
export const GATE = 5;
const INK = 0x120c18;

/** Heavy blocks with a little cement between them, older toward the ground. */
function blocks(x: number, y: number, colour: number, seed: number): number {
  const bh = 11;
  const row = Math.floor(y / bh);
  const bw = 22 + (row % 3) * 5;
  const X = x + (row & 1 ? 13 : 0) + row * 7;
  const col = Math.floor(X / bw);
  const ix = ((X % bw) + bw) % bw;
  const iy = ((y % bh) + bh) % bh;
  const r = hash2(col, row, seed);
  if (ix < 1.2 || iy < 1) return dim(colour, 0.46);
  let k = 0.78 + r * 0.32;
  if (iy > bh - 2) k *= 1.16;
  if (ix < 3) k *= 1.08;
  const grain = hash2(Math.floor(x), Math.floor(y), seed + 2);
  return dim(mix(colour, r > 0.8 ? 0xa8a090 : 0x4a4a68, r * 0.34), k * (0.93 + grain * 0.14));
}

/**
 * The old wall of the Highlanders: dry stone at the foot, mortared field stones above, a square tower house at one end
 * and a broch with a signal fire at the other. Two round towers guard the gate.
 */
export function rampart(plan: RampartPlan): Rampart {
  const W = Math.round(plan.w * 16);
  const H = Math.round(plan.h * 16);
  const D = Math.round(plan.d * 12);
  const up = 148;
  const h = H + D + up;
  const oy = h - 4;
  const body = blank(W, h);
  const rail = blank(W, h);
  const doors = blank(W, h);
  body.glow = new Uint8ClampedArray(W * h * 4);
  const P = (p: Picture, x: number, y: number, c: number): void => {
    const [X, Y] = [Math.round(x), Math.round(oy - y)];
    dot(p, X, Y, c);
    if (p === body && X >= 0 && Y >= 0 && X < W && Y < h) body.glow![(Y * W + X) * 4 + 3] = 0;
  };
  const shine = (x: number, y: number, c: number, a = 255): void => {
    const i = (Math.round(oy - y) * W + Math.round(x)) * 4;
    if (i >= 0 && i < body.glow!.length) body.glow!.set([c >> 16, (c >> 8) & 255, c & 255, a], i);
  };
  const { stone, snow } = plan;
  const pale = mix(stone, 0xd4ccc0, 0.45);
  const mid = plan.gate * 16;
  const half = (GATE * 16) / 2;
  const fires: { x: number; y: number }[] = [];
  const arch = (x: number): number => 62 + Math.sqrt(Math.max(0, half * half - (x - mid) ** 2)) * 0.55;
  const dry = mossy(drystone(dim(stone, 0.94), 3), H, 5, 1.2);
  const laid = mossy(rubble(stone, 7, 15, 9), H, 9, 0.8);
  const snowOn = (x: number, y: number): number => mix(0xc4d0e6, 0xf6f9ff, hash2(Math.floor(x) >> 1, Math.floor(y) >> 1, 3));
  // ---- The walk on top: worn flagstones, grass in the joints
  for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
    const row = Math.floor(y / 11);
    const X = x + hash2(row, 2, 6) * 30;
    const wide = 17 + hash2(row, 4, 6) * 8;
    const r = hash2(Math.floor(X / wide), row, 6);
    const joint = X % wide < 1.2 || y % 11 < 1;
    let c = joint ? (hash2(x >> 1, y >> 1, 8) > 0.6 ? 0x5a6a3a : dim(stone, 0.44)) : dim(mix(stone, 0xb8b0a8, 0.3), 0.8 + r * 0.28 + hash2(x, y, 4) * 0.08);
    if (snow && clouds(x * 0.05, y * 0.12, 4, 3) > 0.47 + Math.abs(y / D - 0.5) * -0.24) c = mix(0xb8c4dc, 0xf2f6fc, clouds(x * 0.09, y * 0.2, 8, 2));
    P(body, x, H + y, c);
  }
  // Broad battlements, never two alike
  const teeth = (p: Picture, y0: number, high: number, light: number, seed: number): void => {
    const paint = rubble(stone, seed, 11, 7);
    for (let x = 0; x < W; x++) {
      const n = Math.floor(x / 34);
      const ix = x - n * 34;
      const tooth = ix < 21;
      const top = (tooth ? high - 1 + hash2(n, seed) * 3 : high * 0.4) - (tooth && ix < 2 ? 2 : 0);
      for (let y = 0; y < top; y++) P(p, x, y0 + y, y > top - 2.5 ? (snow ? 0xeef3fb : dim(pale, 1.05)) : dim(paint(x, y + 300), light * (tooth && ix > 19 ? 0.6 : 1)));
      if (snow && tooth) for (let y = 0; y < 2 + hash2(x >> 1, 4) * 2; y++) P(p, x, y0 + top + y, 0xf4f7fd);
    }
  };
  teeth(body, H + D - 3, 13, 0.7, 9);
  // ---- The face: it leans in toward the top, and stands on a foot of dry stone
  const foot = H * 0.4;
  for (let x = 0; x < W; x++) {
    const far = Math.abs(x - mid);
    // Buttresses, not quite evenly spaced
    const n = Math.round((x - mid) / 118);
    const b = Math.abs(x - mid - n * 118 - (hash2(n, 3) - 0.5) * 22);
    const pier = b < 15 && far > half + 70;
    const open = far < half ? arch(x) : 0;
    const line = foot + (clouds(x * 0.03, 2, 15, 2) - 0.5) * 16;
    for (let y = Math.round(open); y < H; y++) {
      let c = y < line ? dry(x, y) : laid(x, y);
      if (Math.abs(y - line) < 1.4) c = dim(c, 0.6);
      if (pier && y < H * 0.8) c = dim(rubble(stone, 12, 13, 9)(x, y + 80), b > 12 ? 0.6 : 1.16 - b * 0.014);
      else if (b >= 15 && b < 20 && far > half + 70 && y < H * 0.78) c = dim(c, 0.7);
      c = dim(c, 0.74 + (y / H) * 0.34);
      if (snow && y < 7 && hash2(x >> 1, y >> 1, 7) > 0.4 + y * 0.07) c = 0xe4eaf6;
      // Big stones around the arch
      if (far < half + 12 && far >= half && y < 82) c = dim(rubble(pale, 21, 12, 13)(x, y), far > half + 10 ? 0.66 : 1.04);
      if (open && y < open + 10) c = dim(pale, Math.floor((Math.atan2(y - 40, x - mid) + 4) * 7) & 1 ? 0.86 : 1.06);
      P(body, x, y, c);
    }
    // A row of corbels carries the edge of the walk
    for (let y = 0; y < 5; y++) P(body, x, H - 5 + y, dim(pale, y > 2 ? 1.12 : 0.66));
    if (x % 13 < 6 && (far > half || H - 12 > arch(x))) for (let y = 0; y < 7; y++) P(body, x, H - 12 + y, dim(pale, (x % 13 === 5 ? 0.5 : 0.92) - (6 - y) * 0.06));
    if (snow) {
      const long = hash2(x >> 1, 9) > 0.6 ? hash2(x >> 1, 11) * 11 : 0;
      for (let y = 0; y < 3 + long; y++) if (long || hash2(x >> 2, 3) > 0.4) P(body, x, H - 5 - y, mix(0xf0f6ff, 0x9ab4d8, y / 14));
    }
    // Under the arch: the far end glows a little
    if (open) for (let y = 0; y < open; y++) {
      const v = Math.min(1, y / 60);
      P(body, x, y, mix(0x1a1624, 0x3c3a50, far < half - 14 && y > 12 && y < open - 12 ? 0.35 + v * 0.5 : v * 0.2));
      if (far < half - 9 && y < open - 9) body.px[(Math.round(oy - y) * W + x) * 4 + 3] = 0;
    }
  }
  // Carved slabs between the buttresses, older than anybody who guards them
  for (let k = -3; k <= 3; k++) {
    const cx = mid + (k < 0 ? k + 0.5 : k > 0 ? k - 0.5 : 99) * 118;
    if (Math.abs(cx - mid) < half + 84 || cx < 90 || cx > W - 100) continue;
    const slab = carving(54, 21, mix(pale, 0xb8b0a0, 0.4), 31 + k);
    for (let y = 0; y < 21; y++) for (let x = 0; x < 54; x++) P(body, cx - 27 + x, H * 0.54 + y, slab(x, y));
  }
  // Heather and grass that have found a hold at the foot and in the cracks
  for (let i = 0; i < plan.w * 1.5; i++) {
    const x = hash2(i, 1, 41) * W;
    if (Math.abs(x - mid) < half + 14) continue;
    const y0 = hash2(i, 2, 41) > 0.72 ? hash2(i, 3, 41) * H * 0.7 : 0;
    const kind = hash2(i, 4, 41);
    for (let n = 0; n < 9; n++) {
      const dx = (hash2(i, n, 42) - 0.5) * 13;
      const tall = 3 + hash2(i, n, 43) * (y0 ? 4 : 8);
      for (let y = 0; y < tall; y++) P(body, x + dx + (y / tall) * (dx * 0.2), y0 + y, y > tall - 3 ? (kind > 0.45 ? (n % 2 ? 0x9a5aa8 : 0xc084c4) : 0x9aa05a) : n % 2 ? 0x4a5a34 : 0x5c6a3c);
    }
  }
  const small = (x: number, y: number, w: number, high: number, lit: boolean): void => {
    for (let j = -2; j < high + 2; j++) for (let i = -2; i < w + 2; i++) {
      const edge = i < 0 || j < 0 || i >= w || j >= high;
      P(body, x + i, y + j, edge ? dim(pale, j >= high ? 1.1 : 0.82) : lit ? (i === w >> 1 ? 0xa8641c : 0xffb860) : 0x16121e);
      if (!edge && lit) shine(x + i, y + j, 0xffa040, 220);
    }
  };
  const cone = (cx: number, y0: number, r: number, high: number, tint: number): void => {
    const roof = slate(tint, 17);
    for (let y = 0; y < high; y++) {
      const w = r * (1 - y / high) ** 0.92;
      for (let x = -w; x <= w; x++) P(body, cx + x, y0 + y - Math.sqrt(Math.max(0, 1 - (x / (r + 0.1)) ** 2)) * 2.5, snow && clouds((cx + x) * 0.1, y * 0.1, 7, 2) > 0.56 ? snowOn(cx + x, y) : roof(x * (r / Math.max(2, w)) + 50, y, 0.62 + 0.62 * Math.max(0, Math.cos((x / r + 0.45) * 1.4))));
    }
    for (let y = 0; y < 5; y++) P(body, cx, y0 + high + y - 1, 0x8a6420);
  };
  /** A round tower. Its head stands out on corbels. */
  const round = (cx: number, r: number, top: number, seed: number, taper = 0, dryLaid = false): void => {
    const paint = mossy(dryLaid ? drystone(dim(stone, 0.98), seed) : rubble(stone, seed, 13, 8), top, seed, 1);
    for (let y = 0; y < top; y++) {
      const rr = r - taper * (y / top) ** 0.8 * (1 - 0.25 * (y / top));
      const head = !dryLaid && y > top - 17 ? 3 : 0;
      for (let x = -rr - head; x <= rr + head; x++) {
        const k = x / (rr + head);
        const bend = Math.sqrt(Math.max(0, 1 - k * k));
        if (y < 5 - bend * 5) continue;
        const light = 0.54 + 0.64 * Math.max(0, Math.cos((k + 0.4) * 1.3));
        const u = Math.asin(Math.max(-1, Math.min(1, k))) * rr + 200;
        const under = head && y < top - 14 ? ((u + 900) % 9 < 5 ? 0.86 : 0.42) : 1;
        P(body, cx + x, y - 2, dim(paint(u, y), light * under * (0.76 + 0.3 * (y / top))));
      }
    }
    const R = r - taper * 0.75;
    for (let y = -11; y <= 11; y++) for (let x = -R - 3; x <= R + 3; x++) {
      const d = Math.hypot(x / (R + 3), y / 11);
      if (d <= 1) P(body, cx + x, top + y, dryLaid && d < 0.72 ? dim(0x2a2430, 0.8 + hash2(x >> 1, y >> 1, 5) * 0.4) : snow ? snowOn(cx + x, y) : dim(stone, 0.84 + hash2(x >> 2, y >> 1, 3) * 0.26));
    }
  };
  // ---- Two round towers beside the gate
  for (const cx of [mid - half - 74, mid + half + 74]) {
    const r = 30;
    const top = H + D + 26;
    round(cx, r, top, 11);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      const [X, Y] = [cx + Math.cos(a) * (r + 3), top + Math.sin(a) * 10];
      for (let y = 0; y < 11; y++) for (let x = -3; x <= 3; x++) P(body, X + x, Y + y, y > 8 ? (snow ? 0xf4f7fd : dim(pale, 1.1)) : dim(rubble(stone, 5, 6, 5)(X + x, y + i * 20), x < 0 ? 1.06 : 0.72));
    }
    for (const [x, y] of [[-12, 0.34], [9, 0.56], [-4, 0.8]] as const) small(cx + x, top * y, 4, 12, true);
    const cloth = hanging(0.2, 'knot');
    for (let y = 0; y < cloth.h; y++) for (let x = 0; x < cloth.w; x++) {
      const i = (y * cloth.w + x) * 4;
      if (cloth.px[i + 3]) P(body, cx - cloth.w / 2 + x, H * 0.62 - y + 12, (cloth.px[i]! << 16) | (cloth.px[i + 1]! << 8) | cloth.px[i + 2]!);
    }
  }
  // ---- The tower house: square and blind below, with crow steps, two hanging turrets and a chimney above
  {
    const x0 = 2;
    const w = 74;
    const wall = H + D + 30;
    const face = mossy(rubble(mix(stone, 0x9a9088, 0.35), 27, 12, 8), wall, 3, 0.7);
    for (let y = 0; y < wall; y++) for (let x = 0; x < w; x++) P(body, x0 + x, y, dim(face(x + 40, y), (x < 3 ? 1.16 : x > w - 5 ? 0.62 : 0.98) * (0.72 + 0.34 * (y / wall))));
    // Stairs of stone up both sides of the gable, and slates behind
    const g = w - 14;
    const gable = rubble(mix(stone, 0x9a9088, 0.35), 29, 11, 7);
    for (let x = 0; x < g; x++) {
      const step = Math.floor(Math.min(x, g - 1 - x) / 5) * 7 + 6;
      for (let y = 0; y < step; y++) P(body, x0 + 7 + x, wall + y, y > step - 3 ? (snow ? 0xf0f4fc : dim(pale, 1.1)) : dim(gable(x, y), x < g / 2 ? 1.02 : 0.84));
    }
    for (let y = 0; y < 24; y++) for (let x = 0; x < 12; x++) P(body, x0 + w / 2 - 6 + x, wall + 34 + y, y > 20 ? dim(pale, 1.1) : dim(rubble(stone, 8, 7, 5)(x, y), x < 6 ? 1 : 0.72));
    for (let x = 0; x < w; x++) for (let y = 0; y < 5; y++) P(body, x0 + x, wall - 5 + y, dim(pale, (y > 2 ? 1.1 : 0.7) * (x % 10 < 6 || y > 2 ? 1 : 0.6)));
    for (const cx of [x0 + 5, x0 + w - 6]) {
      for (let y = 0; y < 44; y++) {
        const r = y < 14 ? 2 + y * 0.62 : 10.5;
        for (let x = -r; x <= r; x++) P(body, cx + x, wall - 24 + y, dim(rubble(stone, 14, 8, 6)(x + 90, y), (0.58 + 0.6 * Math.max(0, Math.cos((x / r + 0.4) * 1.3))) * (y < 14 && y % 4 === 0 ? 0.7 : 1)));
      }
      small(cx - 1, wall + 2, 3, 8, cx > 20);
      cone(cx, wall + 20, 13, 22, 0x4c5468);
    }
    small(x0 + 18, H * 0.42, 5, 9, false);
    small(x0 + 48, H * 0.7, 5, 9, true);
    small(x0 + 26, H + 12, 7, 12, true);
    small(x0 + 46, H + 14, 6, 11, false);
    small(x0 + w / 2 - 3, wall + 10, 6, 10, true);
    const slab = carving(30, 14, mix(pale, 0xb8b0a0, 0.4), 77);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 30; x++) P(body, x0 + 22 + x, H * 0.86 + y, slab(x, y));
  }
  // ---- The broch: a round tower of dry stone, older than the wall itself. On top burns the signal fire
  {
    const cx = W - 46;
    const top = H + D + 40;
    round(cx, 45, top, 33, 11, true);
    // A low door that makes everybody bow
    for (let y = 0; y < 20; y++) for (let x = -7; x <= 7; x++) if (Math.abs(x) < 7 - y * 0.12) P(body, cx - 8 + x, y + 1, y > 16 ? dim(pale, 0.9) : 0x120e18);
    small(cx + 12, top * 0.55, 3, 7, true);
    small(cx - 18, top * 0.72, 3, 7, false);
    fires.push({ x: cx - 7, y: top + 2 }, { x: cx + 6, y: top + 1 }, { x: cx, y: top + 5 });
  }
  const pole = flying(0.3, plan.flag);
  for (let y = 0; y < pole.h; y++) for (let x = 0; x < pole.w; x++) {
    const i = (y * pole.w + x) * 4;
    // It flies from the left tower, where it hides nobody
    if (pole.px[i + 3]) P(body, mid - half - 74 + x - 3, H + D + 28 + pole.h - y, (pole.px[i]! << 16) | (pole.px[i + 1]! << 8) | pole.px[i + 2]!);
  }
  // Torches on both sides of the arch
  for (const x of [mid - half - 20, mid + half + 20]) {
    for (let y = 0; y < 12; y++) for (let i = -1; i <= 1; i++) P(body, x + i, 40 + y, 0x4a3428);
    for (let i = -3; i <= 3; i++) P(body, x + i, 51, 0x2a2630);
    fires.push({ x, y: 52 });
  }
  // ---- The teeth in front, and the gate when it is shut
  teeth(rail, H - 3, 17, 1.05, 13);
  for (let x = Math.ceil(mid - half); x < mid + half; x++) for (let y = 0; y < arch(x) - 1; y++) {
    const u = x - Math.ceil(mid - half);
    const beam = u % 13 < 1.5;
    let c = beam ? 0x2a1c18 : dim(mix(0x6a4a34, 0x4a3428, hash2(Math.floor(u / 13), 3, 5)), 0.8 + clouds(u * 0.2, y * 0.04, 6, 2) * 0.5);
    if (Math.abs((y % 28) - 14) < 3.4) c = (u + 3) % 13 < 3 && Math.abs((y % 28) - 14) < 1.6 ? 0xd8dce8 : 0x5a5a6c;
    if (Math.abs(x - mid) < 1) c = INK;
    P(doors, x, y, c);
  }
  return { body, rail, doors, ox: 0, oy, fires };
}

/** Midstad behind its first wall: ring over ring up the hill, and the palace on top. */
export function citadel(W: number): Picture & { ox: number; oy: number; fires: { x: number; y: number }[] } {
  const h = 330;
  const p = blank(W, h);
  const glow = new Uint8ClampedArray(W * h * 4);
  p.glow = glow;
  const oy = h - 2;
  const mid = W / 2;
  const fires: { x: number; y: number }[] = [];
  const P = (x: number, y: number, c: number): void => {
    const [X, Y] = [Math.round(x), Math.round(oy - y)];
    dot(p, X, Y, c);
    if (X >= 0 && Y >= 0 && X < W && Y < h) glow[(Y * W + X) * 4 + 3] = 0;
  };
  const lit = (x: number, y: number, w: number, high: number): void => {
    for (let j = 0; j < high; j++) for (let i = 0; i < w; i++) {
      P(x + i, y + j, 0xffc060);
      const k = (Math.round(oy - y - j) * W + Math.round(x + i)) * 4;
      if (k >= 0 && k < glow.length) glow.set([255, 170, 70, 210], k);
    }
  };
  /** A house with a steep roof, half in the dusk. */
  const house = (x: number, y: number, w: number, tall: number, roof: number, seed: number): void => {
    const wall = mix(0x6a6478, 0x8a7e80, hash2(seed, 1));
    for (let j = 0; j < tall; j++) for (let i = 0; i < w; i++) P(x + i, y + j, i === 0 || i === w - 1 || j === tall - 1 ? dim(wall, 0.55) : dim(wall, 0.72 + (i / w) * 0.2));
    for (let j = 0; j < w * 0.62; j++) for (let i = Math.floor(j * 0.8); i < w - j * 0.8; i++) P(x + i, y + tall + j, dim(roof, i < w / 2 ? 1.1 : 0.76));
    for (let n = 0; n < w / 6; n++) if (hash2(seed, n, 4) > 0.42) lit(x + 2 + n * 6, y + 2 + hash2(seed, n, 5) * (tall - 6), 2, 3);
  };
  const ROOFS = [0x4a4a6a, 0x5a3a44, 0x3a5a52, 0x6a4a3a];
  /** Houses crowded between two walls. */
  const quarter = (y0: number, y1: number, reach: number, seed: number): void => {
    for (let row = 0; y1 - row * 9 > y0; row++) {
      const y = y1 - row * 9;
      const wide = reach * (1 - ((y - y0) / (y1 - y0)) * 0.12);
      for (let x = -wide; x < wide; ) {
        const w = 13 + hash2(row, Math.floor(x), seed) * 13;
        if (hash2(Math.floor(x), row, seed + 2) > 0.1) house(mid + x, y, w, 9 + hash2(row, Math.floor(x), seed + 3) * 8, ROOFS[Math.floor(hash2(row, Math.floor(x), seed + 4) * 4)]!, Math.floor(x) * 7 + row * 31);
        x += w - 1;
      }
    }
  };
  /** One of the ring walls, bowed toward us, with round towers. */
  const ring = (y0: number, reach: number, tall: number, sag: number, seed: number): void => {
    const stone = 0x6c6a82;
    const at = (x: number): number => y0 + (x / reach) ** 2 * sag;
    for (let x = -reach; x <= reach; x++) for (let y = 0; y < tall; y++) P(mid + x, at(x) + y, y > tall - 3 ? ((x + 900) % 9 < 5 || y < tall - 2 ? dim(stone, 1.3) : 0x2a2838) : blocks(x + 900, y, stone, seed));
    const n = Math.round(reach / 46);
    for (let i = -n; i <= n; i++) {
      const cx = (i / n) * reach * 0.985;
      for (let y = 0; y < tall + 15; y++) for (let x = -9; x <= 9; x++) P(mid + cx + x, at(cx) + y - 2, dim(blocks(x * 1.3 + 90 + i * 40, y, stone, seed + 1), 0.62 + 0.5 * Math.max(0, Math.cos((x / 9 + 0.4) * 1.3))));
      for (let y = 0; y < 14; y++) for (let x = -10 + y * 0.7; x <= 10 - y * 0.7; x++) P(mid + cx + x, at(cx) + tall + 13 + y, dim(0x2e5a48, x < 0 ? 1.2 : 0.8));
      lit(mid + cx - 1, at(cx) + tall * 0.6, 3, 4);
    }
  };
  // From the back to the front: the palace, then ring after ring down the hill
  for (let y = 0; y < 220; y++) {
    const w = 300 - y * 0.92 + (clouds(y * 0.05, 3, 5, 2) - 0.5) * 14;
    for (let x = -w; x < w; x++) P(mid + x, y, dim(0x3e3c50, 0.8 + clouds(x * 0.03, y * 0.05, 8, 2) * 0.4));
  }
  // The palace: a keep, four spires and a great roof
  const tower = (cx: number, y0: number, r: number, tall: number, hood: number): void => {
    for (let y = 0; y < tall; y++) for (let x = -r; x <= r; x++) P(mid + cx + x, y0 + y, dim(blocks(x * 1.2 + 300 + cx, y, 0x8a88a0, 21), 0.56 + 0.6 * Math.max(0, Math.cos((x / r + 0.4) * 1.3))));
    for (let y = 0; y < hood; y++) for (let x = -(r + 2) * (1 - y / hood); x <= (r + 2) * (1 - y / hood); x++) P(mid + cx + x, y0 + tall + y, dim(0x2a6a50, x < 0 ? 1.2 : 0.74));
    for (let y = 0; y < 7; y++) P(mid + cx, y0 + tall + hood + y, 0xe8b84a);
    for (let k = 0; k < tall / 17 - 0.5; k++) lit(mid + cx - 1, y0 + 8 + k * 16, 3, 6);
  };
  const base = 196;
  tower(-46, base - 4, 9, 66, 34);
  tower(46, base - 4, 9, 66, 34);
  for (let y = 0; y < 50; y++) for (let x = -40; x <= 40; x++) P(mid + x, base + y, blocks(x + 600, y, 0x86849c, 22));
  for (let y = 0; y < 30; y++) for (let x = -44 + y; x <= 44 - y; x++) P(mid + x, base + 50 + y, dim(0x2a6a50, 0.86 + (y % 4 === 0 ? -0.2 : 0) + (x < 0 ? 0.2 : 0)));
  for (let k = -2; k <= 2; k++) lit(mid + k * 14 - 2, base + 20, 5, 14);
  tower(0, base + 20, 11, 84, 26);
  tower(-24, base - 6, 7, 48, 24);
  tower(24, base - 6, 7, 48, 24);
  ring(178, 96, 26, -9, 31);
  quarter(136, 170, 126, 41);
  ring(118, 158, 24, -12, 32);
  quarter(70, 110, 196, 42);
  ring(46, 236, 28, -16, 33);
  quarter(-6, 36, 290, 43);
  // Smoke from the chimneys, and an outline against the sky
  const { px } = p;
  const full = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < h && px[(y * W + x) * 4 + 3]! > 0;
  const rim: [number, number][] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) if (!full(x, y) && (full(x - 1, y) || full(x + 1, y) || full(x, y + 1))) rim.push([x, y]);
  for (const [x, y] of rim) dot(p, x, y, INK);
  return { ...p, glow, ox: mid, oy, fires };
}
