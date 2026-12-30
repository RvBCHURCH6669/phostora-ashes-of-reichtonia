import type { Picture } from './bake';
import { mix } from './colour';
import { blank, dot } from './tiles';

/** Small moving things for the burning city. Each is a short row of pictures that repeats. */
const PURPLE = [0x2c1450, 0x46207a, 0x6a34ae, 0x8f55d6];
const GOLD = [0x8a5a2a, 0xe8ae4c, 0xffe2a0];
const BIRD = ['#...#...#', '##..#..##', '.###.###.', '..#####..', '...###...', '..#.#.#..'];

const cloth = (p: Picture, x: number, y: number, wave: number, gold: boolean): void => {
  const v = Math.max(0, Math.min(0.99, 0.5 + wave * 0.42));
  dot(p, x, y, gold ? GOLD[Math.floor(v * 3)]! : PURPLE[Math.floor(v * 4)]!);
};

/** A flag on a pole, blown to the right. */
export const FLAG_FRAMES = 8;
export function flag(f: number): Picture {
  const p = blank(34, 34);
  for (let y = 2; y < 34; y++) dot(p, 3, y, y % 2 ? 0x6a3c3a : 0x4a2430);
  for (const [x, y] of [[3, 0], [3, 1], [2, 1], [4, 1]] as const) dot(p, x, y, GOLD[2]!);
  for (let x = 0; x < 26; x++) {
    const a = x * 0.42 - (f / FLAG_FRAMES) * Math.PI * 2;
    const lift = Math.sin(a) * (x / 26) * 2.6;
    for (let y = 0; y < 14; y++) {
      if (x > 20 && Math.abs(y - 6.5) < x - 20) continue;
      const mark = BIRD[y - 4]?.[x - 7] === '#';
      cloth(p, 4 + x, Math.round(3 + y + lift + x * 0.08), Math.cos(a), mark || y === 0 || y === 13);
    }
  }
  return p;
}

/** A long banner hanging down a wall. */
export function banner(f: number): Picture {
  const p = blank(22, 46);
  for (let x = 1; x < 21; x++) dot(p, x, 1, GOLD[x % 3 ? 1 : 2]!);
  for (let y = 0; y < 42; y++) {
    const a = y * 0.26 - (f / FLAG_FRAMES) * Math.PI * 2;
    const push = Math.sin(a) * (y / 42) * 2.2;
    for (let x = 0; x < 15; x++) {
      if (y > 35 && Math.abs(x - 7) < y - 35) continue;
      const mark = BIRD[y - 9]?.[x - 3] === '#';
      cloth(p, Math.round(3.5 + x + push), 2 + y, Math.cos(a + x * 0.16), mark || x === 0 || x === 14 || (y > 20 && y < 23));
    }
  }
  return p;
}

/** One soldier of the legion on the wall. The bearer carries the phoenix on a pole. */
export const MARCH_FRAMES = 6;
export function legionary(f: number, bearer: boolean): Picture {
  const p = blank(20, 34);
  const put = (x: number, y: number, w: number, h: number, c: number): void => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(p, x + i, y + j, c);
  };
  const step = Math.sin((f / MARCH_FRAMES) * Math.PI * 2);
  const up = Math.abs(step) > 0.6 ? 0 : 1;
  const y = 14 - up;
  const dark = 0x12081c;
  // Pole behind the body
  put(13, bearer ? 1 : 4, 1, 27, 0x7a4c3a);
  if (bearer) {
    BIRD.forEach((row, j) => [...row].forEach((c, i) => c === '#' && dot(p, 9 + i, j, GOLD[i < 4 ? 2 : 1]!)));
    put(10, 7, 7, 8, PURPLE[2]!);
    put(10, 7, 1, 8, PURPLE[3]!);
    put(10, 15, 7, 1, GOLD[1]!);
  } else put(13, 2, 1, 3, 0xe8d8d0);
  // Legs, cloak, body, head with crest
  put(Math.round(8 - step * 2.4), y + 13, 2, 6, dark);
  put(Math.round(10 + step * 2.4), y + 13, 2, 6, 0x2a1428);
  put(5, y + 4, 3, 9, 0x4a2080);
  put(4, y + 8, 2, 5, 0x381868);
  put(7, y + 4, 6, 8, 0x5a3548);
  put(7, y + 4, 6, 1, 0xd88464);
  for (let k = 0; k < 3; k++) put(7, y + 6 + k * 2, 6, 1, 0x36182e);
  put(7, y + 11, 6, 3, 0x7a2438);
  put(8, y, 4, 4, 0xa86a5a);
  put(7, y - 1, 5, 2, 0xc8964e);
  put(7, y + 1, 1, 2, 0xc8964e);
  put(6, y - 3, 6, 2, 0xc02c44);
  put(5, y - 2, 1, 3, 0x8a1c34);
  // Shield on the near side
  put(9, y + 5, 6, 10, 0x8a2036);
  put(9, y + 5, 1, 10, 0xd85a5a);
  put(9, y + 5, 6, 1, 0xf0a060);
  put(11, y + 9, 2, 2, GOLD[1]!);
  return p;
}

/** A winged fiend, far off, as a dark shape against the fire. */
export const WING_FRAMES = 6;
export function fiend(f: number): Picture {
  const p = blank(27, 21);
  const beat = Math.sin((f / WING_FRAMES) * Math.PI * 2);
  const c = 0x14061a;
  for (const s of [-1, 1]) {
    for (let d = 1; d < 12; d++) {
      const bend = d < 5 ? d * beat * 0.9 : 5 * beat * 0.9 - (d - 5) * (0.35 + beat * 0.3);
      const y = Math.round(10 - bend);
      const deep = d < 5 ? 3 : Math.max(1, 4 - ((d * 5) % 4) - Math.floor(d / 6));
      for (let k = 0; k < deep; k++) dot(p, 13 + s * d, y + k, k === 0 ? 0x6a1c34 : c);
    }
  }
  for (let y = 8; y < 14; y++) for (let x = 12; x < 15; x++) dot(p, x, y, c);
  dot(p, 12, 7, c);
  dot(p, 14, 7, c);
  dot(p, 13, 14, c);
  dot(p, 13, 15, c);
  dot(p, 14, 16, c);
  dot(p, 15, 17, 0x6a1c34);
  return p;
}

/** One lit window, for the flicker. */
export const pane = (): Picture => {
  const p = blank(4, 6);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) dot(p, x, y, mix(0xffffff, 0x808080, Math.max(Math.abs(x - 1.5) / 2, Math.abs(y - 2.5) / 3)));
  return p;
};
