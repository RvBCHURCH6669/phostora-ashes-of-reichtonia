import { loot } from '../core/data';
import { goods, POTION } from '../core/items';
import { t } from '../core/strings';
import type { Hero } from '../entities/hero';
import { make, planOf, recipesAt, type Plan } from '../open/craft';
import type { Station } from '../open/gather';
import { gearKind, gearLines, rarityColour, thingPicture } from './bag';
import { button, h, moveFocus } from './dom';

/** A place to work: what can be made here, what it takes, and how many of it. */
export class Craft {
  private el: HTMLElement | null = null;
  private over: () => void = () => undefined;
  private readonly many = new Map<string, number>();
  constructor(private readonly root: HTMLElement, private readonly sound: () => void) {
    addEventListener('keydown', (e) => this.key(e), true);
  }
  get open(): boolean {
    return !!this.el;
  }
  show(at: Station, hero: Hero, over: () => void): void {
    this.close();
    this.over = over;
    this.many.clear();
    this.el = h('div', { class: 'screen shade reward shop craft' });
    this.root.append(this.el);
    this.draw(at, hero);
    (this.el.querySelector<HTMLElement>('.ware .make:not([disabled])') ?? this.el.querySelector<HTMLElement>('button'))?.focus();
  }

  private draw(at: Station, hero: Hero): void {
    const { el } = this;
    if (!el) return;
    const scroll = el.querySelector('.wares')?.scrollTop ?? 0;
    const had = (document.activeElement as HTMLElement | null)?.dataset.key ?? '';
    const again = (): void => this.draw(at, hero);
    // What can be made stands on top
    const plans = recipesAt(at).map((r) => planOf(hero, r)).sort((a, b) => Number(!!a.no) - Number(!!b.no));
    const list = h('div', { class: 'wares scroll' }, ...plans.map((p) => this.row(p, hero, again)));
    const leave = h('button', { class: 'btn', type: 'button', 'data-back': '1', 'data-key': 'leave', onclick: () => this.finish() }, t('shop.leave'));
    el.replaceChildren(h('div', { class: 'panel rpanel' }, h('div', { class: 'rhead' }, h('div', {}, h('h2', {}, t(`craft.${at}`)), h('p', {}, t(`craft.${at}.line`)))), list, h('div', { class: 'row' }, h('span', { class: 'purse' }, t('craft.bag', { n: hero.pack.used, max: hero.pack.size })), leave)));
    list.scrollTop = scroll;
    const same = had ? el.querySelector<HTMLElement>(`[data-key="${had}"]:not([disabled])`) : null;
    (same ?? el.querySelector<HTMLElement>('.ware .make:not([disabled])') ?? leave).focus({ preventScroll: !!same });
  }

  private row(p: Plan, hero: Hero, again: () => void): HTMLElement {
    const { id } = p.recipe;
    const thing = p.gear ?? (p.good === POTION.id ? POTION : p.good ? goods.get(p.good)! : p.old);
    const most = p.good ? p.most : Math.min(1, p.most);
    const n = Math.max(1, Math.min(this.many.get(id) ?? 1, Math.max(1, most)));
    const name = h('b', {}, p.n * n > 1 ? `${p.name} x${p.n * n}` : p.name);
    if (thing && 'tier' in thing) name.style.color = rarityColour(thing);
    const line = p.gear ? `${loot.rarities[p.gear.rarity].name} ${gearKind(p.gear).toLowerCase()}. ${gearLines(p.gear).join(', ')}` : p.good ? (p.good === POTION.id ? POTION.line : goods.get(p.good)!.line) : '';
    const needs = h('div', { class: 'needs' }, ...p.needs.map(([what, k]) => {
      const have = hero.pack.count(what);
      const g = what === POTION.id ? POTION : goods.get(what)!;
      return h('span', { class: have >= k * n ? 'good' : 'bad', title: g.name }, thingPicture({ good: g }), h('i', {}, `${Math.min(have, 999)}/${k * n}`), h('em', {}, g.name));
    }));
    const set = (k: number): void => {
      this.many.set(id, Math.max(1, Math.min(most, k)));
      again();
    };
    const step = (text: string, key: string, k: number, can: boolean): HTMLElement => {
      const b = h('button', { class: 'btn step', type: 'button', 'data-key': `${key}-${id}`, 'aria-label': t(k > 0 ? 'craft.more' : 'craft.fewer'), onclick: () => set(n + k) }, text);
      b.toggleAttribute('disabled', !can);
      return b;
    };
    const go = button(p.no ?? t('craft.make'), () => {
      if (make(hero, p.recipe, n)) this.sound();
      this.many.delete(id);
      again();
    }, p.no ? 'make' : 'make crimson');
    go.toggleAttribute('disabled', !!p.no);
    go.dataset.key = `make-${id}`;
    return h('div', { class: `ware ${p.no ? 'cannot' : ''}` }, h('div', { class: 'wpic' }, thing ? thingPicture('bonus' in thing ? { gear: thing } : { good: thing }) : null), h('div', { class: 'wtext' }, name, line ? h('span', {}, line) : null, needs), most > 1 ? h('div', { class: 'count' }, step('−', 'less', -1, n > 1), h('b', {}, String(n)), step('+', 'more', 1, n < most)) : h('div', {}), go);
  }

  back(): void {
    if (this.el) this.finish();
  }
  private finish(): void {
    const { over } = this;
    this.close();
    over();
  }
  close(): void {
    this.el?.remove();
    this.el = null;
  }
  private key(e: KeyboardEvent): void {
    if (!this.el?.isConnected) return;
    if (e.code === 'Escape') {
      e.stopPropagation();
      if (!e.repeat) this.finish();
      return;
    }
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (!dir) return;
    e.stopPropagation();
    e.preventDefault();
    moveFocus(this.el, dir[0]!, dir[1]!);
  }
}
