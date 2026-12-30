import { story } from '../core/storyData';
import { settings } from '../core/settings';
import type { Actor } from '../entities/actor';
import { Soldier, type Fighter } from '../entities/allies';
import type { Tough, World } from '../combat/world';
import type { Story } from './story';

const K = story.clans;
/** What each of them carries, and how they fight. */
const ARMS: Record<string, Fighter> = {
  highlander_a: K.sword, highlander_f: K.sword, highlander_b: K.spear, highlander_bow: K.bow,
  farmer_spear: K.farmer, farmer_bow: K.hunter, old_legionary: K.sword,
};
const ORDER = ['highlander_a', 'highlander_f', 'highlander_b', 'highlander_bow'];

/** A fighter of Lucian's, or somebody from the villages who has picked up a weapon. */
export function fighter(w: World, who: string, x: number, y: number, face: number, leash = 4): Actor {
  const own = who.startsWith('highlander') || who === 'old_legionary';
  const a = w.join(who, '', 'hero', x, y, own ? K.health : K.farmerHealth);
  a.brain = new Soldier(ARMS[who] ?? K.sword, { x, y }, ARMS[who]?.shoots ? 8 : leash, face);
  a.guards = who === 'highlander_a' || who === 'highlander_f' || who === 'old_legionary';
  a.armour = own ? 0.28 : 0.1;
  a.angle = face;
  return a;
}
/** Several of them in turn: swords, spears, and every fourth a bow. */
export const clansman = (i: number): string => ORDER[i % ORDER.length]!;
export const manyOf = (list: { low: number; medium: number; high: number }): number => list[settings.quality];

/** Sends in demons from a few places at once. Returns them. */
export function pour(s: Story, from: readonly (readonly number[])[], spawn: Record<string, number | undefined>, bold = 0, more: Tough = {}): Actor[] {
  const { world: w } = s;
  const out: Actor[] = [];
  let i = 0;
  for (const [kind, n] of Object.entries(spawn)) for (let k = 0; k < (n ?? 0); k++) {
    const p = from[i++ % from.length]!;
    const a = w.spawn(kind, p[0]! + w.rng.range(-1.3, 1.3), p[1]! + w.rng.range(-1.1, 1.1), more);
    a.alert = true;
    // Some of them have eyes for nobody but the hero
    if (w.rng.chance(bold)) a.lured = { to: w.hero, left: 60 };
    out.push(a);
  }
  return out;
}
