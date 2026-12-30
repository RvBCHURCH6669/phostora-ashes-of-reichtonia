import { hash2 } from '../core/rng';
import { dim, mix } from './colour';
import { plaited } from './knot';
import { clouds } from './noise';

// Stone the way it was laid in the Highlands and in the old towns of Scotland and Ireland. Every function answers which
// colour a pixel has: x runs to the right, y upward from the ground.

export type Paint = (x: number, y: number) => number;

/** Field stones of every size, fitted together with a little mortar. */
export function rubble(colour: number, seed: number, cw = 13, ch = 8, mortar = 0.5): Paint {
  return (x, y) => {
    const gx = Math.floor(x / cw);
    const gy = Math.floor(y / ch);
    let d1 = 9;
    let d2 = 9;
    let id = 0;
    let ux = 0;
    let uy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [cx, cy] = [gx + i, gy + j];
      const h = hash2(cx, cy, seed);
      const px = cx + 0.18 + h * 0.64 + (cy & 1) * 0.35;
      const py = cy + 0.24 + ((h * 7.31) % 1) * 0.52;
      const dx = x / cw - px;
      const dy = y / ch - py;
      // Stones lie flat: a step up counts for more than a step along
      const d = dx * dx + dy * dy * 1.25;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = h;
        ux = dx;
        uy = dy;
      } else if (d < d2) d2 = d;
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1);
    const grain = hash2(x | 0, y | 0, seed + 5);
    if (edge < 0.1) return dim(colour, mortar * (0.9 + grain * 0.2));
    const tone = (id * 13.7) % 1;
    const tint = tone > 0.86 ? 0x9a8878 : tone > 0.7 ? 0x7c7a6c : tone < 0.14 ? 0x545868 : colour;
    let k = 0.8 + ((id * 5.3) % 1) * 0.36;
    // Light from the upper left on every single stone
    k += Math.max(-0.17, Math.min(0.17, uy * 0.34 - ux * 0.2));
    if (edge < 0.17) k *= 0.84;
    return dim(mix(colour, tint, 0.5), k * (0.93 + grain * 0.14));
  };
}

/** Flat stones laid dry, course upon course, with black gaps and not a drop of mortar. */
export function drystone(colour: number, seed: number): Paint {
  return (x, y0) => {
    const y = y0 + Math.sin(x * 0.045 + seed) * 1.6 + (clouds(x * 0.03, y0 * 0.03, seed, 2) - 0.5) * 5;
    // Courses of different height
    const band = Math.floor(y / 17);
    let left = y - band * 17;
    let row = 0;
    for (const h of [4, 6, 3, 4]) {
      if (left < h) break;
      left -= h;
      row++;
    }
    const high = [4, 6, 3, 4][row]!;
    const id = band * 4 + row;
    const w = 11 + hash2(id, 3, seed) * 13;
    const X = x + hash2(id, 5, seed) * 40;
    const col = Math.floor(X / w + hash2(id, Math.floor(X / w), seed) * 0.3);
    const ix = X - col * w;
    const r = hash2(col, id, seed + 2);
    const grain = hash2(x | 0, y0 | 0, seed + 7);
    if (left < 0.9 || (ix < 1.3 && r > 0.12)) return dim(colour, 0.26 + grain * 0.12);
    let k = 0.72 + r * 0.42;
    if (left > high - 1.2) k *= 1.2;
    else if (left < 2) k *= 0.84;
    return dim(mix(colour, r > 0.8 ? 0x8a7c6c : 0x50546a, r * 0.34), k * (0.92 + grain * 0.16));
  };
}

/** Squared blocks, dark from two hundred years of chimney smoke. */
export function ashlar(colour: number, seed: number, bw = 13, bh = 7, soot = 0.5): Paint {
  return (x, y) => {
    const row = Math.floor(y / bh);
    const X = x + (row & 1 ? bw * 0.5 : 0) + hash2(row, 1, seed) * 5;
    const col = Math.floor(X / bw);
    const ix = X - col * bw;
    const iy = y - row * bh;
    const r = hash2(col, row, seed);
    const dirt = clouds(x * 0.05, y * 0.024, seed + 3, 3);
    const c = mix(colour, 0x2e2a30, Math.max(0, dirt - (1 - soot) * 0.62) * 1.15);
    if (ix < 1 || iy < 1) return dim(c, 0.62);
    return dim(mix(c, r > 0.8 ? 0xb8a488 : 0x6a6470, r * 0.28), (0.84 + r * 0.24) * (iy > bh - 2 ? 1.1 : 1) * (0.94 + hash2(x | 0, y | 0, seed + 1) * 0.12));
  };
}

/** Slates on a steep roof: thin rows, each a little ragged. `t` counts up the roof, `u` along it. */
export function slate(colour: number, seed: number): (u: number, t: number, lit: number) => number {
  return (u, t, lit) => {
    const row = Math.floor(t / 4);
    const X = u + (row & 1) * 3;
    const col = Math.floor(X / 6);
    const r = hash2(col, row, seed);
    const it = t - row * 4;
    const iu = X - col * 6;
    let k = lit * (0.8 + r * 0.34);
    if (it < 0.9 + r * 0.6) k *= 0.56;
    else if (it > 2.8) k *= 1.14;
    if (iu < 1) k *= 0.76;
    return dim(mix(colour, r > 0.88 ? 0x7a7c5a : r < 0.1 ? 0x8a7a80 : colour, 0.4), k);
  };
}

/** Heather thatch, held down with ropes and stones. */
export function thatch(colour: number, seed: number): (u: number, t: number, lit: number) => number {
  return (u, t, lit) => {
    const lay = clouds(u * 0.5, t * 0.05, seed, 2);
    const rope = Math.abs(((t + Math.sin(u * 0.08) * 1.5) % 17) - 8) < 0.8;
    if (rope) return dim(0xb8a070, lit * 0.8);
    return dim(mix(colour, 0x5a4a34, lay * 0.8), lit * (0.66 + lay * 0.5 + (hash2(u | 0, (t / 3) | 0, seed) - 0.5) * 0.24));
  };
}

/** Turf that grows on a roof. */
export function turf(seed: number): (u: number, t: number, lit: number) => number {
  return (u, t, lit) => {
    const v = clouds(u * 0.12, t * 0.16, seed, 3);
    const blade = hash2(u | 0, (t / 2) | 0, seed + 1);
    const flower = hash2(u | 0, t | 0, seed + 9);
    if (flower > 0.985 && v > 0.4) return 0xa878b8;
    return dim(mix(0x4c6a34, 0x7a7a3c, Math.max(0, v - 0.35) * 1.4), lit * (0.68 + blade * 0.46));
  };
}

/** Moss where the water runs: green at the foot of a wall and under its edge. Returns the stone when there is none. */
export function mossy(paint: Paint, high: number, seed: number, much = 1): Paint {
  return (x, y) => {
    const c = paint(x, y);
    const v = clouds(x * 0.055, y * 0.075, seed + 21, 3);
    // Higher up it is drier
    const low = Math.max(0, 1 - y / 26) - (y > high ? 0.1 : 0);
    const top = y > high ? 0 : Math.max(0, 1 - (high - y) / 13);
    const wet = v + low * 0.32 + top * 0.13 - (hash2(x | 0, y | 0, seed) > 0.6 ? 0.06 : 0);
    if (wet > 0.8 - much * 0.1) return dim(mix(0x5c7038, 0x86924a, hash2(x >> 1, y >> 1, seed + 2)), 0.72 + v * 0.45);
    if (wet > 0.7 - much * 0.08) return mix(c, 0x5a6a3a, 0.42);
    return c;
  };
}

/** A slab with a carved plait in a frame, set into a wall. */
export function carving(w: number, h: number, colour: number, seed: number): Paint {
  return (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return -1;
    const rim = Math.min(x, y, w - 1 - x, h - 1 - y);
    const grain = 0.94 + hash2(x | 0, y | 0, seed) * 0.12;
    if (rim < 1) return dim(colour, 0.46);
    if (rim < 3) return dim(colour, (y > h - 4 || x < 3 ? 1.2 : 0.84) * grain);
    const v = plaited(x - 3, y - (h - 1) / 2 + (h - 6) / 2, h - 6);
    if (v === 0) return dim(colour, 0.5 * grain);
    return dim(colour, (v === 1 ? 0.62 : v === 2 ? 1.02 : 1.26) * grain);
  };
}
