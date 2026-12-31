import type { Bytes } from '../art/defs';

/** One moving picture on the sheet: `n` frames in a row, how large they are in metres, and how much of them lies below the feet. */
export interface Reel {
  u: number;
  v: number;
  du: number;
  dv: number;
  n: number;
  w: number;
  h: number;
  foot: number;
}
/** A strip of pictures, as the painters deliver it. `ox` and `oy` say where the feet are in each frame. */
export interface Strip {
  w: number;
  h: number;
  n: number;
  px: Uint8ClampedArray;
  glow: Uint8ClampedArray | null;
  ox: number;
  oy: number;
  /** Pixels for a metre. */
  ppm: number;
}
interface Item {
  id: string;
  s: Strip;
  x: number;
  y: number;
}
const GAP = 4;

/** Everything flat that a film shows, on one large sheet, so that all of it can be drawn in one go. */
export class Sheet {
  private readonly items: Item[] = [];
  private readonly reels = new Map<string, Reel>();
  width = 2048;
  height = 0;

  add(id: string, s: Strip): void {
    this.items.push({ id, s, x: 0, y: 0 });
  }
  /** A single picture. The spot it stands on is the middle of its lower edge, if nothing else is said. */
  still(id: string, p: Bytes, ppm: number, ox = p.w / 2, oy = p.h, glow: Uint8ClampedArray | null = null): void {
    this.add(id, { w: p.w, h: p.h, n: 1, px: p.px, glow, ox, oy, ppm });
  }
  /** Several pictures of the same size, one after the other. */
  frames(id: string, list: readonly Bytes[], ppm: number, ox = list[0]!.w / 2, oy = list[0]!.h): void {
    const { w, h } = list[0]!;
    const px = new Uint8ClampedArray(w * list.length * h * 4);
    for (const [i, p] of list.entries()) for (let y = 0; y < h; y++) px.set(p.px.subarray(y * w * 4, (y + 1) * w * 4), (y * w * list.length + i * w) * 4);
    this.add(id, { w, h, n: list.length, px, glow: null, ox, oy, ppm });
  }
  has(id: string): boolean {
    return this.reels.has(id) || this.items.some((i) => i.id === id);
  }
  get(id: string): Reel {
    const r = this.reels.get(id);
    if (!r) throw new Error(`The film has no picture called "${id}".`);
    return r;
  }

  /** Finds a place for everything. */
  finish(most = 4096): { w: number; h: number; colour: Uint8Array; shine: Uint8Array } {
    const list = this.items.sort((a, b) => b.s.h - a.s.h);
    const widest = list.reduce((m, i) => Math.max(m, i.s.w * i.s.n + GAP * 2), 0);
    const area = list.reduce((m, i) => m + (i.s.w * i.s.n + GAP) * (i.s.h + GAP), 0);
    this.width = widest > 2048 || area > 2048 * 3600 ? 4096 : 2048;
    if (widest > this.width) throw new Error('A strip of the film is too wide for its sheet.');
    let [x, y, row] = [GAP, GAP, 0];
    for (const i of list) {
      const w = i.s.w * i.s.n;
      if (x + w + GAP > this.width) {
        x = GAP;
        y += row + GAP;
        row = 0;
      }
      [i.x, i.y] = [x, y];
      x += w + GAP;
      row = Math.max(row, i.s.h);
    }
    this.height = Math.min(most, Math.ceil((y + row + GAP) / 8) * 8);
    if (y + row > most) throw new Error(`The film's sheet is full: ${this.width} x ${y + row}.`);
    const [W, H] = [this.width, this.height];
    const colour = new Uint8Array(W * H * 4);
    const shine = new Uint8Array(W * H);
    for (const { id, s, x: X, y: Y } of list) {
      const wide = s.w * s.n;
      for (let j = 0; j < s.h; j++) {
        const from = j * wide * 4;
        const to = ((Y + j) * W + X) * 4;
        for (let i = 0; i < wide; i++) {
          const [a, b] = [from + i * 4, to + i * 4];
          const al = s.px[a + 3]!;
          if (!al) continue;
          // Colours are kept multiplied, so that small copies of the sheet have clean edges
          const k = al / 255;
          colour[b] = s.px[a]! * k;
          colour[b + 1] = s.px[a + 1]! * k;
          colour[b + 2] = s.px[a + 2]! * k;
          colour[b + 3] = al;
          if (s.glow) shine[(Y + j) * W + X + i] = s.glow[a + 3]!;
        }
      }
      this.reels.set(id, { u: X / W, v: Y / H, du: s.w / W, dv: s.h / H, n: s.n, w: s.w / s.ppm, h: s.h / s.ppm, foot: (s.h - s.oy) / s.ppm });
      void s.ox;
    }
    this.items.length = 0;
    return { w: W, h: H, colour, shine };
  }
}
