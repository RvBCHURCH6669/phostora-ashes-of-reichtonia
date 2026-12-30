import sheets from '../../data/companions.json';
import type { Actor } from '../entities/actor';
import { Companion, type Fighter } from '../entities/allies';
import type { Story } from './story';

interface Fight extends Fighter {
  health: number;
  healthPerLevel: number;
  damagePerLevel: number;
  armour: number;
  shield?: boolean;
  tauntEvery: number;
  laughAt?: number;
  laughHeal?: number;
  shouts: string[];
}
const FIGHTS = Object.fromEntries(Object.entries(sheets).map(([id, s]) => [id, s.fight as Fight]));

/** Makes a companion of somebody: ready to fight beside the hero, as strong as the hero's level asks for. */
export function arm(a: Actor, level: number, figure = 'decimus_armed'): void {
  const f = FIGHTS[figure];
  if (!f) throw new Error(`data/companions.json has no "fight" for "${figure}".`);
  a.figure = figure;
  a.team = 'hero';
  a.keeps = true;
  a.guards = !!f.shield;
  a.armour = f.armour;
  a.maxHp = a.hp = f.health + (level - 1) * f.healthPerLevel;
  a.brain = new Companion({ ...f, damage: f.damage + (level - 1) * f.damagePerLevel }, f.shouts, f);
}

/** Decimus, and Ewan once he has joined, beside the hero. */
export function party(s: Story, places: readonly (readonly [number, number])[] = [[-1.2, 0.6], [1.2, 0.7]]): { decimus: Actor; ewan: Actor } {
  const h = s.world.hero;
  const [a, b] = places;
  const decimus = s.call('decimus', 'decimus_armed', 'hero', h.x + a![0], h.y + a![1], 100);
  arm(decimus, h.level);
  const ewan = s.call('ewan', 'ewan', 'hero', h.x + b![0], h.y + b![1], 100);
  arm(ewan, h.level, 'ewan');
  for (const c of [decimus, ewan]) {
    s.world.map.collide(c, c.r);
    c.angle = h.angle;
  }
  return { decimus, ewan };
}
