import type { Picture } from './bake';
import { hash2 } from '../core/rng';
import { dim, mix } from './colour';
import { clouds } from './noise';
import { blank, dot } from './tiles';

// The land around Midstad on the last morning, seen from far away: a long green hill on the left, a wall of rock with snow on
// it on the right, and the city small between them. One dot here is two dots of the picture.

/** What of the land is painted, in the units of the film. */
export const FIELD = { x: 0, y: -230, w: 2000, h: 900, dot: 2 } as const;
/** Where the plain begins, and where its far and its near edge are. */
export const PLAIN = { sky: 150, far: 206, near: 560, left: 480, right: 1520 } as const;

const smooth = (k: number): number => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};
/** The top of the hill, and the top of the ridge. */
export const hillTop = (x: number): number => 92 + smooth(x / 640) * 118 + (clouds(x * 0.012, 3, 5, 3) - 0.5) * 16;
export const ridgeTop = (x: number): number => {
  const k = Math.max(0, (x - 1430) / 570);
  const peaks = Math.max(0, 1 - Math.abs(x - 1690) / 120) * 70 + Math.max(0, 1 - Math.abs(x - 1880) / 130) * 120 + Math.max(0, 1 - Math.abs(x - 1560) / 70) * 34;
  return 206 - k ** 0.8 * 190 - peaks - (clouds(x * 0.03, 8, 11, 4) - 0.5) * 46;
};

function layer(paint: (x: number, y: number) => number): Picture {
  const { x: X, y: Y, w, h, dot: d } = FIELD;
  const p = blank(w / d, h / d);
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
    const c = paint(X + i * d, Y + j * d);
    if (c >= 0) dot(p, i, j, c);
  }
  return p;
}

/** Sky, far mountains, the plain, and the city. */
export function plainPicture(): Picture {
  const p = layer((x, y) => {
    if (y < PLAIN.sky + (clouds(x * 0.01, 1, 3, 2) - 0.5) * 4) {
      const k = Math.max(0, Math.min(1, (y + 230) / 380));
      // The morning comes from behind the hill
      const warm = Math.exp(-(((x - 300) / 760) ** 2)) * k ** 2.2;
      let c = mix(mix(0x1a1c38, 0x5a4a68, k), 0xf0a060, warm * 0.86);
      const band = clouds(x * 0.006, y * 0.03, 21, 4);
      if (band > 0.54) c = mix(c, mix(0x3a3048, 0xffc890, warm), Math.min(0.75, (band - 0.54) * 4));
      const far = 128 - clouds(x * 0.008, 5, 31, 4) * 74;
      if (y > far) c = mix(mix(0x4a4a70, 0x8a6a78, warm), c, 0.25 + Math.max(0, 1 - (y - far) / 60) * 0.12);
      const near = 142 - clouds(x * 0.014, 9, 33, 4) * 42;
      if (y > near) c = mix(0x34364e, 0x6a4c5a, warm);
      return c;
    }
    const k = Math.max(0, Math.min(1, (y - PLAIN.sky) / 420));
    const n = clouds(x * 0.012, y * 0.03, 41, 4);
    let c = mix(mix(0x3c4434, 0x4e5a34, k), 0x4c3a2e, Math.min(1, Math.max(0, n - 0.42) * 3.2));
    // Trodden by ten thousand feet, and burnt where the engines stood
    const burnt = clouds(x * 0.02, y * 0.05, 47, 3);
    if (burnt > 0.62) c = mix(c, 0x1c1618, Math.min(0.8, (burnt - 0.62) * 5));
    return dim(c, 0.8 + hash2(x >> 1, y >> 1, 5) * 0.2 + k * 0.16);
  });
  const put = (x: number, y: number, c: number): void => {
    const [i, j] = [Math.round((x - FIELD.x) / FIELD.dot), Math.round((y - FIELD.y) / FIELD.dot)];
    if (i >= 0 && j >= 0 && i < p.w && j < p.h) dot(p, i, j, c);
  };
  // ---- Midstad: walls inside walls, roofs between them, and the castle on its rock
  const mid = 1000;
  for (const [n, [half, top, low]] of ([[62, 88, 122], [104, 110, 146], [146, 130, 168], [196, 150, 194]] as const).entries()) {
    // Roofs behind this wall
    for (let i = 0; i < half * 0.5; i++) {
      const hx = mid + (hash2(i, n, 3) - 0.5) * half * 1.8;
      const [w, h] = [8 + hash2(i, n, 4) * 8, 9 + hash2(i, n, 5) * 11];
      const roof = [0x4a4658, 0x5a3a34, 0x54504c, 0x3e4456][Math.floor(hash2(i, n, 6) * 4)]!;
      const gone = hash2(i, n, 7) > 0.62;
      for (let y = 0; y < h; y += 2) for (let x = -w / 2; x < w / 2; x += 2) {
        const up = h * 0.5 + (w / 2 - Math.abs(x)) * 0.9;
        if (y < up) put(hx + x, top - y, gone ? dim(0x2a2024, 0.8 + hash2(x, y, i) * 0.5) : y > h * 0.45 ? dim(roof, x < 0 ? 1.1 : 0.8) : dim(0x7a7078, x < 0 ? 1 : 0.76));
      }
      if (!gone && hash2(i, n, 8) > 0.5) put(hx, top - 3, 0xffc870);
    }
    for (let x = -half; x <= half; x += 2) {
      const bend = Math.sqrt(1 - (x / (half + 1)) ** 2) * (low - top) * 0.36;
      const broken = clouds(x * 0.05, n, 61, 2) > 0.66 - n * 0.03 ? 7 : 0;
      for (let y = top - 6 + broken; y < low; y += 2) put(mid + x, y + bend, dim(mix(0x6c6674, 0x8a7a78, n * 0.12), (y < top - 2 && (Math.abs(x) >> 2) % 2 ? 1.24 : 0.96) * (0.72 + 0.34 * ((half - x) / (2 * half))) * (0.86 + hash2(x >> 2, y >> 2, 9) * 0.26)));
    }
    for (let k = 0; k <= 6; k++) {
      const x = -half + (k * half) / 3;
      const bend = Math.sqrt(1 - (x / (half + 1)) ** 2) * (low - top) * 0.36;
      for (let y = top - 14; y < low + 2; y += 2) for (let i = -5; i <= 5; i += 2) put(mid + x + i, y + bend, dim(0x7c7480, i < 0 ? 1.12 : 0.66));
      if (hash2(k, n, 12) > 0.4) for (let y = 0; y < 12; y += 2) for (let i = -6 + y / 2; i <= 6 - y / 2; i += 2) put(mid + x + i, top - 14 - y + bend, dim(0x414a60, i < 0 ? 1.2 : 0.76));
    }
  }
  for (const [dx, w, h] of [[-26, 22, 26], [0, 18, 52], [18, 14, 34], [-40, 10, 32], [32, 10, 38]] as const) {
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) put(mid + dx + x - w / 2, 92 - y, dim(0x86808a, (x < w * 0.3 ? 1.14 : x > w * 0.7 ? 0.62 : 0.9) * (y > h - 4 && (x >> 1) % 2 ? 1.3 : 1)));
    if (w < 16) for (let y = 0; y < 14; y += 2) for (let x = -w / 2 - 2 + y / 2; x <= w / 2 + 2 - y / 2; x += 2) put(mid + dx + x, 92 - h - y, dim(0x4a5670, x < 0 ? 1.15 : 0.72));
    for (let y = 8; y < h - 6; y += 10) if (hash2(dx, y, 3) > 0.4) put(mid + dx, 92 - y, 0xffc870);
  }
  return p;
}

/** Behind the city and on both sides of it the horde goes on, until it is only dots. */
export function beyondPicture(): Picture {
  return layer((x, y) => {
    if (y < PLAIN.sky + 6 || y > PLAIN.far + 14 || Math.abs(x - 1000) < 206 - Math.max(0, 168 - y) * 3) return -1;
    const k = (y - PLAIN.sky) / (PLAIN.far - PLAIN.sky);
    const wide = 640 + k * 60;
    if (Math.abs(x - 1000) > wide * (0.86 + clouds(y * 0.2, 3, 95, 2) * 0.28)) return -1;
    const n = clouds(x * 0.03, y * 0.16, 97, 3);
    if (hash2(x, y, 98) > 0.35 + n * 0.62) return -1;
    const v = hash2(x, y, 99);
    return v > 0.94 ? 0xff9040 : v > 0.8 ? 0x8a3420 : v > 0.5 ? 0x4a1c22 : 0x241020;
  });
}

/** The green hill. The light comes from behind it, so its edge shines. */
export function hillPicture(): Picture {
  return layer((x, y) => {
    if (x > 700) return -1;
    const top = hillTop(x);
    if (y < top) return -1;
    const deep = y - top;
    // At its foot it runs out into the plain
    const foot = 210 + smooth((640 - x) / 640) * 420;
    const end = foot + (clouds(x * 0.03, 4, 71, 3) - 0.5) * 60;
    if (y > end || (y > end - 26 && hash2(x >> 1, y >> 1, 72) < (y - end + 26) / 26)) return -1;
    const n = clouds(x * 0.02 + deep * 0.012, deep * 0.03, 73, 4);
    let c = mix(0x3c5230, 0x5e7038, n);
    if (clouds(x * 0.05, y * 0.09, 75, 2) > 0.66) c = mix(c, 0x7a5a78, 0.5);
    if (deep < 5) c = mix(c, 0xffd890, 0.62 - deep * 0.09);
    if (clouds(x * 0.016, deep * 0.05, 77, 2) > 0.64) c = mix(c, 0x6a6660, 0.6);
    return dim(c, 0.74 + Math.min(0.34, deep / 420) + hash2(x >> 1, y >> 1, 6) * 0.14);
  });
}

/** The ridge: bare rock in slabs, snow on every ledge, and deep cracks people can climb down through. */
export function ridgePicture(): Picture {
  return layer((x, y) => {
    if (x < 1400) return -1;
    const top = ridgeTop(x);
    if (y < top) return -1;
    const deep = y - top;
    const foot = 214 + smooth((x - 1430) / 560) * 420;
    const end = foot + (clouds(x * 0.04, 4, 81, 3) - 0.5) * 80;
    if (y > end || (y > end - 30 && hash2(x >> 1, y >> 1, 82) < (y - end + 30) / 30)) return -1;
    // Slabs that lean to the left, each with a lit and a dark side
    const u = x * 0.9 + y * 0.42;
    const slab = clouds(u * 0.024, y * 0.012, 83, 3);
    const next = clouds((u + 7) * 0.024, y * 0.012, 83, 3);
    let v = 0.72 + (slab - next) * 7;
    const ledge = (y + clouds(x * 0.02, y * 0.02, 85, 3) * 60) % 46;
    if (ledge < 5) v += 0.22;
    else if (ledge > 40) v -= 0.24;
    let c = dim(mix(0x5e5a68, 0x857c7e, clouds(x * 0.03, y * 0.05, 87, 3)), Math.max(0.36, Math.min(1.3, v)));
    const snow = clouds(x * 0.03, y * 0.06, 89, 3) + Math.max(0, (170 - y) / 420) + (ledge < 7 ? 0.16 : 0);
    if (snow > 0.68 && y < 330) c = mix(c, 0xe2e8f6, Math.min(0.92, (snow - 0.68) * 5));
    if (deep < 5) c = mix(c, 0xffe0b0, 0.4);
    const crack = Math.abs(clouds(x * 0.018, y * 0.008, 91, 3) - 0.5);
    if (crack < 0.012) c = dim(c, 0.4);
    return dim(c, 0.9 + hash2(x >> 1, y >> 1, 7) * 0.16);
  });
}
