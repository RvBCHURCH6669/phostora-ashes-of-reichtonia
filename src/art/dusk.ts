import { clouds } from './noise';
import { mix } from './colour';
import type { Picture } from './bake';
import { flying } from './flags';
import { blank, dot } from './tiles';
import { hash2 } from '../core/rng';

/** The painting behind the title: Tripolis after the fire, from a hill, at dusk. Its size in art pixels, and where the land meets the sky. */
export const DUSK_W = 860;
export const DUSK_H = 420;
export const HORIZON = 214;
/** Where the city burned the longest. The light in the sky sits over it. */
export const HEART = 500;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
const grid = (x: number, y: number): number => BAYER[(x & 3) + ((y & 3) << 2)]!;

/** From the dark overhead down to the last light. Few colours, so that it stays a pixel painting. */
const SKY = [0x0b0f0e, 0x101615, 0x151d1b, 0x1b2522, 0x222d29, 0x2a3630, 0x343f37, 0x3f463a, 0x4f4c38, 0x625035, 0x785431, 0x8f5a2e, 0xa8632c, 0xc07030];
export function duskSky(): Picture {
  const p = blank(DUSK_W, DUSK_H);
  for (let y = 0; y < DUSK_H; y++) {
    for (let x = 0; x < DUSK_W; x++) {
      const up = Math.max(0, (HORIZON - y) / HORIZON);
      const off = Math.abs(x - HEART) / 430;
      // The glow is low and wide, and torn by smoke
      const glow = Math.max(0, 1 - up * (2.5 + off * 2.3)) ** 1.7 * (1 - off * 0.62);
      const veil = clouds(x * 0.0085 + y * 0.004, y * 0.03, 5, 4);
      const bank = clouds(x * 0.02 - y * 0.03, y * 0.055, 41, 3);
      let v = 0.13 + (1 - up) * 0.36 + glow * 0.62 - Math.max(0, veil - 0.47) * (0.95 + glow * 1.3) - Math.max(0, bank - 0.58) * 0.5;
      if (y > HORIZON) v = 0.34 - (y - HORIZON) * 0.002;
      const n = SKY.length;
      dot(p, x, y, SKY[Math.max(0, Math.min(n - 1, Math.floor(v * n + grid(x, y) * 0.9)))]!);
    }
  }
  return p;
}

export interface Ruin {
  picture: Picture;
  fires: { x: number; y: number; size: number }[];
  windows: { x: number; y: number }[];
}

/** Builds a broken city out of a few kinds of ruins. `tones` runs from shadow to the edge that the fire lights. */
class Wreckers {
  readonly out: Ruin = { picture: blank(DUSK_W, DUSK_H), fires: [], windows: [] };
  constructor(private readonly tones: readonly number[], private readonly base: number, private readonly seed: number, private readonly mist: number, private readonly deep: number) {}

  /** `v` from 0 to 1. Everything sinks into the mist further down. */
  put(x: number, y: number, v: number, sharp = false): void {
    const { tones: T } = this;
    const i = Math.max(0, Math.min(T.length - 1, Math.floor(v * T.length + (sharp ? 0 : grid(x, y) * 0.8))));
    const sink = Math.max(0, Math.min(1, (y - this.base + this.deep) / this.deep));
    dot(this.out.picture, x, y, sink * 0.92 > 0.5 + grid(x, y) ? this.mist : T[i]!);
  }
  clear(x: number, y: number): void {
    const { px, w, h } = this.out.picture;
    if (x >= 0 && y >= 0 && x < w && y < h) px[(y * w + x) * 4 + 3] = 0;
  }
  /** A body of masonry with a torn top. The side toward the fire has a thin warm edge. */
  block(x: number, w: number, top: number, torn: number, v = 0.3): void {
    const lit = x + w / 2 < HEART ? 1 : -1;
    for (let i = 0; i < w; i++) {
      const X = x + i;
      const bite = Math.floor((clouds(X * 0.17, this.seed, this.seed, 2) * 1.5 + hash2(X >> 2, this.seed, 4) * 0.9 - 0.7) * torn);
      const t = top + Math.max(0, bite);
      for (let y = t; y < this.base; y++) {
        const edge = lit > 0 ? w - 1 - i : i;
        let k = v + (hash2(X >> 2, (y + ((X >> 2) % 2) * 2) >> 1, 7) - 0.5) * 0.12;
        // The light comes from the heart of the fire and grows weaker on the way
        const far = Math.max(0, 1 - Math.abs(X - HEART) / 430);
        if (edge < 1) k = 0.55 + far * 0.4;
        else if (edge < 3) k += 0.14 * far;
        if (y === t) k = Math.max(k, 0.5 + far * 0.34);
        this.put(X, y, k, edge < 1 || y === t);
      }
    }
  }
  tower(x: number, w: number, h: number, torn: number): void {
    const top = this.base - h;
    this.block(x, w, top, torn);
    for (let y = top + 9 + torn; y < this.base - 12; y += 11) if (hash2(x, y, 3) > 0.45) for (let j = 0; j < 4; j++) this.hole(x + (w >> 1) - 1 + Math.round(hash2(x, y, 8) * 2 - 1), y + j);
  }
  hole(x: number, y: number): void {
    dot(this.out.picture, x, y, this.tones[0]!);
    dot(this.out.picture, x + 1, y, this.tones[0]!);
  }
  /** A dome with a part of its shell gone: the ribs stand against the sky. */
  dome(cx: number, r: number, drum: number): void {
    const foot = this.base - drum;
    this.block(cx - r - 2, r * 2 + 4, foot, 2);
    for (let x = -r; x <= r; x++) {
      const tall = Math.sqrt(1 - (x / r) ** 2) * r * 1.02;
      for (let y = 0; y < tall; y++) {
        const gone = clouds((cx + x) * 0.09, y * 0.1, this.seed + 3, 2) > 0.56 && x * (cx < HEART ? -1 : 1) < r * 0.5 && y > r * 0.16;
        const rib = Math.abs(Math.round(x / Math.max(0.25, Math.sqrt(1 - (y / (r * 1.03)) ** 2)))) % Math.max(5, Math.round(r / 3.4)) === 0;
        if (gone && !rib) continue;
        const side = (x / r) * (cx < HEART ? 1 : -1);
        this.put(cx + x, foot - 1 - y, 0.26 + side * 0.18 + (tall - y < 1.3 ? 0.36 : 0));
      }
    }
  }
  /** What is left of a temple: columns, and a piece of the roof on them. */
  temple(x: number, n: number, h: number, step = 8): void {
    const top = this.base - h;
    for (let i = 0; i < n; i++) {
      const broken = hash2(i, x, this.seed) > 0.62;
      this.block(x + i * step, 4, top + (broken ? Math.round(h * (0.25 + hash2(i, x, 9) * 0.5)) : 0), broken ? 2 : 0, 0.34);
    }
    const whole = Math.ceil(n * 0.6);
    for (let i = -2; i < whole * step - 2; i++) for (let y = -6; y < 0; y++) if (i < whole * step - 6 - y || hash2(i, y, 5) > 0.5) this.put(x + i, top + y, y === -6 ? 0.72 : 0.36);
    const half = (whole * step) / 2;
    for (let i = -2; i < half + 6; i++) {
      const high = Math.round((1 - Math.abs(i - half + 2) / half) * 11);
      for (let y = 0; y < high; y++) if (hash2(i >> 1, y >> 1, this.seed) > 0.12) this.put(x + i, top - 7 - y, y === high - 1 ? 0.7 : 0.3);
    }
  }
  /** Arches that once carried water. Two of them still do not know that there is none. */
  arches(x: number, n: number, h: number, w = 22): void {
    const top = this.base - h;
    for (let i = 0; i < n; i++) {
      const fallen = i === 2 || i === n - 1;
      const X = x + i * w;
      for (let a = 0; a < w; a++) {
        const in2 = Math.abs(a - w / 2);
        const arch = top + 9 + (1 - Math.sqrt(Math.max(0, 1 - (in2 / (w / 2 - 3)) ** 2))) * 10;
        for (let y = top; y < this.base; y++) {
          if (in2 < w / 2 - 3 && y > arch) continue;
          if (fallen && y < top + 20 + Math.floor(clouds((X + a) * 0.2, 3, this.seed) * 16)) continue;
          this.put(X + a, y, y === top ? 0.68 : 0.28 + (a > w - 3 ? 0.14 : 0));
        }
      }
    }
  }
  house(x: number, w: number, h: number, roof: boolean): void {
    const top = this.base - h;
    this.block(x, w, top, roof ? 1 : 7, 0.24);
    if (!roof) {
      // Rafters without a roof
      for (let i = 1; i < w; i += 5) for (let k = 0; k < 7; k++) if (hash2(i, x, 2) > 0.3) this.put(x + i + (k >> 1), top + 3 - k, 0.2);
      return;
    }
    for (let y = 0; y < 8; y++) for (let i = -1 + y; i < w + 1 - y; i++) this.put(x + i, top - y, y === 7 || i === -1 + y ? 0.56 : 0.2);
  }
  light(x: number, y: number): void {
    this.out.windows.push({ x, y });
  }
  fire(x: number, y: number, size: number): void {
    this.out.fires.push({ x, y, size });
  }
}

/** Far away, over the water: towers and a dome, hardly darker than the air. */
export function farRuin(): Ruin {
  const m = new Wreckers([0x1f2825, 0x273029, 0x31392f, 0x4a4630, 0x7e5730], HORIZON + 12, 11, 0x38423a, 12);
  for (let i = 0; i < 46; i++) {
    const x = 20 + i * 18 + Math.round(hash2(i, 1, 2) * 10);
    const near = Math.max(0, 1 - Math.abs(x - HEART) / 360);
    const h = 9 + Math.round((hash2(i, 2, 2) * 15 + near * 15) * (0.5 + near));
    if (hash2(i, 3, 2) > 0.68) m.tower(x, 7 + Math.round(hash2(i, 5, 2) * 4), h + 14, 6);
    else m.house(x, 13 + Math.round(hash2(i, 4, 2) * 8), h, hash2(i, 6, 2) > 0.5);
  }
  m.dome(420, 21, 24);
  m.tower(330, 9, 58, 9);
  m.tower(468, 8, 44, 7);
  m.tower(622, 9, 50, 8);
  m.tower(254, 8, 40, 8);
  for (const [x, y, s] of [[452, HORIZON - 3, 0.44], [500, HORIZON, 0.5], [352, HORIZON - 2, 0.36], [614, HORIZON - 1, 0.36], [292, HORIZON, 0.3], [206, HORIZON, 0.3]] as const) m.fire(x, y, s);
  return m.out;
}
/** The near half of the city: everything that has a name in the story, and nothing that still has a roof. */
export function nearRuin(): Ruin {
  const m = new Wreckers([0x0c1110, 0x121917, 0x1a221e, 0x242b24, 0x3a3626, 0x8a5226], HORIZON + 62, 23, 0x2b352f, 30);
  for (let i = 0; i < 40; i++) {
    const x = 10 + i * 21 + Math.round(hash2(i, 1, 6) * 12);
    const h = 26 + Math.round(hash2(i, 2, 6) * 20 + Math.max(0, 1 - Math.abs(x - 300) / 300) * 12);
    if (x > 226 && x < 330) continue;
    m.house(x, 17 + Math.round(hash2(i, 4, 6) * 12), x > 490 && x < 610 ? Math.round(h * 0.62) : h, hash2(i, 5, 6) > 0.66);
  }
  m.arches(20, 9, 74);
  m.temple(226, 9, 66, 12);
  m.tower(350, 17, 104, 16);
  m.dome(424, 30, 50);
  m.tower(474, 12, 70, 14);
  m.temple(632, 7, 56, 11);
  m.tower(716, 15, 92, 13);
  m.tower(742, 12, 70, 12);
  for (const [x, y, s] of [[388, HORIZON + 28, 0.85], [494, HORIZON + 24, 0.7], [306, HORIZON + 40, 0.6], [212, HORIZON + 42, 0.5], [650, HORIZON + 34, 0.55], [122, HORIZON + 44, 0.45]] as const) m.fire(x, y, s);
  for (let i = 0; i < 15; i++) m.light(70 + Math.round(hash2(i, 1, 31) * 690), HORIZON + 16 + Math.round(hash2(i, 2, 31) * 26));
  return m.out;
}

/** The crest of the hill, seen from right behind it. */
export const crest = (x: number): number => Math.round(326 - 92 / (1 + Math.exp(-(x - 474) / 52)) + Math.max(0, x - 640) * 0.13 + Math.sin(x * 0.021) * 4 + (clouds(x * 0.05, 1, 8, 3) - 0.5) * 9);
/** The hill where we stand: nearly black, with a thin light along the top, stones, and grass that has survived. */
export function hill(): Picture {
  const p = blank(DUSK_W, DUSK_H);
  const T = [0x050807, 0x080c0b, 0x0c1210, 0x121a16, 0x1a231d, 0x2c3226, 0x574326];
  for (let x = 0; x < DUSK_W; x++) {
    const top = crest(x);
    for (let y = top; y < DUSK_H; y++) {
      const d = y - top;
      const rough = clouds(x * 0.06, y * 0.13, 3, 3);
      let v = Math.max(0, 0.5 - d * 0.0085) * (0.5 + rough * 0.8);
      if (d < 1) v = 0.9 - Math.abs(x - HEART) * 0.0013;
      else if (d < 3) v += 0.1;
      if (rough > 0.64 && d > 5) v += 0.1;
      dot(p, x, y, T[Math.max(0, Math.min(6, Math.floor(v * 7 + grid(x, y) * 0.8)))]!);
    }
    // Dry grass along the edge
    if (hash2(x, 1, 12) > 0.36) {
      const tall = 2 + Math.floor(hash2(x, 2, 12) ** 2 * 7);
      for (let k = 1; k <= tall; k++) dot(p, x + Math.round(k * (hash2(x, 3, 12) - 0.3) * 0.5), top - k, k === tall ? 0x40392a : 0x0d1311);
    }
  }
  // Stones, and a cart wheel that nobody came back for
  for (const [sx, r] of [[392, 7], [420, 4], [655, 9], [690, 5], [742, 6]] as const) for (let y = -r; y <= 2; y++) for (let x = -r - 2; x <= r + 2; x++) if ((x / (r + 2)) ** 2 + (y / r) ** 2 < 1 - hash2(x, y, 3) * 0.16) dot(p, sx + x, crest(sx) + 2 + y, y < -r + 2 ? 0x4c412c : x < -1 ? 0x1c241e : 0x0c1210);
  const [wx, wy, wr] = [334, crest(334) - 5, 9];
  for (let a = 0; a < 160; a++) {
    const t = (a / 160) * Math.PI * 2;
    if (t > 4.1 && t < 4.9) continue;
    for (const r of [wr, wr - 1]) dot(p, Math.round(wx + Math.cos(t) * r), Math.round(wy + Math.sin(t) * r * 0.94), t > 3.3 && r === wr ? 0x58432a : 0x141a16);
  }
  for (let s = 0; s < 6; s++) if (s !== 4) for (let r = 0; r < wr; r++) dot(p, Math.round(wx + Math.cos(s * 1.047 + 0.3) * r), Math.round(wy + Math.sin(s * 1.047 + 0.3) * r * 0.94), 0x111713);
  return p;
}

export const CLOTH_FRAMES = 12;
/** The flag of Reichtonia on a pole that leans, as much of it as the war has left. */
export function tornFlag(f: number): Picture {
  const p = flying(f / CLOTH_FRAMES, 'crimson');
  const out = blank(p.w, p.h + 16);
  let first = p.w;
  for (let i = 0; i < p.w * p.h; i++) if (p.px[i * 4 + 3]) first = Math.min(first, i % p.w);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = (y * p.w + x) * 4;
    if (!p.px[i + 3]) continue;
    const u = (x - first) / (p.w - first);
    const c = (p.px[i]! << 16) | (p.px[i + 1]! << 8) | p.px[i + 2]!;
    if (u > 0.1) {
      const end = 0.58 + clouds(y * 0.16, 4, 7, 2) * 0.62 - (y % 9 < 3 ? 0.13 : 0);
      if (u > end) continue;
      // Holes with burnt edges
      const hole = clouds(x * 0.15, y * 0.17, 29, 2);
      if (hole > 0.66) continue;
      if (hole > 0.62 || u > end - 0.05) {
        dot(out, x, y, 0x1a1210);
        continue;
      }
    }
    dot(out, x, y, mix(c, 0x161d1a, 0.4));
  }
  // The pole, down into the ground
  for (let y = 2; y < p.h + 16; y++) {
    dot(out, first, y, 0x6e4c2c);
    dot(out, first + 1, y, 0x1c1712);
  }
  return out;
}

/** A bank of mist, with no edges anywhere: it is made of loose points that grow fewer. */
export function bank(): Picture {
  const p = blank(160, 44);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const d = Math.hypot((x - 79.5) / 80, (y - 21.5) / 22);
    const a = Math.max(0, 1 - d) ** 1.4 * (0.72 + clouds(x * 0.05, y * 0.12, 6, 2) * 0.5);
    const step = Math.floor(a * 9 + grid(x, y) * 0.9) / 9;
    if (step > 0) dot(p, x, y, 0xffffff, Math.round(Math.min(1, step) * 255));
  }
  return p;
}

export const CLOAK_FRAMES = 8;
/** Somebody in a long cloak, seen from behind, who looks at all of it. */
export function watcher(f: number): Picture {
  const p = blank(26, 32);
  const t = (f / CLOAK_FRAMES) * Math.PI * 2;
  for (let y = 0; y < 30; y++) {
    const k = y / 29;
    const blow = k ** 1.8 * (3.4 + Math.sin(t - k * 3) * 1.7);
    // Head, shoulders, and the cloak that the wind pulls to the right
    const half = y < 7 ? [1.6, 2.3, 2.6, 2.6, 2.4, 2, 1.7][y]! : y < 10 ? 2.8 + (y - 7) * 0.9 : 4.4 + (k - 0.33) * 1.6;
    const [l, r] = [11 - half, 11 + half + (y > 9 ? blow : 0)];
    for (let x = Math.ceil(l); x <= r; x++) {
      if (y > 26 && Math.sin(x * 1.7 + t) > 0.35) continue;
      const fold = Math.sin(x * 1.1 + k * 2.4 - t * 0.5) > 0.62;
      const c = x <= l + 1 ? 0x7a5330 : y < 7 ? 0x141917 : fold ? 0x1d2522 : 0x0e1413;
      dot(p, x, y, c);
    }
  }
  // Boots, and a sword at the side
  for (const x of [9, 12]) for (let y = 29; y < 32; y++) dot(p, x, y, 0x0a0e0d), dot(p, x + 1, y, 0x0a0e0d);
  for (let k = 0; k < 9; k++) dot(p, 6 - (k >> 2), 17 + k, k < 2 ? 0xa88a5a : 0x39413c);
  return p;
}
