import { hash2 } from '../core/rng';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/** The last ship out of Tripolis, in three layers: hull and deck, masts and sails, and the rail in front of everybody on board. */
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

function hull(): { body: ShipPicture; rail: ShipPicture } {
  const L = SHIP.length * 16;
  const wide = Math.round(SHIP.wide * 12) + 13;
  const bow = 236;
  const castle = 74;
  const deck = (x: number): number => 26 + 11 * Math.max(0, (x - bow) / (L - bow)) ** 2 + (x < castle ? 16 : 0);
  const s = new Sheet(L + 76, wide + 92, 8, 14);
  const r = new Sheet(L + 76, wide + 92, 8, 14);
  for (let x = 0; x < L; x++) {
    const n = waist(x, L, wide, bow);
    const d = deck(x);
    const turn = Math.max(0, (x - bow) / (L - bow));
    // Under water: a dim reflection
    for (let y = 1; y < 12; y++) if (hash2(x >> 1, y, 5) > 0.25 + y * 0.06) s.put(x, n * 0.6 - y, mix(0x141a34, 0x2a1c2c, hash2(x >> 2, y, 3)));
    // The far rail stands behind everybody
    for (let y = 0; y < 10; y++) if (y > 7 || x % 9 < 2) s.put(x, wide - n + d + y, y > 7 ? (y > 8 ? 0x9a6a48 : 0x6a4432) : 0x4a3028);
    // The deck
    for (let y = n + d; y < wide - n + d; y++) {
      const v = y - d;
      const c = wood(0x9c7250, x, Math.round(v) + 200, 52);
      s.put(x, y, v > wide - n - 5 ? dim(c, 0.6) : x < castle ? dim(c, 1.08) : x < castle + 8 ? dim(c, 0.55) : c);
    }
    // The side of the hull
    const low = n * 0.6;
    const top = n + d;
    for (let y = low; y < top; y++) {
      const k = (y - low) / (top - low);
      let c = wood(0x7a4c36, x, Math.round(y - low) + 100, 66);
      if (top - y < 7) c = top - y < 2 ? 0xe0b860 : top - y > 6 ? 0x14224a : dim(0x2c56b0, 0.86 + hash2(x >> 3, 2, 4) * 0.2);
      else if (k > 0.52 && k < 0.6) c = dim(0xa06c46, 0.95);
      else if (y - low < 3) c = 0x3a4a3a;
      s.put(x, y, dim(c, (0.6 + 0.5 * k) * (1 - turn * 0.25)));
    }
    // The near rail
    for (let y = -1; y < 10; y++) if (y > 7 || x % 9 < 3) r.put(x, n + d + y, y > 7 ? (y > 8 ? 0xb07c54 : 0x7a5038) : x % 9 === 0 ? 0x7a5038 : 0x4a3028);
  }
  // The step down from the high deck, with its rail
  for (let y = 0; y < wide - 4; y++) for (let k = 0; k < 3; k++) s.put(castle + k, 26 + 16 + y - (k > 0 ? 3 : 0), k === 0 ? 0xb07c54 : 0x3a2420);
  // Windows of the cabin, warm from inside
  for (const x of [14, 31, 48]) for (let y = 0; y < 9; y++) for (let i = 0; i < 9; i++) {
    const rim = i === 0 || y === 0 || i === 8 || y === 8 || i === 4;
    const c = rim ? 0xc89a50 : y > 4 ? 0xffd88a : 0xff9a3c;
    s.put(x + i, 19 + y, c);
    if (!rim) s.shine(x + i, 19 + y, c, 190);
  }
  // Hatches, a coil of rope, chests
  for (const [x, y, w, h] of [[176, 44, 30, 15], [96, 62, 14, 9], [268, 52, 12, 8]] as const) for (let j = 0; j < h + 5; j++) for (let i = 0; i < w; i++) s.put(x + i, y + j, j < 5 ? 0x4a3028 : i % 6 === 0 || (j - 5) % 5 === 0 ? 0x3a2622 : 0x7a563e);
  // Bowsprit
  const tip = waist(L - 1, L, wide, bow) + deck(L - 1);
  s.line(L - 26, tip - 2, L + 52, tip + 34, 0x8a5c3e, 4);
  s.line(L - 26, tip - 3, L + 52, tip + 33, 0x4a3028, 1);
  // The lantern on the stern
  s.line(5, 42 + wide * 0.5, 5, 42 + wide * 0.5 + 26, 0x3a2a30, 2);
  for (let y = 0; y < 8; y++) for (let x = -3; x < 5; x++) {
    const rim = x === -3 || x === 4 || y === 0 || y === 7;
    s.put(5 + x, 42 + wide * 0.5 + 26 + y, rim ? 0x5a4a3a : 0xffe08a);
    if (!rim) s.shine(5 + x, 42 + wide * 0.5 + 26 + y, 0xffc860);
  }
  return { body: s.outline(), rail: r.outline() };
}

/** Two masts. Before the ship leaves, the sails are rolled up. */
function masts(set: boolean): ShipPicture {
  const L = SHIP.length * 16;
  const s = new Sheet(L + 76, 262, 8, 14);
  const foot = 26 + 24;
  for (const [mx, high, half, drop, up] of [[136, 176, 50, 86, 72], [238, 154, 41, 74, 62]] as const) {
    // Ropes
    for (const dx of [-44, -30, 30, 44]) s.line(mx + dx, foot - 18, mx, foot + high - 14, 0x2a2028);
    for (let y = 0; y < high; y++) for (let k = -3; k <= 2; k++) s.put(mx + k, foot + y, dim(0x8a5e40, [0.6, 0.95, 1.2, 1, 0.8, 0.6][k + 3]! * (y % 30 < 2 ? 0.7 : 1)));
    // The yard
    const top = foot + high - 22;
    for (let x = -half - 5; x <= half + 5; x++) for (let y = 0; y < 4; y++) s.put(mx + x, top + y, dim(0x7a5038, y > 2 ? 1.25 : 0.8));
    if (!set) {
      for (let x = -half; x <= half; x++) {
        const fat = 6 + Math.sin(x * 0.42) * 1.6;
        for (let y = 0; y < fat; y++) s.put(mx + x, top - 1 - y, x % 14 === 0 ? 0xd8c8a0 : dim(0x3a68c4, 0.62 + (1 - y / fat) * 0.5));
      }
    } else {
      for (let y = 0; y < drop; y++) {
        const k = y / drop;
        const w = half - 2 + Math.sin(k * Math.PI) * 5 - k * 1.5;
        for (let x = -w; x <= w; x++) {
          const u = x / w;
          const sag = Math.round((1 - u * u) * -5 * k + (y > drop - 3 ? 0 : 0));
          const seam = Math.abs(((x + 100) % 17) - 8) < 0.6;
          const light = 0.72 + 0.36 * Math.sin(k * Math.PI * 0.95) * (1 - Math.abs(u + 0.25) * 0.55) + (k > 0.94 ? -0.18 : 0);
          // A white crescent, the sign of Aeriador
          const cx = x;
          const cy = y - drop * 0.48;
          const R = half * 0.42;
          const moon = Math.hypot(cx, cy) < R && Math.hypot(cx - R * 0.42, cy - R * 0.12) > R * 0.82;
          s.put(mx + x, top - 1 - y + sag, dim(moon ? 0xe8eefc : 0x2f62c8, light * (seam ? 0.86 : 1)));
        }
      }
      // Sheets
      s.line(mx - half + 2, top - drop, mx - half - 8, up, 0x2a2028);
      s.line(mx + half - 2, top - drop, mx + half + 8, up, 0x2a2028);
    }
    // A pennant
    for (let x = 0; x < 20; x++) for (let y = 0; y < 7 - x * 0.3; y++) s.put(mx + 2 + x, foot + high - 3 - y + Math.round(Math.sin(x * 0.5) * 1.4), y < 1 ? 0xe8eefc : 0x2f62c8);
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
    if (X > 184 && Y > 96 + Math.sin(X * 0.9) * 4) p.px[i + 3] = 0;
    if (Math.hypot((X - 150) / 15, (Y - 160) / 19) < 0.8 + clouds(X * 0.1, Y * 0.1, 3, 2) * 0.5) p.px[i + 3] = 0;
    else if (Math.hypot((X - 150) / 15, (Y - 160) / 19) < 1.1 + clouds(X * 0.1, Y * 0.1, 3, 2) * 0.5 && p.px[i + 3]) for (let c = 0; c < 3; c++) p.px[i + c] = p.px[i + c]! * 0.35;
  }
  return p;
};

export const shipArt = (): { body: ShipPicture; rail: ShipPicture; furled: ShipPicture; set: ShipPicture } => ({ ...hull(), furled: masts(false), set: masts(true) });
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
