import { hash2, Rng } from '../core/rng';
import type { GameMap } from '../world/map';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { homeWall } from './home';
import { clouds } from './noise';

/** One square metre on the picture: 16 wide and 12 tall. */
export const TW = 16;
export const TH = 12;

export function blank(w: number, h: number): Picture {
  return { w, h, px: new Uint8ClampedArray(w * h * 4), glow: null };
}
export function dot(p: Picture, x: number, y: number, c: number, a = 255): void {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
  const i = (y * p.w + x) * 4;
  p.px[i] = c >> 16;
  p.px[i + 1] = (c >> 8) & 255;
  p.px[i + 2] = c & 255;
  p.px[i + 3] = a;
}
const shade = (p: Picture, x: number, y: number, k: number): void => {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
  const i = (y * p.w + x) * 4;
  p.px[i] = p.px[i]! * k;
  p.px[i + 1] = p.px[i + 1]! * k;
  p.px[i + 2] = p.px[i + 2]! * k;
};

/** Colours of a place. Each theme gives the same stones a different mood. */
export interface Theme {
  slabs: readonly [number, number, number];
  joint: number;
  brick: number;
  wall: number;
  ledge: number;
  top: number;
  ambient: [number, number, number];
  wallHeight: number;
  /** Size of the stones in a wall. */
  block?: readonly [number, number];
  /** Pale stone along the top of every wall. */
  rim?: number;
  /** Colours of the leaves that drift through the air, if there are any. */
  leaves?: readonly number[];
  /** Outdoors: the camera stops at the edge of the map. */
  open?: boolean;
  /** Pale streets of marble, and a bright sea. */
  pale?: boolean;
  /** The city burns: ash drifts down and embers fly. */
  ash?: boolean;
  /** Open country without squares: sand, snow, rock and mud run into each other. */
  wild?: boolean;
  /** Walls are cliffs, with snow on top. */
  cliff?: boolean;
  /** It snows. */
  snow?: boolean;
  /** The rooms of ordinary people: what their walls are made of. */
  face?: 'timber' | 'stone' | 'lime';
  /** Carpets of another colour than red. */
  runner?: readonly [number, number, number];
}
export const THEMES: Record<string, Theme> = {
  /** Inside the houses of Reichtonia, of Brandaria, and of Aeriador. */
  home_reichtonia: {
    slabs: [0x6a6468, 0x746c6c, 0x605a5e], joint: 0x2c2628, brick: 0x6a5a50, wall: 0xc8b48c, ledge: 0x6a4a34, top: 0x120e0d,
    ambient: [0.34, 0.33, 0.36], wallHeight: 52, face: 'timber',
  },
  home_brandaria: {
    slabs: [0x6c6e68, 0x787a72, 0x60625e], joint: 0x282a28, brick: 0x6a6a64, wall: 0x8c8a82, ledge: 0x5a4636, top: 0x0f1110,
    ambient: [0.32, 0.35, 0.35], wallHeight: 50, face: 'stone',
  },
  home_aeriador: {
    slabs: [0xb0a8a4, 0xbcb4ae, 0xa49c9a], joint: 0x6a6468, brick: 0xa8a4b0, wall: 0xdcd6cc, ledge: 0x9a8a70, top: 0x16161c,
    ambient: [0.46, 0.46, 0.5], wallHeight: 52, face: 'lime',
  },
  dungeon: {
    slabs: [0x7c6fa8, 0x8d7aa2, 0x71659a],
    joint: 0x2a2140,
    brick: 0x8a4a66,
    wall: 0x90405a,
    ledge: 0x8c82ae,
    top: 0x241a36,
    ambient: [0.46, 0.36, 0.61],
    wallHeight: 46,
  },
  prison: {
    slabs: [0x8c8294, 0x9a8c98, 0x7c7488],
    joint: 0x3a3244,
    brick: 0x5a6a88,
    wall: 0x566a8c,
    ledge: 0x9cc0dc,
    top: 0x221c2a,
    ambient: [0.4, 0.4, 0.56],
    wallHeight: 36,
    block: [17, 9],
    rim: 0x5f86a4,
  },
  /** Open water at night, with only the ship's lanterns and a city on fire behind it. */
  night_sea: {
    slabs: [0x5a5a78, 0x62627e, 0x52526e],
    joint: 0x26263a,
    brick: 0x44445c, wall: 0x50506c, ledge: 0x70708c, top: 0x181824,
    ambient: [0.44, 0.46, 0.74],
    wallHeight: 0,
    open: true,
  },
  /** Open water under a low grey sky. */
  grey_sea: {
    slabs: [0x5a5a78, 0x62627e, 0x52526e], joint: 0x26263a, brick: 0x44445c, wall: 0x50506c, ledge: 0x70708c, top: 0x181824,
    ambient: [0.66, 0.7, 0.88],
    wallHeight: 0,
    open: true,
  },
  athanor: {
    slabs: [0xe6e2e8, 0xf0ecf0, 0xdad8e2],
    joint: 0xaeb0c4,
    brick: 0xd0ccd8, wall: 0xe0dce6, ledge: 0xf4f0f6, top: 0x9aa0b8,
    ambient: [0.97, 0.95, 0.98],
    wallHeight: 0,
    open: true,
    pale: true,
  },
  street: {
    open: true,
    slabs: [0xa2949a, 0xb0a098, 0x92868e],
    joint: 0x3c2f3a,
    brick: 0x8a6a68, wall: 0x9a7a78, ledge: 0xc0aca8, top: 0x2a1c24,
    ambient: [0.6, 0.4, 0.46],
    wallHeight: 0,
    ash: true,
  },
  /** The meeting hall of Athanor: pale marble by candlelight. */
  hall: {
    slabs: [0xd8d2e0, 0xe6e0ea, 0xc8c4d4],
    joint: 0x9a96b0,
    brick: 0xb8b4c8, wall: 0xc4c0d4, ledge: 0xf0ecf6, top: 0x3a4068,
    ambient: [0.88, 0.84, 0.92],
    wallHeight: 58,
    block: [20, 11],
    rim: 0xd0cce0,
    runner: [0x142a5e, 0x24489c, 0x2c56b0],
  },
  /** The great hall of Midstad: worn flagstones, firelight, oak. */
  greathall: {
    slabs: [0x847e88, 0x908890, 0x78727e], joint: 0x3e3842,
    brick: 0x6a6470, wall: 0x7a7480, ledge: 0xa89c98, top: 0x1e181c,
    ambient: [0.6, 0.52, 0.56],
    wallHeight: 58,
    block: [18, 10],
    runner: [0x10382a, 0x1c5c40, 0x2c7a52],
  },
  /** The council chamber of Athanor: the picture of the room is painted in council.ts. */
  council: {
    slabs: [0xd8d2e0, 0xe6e0ea, 0xc8c4d4], joint: 0x9a96b0, brick: 0xb8b4c8, wall: 0xc4c0d4, ledge: 0xf0ecf6, top: 0x343c66,
    ambient: [0.9, 0.87, 0.94],
    wallHeight: 0,
    open: true,
  },
  /** A cold beach before dawn. */
  cove: {
    slabs: [0x8a8494, 0x948e9c, 0x7c7688], joint: 0x3a3448, brick: 0x5a5668, wall: 0x5c586e, ledge: 0x8a869c, top: 0x2a2a38,
    ambient: [0.42, 0.46, 0.72],
    wallHeight: 40,
    open: true, wild: true, cliff: true,
  },
  /** A bowl of black rock with fire in its cracks. */
  crater: {
    slabs: [0x5e5258, 0x6a5a5e, 0x524850], joint: 0x1c1216, brick: 0x6a4444, wall: 0x4c3c44, ledge: 0x7a6468, top: 0x1c1418,
    ambient: [0.66, 0.46, 0.46],
    wallHeight: 54,
    open: true, wild: true, cliff: true, ash: true,
  },
  /** Grey stone, snow, and one road. */
  pass: {
    slabs: [0x9a98a8, 0xa6a4b2, 0x8a8898], joint: 0x4a4858, brick: 0x6a6878, wall: 0x6e6c80, ledge: 0xa8a8bc, top: 0xc8d0e0,
    ambient: [0.74, 0.76, 0.92],
    wallHeight: 58,
    open: true, wild: true, cliff: true, snow: true,
  },
  /** The capital of Brandaria: dark stone, wet slates and a thousand lamps. The ground is painted in cityGround.ts. */
  midstad: {
    slabs: [0xa8a29e, 0xb4aea6, 0x9c969a], joint: 0x6a6468, brick: 0x8c8a96, wall: 0x8c8a96, ledge: 0xb4aca0, top: 0x5a586a,
    ambient: [0.84, 0.82, 0.9],
    wallHeight: 0,
    open: true,
  },
  /** The farmland of Reichtonia, after the Legion went through it. */
  burnt: {
    slabs: [0, 0, 0], joint: 0, brick: 0, wall: 0, ledge: 0, top: 0,
    ambient: [0.78, 0.68, 0.7],
    wallHeight: 0,
    ash: true,
  },
  /** Tripolis a year after the fire: pale stone, red roofs, open windows. */
  town: {
    open: true,
    slabs: [0xc4b6a4, 0xd0c2ac, 0xb4a694], joint: 0x7a6a5c, brick: 0xa87a68, wall: 0xb89080, ledge: 0xd8c8b4, top: 0x4a342c,
    ambient: [0.98, 0.94, 0.88],
    wallHeight: 0,
  },
  /** The hidden beach by day. */
  cove_day: {
    slabs: [0xa49a94, 0xb0a89c, 0x948a84], joint: 0x5a5048, brick: 0x7a7670, wall: 0x7c7a78, ledge: 0xb4b0a8, top: 0x3a4438,
    ambient: [0.96, 0.95, 0.98],
    wallHeight: 40,
    open: true, wild: true, cliff: true,
  },
  /** The same farmland a year later: green, golden, and somebody is singing. */
  valley: {
    slabs: [0, 0, 0], joint: 0, brick: 0, wall: 0, ledge: 0, top: 0,
    ambient: [0.96, 0.93, 0.86],
    wallHeight: 0,
    leaves: [0x9fc264, 0xd2e48e, 0xf4d0d8, 0xffc463],
  },
  wilds: {
    slabs: [0, 0, 0], joint: 0, brick: 0, wall: 0, ledge: 0, top: 0,
    ambient: [0.78, 0.68, 0.84],
    wallHeight: 0,
    leaves: [0xf264a6, 0xff98c4, 0xf09a3a, 0xe6523c],
  },
};

/** Big uneven paving stones in rows. Some are split, cracked or chipped. */
function slabs(p: Picture, theme: Theme, seed: number): void {
  const rng = new Rng(seed);
  const stone = (x0: number, y0: number, w: number, h: number): void => {
    const base = mix(rng.pick(theme.slabs), rng.pick(theme.slabs), rng.next());
    const tone = rng.range(0.8, 1.1);
    const s = rng.int(1, 9999);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const X = x0 + x;
        const Y = y0 + y;
        if (x === w - 1 || y === h - 1) {
          dot(p, X, Y, theme.joint);
          continue;
        }
        let k = tone * (0.86 + clouds(X * 0.09, Y * 0.12, 11) * 0.3);
        const grain = hash2(X, Y, 5);
        if (grain > 0.93) k *= 0.86;
        else if (grain < 0.05) k *= 1.12;
        if (clouds(X * 0.21, Y * 0.28, s, 2) > 0.66) k *= 0.84;
        if (y === 0) k *= 1.26;
        else if (x === 0) k *= 1.14;
        else if (y === h - 2 || x === w - 2) k *= 0.76;
        dot(p, X, Y, dim(base, k));
      }
    }
    // Worn corners
    for (const [x, y] of [[0, 0], [w - 2, 0], [0, h - 2], [w - 2, h - 2]] as const) if (rng.chance(0.55)) dot(p, x0 + x, y0 + y, theme.joint);
    if (rng.chance(0.2) && w > 14 && h > 10) {
      let x = x0 + rng.int(4, w - 5);
      let y = y0 + 1;
      while (y < y0 + h - 2) {
        shade(p, x, y, 0.5);
        shade(p, x + 1, y, 1.16);
        x += rng.int(-1, 1);
        if (rng.chance(0.8)) y++;
        if (x <= x0 + 1 || x >= x0 + w - 3 || rng.chance(0.05)) break;
      }
    }
  };
  for (let y = 0; y < p.h; ) {
    const h = rng.pick([18, 18, 20, 15]);
    let x = -rng.int(0, 20);
    while (x < p.w) {
      const w = rng.pick([18, 22, 22, 26, 32]);
      const kind = rng.next();
      if (kind < 0.13) {
        stone(x, y, w, h >> 1);
        stone(x, y + (h >> 1), w, h - (h >> 1));
      } else if (kind < 0.24) {
        const a = Math.round(w * rng.range(0.4, 0.6));
        stone(x, y, a, h);
        stone(x + a, y, w - a, h >> 1);
        stone(x + a, y + (h >> 1), w - a, h - (h >> 1));
      } else stone(x, y, w, h);
      x += w;
    }
    y += h;
  }
}

/** Small round stones, trampled grass and wet planks. */
const cobble = (X: number, Y: number, seed: number): number => {
  const row = Math.floor(Y / 6);
  const x = X + (row & 1 ? 4 : 0);
  const col = Math.floor(x / 8);
  const ix = x - col * 8;
  const iy = Y - row * 6;
  const r = hash2(col, row, seed + 9);
  const corner = (ix < 1 || ix > 6) && (iy < 1 || iy > 4);
  if (ix === 7 || iy === 5 || corner) return 0x3a2e38;
  return dim(mix(0x8e8088, r > 0.7 ? 0xa8968e : 0x6e6474, r * 0.7), (0.8 + r * 0.3) * (iy === 0 ? 1.18 : iy === 4 ? 0.82 : 1));
};
const GROUND: Record<'cobble' | 'fence' | 'building' | 'grass' | 'planks', (X: number, Y: number, seed: number) => number> = {
  cobble,
  fence: cobble,
  building: (X, Y, seed) => dim(cobble(X, Y, seed), 0.55),
  grass: (X, Y, seed) => {
    const v = clouds(X * 0.06, Y * 0.09, seed + 2, 3);
    const blade = hash2(X, Y >> 1, seed);
    if (v < 0.36) return dim(0x7a6250, 0.8 + blade * 0.3);
    return dim(mix(0x54703e, 0x8a7a3e, Math.max(0, v - 0.5) * 1.6), 0.72 + blade * 0.42);
  },
  planks: (X, Y, seed) => {
    const row = Math.floor(Y / 7);
    const cut = (X + row * 37) % 58;
    const r = hash2(row, Math.floor((X + row * 37) / 58), seed);
    if (Y % 7 === 6 || cut === 0) return 0x2e1e22;
    const grainy = clouds(X * 0.05, Y * 0.9, row + 3, 2);
    return dim(mix(0x9a7052, 0x6e5048, r), (0.76 + grainy * 0.4) * (Y % 7 === 0 ? 1.16 : 1) * (cut === 2 || cut === 55 ? (Y % 7 === 3 ? 0.4 : 1) : 1));
  },
};

/** Loose straw, thinner toward its edges. */
function straw(p: Picture, map: GameMap, cx: number, cy: number): void {
  const inside = (x: number, y: number): boolean => map.cell(x, y) === 'straw';
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const X = cx * TW + x;
      const Y = cy * TH + y;
      const edge = Math.min(inside(cx - 1, cy) ? 9 : x, inside(cx + 1, cy) ? 9 : TW - 1 - x, inside(cx, cy - 1) ? 9 : y, inside(cx, cy + 1) ? 9 : TH - 1 - y);
      const row = Math.floor(Y / 3);
      const blade = hash2(Math.floor((X + row * 5) / 6), row, 31);
      if (blade > 0.4 + Math.min(0.55, edge * 0.12)) continue;
      dot(p, X, Y, dim(blade > 0.5 ? 0xc89c58 : blade > 0.2 ? 0xd8b06a : 0xa87e48, (Y % 3 === 2 ? 0.72 : 1) * (0.9 + hash2(X, Y, 3) * 0.16)));
    }
  }
}
/** A red runner with golden borders. */
function carpet(p: Picture, map: GameMap, cx: number, cy: number, red: readonly number[] = [0x6a1424, 0x982438, 0xb03444]): void {
  const inside = (x: number, y: number): boolean => map.cell(x, y) === 'carpet';
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const X = cx * TW + x;
      const Y = cy * TH + y;
      const side = Math.min(inside(cx - 1, cy) ? 99 : x, inside(cx + 1, cy) ? 99 : TW - 1 - x);
      const end = Math.min(inside(cx, cy - 1) ? 99 : y, inside(cx, cy + 1) ? 99 : TH - 1 - y);
      const e = Math.min(side, end);
      const c = e === 2 || e === 3 ? 0xd89a44 : e < 2 ? red[0]! : (X + Y * 2) % 9 === 0 ? red[2]! : red[1]!;
      dot(p, X, Y, dim(c, 0.88 + hash2(X, Y, 8) * 0.2 - (Y % 2 ? 0.05 : 0)));
    }
  }
}

/** Which way the ground runs over from one square into the next: a shift of up to half a metre that changes slowly. */
function drift(w: number, h: number, seed: number): (x: number, y: number) => [number, number] {
  const a = slowly(w, h, (x, y) => (clouds(x * 0.075, y * 0.1, seed + 51, 3) - 0.5) * 34);
  const b = slowly(w, h, (x, y) => (clouds(x * 0.075, y * 0.1, seed + 57, 3) - 0.5) * 28);
  return (x, y) => [a(x, y), b(x, y)];
}
/** Something that changes slowly over a large picture: worked out every fourth pixel, and blended in between. */
function slowly(w: number, h: number, f: (x: number, y: number) => number): (x: number, y: number) => number {
  const S = 4;
  const gw = Math.ceil(w / S) + 2;
  const g = new Float32Array(gw * (Math.ceil(h / S) + 2));
  for (let i = 0; i < g.length; i++) g[i] = f((i % gw) * S, Math.floor(i / gw) * S);
  return (x, y) => {
    const i = (y >> 2) * gw + (x >> 2);
    const u = (x & 3) / S;
    const v = (y & 3) / S;
    return (g[i]! * (1 - u) + g[i + 1]! * u) * (1 - v) + (g[i + gw]! * (1 - u) + g[i + gw + 1]! * u) * v;
  };
}
/** Open ground: every pixel asks which square it belongs to, a little off the true place, so nothing has straight edges. */
function paintWild(p: Picture, map: GameMap, seed: number): Picture {
  const off = drift(p.w, p.h, seed);
  const at = (X: number, Y: number): string => map.cell(Math.max(0, Math.min(map.w - 0.01, X / TW)), Math.max(0, Math.min(map.h - 0.01, Y / TH)));
  const slowAt = slowly(p.w, p.h, (x, y) => clouds(x * 0.03, y * 0.045, seed + 3, 3));
  const heapAt = slowly(p.w, p.h, (x, y) => clouds(x * 0.06, y * 0.1, seed + 9, 2));
  const mistAt = slowly(p.w, p.h, (x, y) => clouds(x * 0.012, y * 0.05, seed + 31, 3));
  const snowy = map.data.theme === 'pass';
  // How far below the edge of a ravine each column of pixels is
  const fall = new Float32Array(p.w).fill(0);
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      let own = map.cell(x / TW, y / TH);
      const under = own === 'wall';
      if (under) {
        // The cliff itself stands on top of this. Where its edge is broken one sees the ground beside it
        const beside = [[0, TH], [-TW, 0], [TW, 0], [0, -TH]].map(([i, j]) => at(x + i!, y + j!)).find((q) => q !== 'wall' && q !== 'void' && q !== 'abyss');
        if (!beside) {
          dot(p, x, y, 0x4a4860);
          fall[x] = 0;
          continue;
        }
        own = beside as typeof own;
      }
      const [dx, dy] = under ? [0, 0] : off(x, y);
      let c = under ? own : own === 'planks' || own === 'paving' || own === 'building' || own === 'cobble' ? own : at(x + dx, y + dy);
      if (c === 'paving' && own !== 'paving') c = own;
      // Under a great wall lies the same snow as beside it
      if (snowy && c === 'building') c = 'snow';
      if (c === 'abyss') fall[x] = Math.min(400, fall[x]! + 1);
      else fall[x] = 0;
      const grain = hash2(x, y, seed);
      const slow = slowAt(x, y);
      let v: number;
      switch (c) {
        case 'paving':
          continue;
        case 'planks':
        case 'cobble':
        case 'building':
          v = GROUND[c](x, y, seed);
          break;
        case 'sand':
        case 'sea': {
          const ripple = Math.sin(y * 0.55 + Math.sin(x * 0.05) * 2.4 + slow * 9);
          v = mix(0xa8926c, 0xd8c49a, slow * 0.9 + ripple * 0.07);
          if (grain > 0.975) v = 0xf0e4c8;
          else if (grain < 0.03) v = dim(v, 0.72);
          break;
        }
        case 'snow': {
          const heap = heapAt(x, y);
          v = mix(0xaeb8d4, 0xf2f5fb, 0.25 + heap * 0.6 + slow * 0.25);
          if (grain > 0.985) v = 0xffffff;
          else if (slow < 0.34 && grain < 0.2) v = mix(v, 0x6a7058, 0.55);
          break;
        }
        case 'road': {
          // Mud, ruts, and what the snow has not covered yet
          const rut = Math.abs((((y + Math.sin(x * 0.02) * 5) % 26) + 26) % 26 - 13) < 2.4;
          v = mix(0x5e5058, 0x8c7c7c, slow);
          if (rut && slow > 0.4) v = dim(v, 0.74);
          if (grain > 0.95) v = mix(v, 0xd8d4dc, 0.5);
          else if (grain < 0.06) v = dim(v, 0.76);
          if (snowy && heapAt(x, y) > 0.6) v = mix(v, 0xd8def0, 0.7);
          break;
        }
        case 'field': {
          const row = (((y + Math.sin(x * 0.03) * 2) % 7) + 7) % 7;
          v = dim(mix(0x4a3632, 0x7a5a42, slow), row < 2 ? 0.66 : row > 5 ? 1.16 : 1);
          if (grain > 0.96) v = 0xb89a5a;
          break;
        }
        case 'rock':
        case 'wall':
          v = cliffColour(x, y, 0x6e6c80, seed, 0.3);
          break;
        case 'abyss': {
          // The edge breaks off, then the rock falls away into the mist
          const deep = fall[x]!;
          v = deep < 4 ? 0xe4eaf6 : deep < 46 ? dim(cliffColour(x, y, 0x6a6a86, seed, 0.2), 1 - deep / 90) : mix(0x2a3050, 0x5a6a94, Math.min(1, (deep - 46) / 90) * (0.35 + mistAt(x, y) * 0.8));
          if (deep >= 4 && deep < 46) v = mix(v, 0x2a3050, Math.max(0, deep - 20) / 40);
          break;
        }
        default: {
          const blade = hash2(x, y >> 1, seed);
          v = dim(mix(snowy ? 0x5c6656 : 0x44603c, snowy ? 0x8a8a70 : 0x7c7a40, Math.max(0, slow - 0.35) * 1.5), 0.74 + blade * 0.4);
          if (slow < 0.3) v = dim(0x6a5648, 0.8 + blade * 0.3);
        }
      }
      dot(p, x, y, v);
    }
  }
  // Shade at the foot of the cliffs
  for (let cy = 0; cy < map.h; cy++) for (let cx = 0; cx < map.w; cx++) {
    if (map.cell(cx, cy) === 'wall' || map.cell(cx, cy - 1) !== 'wall') continue;
    // It gets weaker toward the end of a cliff, and its lower edge is not a ruler
    const ends = [cx > 0 && map.cell(cx - 1, cy - 1) !== 'wall', map.cell(cx + 1, cy - 1) !== 'wall'];
    for (let x = 0; x < TW; x++) {
      const far = Math.min(ends[0] ? x + 1 : 99, ends[1] ? TW - x : 99);
      const deep = 11 + Math.round(clouds((cx * TW + x) * 0.11, cy, seed + 31, 2) * 9);
      const k = far > TW ? 1 : far / TW;
      for (let y = -9; y < deep; y++) shade(p, cx * TW + x, cy * TH + y, 1 - (0.44 - Math.max(0, y) * (0.42 / deep)) * (y < 0 ? 1 : k));
    }
  }
  return p;
}
/** The line where the sea reaches the sand: wet sand, and foam that comes and goes. `y` is the first row of water. */
export function paintShore(wide: number, seed: number): Picture {
  const p = blank(wide * TW, 44);
  for (let x = 0; x < p.w; x++) {
    const edge = 17 + (clouds(x * 0.02, 3, seed, 3) - 0.5) * 34 + Math.sin(x * 0.045) * 2.6;
    for (let y = 0; y < p.h; y++) {
      const d = edge - y;
      if (d > 0) dot(p, x, y, d < 6 ? mix(0x6a5c4c, 0x8a7a60, d / 6) : mix(0x8a7a60, 0xb8a47c, Math.min(1, (d - 6) / 12)));
      else if (d > -3) dot(p, x, y, hash2(x >> 1, y, seed) > 0.2 ? 0xe8f0f8 : 0x9ab4cc);
      else if (d > -11 && hash2(x >> 1, y >> 1, seed + 2) > 0.62 - d * 0.03) dot(p, x, y, 0xb8cce0, 200);
    }
  }
  return p;
}

/** The whole floor of a map as one picture. */
export function paintFloor(map: GameMap, theme: Theme, seed: number): Picture {
  const p = blank(map.w * TW, map.h * TH);
  slabs(p, theme, seed);
  if (theme.wild) return paintWild(p, map, seed);
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const c = map.cell(cx, cy);
      if (c === 'floor' || c === 'bars' || c === 'gate' || c === 'paving' || (c === 'fence' && !theme.open)) continue;
      if (c === 'cobble' || c === 'fence' || c === 'building' || c === 'grass' || c === 'planks') {
        for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
          const v = GROUND[c](cx * TW + x, cy * TH + y, seed);
          // In Athanor even the small stones are pale
          dot(p, cx * TW + x, cy * TH + y, theme.pale ? (c === 'grass' ? mix(v, 0x8cc86a, 0.42) : c === 'planks' ? mix(v, 0xe0c49a, 0.4) : mix(v, 0xf4f0f6, 0.66)) : v);
        }
        // A kerb where the pavement meets the road
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
          if (map.cell(cx + dx, cy + dy) !== 'paving') continue;
          for (let i = 0; i < (dx ? TH : TW); i++) {
            for (let k = 0; k < 3; k++) {
              const x = dx ? (dx > 0 ? TW - 1 - k : k) : i;
              const y = dy ? (dy > 0 ? TH - 1 - k : k) : i;
              dot(p, cx * TW + x, cy * TH + y, k === 0 ? 0x4a3c46 : i % 12 === 0 ? 0x6a5a62 : k === 1 ? 0xd0c0ba : 0xa09090);
            }
          }
        }
        continue;
      }
      if (c === 'straw') {
        straw(p, map, cx, cy);
        continue;
      }
      if (c === 'carpet') {
        carpet(p, map, cx, cy, theme.runner);
        continue;
      }
      if (c === 'brick') {
        for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) dot(p, cx * TW + x, cy * TH + y, brickColour(cx * TW + x, cy * TH + y, theme.brick, seed));
        continue;
      }
      for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) dot(p, cx * TW + x, cy * TH + y, 0x120a1c, c === 'void' ? 0 : 255);
    }
  }
  // Dark contact shadows where the floor meets walls, and a lit kerb beside lava
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const c = map.cell(cx, cy);
      if (map.blocks(cx, cy) && c !== 'bars' && c !== 'gate') continue;
      const X = cx * TW;
      const Y = cy * TH;
      if (map.cell(cx, cy - 1) === 'wall') for (let y = 0; y < 9; y++) for (let x = 0; x < TW; x++) shade(p, X + x, Y + y, 0.45 + y * 0.06);
      for (const [dx, side] of [[-1, 0], [1, TW - 1]] as const) {
        const n = map.cell(cx + dx, cy);
        if (n === 'wall') for (let i = 0; i < 6; i++) for (let y = 0; y < TH; y++) shade(p, X + Math.abs(side - i), Y + y, 0.55 + i * 0.07);
        if (n === 'lava') {
          for (let y = 0; y < TH; y++) {
            dot(p, X + side, Y + y, 0x1a0a16);
            dot(p, X + Math.abs(side - 1), Y + y, 0xc86a6a);
            dot(p, X + Math.abs(side - 2), Y + y, 0x7a3a50);
          }
        }
      }
    }
  }
  return p;
}
export interface WallPiece extends Picture {
  /** Top left corner on the picture of the map, and the ground line used for sorting. */
  x: number;
  y: number;
  base: number;
}

/** Walls as standing pieces: a dark top, a riveted ledge and a brick face. */
export function paintWalls(map: GameMap, theme: Theme, seed: number): WallPiece[] {
  const out: WallPiece[] = [];
  const isWall = (x: number, y: number): boolean => map.cell(x, y) === 'wall';
  const inside = (x: number, y: number): boolean => !isWall(x, y) && map.cell(x, y) !== 'void';
  // A wall with open floor behind it is kept low, so it never hides the player.
  const tall = (x: number, y: number): number => {
    for (let i = 1; i <= Math.ceil(theme.wallHeight / TH); i++) if (inside(x, y - i)) return 10;
    return theme.wallHeight;
  };
  const near = (gx: number, gy: number, x: number, y: number): boolean => {
    const R = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        if (!inside(gx + i, gy + j)) continue;
        const dx = i < 0 ? x : i > 0 ? TW - 1 - x : 0;
        const dy = j < 0 ? y : j > 0 ? TH - 1 - y : 0;
        if (dx < R && dy < R * 0.8) return true;
      }
    }
    return false;
  };
  for (let cy = 0; cy < map.h; cy++) {
    let cx = 0;
    while (cx < map.w) {
      if (!isWall(cx, cy)) {
        cx++;
        continue;
      }
      const start = cx;
      const H = tall(cx, cy);
      while (cx < map.w && isWall(cx, cy) && tall(cx, cy) === H && cx - start < 32) cx++;
      const w = (cx - start) * TW;
      const p = blank(w, TH + H);
      const front = Array.from({ length: cx - start }, (_, i) => !isWall(start + i, cy + 1) && cy + 1 < map.h);
      for (let i = 0; i < cx - start; i++) {
        const X = i * TW;
        const gx = start + i;
        for (let y = 0; y < TH; y++) {
          for (let x = 0; x < TW; x++) {
            let c = dim(theme.top, 0.8 + clouds((gx * TW + x) * 0.07, (cy * TH + y) * 0.1, seed) * 0.45);
            if (theme.cliff) {
              const v = clouds((gx * TW + x) * 0.04, (cy * TH + y) * 0.07, seed + 4, 3);
              if (v > (theme.snow ? 0.62 : 0.3)) c = cliffColour(gx * TW + x, cy * TH + y, theme.wall, seed, 0.5);
              // Toward the edge the snow lies thicker, and bare rock shows less and less
              const edge = front[i] && theme.snow ? Math.max(0, (y - TH + 7 + clouds((gx * TW + x) * 0.09, 2, seed + 8, 2) * 5) / 9) : 0;
              dot(p, X + x, y, front[i] && !theme.snow && y === TH - 1 ? mix(c, 0xffffff, 0.14) : edge > 0 ? mix(c, 0xdfe6f2, Math.min(0.85, edge)) : c);
              continue;
            }
            // Pale dressed stones along the edge of every room
            if (theme.rim && near(gx, cy, x, y)) c = brickColour(gx * TW + x, cy * TH + y, theme.rim, seed + 5, [9, 6], true);
            if ((y === 0 && inside(gx, cy - 1)) || (x === 0 && !isWall(gx - 1, cy) && gx > 0) || (x === TW - 1 && !isWall(gx + 1, cy) && gx < map.w - 1)) c = theme.ledge;
            else if ((x === 1 && !isWall(gx - 1, cy) && gx > 0) || (x === TW - 2 && !isWall(gx + 1, cy) && gx < map.w - 1)) c = dim(theme.ledge, 0.5);
            dot(p, X + x, y, c);
          }
        }
        // The body under the top. Only a wall with open ground in front shows its face.
        for (let y = 0; y < H; y++) for (let x = 0; x < TW; x++) dot(p, X + x, TH + y, theme.top);
      }
      for (let i = 0; i < front.length; i++) {
        if (!front[i]) continue;
        const X = i * TW;
        const gx = (start + i) * TW;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < TW; x++) {
            if (theme.cliff) {
              // A lip of snow that hangs over, then rock
              const lip = theme.snow ? 3 + clouds((gx + x) * 0.12, 5, seed, 2) * 9 : 0;
              dot(p, X + x, TH + y, y < lip ? mix(0xdfe6f2, 0xaab6d0, y / 12) : cliffColour(gx + x, y + cy * 40, theme.wall, seed, y / H));
              continue;
            }
            if (theme.face && H > 20) {
              dot(p, X + x, TH + y, y < 3 ? dim(theme.ledge, y ? 0.7 : 1.15) : homeWall(theme.face, gx + x, y, H, theme.wall, seed));
              continue;
            }
            let c = brickColour(gx + x, y, theme.wall, seed, theme.block, !!theme.rim);
            const down = y / H;
            c = dim(c, H > 20 ? 0.5 + down * 0.62 : 0.85);
            if (y < 5) c = y === 0 ? mix(theme.ledge, 0xffffff, 0.25) : y === 4 ? dim(theme.ledge, 0.42) : dim(theme.ledge, 0.86);
            else if (y < 8 && H > 20) c = dim(c, 0.45);
            if ((y === 2 || y === 3) && (gx + x) % 8 < 2) c = y === 2 ? 0xe6dcf8 : dim(theme.ledge, 0.55);
            if (y >= H - 3 && H > 20) c = y === H - 3 ? dim(theme.ledge, 0.72) : dim(theme.ledge, 0.42);
            dot(p, X + x, TH + y, c);
          }
        }
      }
      if (theme.cliff) {
        // Rock does not end like cut paper: its ends are broken, with a dark side, and its foot is uneven
        const open = [!isWall(start - 1, cy) && start > 0, !isWall(cx, cy) && cx < map.w];
        // Beside it may stand more rock, a step higher or lower. There the two only touch
        const covered = (nx: number, Y: number): boolean => {
          for (let r = Math.floor(Y / TH); r <= Math.floor(Y / TH) + Math.ceil(theme.wallHeight / TH) + 1; r++) if (isWall(nx, r) && r * TH - tall(nx, r) <= Y) return true;
          return false;
        };
        const clear = (x: number, y: number): void => void (p.px[(y * p.w + x) * 4 + 3] = 0);
        for (let y = 0; y < p.h; y++) for (const [e, on] of open.entries()) {
          if (!on) continue;
          const Y = cy * TH - H + y;
          if (covered(e ? cx : start - 1, Y)) {
            for (let k = 0; k < 3; k++) shade(p, e ? p.w - 1 - k : k, y, 0.55 + k * 0.15);
            continue;
          }
          const bite = Math.round(clouds(e * 9 + start, Y * 0.13, seed + 51, 2) * 8 + hash2(e, Y >> 1, seed) * 1.6);
          for (let k = 0; k < bite + 7 && k < p.w; k++) {
            const x = e ? p.w - 1 - k : k;
            if (k < bite) clear(x, y);
            else shade(p, x, y, k < bite + 2 ? 0.36 : 0.62 + (k - bite) * 0.055);
          }
        }
        for (let i = 0; i < front.length; i++) if (front[i]) for (let x = 0; x < TW; x++) {
          const gx = (start + i) * TW + x;
          const foot = Math.round(clouds(gx * 0.14, cy * 3, seed + 41, 2) * 7);
          for (let k = 0; k < foot; k++) clear(i * TW + x, p.h - 1 - k);
          if (foot < p.h) shade(p, i * TW + x, p.h - 1 - foot, 0.45);
        }
      }
      out.push({ ...p, x: start * TW, y: cy * TH - H, base: (cy + 1) * TH });
    }
  }
  return out;
}

/** Broken rock: tall slabs with dark gaps, lighter where they catch the light. `down` runs from the top (0) to the foot (1). */
function cliffColour(x: number, y: number, colour: number, seed: number, down: number): number {
  const bend = clouds(x * 0.05, y * 0.05, seed + 21, 2) * 16;
  const col = Math.floor((x + bend) / 11);
  const off = hash2(col, 3, seed) * 26;
  const row = Math.floor((y + off) / 26);
  const ix = (((x + bend) % 11) + 11) % 11;
  const iy = (((y + off) % 26) + 26) % 26;
  const r = hash2(col, row, seed + 6);
  if (ix < 1.4 || iy < 1.2) return dim(colour, 0.34);
  const grain = hash2(Math.floor(x), Math.floor(y), seed);
  return dim(mix(colour, r > 0.6 ? 0x9a98ac : 0x4a4660, r * 0.5), (0.72 + r * 0.34) * (ix < 3.4 ? 1.24 : ix > 9 ? 0.78 : 1) * (iy < 3 ? 1.18 : 1) * (0.92 + grain * 0.16) * (1.06 - down * 0.32));
}

/** Small bricks, used both for walls and for the edging beside the lava. */
function brickColour(gx: number, y: number, colour: number, seed: number, [bw, bh]: readonly [number, number] = [12, 6], cool = false): number {
  const row = Math.floor(y / bh);
  const iny = y - row * bh;
  const x = gx + (row & 1 ? bw >> 1 : 0);
  const col = Math.floor(x / bw);
  const inx = x - col * bw;
  const r = hash2(col, row, seed);
  if (inx === bw - 1 || iny === bh - 1) return cool ? dim(colour, 0.36) : 0x2a1330;
  let k = 0.76 + r * 0.44;
  if (iny === 0) k *= 1.22;
  else if (iny === bh - 2) k *= 0.8;
  if (hash2(gx, y, seed + 3) > 0.92) k *= 0.82;
  if (cool) return dim(mix(colour, r > 0.8 ? 0x7a90ac : 0x3c4c70, r * 0.42), k * (inx === 0 ? 1.12 : 1));
  return dim(mix(colour, r > 0.82 ? 0x7a6a96 : 0x60284a, r > 0.82 ? 0.55 : r * 0.5), k);
}

/** A tile of moving lava, made so its edges join up. The glow layer holds the hot seams. */
export function paintLava(size = 64): Picture {
  const p = blank(size, size);
  p.glow = new Uint8ClampedArray(p.px.length);
  const n = 3;
  const wrap = (v: number): number => ((v % n) + n) % n;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * n + Math.sin((y / size) * Math.PI * 4) * 0.12;
      const v = (y / size) * n + Math.sin((x / size) * Math.PI * 4) * 0.12;
      let a = 9;
      let b = 9;
      let id = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const cx = Math.floor(u) + i;
          const cy = Math.floor(v) + j;
          const hx = hash2(wrap(cx), wrap(cy), 41);
          const d = Math.hypot(cx + 0.15 + hx * 0.7 - u, cy + 0.15 + hash2(wrap(cx), wrap(cy), 43) * 0.7 - v);
          if (d < a) {
            b = a;
            a = d;
            id = hx;
          } else if (d < b) b = d;
        }
      }
      const edge = b - a;
      const grain = hash2(x, y, 3) * 0.05;
      const hot = edge < 0.045 ? 0xffe9a0 : edge < 0.095 ? 0xffab3e : edge < 0.17 ? 0xff6a24 : 0;
      const plate = mix(id > 0.6 ? 0xd8401e : 0xb42a1c, 0x5a1220, Math.min(1, Math.max(0, edge - 0.18 + grain) * 1.25));
      dot(p, x, y, hot || plate);
      const i = (y * size + x) * 4;
      const g = hot || dim(plate, 0.45);
      p.glow[i] = g >> 16;
      p.glow[i + 1] = (g >> 8) & 255;
      p.glow[i + 2] = g & 255;
      p.glow[i + 3] = 255;
    }
  }
  return p;
}

/** The great rune circle on the floor: three rings, spokes and small moons. `r` is in metres. */
export function paintRune(r: number): Picture {
  const w = Math.ceil(r * 2 * TW) + 6;
  const h = Math.ceil(r * 2 * TH) + 6;
  const p = blank(w, h);
  const line = 0xe0184a;
  const lit = 0xff5a7c;
  const rings = [1, 0.8, 0.42];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = (x + 0.5 - w / 2) / TW;
      const gy = (y + 0.5 - h / 2) / TH;
      const d = Math.hypot(gx, gy);
      const px = (dist: number): number => dist * TW * 0.88;
      let near = 9;
      for (const k of rings) near = Math.min(near, px(Math.abs(d - r * k)));
      if (d > r * 0.42 && d < r * 0.8) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const along = gx * Math.cos(a) + gy * Math.sin(a);
          if (along > 0) near = Math.min(near, px(Math.abs(-gx * Math.sin(a) + gy * Math.cos(a))));
        }
      }
      if (near < 0.75) dot(p, x, y, lit);
      else if (near < 1.6) dot(p, x, y, line, 235);
      else if (d > r * 0.81 && d < r * 0.99) dot(p, x, y, 0x120a26, 92);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const cx = w / 2 + Math.cos(a) * r * 0.9 * TW;
    const cy = h / 2 + Math.sin(a) * r * 0.9 * TH;
    for (let y = -6; y <= 6; y++) {
      for (let x = -7; x <= 7; x++) {
        const d = Math.hypot(x / 1.15, y);
        const cut = Math.hypot((x - 2.4) / 1.15, y + 1.2);
        if (d < 5 && cut > 4.1) dot(p, Math.round(cx + x), Math.round(cy + y), y < 0 ? 0xc9bcec : 0xa090cc, 225);
      }
    }
  }
  return p;
}

/** One square of iron bars, standing on the ground line at the bottom of the picture. Bars stay see-through. */
export function paintBars(kind: 'bars' | 'gate' | 'open' | 'fence', left = false, right = false): Picture {
  const w = kind === 'open' ? 9 : TW;
  const h = kind === 'fence' ? 26 : 46;
  const p = blank(w, h);
  const post = (x: number, y0: number, y1: number, wide = 3): void => {
    for (let y = y0; y < y1; y++) {
      for (let i = 0; i < wide; i++) dot(p, x + i, y, i === 0 ? 0x9cc4e4 : i === wide - 1 ? 0x2c3a5a : 0x5f82b0);
      dot(p, x + wide, y, 0x141826, 170);
    }
  };
  const rail = (y: number): void => {
    for (let x = 0; x < w; x++) {
      dot(p, x, y, 0xa8ccec);
      dot(p, x, y + 1, 0x5a7aa8);
      dot(p, x, y + 2, 0x26324e);
    }
  };
  if (kind === 'fence') {
    for (let x = 2; x < w; x += 8) {
      post(x, 4, h, 2);
      dot(p, x, 2, 0xb8d0e8);
      dot(p, x + 1, 2, 0x6a84a8);
      dot(p, x, 1, 0x9cb8d4);
      dot(p, x, 3, 0x9cb8d4);
      dot(p, x + 1, 3, 0x4a5e80);
    }
    rail(8);
    rail(20);
    return p;
  }
  if (kind === 'open') {
    // A gate that stands open is seen from its narrow side
    post(1, 2, h, 3);
    post(5, 5, h + 0, 2);
    for (const y of [6, 22, 40]) rail(y);
    return p;
  }
  const step = kind === 'gate' ? 5 : 8;
  for (let x = 1; x < w; x += step) post(x, 2, h, kind === 'gate' ? 2 : 3);
  for (const y of kind === 'gate' ? [4, 16, 28, 41] : [7, 23, 40]) rail(y);
  // Each bar ends in a small point
  for (let x = 1; x < w; x += step) dot(p, x + 1, 1, 0xcfe4f8);
  if (kind === 'gate' && left) post(0, 0, h, 4);
  if (kind === 'gate' && right) {
    post(w - 5, 0, h, 4);
    for (let y = 21; y < 28; y++) for (let x = 2; x < 8; x++) dot(p, x, y, y === 21 || x === 2 ? 0xffe2a0 : (x === 4 || x === 5) && y > 22 && y < 26 ? 0x1c1420 : 0xc89040);
  }
  return p;
}

/** A narrow window high in the wall, with two bars. The light behind it is drawn apart. */
export function paintSlit(): Picture {
  const p = blank(13, 24);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 13; x++) {
      const frame = x < 2 || x > 10 || y < 2 || y > 21;
      const deep = x === 2 || y === 2;
      dot(p, x, y, frame ? ((x + y * 2) % 7 === 0 ? 0x32425e : x < 2 || y < 2 ? 0x7a96b8 : 0x44587a) : deep ? 0x0e1220 : 0x1c2438);
    }
  }
  for (const y of [7, 12, 17]) for (let x = 2; x < 11; x++) {
    dot(p, x, y, 0x9cc4e4);
    dot(p, x, y + 1, 0x3a4e74);
  }
  return p;
}
