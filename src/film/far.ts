import { dim, mix } from '../art/colour';
import type { Bytes } from '../art/defs';
import { clouds } from '../art/noise';
import { blank, dot } from '../art/tiles';
import { hash2 } from '../core/rng';
import type { Crowd } from './crowd';
import type { Sheet } from './sheet';

// What stands at the end of the world: mountains, painted once and set up in rows, one behind the other.

export interface RangeLook {
  /** Rock in light and in shadow, and what lies on top. */
  rock: number;
  shade: number;
  snow: number;
  /** Where the snow begins: 0 is the foot, 1 the highest peak. Above 1 there is none. */
  line: number;
  /** How steep and torn it is. */
  rough: number;
}
/** A chain of mountains with ribs and gullies, lit from the left, and running out into nothing at both ends. */
export function range(w: number, h: number, seed: number, l: RangeLook): Bytes {
  const p = blank(w, h);
  const top = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = x / w;
    // Peaks with straight sides, and smaller ones on their shoulders
    let y = 0;
    for (let k = 0; k < 9; k++) {
      const [at, high, wide] = [(k + 0.2 + hash2(k, seed, 1) * 0.6) / 9, 0.4 + hash2(k, seed, 2) * 0.6, 0.07 + hash2(k, seed, 3) * 0.1];
      y = Math.max(y, high * (1 - (Math.abs(u - at) / wide) ** (1.05 - l.rough * 0.25)));
    }
    y += (clouds(x * 0.035, seed, seed, 4) - 0.5) * 0.34 * l.rough + (hash2(x >> 1, 4, seed) - 0.5) * 0.02;
    top[x] = Math.max(0.03, Math.min(0.97, y * Math.min(1, u * 7, (1 - u) * 7))) * h;
  }
  for (let x = 0; x < w; x++) for (let y = h - Math.ceil(top[x]!); y < h; y++) {
    const deep = y - (h - top[x]!);
    const high = 1 - y / h;
    // Ribs run down from every peak; one side of each is in the sun
    const s = x + deep * (0.42 * Math.sin(x * 0.05 + seed));
    const rib = clouds(s * 0.07, deep * 0.018, seed + 5, 4) - clouds((s + 3) * 0.07, deep * 0.018, seed + 5, 4);
    const slope = (top[Math.min(w - 1, x + 3)]! - top[Math.max(0, x - 3)]!) / 6;
    let v = Math.max(0, Math.min(1, 0.5 + rib * 9 + slope * 0.32));
    v = Math.round(v * 5) / 5;
    let c = mix(l.shade, l.rock, v);
    const n = clouds(x * 0.05, y * 0.09, seed + 9, 3);
    if (high + (n - 0.5) * 0.36 > l.line && !(v < 0.35 && n < 0.56)) c = mix(mix(l.shade, l.snow, 0.52), l.snow, v);
    dot(p, x, y, dim(c, 0.95 + hash2(x, y, seed) * 0.08));
  }
  return p;
}
export function drawRanges(sheet: Sheet, l: RangeLook, n = 3, w = 560, h = 150): void {
  for (let i = 0; i < n; i++) sheet.still(`range/${i}`, range(w, h, i * 31 + 7, l), 1);
}
/** Sets them up in rings around the middle: how far, how large, and how deep they stand in the ground. */
export function setRanges(c: Crowd, sheet: Sheet, rings: readonly { r: number; size: number; y: number; tint: number; from?: number; to?: number; n?: number }[], kinds = 3): void {
  for (const [q, o] of rings.entries()) {
    const [from, to] = [o.from ?? 0, o.to ?? Math.PI * 2];
    const n = o.n ?? Math.ceil(((to - from) * o.r) / (o.size * 560 * 0.62));
    for (let i = 0; i < n; i++) {
      const a = from + ((i + 0.5) / n) * (to - from) + q * 0.2;
      c.put(sheet.get(`range/${(i + q) % kinds}`), Math.cos(a) * o.r, o.y, Math.sin(a) * o.r, { size: o.size * (0.86 + hash2(i, q, 6) * 0.3), tint: o.tint, flip: i % 2 === 1 && q % 2 === 1, lean: -1, shadow: 0 });
    }
  }
}
