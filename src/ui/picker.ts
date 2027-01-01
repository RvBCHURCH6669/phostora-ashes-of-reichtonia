import { h } from './dom';
import { icon } from './icons';
import { pageSize, size } from './size';

export interface Choice {
  id: string;
  icon: string;
  name: string;
  text: string;
  now: boolean;
}

/**
 * The little menu that pulls up from an ability button, with an arrow pointing at it.
 * Touch: tap one. PC: hold the key and press a number or turn the wheel, or just click.
 */
export class Picker {
  private el: HTMLElement | null = null;
  private list: Choice[] = [];
  private at = 0;
  private turned = false;
  private opened = 0;
  private pick: (id: string | null) => void = () => undefined;

  constructor(private readonly root: HTMLElement) {
    // These run before the game's own keys, so 1 and 2 choose something instead of using an ability
    addEventListener('keydown', (e) => this.key(e), true);
    addEventListener('keyup', (e) => {
      if (!this.el || e.code.startsWith('Digit')) return;
      // Letting go after turning the wheel takes what is marked
      if (this.turned) this.done(this.list[this.at]?.id ?? null);
      else if (performance.now() - this.opened > 450 && /^Key[QE]$/.test(e.code)) this.done(null);
    }, true);
    addEventListener('wheel', (e) => {
      if (!this.el) return;
      e.stopPropagation();
      this.turned = true;
      this.mark(this.at + Math.sign(e.deltaY || 1));
    }, true);
    addEventListener('pointerdown', (e) => {
      if (this.el && !this.el.contains(e.target as Node)) {
        e.stopPropagation();
        e.preventDefault();
        this.done(null);
      }
    }, true);
  }

  get open(): boolean {
    return this.el !== null;
  }

  show(anchor: DOMRect, title: string, list: Choice[], keys: boolean | readonly string[], pick: (id: string | null) => void): void {
    this.close();
    this.list = list;
    this.pick = pick;
    this.turned = false;
    this.opened = performance.now();
    const el = h('div', { class: `picker${list.length > 4 ? ' two' : ''}`, role: 'menu', 'aria-label': title }, h('b', { class: 'ptitle' }, title), h('div', { class: 'plist' }, ...list.map((c, i) => {
      const b = h('button', { class: 'pchoice', type: 'button', role: 'menuitem', onclick: () => this.done(c.id) }, icon(c.icon), h('span', {}, c.name), keys ? h('i', {}, Array.isArray(keys) ? (keys[i] ?? '') : String(i + 1)) : null);
      b.addEventListener('pointerenter', () => this.mark(i));
      return b;
    })), h('p', {}), h('u', {}));
    this.root.append(el);
    this.el = el;
    this.mark(Math.max(0, list.findIndex((c) => c.now)));
    // Above the button, kept inside the screen, with the arrow under it
    const now = el.getBoundingClientRect();
    const box = { width: now.width / size.zoom, height: now.height / size.zoom };
    const mid = (anchor.left + anchor.width / 2) / size.zoom;
    const left = Math.min(Math.max(8, mid - box.width / 2), pageSize().w - box.width - 8);
    el.style.left = `${left}px`;
    el.style.top = `${Math.max(6, anchor.top / size.zoom - box.height - 16)}px`;
    el.style.setProperty('--arrow', `${mid - left}px`);
  }

  /** With three things or fewer each direction is one of them: left, up, right. Longer lists are walked through. */
  pad(dx: number, dy: number): void {
    if (!this.el) return;
    if (this.list.length <= 3) {
      const at = dx < 0 ? 0 : dy < 0 ? 1 : dx > 0 ? 2 : -1;
      if (this.list[at]) this.done(this.list[at]!.id);
      return;
    }
    this.mark(this.at + (dx || dy));
  }
  take(): void {
    this.done(this.list[this.at]?.id ?? null);
  }
  cancel(): void {
    this.done(null);
  }

  close(): void {
    this.el?.remove();
    this.el = null;
  }

  private done(id: string | null): void {
    this.close();
    this.pick(id);
  }

  private mark(i: number): void {
    if (!this.el) return;
    this.at = (i + this.list.length) % this.list.length;
    this.el.querySelectorAll('.pchoice').forEach((b, k) => b.classList.toggle('on', k === this.at));
    this.el.querySelector('p')!.textContent = this.list[this.at]?.text ?? '';
  }

  private key(e: KeyboardEvent): void {
    if (!this.el) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat) return;
    const n = Number(e.code.replace(/^(Digit|Numpad)/, ''));
    if (n >= 1 && n <= this.list.length) return this.done(this.list[n - 1]!.id);
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') return this.mark(this.at + 1);
    if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') return this.mark(this.at - 1);
    if (e.code === 'Enter' || e.code === 'Space') return this.done(this.list[this.at]?.id ?? null);
    this.done(null);
  }
}
