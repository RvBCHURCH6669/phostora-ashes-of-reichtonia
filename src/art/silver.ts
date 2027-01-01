import type { Picture } from './bake';
import { mix } from './colour';
import { blank, dot } from './tiles';

/** Polished silver, from the dark in an engraving to the shine on an edge. It is cool all the way through. */
const SILVER = [0x0c1016, 0x1b222d, 0x313b4a, 0x525f73, 0x7f8ea3, 0xb3c0d0, 0xe2ebf4, 0xffffff];
const GLASS = [0x0a1226, 0x10203f, 0x183463, 0x24508f];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

/** One lantern: how it is built, where its flame burns (height of its foot, and how tall it is), and where it hangs. */
export interface Lantern {
  id: string;
  name: string;
  /** Width as a share of the height. */
  wide: number;
  flame: { y: number; tall: number };
  build(s: Smith): void;
}

/**
 * Builds a lantern out of simple forms at any size. All places are shares of its height: y runs from 0 at the top to 1 at
 * the bottom, x from the middle outwards. Everything is the same on both sides; only the light falls from the upper left.
 */
export class Smith {
  readonly picture: Picture;
  constructor(readonly h: number, wide: number) {
    this.picture = blank(Math.round(h * wide), h);
  }
  private get cx(): number {
    return (this.picture.w - 1) / 2;
  }
  /** A line is never thinner than one point. */
  private px(v: number, least = 1): number {
    return Math.max(least, v * this.h);
  }
  private tone(x: number, y: number, v: number): void {
    const n = SILVER.length;
    const i = Math.floor(v * n + BAYER[(x & 3) + ((y & 3) << 2)]! * 0.55);
    dot(this.picture, x, y, SILVER[Math.max(0, Math.min(n - 1, i))]!);
  }
  /** Round metal: a shine left of the middle, and dark toward the right edge. */
  private round(k: number, v: number): number {
    return v + 0.3 * Math.max(0, 1 - Math.abs(k + 0.42) * 2.3) - 0.3 * Math.max(0, k - 0.1) - 0.1 * Math.max(0, -k - 0.72);
  }
  /** A body of turned metal: how wide it is at every height. `grooves` are the heights where a line is cut into it. */
  turned(y0: number, y1: number, width: (k: number) => number, v = 0.5, grooves: readonly number[] = []): void {
    const [a, b] = [Math.round(y0 * this.h), Math.max(Math.round(y0 * this.h) + 1, Math.round(y1 * this.h))];
    for (let y = a; y < b; y++) {
      const k = (y - a + 0.5) / (b - a);
      const half = this.px(width(k), 0.5);
      const cut = grooves.some((g) => Math.abs(y - g * this.h) < 0.5);
      for (let x = Math.ceil(this.cx - half); x <= this.cx + half; x++) {
        const u = (x - this.cx) / half;
        let t = this.round(u, v);
        if (y === a) t += 0.24;
        if (y === b - 1 && b - a > 2) t -= 0.26;
        if (cut) t = u < 0 ? 0.3 : 0.14;
        this.tone(x, y, t);
      }
    }
  }
  /** Glass with the night behind it and the light inside. */
  glass(y0: number, y1: number, width: (k: number) => number): void {
    const [a, b] = [Math.round(y0 * this.h), Math.round(y1 * this.h)];
    for (let y = a; y < b; y++) {
      const k = (y - a + 0.5) / (b - a);
      const half = this.px(width(k));
      for (let x = Math.ceil(this.cx - half); x <= this.cx + half; x++) {
        const u = (x - this.cx) / half;
        const near = Math.max(0, 1 - Math.hypot(u * 0.9, (k - 0.58) * 1.7));
        const i = Math.floor(near * 3.6 + BAYER[(x & 3) + ((y & 3) << 2)]! * 0.9 + 0.35);
        dot(this.picture, x, y, GLASS[Math.max(0, Math.min(3, i))]!, 235);
        // A long reflection down the left side
        if (this.h > 50 && Math.abs(u + 0.66) < 0.07 && k > 0.12 && k < 0.7) dot(this.picture, x, y, 0x5d86c0, 235);
      }
    }
  }
  /** An upright bar that follows the shape of the glass. `at` from -1 to 1 is where it stands on the curve. */
  bar(y0: number, y1: number, width: (k: number) => number, at: number, thick = 0.018): void {
    const [a, b] = [Math.round(y0 * this.h), Math.round(y1 * this.h)];
    const t = Math.round(this.px(thick));
    for (let y = a; y < b; y++) {
      const k = (y - a + 0.5) / (b - a);
      const x = Math.round(this.cx + this.px(width(k)) * at - (t - 1) / 2);
      for (let i = 0; i < t; i++) this.tone(x + i, y, (at < -0.1 ? 0.82 : at > 0.1 ? 0.42 : 0.66) - (t > 1 && i === t - 1 ? 0.3 : 0));
    }
  }
  ring(x0: number, y0: number, r: number, thick = 0.02, v = 0.62, part: (a: number) => boolean = () => true): void {
    const [cx, cy, R, t] = [this.cx + x0 * this.h, y0 * this.h, this.px(r, 1.5), this.px(thick)];
    for (let y = Math.floor(cy - R - t); y <= cy + R + t; y++) for (let x = Math.floor(cx - R - t); x <= cx + R + t; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (Math.abs(d - R) > t / 2 + 0.12) continue;
      const a = Math.atan2(y - cy, x - cx);
      if (part(a)) this.tone(x, y, v - Math.sin(a) * 0.14 - Math.cos(a) * 0.24 + (d < R ? -0.1 : 0.06));
    }
  }
  ball(x0: number, y0: number, r: number, v = 0.55): void {
    const [cx, cy, R] = [this.cx + x0 * this.h, y0 * this.h, this.px(r, 0.8)];
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const [u, w] = [(x - cx) / R, (y - cy) / R];
      if (u * u + w * w <= 1.05) this.tone(x, y, v + 0.42 * Math.max(0, 1 - Math.hypot(u + 0.4, w + 0.4) * 1.3) - 0.3 * Math.max(0, u * 0.6 + w * 0.7));
    }
  }
  /** A thin line from one place to another, the same on both sides. */
  rod(x0: number, y0: number, x1: number, y1: number, thick = 0.02, v = 0.6, both = true): void {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * this.h * 1.5) + 1;
    const t = Math.round(this.px(thick));
    for (const side of both ? [-1, 1] : [1]) for (let i = 0; i <= n; i++) {
      const k = i / n;
      const x = Math.round(this.cx + side * (x0 + (x1 - x0) * k) * this.h - (t - 1) / 2);
      const y = Math.round((y0 + (y1 - y0) * k) * this.h);
      for (let j = 0; j < t; j++) this.tone(x + j, y, v + (side < 0 ? 0.2 : -0.14) - (j ? 0.16 : 0));
    }
  }
  /** A new moon that lies on its back or stands on one side. */
  moon(x0: number, y0: number, r: number, bite: readonly [number, number], v = 0.72): void {
    const [cx, cy, R] = [this.cx + x0 * this.h, y0 * this.h, this.px(r, 2)];
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      if (Math.hypot(x - cx, y - cy) > R + 0.1) continue;
      if (Math.hypot(x - cx - bite[0] * R, y - cy - bite[1] * R) < R * 0.86) continue;
      this.tone(x, y, v - ((x - cx) / R) * 0.26 - ((y - cy) / R) * 0.16);
    }
  }
  /** Small dark marks cut into a band. */
  engrave(y: number, half: number, step: number, tall = 0.012): void {
    if (this.h < 50) return;
    const Y = Math.round(y * this.h);
    const s = Math.max(3, Math.round(step * this.h));
    for (let x = Math.ceil(-half * this.h) + 1; x < half * this.h - 1; x++) for (let j = 0; j < Math.max(1, Math.round(tall * this.h)); j++) if ((Math.abs(x) + j) % s === 0) this.tone(Math.round(this.cx + x), Y + j, 0.12);
  }
  /** A dark line around everything, so that it stands out from any ground. */
  outline(): Picture {
    const { picture: p } = this;
    const out = blank(p.w + 2, p.h + 2);
    const has = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < p.w && y < p.h && p.px[(y * p.w + x) * 4 + 3]! > 0;
    for (let y = -1; y <= p.h; y++) for (let x = -1; x <= p.w; x++) {
      if (has(x, y)) for (let c = 0; c < 4; c++) out.px[((y + 1) * out.w + x + 1) * 4 + c] = p.px[(y * p.w + x) * 4 + c]!;
      else if (has(x - 1, y) || has(x + 1, y) || has(x, y - 1) || has(x, y + 1)) dot(out, x + 1, y + 1, 0x04060a);
    }
    return out;
  }
}

const FIRE = [0x12276e, 0x1f4bb8, 0x3b86f2, 0x7cc4ff, 0xc9ecff, 0xffffff];
export const BLUE_FRAMES = 12;
/** The blue flame: pale in its heart, deep blue at its edge. `k` is how large it burns, from 0 to more than 1. */
export function blueFlame(put: (x: number, y: number, c: number, a: number) => void, cx: number, foot: number, tall: number, f: number, k = 1): void {
  const t = (f / BLUE_FRAMES) * Math.PI * 2;
  const high = tall * k * (1 + Math.sin(t * 2) * 0.05 + Math.sin(t * 3 + 1) * 0.04);
  const wide = tall * 0.235 * k ** 0.7;
  for (let y = 0; y < high; y++) {
    const v = y / high;
    const sway = Math.sin(t + v * 2.6) * v * tall * 0.055 + Math.sin(t * 2 + v * 5) * v * tall * 0.03;
    const half = wide * Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.84) ** 0.62) * (1 - v) ** 0.34;
    for (let x = Math.floor(-half - 1); x <= half + 1; x++) {
      const u = Math.abs(x) / Math.max(0.6, half);
      if (u > 1) continue;
      const heart = (1 - u) * (1 - Math.abs(v - 0.3) * 1.05);
      const c = FIRE[Math.max(0, Math.min(5, Math.floor(heart * 7.4)))]!;
      put(Math.round(cx + x + sway), Math.round(foot - y), c, heart < 0.06 ? 190 : 255);
    }
  }
}
/** A finished picture of a lantern with its flame, lit or dark. */
export function forge(l: Lantern, h: number, f = 0, k = 1): Picture {
  const s = new Smith(h, l.wide);
  l.build(s);
  const p = s.outline();
  if (k > 0) {
    blueFlame((x, y, c, a) => {
      if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
      // Bars stand in front of the flame, and shine in its light
      const i = (y * p.w + x) * 4;
      const under = (p.px[i]! << 16) | (p.px[i + 1]! << 8) | p.px[i + 2]!;
      const metal = p.px[i + 3] === 255;
      dot(p, x, y, metal ? mix(under, c, 0.34) : mix(under, c, a / 255));
    }, (p.w - 1) / 2, l.flame.y * h + 1, l.flame.tall * h, f, k);
    // The metal around it takes on some of the blue
    const [fx, fy] = [(p.w - 1) / 2, (l.flame.y - l.flame.tall * 0.45) * h];
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = (y * p.w + x) * 4;
      if (p.px[i + 3] !== 255) continue;
      const near = Math.max(0, 1 - Math.hypot(x - fx, y - fy) / (h * 0.46)) * 0.3 * Math.min(1, k);
      const c = (p.px[i]! << 16) | (p.px[i + 1]! << 8) | p.px[i + 2]!;
      if (near > 0 && c !== 0x04060a) dot(p, x, y, mix(c, 0x58a8ff, near));
    }
  }
  return p;
}
