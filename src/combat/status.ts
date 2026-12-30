import { abilities, STATUSES, type Element, type Status } from '../core/data';
import { TICK } from '../core/loop';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import type { World } from './world';

/** Something that sticks to someone for a while: fire, poison, fear. */
export interface Affliction {
  left: number;
  /** Damage each time it bites, or for the weakened the share their blows lose. */
  power: number;
  next: number;
  /** For the weakened: how many blows it lasts. */
  count: number;
  from: Actor | null;
}

const RULES = abilities.statuses as unknown as Record<Status, { every?: number; element?: Element; pace?: number }>;
/** Bosses cannot be held in place or frightened. */
const NOT_BOSSES = new Set<Status>(['rooted', 'feared']);

export function afflict(world: World, a: Actor, what: Status, seconds: number, power = 0, from: Actor | null = null, count = 0): boolean {
  if (!a.alive || a.ward || a.untouchable || a.aloft || seconds <= 0) return false;
  if (a.boss && NOT_BOSSES.has(what)) return false;
  let time = seconds;
  if (a === world.hero) time *= world.hero.powers.shrugs(world, what);
  // The Half-Elf's lantern steadies everyone who stands in its light
  else if (what === 'feared' && a.team === 'hero') time *= world.hero.powers.lantern(a);
  if (time <= 0.05) return false;
  const now = a.on.get(what);
  if (now) {
    now.left = Math.max(now.left, time);
    now.power = Math.max(now.power, power);
    now.count = Math.max(now.count, count);
    now.from = from;
    return true;
  }
  a.on.set(what, { left: time, power, next: RULES[what]?.every ?? 0, count, from });
  if (what === 'feared' && a === world.hero) world.emit({ type: 'words', text: t('fight.fear'), x: a.x, y: a.y, tone: 'blue' });
  if (what === 'rooted' || what === 'feared') a.brain?.interrupt?.(a, world);
  return true;
}

/** Dazes someone. Bosses only stop when they hurt themselves. */
export function stun(world: World, a: Actor, seconds: number): void {
  if (!a.alive || a.boss || a.ward || a === world.hero) return;
  a.stunned = Math.max(a.stunned, seconds);
  a.brain?.interrupt?.(a, world);
}

export function tickStatus(world: World, a: Actor): void {
  for (const what of STATUSES) {
    const s = a.on.get(what);
    if (!s) continue;
    s.left -= TICK;
    const rule = RULES[what];
    if (rule?.every && (s.next -= TICK) <= 0) {
      s.next += rule.every;
      world.strike(a, { amount: s.power, x: a.x, y: a.y, knock: 0, by: s.from, quiet: true, kind: rule.element, pierce: true });
      if (!a.alive) return;
    }
    if (s.left <= 0) a.on.delete(what);
  }
}

/** How fast someone can move right now, as a share. */
export function paceOf(a: Actor): number {
  if (a.on.size === 0) return 1;
  let k = 1;
  for (const what of a.on.keys()) k = Math.min(k, RULES[what]?.pace ?? 1);
  return a.boss ? Math.max(k, abilities.statuses.bossPace) : k;
}
