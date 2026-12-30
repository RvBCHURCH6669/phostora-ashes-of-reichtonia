import { need, tuning, weapons, type ClassData, type Scores, type WeaponData } from '../core/data';

/** The rules of the numbers. The values themselves are in the data folder. */
export const modifier = (score: number): number => Math.floor((score - 10) / 2);

export const maxHealth = (c: ClassData, level: number, s: Scores): number =>
  Math.max(1, c.baseHealth + (level - 1) * c.healthPerLevel + modifier(s.con) * 8);
export const maxStamina = (s: Scores): number => 100 + modifier(s.con) * 5;
/** Only casters have mana. */
export const maxMana = (c: ClassData, s: Scores): number => (c.castingStat ? 60 + modifier(s[c.castingStat]) * 10 : 0);
export const weaponDamage = (w: WeaponData, s: Scores): number => Math.max(1, w.base + modifier(s[w.stat]) * 2);
/** Armour takes away a share of the damage, but never more than the cap. */
export const afterArmour = (damage: number, armour: number): number => damage * (1 - Math.min(tuning.hero.armourCap, Math.max(0, armour)));
export const weapon = (id: string): WeaponData => need(weapons, id, 'items.csv');
