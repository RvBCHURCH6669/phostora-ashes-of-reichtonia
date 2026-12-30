import { CanvasSource, Rectangle, Texture } from 'pixi.js';
import type { Bytes } from './defs';

export { glowOf, type Bytes } from './defs';


interface Cut {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The part of a picture that has anything in it. */
function trim(p: Bytes): Cut | null {
  let x0 = p.w;
  let y0 = p.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (p.px[(y * p.w + x) * 4 + 3] === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Packs many small pictures onto one sheet, so the phone can draw them all in one go. */
export function pack(pictures: readonly Bytes[]): Texture[] {
  const cuts = pictures.map(trim);
  const order = pictures.map((_, i) => i).filter((i) => cuts[i]).sort((a, b) => cuts[b]!.h - cuts[a]!.h);
  const area = order.reduce((n, i) => n + (cuts[i]!.w + 2) * (cuts[i]!.h + 2), 0);
  const widest = order.reduce((n, i) => Math.max(n, cuts[i]!.w + 2), 0);
  let width = 128;
  while (width < widest || (width < 2048 && width * width < area * 1.15)) width *= 2;
  const spots: { x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  let row = 0;
  for (const i of order) {
    const c = cuts[i]!;
    if (x + c.w + 2 > width) {
      x = 0;
      y += row;
      row = 0;
    }
    spots[i] = { x: x + 1, y: y + 1 };
    x += c.w + 2;
    row = Math.max(row, c.h + 2);
  }
  const height = Math.max(1, y + row);
  const sheet = new ImageData(width, height);
  for (const i of order) {
    const p = pictures[i]!;
    const c = cuts[i]!;
    const at = spots[i]!;
    for (let yy = 0; yy < c.h; yy++) {
      const from = ((c.y + yy) * p.w + c.x) * 4;
      sheet.data.set(p.px.subarray(from, from + c.w * 4), ((at.y + yy) * width + at.x) * 4);
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.putImageData(sheet, 0, 0);
  const source = new CanvasSource({ resource: canvas, scaleMode: 'nearest' });
  return pictures.map((p, i) => {
    const c = cuts[i];
    if (!c) return Texture.EMPTY;
    const at = spots[i]!;
    return new Texture({
      source,
      frame: new Rectangle(at.x, at.y, c.w, c.h),
      orig: new Rectangle(0, 0, p.w, p.h),
      trim: new Rectangle(c.x, c.y, c.w, c.h),
    });
  });
}

/** Packs as many pictures as there are, on as many sheets as it takes. No sheet is larger than any phone can hold. */
export function packAll(pictures: readonly Bytes[], most = 2048 * 1700): Texture[] {
  const out: Texture[] = [];
  let part: Bytes[] = [];
  let area = 0;
  const flush = (): void => {
    if (part.length) out.push(...pack(part));
    part = [];
    area = 0;
  };
  for (const p of pictures) {
    const a = (p.w + 2) * (p.h + 2);
    if (area + a > most) flush();
    part.push(p);
    area += a;
  }
  flush();
  return out;
}

/** One picture as its own texture. */
export function single(p: Bytes, scaleMode: 'nearest' | 'linear' = 'nearest'): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = p.w;
  canvas.height = p.h;
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.px), p.w, p.h), 0, 0);
  return new Texture({ source: new CanvasSource({ resource: canvas, scaleMode }) });
}
