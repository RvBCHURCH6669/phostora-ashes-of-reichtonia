import { flameColour } from '../art/fire';
import { h } from './dom';
import { t } from '../core/strings';

const FACE = [0x4e1028, 0x7d2424, 0xa94a24, 0xd07c34, 0xeeae5a, 0xffd994, 0xfff6dc];
const W = 420;
const H = 122;
const css = (c: number): string => `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;

/** Letters as a yes-or-no grid, taken from the lettering font. */
function letters(text: string, size: number, spacing: number, base: number): { on: Uint8Array; at: number[] } {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.font = `900 ${size}px Cinzel, serif`;
  const widths = [...text].map((c) => g.measureText(c).width + spacing);
  let x = (W - widths.reduce((a, b) => a + b, -spacing)) / 2;
  const at: number[] = [];
  [...text].forEach((c, i) => {
    at.push(x + (widths[i]! - spacing) / 2);
    g.fillText(c, Math.round(x), base);
    x += widths[i]!;
  });
  const px = g.getImageData(0, 0, W, H).data;
  const on = new Uint8Array(W * H);
  for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3]! > 120 ? 1 : 0;
  return { on, at };
}

/** How far each filled pixel is from the edge of its letter. */
function depth(on: Uint8Array): Float32Array {
  const d = new Float32Array(on.length).fill(0);
  for (let i = 0; i < on.length; i++) d[i] = on[i] ? 99 : 0;
  const pass = (from: number, to: number, step: number, near: [number, number][]): void => {
    for (let i = from; i !== to; i += step) {
      if (!on[i]) continue;
      for (const [o, cost] of near) d[i] = Math.min(d[i]!, (d[i + o] ?? 0) + cost);
    }
  };
  pass(0, on.length, 1, [[-1, 1], [-W, 1], [-W - 1, 1.41], [-W + 1, 1.41]]);
  pass(on.length - 1, -1, -1, [[1, 1], [W, 1], [W + 1, 1.41], [W - 1, 1.41]]);
  return d;
}

/** The title, carved in gold: bevelled letters, a lantern in the first O and Joseph's burning sword below. */
function paint(): HTMLCanvasElement {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const dot = (x: number, y: number, c: number): void => {
    g.fillStyle = css(c);
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const base = 51;
  const { on, at } = letters(t('title.top'), 60, 2, base);
  const has = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x] === 1;
  // Black outline, then a thick crimson side below each letter
  g.fillStyle = '#0a0410';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (has(x, y)) g.fillRect(x - 2, y - 2, 5, 11);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (has(x, y)) for (let k = 1; k <= 5; k++) if (!has(x, y + k)) dot(x, y + k, k < 3 ? 0x9a1238 : 0x5c0a26);
  const d = depth(on);
  const edge = 4.2;
  const up = (x: number, y: number): number => Math.min(edge, d[y * W + x] ?? 0);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!has(x, y)) continue;
      const nx = up(x - 1, y) - up(x + 1, y);
      const ny = up(x, y - 1) - up(x, y + 1);
      const flat = d[y * W + x]! >= edge;
      // Lit from the upper left. The flat middle fades from bright at the top to deep gold below.
      let v = flat ? 0.68 - ((y - 12) / 42) * 0.26 : 0.5 + (-nx * 0.5 - ny * 0.62) * -0.36;
      v += (((x * 7 + y * 13) % 5) - 2) * 0.012;
      if (d[y * W + x]! < 1.2) v += -nx - ny < 0 ? 0.12 : -0.12;
      dot(x, y, FACE[Math.max(0, Math.min(6, Math.round(v * 6)))]!);
    }
  }
  lantern(dot, Math.round(at[2]!), base - 21);
  sword(dot, W / 2, 77);
  // The second line, small and pale
  const sub = letters(t('title.sub').toUpperCase(), 19, 3, 113).on;
  g.fillStyle = '#0a0410';
  sub.forEach((v, i) => v && g.fillRect((i % W) - 1, ((i / W) | 0) - 1, 3, 4));
  sub.forEach((v, i) => v && dot(i % W, (i / W) | 0, ((i / W) | 0) < 106 ? 0xf6ecff : 0xc3a6f2));
  return canvas;
}

function lantern(dot: (x: number, y: number, c: number) => void, X: number, Y: number): void {
  const rows = ['...ggg...', '..g...g..', '..g...g..', '.kkkkkkk.', '.kGGGGGk.', '.kkkkkkk.', '.k.o.o.k.', '.kooyook.', '.koyyyok.', '.koywyok.', '.koywyok.', '.kkkkkkk.', 'kGGGGGGGk', '.kkkkkkk.'];
  const ink: Record<string, number> = { g: 0xb88a48, G: 0xf0bd5e, k: 0x1c0c1c, o: 0xe0501e, y: 0xffb03a, w: 0xfff6c8 };
  rows.forEach((row, y) => [...row].forEach((c, x) => ink[c] !== undefined && dot(X - 4 + x, Y - 7 + y, ink[c]!)));
}

const INK = 0x0a0410;
const GOLD = [0x5a2c12, 0x96591e, 0xd2902f, 0xf0bd5e, 0xffe9ae];
const RUBY = [0x5a0616, 0xa80c24, 0xe8263c, 0xff8f86];
const STEEL = [0x55618a, 0x8795bd, 0xb9c6e2, 0xe6eefc, 0xffffff];

/** Joseph's sword: a gold hilt set with rubies, and a broad blade with gold laid along its middle. Exported so it can be tested without a page. */
export function sword(dot: (x: number, y: number, c: number) => void, cx: number, Y: number): void {
  const from = cx - 128;
  const long = 256;
  const guard = 52;
  /** Half the height of the steel at each place along the blade, hooks and all. */
  const steel = (x: number): number => {
    if (x < 66) return 0;
    // Two hooks that sweep out behind the hilt
    if (x < 76) return 5 + ((x - 66) / 10) ** 1.6 * 7;
    if (x < 90) return 12 - Math.sin(((x - 76) / 14) * Math.PI * 0.5) * 4.6;
    const end = long - x;
    return end > 24 ? 7.4 + Math.min(1, (x - 90) / 60) * 0.8 : (end / 24) ** 0.8 * 8.2;
  };
  /** The gold plate that runs from the hilt into the blade. */
  const plate = (x: number): number => (x < 58 || x > 116 ? 0 : x < 100 ? 6.6 - (x - 58) * 0.055 : 4.3 * (1 - (x - 100) / 16) + 0.4);
  const gem = (x: number, y: number, gx: number, w: number, tall: number): number => {
    const d = Math.abs(x - gx) / w + Math.abs(y) / tall;
    if (d > 1.32) return -1;
    if (d > 1) return y < 0 ? GOLD[4]! : GOLD[1]!;
    // Four cut faces and a spark
    if (Math.abs(x - gx + w * 0.3) < 1 && Math.abs(y + tall * 0.3) < 1) return 0xffe4dc;
    return RUBY[y < 0 ? (x < gx ? 3 : 2) : x < gx ? 1 : 0]!;
  };
  const gold = (light: number): number => GOLD[Math.max(0, Math.min(4, Math.round(light * 4)))]!;
  const colour = (x: number, y: number): number => {
    const a = Math.abs(y);
    // Pommel
    const p = gem(x, y, 8, 5.4, 5);
    if (p >= 0) return p;
    if (Math.abs(x - 8) / 11 + a / 9.6 <= 1) return gold(0.55 - y * 0.06);
    // Grip of dark red leather between two gold collars
    if (x >= 17 && x <= 21 && a <= 4.6) return gold(0.62 - y * 0.09);
    if (x > 21 && x < 43 && a <= 3.6) return (x + y + 40) % 5 === 0 ? 0x2c0a10 : y < -1 ? 0x9c3a3a : y < 2 ? 0x74222a : 0x4c141c;
    if (x >= 43 && x <= 47 && a <= 5) return gold(0.62 - y * 0.09);
    // The great ruby where hilt and blade meet
    const g = gem(x, y, guard + 4, 8, 5.6);
    if (g >= 0) return g;
    // Crossguard: two arms that flare into wide, hollow ends
    if (a <= 17) {
      const mid = guard + (a / 17) ** 2 * 3;
      const half = a < 9 ? 5 - a * 0.17 : 3.2 + ((a - 9) / 8) ** 1.5 * 6.4;
      const hollow = a > 14 && Math.abs(x - mid) < (a - 14) * 1.7;
      if (Math.abs(x - mid) <= half && !hollow) return Math.abs(x - mid) < 0.8 && a > 6 && a < 14 ? GOLD[1]! : gold(0.6 - ((x - mid) / half) * 0.22 - y * 0.02);
    }
    // Two smaller rubies set into the plate
    for (const [gx, w, tall] of [[78, 6.4, 3.4], [96, 5, 2.6]] as const) {
      const r = gem(x, y, gx, w, tall);
      if (r >= 0) return r;
    }
    if (a <= plate(x)) return a > plate(x) - 1 ? GOLD[y < 0 ? 4 : 1]! : gold(0.58 - y * 0.07);
    const h2 = steel(x);
    if (a > h2 || x > long) return -1;
    // Gold laid into the middle of the steel, with vines cut into it
    const inlay = x < long - 30 ? 3.3 : 3.3 * Math.max(0, 1 - (x - (long - 30)) / 14);
    if (a < inlay) {
      const vine = Math.abs(y - Math.sin(x * 0.42) * 2) < 0.75 || (a > 1.6 && Math.floor(x + 2) % 15 === 0);
      return vine ? GOLD[1]! : gold(0.7 - y * 0.08);
    }
    if (a - inlay < 1) return STEEL[0]!;
    if (h2 - a < 1.1) return STEEL[y < 0 ? 4 : 3]!;
    return STEEL[y < 0 ? 3 : 1]!;
  };
  // Fire along the blade
  for (let x = from + 100; x < from + long - 8; x++) {
    for (let y = -19; y < 0; y++) {
      const cell = Math.floor((x - from) / 13);
      const c = flameColour((((x - from) % 13) - 6) / 5.4, -y / (13 + ((cell * 7) % 6)), cell * 3 + 2);
      if (c >= 0) dot(x, Y + y, c);
    }
  }
  for (let y = -19; y <= 19; y++) {
    for (let x = -3; x <= long + 2; x++) {
      const c = colour(x, y);
      if (c >= 0) dot(from + x, Y + y, c);
      else if (colour(x - 1, y) >= 0 || colour(x + 1, y) >= 0 || colour(x, y - 1) >= 0 || colour(x, y + 1) >= 0) dot(from + x, Y + y, INK);
    }
  }
}

/** Builds the title picture at a whole number of screen pixels, so it stays crisp. */
export function logo(): HTMLElement {
  const el = h('h1', { class: 'logo', 'aria-label': `${t('title.top')}: ${t('title.sub')}` });
  void document.fonts.load('900 60px Cinzel', 'PHOSTORA').then(() => {
    const picture = paint();
    const fit = (): void => {
      const dpr = window.devicePixelRatio || 1;
      const k = Math.max(1, Math.floor(Math.min((innerHeight * dpr * 0.38) / H, (innerWidth * dpr * 0.86) / W)));
      picture.style.width = `${(W * k) / dpr}px`;
    };
    fit();
    addEventListener('resize', fit);
    el.append(picture);
  });
  return el;
}
