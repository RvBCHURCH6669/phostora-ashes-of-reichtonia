import openJson from '../../data/open.json';
import { gear, type GearData, type Rarity } from '../core/data';
import { armoury, gearKey } from '../core/items';
import { Rng } from '../core/rng';
import type { Hero } from '../entities/hero';
import type { Dangers } from './foes';
import { OpenState } from './state';

const M = openJson.market;
const AREAS = openJson.areas as unknown as Record<string, Dangers>;

/** What a smith of the open world has today: as strong as the land around, in all four tiers, and always the same until tomorrow. */
export function wares(hero: Hero, area: string, flags: Record<string, unknown>, day: number): GearData[] {
  const state = OpenState.load(flags as Record<string, string>);
  const turn = Math.floor((state.days + day) / openJson.days.shop);
  const rng = new Rng(turn * 131 + area.length * 977 + area.charCodeAt(0) * 13);
  const [low, high] = AREAS[area]?.level ?? [5, 9];
  const level = Math.max(low, Math.min(high, hero.level));
  const bases = [...armoury.values()].filter((b) => b.from <= level + 1);
  const out: GearData[] = [];
  for (let i = 0; i < 400 && out.length < M.wares; i++) {
    let roll = rng.next();
    let tier: Rarity = 'common';
    for (const [name, share] of Object.entries(M.odds)) {
      tier = name as Rarity;
      if ((roll -= share) < 0) break;
    }
    const g = gear.get(gearKey(rng.pick(bases).id, tier, Math.max(1, Math.round(level + rng.range(-1, 2.2))), rng.int(0, 999)));
    if (!g || hero.bag.includes(g.id) || out.some((o) => o.sub === g.sub && o.tier === g.tier)) continue;
    // Three of four pieces are something this hero can use
    if (!hero.canWear(g) && out.filter((o) => !hero.canWear(o)).length >= M.wares / 4) continue;
    out.push(g);
  }
  return out.sort((a, b) => a.value - b.value);
}
/** What a smith asks for a piece. The land has its own prices. */
export const asks = (g: GearData): number => Math.max(5, Math.round((g.value * M.dear) / 5) * 5);
/** Food, potions, scrolls and maps. */
export const provisions = (kind: 'healer' | 'supplies'): string[] => M[kind];
