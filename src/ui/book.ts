import { t } from '../core/strings';
import { h, moveFocus } from './dom';
import { steers } from './focusRows';
import { icon } from './icons';
import { nav } from './tip';

/** The seven pages of the menu, from left to right. */
export const TABS = ['sheet', 'bag', 'talents', 'quests', 'map', 'crew', 'options'] as const;
export type Tab = (typeof TABS)[number];
const SIGNS: Record<Tab, string> = { sheet: 'person', bag: 'bag', talents: 'talents', quests: 'quest', map: 'map', crew: 'survivors', options: 'options' };

export interface BookHost {
  page(tab: Tab): HTMLElement;
  /** A small number on a tab that wants to be looked at, or nothing. */
  badge(tab: Tab): string;
  close(): void;
  /** A scene is running: only the last page can be opened. */
  only(): boolean;
  /** What the two bumpers of the controller in use are called. */
  bumpers(): [string, string];
}
/** Which screen belongs to which book, so that keys and the controller find it. */
export const books = new WeakMap<Element, Book>();
const THINGS = 'button, input, textarea';
const seen = (e: HTMLElement): boolean => e.getClientRects().length > 0 && !(e as HTMLButtonElement).disabled;

/** The menu of the game: one frame with tabs along the top, and a page for each of them. It remembers where the highlight was on every page. */
export class Book {
  readonly el = h('div', { class: 'screen shade book' });
  tab: Tab = 'sheet';
  private readonly bar = h('nav', { class: 'booktabs', role: 'tablist' });
  private readonly body = h('div', { class: 'bookbody' });
  private readonly places = new Map<Tab, string>();

  constructor(private readonly host: BookHost) {
    books.set(this.el, this);
    this.el.append(h('div', { class: 'panel bookpanel' },
      h('div', { class: 'booktop' }, h('kbd', { class: 'glyph onlypad' }, host.bumpers()[0]), this.bar, h('kbd', { class: 'glyph onlypad' }, host.bumpers()[1]), h('button', { class: 'btn icon-btn bookclose', type: 'button', 'aria-label': t('close'), title: t('close'), 'data-key': 'book-close', onclick: () => host.close() }, '✕')),
      this.body));
    this.el.addEventListener('focusin', (e) => {
      const key = (e.target as HTMLElement).dataset.key;
      if (key && this.body.contains(e.target as Node)) this.places.set(this.tab, key);
    });
    // Whatever was bought or learned on a page may change the small numbers on the tabs
    this.el.addEventListener('click', () => setTimeout(() => this.el.isConnected && this.tabs()));
  }

  /** The pages that can be opened now. */
  get list(): readonly Tab[] {
    return this.host.only() ? ['options'] : TABS;
  }
  private tabs(): void {
    const had = this.bar.contains(document.activeElement);
    this.bar.replaceChildren(...this.list.map((id) => {
      const on = id === this.tab;
      const n = this.host.badge(id);
      return h('button', { class: `booktab ${on ? 'on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(on), 'aria-label': t(`book.${id}`), title: t(`book.${id}`), 'data-key': `book-${id}`, onclick: () => this.open(id) }, icon(SIGNS[id]), h('span', {}, t(`book.${id}`)), n ? h('b', { class: 'nudge' }, n) : null);
    }));
    if (had) this.active?.focus({ preventScroll: true });
  }
  private get active(): HTMLElement | null {
    return this.bar.querySelector('[aria-selected="true"]');
  }

  /** Turns to a page. With `keys` the highlight goes there as well. */
  open(tab: Tab, keys = false): void {
    if (!this.list.includes(tab)) return;
    const way = Math.sign(TABS.indexOf(tab) - TABS.indexOf(this.tab));
    this.tab = tab;
    this.tabs();
    this.el.dataset.tab = tab;
    const page = this.host.page(tab);
    page.classList.add('bookpage');
    page.style.setProperty('--way', String(way));
    this.body.replaceChildren(page);
    if (keys) this.enter();
    else this.active?.focus({ preventScroll: true });
  }
  turn(by: number, keys: boolean): void {
    const { list } = this;
    this.open(list[(list.indexOf(this.tab) + by + list.length) % list.length]!, keys);
  }

  /** Down from the tabs: to where the highlight was the last time, or to where somebody would begin. */
  enter(): void {
    const all = [...this.body.querySelectorAll<HTMLElement>(THINGS)].filter(seen);
    const key = this.places.get(this.tab);
    const last = key ? all.find((e) => e.dataset.key === key) : undefined;
    const steer = steers.get(this.body.firstElementChild!);
    if (last) last.focus({ preventScroll: true });
    else if (steer) steer.settle();
    else (all.find((e) => e.matches('.on:not([role=tab]), .cell:not(.none)')) ?? all.find((e) => e.matches('.crimson')) ?? all[0])?.focus({ preventScroll: true });
    (document.activeElement as HTMLElement | null)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** The arrow keys and the cross of a controller. */
  move(dx: number, dy: number, pad: boolean): void {
    nav.at = performance.now();
    const now = document.activeElement as HTMLElement | null;
    if (!now || !this.el.contains(now)) return this.enter();
    if (now.closest('.booktop')) {
      if (dy > 0) this.enter();
      else if (dx) this.open(TABS[Math.min(TABS.length - 1, Math.max(0, TABS.indexOf(this.tab) + dx))]!);
      return;
    }
    const steer = steers.get(this.body.firstElementChild!);
    if (steer) {
      if (!steer.move(dx, dy, pad)) this.active?.focus({ preventScroll: true });
      return;
    }
    moveFocus(this.body, dx, dy);
    if (document.activeElement !== now) return;
    // Nothing above: up to the tabs. Nothing below: the page itself moves
    if (dy < 0) {
      const box = now.closest('.scroll');
      if (box && box.scrollTop > 4) box.scrollBy({ top: -90, behavior: 'smooth' });
      else this.active?.focus({ preventScroll: true });
    } else if (dy > 0) (now.closest('.scroll') ?? this.body.querySelector('.scroll'))?.scrollBy({ top: 90, behavior: 'smooth' });
  }
}
