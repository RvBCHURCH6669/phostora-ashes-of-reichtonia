import type { Held } from '../entities/pack';
import type { Hero } from '../entities/hero';
import { bagRules } from './items';

/** How the player wants to see the bag: which tab, which order, and what to leave out. */
export interface BagView {
  tab: string;
  sort: string;
  falling: boolean;
  /** "group:value", such as "hands:two". Two of one group widen the list, two groups narrow it. */
  tags: string[];
  search: string;
}
export const plainView = (): BagView => ({ tab: 'all', sort: 'type', falling: false, tags: [], search: '' });

const CATS = bagRules.categories as { id: string; icon: string; subs?: string[] }[];
/** The order things stand in when they are sorted by type. */
const ORDER = new Map<string, number>(CATS.flatMap((c, i) => (c.subs ?? ['']).map((s, k) => [`${c.id}/${s}`, i * 100 + k] as [string, number])));
const TIER = bagRules.tiers as Record<string, { rank: number }>;

/** What a thing answers when it is asked for one kind of tag. */
export function tagsFor(h: Held, hero: Hero): Record<string, string[]> {
  const g = h.gear;
  const m = hero.pack.marks.get(h.id);
  const what = (h.gear ?? h.good)!;
  const kind = g?.slot === 'weapon' ? (['bow', 'crossbow', 'stave', 'wand'].includes(g.sub) ? 'ranged' : 'melee') : '';
  const special: string[] = [];
  if (g ? hero.mayUse(g) : !!h.good?.use) special.push('usable');
  if (what.level <= hero.level) special.push('level');
  if (g && hero.canWear(g) && !Object.values(hero.worn).includes(h.id) && hero.betters(g)) special.push('better');
  if (m?.fresh) special.push('new');
  if (m?.star) special.push('star');
  if (m?.junk) special.push('junk');
  return {
    sub: [what.sub],
    hands: g?.slot === 'weapon' ? [g.hands === 2 ? 'two' : 'one'] : [],
    range: kind ? [kind] : [],
    element: g?.element ? [g.element] : [],
    cut: g?.cut ? [g.cut] : [],
    home: g?.home ? [g.home] : [],
    special,
  };
}

/** The value a thing is sorted by. Words for names, numbers for everything else. */
export function sortValue(h: Held, sort: string, hero: Hero): number | string {
  const what = (h.gear ?? h.good)!;
  switch (sort) {
    case 'name':
      return what.name.toLowerCase();
    case 'level':
      return what.level;
    case 'power':
      return what.power;
    case 'tier':
      return TIER[what.tier]?.rank ?? 0;
    case 'damage':
      return h.gear?.bonus.damage ?? 0;
    case 'armour':
      return h.gear?.bonus.armour ?? 0;
    case 'value':
      return what.value;
    case 'weight':
      return what.kg * h.n;
    case 'newest':
      return hero.pack.marks.get(h.id)?.at ?? 0;
    case 'worn':
      return Object.values(hero.worn).includes(h.id) ? 1 : 0;
    default:
      return ORDER.get(`${what.category}/${what.sub}`) ?? ORDER.get(`${what.category}/`) ?? 999;
  }
}
const fits = (h: Held, view: BagView, hero: Hero): boolean => {
  const what = (h.gear ?? h.good)!;
  if (view.tab !== 'all' && what.category !== view.tab) return false;
  const words = view.search.trim().toLowerCase();
  if (words && !what.name.toLowerCase().includes(words)) return false;
  if (!view.tags.length) return true;
  const own = tagsFor(h, hero);
  const groups = new Map<string, string[]>();
  for (const t of view.tags) {
    const [group, value] = t.split(':') as [string, string];
    // Every special wish has to come true on its own: usable AND new, not usable OR new
    const key = group === 'special' ? t : group;
    groups.set(key, [...(groups.get(key) ?? []), value]);
  }
  return [...groups].every(([key, values]) => values.some((v) => own[key.split(':')[0]!]?.includes(v)));
};

/** Everything in the bag that should be seen, in the order it should be seen in. */
export function arrange(hero: Hero, view: BagView): Held[] {
  const way = view.falling ? -1 : 1;
  const list = hero.pack.list().filter((h) => fits(h, view, hero)).map((h) => ({ h, v: sortValue(h, view.sort, hero), type: sortValue(h, 'type', hero) as number, tier: sortValue(h, 'tier', hero) as number, name: sortValue(h, 'name', hero) as string }));
  const cmp = (a: number | string, b: number | string): number => (a < b ? -1 : a > b ? 1 : 0);
  list.sort((a, b) => cmp(a.v, b.v) * way || a.type - b.type || b.tier - a.tier || cmp(a.name, b.name) || cmp(a.h.id, b.h.id) || b.h.n - a.h.n);
  return list.map((x) => x.h);
}
