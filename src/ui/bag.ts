import { gearPicture, goodPicture } from '../art/loot';
import { putDown } from '../combat/loot';
import type { World } from '../combat/world';
import { BONUSES, gear, loot, need, placesFor, tuning, type GearData, type GearSlot } from '../core/data';
import { bagRules, goods, POTION, type GoodData } from '../core/items';
import { arrange, plainView, type BagView } from '../core/sorting';
import { t } from '../core/strings';
import type { Hero } from '../entities/hero';
import type { Held } from '../entities/pack';
import { useGood } from '../entities/use';
import { Preview } from './creatorPreview';
import { button, h } from './dom';
import { pictureCanvas } from './hud';
import { icon } from './icons';
import { tip } from './tip';

/** Left and right of the figure, from head to toe. */
export const DOLL: readonly [readonly GearSlot[], readonly GearSlot[]] = [['head', 'cloak', 'chest', 'hands', 'legs', 'boots'], ['weapon', 'offhand', 'ring', 'ring2', 'trinket']];
export const rarityColour = (g: { rarity?: string; tier?: string; boss?: boolean }): string => g.boss ? loot.boss.colour : loot.rarities[(g.rarity ?? g.tier) as keyof typeof loot.rarities].colour;
export const gearKind = (g: GearData): string => `${g.boss ? loot.boss.name : loot.rarities[g.rarity].name} ${(g.made ? t(`sub.${g.sub}`) : t(`slot.${g.slot}`)).toLowerCase()}`;

/** "+12 health", "+8% damage" and so on. */
export function gearLines(g: GearData): string[] {
  const own = BONUSES.filter((b) => g.bonus[b]).map((b) => {
    const label = t(`bonus.${b}`);
    return `${g.bonus[b] > 0 ? '+' : '−'}${Math.abs(g.bonus[b])}${label.startsWith('%') ? '' : ' '}${label}`;
  });
  if (g.element) own.push(t('bag.element', { what: t(`element.${g.element}`).toLowerCase() }));
  return own;
}

const pictures = new Map<string, HTMLCanvasElement>();
/** Pictures are drawn once. A hundred slots would be slow otherwise. */
export function thingPicture(x: { gear?: GearData | null; good?: GoodData | null }): HTMLCanvasElement {
  const id = (x.gear ?? x.good)!.id;
  let c = pictures.get(id);
  if (!c) pictures.set(id, (c = pictureCanvas(x.gear ? gearPicture(x.gear) : goodPicture(x.good!))));
  const copy = h('canvas', { class: c.className });
  copy.width = c.width;
  copy.height = c.height;
  copy.getContext('2d')!.drawImage(c, 0, 0);
  return copy;
}

/** What a piece gives, line by line, and how that compares with what is worn in its place now. */
export function compared(hero: Hero, g: GearData, worn: GearSlot | null): { lines: HTMLElement[]; old: GearData | null } {
  const now = worn ? null : hero.worn[placesFor(g).find((s) => hero.worn[s]) ?? g.slot];
  const old = now && now !== g.id ? need(gear, now, 'gear.csv') : null;
  const lines: HTMLElement[] = [];
  for (const b of BONUSES) {
    if (!g.bonus[b] && !old?.bonus[b]) continue;
    const d = g.bonus[b] - (old?.bonus[b] ?? 0);
    const label = t(`bonus.${b}`);
    lines.push(h('p', { class: g.bonus[b] < 0 ? 'bad' : 'good' }, `${g.bonus[b] >= 0 ? '+' : '−'}${Math.abs(g.bonus[b])}${label.startsWith('%') ? '' : ' '}${label}`, old && d ? h('small', { class: d > 0 ? 'good' : 'bad' }, ` ${d > 0 ? '▲' : '▼'}${Math.abs(d)}`) : null));
  }
  if (g.sub === 'shield') lines.push(h('p', { class: 'good' }, t('bag.block', { n: Math.round((tuning.block.blockChance + tuning.block.tiers[g.rarity]) * 1000) / 10 })));
  if (g.element) lines.push(h('p', { class: 'good' }, t('bag.element', { what: t(`element.${g.element}`).toLowerCase() })));
  return { lines, old };
}
/** The words that appear beside a thing under the mouse or the highlight. */
export function thingTip(hero: Hero, x: { gear?: GearData | null; good?: GoodData | null; n?: number }, worn: GearSlot | null = null): (Node | null)[] {
  const what = x.gear ?? x.good;
  if (!what) return [];
  const name = h('b', {}, what.name);
  name.style.color = rarityColour(what);
  const { lines, old } = x.gear ? compared(hero, x.gear, worn) : { lines: [], old: null };
  return [name, h('small', {}, x.gear ? gearKind(x.gear) : `${loot.rarities[what.tier].name} ${t(`sub.${(what as GoodData).sub}`).toLowerCase()}`), ...lines,
    x.gear && !hero.mayUse(x.gear) ? h('p', { class: 'bad' }, t('bag.notYours')) : x.gear && x.gear.level > hero.level ? h('p', { class: 'bad' }, t('bag.tooEarly', { n: x.gear.level })) : null,
    h('em', {}, what.line), old ? h('div', { class: 'vs' }, t('bag.versus', { what: old.name })) : worn ? h('div', { class: 'vs' }, t('bag.wornNow')) : null];
}

const KEY = 'phostora-ashes.bag';
const CATS = bagRules.categories as { id: string; icon: string; subs?: string[] }[];
const TAGS = bagRules.tags as Record<string, string[]>;
function remembered(): BagView {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<BagView>;
    const p = plainView();
    return { tab: CATS.some((c) => c.id === v.tab) ? v.tab! : p.tab, sort: bagRules.sorts.includes(v.sort ?? '') ? v.sort! : p.sort, falling: !!v.falling, tags: Array.isArray(v.tags) ? v.tags.map(String) : [], search: '' };
  } catch {
    return plainView();
  }
}
const tagName = (tag: string): string => {
  const [group, value] = tag.split(':') as [string, string];
  return t(group === 'home' ? `people.${value}` : `${group}.${value}`);
};

export interface BagHost {
  world: World;
  /** Says something short at the bottom of the screen. */
  say(text: string): void;
  /** Marks a book as read. Returns false when it was read before. */
  read(id: string): boolean;
}

/** What the hero wears on the left, everything carried in the middle, and the chosen thing on the right. */
export function bagPage(host: BagHost): HTMLElement {
  const { world } = host;
  const { hero } = world;
  const { pack } = hero;
  const page = h('div', { class: 'bag' });
  const view = remembered();
  const keep = (): void => {
    try {
      localStorage.setItem(KEY, JSON.stringify(view));
    } catch {
      // Only for next time
    }
  };
  /** The chosen thing, and where it lies: worn, in the bag, or on the ground. */
  let chosen: string | null = hero.worn.weapon ?? null;
  let place: GearSlot | 'bag' | 'ground' = hero.worn.weapon ? 'weapon' : 'bag';
  /** The last thing chosen in the bag: what is put down when something on the ground is swapped for it. */
  let give: Held | null = null;
  if (!chosen) chosen = arrange(hero, view)[0]?.id ?? null;
  const ground = (): typeof world.drops => world.drops.filter((d) => (d.gear || d.good) && Math.hypot(d.x - hero.x, d.y - hero.y) < 2.8);

  const cell = (x: Held | null, where: GearSlot | 'bag' | 'ground', key: string): HTMLElement => {
    const what = x?.gear ?? x?.good;
    if (!x || !what) return where === 'bag' ? h('div', { class: 'cell none', 'aria-hidden': 'true' }) : h('button', { class: 'cell none', type: 'button', 'data-key': key, 'aria-label': `${t(`slot.${where}`)}: ${t('bag.nothing')}` });
    const m = pack.marks.get(x.id);
    const worn = where === 'bag' && Object.values(hero.worn).includes(x.id);
    const el = h('button', { class: `cell ${x.id === chosen && where === place ? 'on' : ''} ${m?.junk ? 'junk' : ''}`, type: 'button', 'data-key': key, 'aria-label': what.name, onclick: () => {
      chosen = x.id;
      place = where;
      if (where === 'bag') give = x;
      if (m) m.fresh = false;
      draw();
    } },
      thingPicture(x),
      worn ? h('i', {}, t('bag.worn')) : x.n > 1 ? h('i', { class: 'n' }, String(x.n)) : null,
      !worn && x.gear && where === 'bag' && hero.canWear(x.gear) && hero.betters(x.gear) ? h('i', { class: 'up' }, '▲') : null,
      x.gear && where !== 'ground' && !worn && where === 'bag' && !hero.canWear(x.gear) ? h('u', { class: 'cannot' }) : null,
      m?.star ? h('s', { class: 'star' }, '★') : m?.junk ? h('s', { class: 'rub' }, '✕') : m?.lock ? h('s', { class: 'lock' }, icon('lock')) : m?.fresh && where === 'bag' ? h('s', { class: 'new' }) : null,
    );
    el.style.setProperty('--rare', rarityColour(what));
    tip(el, () => (x.id === chosen && where === place && !document.body.classList.contains('usingpad') ? [] : thingTip(hero, x, where === 'bag' || where === 'ground' ? null : where)));
    return el;
  };

  const chips = (): HTMLElement | null => {
    const sorted = view.sort !== 'type' || view.falling;
    if (!sorted && !view.tags.length && !view.search) return null;
    const chip = (text: string, off: () => void, key: string): HTMLElement => h('button', { class: 'chip', type: 'button', 'data-key': key, onclick: () => { off(); keep(); draw(); } }, text, h('b', {}, '✕'));
    return h('div', { class: 'chips' },
      sorted ? chip(`${t(`sort.${view.sort}`)} ${view.falling ? '▼' : '▲'}`, () => { view.sort = 'type'; view.falling = false; }, 'chip-sort') : null,
      ...view.tags.map((x) => chip(tagName(x), () => { view.tags = view.tags.filter((y) => y !== x); }, `chip-${x}`)),
      view.search ? chip(`“${view.search}”`, () => { view.search = ''; }, 'chip-search') : null,
      h('button', { class: 'chip all', type: 'button', 'data-key': 'chip-all', onclick: () => { Object.assign(view, plainView(), { tab: view.tab }); keep(); draw(); } }, t('bag.clear')),
    );
  };

  /** Every order and every filter on one page. */
  const panel = (): void => {
    page.parentElement?.querySelector('.cover')?.remove();
    const cover = h('div', { class: 'screen shade cover bagfilter' });
    const paint = (): void => {
      const box = cover.querySelector<HTMLElement>('.scroll');
      const top = box?.scrollTop ?? 0;
      const row = (title: string, ...items: (HTMLElement | null)[]): HTMLElement => h('div', { class: 'frow' }, h('span', {}, title), h('div', {}, ...items));
      const pick = (text: string, on: boolean, key: string, act: () => void): HTMLElement => h('button', { class: `btn tagbtn ${on ? 'on' : ''}`, type: 'button', 'aria-pressed': String(on), 'data-key': key, onclick: () => { act(); keep(); paint(); draw(); } }, text);
      const tag = (group: string, v: string): HTMLElement => pick(tagName(`${group}:${v}`), view.tags.includes(`${group}:${v}`), `tag-${group}-${v}`, () => {
        const x = `${group}:${v}`;
        view.tags = view.tags.includes(x) ? view.tags.filter((y) => y !== x) : [...view.tags, x];
      });
      const search = h('input', { type: 'search', class: 'fsearch', placeholder: t('bag.search'), 'aria-label': t('bag.search'), maxlength: '30', 'data-key': 'search' });
      search.value = view.search;
      search.oninput = () => {
        view.search = search.value;
        draw();
        count();
      };
      search.onkeydown = (e) => {
        if (e.code === 'Enter' || e.code === 'NumpadEnter') close();
        if (e.code !== 'Escape' && !e.code.startsWith('Arrow')) e.stopPropagation();
      };
      const subs = view.tab === 'all' ? [] : (CATS.find((c) => c.id === view.tab)?.subs ?? []);
      const n = h('b', { class: 'fcount' });
      const count = (): void => void (n.textContent = t('bag.found', { n: arrange(hero, view).length }));
      count();
      cover.replaceChildren(h('div', { class: 'panel' },
        h('div', { class: 'fhead' }, h('h2', {}, t('bag.sortfilter')), n, search),
        h('div', { class: 'scroll' },
          row(t('bag.sort'), ...bagRules.sorts.map((x) => pick(`${t(`sort.${x}`)}${view.sort === x ? (view.falling ? ' ▼' : ' ▲') : ''}`, view.sort === x, `sort-${x}`, () => {
            // Pressing the same order again turns it round
            if (view.sort === x) view.falling = !view.falling;
            else [view.sort, view.falling] = [x, bagRules.falling.includes(x)];
          }))),
          row(t('bag.show'), ...TAGS.special!.map((v) => tag('special', v))),
          row(t('bag.kind'), ...CATS.map((c) => pick(t(`cat.${c.id}`), view.tab === c.id, `cat-${c.id}`, () => {
            view.tab = c.id;
            view.tags = view.tags.filter((x) => !x.startsWith('sub:'));
          }))),
          subs.length ? row(t(`cat.${view.tab}`), ...subs.map((v) => tag('sub', v))) : null,
          ...['hands', 'range', 'element', 'cut', 'home'].map((g) => row(t(`tag.${g}`), ...TAGS[g]!.map((v) => tag(g, v)))),
        ),
        h('div', { class: 'row' }, button(t('bag.clear'), () => { Object.assign(view, plainView(), { tab: view.tab }); keep(); paint(); draw(); }), button(t('done'), close, 'crimson')),
      ));
      cover.querySelector('.scroll')!.scrollTop = top;
    };
    const close = (): void => {
      keep();
      cover.remove();
      page.querySelector<HTMLElement>('[data-y]')?.focus();
    };
    paint();
    (page.parentElement ?? page).append(cover);
    cover.querySelector<HTMLElement>('.tagbtn.on, .tagbtn')?.focus();
  };

  const go = (dir: number): void => {
    const at = CATS.findIndex((c) => c.id === view.tab);
    open(CATS[(at + dir + CATS.length) % CATS.length]!.id);
  };
  const open = (tab: string): void => {
    view.tab = tab;
    view.tags = view.tags.filter((x) => !x.startsWith('sub:'));
    keep();
    draw();
    page.querySelector('.grid')!.scrollTop = 0;
    page.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true });
  };

  const info = (): HTMLElement => {
    const box = h('div', { class: 'info' });
    const drop = place === 'ground' ? ground().find((d) => (d.gear?.id ?? d.good) === chosen) : undefined;
    const all = pack.list();
    const x: Held | null = place === 'ground' ? (drop ? { id: chosen!, n: drop.n ?? 1, gear: drop.gear, good: drop.good ? goodOf(drop.good) : null } : null) : (all.find((a) => a.id === chosen) ?? null);
    const what = x?.gear ?? x?.good;
    if (!x || !what) {
      box.append(h('em', {}, t(all.length ? 'bag.choose' : 'bag.empty')));
      box.append(h('div', { class: 'purse' }, icon('coin'), String(hero.coins)));
      return box;
    }
    const m = pack.marks.get(x.id);
    const name = h('b', {}, what.name);
    name.style.color = rarityColour(what);
    const acts = h('div', { class: 'acts' });
    const act = (text: string, key: string, run: () => void, cls = ''): HTMLButtonElement => {
      const b = button(text, () => { run(); draw(); }, cls);
      b.dataset.key = key;
      acts.append(b);
      return b;
    };
    const g = x.gear;
    const lines: HTMLElement[] = [];
    if (g) {
      const slot = place !== 'bag' && place !== 'ground' ? place : (placesFor(g).find((s) => hero.worn[s] === g.id) ?? null);
      lines.push(...compared(hero, g, slot).lines);
      if (place !== 'ground') {
        if (slot) act(t('bag.off'), 'wear', () => { if (!hero.wear(null, slot)) host.say(t('bag.full', { n: pack.used, max: pack.size })); else place = 'bag'; });
        else {
          const b = act(t('bag.wear'), 'wear', () => void hero.wear(g.id, placesFor(g).find((s) => !hero.worn[s]) ?? g.slot), 'crimson');
          b.toggleAttribute('disabled', !hero.canWear(g));
          if (!hero.mayUse(g)) lines.push(h('p', { class: 'bad' }, t('bag.notYours')));
          else if (g.level > hero.level) lines.push(h('p', { class: 'bad' }, t('bag.tooEarly', { n: g.level })));
        }
      }
    } else if (x.good?.use && place !== 'ground') act(t(x.good.use === 'read' ? 'bag.read' : x.good.sub === 'food' ? 'bag.eat' : 'bag.use'), 'use', () => host.say(t(useGood(world, x.id, host.read))), 'crimson');
    if (drop) {
      // Something on the ground: take it, or swap it for what was chosen last
      const lift = (): void => {
        drop.held = false;
        drop.age = 1e6;
        world.drops = world.drops.filter((d) => d !== drop);
        hero.take(world, drop);
        place = 'bag';
      };
      if (hero.accepts(drop)) act(t('bag.pick'), 'pick', lift, 'crimson');
      else if (give && pack.mayGo(give) && !Object.values(hero.worn).includes(give.id)) {
        const away = give;
        act(t('bag.swap', { what: (away.gear ?? away.good)!.name }), 'swap', () => {
          release(away);
          lift();
        }, 'crimson');
      } else lines.push(h('p', { class: 'bad' }, t('bag.swapHow')));
    } else {
      const flag = (k: 'star' | 'junk' | 'lock', sign: Node | string): void => {
        const b = h('button', { class: `btn mark ${m?.[k] ? 'on' : ''}`, type: 'button', 'aria-pressed': String(!!m?.[k]), 'aria-label': t(`bag.${k}`), title: t(`bag.${k}`), 'data-key': `mark-${k}`, onclick: () => { pack.turn(x.id, k); draw(); } }, sign);
        if (k === 'star') b.dataset.x = '1';
        acts.append(b);
      };
      flag('star', '★');
      flag('junk', '✕');
      flag('lock', icon('lock'));
      if (pack.mayGo(x)) act(t('bag.drop'), 'drop', () => release(x));
    }
    box.append(
      name,
      h('small', {}, g ? gearKind(g) : `${loot.rarities[what.tier].name} ${t(`sub.${what.sub}`).toLowerCase()}`),
      h('div', { class: 'facts' }, ...(g?.hands === 2 && g.slot === 'weapon' ? [h('span', {}, t('hands.two'))] : []), ...(g?.cut ? [h('span', {}, t(`cut.${g.cut}`))] : []), ...(what.level > 1 ? [h('span', {}, t('bag.level', { n: what.level }))] : []), ...(g ? [h('span', {}, t('bag.power', { n: what.power }))] : []), h('span', {}, t('bag.value', { n: what.value })), h('span', {}, `${(what.kg * x.n).toFixed(1)} kg`)),
      ...lines,
      h('em', {}, what.line),
      acts,
    );
    box.append(h('div', { class: 'purse' }, icon('coin'), String(hero.coins)));
    return box;
  };
  /** Puts something down on the ground. */
  const release = (x: Held): void => {
    if (!pack.mayGo(x)) return host.say(t('bag.locked'));
    if (x.gear) pack.lose(x.id);
    else pack.spend(x.id, x.n);
    putDown(world, x.gear ? { gear: x.gear } : { good: x.id, n: x.n });
    if (give === x) give = null;
    chosen = null;
  };

  // The figure in the middle turns with a finger, and stops when the page is gone
  const doll = new Preview(false);
  doll.show(hero.who);
  let clock = 0;
  const frame = (now: number): void => {
    if (clock && !page.isConnected) return;
    const dt = clock ? Math.min(0.1, (now - clock) / 1000) : 0.016;
    clock = now;
    if (page.getClientRects().length) doll.draw(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const draw = (): void => {
    const top = page.querySelector('.grid')?.scrollTop ?? 0;
    const list = arrange(hero, view);
    const seen = new Map<string, number>();
    const cells = list.map((x) => {
      const n = seen.get(x.id) ?? 0;
      seen.set(x.id, n + 1);
      return cell(x, 'bag', `bag-${x.id}${n ? `-${n}` : ''}`);
    });
    const plain = view.tab === 'all' && !view.tags.length && !view.search;
    // Empty places are shown while everything is shown: one page of them is enough
    const empty = plain ? Math.min(pack.room, Math.max(5, 30 - cells.length)) : 0;
    const near = ground();
    const used = pack.used;
    const n = h('div', { class: `slotsused ${used >= pack.size ? 'full' : used >= bagRules.almostFull ? 'near' : ''}`, role: 'status', title: t('bag.slots') }, icon('bag'), `${used}/${pack.size}`);
    const tabs = h('div', { class: 'btabs', role: 'tablist' }, ...CATS.map((c) => h('button', { class: `btn btab ${c.id === view.tab ? 'on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(c.id === view.tab), 'aria-label': t(`cat.${c.id}`), title: t(`cat.${c.id}`), 'data-key': `tab-${c.id}`, onclick: () => open(c.id) }, icon(c.icon), c.id === view.tab ? h('span', {}, t(`cat.${c.id}`)) : null)));
    const more = h('button', { class: `btn sortbtn ${view.tags.length || view.search ? 'on' : ''}`, type: 'button', 'data-y': '1', 'data-key': 'sortfilter', onclick: panel }, icon('filter'), h('span', {}, t('bag.sortfilter')));
    const own = (list: readonly GearSlot[]): HTMLElement => h('div', { class: 'wcol' }, ...list.map((s) => {
      const id = hero.worn[s];
      return h('div', {}, cell(id ? { id, n: 1, gear: need(gear, id, 'gear.csv'), good: null } : null, s, `${s}-${id ?? 'none'}`), h('span', {}, t(`slot.${s}`)));
    }));
    const worn = h('div', { class: 'worn' }, own(DOLL[0]), doll.canvas, own(DOLL[1]));
    const grid = h('div', { class: 'grid scroll' }, ...cells, ...(cells.length || plain ? [] : [h('p', { class: 'none2' }, t('bag.noneFound'))]), ...Array.from({ length: empty }, () => cell(null, 'bag', '')));
    page.replaceChildren(h('div', { class: 'btop' }, tabs, n, more), worn, h('div', { class: 'middle' }, chips(), near.length ? h('div', { class: 'floor' }, h('span', {}, t('bag.ground')), ...near.map((d, i) => cell({ id: d.gear?.id ?? d.good!, n: d.n ?? 1, gear: d.gear, good: d.good ? goodOf(d.good) : null }, 'ground', `ground-${i}`))) : null, grid), info());
    grid.scrollTop = top;
  };
  const goodOf = (id: string): GoodData | null => (id === POTION.id ? POTION : (goods.get(id) ?? null));

  // Hotkeys for a keyboard, while no word is being typed
  page.addEventListener('bagkey', (e) => {
    const code = (e as CustomEvent<string>).detail;
    if (page.parentElement?.querySelector('.cover')) return;
    if (code === 'KeyQ') go(-1);
    else if (code === 'KeyE') go(1);
    else if (code === 'KeyF') panel();
    else page.querySelector<HTMLElement>({ KeyV: '[data-key=mark-star]', KeyJ: '[data-key=mark-junk]', KeyL: '[data-key=mark-lock]', KeyX: '[data-key=drop]', KeyU: '[data-key=use], [data-key=wear]' }[code] ?? '.nothing')?.click();
  });
  draw();
  return page;
}
