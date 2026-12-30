import { flameColour } from '../art/fire';
import { h } from './dom';
import { t } from '../core/strings';

const FACE = [0x4e1028, 0x7d2424, 0xa94a24, 0xd07c34, 0xeeae5a, 0xffd994, 0xfff6dc];
const W = 550;
const H = 108;
const css = (c: number): string => `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;

/** Letters as a yes-or-no grid, taken from the lettering font. */
function letters(text: string, size: number, spacing: number, base: number): { on: Uint8Array; at: number[] } {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  let widths: number[] = [];
  // Letters as large as asked for, or smaller when the words would not fit
  for (; size > 10; size--) {
    g.font = `900 ${size}px Cinzel, serif`;
    widths = [...text].map((c) => g.measureText(c).width + spacing);
    if (widths.reduce((a, b) => a + b, -spacing) < W - 14) break;
  }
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

/** The title, carved in gold: bevelled letters, a lantern in the first O, a burning legion sword and the small word below. */
function paint(): HTMLCanvasElement {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const dot = (x: number, y: number, c: number): void => {
    g.fillStyle = css(c);
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const base = 45;
  const big = t('title.big').toUpperCase();
  const { on, at } = letters(big, 56, 1, base);
  const has = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x] === 1;
  // Black outline, then a thick crimson side below each letter
  g.fillStyle = '#0a0410';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (has(x, y)) g.fillRect(x - 2, y - 2, 5, 11);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (has(x, y)) for (let k = 1; k <= 5; k++) if (!has(x, y + k)) dot(x, y + k, k < 3 ? 0x9a1238 : 0x5c0a26);
  const d = depth(on);
  const edge = 3.4;
  const up = (x: number, y: number): number => Math.min(edge, d[y * W + x] ?? 0);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!has(x, y)) continue;
      const nx = up(x - 1, y) - up(x + 1, y);
      const ny = up(x, y - 1) - up(x, y + 1);
      const flat = d[y * W + x]! >= edge;
      // Lit from the upper left. The flat middle fades from bright at the top to deep gold below.
      let v = flat ? 0.7 - ((y - 14) / 32) * 0.28 : 0.5 + (-nx * 0.5 - ny * 0.62) * -0.36;
      v += (((x * 7 + y * 13) % 5) - 2) * 0.012;
      if (d[y * W + x]! < 1.2) v += -nx - ny < 0 ? 0.12 : -0.12;
      dot(x, y, FACE[Math.max(0, Math.min(6, Math.round(v * 6)))]!);
    }
  }
  if (big.includes('O')) lantern(dot, Math.round(at[big.indexOf('O')]!), base - 15);
  sword(dot, W / 2, 69);
  // The second line, small and pale
  const sub = letters(t('title.small').toUpperCase(), 20, 9, 101).on;
  g.fillStyle = '#0a0410';
  sub.forEach((v, i) => v && g.fillRect((i % W) - 1, ((i / W) | 0) - 1, 3, 4));
  sub.forEach((v, i) => v && dot(i % W, (i / W) | 0, ((i / W) | 0) < 94 ? 0xf6ecff : 0xc3a6f2));
  return canvas;
}

function lantern(dot: (x: number, y: number, c: number) => void, X: number, Y: number): void {
  const rows = ['...ggg...', '..g...g..', '..g...g..', '.kkkkkkk.', '.kGGGGGk.', '.kkkkkkk.', '.k.o.o.k.', '.kooyook.', '.koyyyok.', '.koywyok.', '.koywyok.', '.kkkkkkk.', 'kGGGGGGGk', '.kkkkkkk.'];
  const ink: Record<string, number> = { g: 0xb88a48, G: 0xf0bd5e, k: 0x1c0c1c, o: 0xe0501e, y: 0xffb03a, w: 0xfff6c8 };
  rows.forEach((row, y) => [...row].forEach((c, x) => ink[c] !== undefined && dot(X - 4 + x, Y - 7 + y, ink[c]!)));
}

function sword(dot: (x: number, y: number, c: number) => void, cx: number, Y: number): void {
  const from = cx - 158;
  const to = cx + 162;
  // Fire along the blade
  for (let x = from + 52; x < to - 6; x++) {
    for (let y = -17; y < 3; y++) {
      const cell = Math.floor((x - from) / 13);
      const c = flameColour((((x - from) % 13) - 6) / 5.4, (3 - y) / (12 + ((cell * 7) % 6)), cell * 3 + 2);
      if (c >= 0) dot(x, Y + y, c);
    }
  }
  const blade = [0x0a0410, 0xf4f8ff, 0xcbd8f0, 0x93a5cf, 0x7488b8, 0xb4c4e4, 0x6476a6, 0x0a0410];
  for (let x = from + 40; x < to; x++) {
    const tip = to - x;
    for (let i = 0; i < 8; i++) if (Math.abs(i - 3.5) <= Math.min(4, tip * 0.36)) dot(x, Y - 4 + i, tip * 0.36 < 4 && Math.abs(i - 3.5) > tip * 0.36 - 1 ? 0x0a0410 : blade[i]!);
  }
  // Grip, pommel and a crossguard shaped like spread wings
  for (let x = from + 9; x < from + 36; x++) for (let i = -3; i <= 3; i++) dot(x, Y + i, Math.abs(i) === 3 ? 0x0a0410 : (x + i) % 4 === 0 ? 0x3a1c5a : i < 0 ? 0x8a52c8 : 0x5c2c96);
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y < 40) dot(from + 5 + x, Y + y, x * x + y * y > 27 ? 0x0a0410 : x + y < -2 ? 0xffe9b0 : x + y < 4 ? 0xe8ae4c : 0x9a5c22);
  for (let y = -13; y <= 13; y++) {
    const bend = Math.round((y * y) / 26);
    const wide = 5 - Math.floor(Math.abs(y) / 4);
    for (let x = -1; x <= wide; x++) dot(from + 34 + bend + x, Y + y, x === -1 || x === wide || Math.abs(y) === 13 ? 0x0a0410 : y < -3 || x === 0 ? 0xffe2a0 : y < 5 ? 0xe8ae4c : 0xa8682a);
  }
}

/** Builds the title picture at a whole number of screen pixels, so it stays crisp. */
export function logo(): HTMLElement {
  const el = h('h1', { class: 'logo', 'aria-label': `${t('title.small')}: ${t('title.big')}` });
  void document.fonts.load('900 60px Cinzel', 'ASHES OF REICHTONIA').then(() => {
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
