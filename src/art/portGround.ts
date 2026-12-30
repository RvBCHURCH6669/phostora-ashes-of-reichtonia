import { hash2 } from '../core/rng';
import type { Decor, MapData } from '../world/map';
import { crescent } from './athanor';
import { blades, H, paved, soft, W, type Dot } from './cityGround';
import { dim, mix } from './colour';
import { knotwork } from './knot';
import { clouds } from './noise';

// The ground of Athanor: pale paving, lawns with a kerb, and what the city has laid out on them for a thousand years:
// mosaics of the moon, long pools, gardens in patterns. The sea is not painted here. It moves.

const TW = 16;
const TH = 12;
const DEEP = 0x3a66b8;
const PALE = 0xf2eef0;
const GOLD = 0xd8b058;

const TILES: Record<string, Dot> = {
  o: paved([0xd6d0d2, 0xe0dad8, 0xcac6cc, 0xdcd4cc], 16, 8, 0xa6a2b0, 21, 1),
  p: paved([0xe6e1e4, 0xf0ebea, 0xdcd8e0, 0xeae2da], 32, 24, 0xb4b0c0, 23),
  q: (() => {
    const v = soft(0.03, 0.1, 27);
    return (x, y) => {
      const row = Math.floor(y / 8);
      const X = x + hash2(row, 1, 3) * 90;
      const col = Math.floor(X / 48);
      if (y % 8 === 7 || X - col * 48 < 1) return 0x7c5e48;
      const nail = X - col * 48 > 2 && X - col * 48 < 4 && y % 8 === 3;
      return nail ? 0x6a5650 : dim(mix(0xb49068, 0xcaa880, hash2(col, row, 5)), (0.86 + v(x, y) * 0.24) * (y % 8 === 0 ? 1.1 : 1) * (0.96 + hash2(x >> 2, y, 7) * 0.07));
    };
  })(),
  g: blades(0x5a8e42, 0x82ae52, 0x6a8a48, 5, 24),
  T: blades(0x4a7c3a, 0x6c9a48, 0x5a7a40, 9),
  r: (() => {
    const v = soft(0.05, 0.07, 31, 3);
    return (x, y) => dim(mix(0xe0d2b4, 0xcdbd9c, v(x, y)), 0.92 + hash2(x, y, 32) * 0.13);
  })(),
};
const sheets = new Map<string, Uint32Array>();
function sheet(letter: string): Uint32Array {
  const key = TILES[letter] ? letter : 'o';
  let t = sheets.get(key);
  if (t) return t;
  t = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[y * W + x] = TILES[key]!(x, y);
  sheets.set(key, t);
  return t;
}
/** The running key pattern, eight pixels high. */
const KEY = ['11111111', '10000001', '10111101', '10100101', '10101101', '10100001', '10111111', '10000000'];
const meander = (u: number, v: number): boolean => KEY[v & 7]![((Math.floor(u) % 8) + 8) % 8] === '1';

/** One pixel of a picture on the ground, or -1 where the paving shows. `x` and `y` are pixels from its corner or middle. */
type Laid = (x: number, y: number) => number;
const LAID: Record<Decor['kind'], (d: Decor) => Laid> = {
  /** A long carpet of stone: the key along both sides, and moons in diamonds down the middle. */
  runner: (d) => {
    const w = Math.round(d.w! * TW);
    const h = Math.round(d.h! * TH);
    const mark = medallion(13);
    return (x, y) => {
      const u = Math.min(x, w - 1 - x);
      const v = Math.min(y, h - 1 - y);
      const e = Math.min(u, v);
      if (e < 1) return dim(PALE, 0.72);
      if (e < 3) return dim(DEEP, 0.96);
      if (e < 13) {
        const along = u < v ? y : x;
        const across = e - 4;
        return across < 0 || across > 7 ? dim(PALE, 0.98) : meander(along, across) ? dim(DEEP, 1) : dim(PALE, 1);
      }
      if (e < 15) return dim(GOLD, 0.98);
      const n = Math.round((y - h / 2) / 74);
      const cy = y - h / 2 - n * 74;
      const cx = x - w / 2;
      const m = Math.abs(n) % 2 ? -1 : mark(cx, cy);
      if (m >= 0) return m;
      const k = Math.abs(cx) / 34 + Math.abs(cy) / 26;
      if (k < 1) return k > 0.86 ? dim(DEEP, 1.02) : k > 0.78 ? dim(GOLD, 1) : dim(0xc4d2ee, 0.98 + (Math.floor((cx + cy) / 6) & 1) * 0.05);
      return -1;
    };
  },
  /** A great round mosaic. */
  rosette: (d) => {
    const R = d.r!;
    const mark = medallion(R * 6.4);
    return (px, py) => {
      const [x, y] = [px / TW, py / TH];
      const q = Math.hypot(x, y) / R;
      if (q > 1) return -1;
      const a = Math.atan2(y, x);
      if (q > 0.975) return dim(PALE, 0.7);
      if (q > 0.95) return dim(DEEP, 0.98);
      if (q > 0.95 - 10 / (R * 14)) {
        const v = Math.floor((0.95 - q) * R * 14) - 1;
        const turns = Math.round((R * 14 * Math.PI * 2 * 0.9) / 8);
        return v < 0 || v > 7 ? PALE : meander((a / (Math.PI * 2) + 0.5) * turns * 8, v) ? DEEP : PALE;
      }
      if (q > 0.7) {
        // Leaves of blue and white, sixteen of them
        const n = 16;
        const u = (a / (Math.PI * 2)) * n;
        const f = Math.abs(u - Math.round(u)) * 2;
        const leaf = f < Math.sin(((q - 0.7) / 0.25) * Math.PI) * 0.86;
        const stone = 0.94 + hash2(px >> 2, py >> 2, 3) * 0.09;
        return dim(leaf ? (f < 0.12 ? GOLD : Math.round(u) & 1 ? 0x7a9cd8 : 0xb8cbee) : 0xeae4e2, stone);
      }
      if (q > 0.66) return dim(GOLD, 1);
      if (q > 0.56) return knotwork((a / (Math.PI * 2)) * Math.round(R * 2.4) * 25, Math.floor(((q - 0.56) / 0.1) * 10), 10, 0xf0ecf0, DEEP);
      if (q > 0.53) return dim(GOLD, 0.94);
      const m = mark(px, py);
      return m >= 0 ? m : dim(0x3158a8, 0.94 + hash2(px >> 2, py >> 2, 5) * 0.12);
    };
  },
  /** Still water in a marble rim, with lilies. */
  pool: (d) => {
    const w = Math.round(d.w! * TW);
    const h = Math.round(d.h! * TH);
    return (x, y) => {
      const e = Math.min(x, w - 1 - x, (y * TW) / TH, ((h - 1 - y) * TW) / TH);
      if (e < 6) return dim(PALE, e < 1 ? 0.74 : e > 4.8 ? 0.8 : 1.03);
      if (y < 13) return dim(0x7a86a8, y < 11 ? 0.9 : 0.6);
      const gx = Math.floor(x / 23);
      const gy = Math.floor(y / 17);
      if (hash2(gx, gy, 7) > 0.56) {
        const [cx, cy] = [gx * 23 + 7 + hash2(gx, gy, 8) * 9, gy * 17 + 5 + hash2(gx, gy, 9) * 7];
        const q = Math.hypot(x - cx, (y - cy) * 1.4);
        if (q < 1.6 && hash2(gx, gy, 10) > 0.4) return 0xffd8e8;
        if (q < 5 && Math.abs(Math.atan2(y - cy, x - cx) - 0.6) > 0.3) return dim(0x5a9a52, 0.9 + (cx - x) * 0.03);
      }
      const wave = Math.sin(y * 0.55 + clouds(x * 0.06, y * 0.09, 3, 2) * 9);
      return wave > 0.9 ? 0xb4e0f0 : mix(0x2f74ac, 0x5aa6cc, y / h + clouds(x * 0.05, y * 0.1, 5, 2) * 0.4 - 0.2);
    };
  },
  /** A garden in four parts, hedges in a pattern, with a round place in the middle. */
  parterre: (d) => {
    const w = d.w! * TW;
    const h = d.h! * TH;
    const look = d.look ?? 0;
    const flowers = [[0xf07a90, 0xf8c0d0], [0xe8b040, 0xfce8a0], [0xa878d8, 0xd8c0f4], [0xf4f0f8, 0xc8d4f0]];
    return (x, y) => {
      const [mx, my] = [(x - w / 2) / TW, (y - h / 2) / TH];
      const e = Math.min(x / TW, (w - x) / TW, y / TH, (h - y) / TH);
      const hedge = (k: number): number => dim(0x3f7a3c, 0.66 + k * 0.5 + hash2(x >> 1, y >> 1, 9) * 0.26);
      const round = Math.hypot(mx, my);
      const ring = Math.min(d.w!, d.h!) * 0.22;
      const gravel = (): number => dim(0xe2d4b6, 0.92 + hash2(x, y, 32) * 0.13);
      if (e < 0.12) return dim(0x2c5a34, 0.8);
      if (Math.abs(mx) < 0.75 || Math.abs(my) < 0.75) return round < ring && round > ring - 0.2 ? dim(PALE, 1) : gravel();
      if (round < ring) return gravel();
      if (e < 0.7) return hedge(e);
      if (round < ring + 0.5) return hedge(round - ring);
      // Each quarter: a hedge that curls, and one kind of flower inside
      const [qx, qy] = [Math.abs(mx) - d.w! * 0.27, Math.abs(my) - d.h! * 0.27];
      const a = Math.atan2(qy, qx);
      const r = Math.hypot(qx, qy * 1.1);
      const curl = look % 2 ? Math.abs(((r * 1.15 - a / Math.PI + 9) % 1) - 0.5) < 0.17 : Math.min(Math.abs(qx - qy), Math.abs(qx + qy)) < 0.24 || Math.abs(r - 1.3) < 0.2;
      if (curl) return hedge(0.5);
      const part = (mx > 0 ? 1 : 0) + (my > 0 ? 2 : 0);
      const [f, g] = flowers[(part + look) % 4]!;
      const v = hash2(x >> 1, y >> 1, 12);
      return v > 0.6 ? dim(v > 0.84 ? g! : f!, 0.92 + hash2(x, y, 5) * 0.16) : dim(0x5a9048, 0.8 + v * 0.5);
    };
  },
  /** One bed of flowers with a stone edge. */
  bed: (d) => {
    const w = d.w! * TW;
    const h = d.h! * TH;
    const [f, g] = [[0xf07a90, 0xfcd0dc], [0xe8b040, 0xfff0b0], [0x9a6ad0, 0xd8c0f4], [0x5a8ae0, 0xc8dcfc]][(d.look ?? 0) % 4]!;
    return (x, y) => {
      const e = Math.min(x, w - 1 - x, y, h - 1 - y);
      if (e < 3) return dim(PALE, e < 1 ? 0.76 : 1.02);
      const v = hash2(x >> 1, y >> 1, 14);
      const row = Math.sin((x + y * 0.4) * 0.28) > -0.2;
      return v > (row ? 0.4 : 0.86) ? dim(v > 0.82 ? g! : f!, 0.9 + hash2(x, y, 5) * 0.2) : dim(0x4a8444, 0.7 + v * 0.6);
    };
  },
  /** Broad low steps. */
  steps: () => (_x, y) => dim(PALE, [0.72, 0.9, 1, 1.02, 1.05][y % 5]!),
  gravel: (d) => {
    const way = d.way!;
    return (px, py) => {
      const [x, y] = [px / TW, py / TH];
      let best = 99;
      for (let i = 1; i < way.length; i++) {
        const [a, b] = [way[i - 1]!, way[i]!];
        const [dx, dy] = [b[0]! - a[0]!, b[1]! - a[1]!];
        const k = Math.max(0, Math.min(1, ((x - a[0]!) * dx + (y - a[1]!) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(x - a[0]! - dx * k, y - a[1]! - dy * k));
      }
      const e = d.r! - best + (hash2(px >> 1, py >> 1, 4) - 0.5) * 0.12;
      return e < 0 ? -1 : e < 0.16 ? dim(0xf0e8dc, 0.94) : dim(0xe0d2b4, 0.9 + hash2(px, py, 32) * 0.14);
    };
  },
};
/** The moon and the dagger in white on blue, as large as asked. */
function medallion(r: number): Laid {
  const n = Math.ceil(r);
  const size = n * 2 + 1;
  const px = new Int32Array(size * size).fill(-1);
  crescent((x, y, c) => {
    const [X, Y] = [Math.round(x), Math.round(-y)];
    if (Math.abs(X) <= n && Math.abs(Y) <= n) px[(Y + n) * size + X + n] = c;
  }, 0, 0, Math.round(r * 0.8));
  return (x, y) => {
    const [X, Y] = [Math.round(x), Math.round(y / 0.8)];
    return Math.abs(X) > n || Math.abs(Y) > n ? -1 : px[(Y + n) * size + X + n]!;
  };
}
const reach = (d: Decor): [number, number, number, number] => {
  if (d.kind === 'rosette') return [d.x - d.r!, d.y - d.r!, d.x + d.r!, d.y + d.r!];
  if (d.kind === 'gravel') {
    const [xs, ys] = [d.way!.map((p) => p[0]!), d.way!.map((p) => p[1]!)];
    return [Math.min(...xs) - d.r! - 1, Math.min(...ys) - d.r! - 1, Math.max(...xs) + d.r! + 1, Math.max(...ys) + d.r! + 1];
  }
  return [d.x, d.y, d.x + d.w!, d.y + d.h!];
};

/** A rectangle of the ground, in pixels of the map. Where there is sea nothing is painted. */
export function paintPort(map: MapData, x0: number, y0: number, w: number, h: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  const { rows } = map;
  const at = (cx: number, cy: number): string => rows[Math.max(0, Math.min(rows.length - 1, cy))]?.[Math.max(0, cx)] ?? 'g';
  // What stands here keeps the light away. Light comes from the upper left
  const N = 4;
  const gw = Math.ceil(w / N) + 2;
  const gh = Math.ceil(h / N) + 2;
  const dark = new Float32Array(gw * gh).fill(1);
  const cast = (x1: number, y1: number, x2: number, y2: number, k: number, soft: number, oval = false): void => {
    for (let j = Math.max(0, Math.floor((y1 * TH - y0) / N) - 1); j < Math.min(gh, (y2 * TH - y0) / N + 1); j++) for (let i = Math.max(0, Math.floor((x1 * TW - x0) / N) - 1); i < Math.min(gw, (x2 * TW - x0) / N + 1); i++) {
      const [x, y] = [(x0 + i * N) / TW, (y0 + j * N) / TH];
      let e: number;
      if (oval) e = (1 - Math.hypot((x - (x1 + x2) / 2) / ((x2 - x1) / 2), (y - (y1 + y2) / 2) / ((y2 - y1) / 2))) * 2;
      else e = Math.min(x - x1, x2 - x, y - y1, y2 - y) / soft;
      if (e <= 0) continue;
      const at = j * gw + i;
      dark[at] = Math.min(dark[at]!, 1 - k * Math.min(1, e));
    }
  };
  for (const o of map.objects) {
    if (o.type === 'building') cast(o.x - 0.3, o.y - Number(o.d), o.x + Number(o.w) + Math.min(2.4, Number(o.h) * 0.42), o.y + 0.7, 0.34, 0.7);
    else if (o.type === 'tree') cast(o.x - 1.3, o.y - 0.8, o.x + 2, o.y + 1, 0.34, 1, true);
    else if (o.type === 'bush' || o.type === 'column' || o.type === 'stall' || o.type === 'cargo') cast(o.x - 0.8, o.y - 0.5, o.x + 1.2, o.y + 0.6, 0.26, 1, true);
  }
  const laid = (map.decor ?? []).map((d) => ({ d, box: reach(d) })).filter(({ box }) => box[2] * TW > x0 && box[0] * TW < x0 + w && box[3] * TH > y0 && box[1] * TH < y0 + h).map(({ d, box }) => ({ box, free: d.kind === 'gravel', round: d.kind === 'rosette', x: Math.round(d.x * TW), y: Math.round(d.y * TH), at: LAID[d.kind](d) }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x0 + x;
    const Y = y0 + y;
    const [cx, cy] = [Math.floor(X / TW), Math.floor(Y / TH)];
    const c = at(cx, cy);
    if (c === 'S') continue;
    let v = sheet(c)[(((Y % H) + H) % H) * W + (((X % W) + W) % W)]!;
    const [ix, iy] = [X - cx * TW, Y - cy * TH];
    const green = c === 'g' || c === 'T';
    if (green) {
      // A white kerb where a lawn ends, and its shadow on the grass
      const n = !'gTS'.includes(at(cx, cy - 1)) ? iy : 99;
      const s = !'gTS'.includes(at(cx, cy + 1)) ? TH - 1 - iy : 99;
      const l = !'gTS'.includes(at(cx - 1, cy)) ? ix : 99;
      const r = !'gTS'.includes(at(cx + 1, cy)) ? TW - 1 - ix : 99;
      const e = Math.min(n, s, l, r);
      if (e < 3) v = dim(0xf4f0f2, e === s ? [0.78, 0.92, 1.03][e]! : [0.98, 1.03, 0.86][e]!);
      else if (Math.min(n, l) < 5) v = dim(v, 0.78);
    } else if (c === 'o' || c === 'p') {
      // Between the small stones and the large slabs runs a band of blue
      const other = c === 'o' ? 'p' : 'o';
      const e = Math.min(at(cx, cy - 1) === other ? iy : 99, at(cx, cy + 1) === other ? TH - 1 - iy : 99, at(cx - 1, cy) === other ? ix : 99, at(cx + 1, cy) === other ? TW - 1 - ix : 99);
      if (e < 4 && c === 'p') v = e < 1 ? dim(PALE, 0.74) : dim(0x9ab0dc, 0.98);
    }
    for (const l of laid) {
      if (X < l.box[0] * TW || X >= l.box[2] * TW || Y < l.box[1] * TH || Y >= l.box[3] * TH) continue;
      const q = l.free ? l.at(X, Y) : l.at(X - l.x, Y - l.y);
      if (q >= 0) v = q;
    }
    const [i, j] = [x / N, y / N];
    const [a, b] = [Math.floor(i), Math.floor(j)];
    const [u, t] = [i - a, j - b];
    const n = b * gw + a;
    const k = ((dark[n]! * (1 - u) + dark[n + 1]! * u) * (1 - t) + (dark[n + gw]! * (1 - u) + dark[n + gw + 1]! * u) * t) * (0.94 + clouds(X * 0.008, Y * 0.012, 61, 2) * 0.12);
    const p = (y * w + x) * 4;
    px[p] = ((v >> 16) & 255) * k;
    px[p + 1] = ((v >> 8) & 255) * Math.min(1, k * 1.01);
    px[p + 2] = (v & 255) * Math.min(1, k * 1.05);
    px[p + 3] = 255;
  }
  return px;
}
