import { flameColour } from '../art/fire';
import { blue, green, mix, red, rgb } from '../art/colour';
import { cracks, clouds } from '../art/noise';
import { h } from './dom';
import { t } from '../core/strings';
import { size as page } from './size';

/** Ash: from the shadow in a cut to the edge that catches the light. */
const FACE = [0x2b2a27, 0x4a4842, 0x6f6b61, 0x989285, 0xbdb6a6, 0xd9d2c1, 0xf1ebdc];
/** What still glows under the ash. */
const EMBER = [0x7a2408, 0xc44a12, 0xff8a2c, 0xffc870];
const W = 430;
const H = 134;
const css = (c: number): string => `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;
const grey = (c: number): number => {
  const v = red(c) * 0.34 + green(c) * 0.5 + blue(c) * 0.16;
  return rgb(v * 1.02, v, v * 0.94);
};
type Dot = (x: number, y: number, c: number) => void;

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

/** A crown with a crack down the middle and one point broken off. */
const CROWN = [
  '.................w...............',
  '................www..............',
  '......w.........wgw..............',
  '.....www.......wwgww.............',
  '......w........wg.gw......r......',
  '......ww......wwg.gww....rrg.....',
  'w.....wgw.....wgg.ggw....g.......',
  'ww....wggw...wwgg..ggw..wg......w',
  'wgw..wwggw..wwggg..gggwwgg.....wg',
  'wggwwwgggwwwwgggg..gggggggg..wwgg',
  '.wgggggggggggggg..gggggggggggggd.',
  '.wggggdgggggdggg..ggdgggggdggggd.',
  '.wwwwwwwwwwwwwww...wwwwwwwwwwwgd.',
  '..dgrgdgggrggdgg..gggrggdggrgdd..',
  '..ddddddddddddd...dddddddddddd...',
];
function crown(dot: Dot, X: number, Y: number): void {
  const ink: Record<string, number> = { w: 0xe6dfce, g: 0xa79f8e, d: 0x5b564c, r: 0xa8301c };
  const has = (x: number, y: number): boolean => (CROWN[y]?.[x] ?? '.') !== '.';
  CROWN.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '.') return dot(X - 16 + x, Y + y, ink[c]!);
    if (has(x - 1, y) || has(x + 1, y) || has(x, y - 1) || has(x, y + 1)) dot(X - 16 + x, Y + y, 0x080a09);
  }));
}

/** The name of the game, cut into ash-grey stone that has seen fire: a cracked crown above, Joseph's sword below. The second sheet is only the ember in the edges. */
function paint(): [HTMLCanvasElement, HTMLCanvasElement] {
  const sheet = (cls: string): HTMLCanvasElement => {
    const c = h('canvas', { 'aria-hidden': 'true', class: cls });
    c.width = W;
    c.height = H;
    return c;
  };
  const [canvas, glow] = [sheet('ash'), sheet('embers')];
  const pen = (c: HTMLCanvasElement): Dot => {
    const g = c.getContext('2d')!;
    return (x, y, colour) => {
      g.fillStyle = css(colour);
      g.fillRect(Math.round(x), Math.round(y), 1, 1);
    };
  };
  const dot = pen(canvas);
  const fire = pen(glow);
  /** Carves one line of letters. `edge` is how deep the slant of the cut goes. */
  const carve = (text: string, size: number, spacing: number, base: number, edge: number, worn: number): number[] => {
    const { on, at } = letters(text, size, spacing, base);
    // Time and fire have eaten at the edges, and there are cracks right through
    const d0 = depth(on);
    for (let i = 0; i < on.length; i++) {
      if (!on[i]) continue;
      const [x, y] = [i % W, (i / W) | 0];
      if (d0[i]! < 1.6 && clouds(x * 0.34, y * 0.34, 9, 2) > (worn > 1 ? 0.63 : 0.8)) on[i] = 0;
      if (worn > 1 && cracks(x * 0.032, y * 0.05, 5) < 0.018 && clouds(x * 0.05, y * 0.05, 2, 2) > 0.5) on[i] = 0;
    }
    const d = depth(on);
    const has = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x] === 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (has(x, y)) for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [0, 2], [1, 2]] as const) if (!has(x + i, y + j)) dot(x + i, y + j, 0x060807);
    const up = (x: number, y: number): number => Math.min(edge, d[y * W + x] ?? 0);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (!has(x, y)) continue;
      const nx = up(x - 1, y) - up(x + 1, y);
      const ny = up(x, y - 1) - up(x, y + 1);
      const flat = d[y * W + x]! >= edge;
      const rough = clouds(x * 0.16, y * 0.2, 31, 3) - 0.5;
      // Light from above. The flat face is scratched and stained
      let v = flat ? 0.69 - ((y - base + size * 0.7) / size) * 0.24 + rough * 0.42 : 0.52 + (nx * 0.5 + ny * 0.62) * 0.34 * -1 + rough * 0.2;
      if (cracks(x * 0.07, y * 0.09, 17) < 0.05 && worn > 1) v -= 0.24;
      dot(x, y, FACE[Math.max(0, Math.min(6, Math.round(v * 6)))]!);
      // The ember sits in the lower edges and in the deepest cuts
      const low = !has(x, y + 1) || !has(x + 1, y);
      if (low && clouds(x * 0.045, y * 0.06, 77, 2) > 0.42) fire(x, y, EMBER[clouds(x * 0.09, y * 0.1, 13, 2) > 0.6 ? 3 : 2]!);
      else if (d[y * W + x]! < 2.1 && ny < 0 && clouds(x * 0.045, y * 0.06, 77, 2) > 0.47) fire(x, y, EMBER[1]!);
    }
    return at;
  };
  crown(dot, W / 2, 1);
  carve(t('title.sub').toUpperCase(), 19, 8, 33, 2.2, 1);
  carve(t('title.top'), 53, 2, 82, 4.2, 2);
  // The gold has gone dull and the steel has no light left in it
  const old = (c: number): number => mix(mix(c, grey(c), 0.62), 0x1a1c1a, 0.34);
  sword((x, y, c) => dot(x, y, c === INK ? 0x060807 : old(c)), W / 2, 107);
  return [canvas, glow];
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
  // What is left of the fire along the blade
  for (let x = from + 100; x < from + long - 8; x++) {
    for (let y = -19; y < 0; y++) {
      const cell = Math.floor((x - from) / 13);
      const c = flameColour((((x - from) % 13) - 6) / 5.4, -y / (9 + ((cell * 7) % 5)), cell * 3 + 2);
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
  const el = h('h1', { class: 'logo', 'aria-label': t('title.name') });
  void document.fonts.load('900 60px Cinzel', 'REICHTONIA').then(() => {
    const [picture, glow] = paint();
    const fit = (): void => {
      if (!el.isConnected && picture.isConnected) return removeEventListener('resize', fit);
      const dpr = window.devicePixelRatio || 1;
      const k = Math.max(1, Math.floor(Math.min((innerHeight * dpr * 0.44) / H, (innerWidth * dpr * 0.86) / W)));
      for (const c of [picture, glow]) c.style.width = `${(W * k) / dpr / page.zoom}px`;
    };
    fit();
    addEventListener('resize', fit);
    el.append(picture, glow);
  });
  return el;
}
