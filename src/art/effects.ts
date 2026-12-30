import { Texture } from 'pixi.js';
import { STATUSES, type Status } from '../core/data';
import { hash2 } from '../core/rng';
import { pack, single } from './atlas';
import { flameColour } from './fire';
import { blank, dot } from './tiles';
import type { Picture } from './bake';

/** Small pictures shared by all effects. Made once at start-up. */
export interface EffectArt {
  /** Moving flames in three sizes. */
  flames: Record<'small' | 'medium' | 'large', Texture[]>;
  light: Texture;
  shadow: Texture;
  dot: Texture;
  spark: Texture;
  smoke: Texture[];
  ring: Texture;
  slash: Texture[];
  scorch: Texture[];
  blood: Texture[];
  crack: Texture;
  bolt: Texture;
  /** A flying ball of fire with a tail, in moving steps. */
  fireball: Texture[];
  /** What a blast leaves behind: a dark hole with a pale crumbled rim. */
  crater: Texture[];
  /** Larger versions for something huge, so the pixels stay small. */
  craterBig: Texture;
  bloodBig: Texture;
  arrow: Texture;
  /** Little signs over the head of whoever burns, bleeds, fears and so on. */
  signs: Record<Status, Texture>;
  note: Texture;
  root: Texture;
  bubble: Texture;
  /** Points at someone outside the picture. */
  pointer: Texture;
}
export const FLAME_SIZE = { small: [12, 16], medium: [20, 30], large: [30, 44] } as const;

const INK: Record<string, number> = { k: 0x12081c, w: 0xffffff, r: 0xf0314f, t: 0x9a1230, o: 0xff9a3a, y: 0xffe08a, b: 0x7fd0ff, l: 0xd8f4ff, e: 0x9fe86a, f: 0x3a9a3a, v: 0xb07aff, n: 0xb88452, m: 0x7c5434, g: 0xb8aed0 };
function rows(list: readonly string[]): Picture {
  const p = blank(list[0]!.length, list.length);
  list.forEach((row, y) => [...row].forEach((c, x) => INK[c] !== undefined && dot(p, x, y, INK[c]!)));
  return p;
}
const SIGNS: Record<Status, readonly string[]> = {
  burning: ['...kk....', '..krk....', '..krrkk..', '.krrokrk.', '.krooork.', 'krooyoork', 'kroyyyork', '.krywyrk.', '..kkkkk..'],
  poisoned: ['..kkkkk..', '.keeeeek.', 'keewewfek', 'kewkwkwfk', 'keewwwefk', '.kewkwfk.', '..kfffk..', '...kkk...', '.........'],
  bleeding: ['....k....', '...krk...', '...krk...', '..krrrk..', '.krwrrrk.', '.krwrrtk.', '.krrrttk.', '..kttkk..', '...kk....'],
  chilled: ['....k....', '.k.kbk.k.', 'kbkbbbkbk', '.kbblbbk.', 'kbblwlbbk', '.kbblbbk.', 'kbkbbbkbk', '.k.kbk.k.', '....k....'],
  slowed: ['kkkkkkkkk', 'kggggggdk', '.kgggggk.', '..kgggk..', '...kgk...', '..kgggk..', '.kgggggk.', 'kggggggdk', 'kkkkkkkkk'],
  rooted: ['...kk.kk.', '..kfkkek.', '.k.knkfk.', 'kekknnk..', '.kknnkkk.', '.knnnnnnk', 'knkknnkkn', 'nk.knk..n', '...kk....'],
  feared: ['.kkkkkkk.', 'kvvvvvvvk', 'kvkkvkkvk', 'kvkwvwkvk', 'kvvvvvvvk', 'kvvkkkvvk', 'kvkkkkkvk', '.kvkkkvk.', '..kkkkk..'],
  weakened: ['.......kk', '.....kkwk', '....kwwk.', '...kwkk..', '..kkk.kk.', '.kk.kkwwk', 'kyykwwkk.', '.kyykkk..', 'kn.kk....'],
};
const NOTE = ['..kkkkk.', '..kwwwwk', '..kwkkwk', '..kwk.kw', '.kkwkkkw', 'kwwwkwww', 'kwwwkwww', '.kkk.kk.'];
const ROOT = ['....e.......e..', '...efe.....efe.', '...enn....nne..', '....nn...nn....', '.e...nn.nn...e.', 'efe..nnnnm..efe', '.nnn..nnm..nnn.', '...nnnnnmnnnm..', '.....nnnnmm....', '...nnnmnnmnnn..', '.nnmm.nnm..mnn.', 'nm...nnmm....mn', '....mm..mm.....'];
const POINTER = ['kkk.....', 'kwwkk...', '.kwwwkk.', '..kwwwwk', '..kwwwwk', '.kwwwkk.', 'kwwkk...', 'kkk.....'];

function flames(w: number, h: number): Picture[] {
  return Array.from({ length: 8 }, (_, f) => {
    const p = blank(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = flameColour((x + 0.5 - w / 2) / (w * 0.36), (h - 2 - y) / (h - 4), f + w);
        if (c >= 0) dot(p, x, y, c);
      }
    }
    return p;
  });
}

function blob(n: number, colour: number, seed: number, squash: number, rough: number): Picture {
  const p = blank(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n - 0.5;
      const dy = ((y + 0.5) / n - 0.5) / squash;
      const a = Math.atan2(dy, dx);
      const edge = 0.36 + rough * (hash2(Math.floor(a * 3), 1, seed) - 0.5) + rough * 0.6 * (hash2(Math.floor(a * 7), 2, seed) - 0.5);
      const d = Math.hypot(dx, dy);
      if (d < edge && hash2(x, y, seed) > (d / edge) ** 3 * 0.9) dot(p, x, y, colour, d < edge * 0.6 ? 210 : 140);
    }
  }
  return p;
}

/** A pool of blood: dark at the rim, wet in the middle, with drops thrown out around it. */
function splash(n: number, seed: number, count = 9): Picture {
  const p = blank(n, n);
  const drops = Array.from({ length: count }, (_, i) => {
    const a = hash2(i, 1, seed) * Math.PI * 2;
    const d = i ? 0.2 + hash2(i, 2, seed) * 0.27 : 0;
    return [n / 2 + Math.cos(a) * d * n, n / 2 + Math.sin(a) * d * n * 0.7, i ? (1 + hash2(i, 3, seed) * 3.4 * (1 - d)) * (n / 26) ** 0.7 : n * 0.24] as const;
  });
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.min(...drops.map(([a, b, r]) => Math.hypot(x - a, (y - b) / 0.72) / r + (hash2(x >> 1, y >> 1, seed) - 0.5) * 0.3));
      if (d < 1) dot(p, x, y, d < 0.45 && hash2(x, y, seed) > 0.86 ? 0xc02038 : d < 0.7 ? 0x7a0a1c : 0x4e0614, 235);
    }
  }
  return p;
}

function fireball(f: number): Picture {
  const p = blank(30, 15);
  for (let y = 0; y < 15; y++) {
    for (let x = 0; x < 30; x++) {
      const head = Math.hypot((x - 22) / 6.5, (y - 7) / 6);
      const t = (22 - x) / 21;
      const wave = Math.sin(x * 0.55 + f * 1.7) * 1.7 * Math.max(0, t);
      const tail = t > 0 && t < 1 ? Math.abs(y - 7 - wave) / (6 * (1 - t) ** 0.8 + 0.01) + (hash2(x >> 1, y + f * 5, 8) - 0.5) * 0.7 * t : 9;
      const d = Math.min(head, tail);
      if (d >= 1) continue;
      const hot = (1 - d) * (x > 14 ? 1 : 0.35 + (x / 14) * 0.65);
      dot(p, x, y, hot > 0.62 ? 0xfff6c8 : hot > 0.38 ? 0xffc84e : hot > 0.2 ? 0xff8a24 : hot > 0.08 ? 0xe04a14 : 0x9a1c18);
    }
  }
  return p;
}

function crater(seed: number, w = 44): Picture {
  const h = Math.round(w * 0.73);
  const p = blank(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - w / 2 + 0.5) / (w / 2 - 1);
      const dy = (y - h / 2 + 0.5) / (h / 2 - 1);
      const a = Math.atan2(dy, dx);
      const bump = 0.8 + 0.09 * Math.sin(a * 9 + seed) + (hash2(Math.floor((a + 4) * 5), 1, seed) - 0.5) * 0.12;
      const d = Math.hypot(dx, dy) / bump;
      if (d > 1.12) continue;
      if (d > (w > 60 ? 0.93 : 0.84)) {
        if (hash2(x >> 1, y >> 1, seed) > 0.3) dot(p, x, y, dy < 0 ? 0xb08a9a : 0x7a566c, 200);
      } else dot(p, x, y, d < 0.5 ? 0x0c0610 : 0x1e0f1e, 225);
    }
  }
  return p;
}

export function makeEffects(): EffectArt {
  const light = blank(96, 96);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      const d = Math.min(1, Math.hypot(x - 47.5, y - 47.5) / 48);
      // The light texture is grey on black, because lights are added together.
      const v = Math.round(255 * (1 - d * d) ** 2.2);
      dot(light, x, y, (v << 16) | (v << 8) | v);
    }
  }
  const shadow = blank(32, 24);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) {
    const d = Math.hypot((x - 15.5) / 16, (y - 11.5) / 12);
    if (d < 1) dot(shadow, x, y, 0x0a0414, d < 0.72 ? 130 : 70);
  }
  const one = blank(2, 2);
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) dot(one, x, y, 0xffffff);
  const spark = blank(9, 9);
  for (let i = -4; i <= 4; i++) {
    dot(spark, 4 + i, 4, 0xffffff, 255 - Math.abs(i) * 40);
    dot(spark, 4, 4 + i, 0xffffff, 255 - Math.abs(i) * 40);
  }
  for (const [x, y] of [[3, 3], [5, 3], [3, 5], [5, 5]] as const) dot(spark, x, y, 0xffffff, 170);
  const smoke = [0, 1, 2].map((i) => blob(14, 0xffffff, 60 + i, 1, 0.16));
  const ring = blank(64, 48);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) {
    const d = Math.hypot((x - 31.5) / 31, (y - 23.5) / 23);
    if (d < 1 && d > 0.86) dot(ring, x, y, 0xffffff, d > 0.94 ? 255 : 150);
  }
  // A crescent sweep in four steps
  const slash = [0, 1, 2, 3].map((f) => {
    const p = blank(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const dx = x - 31.5;
      const dy = y - 31.5;
      const d = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const head = -1.15 + (f + 1) * 0.62;
      const tail = -1.25 + f * 0.42;
      if (a > head || a < tail) continue;
      const k = (a - tail) / (head - tail);
      const inner = 30 - 11 * k * (1 - f * 0.16);
      if (d < 30.5 && d > inner) dot(p, x, y, d > 28.5 ? 0xffffff : k > 0.6 ? 0xf2f6ff : 0xaebcf0, Math.round(255 * Math.min(1, 0.25 + k)));
    }
    return p;
  });
  const scorch = [0, 1, 2].map((i) => blob(40, 0x140812, 80 + i, 0.72, 0.2));
  const blood = [0, 1, 2, 3].map((i) => splash(26, 90 + i));
  const crack = blank(72, 54);
  for (let i = 0; i < 11; i++) {
    let a = (i / 11) * Math.PI * 2 + hash2(i, 1, 4) * 0.4;
    let x = 36;
    let y = 27;
    const len = 18 + hash2(i, 2, 4) * 16;
    for (let s = 0; s < len; s++) {
      dot(crack, Math.round(x), Math.round(y), s < len * 0.4 ? 0xffe0a0 : 0xff8a3a, 255);
      if (s < len * 0.6) dot(crack, Math.round(x), Math.round(y) + 1, 0x1a0a18, 255);
      a += (hash2(i, s, 9) - 0.5) * 0.9;
      x += Math.cos(a);
      y += Math.sin(a) * 0.75;
    }
  }
  const bolt = blank(14, 9);
  for (let y = 0; y < 9; y++) for (let x = 0; x < 14; x++) {
    const d = Math.hypot((x - 8.5) / (x < 8 ? 8 : 4.5), (y - 4) / 4);
    if (d < 1) dot(bolt, x, y, d < 0.45 ? 0xffffff : 0xd8ecff, d < 0.75 ? 255 : 150);
  }
  const arrow = blank(18, 5);
  for (let x = 1; x < 15; x++) dot(arrow, x, 2, x < 4 ? 0xff6a6a : 0xe8e0f4);
  for (const [x, y] of [[13, 1], [13, 3], [14, 1], [14, 3], [15, 2], [16, 2], [14, 2]] as const) dot(arrow, x, y, 0xffffff);
  dot(arrow, 1, 1, 0xff6a6a);
  dot(arrow, 1, 3, 0xff6a6a);
  // A shell of light: bright at the rim, almost nothing in the middle
  const bubble = blank(36, 40);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 36; x++) {
    const d = Math.hypot((x - 17.5) / 17.5, (y - 19.5) / 19.5);
    const shine = Math.hypot((x - 11) / 6, (y - 11) / 5) < 1 && d < 0.8;
    if (d < 1) dot(bubble, x, y, 0xffffff, d > 0.93 ? 235 : d > 0.84 ? 120 : shine ? 90 : 34);
  }
  const groups: Record<string, Picture[]> = {
    signs: STATUSES.map((s) => rows(SIGNS[s].map((r) => r.replace(/d/g, 'g')))), note: [rows(NOTE)], root: [rows(ROOT)], bubble: [bubble], pointer: [rows(POINTER)],
    small: flames(...FLAME_SIZE.small), medium: flames(...FLAME_SIZE.medium), large: flames(...FLAME_SIZE.large),
    shadow: [shadow], dot: [one], spark: [spark], smoke, ring: [ring], slash, scorch, blood, crack: [crack], fireball: [0, 1, 2, 3].map(fireball), crater: [1, 2, 3].map((i) => crater(i)), craterBig: [crater(4, 150)], bloodBig: [splash(130, 97, 34)], bolt: [bolt], arrow: [arrow],
  };
  const textures = pack(Object.values(groups).flat());
  const get: Record<string, Texture[]> = {};
  let i = 0;
  for (const [name, list] of Object.entries(groups)) get[name] = list.map(() => textures[i++]!);
  return {
    flames: { small: get.small!, medium: get.medium!, large: get.large! },
    light: single(light, 'linear'),
    shadow: get.shadow![0]!, dot: get.dot![0]!, spark: get.spark![0]!, smoke: get.smoke!, ring: get.ring![0]!, slash: get.slash!, scorch: get.scorch!, blood: get.blood!,
    crack: get.crack![0]!, bolt: get.bolt![0]!, fireball: get.fireball!, crater: get.crater!, craterBig: get.craterBig![0]!, bloodBig: get.bloodBig![0]!, arrow: get.arrow![0]!,
    signs: Object.fromEntries(STATUSES.map((s, i) => [s, get.signs![i]!])) as Record<Status, Texture>, note: get.note![0]!, root: get.root![0]!, bubble: get.bubble![0]!, pointer: get.pointer![0]!,
  };
}
