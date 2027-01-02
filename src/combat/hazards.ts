import type { Element, SpellData } from '../core/data';
import type { Actor, Team } from '../entities/actor';
import { clamp, turnTo } from '../core/space';
import type { World } from './world';

/**
 * A red warning on the floor. It fills up, then the hit lands on everyone still inside.
 * Circles and rings use `r`. Lanes use `length` and `width`. Cones use `length` and `spread`. A pool is an ellipse, `r` wide
 * and `width` high (both from the middle), with `safe` places in it.
 */
export interface Warning {
  shape: 'circle' | 'lane' | 'cone' | 'pool';
  safe?: { x: number; y: number; r: number }[];
  x: number;
  y: number;
  angle: number;
  r: number;
  length: number;
  width: number;
  spread: number;
  time: number;
  windup: number;
  damage: number;
  knock: number;
  team: Team;
  element: Element;
  /** Extra effect when it lands. */
  land?: (world: World) => void;
  /** Keep showing for a while after it lands (a charge that is still running, a breath of fire). */
  linger: number;
  owner: Actor | null;
  /** No shield can stop it. Without a word from the data, that is everything that fills a piece of the ground. */
  unblockable: boolean;
}

export function inside(w: Warning, x: number, y: number, r: number): boolean {
  const dx = x - w.x;
  const dy = y - w.y;
  // On a leaf one is safe as soon as most of the feet are on it
  if (w.shape === 'pool') return Math.hypot(dx / w.r, dy / w.width) < 1 && !(w.safe ?? []).some((p) => Math.hypot(x - p.x, y - p.y) < p.r + 0.1);
  if (w.shape === 'circle') return Math.hypot(dx, dy) < w.r + r * 0.5;
  const c = Math.cos(w.angle);
  const s = Math.sin(w.angle);
  const along = dx * c + dy * s;
  const across = -dx * s + dy * c;
  if (w.shape === 'lane') return along > -r && along < w.length + r * 0.5 && Math.abs(across) < w.width / 2 + r * 0.5;
  const d = Math.hypot(dx, dy);
  if (d > w.length + r * 0.5) return false;
  return d < r + 0.4 || Math.abs(turnTo(w.angle, Math.atan2(dy, dx))) < w.spread / 2 + Math.asin(clamp((r * 0.6) / d, 0, 1));
}

/** Fire that moves or stays: a widening ring, a marching wall, a burning patch, or a beam of hellfire. */
export type Hazard =
  | { kind: 'ring'; x: number; y: number; r: number; reach: number; speed: number; damage: number; hit: Set<number>; seed: number; /** What it is made of, when it is not fire. */ look?: 'song' | 'water' }
  | { kind: 'wall'; x: number; y: number; angle: number; length: number; went: number; reach: number; speed: number; damage: number; hit: Set<number>; seed: number }
  /** A wizard's cloud. It only harms demons. */
  | { kind: 'cloud'; x: number; y: number; r: number; left: number; damage: number; next: number; seed: number; spell: SpellData }
  | { kind: 'patch'; x: number; y: number; r: number; left: number; damage: number; next: number; seed: number }
  | { kind: 'beam'; x: number; y: number; angle: number; length: number; width: number; left: number; damage: number; every: number; next: number; seed: number };

export type NewWarning = Partial<Warning> & Pick<Warning, 'shape' | 'x' | 'y' | 'windup' | 'damage'>;
export function warning(w: NewWarning): Warning {
  return { angle: 0, r: 1, length: 1, width: 1, spread: 1, time: 0, knock: 0, team: 'demon', element: 'blow', linger: 0, owner: null, unblockable: w.damage > 0, ...w };
}

export function tickHazards(world: World, dt: number): void {
  for (const w of world.warnings) {
    const before = w.time;
    w.time += dt;
    if (before < w.windup && w.time >= w.windup) {
      if (w.damage > 0) {
        for (const a of world.actors) {
          if (a.alive && a.team !== w.team && (a.team !== 'folk' || a.hunted) && inside(w, a.x, a.y, a.r)) world.strike(a, { amount: w.damage * (w.shape === 'pool' && a !== world.hero ? 0.25 : 1), x: w.x, y: w.y, knock: w.knock, by: w.owner, kind: w.element, unblockable: w.unblockable });
        }
      }
      w.land?.(world);
    }
  }
  world.warnings = world.warnings.filter((w) => w.time < w.windup + w.linger && (w.time >= w.windup || !w.owner || w.owner.alive));

  for (const h of world.hazards) {
    if (h.kind === 'cloud') {
      h.left -= dt;
      if ((h.next -= dt) > 0) continue;
      h.next = 0.7;
      for (const a of world.foes()) if (a.gap(h.x, h.y) < h.r) world.hero.splash(world, a, h.damage, 0, h.x, h.y, { spell: h.spell, element: h.spell.element });
      continue;
    }
    if (h.kind === 'patch') {
      h.left -= dt;
      h.next -= dt;
      if (h.next > 0) continue;
      for (const a of world.actors) {
        if ((a.team === 'hero' || a.hunted) && a.alive && !a.riding && Math.hypot(a.x - h.x, a.y - h.y) < h.r + a.r * 0.4) {
          world.strike(a, { amount: h.damage, x: h.x, y: h.y, knock: 0, by: null, quiet: true, kind: 'fire' });
          h.next = 0.5;
        }
      }
      continue;
    }
    if (h.kind === 'beam') {
      h.left -= dt;
      h.next -= dt;
      if (h.next > 0) continue;
      h.next = h.every;
      const lane = warning({ shape: 'lane', x: h.x, y: h.y, angle: h.angle, length: h.length, width: h.width, windup: 0, damage: 0 });
      for (const a of world.actors) if (a.team === 'hero' && a.alive && inside(lane, a.x, a.y, a.r)) world.strike(a, { amount: h.damage, x: h.x, y: h.y, knock: 1.2, by: null, kind: 'fire' });
      continue;
    }
    const step = h.speed * dt;
    if (h.kind === 'ring') h.r += step;
    else {
      h.went += step;
      h.x += Math.cos(h.angle) * step;
      h.y += Math.sin(h.angle) * step;
    }
    for (const a of world.actors) {
      if (a.team !== 'hero' || !a.alive || h.hit.has(a.id)) continue;
      let touching: boolean;
      if (h.kind === 'ring') touching = Math.abs(Math.hypot(a.x - h.x, a.y - h.y) - h.r) < 0.4 + a.r * 0.5;
      else {
        const dx = a.x - h.x;
        const dy = a.y - h.y;
        const along = dx * Math.cos(h.angle) + dy * Math.sin(h.angle);
        const across = -dx * Math.sin(h.angle) + dy * Math.cos(h.angle);
        touching = Math.abs(along) < 0.35 + a.r * 0.5 && Math.abs(across) < h.length / 2;
      }
      if (!touching) continue;
      // Rolling through the flames is the right answer, and it counts as passing them.
      if (a.untouchable) {
        if (h.kind === 'wall') h.hit.add(a.id);
        continue;
      }
      h.hit.add(a.id);
      world.strike(a, { amount: h.damage, x: h.x, y: h.y, knock: 3, by: null, kind: h.kind === 'ring' && h.look ? 'magic' : 'fire' });
    }
  }
  world.hazards = world.hazards.filter((h) => (h.kind === 'patch' || h.kind === 'beam' || h.kind === 'cloud' ? h.left > 0 : h.kind === 'ring' ? h.r < h.reach : h.went < h.reach));
}
