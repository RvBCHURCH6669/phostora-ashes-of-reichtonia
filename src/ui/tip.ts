import { h } from './dom';
import { pageSize, size } from './size';

/** When the highlight was last moved by a key or a controller. A page that has just been opened shows no words by itself. */
export const nav = { at: -1e9 };
const box = h('div', { class: 'itemtip', role: 'tooltip' });
let on: HTMLElement | null = null;
let wait = 0;

const hide = (): void => {
  clearTimeout(wait);
  on = null;
  box.remove();
};
/** The thing it belongs to may be drawn anew at any time. Then the words go as well. */
const watch = (): void => {
  if (!on) return;
  if (!on.isConnected || !on.getClientRects().length) return hide();
  requestAnimationFrame(watch);
};
function show(el: HTMLElement, make: () => (Node | null)[]): void {
  const words = make().filter((x): x is Node => !!x);
  if (!words.length) return hide();
  on = el;
  box.replaceChildren(...words);
  document.getElementById('ui')!.append(box);
  const at = (e: HTMLElement): { left: number; right: number; top: number; width: number; height: number } => {
    const q = e.getBoundingClientRect();
    return { left: q.left / size.zoom, right: q.right / size.zoom, top: q.top / size.zoom, width: q.width / size.zoom, height: q.height / size.zoom };
  };
  const [r, b] = [at(el), at(box)];
  const page = pageSize();
  // To the right if there is room, else to the left, and never off the screen
  const x = r.right + 10 + b.width < page.w ? r.right + 10 : r.left - 10 - b.width;
  box.style.left = `${Math.max(6, Math.min(page.w - b.width - 6, x))}px`;
  box.style.top = `${Math.max(6, Math.min(page.h - b.height - 6, r.top - 6))}px`;
  requestAnimationFrame(watch);
}

/** Words that appear beside a thing while the mouse is over it, or while a key or a controller has marked it. A finger never sees them: touching opens the page beside it. */
export function tip(el: HTMLElement, make: () => (Node | null)[]): void {
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(wait);
    wait = window.setTimeout(() => el.isConnected && show(el, make), 110);
  });
  el.addEventListener('pointerleave', () => hide());
  el.addEventListener('pointerdown', () => hide());
  el.addEventListener('focus', () => {
    clearTimeout(wait);
    if (el.matches(':focus-visible') && performance.now() - nav.at < 400) wait = window.setTimeout(() => el.isConnected && document.activeElement === el && show(el, make), 60);
  });
  el.addEventListener('blur', () => hide());
}
