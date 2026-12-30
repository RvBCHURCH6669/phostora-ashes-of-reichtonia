import { hash2 } from '../core/rng';

const h3 = (x: number, y: number, z: number, s: number): number => hash2(x + z * 57, y - z * 113, s);
const ease = (t: number): number => t * t * (3 - 2 * t);

/** Smooth random hills, 0 to 1. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = ease(x - xi);
  const v = ease(y - yi);
  const w = ease(z - zi);
  const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
  const layer = (k: number): number =>
    lerp(lerp(h3(xi, yi, zi + k, seed), h3(xi + 1, yi, zi + k, seed), u), lerp(h3(xi, yi + 1, zi + k, seed), h3(xi + 1, yi + 1, zi + k, seed), u), v);
  return lerp(layer(0), layer(1), w);
}

/** Smooth hills in two directions, layered for detail. */
export function clouds(x: number, y: number, seed = 0, layers = 3): number {
  let sum = 0;
  let size = 0.5;
  let total = 0;
  for (let i = 0; i < layers; i++) {
    sum += noise3(x, y, 0, seed + i * 17) * size;
    total += size;
    size /= 2;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / total;
}

/** Distance to the nearest crack between random plates. 0 is right on a crack. */
export function cracks(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let a = 9;
  let b = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i;
      const cy = yi + j;
      const d = Math.hypot(cx + hash2(cx, cy, seed) - x, cy + hash2(cx, cy, seed + 9) - y);
      if (d < a) {
        b = a;
        a = d;
      } else if (d < b) b = d;
    }
  }
  return b - a;
}
