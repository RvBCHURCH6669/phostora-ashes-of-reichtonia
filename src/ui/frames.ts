/** Draws the pixel-art frames for menus and buttons once, and hands them to the stylesheet. */
const INK = '#08040e';
const N = 24;

function draw(paint: (box: (inset: number, colour: string, cut?: number) => void, g: CanvasRenderingContext2D) => void): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d')!;
  // A square with its corners stepped in by `cut` pixels
  paint((inset, colour, cut = 0) => {
    g.fillStyle = colour;
    for (let i = 0; i <= cut; i++) g.fillRect(inset + cut - i, inset + i, N - 2 * (inset + cut - i), N - 2 * (inset + i));
  }, g);
  return `url(${canvas.toDataURL()})`;
}

interface Paint {
  fill: string;
  light: string;
  low: string;
}

/** A flat coloured button: bright top edge, dark bottom edge. When chosen it gets a cream outline. */
const plate = (c: Paint, chosen: boolean): string =>
  draw((box, g) => {
    box(0, INK, 1);
    box(1, chosen ? '#ffe9b8' : c.low, chosen ? 1 : 0);
    if (chosen) box(2, INK);
    const e = chosen ? 3 : 1;
    g.fillStyle = c.fill;
    g.fillRect(e, e, N - 2 * e, N - 2 * e);
    g.fillStyle = c.light;
    g.fillRect(e, e, N - 2 * e, 2);
    g.fillStyle = c.low;
    g.fillRect(e, N - e - 3, N - 2 * e, 3);
  });

/** A small panel: dark parchment inside, a gold line around it. */
const panel = (line: string, dark: string, fill: string): string =>
  draw((box) => {
    box(0, INK, 2);
    box(1, dark, 2);
    box(2, line, 1);
    box(4, INK, 1);
    box(5, fill);
  });

/** The square slots at the bottom of the screen and the thumb buttons. */
const slot = (line: string, dark: string, stud: string, fill: string): string =>
  draw((box, g) => {
    box(0, INK, 2);
    box(1, dark, 2);
    box(1, line, 3);
    box(3, INK, 1);
    box(4, fill);
    g.fillStyle = stud;
    for (const [x, y] of [[3, 3], [N - 5, 3], [3, N - 5], [N - 5, N - 5]] as const) g.fillRect(x, y, 2, 2);
  });

/** The frame around the portrait: a square stood on its corner, iron outside, gold inside, with a stud on every point. */
function portrait(): string {
  const n = 57;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d')!;
  const c = (n - 1) / 2;
  const diamond = (r: number, colour: string): void => {
    g.fillStyle = colour;
    for (let y = -r; y <= r; y++) g.fillRect(c - (r - Math.abs(y)), c + y, 2 * (r - Math.abs(y)) + 1, 1);
  };
  diamond(28, INK);
  diamond(27, '#5c5348');
  // Light falls from the upper left
  g.fillStyle = '#8d8272';
  for (let k = 0; k <= 26; k++) g.fillRect(c - k, c - 26 + k, 1, 2);
  diamond(25, '#322c26');
  diamond(24, INK);
  diamond(23, '#d9a24a');
  g.fillStyle = '#ffe6ac';
  for (let k = 0; k <= 22; k++) g.fillRect(c - k, c - 22 + k, 1, 1);
  diamond(21, '#8a5a24');
  diamond(20, INK);
  g.globalCompositeOperation = 'destination-out';
  diamond(19, '#000');
  g.globalCompositeOperation = 'source-over';
  for (const [x, y] of [[c, 3], [3, c], [n - 4, c], [c, n - 4]] as const) {
    g.fillStyle = INK;
    g.fillRect(x - 3, y - 3, 7, 7);
    g.fillStyle = '#d9a24a';
    g.fillRect(x - 2, y - 2, 5, 5);
    g.fillStyle = '#fff0c4';
    g.fillRect(x - 1, y - 1, 2, 2);
  }
  return `url(${canvas.toDataURL()})`;
}

/** Noise that is the same every time. */
const grain = (x: number, y: number, k: number): number => {
  const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Smooth noise that fits together at the edges of a square of `n`. */
function soft(x: number, y: number, step: number, n: number, k: number): number {
  const m = n / step;
  const [gx, gy] = [x / step, y / step];
  const [x0, y0] = [Math.floor(gx), Math.floor(gy)];
  const [fx, fy] = [gx - x0, gy - y0].map((v) => v * v * (3 - 2 * v)) as [number, number];
  const at = (a: number, b: number): number => grain(a % m, b % m, k);
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}
/** Old dark parchment: stains, fibres and a little dirt. It repeats without a seam. */
function parchment(r: number, gr: number, b: number, deep: number): string {
  const n = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d')!;
  const d = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = 0.78 + (soft(x, y, 32, n, 1) - 0.5) * 0.36 * deep + (soft(x, y, 8, n, 2) - 0.5) * 0.18 * deep + (grain(x, y, 3) - 0.5) * 0.07 + (soft(x, y * 4 % n, 16, n, 4) > 0.86 ? 0.06 : 0);
    d.data.set([r * v, gr * v, b * v, 255], (y * n + x) * 4);
  }
  g.putImageData(d, 0, 0);
  return `url(${canvas.toDataURL()})`;
}
/** The border of a panel: a hammered iron band, a gold line inside it, and gold plates with a stud on the corners. */
function ironFrame(): string {
  const n = 48;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d')!;
  const box = (inset: number, colour: string): void => {
    g.fillStyle = colour;
    g.fillRect(inset, inset, n - 2 * inset, n - 2 * inset);
  };
  box(0, INK);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const edge = Math.min(x, y, n - 1 - x, n - 1 - y);
    if (edge > 7) continue;
    const lit = x === edge || y === edge ? 1.25 : 0.82;
    const v = (edge < 2 ? 1.18 : edge > 5 ? 0.7 : 1) * lit * (0.86 + grain(x >> 1, y >> 1, 7) * 0.28);
    g.fillStyle = `rgb(${Math.round(84 * v)} ${Math.round(76 * v)} ${Math.round(66 * v)})`;
    g.fillRect(x, y, 1, 1);
  }
  box(8, INK);
  box(9, '#c8923e');
  g.fillStyle = '#ffe2a0';
  g.fillRect(9, 9, n - 18, 1);
  g.fillRect(9, 9, 1, n - 18);
  box(10, '#6a4418');
  box(11, INK);
  g.clearRect(12, 12, n - 24, n - 24);
  for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    const put = (x: number, y: number, w: number, h: number, colour: string): void => {
      g.fillStyle = colour;
      g.fillRect(fx ? n - x - w : x, fy ? n - y - h : y, w, h);
    };
    put(0, 0, 15, 15, INK);
    put(1, 1, 13, 13, '#a87430');
    put(1, 1, 13, 2, '#f0c470');
    put(1, 1, 2, 13, '#f0c470');
    put(12, 2, 2, 12, '#6a4418');
    put(2, 12, 12, 2, '#6a4418');
    put(5, 5, 5, 5, INK);
    put(5, 5, 4, 4, '#ffe8b4');
    put(7, 7, 2, 2, '#b98336');
  }
  return `url(${canvas.toDataURL()})`;
}

export function installFrames(): void {
  const css = document.documentElement.style;
  const navy = { fill: '#3a322a', light: '#6c5e4c', low: '#1f1a15' };
  const purple = { fill: '#6e4a1c', light: '#b98a40', low: '#3c260c' };
  const crimson = { fill: '#96182c', light: '#d8546a', low: '#560a18' };
  const blood = { fill: '#4c1518', light: '#7e2c2c', low: '#2a0a0c' };
  for (const [name, c] of Object.entries({ navy, purple, crimson, blood })) {
    css.setProperty(`--${name}`, plate(c, false));
    css.setProperty(`--${name}-on`, plate(c, true));
  }
  css.setProperty('--frame-panel', panel('#d9a24a', '#5c5348', '#20160d'));
  css.setProperty('--frame-slot', slot('#8a7c68', '#453c32', '#d8ccb4', '#1c140c'));
  css.setProperty('--frame-gold', slot('#f0bd5e', '#8a5a24', '#fff0c4', '#3a230e'));
  css.setProperty('--frame-portrait', portrait());
  css.setProperty('--frame-iron', ironFrame());
  css.setProperty('--parchment', parchment(52, 37, 24, 1));
  css.setProperty('--parchment-lit', parchment(84, 60, 36, 1.1));
}
