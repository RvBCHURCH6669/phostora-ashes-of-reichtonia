import { hash2, Rng } from '../core/rng';
import type { GameMap } from '../world/map';
import type { Picture } from './bake';
import { dim, mix } from './colour';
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
  /** Colours of the leaves that drift through the air, if there are any. */
  leaves?: readonly number[];
}
export const THEMES: Record<string, Theme> = {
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

/** The whole floor of a map as one picture. */
export function paintFloor(map: GameMap, theme: Theme, seed: number): Picture {
  const p = blank(map.w * TW, map.h * TH);
  slabs(p, theme, seed);
  for (let cy = 0; cy < map.h; cy++) {
    for (let cx = 0; cx < map.w; cx++) {
      const c = map.cell(cx, cy);
      if (c === 'floor') continue;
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
      if (c !== 'floor' && c !== 'brick') continue;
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
    for (let i = 1; i <= 4; i++) if (inside(x, y - i)) return 10;
    return theme.wallHeight;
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
            let c = brickColour(gx + x, y, theme.wall, seed);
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
      out.push({ ...p, x: start * TW, y: cy * TH - H, base: (cy + 1) * TH });
    }
  }
  return out;
}

/** Small bricks, used both for walls and for the edging beside the lava. */
function brickColour(gx: number, y: number, colour: number, seed: number): number {
  const bw = 12;
  const bh = 6;
  const row = Math.floor(y / bh);
  const iny = y - row * bh;
  const x = gx + (row & 1 ? 6 : 0);
  const col = Math.floor(x / bw);
  const inx = x - col * bw;
  const r = hash2(col, row, seed);
  if (inx === bw - 1 || iny === bh - 1) return 0x2a1330;
  let k = 0.76 + r * 0.44;
  if (iny === 0) k *= 1.22;
  else if (iny === bh - 2) k *= 0.8;
  if (hash2(gx, y, seed + 3) > 0.92) k *= 0.82;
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
