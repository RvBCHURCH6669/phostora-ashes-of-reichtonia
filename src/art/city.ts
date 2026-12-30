import { hash2, Rng } from '../core/rng';
import { bake, mat, type Material, type Picture, type Shape } from './bake';
import { mix } from './colour';
import { clouds } from './noise';
import { blank, dot } from './tiles';

/** The size of the painted city, in art pixels, and the height its streets stand at. */
export const CITY_W = 960;
export const CITY_H = 440;
export const STREET = 300;
/** Where soldiers walk along the city wall. */
export const WALK = STREET + 40;

/** From deep shadow to the light of the burning sky, for things far away, in the middle and close by. */
const FAR = [0x2e0f30, 0x3a1335, 0x4a1a3b, 0x5f2342, 0x7c3049, 0xa1454f, 0xcf6a55];
const MID = [0x12061a, 0x1e0c26, 0x301432, 0x48203e, 0x68304a, 0x964a54, 0xd07a5e];
const NEAR = [0x08030f, 0x0f0617, 0x190a21, 0x28122d, 0x3e1c3a, 0x623046, 0xa65650];
const WINDOWS = [0xffb04a, 0xf0702a, 0xffdc8a];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

export interface Spot {
  x: number;
  y: number;
}
export interface CityLayer {
  picture: Picture;
  /** Places that burn, windows that flicker, and poles and walls where purple cloth hangs. */
  fires: Spot[];
  windows: (Spot & { c: number })[];
  flags: Spot[];
  banners: Spot[];
}

/** A phoenix with raised wings. W is lit, o is gold, x is in shadow. */
const PHOENIX = [
  '.W...................o.',
  '.WW.......WW........oo.',
  '.WWW.....WWoo......ooo.',
  'WWWWW.....Wo.x....oooox',
  '.WWWWW....Wo.....oooox.',
  'WWWWWWW...Wo...ooooooox',
  '.WWoWWWW.WWoo.oooxoox..',
  '..WWWoWWWWWoooooxooox..',
  '...WWWWoWWWoooxoooox...',
  '....WWWWWWWooooooox....',
  '......WWWWWooooox......',
  '........WWWoooo........',
  '.........WWoox.........',
  '........WWWooox........',
  '.......WW.Wo.oox.......',
  '......WW..Wo..oox......',
  '..........xx...........',
];

/** Paints buildings with one set of colours. A brightness of 0 is deep shadow and 1 is lit by the sky. */
class Mason {
  readonly layer: CityLayer = { picture: blank(CITY_W, CITY_H), fires: [], windows: [], flags: [], banners: [] };
  readonly rng: Rng;

  constructor(private readonly ramp: readonly number[], seed: number) {
    this.rng = new Rng(seed);
  }

  put(x: number, y: number, v: number): void {
    const n = this.ramp.length;
    const i = Math.floor(v * n + BAYER[(x & 3) + ((y & 3) << 2)]! * 0.6);
    dot(this.layer.picture, x, y, this.ramp[i < 0 ? 0 : i >= n ? n - 1 : i]!);
  }
  gold(x: number, y: number, v: number): void {
    dot(this.layer.picture, x, y, mix(0x5a2420, 0xffd07a, Math.max(0, Math.min(1, v))));
  }

  /** Stone blocks. The sky lights the top and one edge. */
  wall(x: number, y: number, w: number, h: number, v = 0.42): void {
    for (let j = 0; j < h; j++) {
      const row = Math.floor(j / 5);
      for (let i = 0; i < w; i++) {
        let k = v + 0.12 * (1 - j / h) + (hash2(Math.floor((x + i + (row % 2) * 4) / 8), y + row, 3) - 0.5) * 0.1;
        if (j % 5 === 4 || (x + i + (row % 2) * 4) % 8 === 7) k -= 0.1;
        if (i === 0) k += 0.12;
        if (i >= w - 2) k -= 0.14;
        if (j === 0) k = 0.86;
        this.put(x + i, y + j, k);
      }
    }
  }
  /** A flat ledge that sticks out. */
  ledge(x: number, y: number, w: number, h = 3): void {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) this.put(x + i, y + j, j === 0 ? 0.92 : j === h - 1 ? 0.2 : 0.58);
  }
  column(x: number, y: number, h: number, w = 4): void {
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5) / w;
      for (let j = 0; j < h; j++) this.put(x + i, y + j, 0.76 - Math.abs(u - 0.3) * 0.85 - (j / h) * 0.14);
    }
    for (let i = -1; i <= w; i++) {
      this.put(x + i, y, 0.9);
      this.put(x + i, y + 1, 0.55);
      this.put(x + i, y + h - 1, 0.6);
    }
  }
  /** A round-topped opening. */
  arch(x: number, y: number, w: number, h: number, lit = false): void {
    const r = w / 2;
    for (let i = -1; i <= w; i++) {
      for (let j = -1; j < h; j++) {
        const dx = i + 0.5 - r;
        const inside = j >= r ? Math.abs(dx) < r : Math.hypot(dx, j + 0.5 - r) < r;
        const rim = j >= r ? Math.abs(dx) < r + 1 : Math.hypot(dx, j + 0.5 - r) < r + 1;
        if (inside) {
          if (lit) dot(this.layer.picture, x + i, y + j, mix(0x3a1022, 0xf07a30, Math.max(0, j / h - 0.15)));
          else this.put(x + i, y + j, 0.03 + 0.1 * (j / h));
        } else if (rim) this.put(x + i, y + j, dx < 0 ? 0.72 : 0.5);
      }
    }
  }
  /** The triangle over a temple front. */
  pediment(x: number, y: number, w: number, h: number): void {
    for (let j = 0; j < h; j++) {
      const half = ((j + 1) / h) * (w / 2);
      for (let i = Math.floor(-half); i < half; i++) {
        const edge = half - Math.abs(i + 0.5);
        const relief = clouds(i * 0.4, j * 0.5, w, 2) > 0.5 && j > h * 0.4 ? 0.2 : 0;
        this.put(Math.round(x + w / 2 + i), y + j, edge < 2 ? (i < 0 ? 0.95 : 0.7) : 0.24 + relief);
      }
    }
    this.gold(Math.round(x + w / 2), y - 1, 1);
    this.gold(Math.round(x + w / 2), y - 2, 0.7);
  }
  window(x: number, y: number, w = 2, h = 4, chance = 0.5): void {
    const lit = this.rng.chance(chance);
    const c = this.rng.pick(WINDOWS);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (lit) dot(this.layer.picture, x + i, y + j, c);
      else this.put(x + i, y + j, 0.04);
    if (lit) this.layer.windows.push({ x: x + w / 2, y: y + h / 2, c });
  }

  dome(cx: number, y: number, r: number, h: number): void {
    for (let j = 0; j < h; j++) {
      const half = r * Math.sqrt(1 - ((h - j - 0.5) / h) ** 2);
      for (let i = Math.floor(-half); i < half; i++) {
        const u = (i + 0.5) / half;
        const rib = Math.abs(((Math.asin(Math.max(-1, Math.min(1, u))) / Math.PI + 0.5) * 9) % 1) < 0.16 ? -0.16 : 0;
        this.put(Math.round(cx + i), y + j, 0.72 - Math.abs(u + 0.35) * 0.5 - (j / h) * 0.12 + rib + (j < 2 ? 0.2 : 0));
      }
    }
    this.wall(Math.round(cx - 3), y - 7, 6, 8, 0.5);
    for (let k = 0; k < 4; k++) for (let i = -k; i <= k; i++) this.put(Math.round(cx + i), y - 11 + k, 0.8 - (i > 0 ? 0.3 : 0));
    for (let k = 1; k < 5; k++) this.gold(Math.round(cx), y - 11 - k, 1 - k * 0.12);
  }

  /** A Roman temple: steps, columns, a carved front, and sometimes a dome behind. */
  temple(cx: number, base: number, w: number, h: number, dome = 0): void {
    const x = Math.round(cx - w / 2);
    const top = base - h;
    const rise = Math.round(w * 0.21);
    if (dome) {
      const drum = Math.round(dome * 0.42);
      this.wall(Math.round(cx - dome), top - rise - drum + 4, dome * 2, drum + 14, 0.4);
      for (let i = -dome + 4; i < dome - 3; i += 7) this.arch(Math.round(cx + i), top - rise - drum + 8, 3, 7, this.rng.chance(0.5));
      this.ledge(Math.round(cx - dome - 1), top - rise - drum + 2, dome * 2 + 2);
      this.dome(cx, top - rise - drum - Math.round(dome * 0.72) + 2, dome - 1, Math.round(dome * 0.72));
    }
    for (let k = 0; k < 4; k++) this.ledge(x - 2 - k * 2, base - 6 + k * 2, w + 4 + k * 4, 2);
    for (let j = 0; j < h - 11; j++) for (let i = 1; i < w - 1; i++) this.put(x + i, top + 5 + j, 0.07);
    const door = Math.round(w * 0.16);
    this.arch(Math.round(cx - door / 2), base - 6 - Math.round(h * 0.55), door, Math.round(h * 0.55), true);
    const n = Math.max(4, Math.round(w / 9));
    for (let i = 0; i < n; i++) this.column(x + Math.round((i * (w - 4)) / (n - 1)), top + 5, h - 11);
    this.ledge(x - 2, top, w + 4, 5);
    this.pediment(x - 2, top - rise, w + 4, rise);
  }

  /** Three rows of arches bent round a circle, with a piece of the top torn out. */
  colosseum(cx: number, base: number, w: number, h: number): void {
    const r = w / 2;
    const row = h / 3.5;
    const roof = (u: number): number => (u > 0.12 ? base - h * (0.98 - Math.min(0.42, (u - 0.12) * 0.95)) + (hash2(Math.floor(u * 22), 4, 8) - 0.5) * 9 : base - h);
    // The far side of the ring, seen through the gap
    for (let x = Math.round(cx); x < cx + r - 3; x++) {
      const u = (x - cx) / r;
      for (let y = Math.round(base - h * 0.86 + u * u * 9); y < base - 8; y++) this.put(x, y, 0.2 + ((x >> 2) % 2 ? 0.05 : 0));
    }
    for (let x = Math.round(cx - r); x < cx + r; x++) {
      const u = (x + 0.5 - cx) / r;
      const bend = Math.sqrt(1 - u * u);
      const top = Math.round(roof(u));
      const drop = Math.round((1 - bend) * -5);
      for (let y = top; y < base + drop; y++) {
        const up = (base + drop - y) / row;
        const level = up - Math.floor(up);
        let v = 0.36 + bend * 0.2 - u * 0.2 + (hash2(x >> 2, y >> 1, 6) - 0.5) * 0.08;
        if (level > 0.88) v += 0.26;
        else if (level < 0.07) v -= 0.16;
        if (y - top < 1) v = 0.95;
        this.put(x, y, v);
      }
    }
    for (let level = 0; level < 4; level++) {
      for (let a = -82; a <= 82; a += 9.2) {
        const t = (a * Math.PI) / 180;
        const x = cx + Math.sin(t) * (r - 2);
        const wide = Math.max(1, Math.round(Math.cos(t) * 6));
        const y = Math.round(base - (level + 0.84) * row - (1 - Math.cos(t)) * 5);
        if (y < roof((x - cx) / r) + 4) continue;
        if (level === 3) this.window(Math.round(x - 1), y + 4, Math.min(2, wide), 3, 0.2);
        else this.arch(Math.round(x - wide / 2), y, wide, Math.round(row * 0.66), this.rng.chance(level === 0 ? 0.55 : 0.28));
      }
    }
    this.layer.fires.push({ x: cx + r * 0.42, y: base - h * 0.66 }, { x: cx + r * 0.72, y: base - h * 0.5 });
  }

  /** A steep northern house: stone below, plaster and dark beams above. */
  house(x: number, base: number, w: number, h: number, burning = false): void {
    const roof = Math.round(w * 0.92);
    const mid = Math.round(h * 0.4);
    this.wall(x, base - mid, w, mid, 0.3);
    for (let j = 0; j < h - mid; j++) {
      for (let i = 0; i < w; i++) {
        const cell = i % 9;
        const beam = i < 1 || i >= w - 1 || j < 1 || j >= h - mid - 1 || cell === 0 || (cell === j % 9 && (Math.floor(i / 9) + x) % 2 === 0) || (cell === 9 - (j % 9) && (Math.floor(i / 9) + x) % 2 === 1);
        this.put(x + i, base - h + j, beam ? 0.12 : 0.5 - (i / w) * 0.14);
      }
    }
    // The gable, with beams, under a roof that hangs over
    for (let j = 0; j < roof; j++) {
      const half = ((j + 1) / roof) * (w / 2 + 2);
      for (let i = Math.floor(-half); i < half; i++) {
        const edge = half - Math.abs(i + 0.5);
        const X = Math.round(x + w / 2 + i);
        if (burning && j < roof * 0.5 + hash2(X, 3, w) * 7 && i > -half * 0.4) continue;
        this.put(X, base - h - roof + j, edge < 2.2 ? (i < 0 ? 0.88 : 0.6) : (j - 3) % 9 === 0 || Math.abs(i) < 1 || Math.abs(Math.abs(i) - (roof - j) * 0.5) < 0.7 ? 0.12 : 0.42);
      }
    }
    for (let i = 4; i < w - 4; i += 9) {
      this.window(x + i, base - h + 3, 3, 4, 0.55);
      if (mid > 9) this.window(x + i, base - mid + 4, 2, 4, 0.35);
    }
    if (w > 14 && !burning) this.window(Math.round(x + w / 2) - 1, base - h - Math.round(roof * 0.38), 2, 4, 0.6);
    if (burning) this.layer.fires.push({ x: x + w * 0.62, y: base - h - roof * 0.42 });
  }

  /** A tall northern tower ending in a needle. */
  spire(x: number, base: number, w: number, h: number, needle: number): void {
    this.wall(x, base - h, w, h, 0.36);
    for (const i of [2, w - 4]) for (let j = 9; j < h - 6; j += 17) this.window(x + i, base - h + j, 2, 7, 0.4);
    for (let j = 0; j < h; j += 17) this.ledge(x - 1, base - h + j, w + 2, 2);
    for (const i of [-1, w - 1]) for (let j = 0; j < 9; j++) this.put(x + i + (i < 0 ? 0 : 1), base - h - j, i < 0 ? 0.8 : 0.4);
    for (let j = 0; j < needle; j++) {
      const half = ((j + 1) / needle) * (w / 2);
      for (let i = Math.floor(-half); i < half; i++) this.put(Math.round(x + w / 2 + i), base - h - needle + j, (i < 0 ? 0.74 : 0.26) - (j % 6 === 5 ? 0.12 : 0));
      if (j % 7 === 6) {
        this.put(Math.round(x + w / 2 - half - 1), base - h - needle + j, 0.8);
        this.put(Math.round(x + w / 2 + half), base - h - needle + j, 0.45);
      }
    }
    for (let k = 0; k < 4; k++) this.gold(Math.round(x + w / 2) - (k % 2), base - h - needle - k, 1 - k * 0.15);
  }

  roundTower(cx: number, base: number, r: number, h: number): void {
    for (let i = -r; i < r; i++) {
      const u = (i + 0.5) / r;
      for (let j = 0; j < h; j++) this.put(cx + i, base - h + j, 0.56 - Math.abs(u + 0.35) * 0.4 - (j % 6 === 5 ? 0.07 : 0));
    }
    this.ledge(cx - r - 2, base - h - 1, r * 2 + 4, 4);
    const cone = Math.round(r * 2.5);
    for (let j = 0; j < cone; j++) {
      const half = ((j + 1) / cone) * (r + 3);
      for (let i = Math.floor(-half); i < half; i++) this.put(Math.round(cx + i), base - h - 1 - cone + j, 0.66 - Math.abs((i + 0.5) / half + 0.4) * 0.42 - (j % 5 === 4 ? 0.1 : 0));
    }
    for (let j = 8; j < h - 6; j += 18) this.window(cx - 3, base - h + j, 2, 6, 0.6);
    this.layer.flags.push({ x: cx, y: base - h - 1 - cone });
  }

  /** A great arch for victories, with a carved top. */
  triumph(cx: number, base: number, w: number, h: number): void {
    const x = Math.round(cx - w / 2);
    this.wall(x, base - h, w, h, 0.44);
    const big = Math.round(w * 0.3);
    const small = Math.round(w * 0.15);
    this.arch(Math.round(cx - big / 2), base - Math.round(h * 0.62), big, Math.round(h * 0.62), true);
    for (const s of [-1, 1]) this.arch(Math.round(cx + s * w * 0.31 - small / 2), base - Math.round(h * 0.4), small, Math.round(h * 0.4), true);
    for (const u of [0.02, 0.27, 0.69, 0.94]) this.column(x + Math.round(u * w), base - Math.round(h * 0.7), Math.round(h * 0.7), 3);
    this.ledge(x - 2, base - Math.round(h * 0.74), w + 4, 4);
    this.ledge(x - 2, base - h - 1, w + 4, 4);
    for (let i = 5; i < w - 5; i += 2) if (hash2(i, 2, w) > 0.35) this.put(x + i, base - Math.round(h * 0.86), 0.16);
    this.phoenix(cx, base - h - 1);
  }

  /** The bird of Reichtonia with raised wings, cast in gold. Its feet stand on the spot given. */
  phoenix(cx: number, y: number): void {
    PHOENIX.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (c === '.') return;
        this.gold(cx - 11 + i, y - PHOENIX.length + j, c === 'W' ? 1 : c === 'o' ? 0.66 : 0.3);
      }),
    );
  }
  /** A tall carved column with the phoenix on top. */
  pillar(cx: number, base: number, h: number, w = 8): void {
    this.wall(cx - w, base - 12, w * 2, 12, 0.46);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const u = (i + 0.5) / w;
        const band = (j + i * 0.7) % 9 < 1 ? 0.2 : hash2(cx + i, base - j, 2) > 0.74 ? -0.12 : 0;
        this.put(cx - w / 2 + i, base - 12 - j, 0.68 - Math.abs(u - 0.3) * 0.7 + band);
      }
    }
    this.ledge(cx - w / 2 - 2, base - 13 - h, w + 4, 4);
    this.phoenix(cx, base - 13 - h);
  }

  /** Two rows of arches marching over the hills. One stretch has fallen. */
  aqueduct(y: number, h: number, from: number, to: number, gap: [number, number]): void {
    const step = 17;
    for (let x = from; x < to; x++) {
      const near = Math.min(Math.abs(x - gap[0]), Math.abs(x - gap[1]));
      if (x > gap[0] && x < gap[1]) continue;
      const top = near < 9 ? Math.round((9 - near) * 1.6 + hash2(x, 1, 4) * 5) : 0;
      for (let j = top; j < h; j++) {
        const up = j < h * 0.36 ? j - 4 : j - h * 0.36 - 3;
        const r = 6.2;
        const u = Math.abs(((x - from) % step) - step / 2 + 0.5);
        const hole = up > r ? u < r : up > 0 && Math.hypot(u, r - up) < r;
        if (hole) continue;
        this.put(x, y + j, j === top || Math.abs(j - h * 0.36) < 1 ? 0.9 : 0.42 - (j / h) * 0.2 + (hash2(x >> 2, j >> 1, 9) - 0.5) * 0.1);
      }
    }
  }

  /** Hills with a dark fir forest along the ridge. */
  forest(base: number, tall: number, from = 0, to = CITY_W): void {
    const ridge = (x: number): number => base - clouds(x * 0.011, 2, this.rng.int(3, 3), 3) * tall;
    for (let x = from; x < to; x++) for (let y = Math.round(ridge(x)); y < CITY_H; y++) this.put(x, y, 0.14 + clouds(x * 0.06, y * 0.1, 4, 2) * 0.14);
    for (let x = from; x < to; x += this.rng.int(3, 7)) {
      const h = this.rng.int(9, 20);
      const y = Math.round(ridge(x)) + 4;
      for (let j = 0; j < h; j++) {
        const half = (((j % 6) + 2) / 8 + j / h) * h * 0.17;
        for (let i = Math.floor(-half); i <= half; i++) this.put(x + i, y - h + j, i < -half * 0.3 ? 0.42 : 0.1);
      }
    }
  }
}

/** Far hills: forest, an aqueduct, and the shapes of temples in the haze. */
export function farCity(): CityLayer {
  const m = new Mason(FAR, 4);
  m.forest(STREET - 30, 46);
  m.temple(560, STREET - 24, 44, 26, 13);
  m.spire(386, STREET - 20, 12, 58, 40);
  m.spire(404, STREET - 20, 12, 48, 34);
  m.aqueduct(STREET - 62, 60, 0, 318, [214, 246]);
  m.aqueduct(STREET - 62, 60, 640, CITY_W, [772, 800]);
  m.roundTower(470, STREET - 16, 8, 44);
  m.pillar(520, STREET - 14, 50, 6);
  for (let x = 330; x < 640; x += m.rng.int(17, 24)) m.house(x, STREET, m.rng.int(13, 19), m.rng.int(20, 34));
  // Nothing may flutter behind the name of the game
  m.layer.flags.length = 0;
  return m.layer;
}

/** The burning heart of the city, where Roman stone stands among steep northern roofs. */
export function midCity(): CityLayer {
  const m = new Mason(MID, 11);
  const S = STREET + 22;
  const { rng } = m;
  const row = (from: number, to: number, base: number, tall: number): void => {
    for (let x = from; x < to; ) {
      const w = rng.pick([15, 18, 20, 24]);
      m.house(x, base + rng.int(-3, 3), w, rng.int(tall - 8, tall + 8), rng.chance(0.13));
      x += w + rng.int(-2, 3);
    }
  };
  row(0, 236, S - 14, 40);
  row(350, 612, S - 12, 38);
  row(716, CITY_W, S - 14, 40);
  m.spire(186, S, 17, 92, 58);
  m.spire(208, S, 17, 76, 48);
  m.roundTower(760, S, 13, 82);
  m.pillar(362, S + 2, 84);
  m.colosseum(290, S + 4, 128, 74);
  m.temple(668, S + 2, 84, 42, 31);
  m.triumph(500, S + 4, 74, 58);
  m.pillar(606, S + 2, 70);
  m.spire(790, S, 16, 70, 50);
  m.temple(120, S + 4, 74, 40);
  m.temple(860, S + 4, 80, 42, 24);
  row(388, 456, S + 14, 26);
  row(546, 596, S + 14, 24);
  row(0, 84, S + 14, 26);
  row(166, 232, S + 14, 24);
  row(722, 806, S + 14, 26);
  row(906, CITY_W, S + 14, 26);
  return m.layer;
}

/** The city wall in front, with square towers under tiled roofs. */
export function nearWall(): CityLayer {
  const m = new Mason(NEAR, 21);
  m.wall(0, WALK, CITY_W, CITY_H - WALK, 0.3);
  m.ledge(0, WALK - 1, CITY_W, 3);
  for (let x = 0; x < CITY_W; x += 26) m.arch(x + 9, WALK + 22, 8, 16, (x / 26) % 5 === 2);
  for (const x of [268, 444, 516, 692]) {
    // A tower with an arched door, a flat top and a low tiled roof
    m.wall(x - 17, WALK - 26, 34, CITY_H - WALK + 26, 0.36);
    m.ledge(x - 20, WALK - 28, 40, 4);
    for (let j = 0; j < 12; j++) for (let i = -21 + j; i < 21 - j; i++) m.put(x + i, WALK - 29 - j, (i < 0 ? 0.62 : 0.34) - ((i + 40) % 4 === 0 ? 0.16 : 0));
    for (const i of [-9, 5]) m.arch(x + i, WALK - 19, 5, 11, true);
    m.layer.flags.push({ x, y: WALK - 41 });
    m.layer.banners.push({ x, y: WALK + 2 });
  }
  for (const x of [226, 330, 392, 568, 630, 734]) m.layer.fires.push({ x, y: WALK - 6 });
  // Bowls for the watch fires
  for (const f of m.layer.fires) for (let j = 0; j < 6; j++) for (let i = -5 + Math.max(0, j - 1); i <= 5 - Math.max(0, j - 1); i++) m.put(f.x + i, f.y + j, j === 0 ? 0.95 : i < 0 ? 0.6 : 0.2);
  return m.layer;
}

/** A bronze and marble legionary as tall as a tower, with spear, shield and crested helmet. */
export function statue(mirror: boolean): Picture {
  const stone: Material = { ramp: [0x0c0514, 0x1a0b22, 0x2e1532, 0x4a2440, 0x6e384c, 0x9c5254, 0xd88464] };
  const cloth: Material = { ...stone, pattern: (_, v) => Math.sin(v * 7) * 0.16 };
  const plate: Material = { ...stone, pattern: (_u, _v, w) => (Math.abs(((w * 9 + 9) % 1) - 0.5) > 0.38 ? -0.22 : 0.06) };
  const bronze = mat(0xb07a3c, { shine: 0.3 });
  const dark = mat(0x3a1a30);
  const limb = (a: [number, number, number], b: [number, number, number], ra: number, rb: number, m: Material, part: number): Shape => ({ k: 'tube', a, b, ra, rb, m, part });
  const s: Shape[] = [
    // The block it stands on
    { k: 'box', c: [0, 0, 0.16], r: [0.62, 0.42, 0.16], m: stone, part: 1 },
    { k: 'box', c: [0, 0, 0.36], r: [0.5, 0.34, 0.05], m: stone, part: 2 },
    // Legs, one step forward
    limb([0.15, 0.1, 0.45], [0.16, 0.12, 0.92], 0.075, 0.1, stone, 3),
    limb([0.16, 0.12, 0.92], [0.12, 0, 1.36], 0.1, 0.13, stone, 3),
    limb([-0.17, -0.08, 0.45], [-0.17, -0.06, 0.92], 0.075, 0.1, stone, 4),
    limb([-0.17, -0.06, 0.92], [-0.12, 0, 1.36], 0.1, 0.13, stone, 4),
    { k: 'egg', c: [0.15, 0.18, 0.45], r: [0.08, 0.16, 0.06], m: bronze, part: 5 },
    { k: 'egg', c: [-0.17, 0, 0.45], r: [0.08, 0.16, 0.06], m: bronze, part: 6 },
    // Skirt of straps, banded plates, shoulders
    { k: 'drum', c: [0, 0, 1.28], r: 0.3, h: 0.17, top: 0.8, m: { ...stone, pattern: (u, v) => (Math.sin(Math.atan2(v, u) * 16) > 0.2 ? 0.1 : -0.2) }, part: 7 },
    { k: 'egg', c: [0, 0, 1.68], r: [0.29, 0.2, 0.34], m: plate, part: 8 },
    { k: 'drum', c: [0, 0, 1.46], r: 0.245, h: 0.035, m: bronze, part: 9 },
    { k: 'egg', c: [0.31, 0, 1.87], r: [0.15, 0.16, 0.13], m: plate, part: 10 },
    { k: 'egg', c: [-0.31, 0, 1.87], r: [0.15, 0.16, 0.13], m: plate, part: 11 },
    // Cloak down the back
    limb([0.2, -0.2, 1.86], [0.34, -0.3, 0.6], 0.12, 0.17, cloth, 12),
    limb([-0.2, -0.2, 1.86], [-0.3, -0.3, 0.6], 0.12, 0.17, cloth, 12),
    limb([0, -0.22, 1.88], [0, -0.32, 0.56], 0.14, 0.19, cloth, 12),
    // Spear arm raised, shield arm low
    limb([-0.35, 0, 1.84], [-0.56, 0.12, 1.62], 0.085, 0.075, stone, 13),
    limb([-0.56, 0.12, 1.62], [-0.6, 0.24, 1.92], 0.072, 0.06, stone, 13),
    limb([0.36, 0, 1.84], [0.44, 0.08, 1.46], 0.085, 0.075, stone, 14),
    limb([-0.6, 0.26, 0.42], [-0.6, 0.26, 2.78], 0.026, 0.026, bronze, 15),
    limb([-0.6, 0.26, 2.76], [-0.6, 0.26, 3.08], 0.07, 0.004, bronze, 16),
    // Head and helmet
    limb([0, 0, 1.96], [0, 0.02, 2.1], 0.085, 0.08, stone, 17),
    { k: 'egg', c: [0, 0.03, 2.2], r: [0.12, 0.135, 0.155], m: stone, part: 18 },
    { k: 'egg', c: [0, 0, 2.25], r: [0.15, 0.17, 0.14], m: bronze, part: 19 },
    { k: 'box', c: [0, 0.12, 2.26], r: [0.15, 0.07, 0.02], m: bronze, part: 20 },
    { k: 'egg', c: [0.115, 0.08, 2.13], r: [0.03, 0.06, 0.08], m: bronze, part: 21 },
    { k: 'egg', c: [-0.115, 0.08, 2.13], r: [0.03, 0.06, 0.08], m: bronze, part: 22 },
    { k: 'dab', c: [0.05, 0.17, 2.2], r: 0.022, m: dark },
    { k: 'dab', c: [-0.05, 0.17, 2.2], r: 0.022, m: dark },
    // The tall curved shield
    { k: 'egg', c: [0.42, 0.3, 1.14], r: [0.28, 0.09, 0.56], m: stone, part: 23 },
    { k: 'box', c: [0.42, 0.3, 1.14], r: [0.26, 0.06, 0.48], m: stone, part: 23 },
    { k: 'egg', c: [0.42, 0.4, 1.14], r: [0.085, 0.05, 0.085], m: bronze, part: 24 },
    limb([0.42, 0.385, 1.3], [0.42, 0.385, 1.55], 0.02, 0.02, bronze, 25),
    limb([0.42, 0.385, 0.98], [0.42, 0.385, 0.73], 0.02, 0.02, bronze, 25),
    limb([0.52, 0.38, 1.2], [0.63, 0.35, 1.36], 0.02, 0.02, bronze, 26),
    limb([0.32, 0.38, 1.2], [0.21, 0.35, 1.36], 0.02, 0.02, bronze, 27),
  ];
  // The crest, from brow to neck
  for (let i = 0; i <= 10; i++) {
    const a = -1 + i * 0.27;
    s.push({ k: 'egg', c: [0, -Math.sin(a) * 0.23, 2.25 + Math.cos(a) * 0.25], r: [0.035, 0.06, 0.07], m: mat(0xb03040), part: 28 });
  }
  return bake(s, { w: 72, h: 128, ox: 36, oy: 118, ppm: 36, facing: mirror ? 0.4 : -0.4, camera: 0.1, outline: 0x08030f });
}
