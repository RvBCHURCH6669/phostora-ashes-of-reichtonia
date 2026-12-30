import sheets from '../../data/companions.json';
import data from '../../data/rewards.json';
import type { Scores } from './data';

export type Family = 'sword' | 'bow' | 'staff';
/** A piece that can only be looked at, because its path is not built yet. */
export interface Piece {
  name: string;
  picture: string;
  colour: string;
  line: string;
}
/** What a companion can do, in numbers. */
export interface Numbers {
  scores: Scores;
  health: number;
  damage: number;
  /** In percent. */
  armour: number;
  /** In metres. */
  reach: number;
}
/** One of the six peoples in the hall of Athanor, and what it offers. */
export interface Side {
  name: string;
  flag: string;
  playable: boolean;
  motto: string;
  companion: { who: string; title: string } & Partial<Numbers>;
  gear: { title: string } & Record<Family, { ids: string[] } | Piece>;
  perk: { id: string; name: string; text: string };
}
export const SIDES = data.sides as unknown as Record<string, Side>;

/** The numbers of a companion at a level. Those who can really come along take them from data/companions.json. */
export function numbersOf(c: Side['companion'], level: number): Numbers {
  const own = (sheets as Record<string, { scores: Scores; fight: { health: number; healthPerLevel: number; damage: number; damagePerLevel: number; armour: number; reach: number } }>)[c.who];
  if (!own) return { scores: c.scores!, health: c.health!, damage: c.damage!, armour: c.armour!, reach: c.reach! };
  const f = own.fight;
  return { scores: own.scores, health: f.health + (level - 1) * f.healthPerLevel, damage: f.damage + (level - 1) * f.damagePerLevel, armour: Math.round(f.armour * 100), reach: f.reach };
}
