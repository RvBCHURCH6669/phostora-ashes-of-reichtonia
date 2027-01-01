import { CanvasSource, Rectangle, Texture } from 'pixi.js';
import type { Bytes } from './defs';
import { lay, type Sheet } from './sheet';

export { glowOf, type Bytes } from './defs';


/** Hands a finished sheet to the graphics card, and returns every picture on it. */
export function unfold(s: Sheet): Texture[] {
  const canvas = document.createElement('canvas');
  canvas.width = s.w;
  canvas.height = s.h;
  canvas.getContext('2d')!.putImageData(new ImageData(s.px as Uint8ClampedArray<ArrayBuffer>, s.w, s.h), 0, 0);
  const source = new CanvasSource({ resource: canvas, scaleMode: 'nearest' });
  return s.cells.map(([x, y, w, h, fw, fh, left, top]) => (w ? new Texture({ source, frame: new Rectangle(x, y, w, h), orig: new Rectangle(0, 0, fw, fh), trim: new Rectangle(left, top, w, h) }) : Texture.EMPTY));
}
/** Packs many small pictures onto one sheet, so the phone can draw them all in one go. */
export const pack = (pictures: readonly Bytes[]): Texture[] => unfold(lay(pictures));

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
