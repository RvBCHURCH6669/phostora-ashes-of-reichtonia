import type { Picture } from './bake';
import { hash2 } from '../core/rng';
import { mix } from './colour';
import { flameColour } from './fire';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/**
 * The two flags of Reichtonia. `empire`: a golden phoenix in a laurel wreath on purple. It flies from the day Joseph
 * frees his people. `crimson`: a golden sun over laurel in a golden ring, from the years under Brandaria.
 */
export type FlagKind = 'empire' | 'crimson' | 'aeriador';
const CLOTH: Record<FlagKind, readonly number[]> = { empire: [0x2a1048, 0x43206e, 0x5c2c96, 0x7a3fc0], crimson: [0x3c0a18, 0x641426, 0x8a2034, 0xac3046], aeriador: [0x142a5e, 0x1f3f8c, 0x2c56b0, 0x4478d8] };
const GOLD = [0x7a4a1c, 0xb8792c, 0xeeb550, 0xffe7a6];
const SILVER = [0x5a6890, 0x93a2c6, 0xd4def2, 0xffffff];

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
const SIGNS: Record<FlagKind, { w: number; h: number; on: Uint8Array }> = { empire: { w: 37, h: 33, on: sign('empire', 37, 33) }, crimson: { w: 37, h: 37, on: sign('crimson', 37, 37) }, aeriador: { w: 37, h: 33, on: sign('aeriador', 37, 33) } };

/** One pixel of the cloth. `light` runs from 0 to 1 with the folds; x and y are inside the cloth. */
function weave(kind: FlagKind, x: number, y: number, w: number, light: number, middle: number): number {
  const s = SIGNS[kind];
  const v = Math.max(0, Math.min(0.999, light));
  const i = x - Math.floor((w - s.w) / 2);
  const j = y - Math.round(middle - s.h / 2);
  const gold = i >= 0 && j >= 0 && i < s.w && j < s.h ? s.on[j * s.w + i]! : 0;
  const metal = kind === 'aeriador' ? SILVER : GOLD;
  if (gold) return mix(metal[gold]!, v > 0.5 ? 0xffffff : 0x3a1240, Math.abs(v - 0.5) * 0.3);
  if (x === 0 || x === w - 1 || y === 0) return metal[v > 0.6 ? 3 : v > 0.3 ? 2 : 1]!;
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
      dot(p, Math.round(4 + x + push), 3 + y, weave(kind, x, y, w, fold, h * 0.48));
    }
  }
  // Fringe
  for (let x = 0; x < w; x++) {
    const push = Math.sin(h * 0.17 - phase * Math.PI * 2) * 1.8;
    const long = 3 + ((x * 7) % 3 ? 1 : 0);
    for (let k = 0; k < long; k++) dot(p, Math.round(4 + x + push * (1 + k * 0.05)), 3 + h + k, GOLD[k === 0 ? 3 : x % 2 ? 2 : 1]!);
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
    for (let y = 0; y < h; y++) dot(p, 4 + x, Math.round(4 + y + lift), weave(kind, x, y, w, 0.46 + 0.34 * Math.cos(a), h * 0.5));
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
