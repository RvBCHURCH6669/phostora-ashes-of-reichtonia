import type { Picture } from './bake';
import { hash2 } from '../core/rng';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/** A great billow of dust and stone, in shades of grey so that the game can give it any colour. Light falls on it from above. */
export function billow(seed: number): Picture {
  const [w, h] = [86, 70];
  const p = blank(w, h);
  const lobes = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + hash2(i, seed) * 0.6;
    const far = i === 0 ? 0 : 0.62 + hash2(i, seed, 2) * 0.3;
    return { x: w / 2 + Math.cos(a) * far * 23, y: h / 2 + 3 + Math.sin(a) * far * 17, r: 14 + hash2(i, seed, 3) * 8 };
  });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // The lobe that comes closest to the eye decides how the light falls
    let best = 0;
    let lit = 0;
    for (const o of lobes) {
      const [dx, dy] = [(x - o.x) / o.r, (y - o.y) / o.r];
      const q = 1 - dx * dx - dy * dy;
      if (q <= best) continue;
      best = q;
      lit = 0.66 - dy * 0.34 - dx * 0.12 + Math.sqrt(q) * 0.1;
    }
    if (best <= 0) continue;
    const n = clouds(x * 0.09, y * 0.11, seed * 7 + 3, 3) - 0.5;
    // Its rim comes apart
    if (best < 0.34 && best + n * 0.5 < 0.06 + hash2(x, y, seed) * 0.24) continue;
    const v = Math.max(0.42, Math.min(1, Math.round((lit + n * 0.5) * 7) / 7));
    const g = Math.round(v * 255);
    dot(p, x, y, (g << 16) | (g << 8) | g);
  }
  return p;
}
