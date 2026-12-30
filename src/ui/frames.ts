/** Draws the pixel-art frames for menus and buttons once, and hands them to the stylesheet. */
interface FrameColours {
  line: string;
  shade: string;
  light: string;
  fill: string;
  fill2: string;
  stud: string;
}

function frame(c: FrameColours): string {
  const n = 24;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d')!;
  const box = (inset: number, colour: string, cut = 0): void => {
    g.fillStyle = colour;
    g.fillRect(inset + cut, inset, n - 2 * (inset + cut), n - 2 * inset);
    g.fillRect(inset, inset + cut, n - 2 * inset, n - 2 * (inset + cut));
  };
  box(0, '#08040e', 1);
  box(1, c.shade, 1);
  g.fillStyle = c.line;
  g.fillRect(2, 1, n - 4, 2);
  g.fillRect(1, 2, 2, n - 4);
  g.fillStyle = c.light;
  g.fillRect(2, 1, n - 6, 1);
  box(3, '#08040e');
  box(4, c.fill);
  g.fillStyle = c.fill2;
  g.fillRect(4, n - 7, n - 8, 3);
  for (const [x, y] of [[1, 1], [n - 4, 1], [1, n - 4], [n - 4, n - 4]] as const) {
    g.fillStyle = c.shade;
    g.fillRect(x, y, 3, 3);
    g.fillStyle = c.stud;
    g.fillRect(x, y, 2, 2);
  }
  return `url(${canvas.toDataURL()})`;
}

export function installFrames(): void {
  const css = document.documentElement.style;
  const lavender = { line: '#8d7fc0', shade: '#4a3f78', light: '#b9aee6', stud: '#d6ccf5' };
  const gold = { line: '#e8b45a', shade: '#8a5a24', light: '#ffe2a0', stud: '#fff0c4' };
  css.setProperty('--frame-panel', frame({ ...lavender, fill: '#150d22', fill2: '#120a1d' }));
  css.setProperty('--frame-button', frame({ ...lavender, fill: '#1c1434', fill2: '#150e28' }));
  css.setProperty('--frame-gold', frame({ ...gold, fill: '#2a1a3c', fill2: '#20122f' }));
  css.setProperty('--frame-red', frame({ line: '#d3264b', shade: '#6d0f28', light: '#ff7d92', stud: '#ffc2cb', fill: '#3a0c1e', fill2: '#2b0816' }));
}
