import json from '../../data/recipes.json';
import type { Bonus } from '../core/data';
import { goods } from '../core/items';
import type { World } from '../combat/world';

/** What helps for some minutes, and how much. */
export const MEALS = json.meals as unknown as Record<string, { minutes: number; bonus: Partial<Record<Bonus, number>> }>;

/** Uses something out of the bag. Returns the key of a note that says what happened, or why not. */
export function useGood(world: World, id: string, read: (id: string) => boolean): string {
  const h = world.hero;
  if (id === 'potion') {
    if (h.hp >= h.maxHp) return 'use.whole';
    h.drinkNow(world);
    return 'use.drunk';
  }
  const g = goods.get(id);
  if (!g?.use || !h.pack.count(id)) return 'use.nothing';
  const raging = h.powers.on('rage') && g.sub !== 'food';
  if (raging) return 'note.raging';
  switch (g.use) {
    case 'heal':
      if (h.hp >= h.maxHp) return 'use.whole';
      h.mend(world, h.maxHp * g.amount, 2.5, true);
      break;
    case 'eat':
      if (h.hp >= h.maxHp) return 'use.whole';
      if (world.inCombat) return 'use.fighting';
      h.mend(world, h.maxHp * g.amount, 6, true);
      break;
    case 'meal': {
      const m = MEALS[id];
      if (!m) return 'use.nothing';
      if (world.inCombat && g.sub === 'food') return 'use.fighting';
      h.fed.set(id, { left: m.minutes * 60, bonus: m.bonus });
      h.refresh();
      h.pack.spend(id);
      return 'use.fed';
    }
    case 'cure':
      if (!h.on.has('poisoned') && !h.on.has('bleeding')) return 'use.healthy';
      h.on.delete('poisoned');
      h.on.delete('bleeding');
      break;
    case 'mana':
      if (!h.maxMana) return 'use.noMagic';
      if (h.mana >= h.maxMana) return 'use.whole';
      h.mana = Math.min(h.maxMana, h.mana + h.maxMana * g.amount);
      break;
    case 'mend':
      for (const a of world.friends()) world.heal(a, a.maxHp);
      break;
    case 'light':
      world.lanternLeft = g.amount;
      break;
    case 'reveal':
      world.emit({ type: 'reveal', x: h.x, y: h.y, r: g.amount });
      break;
    case 'read':
      // Everybody learns from a book once. After that it is only a good book
      if (!read(id)) return 'use.readAgain';
      h.learn(world, g.amount * Math.max(1, Math.round(h.level / 2)));
      return 'use.read';
    default:
      return 'use.nothing';
  }
  h.pack.spend(id);
  return `use.${g.use}`;
}
