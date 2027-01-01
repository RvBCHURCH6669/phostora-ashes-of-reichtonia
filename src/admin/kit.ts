import json from '../../data/admin.json';
import { weapon } from '../combat/stats';
import { weaponOf, type Character } from '../core/character';
import { GEAR_SLOTS, gear, levels, spells, type GearSlot } from '../core/data';
import { armoury, gearKey, TIERS } from '../core/items';
import { Hero } from '../entities/hero';

/** Gear of the four tiers, as anybody finds it on the way, in the same numbers that the traders and the smiths use. */
function outfit(hero: Hero, tier: number): Partial<Record<GearSlot, string>> {
  const worn: Partial<Record<GearSlot, string>> = {};
  const own = weapon(weaponOf(hero.who));
  const rank = TIERS[Math.max(0, Math.min(TIERS.length - 1, tier - 1))]!;
  for (const slot of GEAR_SLOTS) {
    const list = [...armoury.values()].filter((p) => p.slot === (slot === 'ring2' ? 'ring' : slot) && p.from <= hero.level).map((p) => ({ p, g: gear.get(gearKey(p.id, rank, hero.level, slot === 'ring2' ? 311 : 500))! })).filter(({ g }) => g && hero.canWear(g));
    const main = worn.weapon ? gear.get(worn.weapon) : undefined;
    const fit = list.filter(({ p, g }) => {
      if (slot === 'weapon') return p.weapon === own.id;
      // Nobody has a third hand
      if (slot === 'offhand') return g.sub === 'shield' ? main?.hands !== 2 : g.sub === 'quiver' ? main?.sub === 'bow' : main?.sub !== 'bow';
      return true;
    });
    const use = slot === 'weapon' && !fit.length ? list : fit;
    // Of two things the one that is made for those who are further along
    const best = use.sort((a, b) => b.p.from - a.p.from || (b.g.bonus.armour + b.g.bonus.health) - (a.g.bonus.armour + a.g.bonus.health))[slot === 'ring2' && use.length > 1 ? 1 : 0];
    if (best) worn[slot] = best.g.id;
  }
  return worn;
}

/** What somebody of this class carries who has come this far: a level, gear of one tier, and talents that are not left lying around. */
export function kit(who: Character, level: number, tier: number, extra: number): Record<string, unknown> {
  const hero = new Hero(who);
  hero.setLevel(Math.max(1, Math.min(levels.length, level)));
  const worn = outfit(hero, tier);
  const T = hero.talents;
  T.extra = extra;
  // One branch to its end, then the next
  for (let more = true; more && T.left > 0; ) {
    more = false;
    for (const b of T.tree) for (const t of b.talents) while (!T.why(t.id)) more = T.learn(t.id);
  }
  const book = who.job === 'wizard' ? [...spells.values()].filter((s) => s.book).slice(0, 2 + Math.floor(level / 3)).map((s) => s.id) : [];
  return {
    bag: [...new Set(Object.values(worn))], worn, talents: T.save(), moments: extra, xp: hero.xp,
    coins: json.coins.base + json.coins.perLevel * (level - 1), potions: json.potions.base + json.potions.perTier * (tier - 1),
    powers: { learned: 2, rested: true, book },
  };
}
