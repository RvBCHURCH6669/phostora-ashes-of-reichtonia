import land from '../../data/worldland.json';
import { hash2 } from '../core/rng';
import type { GameMap, Cell } from '../world/map';
import { dim, mix } from './colour';
import { clouds } from './noise';

// Maps drawn by hand on old paper: one of the whole world, and one of any area of the game. They are painted once into
// a canvas and only moved about after that.

const PAPER = 0xe2cb98;
const INK = 0x4a2e1c;

interface Sheet {
  canvas: HTMLCanvasElement;
  /** How many pixels one square of the world, or one metre of an area, has. */
  k: number;
}
class Brush {
  readonly d: ImageData;
  constructor(readonly w: number, readonly h: number) {
    this.d = new ImageData(w, h);
  }
  put(x: number, y: number, c: number, a = 1): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const { data } = this.d;
    if (a >= 1 || !data[i + 3]) {
      data[i] = c >> 16;
      data[i + 1] = (c >> 8) & 255;
      data[i + 2] = c & 255;
      data[i + 3] = a >= 1 ? 255 : Math.round(255 * a);
      return;
    }
    data[i] = data[i]! + ((c >> 16) - data[i]!) * a;
    data[i + 1] = data[i + 1]! + (((c >> 8) & 255) - data[i + 1]!) * a;
    data[i + 2] = data[i + 2]! + ((c & 255) - data[i + 2]!) * a;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number, a = 1): void {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) this.put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c, a);
  }
  done(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    canvas.getContext('2d')!.putImageData(this.d, 0, 0);
    return canvas;
  }
}
const paper = (x: number, y: number): number => {
  const v = clouds(x * 0.012, y * 0.014, 5, 3);
  const spot = clouds(x * 0.03 + 9, y * 0.03, 8, 2);
  return dim(mix(PAPER, spot > 0.66 ? 0xb88a50 : 0xf0dcae, spot > 0.66 ? (spot - 0.66) * 1.6 : v * 0.5), 0.94 + hash2(x, y, 3) * 0.08);
};

/** Blank old paper that repeats without a seam. */
let blankPaper: HTMLCanvasElement | null = null;
export function paperTile(): HTMLCanvasElement {
  if (blankPaper) return blankPaper;
  const n = 256;
  const b = new Brush(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [u, v] = [x / n, y / n];
    const at = (dx: number, dy: number): number => clouds((x - dx) * 0.03 + 40, (y - dy) * 0.03, 5, 3);
    const s = (at(0, 0) * (1 - u) + at(n, 0) * u) * (1 - v) + (at(0, n) * (1 - u) + at(n, n) * u) * v;
    b.put(x, y, dim(mix(PAPER, s > 0.5 ? 0xc49c62 : 0xecd6a6, Math.abs(s - 0.5) * 0.7), 0.93 + hash2(x, y, 3) * 0.07));
  }
  return (blankPaper = b.done());
}

// ---- The world ----

export const WORLD_W = land.w;
export const WORLD_H = land.h;
const ROWS: readonly string[] = land.rows.map((r) => r.replace(/(\d+)(\D)/g, (_, n: string, c: string) => c.repeat(Number(n))));
export const landAt = (x: number, y: number): string => ROWS[Math.floor(y)]?.[Math.floor(x)] ?? '.';
const WASH: Record<string, number> = { n: 0xf6f0e4, m: 0xc8bca6, r: 0xd49a68, d: 0xf0c458, s: 0xf0d8a0, f: 0x8f9a5c, g: 0xb8b06c, p: 0xdcc080 };

let world: Sheet | null = null;
/** The whole world, painted once. */
export function worldSheet(): Sheet {
  if (world) return world;
  const k = 5;
  const [w, h] = [WORLD_W * k, WORLD_H * k];
  const b = new Brush(w, h);
  // A coast is never a row of squares: every point looks a little to the side
  const kind = (x: number, y: number): string => landAt(x / k + (clouds(x * 0.09, y * 0.09, 3, 2) - 0.5) * 2.2, y / k + (clouds(x * 0.09 + 50, y * 0.09, 4, 2) - 0.5) * 2.2);
  const at: string[] = new Array<string>(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) at[y * w + x] = kind(x, y);
  // How far it is to the nearest land, for the lines sailors draw along a coast
  const far = new Float32Array(w * h).fill(99);
  for (let i = 0; i < w * h; i++) if (at[i] !== '.') far[i] = 0;
  const pass = (from: number, to: number, step: number): void => {
    for (let i = from; i !== to; i += step) {
      const x = i % w;
      const s = step;
      let v = far[i]!;
      if (i - s * w >= 0 && i - s * w < w * h) v = Math.min(v, far[i - s * w]! + 1);
      if (x - s >= 0 && x - s < w) v = Math.min(v, far[i - s]! + 1);
      far[i] = v;
    }
  };
  pass(0, w * h, 1);
  pass(w * h - 1, -1, -1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at[y * w + x]!;
    const p = paper(x, y);
    if (c === '.') {
      const d = far[y * w + x]! + (hash2(x >> 1, y >> 1, 9) - 0.5) * 1.2;
      let v = mix(p, 0x5f8a94, 0.42 - Math.min(0.2, d * 0.006) + clouds(x * 0.02, y * 0.03, 12, 2) * 0.16);
      if (Math.abs(d - 5) < 0.55 || Math.abs(d - 10) < 0.45 || Math.abs(d - 16) < 0.35) v = mix(v, 0x2c5866, d < 7 ? 0.5 : d < 12 ? 0.34 : 0.22);
      b.put(x, y, v);
      continue;
    }
    let v = mix(p, WASH[c] ?? WASH.p!, 0.62 + (clouds(x * 0.05, y * 0.05, 14, 2) - 0.5) * 0.3);
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at[(y + dy!) * w + x + dx!] === '.');
    if (edge) v = INK;
    b.put(x, y, v);
  }
  // Mountains, trees and dunes, from far to near
  const mountain = (x: number, y: number, s: number, snow: boolean): void => {
    for (let j = 0; j < s; j++) for (let i = -j; i <= j; i++) {
      const X = x + Math.round(i * 0.9);
      const Y = y - s + j;
      const rim = Math.abs(i) >= j - 0.5 || j === s - 1;
      b.put(X, Y, rim && j < s - 1 ? INK : i > 0 ? (snow && j < s * 0.4 ? 0xc8c0b8 : 0x9a7a58) : snow && j < s * 0.5 ? 0xfaf6ec : 0xe6cc9c, rim ? 0.9 : 0.85);
    }
  };
  for (let y = 4; y < h - 4; y += 6) for (let x = 4; x < w - 4; x += 7) {
    const X = x + Math.round((hash2(x, y, 1) - 0.5) * 6);
    const Y = y + Math.round((hash2(x, y, 2) - 0.5) * 5);
    const c = at[Y * w + X] ?? '.';
    const r = hash2(x, y, 4);
    if ((c === 'm' || c === 'r') && r < 0.62) mountain(X, Y, 6 + Math.floor(hash2(x, y, 5) * 6), c === 'm');
    else if (c === 'f' && r < 0.7) {
      for (let j = -3; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j * 0.7 < 6) b.put(X + i, Y + j, i + j < -1 ? 0x7a8a4c : i + j > 1 ? 0x43502c : 0x5e6c3a, 0.9);
      b.line(X, Y + 3, X, Y + 5, INK, 0.7);
    } else if (c === 'g' && r < 0.24) for (let j = -2; j <= 1; j++) for (let i = -1; i <= 1; i++) b.put(X + i, Y + j, i + j < 0 ? 0x8a8a4c : 0x5e6034, 0.8);
    else if ((c === 'd' || c === 's') && r < 0.3) for (let i = -4; i <= 4; i++) b.put(X + i, Y - Math.round(Math.cos(i * 0.36) * 2), 0x9a6a24, 0.6);
    else if (c === '.' && r < 0.035) for (let i = -4; i <= 4; i++) b.put(X + i, Y - Math.round(Math.abs(Math.sin(i * 0.8)) * 1.6), 0x2c5866, 0.6);
  }
  return (world = { canvas: b.done(), k });
}

// ---- An area ----

/** Colours of the ground on an area map, and how dark they are drawn on the small map. */
export const GROUND: Partial<Record<Cell, number>> = {
  floor: 0xd8c096, brick: 0xc09070, wall: 0x6a4c38, lava: 0xe06a34, grass: 0xc0b878, road: 0xecd8a8, water: 0x7aa2a8, thicket: 0x8a9458, straw: 0xd8bc7c, carpet: 0xb8605a, bars: 0x8a7a6a, gate: 0xc08a3c, paving: 0xe0ccA0, cobble: 0xd6c094,
  planks: 0xb88a5c, fence: 0x9a8a74, sea: 0x6a96a2, building: 0xa86a48, shallow: 0x94b8b4, sand: 0xecd8a0, snow: 0xf4eee0, field: 0xc8a064, rock: 0xa89a88, abyss: 0x6a6670, rampart: 0x8a6e54,
};
const BLUE: readonly Cell[] = ['water', 'sea', 'shallow'];
const HARD: readonly Cell[] = ['wall', 'building', 'rampart', 'abyss'];

const sheets = new WeakMap<GameMap, Sheet>();
/** Sheets somebody is still painting. */
const begun = new WeakMap<GameMap, Generator<void, Sheet>>();
/** The map of one area, finished. If it is not, the rest is painted now, and that takes a moment. */
export function areaSheet(map: GameMap): Sheet {
  return areaSheetSoon(map, Infinity)!;
}
/** Paints on for so many milliseconds. Returns null as long as it is not finished: a large city has a million dots. */
export function areaSheetSoon(map: GameMap, ms: number): Sheet | null {
  const known = sheets.get(map);
  if (known) return known;
  let g = begun.get(map);
  if (!g) begun.set(map, (g = paintSheet(map)));
  const end = performance.now() + ms;
  do {
    const r = g.next();
    if (!r.done) continue;
    begun.delete(map);
    sheets.set(map, r.value);
    return r.value;
  } while (performance.now() < end);
  return null;
}
/** Noise that changes slowly is only asked for every fourth dot. */
function* slowly(w: number, h: number, f: (x: number, y: number) => number): Generator<void, (x: number, y: number) => number> {
  const gw = (w >> 2) + 2;
  const gh = (h >> 2) + 2;
  const g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) g[j * gw + i] = f(i * 4, j * 4);
    if (j % 6 === 5) yield;
  }
  return (x, y) => {
    const i = (y >> 2) * gw + (x >> 2);
    const [u, v] = [(x & 3) / 4, (y & 3) / 4];
    return (g[i]! * (1 - u) + g[i + 1]! * u) * (1 - v) + (g[i + gw]! * (1 - u) + g[i + gw + 1]! * u) * v;
  };
}
/** Roads, houses, walls, rivers and trees, drawn in ink and washed with a little colour. It rests after every few lines. */
function* paintSheet(map: GameMap): Generator<void, Sheet> {
  const k = map.w * map.h > 30000 ? 4 : map.w * map.h > 6000 ? 6 : 10;
  const [w, h] = [map.w * k, map.h * k];
  const b = new Brush(w, h);
  const wild = !!map.data.grow;
  // Outdoors every line is drawn by hand; walls and floors stay straight
  const sway = wild ? 0.7 : 0.18;
  const at: Cell[] = new Array<Cell>(w * h);
  // In the middle of a meadow there is nothing to sway: only squares beside another kind are looked at twice
  const plain = (cx: number, cy: number, c: Cell): boolean => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && map.cell(cx + i + 0.5, cy + j + 0.5) !== c) return false;
    return true;
  };
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const own = map.cell(cx + 0.5, cy + 0.5);
      const same = HARD.includes(own) || plain(cx, cy, own);
      for (let y = cy * k; y < (cy + 1) * k; y++) for (let x = cx * k; x < (cx + 1) * k; x++) {
        const [mx, my] = [x / k, y / k];
        at[y * w + x] = same ? own : map.cell(mx + (clouds(mx * 0.9, my * 0.9, 3, 2) - 0.5) * 2 * sway, my + (clouds(mx * 0.9 + 30, my * 0.9, 4, 2) - 0.5) * 2 * sway);
      }
    }
    yield;
  }
  const fibre = yield* slowly(w, h, (x, y) => clouds(x * 0.012, y * 0.014, 5, 3));
  const stain = yield* slowly(w, h, (x, y) => clouds(x * 0.03 + 9, y * 0.03, 8, 2));
  const wash = yield* slowly(w, h, (x, y) => clouds(x * 0.06, y * 0.06, 6, 2));
  const wave = yield* slowly(w, h, (x, y) => clouds(x * 0.05, y * 0.05, 7, 2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!x && y % 3 === 0) yield;
    const c = at[y * w + x]!;
    if (c === 'void') continue;
    const spot = stain(x, y);
    const p = dim(mix(PAPER, spot > 0.66 ? 0xb88a50 : 0xf0dcae, spot > 0.66 ? (spot - 0.66) * 1.6 : fibre(x, y) * 0.5), 0.94 + hash2(x, y, 3) * 0.08);
    let v = mix(p, GROUND[c] ?? 0xd8c096, 0.72 + (wash(x, y) - 0.5) * 0.24);
    const right = at[y * w + x + 1] ?? c;
    const below = at[(y + 1) * w + x] ?? c;
    const blue = BLUE.includes(c);
    const hard = HARD.includes(c);
    if ((blue !== BLUE.includes(right) && right !== 'planks') || (blue !== BLUE.includes(below) && below !== 'planks')) v = 0x2c5058;
    else if (hard !== HARD.includes(right) || hard !== HARD.includes(below)) v = INK;
    else if ((c === 'road') !== (right === 'road') || (c === 'road') !== (below === 'road')) v = mix(v, INK, wild ? 0.5 : 0.24);
    else if ((c === 'field') !== (right === 'field') || (c === 'field') !== (below === 'field')) v = mix(v, INK, 0.5);
    else if (c === 'field' && y % (k + 1) === 0) v = mix(v, 0x7a5030, 0.5);
    else if (blue && Math.abs(Math.sin(y * 0.9 + wave(x, y) * 9)) > 0.97 && hash2(x >> 3, y, 2) > 0.4) v = mix(v, 0x2c5058, 0.5);
    else if (c === 'planks' && x % 3 === 0) v = mix(v, INK, 0.4);
    b.put(x, y, v);
  }
  // Trees and stones
  const trees = map.data.objects.filter((o) => o.type === 'tree' || o.type === 'rock' || o.type === 'bush').sort((p, q) => p.y - q.y);
  const s = k / 4;
  for (const [i, o] of trees.entries()) {
    if (i % 60 === 59) yield;
    const [X, Y] = [Math.round(o.x * k), Math.round(o.y * k)];
    if (o.type !== 'tree') {
      b.put(X, Y, INK, 0.5);
      b.put(X + 1, Y, INK, 0.35);
      continue;
    }
    if (o.kind === 'charred') {
      b.line(X, Y, X, Y - 4 * s, INK, 0.8);
      b.line(X, Y - 2 * s, X + 2 * s, Y - 4 * s, INK, 0.7);
      continue;
    }
    const tint = { rose: 0xb8708c, crimson: 0xb8603c, amber: 0xc88a3c, pine: 0x4c6a4c }[String(o.kind)] ?? 0x6c7c40;
    const r = 2.4 * s;
    for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) {
      const d = Math.hypot(i, j);
      if (d <= r + 0.7) b.put(Math.round(X + i), Math.round(Y - 2 * s + j), d > r - 0.4 ? dim(tint, 0.5) : i + j < 0 ? mix(tint, 0xf0dca0, 0.3) : tint, 0.92);
    }
  }
  // Houses: a roof with a ridge, as somebody sees it from a hill
  for (const [i, o] of [...map.data.objects].filter((q) => q.type === 'building' || q.type === 'tower').sort((p, q) => p.y - q.y).entries()) {
    if (i % 8 === 7) yield;
    const [ow, od] = [Number(o.w), o.type === 'tower' ? Number(o.w) : Number(o.d)];
    const [x0, y1] = [Math.round(o.x * k), Math.round(o.y * k)];
    const [bw, bd] = [Math.round(ow * k), Math.round(od * k)];
    const great = ow * od > 60;
    const roof = Number(o.burn ?? 0) >= 2 ? 0x6a5a50 : ({ temple: 0xe0c890, kirk: 0x9aa0a4, cathedral: 0x9aa0a4, castle: 0x9a94a0, tower: 0xb0a490 }[String(o.type === 'tower' ? 'tower' : o.style)] ?? [0xb8603c, 0xa8543c, 0xc07848, 0x9a6a54][Math.floor(hash2(x0, y1, 3) * 4)]!);
    for (let y = 0; y < bd; y++) for (let x = 0; x < bw; x++) {
      const rim = x === 0 || y === 0 || x === bw - 1 || y === bd - 1;
      const ridge = bw >= bd ? y === bd >> 1 : x === bw >> 1;
      const lit = bw >= bd ? y < bd >> 1 : x < bw >> 1;
      b.put(x0 + x, y1 - bd + y, rim ? INK : ridge ? dim(roof, 0.55) : dim(roof, (lit ? 1.14 : 0.86) * ((bw >= bd ? x : y) % 3 === 0 ? 0.93 : 1)));
    }
    if (great) b.line(x0 + 1, y1, x0 + bw, y1, INK, 0.5);
  }
  return { canvas: b.done(), k };
}
