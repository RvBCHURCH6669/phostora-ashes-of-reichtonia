import { flameColour } from '../art/fire';
import type { Bytes } from '../art/defs';
import { clouds } from '../art/noise';
import { blank, dot } from '../art/tiles';
import { hash2 } from '../core/rng';
import type { Puffs } from './crowd';
import type { Reel, Sheet } from './sheet';

// Small pictures that every film needs: flames, smoke, sparks, a round light. And what is made of them.

/** Makes a picture half as large. What is far away does not need more, and the sheet stays small. */
export function halve(p: Bytes): Bytes {
  const [w, h] = [p.w >> 1, p.h >> 1];
  const o = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let [r, g, b, a] = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const i = ((y * 2 + (k >> 1)) * p.w + x * 2 + (k & 1)) * 4;
      if (!p.px[i + 3]) continue;
      r += p.px[i]!;
      g += p.px[i + 1]!;
      b += p.px[i + 2]!;
      a++;
    }
    if (a < 2) continue;
    o.px.set([r / a, g / a, b / a, 255], (y * w + x) * 4);
  }
  return o;
}

export interface Bits {
  flame: Reel;
  smoke: Reel;
  dust: Reel;
  spark: Reel;
  light: Reel;
  drop: Reel;
  rock: Reel;
}
export function drawBits(sheet: Sheet): void {
  const flames = Array.from({ length: 8 }, (_, f) => {
    const p = blank(26, 40);
    for (let y = 0; y < 40; y++) for (let x = 0; x < 26; x++) {
      const c = flameColour((x - 12.5) / 11, (36 - y) / 36, f * 1.7);
      if (c >= 0) dot(p, x, y, c);
    }
    return p;
  });
  sheet.frames('flame', flames, 14);
  // Smoke in lumps, lit from above. Its edge is ragged and not soft, so that it belongs to the rest
  const lump = (seed: number, soft: number): Bytes => {
    const n = 44;
    const p = blank(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [u, v] = [(x - n / 2 + 0.5) / (n / 2), (y - n / 2 + 0.5) / (n / 2)];
      const r = Math.hypot(u, v) + (clouds(x * 0.13, y * 0.13, seed, 3) - 0.5) * 0.85;
      if (r > 0.86) continue;
      const k = 0.72 + (-u * 0.12 - v * 0.26) + (clouds(x * 0.17, y * 0.17, seed + 3, 2) - 0.5) * 0.36;
      const c = Math.max(0, Math.min(255, Math.round(k * 5) * 51));
      const a = Math.min(1, (0.86 - r) * soft);
      dot(p, x, y, (c << 16) | (c << 8) | c, Math.round(Math.ceil(a * 4) * 0.25 * 255));
    }
    return p;
  };
  sheet.frames('smoke', [lump(3, 2.6)], 10);
  sheet.frames('dust', [lump(9, 1.4)], 10);
  const light = blank(48, 48);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const a = Math.max(0, 1 - Math.hypot(x - 23.5, y - 23.5) / 23.5) ** 2;
    if (a > 0.004) dot(light, x, y, 0xffffff, Math.round(a * 255));
  }
  sheet.frames('light', [light], 10);
  const small = (w: number, h: number, paint: (x: number, y: number) => number): Bytes => {
    const p = blank(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = paint(x, y);
      if (c >= 0) dot(p, x, y, c);
    }
    return p;
  };
  sheet.frames('spark', [small(3, 3, () => 0xffffff)], 10);
  sheet.frames('drop', [small(2, 7, () => 0xffffff)], 10);
  sheet.frames('rock', [small(12, 10, (x, y) => (Math.hypot((x - 5.5) / 6, (y - 4.5) / 5) + (hash2(x, y, 4) - 0.5) * 0.3 > 0.95 ? -1 : [0x8a848e, 0x6a646e, 0x4c4852][Math.min(2, Math.max(0, Math.floor((y + x * 0.4) / 5)))]!))], 10);
}
export const bitsOf = (s: Sheet): Bits => ({ flame: s.get('flame'), smoke: s.get('smoke'), dust: s.get('dust'), spark: s.get('spark'), light: s.get('light'), drop: s.get('drop'), rock: s.get('rock') });

/** A fire that burns all the time: flames, the light around them, sparks, and smoke that leans with the wind. */
export function fire(p: Puffs, b: Bits, x: number, y: number, z: number, size: number, o: { smoke?: number; since?: number; until?: number; tint?: number; high?: number; sparks?: number } = {}): void {
  const seed = hash2(Math.round(x * 7), Math.round(z * 7), 5);
  const time = { since: o.since, until: o.until };
  for (let i = 0; i < 2; i++) p.put(b.flame, { ...time, x: x + (i - 0.5) * size * 0.5, y, z: z + 0.05 * i, life: 1, loop: 2, birth: -(seed + i) * 9, from: size * (1.5 + (i ? 0 : 0.4)), to: size * (1.5 + (i ? 0 : 0.4)), add: true, c0: o.tint ?? 0xffffff, a0: 0.95 });
  p.put(b.light, { ...time, x, y: y + size * 0.4, z, life: 1, loop: 2, from: size * 6, to: size * 6, add: true, c0: 0xff7a2a, a0: 0.42 });
  for (let i = 0; i < (o.sparks ?? 1); i++) p.put(b.spark, { ...time, x, y: y + size, z, vx: (seed - 0.5) * 3, vy: 5 * size, vz: 0, life: 2.4, birth: -seed * 9 - i, loop: 1, from: 0.24 * size, to: 0.1, add: true, c0: 0xffc060, a0: 1, c1: 0xff5020, a1: 0.8, wind: 0.8 });
  const n = Math.round((o.smoke ?? 1) * 5);
  for (let i = 0; i < n; i++) p.put(b.smoke, { ...time, x: x + (hash2(i, 3, 8) - 0.5) * size, y: y + size * 1.2, z, vx: 0.4, vy: 3.4 * size ** 0.5, vz: 0, life: (o.high ?? 9), birth: -((i + seed) / n) * (o.high ?? 9), loop: 1, spin: (hash2(i, 5, 8) - 0.5) * 1.2, from: size * 1.6, to: size * 9, c0: 0x6a4a40, a0: 0.62, c1: 0x3a3440, a1: 0.5, wind: 1 });
}
/** Thin smoke from a chimney. */
export function chimney(p: Puffs, b: Bits, x: number, y: number, z: number, size = 1): void {
  const seed = hash2(Math.round(x * 7), Math.round(z * 7), 5);
  for (let i = 0; i < 9; i++) p.put(b.smoke, { x: x + (hash2(i, 9, 4) - 0.5) * 0.5, y, z, vx: 0.2 + hash2(i, 7, 4) * 0.5, vy: 1.6 + hash2(i, 8, 4) * 0.9, life: 8, birth: -((i + seed + hash2(i, 6, 4) * 0.7) / 9) * 8, loop: 1, spin: 0.4 * (seed - 0.5), from: size * 0.8, to: size * 3.6, c0: 0xb8b0bc, a0: 0.6, c1: 0xe0d8dc, a1: 0.4, wind: 0.7 });
}
