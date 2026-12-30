import { hash2 } from '../core/rng';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/** A ship in layers: hull and deck, masts and sails, the oars, and the rail in front of everybody on board. */
export interface ShipPicture extends Picture {
  /** The left end of the waterline. */
  ox: number;
  oy: number;
}
/** How long and wide the decks are, and how high above the water, in metres. */
export const SHIP = { length: 22, wide: 3.25, high: 1.65 };
export const BOAT = { length: 5, wide: 1.2, high: 0.55 };

const INK = 0x120c18;

class Sheet {
  readonly p: ShipPicture;
  constructor(readonly W: number, readonly H: number, ox: number, below: number) {
    const b = blank(W, H);
    this.p = { ...b, glow: new Uint8ClampedArray(W * H * 4), ox, oy: H - below };
  }
  put(x: number, y: number, c: number): void {
    dot(this.p, Math.round(this.p.ox + x), Math.round(this.p.oy - y), c);
  }
  shine(x: number, y: number, c: number, a = 255): void {
    const X = Math.round(this.p.ox + x);
    const Y = Math.round(this.p.oy - y);
    if (X >= 0 && Y >= 0 && X < this.W && Y < this.H) this.p.glow!.set([c >> 16, (c >> 8) & 255, c & 255, a], (Y * this.W + X) * 4);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number, thick = 1): void {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let i = 0; i <= n; i++) for (let k = 0; k < thick; k++) this.put(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n + k, c);
  }
  outline(): ShipPicture {
    const { px } = this.p;
    const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < this.W && y < this.H && px[(y * this.W + x) * 4 + 3]! > 0;
    const rim: [number, number][] = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) rim.push([x, y]);
    for (const [x, y] of rim) dot(this.p, x, y, INK);
    return this.p;
  }
}

const wood = (c: number, x: number, y: number, long = 40): number => {
  const row = Math.floor(y / 5);
  const cut = (x + row * 23) % long;
  if (((y % 5) + 5) % 5 === 0) return dim(c, 0.52);
  if (Math.floor(cut) === 0) return dim(c, 0.6);
  return dim(c, (0.86 + hash2(row, Math.floor((x + row * 23) / long), 7) * 0.24) * (0.94 + clouds(x * 0.05, y * 0.8, 3, 2) * 0.14));
};

/** The outline of a hull seen from above: how far both sides draw in at `x`. */
function waist(x: number, L: number, wide: number, bow: number): number {
  const t = Math.min(1, Math.max(0, (x - bow) / (L - bow)));
  return (wide / 2) * t ** 1.7 + (x < 16 ? 5 * (1 - x / 16) : 0);
}

const PALE = 0xe6dac2;
const WHITE = 0xf4f0ea;
const ROYAL = 0x2c56b0;
const BRONZE = 0xc88a3e;
/** Where the hull begins to draw in toward the bow. */
const BOW = 236;

/** How high the deck is above the water: level in the middle, and rising toward both ends like a bent bow. */
const deckAt = (x: number, L: number): number => 26 + 15 * Math.max(0, (x - BOW) / (L - BOW)) ** 2 + 15 * Math.max(0, (46 - x) / 46) ** 2;

/** A curved timber: thick where it begins, thin where it ends. */
function horn(s: Sheet, pts: readonly (readonly [number, number])[], thick: number, thin: number, paint: (k: number, side: number) => number): void {
  const n = 160;
  const at = (k: number): [number, number] => {
    // One smooth line through all the points
    const f = k * (pts.length - 1);
    const a = Math.min(pts.length - 2, Math.floor(f));
    const t = f - a;
    const P = (q: number): readonly [number, number] => pts[Math.max(0, Math.min(pts.length - 1, q))]!;
    const mixAt = (c: 0 | 1): number => 0.5 * (2 * P(a)[c] + (P(a + 1)[c] - P(a - 1)[c]) * t + (2 * P(a - 1)[c] - 5 * P(a)[c] + 4 * P(a + 1)[c] - P(a + 2)[c]) * t * t + (3 * P(a)[c] - P(a - 1)[c] - 3 * P(a + 1)[c] + P(a + 2)[c]) * t * t * t);
    return [mixAt(0), mixAt(1)];
  };
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const [x, y] = at(k);
    const [x2, y2] = at(Math.min(1, k + 0.01));
    const [x1, y1] = at(Math.max(0, k - 0.01));
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const w = (thick + (thin - thick) * k) * Math.min(1, 0.3 + k * 3.4);
    for (let q = -w / 2; q <= w / 2; q += 0.5) s.put(x - ((y2 - y1) / len) * q, y + ((x2 - x1) / len) * q, paint(k, q / (w / 2)));
  }
}

/** A trireme of Aeriador: a long pale hull with a bronze ram, an eye on the bow, and both ends curling up out of the sea. */
function hull(): { body: ShipPicture; rail: ShipPicture } {
  const L = SHIP.length * 16;
  const wide = Math.round(SHIP.wide * 12) + 13;
  const s = new Sheet(L + 76, wide + 108, 20, 18);
  const r = new Sheet(L + 76, wide + 108, 20, 18);
  // The stern sweeps up and curls forward over the helmsman, in three feathers
  const feathers = (o: Sheet): void => {
    for (const [dx, high, tip] of [[0, 0, 0], [5, -7, 5], [10, -15, 10]] as const) horn(o, [[14 + dx, 36], [-4 + dx * 0.6, 62 + high * 0.4], [-2 + dx, 92 + high], [18 + tip, 108 + high], [34 + tip, 98 + high]], 9, 2.5, (k, q) => (q > 0.55 ? dim(ROYAL, 1.15) : q < -0.6 ? dim(PALE, 0.62) : dim(k > 0.86 ? 0xf0c860 : WHITE, 0.82 + 0.18 * (1 - Math.abs(q)))));
  };
  feathers(s);
  for (let x = 0; x < L; x++) {
    const n = waist(x, L, wide, BOW);
    const d = deckAt(x, L);
    const turn = Math.max(0, (x - BOW) / (L - BOW));
    // Under water: a dim reflection
    for (let y = 1; y < 14; y++) if (hash2(x >> 1, y, 5) > 0.25 + y * 0.055) s.put(x, n * 0.6 - y, mix(0x1c2a4a, 0x5a6a86, hash2(x >> 2, y, 3) * 0.6));
    // The far rail stands behind everybody
    for (let y = 0; y < 9; y++) if (y > 6 || x % 11 < 2) s.put(x, wide - n + d + y, y > 6 ? (y > 7 ? 0x5c86d8 : ROYAL) : 0xb8ac98);
    // The deck: light planks, with a darker walk along the middle
    for (let y = n + d; y < wide - n + d; y++) {
      const v = y - d;
      const c = wood(0xcbb08a, x, Math.round(v) + 200, 58);
      const mid = Math.abs(v - wide / 2) < 5;
      s.put(x, y, v > wide - n - 5 ? dim(c, 0.62) : mid ? dim(c, 0.9) : c);
    }
    // The side: pale wood at the water, a white strake, and the blue band with the ports for the oars
    const low = n * 0.6;
    const top = n + d;
    for (let y = low; y < top; y++) {
      const k = (y - low) / (top - low);
      const h = top - y;
      let c = wood(PALE, x, Math.round(y - low) + 100, 72);
      if (y - low < 3) c = 0x5a7078;
      else if (y - low < 6) c = dim(0x8a5a3a, 0.9 + hash2(x >> 2, 4, 9) * 0.2);
      if (h < 3) c = h < 1.5 ? 0xf0c860 : WHITE;
      else if (h < 12) {
        c = dim(ROYAL, 0.86 + hash2(x >> 3, 2, 4) * 0.16);
        // A running wave in silver along the band
        const q = (x % 14) / 14;
        if (Math.abs(h - 5.5 - Math.sin(q * Math.PI * 2) * 1.5) < 0.6) c = 0xc8d4ee;
        if (x > 40 && x < BOW + 22 && x % 14 > 5 && x % 14 < 10 && h > 8) c = 0x141c34;
      } else if (h < 14) c = WHITE;
      s.put(x, y, dim(c, (0.66 + 0.44 * k) * (1 - turn * 0.16)));
    }
    // The near rail
    for (let y = -1; y < 9; y++) if (y > 6 || x % 11 < 3) r.put(x, n + d + y, y > 6 ? (y > 7 ? 0x6a94e4 : ROYAL) : x % 11 === 0 ? 0xf4f0ea : 0xb8ac98);
  }
  const end = waist(L - 1, L, wide, BOW);
  const lip = end + deckAt(L - 1, L);
  // The stem rises like the neck of a swan and leans back
  for (const o of [s, r]) horn(o, [[L - 13, lip - 22], [L + 5, lip - 6], [L + 12, lip + 18], [L + 4, lip + 40], [L - 11, lip + 43]], 12, 3, (k, q) => (q < -0.5 ? dim(ROYAL, 1.1) : k > 0.88 ? 0xf0c860 : dim(WHITE, 0.8 + 0.2 * (1 - Math.abs(q)))));
  // The ram: three bronze fins, just above the water
  for (let x = 0; x < 34; x++) {
    const k = x / 34;
    const half = 7.5 * (1 - k * 0.55);
    for (let y = -half; y <= half; y++) {
      const fin = Math.abs(Math.sin((y / half) * Math.PI * 1.5));
      if (k > 0.74 && fin < 0.45) continue;
      s.put(L - 14 + x, end * 0.6 + 9 + y - k * 2, dim(y > half - 2 ? 0xf4cc80 : BRONZE, (0.62 + fin * 0.5) * (1 - k * 0.1)));
    }
  }
  // The eye that finds the way
  const ex = L - 52;
  const ey = waist(ex, L, wide, BOW) + deckAt(ex, L) - 20;
  for (let x = -11; x <= 11; x++) for (let y = -6; y <= 6; y++) {
    const lid = 6 * (1 - (x / 11) ** 2) ** 0.75;
    if (Math.abs(y) > lid) continue;
    const far = Math.hypot(x - 1, y);
    s.put(ex + x, ey + y + x * 0.14, Math.abs(y) > lid - 1.4 ? 0x16204a : far < 1.8 ? 0x0c1020 : far < 4 ? 0x3f78e0 : far < 5 ? 0x1c3a88 : 0xfaf8f2);
  }
  for (let x = 0; x < 15; x++) s.put(ex - 18 + x, ey + 8 + Math.sin((x / 15) * Math.PI) * 3, 0x16204a);
  // The two great steering oars
  for (const [x0, k] of [[34, 0], [26, 1]] as const) {
    s.line(x0, 34 + k * 3, x0 - 22, -4, 0xa8845c, 2);
    for (let q = 0; q < 16; q++) for (let w = -3; w <= 3; w++) if (Math.abs(w) < 1.5 + q * 0.16) s.put(x0 - 15 - q * 0.62 + w, 8 - q, dim(q < 2 ? ROYAL : 0xc8a878, w < 0 ? 0.8 : 1));
  }
  // Hatches, a coil of rope, jars
  for (const [x, y, w, h] of [[196, 44, 26, 13], [92, 62, 14, 9]] as const) for (let j = 0; j < h + 4; j++) for (let i = 0; i < w; i++) s.put(x + i, y + j, j < 4 ? 0x7a6048 : i % 6 === 0 || (j - 4) % 5 === 0 ? 0x6a5038 : 0xa88a62);
  for (const [x, y] of [[274, 58], [281, 54], [116, 72]] as const) for (let j = 0; j < 12; j++) for (let i = -4; i <= 4; i++) if (Math.abs(i) < (j < 8 ? 2 + Math.sin((j / 8) * Math.PI) * 2.6 : 1.8)) s.put(x + i, y + j, j === 5 ? ROYAL : dim(0xc8784a, i < -1 ? 1.12 : i > 1 ? 0.76 : 0.96));
  // The lantern on the stern
  s.line(20, 42 + wide * 0.42, 20, 42 + wide * 0.42 + 24, 0x4a3a34, 2);
  for (let y = 0; y < 8; y++) for (let x = -3; x < 5; x++) {
    const rim = x === -3 || x === 4 || y === 0 || y === 7;
    s.put(20 + x, 42 + wide * 0.42 + 24 + y, rim ? 0xa87a3a : 0xffe08a);
    if (!rim) s.shine(20 + x, 42 + wide * 0.42 + 24 + y, 0xffc860);
  }
  return { body: s.outline(), rail: r.outline() };
}

/** One stroke of all the oars on this side, in a few pictures. The first one is the oars at rest. */
export const STROKES = 8;
function oars(): ShipPicture[] {
  const L = SHIP.length * 16;
  const wide = Math.round(SHIP.wide * 12) + 13;
  return Array.from({ length: STROKES }, (_, f) => {
    const s = new Sheet(L + 76, 72, 20, 34);
    const q = (f / STROKES) * Math.PI * 2;
    for (let x = 49; x < BOW + 22; x += 14) {
      const n = waist(x, L, wide, BOW);
      const top = n + deckAt(x, L) - 9;
      // Back through the water, forward through the air. A ripple runs along the ship.
      const p = q + x * 0.004;
      const sweep = Math.cos(p) * 9;
      const up = Math.max(0, -Math.sin(p)) * 9;
      const ex = x - 6 + sweep;
      const ey = -13 + up;
      s.line(x, top, ex, ey, 0xb08c62, 1);
      s.line(x + 1, top, ex + 1, ey, 0x7a5c40, 1);
      for (let k = 0; k < 8; k++) for (let w = -1; w <= 2; w++) s.put(ex + w + (ex - x) * 0.04 * k, ey - k, k > 6 ? 0xdfe8f8 : dim(ROYAL, w > 1 ? 0.8 : 1.1));
      if (up < 0.5) for (let k = 0; k < 5; k++) if (hash2(x, k, f) > 0.35) s.put(ex - 3 + k * 2, ey - 7 + (hash2(k, x, f) > 0.5 ? 1 : 0), 0xd8ecf8);
    }
    return s.outline();
  });
}

/** A great square sail and a small one before it. Until the ship leaves they are rolled up. */
function masts(set: boolean): ShipPicture {
  const L = SHIP.length * 16;
  const s = new Sheet(L + 76, 262, 20, 14);
  const foot = 26 + 24;
  for (const [mx, high, half, drop, up] of [[150, 172, 64, 92, 74], [272, 118, 33, 56, 62]] as const) {
    // Ropes
    for (const dx of [-52, -34, 34, 52]) s.line(mx + dx * (half / 64) ** 0.4, foot - 18, mx, foot + high - 12, 0x5a4a44);
    for (let y = 0; y < high; y++) for (let k = -3; k <= 2; k++) s.put(mx + k, foot + y, dim(0xc8a478, [0.6, 0.95, 1.15, 1, 0.8, 0.6][k + 3]! * (y % 30 < 2 ? 0.7 : 1)));
    // The yard, a little bent
    const top = foot + high - 20;
    for (let x = -half - 7; x <= half + 7; x++) for (let y = 0; y < 4; y++) s.put(mx + x, top + y - Math.round((x / half) ** 2 * 2), dim(0xb08a5c, y > 2 ? 1.2 : 0.8));
    if (!set) {
      for (let x = -half; x <= half; x++) {
        const fat = 7 + Math.sin(x * 0.42) * 1.6;
        for (let y = 0; y < fat; y++) s.put(mx + x, top - 1 - y - Math.round((x / half) ** 2 * 2), x % 16 === 0 ? 0x9a7a50 : Math.abs((x % 32) - 8) < 2 ? dim(ROYAL, 1.1) : dim(WHITE, 0.66 + (1 - y / fat) * 0.36));
      }
    } else {
      for (let y = 0; y < drop; y++) {
        const k = y / drop;
        const w = half - 1 + Math.sin(k * Math.PI) * 5 - k * 1.5;
        for (let x = -w; x <= w; x++) {
          const u = x / w;
          const sag = Math.round((1 - u * u) * -6 * k) - Math.round(u * u * 2 * (1 - k));
          const light = 0.78 + 0.26 * Math.sin(k * Math.PI * 0.95) * (1 - Math.abs(u + 0.25) * 0.5) + (k > 0.95 ? -0.14 : 0);
          const seam = Math.abs(((x + 100) % 21) - 10) < 0.6 || y % 23 === 0;
          // White linen with a blue edge, and in the middle the crescent and the dagger
          const edge = Math.abs(u) > 1 - 7 / half || k > 1 - 7 / drop;
          const line = Math.abs(u) > 1 - 11 / half && Math.abs(u) < 1 - 9 / half;
          const R = half * 0.46;
          const cy = y - drop * 0.47;
          const moon = Math.hypot(x, cy) < R && Math.hypot(x - R * 0.44, cy) > R * 0.82;
          const dx = x - R * 0.36;
          const blade = (Math.abs(dx) < Math.max(0.6, half / 26) && cy > -R * 0.46 && cy < R * 0.94 - Math.abs(dx) * 2) || (Math.abs(dx) < R * 0.26 && Math.abs(cy + R * 0.42) < half / 34) || (Math.abs(dx) < half / 34 && cy > -R * 0.82 && cy < -R * 0.42);
          // Two rows at a time, so the bend leaves no gaps
          for (const under of [1, 0]) s.put(mx + x, top - 1 - y + sag - under, dim(edge || line || moon || blade ? ROYAL : 0xf6f1e6, light * (seam ? 0.92 : 1) * (moon || blade ? 1.06 : 1)));
        }
      }
      // Sheets
      s.line(mx - half + 2, top - drop, mx - half - 8, up, 0x5a4a44);
      s.line(mx + half - 2, top - drop, mx + half + 8, up, 0x5a4a44);
    }
    // A pennant
    for (let x = 0; x < 20; x++) for (let y = 0; y < 7 - x * 0.3; y++) s.put(mx + 2 + x, foot + high - 3 - y + Math.round(Math.sin(x * 0.5) * 1.4), y < 1 ? 0xe8eefc : ROYAL);
  }
  return s.outline();
}

function boat(): { body: ShipPicture; rail: ShipPicture } {
  const L = BOAT.length * 16;
  const wide = 22;
  const s = new Sheet(L + 12, 54, 6, 8);
  const r = new Sheet(L + 12, 54, 6, 8);
  for (let x = 0; x < L; x++) {
    const n = waist(x, L, wide, 48) + (x < 20 ? 5 * (1 - x / 20) : 0);
    for (let y = 1; y < 6; y++) if (hash2(x, y, 5) > 0.3 + y * 0.1) s.put(x, n * 0.6 - y, 0x161c34);
    for (let y = n + 6; y < wide - n + 9; y++) s.put(x, y, y > wide - n + 6 ? 0x9a6a48 : y > wide - n + 3 ? 0x4a3028 : x % 18 < 5 ? 0xa87c56 : dim(0x5a3c2e, 0.8 + hash2(x >> 2, Math.floor(y / 3), 3) * 0.3));
    for (let y = n * 0.6; y < n + 9; y++) r.put(x, y, y > n + 7 ? 0xb07c54 : wood(0x80503a, x, Math.round(y) + 100, 40));
  }
  return { body: s.outline(), rail: r.outline() };
}

/** A ship that came through a battle: the front mast is gone, and there is a hole in the sail. */
export const hurtMasts = (): ShipPicture => {
  const p = masts(true);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const X = x - p.ox;
    const Y = p.oy - y;
    const i = (y * p.w + x) * 4;
    if (X > 226 && Y > 64 + Math.sin(X * 0.9) * 4) p.px[i + 3] = 0;
    if (Math.hypot((X - 172) / 16, (Y - 158) / 20) < 0.8 + clouds(X * 0.1, Y * 0.1, 3, 2) * 0.5) p.px[i + 3] = 0;
    else if (Math.hypot((X - 172) / 16, (Y - 158) / 20) < 1.1 + clouds(X * 0.1, Y * 0.1, 3, 2) * 0.5 && p.px[i + 3]) for (let c = 0; c < 3; c++) p.px[i + c] = p.px[i + c]! * 0.35;
  }
  return p;
};

export const shipArt = (): { body: ShipPicture; rail: ShipPicture; furled: ShipPicture; set: ShipPicture; oars: ShipPicture[] } => ({ ...hull(), furled: masts(false), set: masts(true), oars: oars() });
export const boatArt = boat;

/** Night water, with a little fire on it. The picture repeats on all sides. */
export function paintSea(bright = false, size = 96): Picture {
  const p = blank(size, size);
  p.glow = new Uint8ClampedArray(p.px.length);
  const T = (Math.PI * 2) / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bend = Math.sin(x * T * 2 + Math.sin(y * T) * 1.2) * 2.4 + Math.sin(x * T * 5 + y * T * 2) * 1.1;
      const wave = Math.sin((y + bend) * T * 9);
      const swell = Math.sin(x * T + y * T * 2) * 0.5 + Math.sin(x * T * 3 - y * T) * 0.3;
      const r = hash2(x >> 2, y, 9);
      if (bright) {
        // Morning: green over sand, white on the crests
        let b = mix(0x2a86b4, 0x4ab8cc, 0.5 + swell * 0.5);
        if (wave > 0.86 && r > 0.3 - swell * 0.2) b = mix(b, 0xeafaff, 0.75);
        else if (wave > 0.6) b = mix(b, 0x7cd4e0, 0.6);
        else if (wave < -0.8) b = dim(b, 0.88);
        dot(p, x, y, b);
        if (wave > 0.9 && r > 0.8) p.glow.set([255, 250, 220, 150], (y * size + x) * 4);
        continue;
      }
      let c = mix(0x18244a, 0x243a66, 0.5 + swell * 0.5);
      if (wave > 0.86 && r > 0.3 - swell * 0.2) c = mix(c, 0x6a8ab8, 0.6 + swell * 0.3);
      else if (wave > 0.6) c = mix(c, 0x34507e, 0.7);
      else if (wave < -0.8) c = dim(c, 0.78);
      dot(p, x, y, c);
      if (wave > 0.9 && r > 0.72) p.glow.set([255, 130, 70, 170], (y * size + x) * 4);
    }
  }
  return p;
}
