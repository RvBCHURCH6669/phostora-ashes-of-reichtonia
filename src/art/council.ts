import { hash2 } from '../core/rng';
import { DAIS, gateAt, lay, outer, PIER, type Council, type Part } from '../world/council';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { inEmblem } from './marks';
import { clouds } from './noise';
import { blank, dot, TH, TW } from './tiles';

const MARBLE = 0xece8f0;
const VEIN = 0xc4c0d2;
const BLUE = 0x2c56b0;
const DEEP = 0x1c3a86;
const GOLD = 0xe0b04a;
const BRONZE = 0xa8743a;

/** Fire in red, Water in deep blue, Earth in ochre and iron, Air in violet and silver: the cloth of each tier, and its edge. */
const TIERS = [[0xb03428, 0xe8b050], [0x2850ac, 0xd4def2], [0xb8862c, 0x5a5660], [0x7040a8, 0xd4d8ea]] as const;
/** Which tier a place belongs to, from the west around to the east. */
export const tierAt = (dx: number, dy: number): number => {
  const a = Math.atan2(dx, -dy) * (180 / Math.PI);
  return a < -58 ? 0 : a < 0 ? 1 : a < 58 ? 2 : 3;
};

/** One turn of the Greek key. */
const KEY = ['#######.', '#.....#.', '#.###.#.', '#.#.#.#.', '#.#...#.', '#.#####.', '#.......', '########'];
const key = (u: number, v: number): boolean => KEY[Math.max(0, Math.min(7, Math.floor(v)))]![((Math.floor(u) % 8) + 8) % 8] === '#';

/** Polished stone: broad slabs with soft veins. */
function marble(u: number, v: number, seed: number, colour = MARBLE): number {
  const vein = Math.abs(clouds(u * 0.035, v * 0.05, seed, 3) - 0.5);
  const c = vein < 0.022 ? mix(colour, VEIN, 0.8) : vein < 0.05 ? mix(colour, VEIN, 0.35) : colour;
  return dim(c, 0.95 + hash2(Math.floor(u), Math.floor(v), seed) * 0.07);
}

export interface Chamber extends Picture {
  /** Lamps on the walls and the piers, in metres, with their height. */
  lamps: { x: number; y: number; z: number }[];
  /** Where flags hang on the round wall, and the pillars between them: metres, and the height of the top edge. */
  flags: { x: number; y: number; z: number }[];
  pillars: { x: number; y: number; z: number }[];
}
/** The places along the round wall, counted from the throne outward. */
const PILLARS = [1.75, 4.6, 7.45, 9.5];
const FLAGS = [3.17, 6.05, 8.5];

/** Paints the whole chamber as it is seen from the south and above: every step hides what lies behind and below it. */
export function council(c: Council, w: number, h: number): Chamber {
  const p = blank(w * TW, h * TH);
  const R = outer(c);
  const top = c.steps * c.high + c.wall;
  const high = Math.ceil(top * 16) + 2;
  const wallAt = (x: number): number => c.y - Math.sqrt(Math.max(0, R * R - (x - c.x) ** 2));
  // The shape of the room on a fine grid: every pixel across, twelve to a metre in depth
  const rows = p.h + high;
  const H = new Float32Array(p.w * rows);
  const kinds: Part[] = ['out', 'floor', 'step', 'wall', 'throne', 'dais', 'stair', 'low', 'pier'];
  const K = new Uint8Array(p.w * rows);
  const G = new Uint8Array(p.w * rows);
  for (let j = 0; j < rows; j++) for (let x = 0; x < p.w; x++) {
    const l = lay(c, (x + 0.5) / TW, (j + 0.5) / TH);
    const i = j * p.w + x;
    H[i] = l.h * 16;
    K[i] = kinds.indexOf(l.part);
    G[i] = l.ring;
  }
  const both = (list: readonly number[], z: number): { x: number; y: number; z: number }[] => list.flatMap((q) => [-1, 1].map((e) => ({ x: c.x + e * q, y: wallAt(c.x + e * q), z })));
  const face = new Uint8Array(p.w * p.h);
  const gates = ([-1, 1] as const).map((s) => gateAt(c, s));
  for (let Y = 0; Y < p.h; Y++) for (let X = 0; X < p.w; X++) {
    // From the highest thing that could be here down to the floor: the first solid thing is what one sees
    let z = Math.min(high, rows - 1 - Y);
    let i = 0;
    for (; z >= 0; z--) {
      i = (Y + z) * p.w + X;
      if (H[i]! >= z) break;
    }
    if (z < 0) continue;
    const part = kinds[K[i]!]!;
    const x = (X + 0.5) / TW;
    const y = (Y + z + 0.5) / TH;
    const upright = H[i]! - z > 0.75;
    const dx = x - c.x;
    const dy = y - c.y;
    const a = Math.atan2(dy, dx);
    const r = Math.hypot(dx, dy);
    if (upright) face[Y * p.w + X] = 1;
    // How this side faces the light, which comes from the upper left
    const turn = part === 'pier' || part === 'throne' || part === 'dais' || part === 'stair' ? 0.92 : 0.86 - Math.cos(a + Math.PI) * 0.13;
    const up = z / 16;
    let v: number;
    if (part === 'out') v = dim(0x343c66, 0.86 + (Math.floor(X / 16 + Math.floor((Y + z) / 12)) % 2 ? 0.05 : 0) + clouds(X * 0.04, Y * 0.05, 3, 2) * 0.16);
    else if (part === 'wall' && !upright) v = dim(MARBLE, r > R + 0.7 ? 0.8 : 1.02);
    else if (part === 'wall') {
      // The round wall: a dado, tall panels, and a blue frieze with the key in gold
      const s = a * R * 16;
      const foot = up - c.steps * c.high;
      const near = PILLARS.reduce((n, q) => Math.min(n, Math.abs(Math.abs(dx) - q)), 9);
      if (foot > c.wall - 0.24) v = dim(MARBLE, foot > c.wall - 0.08 ? 1.04 : 0.8);
      else if (foot > c.wall - 0.78) v = key(s, (c.wall - 0.26 - foot) * 15.6) ? GOLD : DEEP;
      else if (foot > c.wall - 0.86) v = dim(GOLD, 0.9);
      else if (near < 0.42) {
        // A pillar with flutes, a base and a capital
        const u = near / 0.42;
        const cap = foot > c.wall - 1.14 || foot < 0.2;
        if (!cap && u > 0.84) v = 0x6a6890;
        else v = dim(MARBLE, cap ? (foot > c.wall - 1.14 ? 1.02 - (c.wall - 0.86 - foot) * 0.7 : 0.86) : 0.98 - (Math.abs(dx) > near ? 0 : 0) - ((Math.floor(((dx % 0.84) + 0.84) * 14) % 3) === 0 ? 0.16 : 0) - u * 0.16);
      } else {
        v = marble(s, foot * 16, 7, foot < 0.62 ? 0xb8b4d0 : 0xd4d0e2);
        if (Math.abs(foot - 0.62) < 0.05) v = dim(GOLD, 0.8);
        if (near < 0.55) v = dim(v, 0.72);
        // Above the throne, the crescent and the dagger in silver
        if (dy < 0 && inEmblem('crescent', dx, foot - c.wall + 2.05, 1.7, true)) v = dx + foot < c.wall - 2 ? 0xffffff : 0xb8c8ec;
        else if (dy < 0 && Math.abs(dx) < 1.35 && foot > 0.7) v = mix(v, 0x2c56b0, 0.62);
        v = dim(v, turn);
      }
    } else if (part === 'pier') {
      const g = gates.reduce((n, q) => Math.min(n, Math.abs(x - q.x)), 9);
      const arch = 1.75 + Math.sqrt(Math.max(0, PIER.gate ** 2 - g * g)) * 0.85;
      if (!upright) v = dim(MARBLE, 1.02);
      else if (up > PIER.high - 0.2) v = dim(MARBLE, up > PIER.high - 0.07 ? 1.05 : 0.8);
      else if (up > PIER.high - 0.72) v = key(X, (PIER.high - 0.22 - up) * 15.6) ? GOLD : DEEP;
      else if (g < PIER.gate && up < arch - 0.13) {
        // Two bronze wings stand open, and behind them it is warm and dark
        const wing = g > PIER.gate - 0.3;
        v = wing ? dim(BRONZE, (Math.floor(up * 5) % 2 ? 1 : 0.8) * (g > PIER.gate - 0.06 ? 0.6 : 1)) : mix(0xffc878, 0x2a2038, Math.min(1, 0.3 + up / 2.6));
      } else if (g < PIER.gate + 0.14 && up < arch + 0.1) v = dim(MARBLE, Math.floor(up * 6 + g * 3) % 2 ? 1.03 : 0.9);
      else v = dim(marble(X, up * 16, 9, 0xdad6e6), up < 0.4 ? 0.82 : 0.95);
    } else if (upright) {
      // The front of a step
      const lip = H[i]! - z < 2.2;
      const s = part === 'step' || part === 'low' ? a * r * 16 : X;
      v = dim(marble(s, z + G[i]! * 40, 5, part === 'throne' || part === 'dais' ? 0xd8d4e6 : 0xccc8dc), turn * (lip ? 1.1 : 0.86));
      if ((part === 'throne' || part === 'dais') && !lip) {
        const u = Math.abs(dx);
        const body = H[i]! / 16 - up;
        if (body > 0.2 && body < 0.72) v = key(X, (body - 0.2) * 15.4) ? GOLD : BLUE;
        else if (Math.abs(((u + 0.2) % 0.9) - 0.45) > 0.4) v = dim(v, 0.8);
      }
      if (part === 'step' && Math.abs((((a + 9) * 7.2) % 1) - 0.5) < 0.02) v = dim(v, 0.7);
    } else if (part === 'step') {
      const s = a * r * 16;
      v = marble(s, r * 16, 5);
      const across = (r - c.floor) / c.deep - G[i]!;
      // Joints, and narrow stairs that cut every ring in half steps
      const q = ((((a + 9) * 180) / Math.PI) % 22.5) / 22.5;
      const aisle = Math.abs(q - 0.5) < (0.42 / r) * (180 / Math.PI) / 22.5;
      if (Math.abs(((s / 26) % 1 + 1) % 1 - 0.5) > 0.48) v = dim(v, 0.82);
      if (aisle) v = dim(v, across > 0.5 ? 1.03 : 0.86);
      else if (across > 0.26 && across < 0.94) {
        // The benches are draped in the colour of their tier
        const [cloth, edge] = TIERS[tierAt(dx, dy)]!;
        v = across < 0.33 || across > 0.88 ? edge : dim(cloth, 0.9 + Math.sin(s * 0.42) * 0.09 + hash2(Math.floor(s / 3), G[i]!, 8) * 0.12);
      }
    } else if (part === 'throne' || part === 'dais' || part === 'stair') {
      const u = Math.abs(dx);
      v = marble(X, (y - c.y) * 16, 6);
      if (u < 0.72) v = u > 0.62 ? GOLD : dim((X + Math.floor(y * 12) * 2) % 9 === 0 ? 0x3a68c4 : BLUE, 0.94 + hash2(X, Y, 8) * 0.12);
      else if (part !== 'stair' && u > (part === 'throne' ? DAIS.throneWide : DAIS.wide) - 0.2) v = dim(GOLD, 0.95);
    } else if (part === 'low') {
      const far = Math.hypot(dx, y - (c.y - c.floor));
      v = marble(X, y * 12, 6);
      if (far > DAIS.low - 0.62 && far < DAIS.low - 0.12) v = key(Math.atan2(y - (c.y - c.floor), dx) * DAIS.low * 16, (far - DAIS.low + 0.62) * 16) ? BLUE : MARBLE;
      if (Math.abs(dx) < 0.72 && far < DAIS.low - 0.62) v = Math.abs(dx) > 0.62 ? GOLD : dim(BLUE, 0.94 + hash2(X, Y, 8) * 0.12);
    } else {
      // The floor: slabs in rings, a band of the key, and a star of blue and gold in the middle
      const s = a * r * 16;
      const ring = Math.floor(r / 0.62);
      const slab = Math.floor((s + ring * 23) / 25);
      v = dim(marble(s + ring * 50, r * 16, 4), 0.94 + hash2(slab, ring, 6) * 0.08);
      if (dy <= c.south && ((r / 0.62) % 1 < 0.07 || (((s + ring * 23) / 25) % 1 + 1) % 1 < 0.045)) v = dim(v, 0.78);
      if (dy > c.south) {
        // Outside the ring the slabs lie straight
        const [gx, gy] = [X + (Math.floor((Y + z) / 14) & 1 ? 15 : 0), Y + z];
        v = dim(marble(gx, gy, 4), 0.94 + hash2(Math.floor(gx / 30), Math.floor(gy / 14), 6) * 0.07);
        if (gx % 30 === 0 || gy % 14 === 0) v = dim(v, 0.8);
      }
      if (dy <= c.south - 0.1) {
        if (r > 4.42 && r < 4.94) v = key(s, (r - 4.42) * 15.4) ? BLUE : 0xf4f0f6;
        else if (Math.abs(r - 4.34) < 0.05 || Math.abs(r - 5.02) < 0.05) v = GOLD;
        else if (r < 3.7) {
          const ray = Math.abs((((a / Math.PI) * 8 + 16) % 1) - 0.5) * 2;
          if (r < 3.7 - ray * 1.5) v = mix(v, Math.floor((a / Math.PI) * 16 + 32) % 2 ? 0x8aa8e0 : 0xe6cc88, 0.75);
        }
      } else {
        // From both gates a blue runner leads to the middle
        const line = Math.abs(dy - c.south - 1.5);
        if (line < 0.72 && Math.abs(dx) < R + 0.1) v = line > 0.6 ? GOLD : dim((X + (Y + z) * 2) % 9 === 0 ? 0x3a68c4 : BLUE, 0.94 + hash2(X, Y, 8) * 0.12);
        else if (dy < c.south + 1.5 && gates.some((g) => Math.abs(x - g.x) < 0.72)) v = gates.some((g) => Math.abs(x - g.x) > 0.6 && Math.abs(x - g.x) < 0.72) ? GOLD : dim(BLUE, 0.94 + hash2(X, Y, 8) * 0.12);
        else if (Math.abs(dx) < 0.72 && dy > c.south + 1.5) v = Math.abs(dx) > 0.62 ? GOLD : dim(BLUE, 0.94 + hash2(X, Y, 8) * 0.12);
      }
    }
    // It is darker at the foot of whatever rises behind
    if (!upright) {
      for (let k = 1; k < 5; k++) if ((H[(Y + z - k) * p.w + X] ?? 0) > H[i]! + 3) {
        v = dim(v, 0.66 + k * 0.07);
        break;
      }
    }
    dot(p, X, Y, v);
  }
  // Bronze bowls for the lamps
  const bowls = [...both([5.35, 7.2], c.steps * c.high + 1.5), ...gates.flatMap((g) => [-1.35, 1.35].map((e) => ({ x: g.x + e, y: g.y, z: 1.7 })))];
  for (const b of bowls) for (let y = 0; y < 4; y++) for (let x = -3 + (y >> 1); x <= 3 - (y >> 1); x++) dot(p, Math.round(b.x * TW) + x, Math.round(b.y * TH - b.z * 16) + y, y === 0 ? 0xe0a858 : BRONZE);
  // Every edge toward us catches the light
  for (let Y = 0; Y < p.h - 1; Y++) for (let X = 0; X < p.w; X++) if (!face[Y * p.w + X] && face[(Y + 1) * p.w + X]) {
    const i = (Y * p.w + X) * 4;
    for (let k = 0; k < 3; k++) p.px[i + k] = Math.min(255, p.px[i + k]! * 0.7 + 86);
  }
  return { ...p, flags: both(FLAGS, top - 1.12), pillars: both(PILLARS, top - 1.1), lamps: bowls };
}
