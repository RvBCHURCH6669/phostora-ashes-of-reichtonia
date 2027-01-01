import json from '../../data/recipes.json';
import { gear, need, type GearData, type GearSlot, type Rarity } from '../core/data';
import { goods, gearKey, POTION, TIERS } from '../core/items';
import { t } from '../core/strings';
import type { Hero } from '../entities/hero';
import { asks } from './market';
import type { Station } from './gather';

/** One thing that can be made. The list is in data/recipes.json. */
export interface Recipe {
  id: string;
  at: Station;
  needs: Record<string, number>;
  makes?: [what: string, n: number];
  gear?: Rarity;
  lift?: [slot: GearSlot, how: 'tier' | 'level'];
  from?: number;
}
export const RECIPES = json.list as unknown as Recipe[];
export const recipesAt = (at: Station): Recipe[] => RECIPES.filter((r) => r.at === at);
export const valueOf = (id: string): number => (id === POTION.id ? POTION.value : goods.get(id)!.value);
/** Made by hand it costs this much of what a trader asks for it. */
const SHARE = 0.68;

/** What would come out if this hero made it now. */
export interface Plan {
  recipe: Recipe;
  name: string;
  good: string | null;
  n: number;
  gear: GearData | null;
  /** The piece that is taken apart for it. */
  old: GearData | null;
  needs: [id: string, n: number][];
  /** How often it can be made with what is in the bag. */
  most: number;
  /** Why not, or null. */
  no: string | null;
}
/** A steady number for the next piece: no two are quite the same, but looking twice changes nothing. */
const rollOf = (hero: Hero, r: Recipe): number => ([...r.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) + hero.xp * 7 + hero.bag.length * 131) % 997;

export function planOf(hero: Hero, r: Recipe): Plan {
  let made: GearData | null = null;
  let old: GearData | null = null;
  let no: string | null = null;
  if (r.lift) {
    const [slot, how] = r.lift;
    const id = hero.worn[slot];
    old = id ? need(gear, id, 'gear.csv') : null;
    if (!old) no = t(`craft.no.${slot}`);
    else if (!old.made) no = t('craft.no.famous');
    else {
      const [base, , , roll] = old.id.split('.');
      const rank = TIERS.indexOf(old.rarity);
      if (how === 'level' && old.level >= hero.level) no = t('craft.no.level');
      else if (how === 'tier' && rank >= 2) no = t('craft.no.best');
      else made = gear.get(gearKey(base!, how === 'tier' ? TIERS[rank + 1]! : old.rarity, how === 'level' ? hero.level : old.level, Number(roll))) ?? null;
    }
  } else if (r.gear) made = gear.get(gearKey(r.makes![0], r.gear, hero.level, rollOf(hero, r))) ?? null;
  const good = !r.lift && !r.gear ? r.makes![0] : null;
  // Gear grows dearer with the level of whoever makes it, and so does what goes into it
  const cost = Object.entries(r.needs).reduce((n, [id, k]) => n + valueOf(id) * k, 0);
  const worth = made ? (asks(made) - (old ? asks(old) : 0)) * SHARE : 0;
  const k = made ? Math.max(1, Math.min(7, worth / cost)) : 1;
  const needs = Object.entries(r.needs).map(([id, n]): [string, number] => [id, Math.max(n, Math.round(n * k))]);
  const most = Math.min(99, ...needs.map(([id, n]) => Math.floor(hero.pack.count(id) / n)));
  if (!no && (r.from ?? 1) > hero.level) no = t('craft.no.from', { n: r.from! });
  if (!no && !most) no = t('craft.no.stuff');
  if (!no && !r.lift && (good ? !hero.pack.fits(good) : hero.pack.full)) no = t('shop.bagfull');
  const name = made?.name ?? (good ? (good === POTION.id ? POTION.name : goods.get(good)!.name) : t(`craft.lift.${r.id}`));
  return { recipe: r, name: r.lift ? t(`craft.lift.${r.id}`) : name, good, n: r.makes?.[1] ?? 1, gear: made, old, needs, most, no };
}
/** Makes it, `times` over. Returns how often that was. */
export function make(hero: Hero, r: Recipe, times = 1): number {
  let done = 0;
  for (let i = 0; i < times; i++) {
    const p = planOf(hero, r);
    if (p.no) break;
    if (p.good && hero.pack.fits(p.good) < p.n && !p.needs.some(([id]) => id === p.good)) break;
    for (const [id, n] of p.needs) hero.pack.spend(id, n);
    if (p.good) hero.pack.give(p.good, p.n);
    else if (p.gear && p.old) {
      // The same piece, better than before: it stays where it is worn
      const slot = r.lift![0];
      hero.pack.lose(p.old.id);
      hero.pack.store(p.gear.id, true);
      hero.wear(p.gear.id, slot);
    } else if (p.gear) hero.pack.store(p.gear.id, true);
    done++;
  }
  return done;
}
