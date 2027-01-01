import { glowing, mat, turnAxes, type Axes, type Material, type Picture, type Shape, type V3 } from './bake';
import { dim, mix } from './colour';
import { clouds, noise3 } from './noise';
import { blank, dot } from './tiles';
import { hash2 } from '../core/rng';

/** What stands in the houses of ordinary people. Sizes in metres; y points toward us, z up. */

const grain = (colour: number, seed = 3): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 4, v * 16, w * 16, seed) - 0.5) * 0.42 });
const oak = grain(0x7a5034);
const dark = grain(0x4a3024, 8);
const pale = grain(0xa67c50, 5);
const iron = mat(0x4a4e58, { shine: 0.6 });
const clay = (c: number): Material => mat(c, { shine: 0.25, pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 2) - 0.5) * 0.25 });
const cloth = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 5, v * 7, w * 7, 6) - 0.5) * 0.4 });
const stone = mat(0x7c7a78, { pattern: (u, v, w) => (noise3(u * 5, v * 5, w * 5, 9) - 0.5) * 0.55 });
const box = (c: V3, r: V3, m: Material, part: number, axes?: Axes): Shape => ({ k: 'box', c, r, m, part, axes });
const leg = (x: number, y: number, h: number, part: number, m = dark): Shape => box([x, y, h / 2], [0.05, 0.05, h / 2], m, part);

/** A bed with a straw sack, a pillow and a quilt that somebody's grandmother has sewn. */
export function bed(quilt: number, patch: number): Shape[] {
  const s: Shape[] = [box([0, 0, 0.3], [0.56, 0.98, 0.08], oak, 1), box([0, -0.98, 0.56], [0.58, 0.05, 0.5], dark, 2), box([0, 1.0, 0.36], [0.58, 0.05, 0.3], dark, 2)];
  for (const x of [-0.5, 0.5]) for (const y of [-0.9, 0.92]) s.push(leg(x, y, 0.3, 3));
  s.push({ k: 'egg', c: [0, 0.06, 0.42], r: [0.53, 0.94, 0.15], m: cloth(0xe4d9ba), part: 4 }, { k: 'egg', c: [0, 0.3, 0.5], r: [0.6, 0.74, 0.17], m: cloth(quilt), part: 5 }, box([0, 0.34, 0.36], [0.6, 0.66, 0.13], cloth(quilt), 5), { k: 'egg', c: [0, -0.64, 0.56], r: [0.38, 0.22, 0.13], m: cloth(0xfbf3de), part: 6 });
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if ((i + j) % 2 === 0) s.push({ k: 'dab', c: [-0.3 + i * 0.3, 0.06 + j * 0.3, 0.66 - Math.abs(i - 1) * 0.04], r: 0.12, m: cloth(patch) });
  return s;
}
export function cradle(): Shape[] {
  return [box([0, 0, 0.3], [0.34, 0.2, 0.14], pale, 1), { k: 'tube', a: [-0.34, 0, 0.06], b: [-0.34, 0, 0.1], ra: 0.24, rb: 0.2, m: dark, part: 2 }, { k: 'tube', a: [0.34, 0, 0.06], b: [0.34, 0, 0.1], ra: 0.24, rb: 0.2, m: dark, part: 2 }, { k: 'egg', c: [0.05, 0, 0.44], r: [0.26, 0.16, 0.07], m: cloth(0xa8b8c8), part: 3 }, { k: 'egg', c: [-0.24, 0, 0.5], r: [0.08, 0.08, 0.06], m: cloth(0xe8dcc8), part: 4 }, box([-0.36, 0, 0.56], [0.03, 0.19, 0.18], oak, 5)];
}
/** A hearth against the wall: stones, a beam, a chimney breast, a pot on a chain. The fire in it is a real one. */
export function hearth(): Shape[] {
  const s: Shape[] = [box([0, -0.12, 0.12], [1.06, 0.44, 0.12], stone, 1)];
  for (const x of [-0.86, 0.86]) s.push(box([x, -0.24, 0.72], [0.22, 0.3, 0.6], stone, 2));
  s.push(box([0, -0.3, 1.46], [1.12, 0.32, 0.12], oak, 3), box([0, -0.4, 2.2], [0.8, 0.22, 0.66], stone, 4), box([0, -0.48, 0.74], [0.66, 0.06, 0.6], mat(0x15100e), 5));
  s.push({ k: 'tube', a: [0, -0.16, 1.34], b: [0, -0.16, 0.98], ra: 0.014, rb: 0.014, m: iron, part: 6 }, { k: 'egg', c: [0, -0.14, 0.84], r: [0.2, 0.2, 0.16], m: iron, part: 7 });
  for (const [x, a] of [[-0.24, 0.3], [0.2, -0.3], [0, 0.05]] as const) s.push({ k: 'tube', a: [x - 0.24, -0.1 + a * 0.3, 0.3], b: [x + 0.24, -0.1 - a * 0.3, 0.3], ra: 0.06, rb: 0.055, m: dark, part: 8 });
  for (const [x, c] of [[-0.8, 0xb0a890], [-0.5, 0x6a8a9a], [0.62, 0xa85a3a], [0.84, 0xc8b070]] as const) s.push({ k: 'egg', c: [x, -0.18, 1.68], r: [0.08, 0.08, 0.1], m: clay(c), part: 9 });
  return s;
}
/** What is on the table: 0 bread and cheese, 1 a stew, 2 apples, 3 nothing but a cup. */
export function table(food: number): Shape[] {
  const s: Shape[] = [box([0, 0, 0.72], [0.78, 0.5, 0.05], oak, 1), box([0, 0.46, 0.64], [0.72, 0.03, 0.05], dark, 2)];
  for (const x of [-0.66, 0.66]) for (const y of [-0.38, 0.4]) s.push(leg(x, y, 0.7, 3));
  const cup = (x: number, y: number): Shape => ({ k: 'tube', a: [x, y, 0.77], b: [x, y, 0.91], ra: 0.055, rb: 0.06, m: clay(0x8a6a4a), part: 4 });
  s.push(cup(-0.5, 0.16), cup(0.52, -0.1));
  const plate = (x: number, y: number): Shape => ({ k: 'drum', c: [x, y, 0.78], r: 0.16, h: 0.014, m: clay(0xb8a888), part: 5 });
  if (food === 0) s.push(plate(0, 0.05), { k: 'egg', c: [-0.08, 0.02, 0.86], r: [0.2, 0.12, 0.09], m: mat(0xb07a3a), part: 6 }, box([0.26, 0.14, 0.82], [0.1, 0.07, 0.05], mat(0xe0c060), 7));
  if (food === 1) s.push({ k: 'egg', c: [0, 0, 0.86], r: [0.2, 0.2, 0.12], m: iron, part: 6 }, { k: 'drum', c: [0, 0, 0.94], r: 0.16, h: 0.012, m: mat(0x8a4a22), part: 7 }, plate(-0.3, 0.26), plate(0.34, 0.24));
  if (food === 2) s.push({ k: 'egg', c: [0, 0, 0.82], r: [0.24, 0.2, 0.07], m: pale, part: 6 }, ...[[-0.1, 0.02, 0xa8342c], [0.06, -0.05, 0xc8803a], [0.02, 0.09, 0x8a9a3a], [-0.02, -0.08, 0xa8342c]].map(([x, y, c]): Shape => ({ k: 'egg', c: [x!, y!, 0.9], r: [0.07, 0.07, 0.07], m: mat(c!, { shine: 0.5 }), part: 7 })));
  return s;
}
export function chair(): Shape[] {
  return [box([0, 0, 0.42], [0.2, 0.19, 0.03], oak, 1), box([0, -0.19, 0.78], [0.2, 0.025, 0.1], oak, 2), ...[-0.16, 0.16].map((x) => box([x, -0.19, 0.44], [0.025, 0.025, 0.44], dark, 3)), ...[-0.16, 0.16].map((x) => leg(x, 0.15, 0.4, 4))];
}
/** Plates on show above, drawers below. */
export function dresser(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.44], [0.66, 0.26, 0.44], oak, 1), box([0, 0.02, 0.9], [0.7, 0.3, 0.035], dark, 2), box([0, -0.18, 1.44], [0.64, 0.05, 0.5], dark, 3), box([0, -0.04, 1.34], [0.64, 0.14, 0.025], oak, 4), box([0, -0.04, 1.78], [0.66, 0.16, 0.03], oak, 4)];
  for (const x of [-0.32, 0.32]) s.push(box([x, 0.27, 0.46], [0.28, 0.015, 0.3], pale, 5), { k: 'egg', c: [x * 0.4, 0.3, 0.48], r: [0.03, 0.03, 0.03], m: iron, part: 6 });
  for (let i = 0; i < 4; i++) s.push({ k: 'drum', c: [-0.45 + i * 0.3, -0.1, 1.14], r: 0.12, h: 0.02, axes: turnAxes((p: V3): V3 => [p[0], -p[2], p[1]]), m: clay([0xc8bca0, 0x6a8a9a, 0xb07a5a, 0xc8bca0][i]!), part: 7 }, { k: 'tube', a: [-0.45 + i * 0.3, -0.02, 1.37], b: [-0.45 + i * 0.3, -0.02, 1.5], ra: 0.05, rb: 0.055, m: clay([0x8a6a4a, 0xa89a7a][i % 2]!), part: 8 });
  return s;
}
export function cupboard(): Shape[] {
  return [box([0, 0, 0.9], [0.52, 0.28, 0.88], oak, 1), box([0, 0, 1.82], [0.58, 0.32, 0.05], dark, 2), ...[-0.25, 0.25].map((x) => box([x, 0.29, 0.92], [0.22, 0.015, 0.74], pale, 3)), ...[-0.05, 0.05].map((x): Shape => ({ k: 'egg', c: [x, 0.32, 0.94], r: [0.025, 0.025, 0.04], m: iron, part: 4 })), box([0, 0.02, 0.05], [0.54, 0.3, 0.05], dark, 5)];
}
/** A loom with half a blanket on it. */
export function loom(): Shape[] {
  const s: Shape[] = [...[-0.62, 0.62].map((x) => box([x, 0, 0.86], [0.05, 0.07, 0.86], dark, 1)), box([0, 0, 1.66], [0.7, 0.06, 0.06], oak, 2), box([0, 0.02, 0.5], [0.66, 0.06, 0.05], oak, 2)];
  for (let i = 0; i < 11; i++) s.push({ k: 'tube', a: [-0.5 + i * 0.1, 0.04, 0.5], b: [-0.5 + i * 0.1, 0.04, 1.62], ra: 0.012, rb: 0.012, m: cloth(0xd8ccb0), part: 3 });
  for (const [z, c] of [[1.5, 0x7a3a34], [1.36, 0xb89a5a], [1.22, 0x4a5a4a], [1.08, 0x7a3a34]] as const) s.push(box([0, 0.06, z], [0.52, 0.02, 0.07], cloth(c), 4));
  return s;
}
export function wheel(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.44], [0.44, 0.14, 0.04], oak, 1), leg(-0.36, -0.08, 0.42, 2), leg(-0.36, 0.1, 0.42, 2), leg(0.36, 0, 0.42, 2)];
  for (let i = 0; i < 20; i++) {
    const [a, b] = [(i / 20) * 6.2832, ((i + 1) / 20) * 6.2832];
    s.push({ k: 'tube', a: [-0.1 + Math.cos(a) * 0.4, 0, 0.92 + Math.sin(a) * 0.4], b: [-0.1 + Math.cos(b) * 0.4, 0, 0.92 + Math.sin(b) * 0.4], ra: 0.03, rb: 0.03, m: dark, part: 3 });
  }
  for (let i = 0; i < 4; i++) s.push({ k: 'tube', a: [-0.1 + Math.cos(i * 0.785) * 0.38, 0, 0.92 + Math.sin(i * 0.785) * 0.38], b: [-0.1 - Math.cos(i * 0.785) * 0.38, 0, 0.92 - Math.sin(i * 0.785) * 0.38], ra: 0.014, rb: 0.014, m: pale, part: 4 });
  s.push({ k: 'egg', c: [0.38, 0, 0.66], r: [0.09, 0.09, 0.14], m: cloth(0xe4dcc8), part: 5 });
  return s;
}
/** A kitchen board with a knife, turnips and a row of pots. */
export function counter(): Shape[] {
  const s: Shape[] = [box([0, 0, 0.42], [0.96, 0.3, 0.42], oak, 1), box([0, 0.02, 0.87], [1.02, 0.36, 0.045], pale, 2)];
  for (const x of [-0.62, 0, 0.62]) s.push(box([x, 0.31, 0.44], [0.28, 0.015, 0.3], dark, 3));
  for (const [x, y, c, r] of [[-0.78, -0.1, 0x8a5a3a, 0.14], [-0.5, -0.14, 0x6a6e78, 0.1], [0.78, -0.08, 0xa89a7a, 0.13]] as const) s.push({ k: 'egg', c: [x, y, 0.92 + r], r: [r, r, r * 1.1], m: clay(c), part: 4 });
  s.push(box([0.16, 0.06, 0.93], [0.26, 0.16, 0.015], dark, 5), ...[[0.04, 0.04], [0.18, 0.1], [0.3, 0.02]].map(([x, y]): Shape => ({ k: 'egg', c: [x!, y!, 0.99], r: [0.07, 0.07, 0.06], m: mat(0xe0c8d0), part: 6 })), box([-0.2, 0.12, 0.93], [0.12, 0.02, 0.01], mat(0xc0c8d4, { shine: 0.9 }), 7));
  return s;
}
export function oven(): Shape[] {
  return [{ k: 'drum', c: [0, -0.06, 0.34], r: 0.6, h: 0.34, m: stone, part: 1 }, { k: 'egg', c: [0, -0.1, 0.72], r: [0.6, 0.56, 0.5], m: clay(0x9a7a62), part: 2 }, box([0, 0.46, 0.66], [0.22, 0.06, 0.2], stone, 3), box([0, 0.5, 0.64], [0.15, 0.05, 0.14], glowing(0xe8682c), 4), { k: 'tube', a: [0, -0.3, 1.1], b: [0, -0.3, 1.9], ra: 0.15, rb: 0.13, m: stone, part: 5 }];
}
export function candle(): Shape[] {
  return [{ k: 'drum', c: [0, 0, 0.03], r: 0.15, h: 0.03, m: iron, part: 1 }, { k: 'tube', a: [0, 0, 0.05], b: [0, 0, 1.0], ra: 0.025, rb: 0.02, m: iron, part: 2 }, { k: 'drum', c: [0, 0, 1.02], r: 0.09, h: 0.02, m: iron, part: 3 }, { k: 'tube', a: [0, 0, 1.03], b: [0, 0, 1.2], ra: 0.035, rb: 0.032, m: mat(0xe8dfc8), part: 4 }, { k: 'egg', c: [0, 0, 1.27], r: [0.03, 0.03, 0.065], m: glowing(0xffc25e), part: 5 }];
}
export function tub(): Shape[] {
  return [{ k: 'drum', c: [0, 0, 0.24], r: 0.42, top: 1.12, h: 0.24, m: pale, part: 1 }, { k: 'drum', c: [0, 0, 0.46], r: 0.42, h: 0.012, m: mat(0x6a90a8, { shine: 0.8 }), part: 2 }, { k: 'drum', c: [0, 0, 0.14], r: 0.45, h: 0.02, m: iron, part: 3 }, { k: 'egg', c: [0.2, 0.1, 0.5], r: [0.16, 0.1, 0.06], m: cloth(0xd8d0bc), part: 4 }];
}
/** Something for the evening: a stool with a fiddle on it, or a board with a game. */
export function pastime(kind: number): Shape[] {
  const s = [box([0, 0, 0.44], [0.24, 0.22, 0.03], oak, 1), ...[-0.18, 0.18].flatMap((x) => [-0.14, 0.16].map((y) => leg(x, y, 0.42, 2)))];
  if (kind === 0) s.push({ k: 'egg', c: [-0.05, 0.02, 0.52], r: [0.16, 0.1, 0.04], m: mat(0x9a4a22, { shine: 0.5 }), part: 3 }, { k: 'tube', a: [0.08, 0.02, 0.54], b: [0.32, -0.06, 0.58], ra: 0.018, rb: 0.014, m: dark, part: 4 });
  else for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) s.push(box([-0.12 + i * 0.08, -0.1 + j * 0.07, 0.48], [0.036, 0.032, 0.008], mat((i + j) % 2 ? 0xd8c8a0 : 0x4a3424), 3));
  return s;
}

// ---- Flat things, painted by hand: rugs, windows and the walls themselves ----

/** A woven rug, in the colours the map asks for: border, field and figure. */
export function rug(w: number, h: number, [edge, field, mark]: readonly number[], seed: number): Picture {
  const [W, H] = [Math.round(w * 16), Math.round(h * 12)];
  const p = blank(W + 4, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W + 4; x++) {
    const X = x - 2;
    const fringe = X < 0 || X >= W;
    if (fringe) {
      if (y % 2) dot(p, x, y, 0xb8ac90);
      continue;
    }
    const rim = Math.min(X, W - 1 - X, Math.round((Math.min(y, H - 1 - y) * 4) / 3));
    const u = Math.abs((((X + 40) % 16) + 16) % 16 - 8);
    const v = Math.abs((((y + 40) % 12) + 12) % 12 - 6) * 1.33;
    let c = rim < 3 ? edge! : rim < 5 ? dim(edge!, 0.62) : field!;
    if (rim >= 7 && u + v < 5) c = mark!;
    if (rim >= 7 && u + v < 2) c = edge!;
    // Woven: every thread a little different, and worn where people walk
    const worn = Math.max(0, clouds(X * 0.06, y * 0.09, seed, 2) - 0.5);
    dot(p, x, y, mix(dim(c!, 0.84 + hash2(X, y >> 1, seed) * 0.24), 0x6a6254, worn * 0.9));
  }
  return p;
}
/** A window in the wall with two curtains. `night`: only the moon looks in. `fire`: the street burns. */
export function casement(curtain: number, light: 'day' | 'night' | 'fire'): Picture {
  const [W, H] = [26, 26];
  const p = { ...blank(W, H), glow: new Uint8ClampedArray(W * H * 4) };
  const sky = { day: [0xbfcfd4, 0x8aa0a4], night: [0x2e4460, 0x1a2a40], fire: [0xffa850, 0xb0401c] }[light]!;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const frame = x < 2 || y < 2 || x >= W - 2 || y >= H - 3;
    const cross = x === 12 || x === 13 || y === 12;
    let c = mix(sky[0]!, sky[1]!, y / H);
    if (frame) c = y >= H - 3 ? 0x6a4a34 : 0x3e2a20;
    else if (cross) c = 0x3a281e;
    else {
      p.glow.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, light === 'night' ? 70 : 150], (y * W + x) * 4);
      // Curtains, drawn to the sides and a little open
      const open = 5 + Math.sin(y * 0.4) * 0.8 + y * 0.09;
      if (x < 2 + open || x > W - 3 - open) {
        c = dim(curtain, 0.62 + 0.42 * Math.abs(Math.sin(x * 1.3)));
        p.glow[(y * W + x) * 4 + 3] = 0;
      }
    }
    dot(p, x, y, c);
  }
  return p;
}

/** How the walls of a house look from inside: beams and plaster, field stone, or white lime over a painted band. */
export function homeWall(face: 'timber' | 'stone' | 'lime', x: number, y: number, H: number, wall: number, seed: number): number {
  const foot = H - 9;
  if (face === 'stone') {
    const row = Math.floor(y / 9);
    const X = x + row * 7 + Math.floor(hash2(row, 2, seed) * 9);
    const bw = 13 + Math.floor(hash2(Math.floor(X / 30), row, seed) * 5);
    const [ix, iy] = [X % bw, y % 9];
    if (ix === 0 || iy === 0) return dim(wall, 0.4);
    const r = hash2(Math.floor(X / bw), row, seed);
    return dim(mix(wall, r > 0.6 ? 0x8a8a80 : 0x54483e, r * 0.45), (0.7 + r * 0.34) * (iy === 1 ? 1.18 : 1) * (0.9 + hash2(x, y, seed) * 0.18));
  }
  if (y >= foot) {
    // A skirting of boards
    if (y === foot) return 0x2a1c16;
    return dim(face === 'lime' ? 0x4a5a78 : 0x5a3c2a, (x % 11 === 0 ? 0.55 : 0.86 + hash2(Math.floor(x / 11), 3, seed) * 0.26) * (0.92 + hash2(x, y, seed) * 0.12));
  }
  if (face === 'timber') {
    const beam = (d: number, along: number): number => dim(0x52372a, (d === 0 ? 1.3 : d > 2 ? 0.62 : 0.94) * (0.86 + hash2(Math.floor(along / 3), d, seed) * 0.24));
    const at = ((x % 48) + 48) % 48;
    if (at < 5) return beam(at, y);
    if (y < 11 && y > 5) return beam(y - 6, x);
    if (Math.abs(y - Math.round(H * 0.56)) < 2) return beam(Math.abs(y - Math.round(H * 0.56) + 1), x);
    const bay = Math.floor(x / 48);
    if (hash2(bay, 5, seed) > 0.6 && y > H * 0.56) {
      const d = Math.round(Math.abs((at - 26) * 0.5 - (y - H * 0.78)));
      if (d < 3) return beam(d, x);
    }
  }
  const v = clouds(x * 0.07, y * 0.1, seed, 3);
  if (v > 0.72) return dim(mix(wall, 0x7a5a42, 0.6), 0.9 + hash2(x >> 1, y, seed) * 0.2);
  // Soot toward the ceiling
  return dim(wall, (0.8 + v * 0.3) * (0.66 + Math.min(1, y / (H * 0.5)) * 0.36) * (hash2(x, y, seed + 1) > 0.95 ? 0.86 : 1));
}
