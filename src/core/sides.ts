import data from '../../data/rewards.json';

export type Family = 'sword' | 'bow' | 'staff';
/** A piece that can only be looked at, because its path is not built yet. */
export interface Piece {
  name: string;
  picture: string;
  colour: string;
  line: string;
}
/** One of the six peoples in the hall of Athanor, and what it offers. */
export interface Side {
  name: string;
  flag: string;
  playable: boolean;
  motto: string;
  companion: { who: string; title: string; line: string };
  gear: { title: string } & Record<Family, { ids: string[] } | Piece>;
  perk: { id: string; name: string; text: string };
}
export const SIDES = data.sides as unknown as Record<string, Side>;
