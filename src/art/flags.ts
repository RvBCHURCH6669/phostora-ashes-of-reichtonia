import type { Picture } from './bake';
import { hash2 } from '../core/rng';
import { mix } from './colour';
import { flameColour } from './fire';
import { plaited } from './knot';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/**
 * The flags of the peoples. `eagle` is the old one of Brandaria, `brandaria` the stag that hangs in its place from the day
 * Lucian lets Reichtonia go. The two of Reichtonia: `empire`: a golden phoenix in a laurel wreath on purple. It flies from the day Joseph
 * frees his people. `crimson`: a golden sun over laurel in a golden ring, from the years under Brandaria.
 */
export type FlagKind = 'knot' | 'empire' | 'crimson' | 'aeriador' | 'eagle' | 'brandaria' | 'dwarves' | 'sundarians' | 'silvacin' | 'demon';
const CLOTH: Record<FlagKind, readonly number[]> = {
  knot: [0x0a2016, 0x103222, 0x184630, 0x245c40],
  empire: [0x2a1048, 0x43206e, 0x5c2c96, 0x7a3fc0], crimson: [0x3c0a18, 0x641426, 0x8a2034, 0xac3046], aeriador: [0x142a5e, 0x1f3f8c, 0x2c56b0, 0x4478d8],
  eagle: [0x0a2a18, 0x10442a, 0x186238, 0x2a8450], brandaria: [0x0a2a18, 0x10442a, 0x186238, 0x2a8450], dwarves: [0x241e28, 0x3a3240, 0x544a58, 0x746878], sundarians: [0x6e4a0c, 0x94680f, 0xba8716, 0xd8a62c], silvacin: [0x08080c, 0x121218, 0x1e1e28, 0x30303e], demon: [0x0a0508, 0x180a0e, 0x281016, 0x3a181e],
};
const GOLD = [0x7a4a1c, 0xb8792c, 0xeeb550, 0xffe7a6];
const SILVER = [0x5a6890, 0x93a2c6, 0xd4def2, 0xffffff];
/** The dwarves stitch in copper. The hand of the Sundarians is black on their yellow. */
const COPPER = [0x6a2c18, 0xa8542c, 0xe08a50, 0xffc894];
const BLACK = [0x0c080a, 0x14100f, 0x1c1614, 0x2a221c];
/** What the demons write their sign with. */
const BLOOD = [0x4a0a0c, 0x8e1414, 0xd22a1c, 0xff7a44];
/** Dark gold, for the banners with a knot that hang in Midstad and on the old wall. */
const OLD_GOLD = [0x4e3612, 0x8a6420, 0xc4923a, 0xe6c274];
const THREAD: Record<FlagKind, readonly number[]> = { knot: OLD_GOLD, empire: GOLD, crimson: GOLD, aeriador: SILVER, eagle: GOLD, brandaria: GOLD, dwarves: COPPER, sundarians: BLACK, silvacin: SILVER, demon: BLOOD };

/** W is lit, o is gold, x is in shadow. */
const PHOENIX = [
  'W...............W',
  'Wo.....WW......oW',
  'WWo....WWo....oWW',
  'xWWo...oo....oWWx',
  'WoWWo..Wo...oWWoW',
  '.xWoWo.WWo.oWoWx.',
  '..WxoWWWWooWoxW..',
  '...xWoWWWooWox...',
  '....xooWWooox....',
  '......oWWoo......',
  '.....ooWoox......',
  '....o.oWoxo......',
  '...o..oWo.xo.....',
  '..o...o.o..xo....',
  '......o..x...o...',
  '.....o....x......',
];
const INK: Record<string, number> = { W: 3, o: 2, x: 1 };

type Put = (x: number, y: number, v: number) => void;
/** One laurel leaf: a small oval that points along `turn`. */
function leaf(put: Put, x: number, y: number, turn: number, v: number): void {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  for (let j = Math.floor(y - 4); j <= y + 4; j++) {
    for (let i = Math.floor(x - 4); i <= x + 4; i++) {
      const u = (i - x) * c + (j - y) * n;
      const t = -(i - x) * n + (j - y) * c;
      if ((u / 2.5) ** 2 + (t / 1.05) ** 2 <= 1) put(i, j, v);
    }
  }
}
/** Two branches that meet at the bottom and stay open at the top. */
function laurel(put: Put, cx: number, cy: number, rx: number, ry: number, leaves: number, step: number): void {
  for (const side of [-1, 1]) {
    const at = (a: number): readonly [number, number] => [cx + side * Math.cos(a) * rx, cy + Math.sin(a) * ry];
    const long = 0.34 + (leaves - 1) * step;
    for (let i = 0; i <= 60; i++) put(...at(Math.PI / 2 - (i / 60) * long), 1);
    for (let i = 0; i < leaves; i++) {
      const a = Math.PI / 2 - 0.34 - i * step;
      const [x, y] = at(a);
      const up = Math.atan2(-Math.cos(a) * ry, side * Math.sin(a) * rx);
      const o = [side * Math.cos(a), Math.sin(a)] as const;
      leaf(put, x + o[0] * 2.1, y + o[1] * 2.1, up + side * 0.5, 3);
      leaf(put, x - o[0] * 2, y - o[1] * 2, up - side * 0.55, 2);
    }
  }
}

/**
 * The stag of Brandaria, after the art of the Celts of Scotland and Ireland: his antlers run out into spirals, and
 * between them stands the knot of three.
 */
const KNOT = ['.....W.....', '....WoW....', '....W.W....', '...Wo.oW...', '...W...W...', '.WWWWoWWWW.', 'Wo.oW.Wo.oW', 'W...oWo...W', 'WoooW.WoooW', '.WWo...oWW.'];
function stag(put: Put, cx: number): void {
  const dab = (X: number, Y: number, r: number, v: number): void => {
    for (let y = Math.floor(Y - r); y <= Y + r; y++) for (let x = Math.floor(X - r); x <= X + r; x++) if (Math.hypot(x - X, y - Y) <= r + 0.12) put(x, y, v);
  };
  /** A smooth line through a few points, from one width to another. */
  const run = (pts: readonly (readonly [number, number])[], r0: number, r1: number, v: number): void => {
    const n = pts.length - 1;
    for (let i = 0; i <= n * 26; i++) {
      const k = i / 26;
      const j = Math.min(n - 1, Math.floor(k));
      const u = k - j;
      const [a, b, c, d] = [pts[Math.max(0, j - 1)]!, pts[j]!, pts[j + 1]!, pts[Math.min(n, j + 2)]!];
      const at = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3);
      dab(at(0), at(1), r0 + (r1 - r0) * (i / (n * 26)), v);
    }
  };
  for (const e of [-1, 1]) {
    const p = (x: number, y: number): readonly [number, number] => [cx + e * x, y];
    // The tines first, then the beam over them
    run([p(10.6, 12.4), p(11, 8.6), p(9.2, 5.2)], 0.8, 0.4, 2);
    run([p(14.2, 8.8), p(17, 8.4), p(18, 5.6)], 0.75, 0.4, 2);
    run([p(3, 17.4), p(6.6, 17.8), p(9.4, 15.8)], 0.8, 0.45, 2);
    run([p(2, 18), p(4.4, 15.2), p(9.6, 13), p(13.8, 9.4), p(14.8, 4.4), p(12.2, 1.4), p(9.8, 2.6), p(10.8, 4.2)], 1.45, 0.6, 3);
    // An ear, with its dark inside
    run([p(3.4, 20.4), p(6.8, 20.2), p(10, 21.8)], 1.5, 0.5, 2);
    run([p(5, 20.6), p(7.8, 20.9)], 0.35, 0.3, 1);
  }
  // The head: broad at the brow, narrow at the nose, one side in the light
  for (let y = 16; y <= 34; y++) {
    const k = (y - 16) / 18;
    const wide = k < 0.28 ? 3 + k * 6.6 : k < 0.7 ? 4.85 - (k - 0.28) * 5.6 : 2.5 + Math.sin((k - 0.7) * 10) * 0.5;
    for (let x = -Math.ceil(wide); x <= wide; x++) if (Math.abs(x) <= wide) put(cx + x, y, x < -wide * 0.25 ? 3 : x > wide * 0.55 ? 1 : 2);
  }
  // A knot on the brow, the eyes and the nose
  for (const [x, y] of [[0, 18], [-1, 19], [1, 19], [0, 20], [0, 22], [0, 24]] as const) put(cx + x, y, 1);
  for (const e of [-1, 1]) for (const [x, y] of [[2, 22], [3, 22], [3, 21]] as const) put(cx + e * x, y, 0);
  for (const [x, y] of [[-1, 32], [0, 32], [1, 32], [0, 33]] as const) put(cx + x, y, 0);
  // The knot of three, one line without an end
  KNOT.forEach((row, j) => [...row].forEach((c, i) => INK[c] && put(cx - 5 + i, 1 + j, INK[c]!)));
}

/** The golden eagle of Brandaria, with its wings up and the sun behind its head. */
function eagle(out: Uint8Array, put: Put, cx: number): Uint8Array {
  const line = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, v: number): void => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const r = r0 + (r1 - r0) * k;
      const X = x0 + (x1 - x0) * k;
      const Y = y0 + (y1 - y0) * k;
      for (let y = Math.floor(Y - r); y <= Y + r; y++) for (let x = Math.floor(X - r); x <= X + r; x++) if (Math.hypot(x - X, y - Y) <= r + 0.15) put(x, y, v);
    }
  };
  // Rays, long and short in turn
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (1.08 + (i / 12) * 0.84);
    const far = i % 2 ? 12.4 : 14.6;
    line(cx + Math.cos(a) * 8, 15 + Math.sin(a) * 8, cx + Math.cos(a) * far, 15 + Math.sin(a) * far, 0.5, 0.35, 2);
  }
  for (const side of [-1, 1]) {
    // Feathers from the shoulder outward, the longest on top
    for (let i = 6; i >= 0; i--) {
      const k = i / 6;
      const tip = [cx + side * (18.4 - k * 6.6), 2.5 + k * 21] as const;
      line(cx + side * (3.6 + (1 - k) * 2.6), 13 + k * 5, ...tip, 1.7, 0.7, i % 2 ? 2 : 3);
    }
    line(cx + side * 3, 17, cx + side * 9.4, 8.4, 1.8, 1.2, 3);
    // A leg, and three claws
    line(cx + side * 3, 23, cx + side * 6.6, 27, 1.2, 0.8, 2);
    for (const t of [-2.2, 0, 2.2]) line(cx + side * 6.6, 27, cx + side * (7.6 + Math.abs(t) * 0.2) + t, 30 - Math.abs(t) * 0.3, 0.6, 0.4, 3);
  }
  // Tail, body, head and beak
  for (let i = -3; i <= 3; i++) line(cx, 23, cx + i * 1.9, 33.6 - Math.abs(i) * 1.3, 0.9, 0.8, i % 2 ? 3 : 2);
  line(cx, 15, cx, 23, 3.7, 2.4, 2);
  line(cx - 1.4, 14.6, cx - 1.6, 21, 1.5, 0.8, 3);
  line(cx - 0.4, 9, cx, 13, 2.4, 3, 3);
  line(cx - 2.4, 8.4, cx - 5.4, 9.2, 1.1, 0.4, 3);
  put(cx - 5.4, 10.4, 2);
  put(cx - 1.8, 8, 0);
  put(cx - 1, 8, 0);
  return out;
}

/** Where the gold of the sign lies: from 1 (shadow) to 3 (lit), or 0. */
function sign(kind: FlagKind, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const put: Put = (x, y, v) => {
    const X = Math.round(x);
    const Y = Math.round(y);
    if (X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = v;
  };
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  if (kind === 'empire') {
    laurel(put, cx, cy, 14.6, 13, 6, 0.325);
    const bw = PHOENIX[0]!.length;
    PHOENIX.forEach((row, j) => [...row].forEach((c, i) => INK[c] && put(cx - (bw - 1) / 2 + i, cy - (PHOENIX.length - 1) / 2 + j - 1, INK[c]!)));
    return out;
  }
  if (kind === 'aeriador') {
    // A crescent moon, and in its open side a dagger with the point down
    const r = 13.4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x - cx + 2;
      const dy = y - cy;
      if (Math.hypot(dx, dy) <= r && Math.hypot(dx - 5.4, dy) > r - 2.8) put(x, y, dx + dy < -6 ? 3 : dx + dy > 8 ? 1 : 2);
      const bx = dx - 6;
      if (Math.abs(bx) < 1.6 - Math.max(0, dy - 7) * 0.32 && dy > -6 && dy < 12) put(x, y, bx < 0 ? 3 : 2);
      if (Math.abs(bx) < 5 && Math.abs(dy + 6.6) < 1) put(x, y, 3);
      if (Math.abs(bx) < 1.1 && dy <= -7 && dy > -12) put(x, y, 1);
      if (Math.hypot(bx, dy + 12.4) < 1.7) put(x, y, 3);
    }
    return out;
  }
  if (kind === 'eagle') return eagle(out, put, cx);
  if (kind === 'knot') {
    // One line that runs over and under itself and never ends: four loops around the middle, in a ring
    const deep = new Float32Array(w * h).fill(-9);
    const stamp = (X: number, Y: number, z: number, r: number): void => {
      for (let y = Math.floor(Y - r - 1); y <= Y + r + 1; y++) for (let x = Math.floor(X - r - 1); x <= X + r + 1; x++) {
        const d = Math.hypot(x - X, y - Y);
        if (d > r + 0.85 || x < 0 || y < 0 || x >= w || y >= h) continue;
        const before = deep[y * w + x]!;
        // The line only cuts what lies clearly below it, not its own last step
        if (d > r ? before > z - 0.35 : before > z + 0.35) continue;
        deep[y * w + x] = Math.max(before, z);
        out[y * w + x] = d > r ? 0 : x - X + (y - Y) < -r * 0.35 ? 3 : 2;
      }
    };
    const R = Math.min(w, h) / 2;
    for (let i = 0; i < 1500; i++) {
      const a = (i / 1500) * Math.PI * 6;
      const far = R * (0.56 + 0.36 * Math.cos((a * 4) / 3));
      stamp(cx + Math.cos(a + Math.PI / 4) * far, cy + Math.sin(a + Math.PI / 4) * far, Math.sin((a * 4) / 3), R * 0.085 + 0.35);
    }
    return out;
  }
  if (kind === 'demon') {
    // A skull with two great horns, and a crown of claws below it
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.abs(x - cx);
      const v = y - cy;
      const skull = Math.hypot(u / 7.4, (v + 1) / 7.6) < 1 || (v > 3 && v < 10 && u < 4.6 - (v - 3) * 0.12);
      const eye = Math.hypot((u - 3.4) / 2.3, (v + 0.6 - u * 0.24) / 1.9) < 1;
      const gap = (u < 0.8 && v > 2 && v < 5) || (v > 6.6 && v < 9.6 && u < 4 && Math.floor(u) % 2 === 1);
      const turn = Math.atan2(v + 6, u - 4);
      const far = Math.hypot(u - 4, v + 6);
      const horn = Math.abs(far - 9.5) < 2.5 - Math.abs(turn + 0.7) * 1.5 && turn > -2 && turn < 0.4;
      const claw = v > 10.5 && v < 15.5 - Math.abs((u % 5) - 2.5) * 1.8 && u < 11;
      if (horn || claw || (skull && !eye && !gap)) put(x, y, x - cx + v < -5 ? 3 : x - cx + v > 7 ? 1 : 2);
    }
    return out;
  }
  if (kind === 'brandaria') {
    stag(put, cx);
    return out;
  }
  if (kind === 'dwarves') {
    // A hammer over an anvil, in a ring with eight corners
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const d = Math.max(dx, dy, (dx + dy) * 0.72);
      if (d <= 15.6 && d > 13.6) put(x, y, x + y < cx + cy - 6 ? 3 : x + y > cx + cy + 8 ? 1 : 2);
      const u = x - cx;
      const v = y - cy;
      const anvil = (v > 2 && v < 5.5 && u > -9.5 && u < 7 + (5.5 - v) * 0.6) || (v >= 5.5 && v < 8 && Math.abs(u) < 3.2) || (v >= 8 && v < 10.6 && Math.abs(u) < 5.6);
      const hammer = (v > -10.5 && v < -5.4 && u > -5.5 && u < 5.5) || (v >= -5.4 && v < 0.8 && Math.abs(u) < 1.2);
      if (anvil) put(x, y, v < 3.4 ? 3 : v > 8.8 ? 1 : 2);
      if (hammer) put(x, y, v < -8.8 ? 3 : u > 3.4 ? 1 : 2);
    }
    return out;
  }
  if (kind === 'sundarians') {
    // An open hand, painted in black: five fingers, a broad palm, and paint that ran
    const blob = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number): void => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const [X, Y, r] = [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r0 + (r1 - r0) * k + Math.sin(k * 9 + x0) * 0.16];
        for (let y = Math.floor(Y - r); y <= Y + r; y++) for (let x = Math.floor(X - r); x <= X + r; x++) if (Math.hypot(x - X, y - Y) <= r + 0.1) put(x, y, x - X + (y - Y) < -r * 0.7 ? 3 : 2);
      }
    };
    for (const [x0, y0, x1, y1, r] of [[-4.6, 1, -8, -10.6, 1.75], [-1.7, 0, -2.6, -14, 1.85], [1.5, 0, 2.6, -13.6, 1.85], [4.5, 1, 7.6, -10, 1.7]] as const) blob(cx + x0, cy + y0, cx + x1, cy + y1, r + 0.4, r - 0.35);
    blob(cx + 5, cy + 7, cx + 12.4, cy - 0.6, 2.5, 1.5);
    blob(cx - 1.6, cy + 4.4, cx + 1.6, cy + 4.8, 5.9, 5.9);
    blob(cx, cy + 9, cx, cy + 14.6, 4.6, 3.7);
    for (const [x, y, long] of [[-3, 14, 2.6], [1.4, 15, 1.6], [3, 13.6, 2.4]] as const) blob(cx + x, cy + y, cx + x, cy + y + long, 0.8, 0.45);
    return out;
  }
  if (kind === 'silvacin') {
    // A great bow with its string, and a vine that winds around it and drops a few leaves
    const bow = (k: number): readonly [number, number] => [cx - 8.5 + Math.cos(k * 1.25) * 15.5, cy + Math.sin(k * 1.25) * 16.2];
    const [top, low] = [bow(-1), bow(1)];
    // The vine first, so the wood lies on top of it
    for (let i = -96; i <= 96; i++) {
      const [x, y] = bow(i / 100);
      const off = Math.sin(i * 0.105) * 4;
      put(x + off, y, 1);
      put(x + off + 0.6, y, 1);
    }
    for (const [k, e] of [[-0.74, 1], [-0.45, -1], [-0.15, 1], [0.15, -1], [0.45, 1], [0.74, -1]] as const) {
      const [x, y] = bow(k);
      const turn = k * 1.25 + (e > 0 ? 0 : Math.PI) - e * 0.5;
      const [c, n] = [Math.cos(turn), Math.sin(turn)];
      for (let u = 0; u <= 7.6; u += 0.4) for (let t = -2.3; t <= 2.3; t += 0.4) if (Math.abs(t) <= 2.2 * Math.sin((u / 7.6) * Math.PI) ** 0.8) put(x + c * (3 + u) - n * t, y + n * (3 + u) + c * t, Math.abs(t) < 0.3 ? 1 : t * (n > 0 ? 1 : -1) < 0 ? 3 : 2);
    }
    for (let i = 0; i <= 90; i++) put(top[0] + ((low[0] - top[0]) * i) / 90, top[1] + ((low[1] - top[1]) * i) / 90, 2);
    for (let i = -100; i <= 100; i++) {
      const [x, y] = bow(i / 100);
      const wide = 1.7 * (1 - (Math.abs(i) / 100) ** 3 * 0.7);
      for (let d = -wide; d <= wide; d += 0.5) put(x + d, y, 3);
    }
    // The grip is bound with cord
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(cx + 7 + x, cy + y, y % 2 ? 1 : 3);
    return out;
  }
  const R = h / 2 - 0.6;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const d = Math.hypot(dx, y - cy);
      if (d <= R && d > R - 1.7) put(x, y, dx + (y - cy) < -4 ? 3 : dx + (y - cy) > 8 ? 1 : 2);
      // The sun stands a little above the middle, with long and short rays in turn
      const sy = y - (cy - 5);
      const far = Math.hypot(dx, sy);
      const turn = ((Math.atan2(sy, dx) / Math.PI) * 8 + 16) % 1;
      const ray = Math.floor((Math.atan2(sy, dx) / Math.PI) * 8 + 16.5) % 2 ? 7.4 : 9.2;
      const off = Math.min(turn, 1 - turn) * (Math.PI / 8) * far;
      if (far < 3.7) put(x, y, dx + sy < -2 ? 3 : 2);
      else if (far > 4.6 && far <= ray && off < 0.8 * (1 - (far - 4.6) / (ray - 4)) + 0.22) put(x, y, dx < 0 ? 3 : 2);
    }
  }
  laurel(put, cx, cy + 0.6, 11.6, 12, 4, 0.36);
  return out;
}
const made = (kind: FlagKind, w = 37, h = 33): { w: number; h: number; on: Uint8Array } => ({ w, h, on: sign(kind, w, h) });
const SIGNS: Record<FlagKind, { w: number; h: number; on: Uint8Array }> = { empire: made('empire'), crimson: made('crimson', 37, 37), aeriador: made('aeriador'), eagle: made('eagle', 37, 35), knot: made('knot', 35, 35), brandaria: made('brandaria', 39, 36), dwarves: made('dwarves'), sundarians: made('sundarians'), silvacin: made('silvacin'), demon: made('demon') };

/** The sign of a flag on its own, for the front of a house: a colour for each pixel, or -1. */
export function flagSign(kind: FlagKind): { w: number; h: number; at: (x: number, y: number) => number } {
  const s = SIGNS[kind];
  return { w: s.w, h: s.h, at: (x, y) => (s.on[y * s.w + x] ? THREAD[kind][s.on[y * s.w + x]!]! : -1) };
}

/** One pixel of the cloth. `light` runs from 0 to 1 with the folds; x and y are inside the cloth. */
function weave(kind: FlagKind, x: number, y: number, w: number, light: number, middle: number): number {
  const s = SIGNS[kind];
  const v = Math.max(0, Math.min(0.999, light));
  const i = x - Math.floor((w - s.w) / 2);
  const j = y - Math.round(middle - s.h / 2);
  const gold = i >= 0 && j >= 0 && i < s.w && j < s.h ? s.on[j * s.w + i]! : 0;
  const metal = THREAD[kind];
  if (gold) return mix(metal[gold]!, v > 0.5 ? 0xffffff : 0x3a1240, Math.abs(v - 0.5) * 0.3);
  if (x === 0 || x === w - 1 || y === 0) return metal[v > 0.6 ? 3 : v > 0.3 ? 2 : 1]!;
  // Aeriador weaves its ribbons along the lower edge
  if (kind === 'aeriador' && w < 60) {
    const knot = plaited(x, y - (middle * 2.08 - 7), 6);
    if (knot) return knot === 1 ? CLOTH[kind][0]! : mix(metal[knot]!, 0x3a1240, (1 - v) * 0.2);
  }
  return CLOTH[kind][Math.floor(v * 4)]!;
}

/** A banner hanging from a pole, with a golden fringe. `phase` runs from 0 to 1 and moves the cloth. */
export function hanging(phase: number, kind: FlagKind = 'empire', w = 41, h = 44): Picture {
  const p = blank(w + 8, h + 9);
  // The pole and the cords that hold it
  for (let x = 1; x < w + 7; x++) for (let k = 0; k < 2; k++) dot(p, x, 1 + k, x < 3 || x > w + 4 ? GOLD[3 - k]! : k ? 0x4a2430 : 0x8a5a44);
  for (let y = 0; y < h; y++) {
    const a = y * 0.17 - phase * Math.PI * 2;
    const push = Math.sin(a) * (y / h) * 1.8;
    for (let x = 0; x < w; x++) {
      const fold = 0.42 + 0.2 * Math.cos(a + x * 0.2) + 0.13 * Math.sin(x * 0.52 + 0.8) - (y / h) * 0.06;
      if (!torn(kind, x, y, w, h, 'down')) dot(p, Math.round(4 + x + push), 3 + y, weave(kind, x, y, w, fold, h * 0.48));
    }
  }
  // Fringe
  for (let x = 0; x < w && kind !== 'demon'; x++) {
    const push = Math.sin(h * 0.17 - phase * Math.PI * 2) * 1.8;
    const long = 3 + ((x * 7) % 3 ? 1 : 0);
    for (let k = 0; k < long; k++) dot(p, Math.round(4 + x + push * (1 + k * 0.05)), 3 + h + k, GOLD[k === 0 ? 3 : x % 2 ? 2 : 1]!);
  }
  return p;
}

/** Demon cloth is torn: whole pieces of the edge are gone, and there are holes in it. */
const torn = (kind: FlagKind, x: number, y: number, w: number, h: number, free: 'right' | 'down'): boolean => {
  if (kind !== 'demon') return false;
  const end = free === 'right' ? (w - x) / w : (h - y) / h;
  const across = free === 'right' ? y : x;
  return end < 0.04 + clouds(across * 0.34, 3, 77, 2) * 0.3 || clouds(x * 0.16, y * 0.16, 78, 2) > 0.79;
};
/** The signs again, drawn small enough for a narrow banner. */
const SMALL: Record<FlagKind, readonly string[]> = {
  knot: ['....###.###....', '...#...#...#...', '..#...#.#...#..', '.#.###...###.#.', '#.#..#...#..#.#', '#.#...#.#...#.#', '#..#...#...#..#', '.#..##...##..#.', '#..#...#...#..#', '#.#...#.#...#.#', '#.#..#...#..#.#', '.#.###...###.#.', '..#...#.#...#..', '...#...#...#...', '....###.###....'],
  empire: ['#...............#', '##.....##......##', '###....###....###', '#####..##...#####', '.#####.###.#####.', '..#############..', '....#########....', '......#####......', '.....#.###.#.....', '....#.#.#.#.#....', '......#...#......', '.....#.....#.....'],
  crimson: ['.......#.......', '..#....#....#..', '...#.......#...', '.....#####.....', '....#######....', '.#..#######..#.', '#...#######...#', '....#######....', '..#..#####..#..', '...#.......#...', '#......#......#', '##..#..#..#..##', '.##...###...##.', '..###.....###..', '....#######....'],
  aeriador: ['....####...#.', '..######..###', '.####......#.', '.###.....#####', '####.......#.', '###........#.', '###........#.', '###........#.', '####.......#.', '.###.......#.', '.####......#.', '..######...#.', '....####.....'],
  brandaria: ['#...#.......#...#', '#.#.#..###..#.#.#', '#.#.#.#.#.#.#.#.#', '##..##..#..##..##', '.##..##...##..##.', '..####.....####..', '....###...###....', '.##...#####...##.', '..###.#####.###..', '....#.#.#.#.#....', '......#####......', '......#####......', '.......###.......', '.......###.......', '.......#.#.......', '.......###.......'],
  eagle: ['......#.#.#......', '#...#.#.#.#.#...#', '##...#.....#...##', '###....###....###', '####..####...####', '.####.#####.####.', '#####..####.#####', '.#####.####.####.', '..#############..', '...###########...', '....#########....', '......#####......', '....#.#####.#....', '...##..###..##...', '.....#.###.#.....', '......#.#.#......'],
  dwarves: ['...#######...', '...#######...', '...#######...', '......#......', '......#......', '......#......', '......#......', '.............', '###########..', '.############', '...######....', '....####.....', '....####.....', '..########...'],
  sundarians: ['.....#..#....', '..#..#..#....', '..#..#..#..#.', '..##.##.##.#.', '..##.##.##.##', '..##.##.##.##', '..##########.', '#.##########.', '##.#########.', '.###########.', '..#########..', '...#######...', '....#####....', '....#####....', '....#..##....', '....#...#....'],
  demon: ['#...........#', '##.........##', '.##.......##.', '.###.....###.', '..##.###.##..', '...#######...', '..#########..', '..#..###..#..', '..#...#...#..', '..###.#.###..', '...#######...', '....#.#.#....', '....#.#.#....', '.............', '.#..#.#..#...', '..#..#..#....'],
  silvacin: ['##...........', '#.###...##...', '#...###.###..', '#.....##.#...', '#..##..##....', '#.###...##.##', '#..#....#####', '#.......##.#.', '#.......##...', '#..#....####.', '#.###...##.##', '#..##..##....', '#.....##.#...', '#...###.###..', '#.###...##...', '##...........'],
};
/** A long narrow banner for a pillar. The sign sits high, a line of gold runs down both edges, and it ends in two points. */
export function narrow(phase: number, kind: FlagKind = 'empire', w = 19, h = 49): Picture {
  const p = blank(w + 6, h + 5);
  const metal = THREAD[kind];
  const sign = SMALL[kind];
  const left = Math.floor((w - sign[0]!.length) / 2);
  for (let x = 0; x < w + 4; x++) for (let k = 0; k < 2; k++) dot(p, x + 1, 1 + k, x < 2 || x > w + 1 ? GOLD[3 - k]! : k ? 0x4a2430 : 0x8a5a44);
  for (let y = 0; y < h; y++) {
    const a = y * 0.14 - phase * Math.PI * 2;
    const push = Math.sin(a) * (y / h) * 1.1;
    for (let x = 0; x < w; x++) {
      const mid = Math.abs(x - (w - 1) / 2);
      // Two points at the bottom
      const end = h - 9 + mid * 1.05;
      if (y > end || torn(kind, x, y, w, h - 6, 'down')) continue;
      const light = Math.max(0, Math.min(0.999, 0.45 + 0.2 * Math.cos(a + x * 0.3) + 0.14 * Math.sin(x * 0.9 + 0.5)));
      let c = CLOTH[kind][Math.floor(light * 4)]!;
      if (sign[y - 7]?.[x - left] === '#') c = metal[light > 0.5 ? 3 : 2]!;
      const rim = x === 0 || x === w - 1 || y === 0 || y > end - 1.6;
      if (rim) c = metal[light > 0.55 ? 3 : 2]!;
      else if ((x === 2 || x === w - 3) && y > 25) c = metal[1]!;
      else if (y > 27 && y < h - 12 && Math.abs(mid - 1.5 * (((y - 28) % 8) / 4 < 1 ? ((y - 28) % 8) / 4 : 2 - ((y - 28) % 8) / 4) - 0.6) < 0.7) c = metal[2]!;
      dot(p, Math.round(3 + x + push), 3 + y, c);
    }
  }
  return p;
}

/** The same cloth on a pole in the wind, blown to the right. */
export function flying(phase: number, kind: FlagKind = 'empire'): Picture {
  const w = 42;
  const h = kind === 'crimson' ? 39 : 35;
  const p = blank(w + 9, h + 24);
  for (let y = 3; y < h + 24; y++) dot(p, 3, y, y % 2 ? 0x6a3c3a : 0x4a2430);
  for (const [x, y] of [[3, 0], [3, 1], [2, 1], [4, 1], [3, 2], [2, 2], [4, 2]] as const) dot(p, x, y, GOLD[y ? 2 : 3]!);
  for (let x = 0; x < w; x++) {
    const a = x * 0.3 - phase * Math.PI * 2;
    const lift = Math.sin(a) * (x / w) * 3.2 + x * 0.06;
    for (let y = 0; y < h; y++) if (!torn(kind, x, y, w, h, 'right')) dot(p, 4 + x, Math.round(4 + y + lift), weave(kind, x, y, w, 0.46 + 0.34 * Math.cos(a), h * 0.5));
  }
  return p;
}

/** How far each kind of burning flag has gone: from just caught to nearly gone. */
export const BURNS = [0.24, 0.46, 0.68] as const;
export const FLAME_ROOM = 16;
/**
 * The same flag while it burns. The fire starts at the free end: what lies behind it is gone, the edge is black and
 * torn, and flames run along it. `share` is how much is gone, `f` counts frames. The picture is 16 pixels higher.
 */
export function burning(p: Picture, share: number, f: number, seed: number, free: 'right' | 'down', pole = 5): Picture {
  const out = blank(p.w, p.h + FLAME_ROOM);
  const glow = new Uint8ClampedArray(out.px.length);
  out.glow = glow;
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < p.w && y < p.h && p.px[(y * p.w + x) * 4 + 3]! > 0;
  // How deep the fire has eaten in at each place across the cloth
  const long = free === 'right' ? p.w : p.h;
  const cut = (k: number): number => long * (1 - share) + (clouds(k * 0.16, seed, 4, 3) - 0.5) * long * 0.5 + Math.sin(k * 0.8 + f * 0.8) * 0.9;
  const edge: [number, number][] = [];
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (!solid(x, y)) continue;
      const i = (y * p.w + x) * 4;
      const along = free === 'right' ? x : y;
      const held = free === 'right' ? x < pole : y < pole;
      const deep = cut(free === 'right' ? y : x) - along;
      // Holes in the middle, each with a glowing rim
      const hole = clouds(x * 0.11 + seed, y * 0.11, 9, 2);
      const lost = !held && (deep < 0 || hole > 0.79 - share * 0.16);
      if (lost) continue;
      let c = (p.px[i]! << 16) | (p.px[i + 1]! << 8) | p.px[i + 2]!;
      const near = held ? 99 : Math.min(deep, (0.79 - share * 0.16 - hole) * 46);
      if (near < 1.3) c = hash2(x, y + f * 3, seed) > 0.4 ? 0xffc45a : 0xff7a2a;
      else if (near < 2.6) c = 0xb03018;
      else if (near < 6.5) c = mix(0x140a10, c, (near - 2.6) / 5.5);
      else if (!held) c = mix(c, 0x3a1a1c, 0.16 + hash2(x >> 2, y >> 2, seed) * 0.14);
      dot(out, x, y + FLAME_ROOM, c);
      if (near < 2) {
        glow.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 230], ((y + FLAME_ROOM) * p.w + x) * 4);
        if (deep >= 0 && near < 1.3) edge.push([x, y + FLAME_ROOM]);
      }
    }
  }
  // Tongues of fire that stand up from the edge
  const tongues = Math.round(3 + share * 7);
  for (let n = 0; n < tongues && edge.length; n++) {
    const [ex, ey] = edge[Math.floor(hash2(n, seed, 6) * edge.length)]!;
    const high = 7 + hash2(n, seed, 8) * 9;
    const wide = 2.4 + hash2(n, seed, 9) * 2.4;
    for (let y = -1; y < high; y++) for (let x = -Math.ceil(wide); x <= wide; x++) {
      const c = flameColour(x / wide, y / high, f * 1.7 + n * 3.1);
      const X = ex + x;
      const Y = ey - y;
      if (c < 0 || X < 0 || Y < 0 || X >= out.w || Y >= out.h) continue;
      dot(out, X, Y, c);
      glow.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], (Y * out.w + X) * 4);
    }
  }
  return out;
}

/** The same fire, as a mage of Aeriador lights it: blue. */
export function blueFire(p: Picture): Picture {
  const g = p.glow;
  if (!g) return p;
  for (let i = 0; i < p.px.length; i += 4) {
    if (!g[i + 3]) continue;
    const [r, v, b] = [p.px[i]!, p.px[i + 1]!, p.px[i + 2]!];
    const cold = [Math.min(255, b * 0.9 + Math.max(0, v - 150) * 0.7), Math.min(255, v * 0.8 + 50), Math.min(255, r + 20)];
    for (let k = 0; k < 3; k++) p.px[i + k] = g[i + k] = cold[k]!;
  }
  return p;
}

/** A piece of burning sky: a lump of slag with a rough edge, never round, never twice the same. */
export const LUMPS = 6;
export function lump(kind: number, f: number): Picture {
  const n = 26;
  const p = blank(n, n);
  const glow = new Uint8ClampedArray(p.px.length);
  p.glow = glow;
  const stretch = 0.68 + hash2(kind, 1) * 0.55;
  const lean = hash2(kind, 2) * Math.PI;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x - n / 2 + 0.5;
    const dy = y - n / 2 + 0.5;
    const u = (dx * Math.cos(lean) + dy * Math.sin(lean)) / stretch;
    const v = -dx * Math.sin(lean) + dy * Math.cos(lean);
    const a = Math.atan2(v, u);
    // Corners and dents that belong to this lump, and an edge that flickers
    const rim = 7.4 + 2.6 * Math.sin(a * 2 + kind * 1.9) + 1.9 * Math.sin(a * 3 - kind) + (hash2(Math.floor((a + 4) * 3.2), kind, 5) - 0.5) * 4.4 + (hash2(Math.floor((a + 4) * 5), f, kind) - 0.5) * 2.4;
    const d = Math.hypot(u, v) / Math.max(2.5, rim);
    if (d > 1) continue;
    const crust = clouds(x * 0.22 + kind * 7, y * 0.22, 3, 3);
    // Black crust with fire in the cracks. Toward the edge everything is alight
    const c = d > 0.8 ? (hash2(x, y, f) > 0.5 ? 0xff9a34 : 0xe04a14) : crust > 0.56 ? 0x2a1014 : crust > 0.47 ? 0x7a1c14 : crust > 0.4 ? 0xff7a24 : 0xffd468;
    dot(p, x, y, c);
    if (c !== 0x2a1014) glow.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, d > 0.8 ? 255 : 200], (y * n + x) * 4);
  }
  return p;
}
