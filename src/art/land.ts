import { hash2 } from '../core/rng';
import type { Picture } from './bake';
import { dim, mix } from './colour';
import { blank, dot } from './tiles';

// The country around Tripolis, seen from very high up: forests, plains, a river, fields with their hedges, and the
// old wall of the city, which will not stand much longer. Painted small and shown large.

/** Where the painting lies in the world of the pull-back shot, and how many of its pixels one painted dot covers. */
export const LAND = { x: -1700, y: -1000, w: 5500, h: 2900, dot: 5 };
export const WALL_DOT = 3;

export interface Spot {
  x: number;
  y: number;
  s: number;
}
export interface Country {
  picture: Picture;
  fires: Spot[];
  smoke: Spot[];
}
export interface Ring {
  picture: Picture;
  /** The upper left corner of the picture in the world. */
  x: number;
  y: number;
  fires: Spot[];
  /** Where the wall has come down. */
  gaps: number[];
}
interface City {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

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

export function country(city: City, coast: number): Country {
  const D = LAND.dot;
  const W = Math.round(LAND.w / D);
  const H = Math.round(LAND.h / D);
  const p = blank(W, H);
  const fires: Spot[] = [];
  const smoke: Spot[] = [];
  const big = hills(3, 74);
  const small = hills(4, 23);
  const tone = hills(5, 40);
  const fine = hills(6, 7);
  const wood = (x: number, y: number): number => big(x, y) * 0.66 + small(x, y) * 0.34;
  const farm = hills(8, 96);
  /** 1 on the wall, more outside of it. */
  const away = (x: number, y: number): number => Math.hypot((LAND.x + x * D - city.x) / city.rx, (LAND.y + y * D - city.y) / city.ry);
  const sea = (coast - LAND.y) / D;
  const shore = (x: number): number => sea + (small(x, 9) - 0.5) * 9;
  const river = (y: number): number => W * 0.2 + Math.sin(y * 0.021) * 34 + Math.sin(y * 0.055 + 1) * 11 - y * 0.05;
  const ca = Math.cos(0.16);
  const sa = Math.sin(0.16);
  const isWood = (x: number, y: number, e: number): boolean => e > 1.16 && wood(x, y) > 0.585;
  const isFarm = (x: number, y: number, e: number): boolean => e > 1.1 && e < 2.5 && farm(x, y) > 0.3 && wood(x, y) < 0.565;
  /** Every field: what grows there, or that it burns. */
  const fieldAt = (x: number, y: number): { i: number; j: number; u: number; v: number; kind: number } => {
    const v0 = -x * sa + y * ca;
    const j = Math.floor(v0 / 19);
    const u0 = x * ca + y * sa + j * 13;
    const i = Math.floor(u0 / 33);
    const r = hash2(i, j, 17);
    return { i, j, u: u0 / 33 - i, v: v0 / 19 - j, kind: r < 0.4 ? 4 : r < 0.6 ? 0 : r < 0.74 ? 1 : r < 0.86 ? 2 : 3 };
  };
  const seen = new Set<string>();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const s = shore(x);
      const r = hash2(x, y, 2);
      if (y > s) {
        // The sea, red where the fire looks into it
        const deep = Math.min(1, (y - s) / 60);
        let c = mix(0x35506e, 0x16203e, deep);
        if (Math.sin(y * 1.3 + Math.sin(x * 0.12) * 2) > 0.86 && r > 0.35) c = mix(c, r > 0.8 ? 0xd06038 : 0x5a7aa0, 0.6);
        dot(p, x, y, y < s + 1.6 ? 0xb89a78 : c);
        continue;
      }
      const e = away(x, y);
      const t = tone(x, y);
      // Open green country
      let c = mix(0x466a38, 0x6a8a46, t * 0.8 + fine(x, y) * 0.3);
      if (r > 0.93) c = dim(c, 1.16);
      else if (r < 0.06) c = dim(c, 0.86);
      if (e < 1.12) c = mix(0x6a5a48, c, Math.max(0, (e - 1) / 0.12));
      if (isFarm(x, y, e)) {
        const f = fieldAt(x, y);
        const hedge = f.u < 0.035 || f.v < 0.06;
        const row = Math.floor(f.v * 19) % 3;
        if (hedge) c = dim(0x2c4a2a, 0.85 + r * 0.4);
        else if (f.kind === 0) c = dim(row ? 0xc8a448 : 0xa88434, 0.92 + r * 0.16);
        else if (f.kind === 1) c = dim(row ? 0x6a9a3c : 0x4a7a30, 0.92 + r * 0.16);
        else if (f.kind === 2) c = dim(row ? 0x7a5638 : 0x5c402c, 0.92 + r * 0.16);
        else if (f.kind === 4) {
          // The fire has eaten its way through half of it
          const front = 0.42 + hash2(f.i, f.j, 3) * 0.3 + (fine(x * 1.7, y * 1.7) - 0.5) * 0.34;
          const q = f.u - front;
          if (q < -0.07) c = r > 0.955 ? 0xf08a30 : dim(0x2a1e1c, 0.8 + r * 0.5);
          else if (q < 0.06) c = q < -0.02 ? 0xd84a1c : r > 0.4 ? 0xffb040 : 0xffe890;
          else c = dim(row ? 0xc89a40 : 0xa87a30, 0.95);
          const id = `${f.i}/${f.j}`;
          if (!seen.has(id) && Math.abs(q) < 0.03 && f.v > 0.35) {
            seen.add(id);
            const at = { x: LAND.x + x * D, y: LAND.y + y * D };
            fires.push({ ...at, s: 2.2 + hash2(f.i, f.j, 5) * 1.6 });
            if (hash2(f.i, f.j, 6) > 0.35) fires.push({ x: at.x + 34, y: at.y + 34, s: 1.7 + hash2(f.i, f.j, 7) });
            if (hash2(f.i, f.j, 8) > 0.45) smoke.push({ ...at, s: 1 });
          }
        }
      }
      // The river, and the roads that lead away from the gates
      const flow = Math.abs(x - river(y));
      if (flow < 5.5 && e > 1.04) c = flow > 4 ? 0x8a7a58 : mix(0x2c5478, r > 0.86 ? 0xd07848 : 0x4a80a8, r > 0.8 ? 0.6 : fine(x, y) * 0.4);
      const wx = LAND.x + x * D - city.x;
      const wy = LAND.y + y * D - city.y;
      if (e > 1) {
        const west = Math.abs(wy - 30 - Math.sin(wx * 0.004) * 60) < 9 && Math.abs(wx) > 600;
        const north = wy < 0 && Math.abs(wx - 120 + Math.sin(wy * 0.006) * 70) < 9;
        if (west || north) c = dim(0xb0906a, 0.86 + r * 0.24);
      }
      dot(p, x, y, c);
    }
  }
  // Farmhouses. Some of them burn as well.
  for (let k = 0; k < 240; k++) {
    const x = Math.floor(hash2(k, 1, 31) * W);
    const y = Math.floor(hash2(k, 2, 31) * (sea - 8));
    if (!isFarm(x, y, away(x, y)) || fieldAt(x, y).kind === 4) continue;
    const roof = [0xa04a34, 0x8a5a3a, 0x7a4a50][k % 3]!;
    for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) dot(p, x + i, y + j, j === 0 || i === 0 || i === 8 || j === 6 ? 0x2a1a1c : j < 4 ? dim(roof, j < 2 ? 1.2 : 0.95) : i === 4 ? 0x3a2420 : 0xd8c8a8);
    if (k % 3 === 0) {
      fires.push({ x: LAND.x + (x + 4) * D, y: LAND.y + (y + 2) * D, s: 1.8 });
      smoke.push({ x: LAND.x + (x + 4) * D, y: LAND.y + y * D, s: 0.8 });
    }
  }
  // Trees, from the far ones to the near ones
  for (let gy = 2; gy < sea - 4; gy += 5) for (let gx = 0; gx < W; gx += 6) {
    const x = gx + Math.floor(hash2(gx, gy, 41) * 6);
    const y = gy + Math.floor(hash2(gx, gy, 42) * 5);
    const e = away(x, y);
    if (e < 1.1 || y > shore(x) - 5 || Math.abs(x - river(y)) < 8) continue;
    const thick = isWood(x, y, e);
    if (!thick && (hash2(gx, gy, 43) > 0.035 || isFarm(x, y, e))) continue;
    const R = 3.4 + hash2(gx, gy, 44) * 1.9;
    // Along the edge of the burning fields the forest has caught fire too
    const lit = thick && wood(x, y) < 0.615 && hash2(gx, gy, 45) > 0.86;
    const own = hash2(gx, gy, 46);
    for (let j = -Math.ceil(R); j <= R + 1; j++) for (let i = -Math.ceil(R); i <= R; i++) {
      const d = Math.hypot(i, j * 1.12) + (hash2(x + i, y + j, 47) - 0.5) * 1.1;
      if (d > R) continue;
      const k = (-i - j * 1.5) / R;
      const g = k > 0.75 ? 0x6a9a4a : k > 0.05 ? 0x3f6e38 : k > -0.8 ? 0x2a4e30 : 0x1a3224;
      dot(p, x + i, y + j, lit ? (k > 0.2 ? 0xffa83a : k > -0.7 ? 0xc84a1e : 0x4a2018) : dim(mix(g, 0x7a7a34, own * 0.22), 0.94 + own * 0.12));
    }
    if (lit && hash2(gx, gy, 48) > 0.5) fires.push({ x: LAND.x + x * D, y: LAND.y + y * D, s: 1.6 });
  }
  return { picture: p, fires, smoke };
}

/** The wall of Tripolis, all the way round. It has stood for four hundred years, and tonight it is coming down. */
export function ringWall(city: City): Ring {
  const D = WALL_DOT;
  const edge = 110;
  const X0 = city.x - city.rx - edge;
  const Y0 = city.y - city.ry - edge * 1.4;
  const p = blank(Math.round((city.rx + edge) * 2 / D), Math.round((city.ry * 2 + edge * 2.2) / D));
  const fires: Spot[] = [];
  const gaps = [-2.72, -1.95, -0.62, 0.34, 0.98, 2.2, 2.86];
  const TALL = 20;
  const THICK = 10;
  const put = (x: number, y: number, c: number): void => dot(p, Math.round((x - X0) / D), Math.round((y - Y0) / D), c);
  const breach = (a: number): number => Math.min(...gaps.map((g, i) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) / (0.05 + (i % 3) * 0.022)));
  const jobs: { y: number; go: () => void }[] = [];
  const around = 3400;
  for (let n = 0; n < around; n++) {
    const a = (n / around) * Math.PI * 2 - Math.PI;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const south = s > 0;
    const b = breach(a);
    const arc = Math.floor(n / 3);
    const bite = (hash2(Math.floor(n / 17), 1, 9) * 0.6 + hash2(Math.floor(n / 5), 2, 9) * 0.4) ** 2 * 11;
    const high = b < 1 ? 1 + hash2(Math.floor(n / 4), 3, 9) * 5 * b : Math.max(5, TALL - bite * Math.min(1.6, 2.4 / b)) + (bite < 3.4 && Math.floor(n / 9) % 2 ? 3 : 0);
    const at = (d: number): [number, number] => [city.x + c * (city.rx - d * D), city.y + s * (city.ry - d * D)];
    jobs.push({ y: at(south ? 0 : THICK)[1], go: () => {
      if (b < 1) {
        // Rubble, in and out of the hole
        for (let q = 0; q < 5; q++) {
          const [x, y] = at(-7 + hash2(n, q, 5) * 26);
          put(x, y, [0x9a8a90, 0x6e6068, 0x4a3e48, 0xb8a8a8][Math.floor(hash2(n, q, 6) * 4)]!);
        }
      }
      const [x, y] = at(south ? 0 : THICK);
      for (let z = 0; z < high; z++) {
        const seam = z % 5 === 0 || (arc + (Math.floor(z / 5) % 2) * 4) % 8 === 0;
        const soot = hash2(Math.floor(n / 40), 4, 9) > 0.7 ? 0.62 : 1;
        put(x, y - z * D, dim(seam ? 0x6a5e68 : 0x9a8c92, (0.62 + (z / TALL) * 0.42) * soot * (0.9 + hash2(arc, z, 3) * 0.2)));
      }
      if (b >= 1) for (let d = 0; d <= THICK; d++) {
        const [tx, ty] = at(d);
        put(tx, ty - high * D, dim(d === 0 || d === THICK ? 0xd8cac8 : 0xb4a6a8, 0.92 + hash2(arc, d, 4) * 0.16));
      }
    } });
  }
  // Towers. A few have lost their tops.
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * Math.PI * 2 + 0.07;
    if (breach(a) < 1.25) continue;
    const x = city.x + Math.cos(a) * (city.rx - 14);
    const y = city.y + Math.sin(a) * (city.ry - 14);
    const torn = hash2(k, 7, 9) > 0.62;
    const R = 9;
    jobs.push({ y: y + R * D * 0.6 + 2, go: () => {
      for (let i = -R; i <= R; i++) {
        const low = Math.sqrt(R * R - i * i) * 0.62;
        const high = torn ? 15 + hash2(k, i + 20, 3) * 9 + i * 0.5 : 31;
        for (let z = 0; z < high; z++) put(x + i * D, y + (low - z) * D, dim(z % 6 === 0 ? 0x6a5e68 : 0xa4969a, (0.62 + (1 - Math.abs(i + 3) / 12) * 0.5) * (0.92 + hash2(i, z, k) * 0.14)));
        for (let j = -low; j <= low; j++) put(x + i * D, y + (j - high) * D, torn ? 0x3a2c34 : j > low - 1.4 || j < 1.4 - low ? 0xd8cac8 : 0x7a6c74);
        if (!torn && (i + R) % 5 < 3) for (let z = 0; z < 3; z++) put(x + i * D, y + (low - high - z) * D, 0xc4b6b8);
      }
    } });
    if (torn) fires.push({ x, y: y - 40, s: 1.9 });
  }
  jobs.sort((q, r) => q.y - r.y).forEach((j) => j.go());
  for (const g of gaps) fires.push({ x: city.x + Math.cos(g) * city.rx, y: city.y + Math.sin(g) * city.ry + 6, s: 2.1 });
  return { picture: p, x: X0, y: Y0, fires, gaps };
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

/** A round lump of smoke with soft edges. */
export function puff(size = 48): Picture {
  const p = blank(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2) + (hash2(x >> 3, y >> 3, 8) - 0.5) * 0.16;
    const a = Math.max(0, 1 - d) ** 1.1;
    if (a > 0) p.px.set([255, 255, 255, Math.round(Math.min(1, a * 1.25) * 255)], (y * size + x) * 4);
  }
  return p;
}
