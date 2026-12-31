import type { Picture } from './bake';
import { hash2 } from '../core/rng';
import { mix } from './colour';
import { clouds } from './noise';
import { blank, dot } from './tiles';

const smooth = (k: number): number => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};

/**
 * The sky over Midstad on the first quiet morning. The camera of the game looks down, so there is no sky to see: this one
 * hangs above the edge of the picture, and the camera goes up into it.
 */
export function heavenPicture(w: number, h: number): Picture {
  const p = blank(w, h);
  const sun = { x: w * 0.68, y: h * 0.74 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y / h;
    const near = Math.hypot((x - sun.x) / w, ((y - sun.y) / h) * 1.2);
    const warm = Math.exp(-((near / 0.42) ** 2));
    // Deep blue high up, then rose, then gold
    let c = mix(mix(0x26305e, 0x6a6a9a, smooth(k * 1.5)), 0xf0b088, smooth((k - 0.42) * 1.8) * 0.8);
    c = mix(c, 0xffe0a0, warm * 0.72);
    if (Math.hypot(x - sun.x, y - sun.y) < h * 0.05) c = 0xfff6d8;
    // Two layers of clouds, lit from below
    for (const [sx, sy, seed, at, up] of [[0.006, 0.03, 71, 0.53, 5], [0.013, 0.055, 83, 0.6, 3]] as const) {
      const n = clouds(x * sx, y * sy, seed, 4);
      if (n < at) continue;
      const under = clouds(x * sx, (y + up) * sy, seed, 4) < at;
      const lit = mix(0x8a7aa4, 0xffc89a, smooth(k * 1.3) * 0.8 + warm * 0.2);
      c = mix(c, under ? mix(lit, 0xfff0c8, 0.6) : lit, Math.min(0.86, (n - at) * 7));
    }
    // The last stars go out
    if (k < 0.34 && hash2(x, y, 7) > 0.9993) c = mix(c, 0xffffff, 0.8 * (1 - k / 0.34));
    // Mountains, one row behind the other, and the mist that lies between them
    for (const [base, high, f, seed, cold] of [[0.86, 0.2, 0.011, 5, 0x7a7298], [0.92, 0.13, 0.017, 9, 0x544e78], [0.985, 0.1, 0.024, 13, 0x322e52]] as const) {
      const top = h * (base - clouds(x * f, seed, seed * 3, 4) * high);
      if (y > top) c = mix(cold, mix(0xe8a890, cold, 0.45), Math.min(1, (y - top) / (h * 0.09)) * 0.7 + warm * 0.2);
    }
    // Its lower edge comes apart, so that it meets the roofs of the city without a line
    if (y > h - 14 && hash2(x, y, 3) < (y - h + 14) / 14) continue;
    dot(p, x, y, c);
  }
  // Birds
  for (const [bx, by] of [[0.36, 0.5], [0.39, 0.475], [0.42, 0.52], [0.33, 0.53]] as const) {
    const [x, y] = [Math.round(bx * w), Math.round(by * h)];
    for (const [dx, dy] of [[-3, -1], [-2, -2], [-1, -1], [0, 0], [1, -1], [2, -2], [3, -1]] as const) dot(p, x + dx, y + dy, 0x2a2440);
  }
  return p;
}
