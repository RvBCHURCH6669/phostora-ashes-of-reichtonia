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

/** A big panel: night-blue inside, a gold line around it. */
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

/** The eight-sided gold frame around the portrait, drawn as one picture. */
function portrait(): string {
  const n = 40;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d')!;
  const ring = (inset: number, colour: string): void => {
    g.fillStyle = colour;
    const cut = 9 - Math.floor(inset * 0.6);
    for (let y = inset; y < n - inset; y++) {
      const d = Math.max(0, cut - Math.min(y - inset, n - inset - 1 - y));
      g.fillRect(inset + d, y, n - 2 * (inset + d), 1);
    }
  };
  ring(0, INK);
  ring(1, '#8a5a24');
  ring(2, '#f2c46a');
  ring(3, '#b57a30');
  ring(4, INK);
  ring(5, '#241a4a');
  // The middle is cut out, so the face shows through from behind.
  g.globalCompositeOperation = 'destination-out';
  ring(6, '#000');
  return `url(${canvas.toDataURL()})`;
}

export function installFrames(): void {
  const css = document.documentElement.style;
  const navy = { fill: '#1d2166', light: '#3a42a4', low: '#12133f' };
  const purple = { fill: '#5a1fa0', light: '#8a45d8', low: '#371066' };
  const crimson = { fill: '#cf1247', light: '#ff5a80', low: '#820a30' };
  const blood = { fill: '#5e0f28', light: '#94243f', low: '#360716' };
  for (const [name, c] of Object.entries({ navy, purple, crimson, blood })) {
    css.setProperty(`--${name}`, plate(c, false));
    css.setProperty(`--${name}-on`, plate(c, true));
  }
  css.setProperty('--frame-panel', panel('#f0c673', '#7c4f22', '#130e2b'));
  css.setProperty('--frame-slot', slot('#8f86cf', '#4a3f86', '#d9d2ff', '#130d28'));
  css.setProperty('--frame-gold', slot('#f0bd5e', '#8a5a24', '#fff0c4', '#241542'));
  css.setProperty('--frame-portrait', portrait());
}
