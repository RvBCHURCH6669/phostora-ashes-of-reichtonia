import type { Bytes } from './defs';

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

/** Many small pictures on one large one. `cells` says for each where it lies, how large it was, and what was cut off around it: x, y, w, h, full w, full h, left, top. An empty picture has a width of 0. */
export interface Sheet {
  w: number;
  h: number;
  px: Uint8ClampedArray;
  cells: number[][];
}
/** Works out a place for every picture and copies them there. It needs nothing of the page, so the background workers can do it. */
export function lay(pictures: readonly Bytes[]): Sheet {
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
  const px = new Uint8ClampedArray(width * height * 4);
  for (const i of order) {
    const p = pictures[i]!;
    const c = cuts[i]!;
    const at = spots[i]!;
    for (let yy = 0; yy < c.h; yy++) {
      const from = ((c.y + yy) * p.w + c.x) * 4;
      px.set(p.px.subarray(from, from + c.w * 4), ((at.y + yy) * width + at.x) * 4);
    }
  }
  return {
    w: width, h: height, px,
    cells: pictures.map((p, i) => {
      const c = cuts[i];
      return c ? [spots[i]!.x, spots[i]!.y, c.w, c.h, p.w, p.h, c.x, c.y] : [0, 0, 0, 0, p.w, p.h, 0, 0];
    }),
  };
}
