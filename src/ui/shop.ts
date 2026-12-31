import { canLower, canRaise, pointsLeft, recommended, scoresOf } from '../core/character';
import { gear, STATS, type GearData, type GearSlot } from '../core/data';
import { Rng } from '../core/rng';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Hero } from '../entities/hero';
import type { Held } from '../entities/pack';
import { asks, provisions, wares } from '../open/market';
import { goods, POTION } from '../core/items';
import type { Flags } from '../story/talk';
import { gearKind, gearLines, rarityColour, thingPicture } from './bag';
import { button, h, moveFocus } from './dom';
import { icon } from './icons';

const S = D.shop;
export type ShopKind = 'smith' | 'healer' | 'supplies' | 'seer';
interface Ware {
  key: string;
  name: string;
  line: string;
  price: number;
  head: Element;
  colour?: string;
  /** Why it cannot be bought right now, or null. */
  no: string | null;
  buy(): void;
}
const priceOf = (g: GearData): number => (g.made ? g.value : (S.prices[g.rarity as keyof typeof S.prices] ?? 60));
/** What a trader gives for something out of the bag. */
export const offerFor = (h: Held): number => Math.max(1, Math.round((h.gear ? priceOf(h.gear) * S.sells : h.good!.value * S.sellsGoods) * h.n));

/** What the smith has on this day: always the same few things until the next one. */
export function stock(hero: Hero, day: number): GearData[] {
  const rng = new Rng(day * 97 + 11);
  const fits = [...gear.values()].filter((g) => (g.fits === 'any' || g.fits === hero.weapon.family) && !hero.bag.includes(g.id) && !g.story && (day > 10 || g.rarity !== 'legendary'));
  return fits.map((g) => ({ g, k: rng.next() })).sort((a, b) => a.k - b.k).slice(0, S.wares).map((x) => x.g);
}

/** A trader in Midstad: what they have, what it costs, and what is in the purse. */
export class Shop {
  private el: HTMLElement | null = null;
  private over: () => void = () => undefined;
  private wares: GearData[] = [];
  /** The war is over: other things are sold now. */
  private free = false;

  constructor(private readonly root: HTMLElement) {
    addEventListener('keydown', (e) => this.key(e), true);
  }
  get open(): boolean {
    return !!this.el;
  }

  /** `place` is where the trader stands: in the open world every land has its own things. */
  show(kind: ShopKind, hero: Hero, flags: Flags, over: () => void, place = { area: '', day: 0 }): void {
    this.close();
    this.over = over;
    this.free = flags.open === true;
    this.wares = kind !== 'smith' ? [] : this.free ? wares(hero, place.area, flags, place.day) : stock(hero, Number(flags.siege ?? 0));
    this.el = h('div', { class: 'screen shade reward shop' });
    this.root.append(this.el);
    this.draw(kind, hero, flags);
    this.el.querySelector<HTMLElement>('button:not([disabled])')?.focus();
  }

  private draw(kind: ShopKind, hero: Hero, flags: Flags): void {
    const el = this.el;
    if (!el) return;
    {
      const again = (): void => this.draw(kind, hero, flags);
      const pay = (price: number, act: () => void): void => {
        if (hero.coins < price) return;
        hero.coins -= price;
        act();
        again();
      };
      const list = kind === 'seer' ? [] : this.list(kind, hero, flags);
      const body = kind === 'seer' ? this.scores(hero, pay, again) : h('div', { class: 'wares scroll' }, ...list.map((w) => {
        const poor = hero.coins < w.price;
        const buy = button(w.no ?? (w.price > 0 ? t('shop.price', { n: w.price }) : w.price ? t('shop.get', { n: -w.price }) : t('shop.free')), () => pay(w.price, w.buy), w.no || poor ? '' : 'crimson');
        buy.toggleAttribute('disabled', !!w.no || poor);
        buy.dataset.key = w.key;
        const name = h('b', {}, w.name);
        if (w.colour) name.style.color = w.colour;
        return h('div', { class: 'ware' }, h('div', { class: 'wpic' }, w.head), h('div', { class: 'wtext' }, name, h('span', {}, w.line)), buy);
      }));
      const leave = h('button', { class: 'btn', type: 'button', 'data-back': '1', 'data-key': 'leave', onclick: () => this.finish() }, t('shop.leave'));
      el.replaceChildren(h('div', { class: 'panel rpanel' }, h('div', { class: 'rhead' }, h('div', {}, h('h2', {}, t(`shop.${this.free ? 'open.' : ''}${kind}`)), h('p', {}, t(`shop.${this.free ? 'open.' : ''}${kind}.line`)))), body, h('div', { class: 'row' }, h('div', { class: 'purse' }, icon('coin'), String(hero.coins)), leave)));
    }
  }

  private list(kind: ShopKind, hero: Hero, flags: Flags): Ware[] {
    const n = (k: string): number => Number(flags[k] ?? 0);
    if (this.free && kind !== 'smith' && kind !== 'seer') {
      const things = provisions(kind).map((id): Ware => {
        const g = id === 'potion' ? POTION : goods.get(id)!;
        const price = Math.ceil(g.value * S.dearGoods);
        return { key: `buy-${id}`, name: g.name, line: `${g.line} ${t('shop.have', { n: hero.pack.count(id) })}`, price, head: thingPicture({ good: g }), colour: rarityColour(g), no: hero.pack.fits(id) ? null : t('shop.bagfull'), buy: () => void hero.pack.give(id) };
      });
      const heal: Ware[] = kind === 'healer' ? [{ key: 'heal', name: t('shop.heal'), line: t('shop.heal.line'), price: 0, head: icon('healing_word'), no: hero.hp >= hero.maxHp ? t('shop.healed') : null, buy: () => hero.refill() }] : [];
      return [...heal, ...things, ...this.sells(hero)];
    }
    if (kind === 'healer') return [
      { key: 'heal', name: t('shop.heal'), line: t('shop.heal.line'), price: 0, head: icon('healing_word'), no: hero.hp >= hero.maxHp ? t('shop.healed') : null, buy: () => hero.refill() },
      { key: 'potion', name: t('shop.potion'), line: t('shop.potion.line', { n: hero.potions }), price: S.potion, head: icon('potion'), no: hero.potions >= S.mostPotions ? t('shop.enough') : hero.pack.fits('potion') ? null : t('shop.bagfull'), buy: () => void hero.pack.give('potion') },
    ];
    if (kind === 'supplies') return [
      { key: 'food', name: t('shop.food'), line: t('shop.food.line', { n: n('supplies') }), price: S.food, head: icon('bag'), no: n('supplies') >= S.mostFood ? t('shop.enough') : null, buy: () => void (flags.supplies = n('supplies') + S.foodGives) },
      { key: 'oil', name: t('shop.oil'), line: t('shop.oil.line', { n: n('oil') }), price: S.oil, head: icon('fire'), no: n('oil') >= S.mostOil ? t('shop.enough') : null, buy: () => void (flags.oil = n('oil') + 1) },
    ];
    const buy: Ware[] = this.wares.map((g) => ({ key: `buy-${g.id}`, name: g.name, line: `${gearKind(g)}. ${gearLines(g).join(', ')}`, price: this.free ? asks(g) : priceOf(g), head: thingPicture({ gear: g }), colour: rarityColour(g), no: hero.bag.includes(g.id) ? t('shop.yours') : hero.pack.full ? t('shop.bagfull') : null, buy: () => {
      hero.pack.store(g.id);
      if (hero.canWear(g) && hero.betters(g)) hero.wear(g.id, g.slot as GearSlot);
    } }));
    return [...buy, ...this.sells(hero)];
  }

  /** Everything the hero can sell: junk first and all at once, then piece by piece. Locked things are not even offered. */
  private sells(hero: Hero): Ware[] {
    const worn = new Set(Object.values(hero.worn));
    const spare = hero.pack.list().filter((x) => x.id !== 'potion' && !worn.has(x.id) && hero.pack.mayGo(x) && x.good?.category !== 'quest' && !this.wares.some((g) => g.id === x.id));
    const away = (x: Held): void => {
      if (x.gear) hero.pack.lose(x.id);
      else hero.pack.spend(x.id, x.n);
    };
    const junk = spare.filter((x) => hero.pack.marks.get(x.id)?.junk);
    const all: Ware[] = junk.length ? [{ key: 'sell-junk', name: t('shop.junk', { n: junk.length }), line: t('shop.junk.line'), price: -junk.reduce((n, x) => n + offerFor(x), 0), head: icon('coin'), no: null, buy: () => junk.forEach(away) }] : [];
    return [...all, ...spare.map((x): Ware => {
      const what = (x.gear ?? x.good)!;
      return { key: `sell-${x.id}`, name: t('shop.sell', { what: x.n > 1 ? `${what.name} x${x.n}` : what.name }), line: x.gear ? gearLines(x.gear).join(', ') : what.line, price: -offerFor(x), head: thingPicture(x), colour: rarityColour(what), no: null, buy: () => away(x) };
    })];
  }

  /** Old Morag gives the points of a life back, once for every bottle. */
  private scores(hero: Hero, pay: (price: number, act: () => void) => void, again: () => void): HTMLElement {
    const c = hero.who;
    const { own } = this;
    if (!own) {
      const drink = button(t('shop.price', { n: S.respec }), () => pay(S.respec, () => void (this.own = { ...c.points })), hero.coins < S.respec ? '' : 'crimson');
      drink.toggleAttribute('disabled', hero.coins < S.respec);
      drink.dataset.key = 'drink';
      return h('div', { class: 'wares' }, h('div', { class: 'ware' }, h('div', { class: 'wpic' }, icon('potion')), h('div', { class: 'wtext' }, h('b', {}, t('shop.respec')), h('span', {}, t('shop.respec.line'))), drink));
    }
    const total = scoresOf({ people: c.people, points: own });
    const step = (text: string, key: string, can: boolean, act: () => void): HTMLElement => {
      const b = h('button', { class: 'btn step', type: 'button', 'data-key': key, onclick: () => { act(); again(); } }, text);
      b.toggleAttribute('disabled', !can);
      return b;
    };
    const left = pointsLeft(own);
    const done = button(t('shop.respec.done'), () => {
      c.points = own;
      this.own = null;
      hero.talents.reset();
      hero.rescore();
      this.finish();
    }, 'crimson');
    done.dataset.key = 'done';
    return h('div', { class: 'wares' },
      h('div', { class: 'cleft some' }, h('b', {}, String(left)), ` ${t('creator.left')}`),
      h('div', { class: 'points' }, ...STATS.map((s) => h('div', {}, h('span', {}, t(`stat.${s}`)), step('−', `${s}-`, canLower(own, s), () => void own[s]--), h('b', {}, String(total[s])), step('+', `${s}+`, canRaise(own, s), () => void own[s]++)))),
      h('div', { class: 'row' }, button(t('creator.recommended'), () => { this.own = recommended(c.job); again(); }), done));
  }
  private own: ReturnType<typeof recommended> | null = null;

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
    // Whoever has paid for a new life and walks away keeps the old one
    this.own = null;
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
