import { hash2 } from '../core/rng';
import type { Picture } from './bake';
import type { BuildingPicture, BuildingPlan, Site } from './buildings';
import { dim, mix } from './colour';
import { hanging, type FlagKind } from './flags';
import { ashlar, carving } from './masonry';
import { clouds } from './noise';
import { blank, dot } from './tiles';

// The great hall of Midstad: dark stone below, black oak above. The far wall is one picture, and every truss of the
// roof is another one that hangs over the room: hammer beams that reach in from both sides, and an arch between them.

const OAK = 0x6a4630;
const INK = 0x140c10;
const GOLD = 0xe0b050;

const oak = (seed: number, flip = false) => (x: number, y: number): number => {
  const [u, v] = flip ? [y, x] : [x, y];
  return dim(OAK, 0.72 + clouds(u * 0.05, v * 0.5, seed, 3) * 0.5 + (hash2(u >> 3, v, seed) - 0.5) * 0.08);
};

/** The wall behind the high seat: a hearth as tall as a man, three windows, the stag, and what the kings have hunted and won. */
function hallEnd(s: Site): BuildingPicture {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const mid = wide / 2;
  const stone = ashlar(0x8e8890, 11, 19, 10, 0.42);
  const cold = s.plan.burn > 0;
  // Panels of oak up to the height of a man, stone above, and a gable of planks
  const gable = (x: number): number => wall + 6 + (mid - Math.abs(x + 0.5 - mid)) * 0.42;
  for (let x = 0; x < wide; x++) for (let y = 0; y < gable(x); y++) {
    let c = stone(x, y);
    if (y < 34) {
      const u = x % 24;
      c = u < 3 || y < 4 || y > 29 ? oak(4)(x, y) : dim(oak(7, true)(x, y), 0.78 + (u === 3 ? -0.2 : 0) + (y === 29 ? -0.2 : 0));
      if (y === 33) c = dim(OAK, 1.3);
    } else if (y > wall) c = dim(oak(9, true)(x, y), x % 11 === 0 ? 0.45 : 0.62);
    else if (y > wall - 7) c = y > wall - 2 ? dim(OAK, 1.25) : carving(wide, 5, 0x9a8a70, 5)(x, y - wall + 7);
    s.put(x, y, dim(c, 0.7 + 0.34 * Math.min(1, y / 40)));
  }
  // Three tall windows with old glass
  for (const [k, w, h] of [[0.18, 17, 44], [0.82, 17, 44]] as const) {
    const cx = Math.round(wide * k);
    for (let y = 0; y < h; y++) for (let x = -w / 2 - 3; x <= w / 2 + 3; x++) {
      const over = Math.max(0, y - (h - w * 0.8));
      const d = Math.abs(x) + over * 0.62;
      if (d > w / 2 + 3) continue;
      const Y = 44 + y;
      if (d > w / 2) s.put(cx + x, Y, dim(0xb0a8a4, x < 0 ? 1.05 : 0.8));
      else if (Math.abs(x) < 1 || y % 13 === 0) s.put(cx + x, Y, 0x2a2430);
      else {
        const c = [0x3a6a9a, 0x2a7a54, 0xc89a3a, 0x8a3040][Math.floor(hash2((x + 40) >> 2, y >> 3, 6) * 4)]!;
        s.put(cx + x, Y, dim(c, 0.8 + hash2(x, y, 3) * 0.3));
        s.shine(cx + x, Y, c, 90);
      }
    }
  }
  // The great hearth
  const hw = 62;
  for (let y = 0; y < 74; y++) for (let x = -hw / 2 - 8; x <= hw / 2 + 8; x++) {
    const inside = Math.abs(x) < hw / 2 && y < 40 - (Math.abs(x) / (hw / 2)) ** 3 * 7;
    const taper = y > 46 ? (y - 46) * 0.32 : 0;
    if (inside) {
      const hot = cold ? 0 : Math.max(0, 1 - Math.hypot(x / 26, (y - 6) / 26));
      const brick = (Math.floor(y / 5) + Math.floor((x + (Math.floor(y / 5) & 1) * 4 + 80) / 8)) & 1 ? 0x2a1a1c : 0x221418;
      s.put(mid + x, y, mix(brick, 0xc85a24, hot * 0.7));
      if (hot > 0.1) s.shine(mid + x, y, 0xff7a30, hot * 190);
    } else if (Math.abs(x) < hw / 2 + 8 - taper) {
      const beam = y > 40 && y < 47;
      s.put(mid + x, y, beam ? (y === 46 ? 0xd0c8c0 : carving(200, 6, 0xb8aea6, 9)(x + 60, y - 40)) : dim(stone(x + 70, y + 3), x < 0 ? 1.2 : 0.96));
    }
  }
  if (!cold) {
    s.fire(mid - 9, 7, 'medium');
    s.fire(mid + 8, 6, 'medium');
    s.fire(mid, 8, 'large');
  }
  for (let x = -20; x <= 20; x++) for (let y = 0; y < 7; y++) if ((x + y * 2 + 90) % 9 < 6) s.put(mid + x, y + 2, dim(0x5a3a28, 0.7 + hash2(x >> 2, y, 3) * 0.4));
  // The stag over it, and a pair of old swords
  const flag = (cx: number, top: number, kind: FlagKind): void => {
    const p = hanging(0.1, kind);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = (y * p.w + x) * 4;
      if (p.px[i + 3]) s.put(cx - p.w / 2 + x, top - y, (p.px[i]! << 16) | (p.px[i + 1]! << 8) | p.px[i + 2]!);
    }
  };
  flag(Math.round(mid), wall + 14, 'brandaria');
  flag(Math.round(wide * 0.335), wall - 12, 'knot');
  flag(Math.round(wide * 0.665), wall - 12, 'knot');
  // Shields, and antlers between them
  for (const k of [0.07, 0.29, 0.71, 0.93]) {
    const cx = Math.round(wide * k);
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
      const d = Math.hypot(x, y);
      if (d < 7.4) s.put(cx + x, 45 + y, d > 6 ? 0x9a8a60 : d < 2 ? GOLD : (x > 0) === (y > 0) ? 0x1f6a40 : 0xb89a50);
    }
  }
  return s.outline();
}

/** One truss of the roof, `wide` pixels from wall to wall. The middle is thin air and a shadow, so nobody under it is lost. */
export function truss(wide: number, seed: number): Picture & { up: number } {
  const [reach, beamAt, high] = [Math.round(wide * 0.215), 62, 172];
  const p = blank(wide, high);
  const mid = wide / 2;
  const put = (x: number, y: number, c: number, a = 255): void => dot(p, Math.round(x), Math.round(high - 1 - y), c, a);
  const paint = oak(seed);
  const post = oak(seed + 3, true);
  // The arch and the collar high above: seen against the dark, half in the smoke
  for (let x = reach - 6; x < wide - reach + 6; x++) {
    const k = Math.abs(x + 0.5 - mid) / (mid - reach);
    const y0 = 108 + Math.sqrt(Math.max(0, 1 - k * k)) * 44;
    for (let t = 0; t < 7; t++) put(x, y0 + t, dim(paint(x, t), t > 5 ? 1.2 : t < 1 ? 0.5 : 0.9), 96);
    if (Math.abs(x - mid) < mid - reach - 12) for (let t = 0; t < 5; t++) put(x, 150 + t, dim(paint(x, t + 40), 0.9), 84);
  }
  for (const e of [0, 1]) {
    const X = (x: number): number => (e ? wide - 1 - x : x);
    const lit = e ? 0.84 : 1.1;
    // A post along the wall, on a corbel with a face
    for (let y = 26; y < 124; y++) for (let x = 0; x < 9; x++) put(X(x), y, x === 8 || y === 26 ? INK : dim(post(x, y), lit * (x < 2 ? 1.2 : 0.95)));
    for (let y = 14; y < 27; y++) for (let x = 0; x < 11 - (26 - y) * 0.6; x++) put(X(x), y, dim(0x9a9298, lit * (y > 24 ? 1.2 : 0.8 + hash2(x, y, 3) * 0.2)));
    // The hammer beam
    for (let x = 0; x < reach + 6; x++) for (let t = 0; t < 10; t++) put(X(x), beamAt + t, t === 0 || t === 9 ? INK : dim(paint(x, t), lit * (t > 6 ? 1.3 : t < 3 ? 0.72 : 1)));
    // Braces, curved like ribs, below it and above it
    for (let i = 0; i <= 260; i++) {
      const q = (i / 260) * (Math.PI / 2);
      for (let t = 0; t < 7; t++) {
        const r = reach - 9;
        put(X(8 + r * (1 - Math.cos(q)) + t * Math.cos(q)), beamAt - 34 * (1 - Math.sin(q)) - t * Math.sin(q), t === 0 || t === 6 ? INK : dim(paint(i, t), lit * (t > 4 ? 1.24 : 0.9)));
        put(X(reach + 1 + (mid - reach) * 0.36 * (1 - Math.cos(q)) + t * Math.cos(q)), beamAt + 12 + 52 * Math.sin(q) - t * Math.sin(q), dim(paint(i + 40, t), lit * 0.9), t > 5 ? 150 : 200);
      }
    }
    // The hammer post, and under its foot the head of a stag with golden antlers
    for (let y = beamAt + 9; y < 122; y++) for (let x = reach - 6; x < reach + 3; x++) put(X(x), y, x === reach - 6 || x === reach + 2 ? INK : dim(post(x, y), lit));
    for (let y = 0; y < 15; y++) for (let x = -5; x <= 5; x++) {
      const w = y > 8 ? 4.4 : 2 + y * 0.3;
      if (Math.abs(x) < w) put(X(reach + 1 + x), beamAt - 14 + y, dim(OAK, lit * (x < 0 ? 1.35 : 0.9) * (y === 9 && Math.abs(x) === 2 ? 0.2 : 1)));
    }
    for (const d of [-1, 1]) for (let i = 0; i < 15; i++) {
      const [ax, ay] = [d * (4 + Math.sin(i * 0.16) * 8), beamAt - 2 + i * 0.9];
      for (let w = 0; w < 2; w++) put(X(reach + 1 + ax + w), ay, dim(GOLD, lit));
      if (i % 5 === 3) for (let j = 0; j < 4; j++) put(X(reach + 1 + ax + d * j), ay + j, dim(GOLD, lit * 0.9));
    }
  }
  return { ...p, up: 14 };
}

type Style = { make: (s: Site) => BuildingPicture; tall: (p: BuildingPlan) => number };
export const GREAT_HALL: Partial<Record<BuildingPlan['style'], Style>> = {
  hall_end: { make: hallEnd, tall: (p) => p.h * 16 + p.w * 8 * 0.42 + 24 },
};
