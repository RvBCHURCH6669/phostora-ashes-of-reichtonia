import { hash2 } from '../core/rng';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { flying, hanging, type FlagKind } from './flags';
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

export function rampart(plan: RampartPlan): Rampart {
  const W = Math.round(plan.w * 16);
  const H = Math.round(plan.h * 16);
  const D = Math.round(plan.d * 12);
  const up = 88;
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
  const mid = plan.gate * 16;
  const half = (GATE * 16) / 2;
  const fires: { x: number; y: number }[] = [];
  // The way under the gate: dark, with light from the other side
  const arch = (x: number): number => 62 + Math.sqrt(Math.max(0, half * half - (x - mid) ** 2)) * 0.55;
  // ---- The walk on top
  for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
    const r = hash2(Math.floor((x + (Math.floor(y / 12) & 1) * 9) / 19), Math.floor(y / 12), 6);
    let c = x % 19 === 0 || y % 12 === 0 ? dim(stone, 0.5) : dim(mix(stone, 0xb8b4c4, 0.3), 0.84 + r * 0.24);
    if (snow && clouds(x * 0.05, y * 0.12, 4, 3) > 0.47 + Math.abs(y / D - 0.5) * -0.24) c = mix(0xb8c4dc, 0xf2f6fc, clouds(x * 0.09, y * 0.2, 8, 2));
    P(body, x, H + y, c);
  }
  const teeth = (p: Picture, y0: number, high: number, light: number): void => {
    for (let x = 0; x < W; x++) {
      const tooth = ((x % 26) + 26) % 26 < 15;
      const top = tooth ? high : high * 0.42;
      for (let y = 0; y < top; y++) P(p, x, y0 + y, y > top - 2 ? (snow ? 0xeef3fb : dim(stone, 1.5)) : dim(blocks(x, y + 300, stone, 9), light * (((x % 26) + 26) % 26 === 14 && tooth ? 0.6 : 1)));
      if (snow && tooth) for (let y = 0; y < 2 + hash2(x >> 1, 4) * 2; y++) P(p, x, y0 + top + y, 0xf4f7fd);
    }
  };
  teeth(body, H + D - 3, 13, 0.7);
  // ---- The face
  for (let x = 0; x < W; x++) {
    // Buttresses every seven metres
    const b = Math.abs((((x - mid + 56) % 112) + 112) % 112 - 56);
    const far = Math.abs(x - mid);
    const pier = b < 13 && far > half + 26;
    const open = far < half ? arch(x) : 0;
    for (let y = Math.round(open); y < H; y++) {
      let c = blocks(x, y, stone, 3);
      const k = y / H;
      if (pier && y < H * 0.86) c = dim(blocks(x, y + 80, stone, 5), b > 11 ? 0.62 : 1.2 - b * 0.012);
      else if (b >= 13 && b < 17 && far > half + 26 && y < H * 0.84) c = dim(c, 0.72);
      c = dim(c, 0.72 + k * 0.4);
      // Stains, moss at the foot, ice under the edge
      if (clouds(x * 0.05, y * 0.012, 14, 3) > 0.6) c = dim(c, 0.8);
      if (y < 9 && hash2(x >> 1, y >> 1, 7) > 0.35 + y * 0.06) c = snow ? 0xe4eaf6 : mix(c, 0x4a6a40, 0.6);
      if (far < half + 9 && far >= half && y < 84) c = dim(mix(stone, 0xd0c8c8, 0.4), (Math.floor(y / 9) & 1 ? 0.92 : 1.12) * (far > half + 7 ? 0.7 : 1));
      if (open && y < open + 8) c = dim(mix(stone, 0xd0c8c8, 0.4), Math.floor((x + 400) / 9) & 1 ? 0.95 : 1.12);
      P(body, x, y, c);
    }
    if (snow) {
      const long = hash2(x >> 1, 9) > 0.55 ? hash2(x >> 1, 11) * 13 : 0;
      for (let y = 0; y < 5 + long; y++) P(body, x, H - 6 - y, mix(0xf0f6ff, 0x9ab4d8, y / 16));
    }
    for (let y = 0; y < 5; y++) P(body, x, H - 5 + y, dim(mix(stone, 0xd0ccd8, 0.4), y > 2 ? 1.2 : 0.62));
    // Under the arch: the far end glows a little
    if (open) for (let y = 0; y < open; y++) {
      const v = Math.min(1, y / 60);
      P(body, x, y, mix(0x1a1624, 0x3c3a50, far < half - 14 && y > 12 && y < open - 12 ? 0.35 + v * 0.5 : v * 0.2));
      const i = (Math.round(oy - y) * W + x) * 4;
      if (far < half - 9 && y < open - 9) body.px[i + 3] = 0;
    }
  }
  // ---- Two towers beside the gate
  for (const cx of [mid - half - 74, mid + half + 74]) {
    const r = 30;
    const top = H + D + 26;
    for (let y = 0; y < top; y++) for (let x = -r; x <= r; x++) {
      const k = x / r;
      const round = Math.sqrt(Math.max(0, 1 - k * k));
      const light = 0.56 + 0.62 * Math.max(0, Math.cos((k + 0.4) * 1.3));
      if (y < 5 - round * 5) continue;
      P(body, cx + x, y - 2, dim(blocks(Math.asin(Math.max(-1, Math.min(1, k))) * r + 200, y, stone, 11), light * (0.76 + 0.3 * (y / top))));
    }
    for (let y = -11; y <= 11; y++) for (let x = -r - 4; x <= r + 4; x++) if (Math.hypot(x / (r + 4), y / 11) <= 1) P(body, cx + x, top + y, snow ? mix(0xc4d0e4, 0xf6f9ff, hash2(x >> 2, y >> 1, 3)) : dim(stone, 0.9 + hash2(x >> 2, y >> 1, 3) * 0.2));
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      const [X, Y] = [cx + Math.cos(a) * (r + 3), top + Math.sin(a) * 10];
      for (let y = 0; y < 11; y++) for (let x = -3; x <= 3; x++) P(body, X + x, Y + y, y > 8 ? (snow ? 0xf4f7fd : dim(stone, 1.5)) : dim(stone, x < 0 ? 1.1 : 0.76));
    }
    for (const [x, y] of [[-12, 0.34], [9, 0.56], [-4, 0.8]] as const) for (let j = 0; j < 15; j++) for (let i = 0; i < 5; i++) {
      const edge = i === 0 || i === 4 || j === 14;
      P(body, cx + x + i, top * y + j, edge ? dim(stone, 0.5) : 0xffb860);
      if (!edge) shine(cx + x + i, top * y + j, 0xffa040, 220);
    }
    // A long flag on each tower
    const cloth = hanging(0.2, plan.flag);
    for (let y = 0; y < cloth.h; y++) for (let x = 0; x < cloth.w; x++) {
      const i = (y * cloth.w + x) * 4;
      if (cloth.px[i + 3]) P(body, cx - cloth.w / 2 + x, H * 0.62 - y + 12, (cloth.px[i]! << 16) | (cloth.px[i + 1]! << 8) | cloth.px[i + 2]!);
    }
  }
  const pole = flying(0.3, plan.flag);
  for (let y = 0; y < pole.h; y++) for (let x = 0; x < pole.w; x++) {
    const i = (y * pole.w + x) * 4;
    if (pole.px[i + 3]) P(body, mid + x - 3, H + D + 14 + pole.h - y, (pole.px[i]! << 16) | (pole.px[i + 1]! << 8) | pole.px[i + 2]!);
  }
  // Torches on both sides of the arch
  for (const x of [mid - half - 20, mid + half + 20]) {
    for (let y = 0; y < 12; y++) for (let i = -1; i <= 1; i++) P(body, x + i, 40 + y, 0x4a3428);
    fires.push({ x, y: 52 });
  }
  // ---- The teeth in front, and the gate when it is shut
  teeth(rail, H - 3, 17, 1.05);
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
