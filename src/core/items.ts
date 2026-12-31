import armouryCsv from '../../data/armoury.csv?raw';
import bagJson from '../../data/bag.json';
import goodsCsv from '../../data/goods.csv?raw';
import { num, parseCsv } from './csv';
import type { Bonus, Element, GearData, GearSlot, Rarity } from './data';

// Two kinds of things can be carried. Gear is one piece at a time: the famous pieces have a row of their own in
// gear.csv, and all others are made from a plain thing in armoury.csv, a tier, a level and a number that decides the
// small differences. Goods come in stacks: potions, bread, herbs, letters. The names of all tags are in bag.json.

export const bagRules = bagJson;
const G = bagJson.gear;
export const TIERS = ['common', 'fine', 'masterwork', 'legendary'] as const;

/** What every thing in the bag can say about itself, so that any new item can be sorted and filtered. */
export interface Tags {
  category: string;
  sub: string;
  level: number;
  /** The level of the item itself: how strong it is. */
  power: number;
  tier: Rarity;
  value: number;
  kg: number;
}

interface Plain {
  id: string;
  name: string;
  slot: GearSlot;
  sub: string;
  hands: 1 | 2;
  weapon: string;
  cut: string;
  home: string;
  element: string;
  picture: string;
  colour: number;
  from: number;
  kg: number;
  gives: string;
  line: string;
}
export const armoury: ReadonlyMap<string, Plain> = new Map(
  parseCsv(armouryCsv).map((r) => [r.id!, { id: r.id!, name: r.name!, slot: r.slot as GearSlot, sub: r.sub!, hands: r.hands === '2' ? 2 : 1, weapon: r.weapon ?? '', cut: r.cut ?? '', home: r.home ?? '', element: r.element ?? '', picture: r.picture!, colour: parseInt(r.colour!, 16), from: num(r, 'from', 'armoury.csv'), kg: num(r, 'kg', 'armoury.csv'), gives: r.gives ?? '', line: r.line ?? '' } satisfies Plain]),
);

export interface GoodData extends Tags {
  id: string;
  name: string;
  stack: number;
  /** What happens when it is used: heal, cure, mana, eat, mend, light, reveal, read. Empty means it cannot be used. */
  use: string;
  amount: number;
  picture: string;
  colour: number;
  line: string;
}
export const goods: ReadonlyMap<string, GoodData> = new Map(
  parseCsv(goodsCsv).map((r) => {
    const n = (c: string): number => num(r, c, 'goods.csv');
    return [r.id!, { id: r.id!, name: r.name!, category: r.category!, sub: r.sub!, stack: n('stack'), value: n('value'), kg: n('kg'), use: r.use ?? '', amount: n('power'), picture: r.picture!, colour: parseInt(r.colour!, 16), tier: r.quality as Rarity, line: r.line ?? '', level: 1, power: 1 }];
  }),
);
/** The plain healing potions that the hero drinks with one button. They lie in the bag like everything else. */
export const POTION: GoodData = { id: 'potion', name: 'Healing Potion', category: 'consumable', sub: 'potion', stack: bagJson.stacks.potion, value: 14, kg: 0.4, use: 'potion', amount: 1, picture: 'potion', colour: 0xe0203c, tier: 'common', line: 'Red, bitter, and never where you put it.', level: 1, power: 1 };

const pair = (list: readonly number[], level: number): number => list[0]! + list[1]! * (level - 1);
/** A number from 0 to 1 that always comes out the same for the same piece. */
const chance = (roll: number, n: number): number => {
  const x = Math.sin(roll * 12.9898 + n * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const pickOf = <T>(list: readonly T[], k: number): T => list[Math.min(list.length - 1, Math.floor(k * list.length))]!;

/** The name of a piece of gear: which thing, which tier, which level, and its own number. */
export const gearKey = (base: string, tier: Rarity, level: number, roll: number): string => `${base}.${tier}.${Math.max(1, Math.round(level))}.${Math.max(0, Math.round(roll)) % 1000}`;

/** Makes a piece of gear from its name. Returns null when the name makes no sense. */
export function forge(key: string): GearData | null {
  const [id, tier, lv, no] = key.split('.');
  const p = armoury.get(id ?? '');
  const T = bagJson.tiers[tier as Rarity];
  const level = Number(lv);
  const roll = Number(no);
  if (!p || !T || !(level >= 1) || !Number.isFinite(roll)) return null;
  const rank = T.rank;
  const bonus: Record<Bonus, number> = { health: 0, armour: 0, damage: 0, crit: 0, speed: 0, mana: 0, stamina: 0 };
  // No two pieces are quite the same: up to an eighth better or worse
  const own = (n: number): number => 0.9 + chance(roll, n) * 0.25;
  if (p.slot === 'weapon') bonus.damage += pair(G.weapon.damage, level) * T.power * own(1);
  else if (p.slot === 'ring' || p.slot === 'trinket') {
    const list = Object.keys(G.ring) as (keyof typeof G.ring)[];
    const what = (p.gives && p.gives !== 'any' ? p.gives : pickOf(list, chance(roll, 2))) as keyof typeof G.ring;
    bonus[what] += pair(G.ring[what], level) * T.power * own(1);
  } else {
    const share = G.slots[p.slot as keyof typeof G.slots] ?? 0.4;
    const cut = G.cuts[p.cut as keyof typeof G.cuts] ?? 0.7;
    if (p.sub === 'quiver') bonus.damage += pair(G.weapon.damage, level) * 0.45 * T.power * own(1);
    else if (p.sub === 'tome' || p.sub === 'orb') {
      bonus.damage += pair(G.weapon.damage, level) * 0.35 * T.power * own(1);
      bonus.mana += pair(G.robeMana, level) * 0.6 * T.power * own(2);
    } else {
      bonus.health += pair(G.health, level) * share * T.power * own(1);
      bonus.armour += pair(G.armour, level) * share * cut * T.power * own(2);
      if (p.cut === 'robe') bonus.mana += pair(G.robeMana, level) * share * T.power * own(3);
    }
  }
  // Better work has one, two or three more things to give
  const more = Object.keys(G.extra) as (keyof typeof G.extra)[];
  for (let i = 0; i < rank; i++) {
    const what = pickOf(more, chance(roll, 10 + i));
    bonus[what] += pair(G.extra[what], level) * (0.8 + rank * 0.2) * own(20 + i);
  }
  for (const b of Object.keys(bonus) as Bonus[]) bonus[b] = Math.round(bonus[b]);
  if (p.slot === 'weapon') bonus.damage = Math.max(1, bonus.damage);
  const name = tier === 'legendary' ? `${p.name} ${pickOf(bagJson.legends, chance(roll, 5))}` : [T.prefix, p.name].filter(Boolean).join(' ');
  const colour = rank === 0 ? p.colour : blend(p.colour, [0, 0xe8f0ff, 0xffe6a8, 0xffc24a][rank]!, rank * 0.13);
  const share = p.slot === 'weapon' ? 1.2 : p.slot === 'ring' || p.slot === 'trinket' ? 1 : (G.slots[p.slot as keyof typeof G.slots] ?? 0.5) * 1.3;
  return {
    id: key, name, slot: p.slot, rarity: tier as Rarity, fits: 'any', picture: p.picture, colour, bonus, line: p.line, made: true, story: false,
    category: p.slot === 'weapon' || p.slot === 'offhand' ? 'weapons' : 'armour', sub: p.sub, hands: p.hands, weapon: p.weapon, cut: p.cut, home: p.home, element: p.element as Element | '', level, power: Math.round(level * T.power * 2) , tier: tier as Rarity, value: Math.max(1, Math.round(pair(G.value, level) * T.value * share)), kg: p.kg,
  };
}
function blend(a: number, b: number, k: number): number {
  const f = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return f(16) | f(8) | f(0);
}

/** All gear: the rows of gear.csv, and everything else that is asked for by its name. */
export class Armoury extends Map<string, GearData> {
  private readonly made = new Map<string, GearData | null>();
  override get(id: string): GearData | undefined {
    const known = super.get(id);
    if (known || !id.includes('.')) return known;
    if (!this.made.has(id)) this.made.set(id, forge(id));
    return this.made.get(id) ?? undefined;
  }
  override has(id: string): boolean {
    return !!this.get(id);
  }
}

/** The tags of a famous piece, worked out from what its row already says. */
export function tagsOf(g: { slot: GearSlot; fits: string; picture: string; rarity: Rarity }): Omit<GearData, 'id' | 'name' | 'slot' | 'rarity' | 'fits' | 'picture' | 'colour' | 'bonus' | 'line' | 'story' | 'made'> {
  const sub = { weapon: { sword: 'sword', bow: 'bow', staff: 'stave' }[g.fits] ?? 'sword', offhand: g.picture, head: 'helm', chest: 'chest', hands: 'gloves', legs: 'legs', boots: 'boots', cloak: 'cloak', ring: 'ring', ring2: 'ring', trinket: 'amulet' }[g.slot];
  const cut = g.slot === 'chest' ? ({ plate: 'heavy', coat: 'light', robe: 'robe' }[g.picture] ?? '') : g.slot === 'head' ? ({ helm: 'heavy', hood: 'light', circlet: 'robe' }[g.picture] ?? '') : '';
  const rank = bagJson.tiers[g.rarity].rank;
  const level = [1, 3, 6, 9][rank]!;
  return { category: g.slot === 'weapon' || g.slot === 'offhand' ? 'weapons' : 'armour', sub, hands: g.fits === 'bow' || g.fits === 'staff' ? 2 : 1, weapon: '', cut, home: '', element: '', level: 1, power: Math.round(level * bagJson.tiers[g.rarity].power * 2), tier: g.rarity, value: Math.round(pair(G.value, level) * bagJson.tiers[g.rarity].value), kg: { weapon: 1.6, offhand: 2, head: 1.2, chest: 7, hands: 0.6, legs: 2, boots: 1.4, cloak: 1.4, ring: 0.1, ring2: 0.1, trinket: 0.1 }[g.slot] };
}
