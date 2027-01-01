import tips from '../../data/tips.json';
import { crescent as lantern } from '../art/lantern';
import { BLUE_FRAMES, forge } from '../art/silver';
import { h } from './dom';

/** Points from top to bottom: as a sign in the corner, and in the middle of a dark screen. */
const SMALL = 30;
const LARGE = 96;
/** The flame flickers, and the lantern swings once, in so many pictures. */
const FRAMES = BLUE_FRAMES * 2;

const strips = new Map<string, HTMLCanvasElement>();
/**
 * All pictures of the lantern side by side, lit or dark. The browser pushes this strip along by itself, so the flame goes
 * on burning even while the game is busy building a city.
 */
function strip(size: number, lit: boolean, sways: boolean): HTMLCanvasElement {
  const key = `${size}${lit}${sways}`;
  const old = strips.get(key);
  if (old) return old;
  const n = lit ? FRAMES : sways ? FRAMES : 1;
  const c = h('canvas', {});
  const room = sways ? 8 : 0;
  for (let f = 0; f < n; f++) {
    const p = forge(lantern, size, f % BLUE_FRAMES, lit ? 1 : 0);
    const w = p.w + room;
    if (!f) [c.width, c.height] = [w * n, p.h];
    const g = c.getContext('2d')!;
    const one = h('canvas', { width: p.w, height: p.h });
    one.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.px), p.w, p.h), 0, 0);
    // It hangs on its ring: the further down, the further it swings. Whole points only, so that it stays sharp
    const swing = sways ? Math.sin((f / n) * Math.PI * 2) * 3.2 : 0;
    for (let y = 0; y < p.h; y++) g.drawImage(one, 0, y, p.w, 1, f * w + room / 2 + Math.round(swing * (y / p.h)), y, p.w, 1);
  }
  strips.set(key, c);
  return c;
}
const copyOf = (c: HTMLCanvasElement): HTMLCanvasElement => {
  const k = h('canvas', { width: c.width, height: c.height });
  k.getContext('2d')!.drawImage(c, 0, 0);
  return k;
};
function picture(size: number, lit: boolean, sways: boolean): HTMLElement {
  const s = copyOf(strip(size, lit, sways));
  const n = lit || sways ? FRAMES : 1;
  const el = h('span', { class: `lpic ${lit ? 'lit' : 'dark'}` }, s);
  el.style.setProperty('--w', String(s.width / n));
  el.style.setProperty('--h', String(s.height));
  el.style.setProperty('--n', String(n));
  return el;
}
/** The small lantern, as a sign. */
export const lanternSign = (): HTMLElement => h('span', { class: 'lsign', 'aria-hidden': 'true' }, picture(SMALL, true, false));

let order: string[] = [];
const nextLine = (): string => {
  if (!order.length) order = [...tips.lines].sort(() => Math.random() - 0.5);
  return order.pop()!;
};

/** The screen between two places: a silver lantern in the dark. It is lit, it burns, and when the way is free it flares once and the game appears. */
export class LanternScreen {
  readonly el: HTMLElement;
  private timer = 0;
  private gone = false;
  /** `quiet`: in the middle of a film. Then it only comes if the wait is long, and says nothing. */
  constructor(private readonly quiet = false, private readonly over: () => void = () => undefined) {
    const line = h('p', { class: 'lline' }, quiet ? '' : nextLine());
    const sparks = h('span', { class: 'lsparks', 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, (_, i) => {
      const s = h('i', {});
      s.style.cssText = `--x:${Math.round(Math.sin(i * 2.4) * 46)}px;--d:${(i * 0.37).toFixed(2)}s;--t:${(2.3 + (i % 4) * 0.5).toFixed(1)}s;--s:${i % 3 ? 2 : 3}px`;
      return s;
    }));
    this.el = h('div', { class: `loading${quiet ? ' bare' : ''}`, role: 'status', 'aria-label': 'Loading' }, h('div', { class: 'lhang' }, h('span', { class: 'lhalo' }), picture(LARGE, false, true), picture(LARGE, true, true), sparks), line);
    if (!quiet) this.timer = window.setInterval(() => {
      line.classList.add('away');
      setTimeout(() => {
        line.textContent = nextLine();
        line.classList.remove('away');
      }, 450);
    }, tips.every * 1000);
  }
  /** One last flare, and then the picture behind it. Safe to call more than once. */
  finish(): void {
    if (this.gone) return;
    this.gone = true;
    clearInterval(this.timer);
    this.over();
    this.el.classList.add('done');
    setTimeout(() => this.el.remove(), this.quiet ? 60 : 720);
  }
  /** Away at once, because another journey has begun. */
  drop(): void {
    this.gone = true;
    clearInterval(this.timer);
    this.over();
    this.el.remove();
  }
}
/** Everything is drawn before it is needed for the first time. */
export const warmLantern = (): void => {
  for (const lit of [true, false]) strip(LARGE, lit, true);
  strip(SMALL, true, false);
};
