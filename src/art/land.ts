import { hash2 } from '../core/rng';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { blank, dot } from './tiles';

/** Soft hills with one random number every few dots, so a large painting is ready in a moment. */
function hills(seed: number, step: number): (x: number, y: number) => number {
  return (x, y) => {
    const fx = x / step;
    const fy = y / step;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const u = (fx - i) ** 2 * (3 - 2 * (fx - i));
    const v = (fy - j) ** 2 * (3 - 2 * (fy - j));
    const a = hash2(i, j, seed) * (1 - u) + hash2(i + 1, j, seed) * u;
    const b = hash2(i, j + 1, seed) * (1 - u) + hash2(i + 1, j + 1, seed) * u;
    return a * (1 - v) + b * v;
  };
}

/** The same country from the sea, at night: low hills, woods, and the fields burning on both sides of the city. `gap` is the middle, where the city stands. */
export function coastland(W: number, gap: readonly [number, number]): Picture & { smoke: number[] } {
  const H = 46;
  const p = blank(W, H);
  p.glow = new Uint8ClampedArray(p.px.length);
  const smoke: number[] = [];
  const back = hills(21, 70);
  const front = hills(22, 38);
  const fine = hills(23, 5);
  const patch = hills(24, 27);
  for (let x = 0; x < W; x++) {
    const near = Math.max(0, Math.min(1, Math.max(gap[0] - x, x - gap[1]) / 40));
    if (near <= 0) continue;
    const far = (10 + back(x, 3) * 22) * near;
    const hill = (4 + front(x, 5) * 13) * near;
    const woods = front(x, 60) > 0.46;
    const burns = patch(x, 90) > 0.47;
    const tree = (hash2(x >> 1, 4, 3) * 3.4 + (x % 3)) * (woods ? 1 : 0.2);
    for (let y = 0; y < H - 1; y++) {
      const Y = H - 1 - y;
      const r = hash2(x, y, 6);
      let c = -1;
      if (y < far + tree * 0.4) c = mix(0x3a1c30, 0x6a2a34, 1 - y / 32);
      if (y < hill + tree) c = woods ? dim(0x24202c, 0.85 + r * 0.4) : dim(0x3c2c2c, 0.85 + r * 0.35);
      if (!woods && y < hill && (y + (x >> 3)) % 4 === 0) c = 0x54382e;
      if (c >= 0) dot(p, x, Y, c);
      // The fire runs along the fields and into the edge of the woods
      const line = hill * 0.62 + Math.sin(x * 0.21) * 1.6 + fine(x, 7) * 3;
      if (burns && near > 0.6 && y > line - 2.4 && y < line + 1.4 + fine(x * 2, 11) * 6) {
        const hot = y < line + 0.6;
        const f = hot ? 0xffd070 : r > 0.5 ? 0xff9a34 : 0xd84a1c;
        dot(p, x, Y, f);
        p.glow.set([f >> 16, (f >> 8) & 255, f & 255, hot ? 230 : 160], (Y * W + x) * 4);
      }
    }
    if (burns && near > 0.6 && x % 23 === 0) smoke.push(x);
  }
  return { ...p, smoke };
}
