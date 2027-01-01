import { CanvasSource, Texture } from 'pixi.js';

/** A tiny pixel alphabet, 5 wide and 7 tall. Each character is seven rows, written as one letter per row. */
const GLYPHS: Record<string, string> = {
  '0': 'ehjlphe', '1': '4c4444e', '2': 'eh1248v', '3': 'v2421he', '4': '26aiv22', '5': 'vgu11he', '6': '68guhhe', '7': 'v124888', '8': 'ehhehhe', '9': 'ehhf12c',
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'sihhhis', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh',
  N: 'hhpljhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hhha444', Z: 'v1248gv',
  a: '00e1fhf', b: 'ggmphhu', c: '00egghe', d: '11djhhf', e: '00ehvge', f: '698s888', g: '0fhhf1e', h: 'ggmphhh', i: '40c444e', j: '20622ic', k: 'ggikoki', l: 'c44444e', m: '00qllhh',
  n: '00mphhh', o: '00ehhhe', p: '00uhugg', q: '00djf11', r: '00mpggg', s: '00ege1u', t: '88s8896', u: '00hhhjd', v: '00hhha4', w: '00hhlla', x: '00ha4ah', y: '00hhf1e', z: '00v248v',
  'ä': 'a0e1fhf', 'ö': 'a0ehhhe', 'ü': 'a0hhhjd', 'ß': 'ciikiik', 'Ä': 'aehhvhh', 'Ö': 'aehhhhe', 'Ü': 'a0hhhhe',
  '.': '00000cc', ',': '0000c48', '!': '4444404', '?': 'eh12404', "'": 'c480000', '’': 'c480000', '-': '000e000', '+': '044v440', ':': '0cc0cc0', ';': '0cc0c48', '(': '2488842', ')': '8422248', '/': '01248g0', '%': 'op248j3', '"': 'aa00000', '…': '000000l', ' ': '0000000',
};

interface Glyph {
  rows: number[];
  left: number;
  width: number;
}
const glyphs = new Map<string, Glyph>();
for (const [c, code] of Object.entries(GLYPHS)) {
  const rows = [...code].map((d) => parseInt(d, 32));
  const all = rows.reduce((a, b) => a | b, 0);
  let left = 0;
  while (left < 4 && !(all & (16 >> left))) left++;
  let right = 4;
  while (right > 0 && !(all & (16 >> right))) right--;
  glyphs.set(c, c === ' ' ? { rows, left: 0, width: 3 } : { rows, left, width: right - left + 1 });
}

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const measure = (text: string): number => [...text].reduce((n, c) => n + (glyphs.get(c) ?? glyphs.get('?')!).width + 1, -1);

function stamp(g: CanvasRenderingContext2D, text: string, x: number, y: number, colour: number, low?: number): void {
  for (const c of text) {
    const s = glyphs.get(c) ?? glyphs.get('?')!;
    s.rows.forEach((bits, r) => {
      g.fillStyle = css(low !== undefined && r > 3 ? low : colour);
      for (let i = 0; i < s.width; i++) if (bits & (16 >> (s.left + i))) g.fillRect(x + i, y + r, 1, 1);
    });
    x += s.width + 1;
  }
}

export type Tone = 'gold' | 'crit' | 'white' | 'red' | 'green' | 'blue' | 'purple' | 'orange';
const TONES: Record<Tone, [number, number]> = {
  gold: [0xffe08a, 0xf0b04a],
  crit: [0xfff6d0, 0xff8a3a],
  white: [0xffffff, 0xd8cef0],
  red: [0xff8c94, 0xf0314f],
  green: [0xc8ffb0, 0x5fd86a],
  blue: [0xc4e4ff, 0x62a8ff],
  purple: [0xeccaff, 0xc77bff],
  orange: [0xffe2a0, 0xffa83a],
};
const cache = new Map<string, Texture>();

function finish(canvas: HTMLCanvasElement, key: string): Texture {
  const t = new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'nearest' }) });
  // Keep the newest few hundred. Damage numbers repeat a lot, so most are drawn only once.
  if (cache.size > 400) {
    const [old, tex] = cache.entries().next().value!;
    cache.delete(old);
    tex.destroy(true);
  }
  cache.set(key, t);
  return t;
}

/** Words or numbers with a thick dark outline. */
export function words(text: string, tone: Tone): Texture {
  const key = `${tone}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = measure(text) + 2;
  canvas.height = 10;
  const g = canvas.getContext('2d')!;
  for (let dy = 0; dy <= 2; dy++) for (let dx = 0; dx <= 2; dx++) stamp(g, text, dx, dy + 0, 0x12081c);
  stamp(g, text, 1, 1, TONES[tone][0], TONES[tone][1]);
  return finish(canvas, key);
}

/** One word in the letters of the titles, `px` screen pixels high: for what has to look like an event, not like a number. */
export function engraved(text: string, tone: Tone, px: number): Texture {
  const key = `cut|${tone}|${px}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  const font = `700 ${px}px Cinzel, serif`;
  const edge = Math.max(2, Math.round(px / 7));
  let g = canvas.getContext('2d')!;
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + edge * 2 + 2;
  canvas.height = Math.ceil(px * 1.15) + edge * 2;
  g = canvas.getContext('2d')!;
  g.font = font;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = edge * 2;
  g.strokeStyle = '#0b0a10';
  const [x, y] = [edge + 1, canvas.height / 2 + px * 0.06];
  g.strokeText(text, x, y);
  const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
  const light = g.createLinearGradient(0, y - px / 2, 0, y + px / 2);
  light.addColorStop(0.25, css(TONES[tone][0]));
  light.addColorStop(0.8, css(TONES[tone][1]));
  g.fillStyle = light;
  g.fillText(text, x, y);
  return finish(canvas, key);
}

/** A pale speech box with a little tail. */
export function speech(text: string): Texture {
  const key = `say|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const lines: string[] = [''];
  for (const w of text.split(' ')) {
    const last = lines[lines.length - 1]!;
    if (last && measure(`${last} ${w}`) > 120) lines.push(w);
    else lines[lines.length - 1] = last ? `${last} ${w}` : w;
  }
  const canvas = document.createElement('canvas');
  const w = Math.max(...lines.map(measure)) + 8;
  const h = lines.length * 9 + 5;
  canvas.width = w;
  canvas.height = h + 3;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#14110e';
  g.fillRect(1, 0, w - 2, h);
  g.fillRect(0, 1, w, h - 2);
  g.fillRect((w >> 1) - 3, h, 6, 1);
  g.fillRect((w >> 1) - 2, h + 1, 4, 1);
  g.fillStyle = '#e8e0cc';
  g.fillRect(1, 1, w - 2, h - 2);
  g.fillRect((w >> 1) - 2, h - 1, 4, 1);
  g.fillRect((w >> 1) - 1, h, 2, 1);
  g.fillStyle = '#bfb49a';
  g.fillRect(1, h - 2, w - 2, 1);
  lines.forEach((line, i) => stamp(g, line, 4, 3 + i * 9, 0x2e2419));
  return finish(canvas, key);
}
