import { levels, need, tuning, weapons, type ClassData, type GearData, type Scores, type Stat, type WeaponData } from '../core/data';

/** The rules of the numbers. The values themselves are in the data folder. */
export const modifier = (score: number): number => Math.floor((score - 10) / 2);

export const maxHealth = (c: ClassData, level: number, s: Scores): number =>
  Math.max(1, c.baseHealth + (level - 1) * c.healthPerLevel + modifier(s.con) * 8);
export const maxStamina = (s: Scores): number => 100 + modifier(s.con) * 5;
/** Only casters have mana. */
export const maxMana = (c: ClassData, s: Scores): number => (c.castingStat ? 60 + modifier(s[c.castingStat]) * 10 : 0);
/** A staff strikes with whatever the hero casts with. In the hands of someone who cannot cast, that is wisdom. */
export const weaponDamage = (w: WeaponData, s: Scores, casting: Stat | null = null): number => Math.max(1, w.base + modifier(s[w.stat === 'cast' ? (casting ?? 'wis') : w.stat]) * 2);
/** Armour takes away a share of the damage, but never more than the cap. */
export const afterArmour = (damage: number, armour: number): number => damage * (1 - Math.min(tuning.hero.armourCap, Math.max(0, armour)));
/** The highest level a certain amount of experience has earned. */
export const levelFor = (xp: number): number => levels.reduce((n, need, i) => (xp >= need ? i + 1 : n), 1);
/** One number for how good a piece of gear is, to compare two at a glance. */
export const worth = (g: GearData): number => {
  const b = g.bonus;
  return b.health * 0.5 + b.armour * 3 + b.damage * 1.6 + b.crit * 1.6 + b.speed * 2 + b.mana * 0.25 + b.stamina * 0.25;
};
export const weapon = (id: string): WeaponData => need(weapons, id, 'items.csv');
