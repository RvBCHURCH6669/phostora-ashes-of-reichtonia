import type { Element, SpellData } from '../core/data';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import type { Hero } from '../entities/hero';
import { inside, warning } from './hazards';
import { afflict } from './status';
import type { World } from './world';

const WILD: readonly Element[] = ['fire', 'cold', 'lightning', 'poison', 'holy', 'shadow', 'magic'];
/** Seconds a plague cloud stays. */
const CLOUD = 5;

export interface Cast {
  /** Seconds until the next one, before haste. */
  cooldown: number;
  swing: number;
  /** A steady ray: the hero keeps the staff raised. */
  steady: boolean;
}

/** Speaks a spell. `big` is the third of a row, which some spells turn into something huge. */
export function cast(world: World, hero: Hero, s: SpellData, big: boolean): Cast {
  const bend = hero.powers.bend();
  const wide = (bend?.blast ?? 1) * hero.talents.more('wide');
  const power = hero.power * s.power * (bend?.damage ?? 1);
  // Where it goes: along the aim, and for a twinned spell also at somebody else
  const first = world.aimed(hero, hero.angle, s.reach, 24);
  const aims: { angle: number; at: Actor | null }[] = [{ angle: hero.angle, at: first }];
  if (bend?.id === 'twinned') {
    const other = world.nearestFoe(hero, s.reach, new Set(first ? [first.id] : []));
    aims.push(other ? { angle: Math.atan2(other.y - hero.y, other.x - hero.x), at: other } : { angle: hero.angle + 0.24, at: null });
  }
  for (const aim of aims) {
    switch (s.kind) {
      case 'shot':
        shoot(world, hero, s, aim.angle, power, big, wide, bend?.speed ?? 1);
        break;
      case 'ray':
        ray(world, hero, s, aim.angle, power, wide);
        break;
      case 'chain':
        chain(world, hero, s, aim.angle, aim.at, power);
        break;
      case 'roots':
      case 'cloud': {
        const p = spot(world, hero, aim.angle, aim.at, s.reach);
        if (s.kind === 'roots') {
          world.emit({ type: 'roots', x: p.x, y: p.y, r: s.blast * wide });
          for (const a of world.foes()) if (a.gap(p.x, p.y) < s.blast * wide) hero.splash(world, a, power, 0, p.x, p.y, { spell: s, element: s.element });
        } else world.hazards.push({ kind: 'cloud', x: p.x, y: p.y, r: s.blast * wide, left: CLOUD, damage: power, next: 0.1, seed: world.rng.int(0, 999), spell: s });
        break;
      }
      case 'ward':
        break;
    }
  }
  return { cooldown: (s.cooldown * (big ? 1.4 : 1)) / (bend?.haste ?? 1), swing: big ? 0.3 : 0.2, steady: s.kind === 'ray' };
}

function shoot(world: World, hero: Hero, s: SpellData, angle: number, power: number, big: boolean, wide: number, fast: number): void {
  let element = s.element;
  let count = 1;
  if (s.id === 'wild') {
    element = world.rng.pick(WILD);
    if (world.rng.chance(hero.powers.surgeChance)) count += surge(world, hero, power);
  }
  for (let i = 0; i < count; i++) {
    const a = angle + (i ? (i % 2 ? 0.2 : -0.2) * Math.ceil(i / 2) : 0);
    const x = hero.x + Math.cos(a) * 0.9;
    const y = hero.y + Math.sin(a) * 0.9;
    const v = s.speed * fast;
    world.shots.push({
      kind: element === 'fire' ? 'fire' : 'bolt', element, spell: s, x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, left: s.reach / v,
      damage: power * (big ? 1.6 : 1), knock: s.knock * (big ? 1.8 : 1), by: hero, team: 'hero', blast: s.blast * (big ? 1.7 : 1) * wide, big: big || wide > 1.4,
    });
    world.emit({ type: 'shoot', x, y, angle: a, kind: element === 'fire' ? 'fire' : 'bolt', element });
  }
}

/** Wild magic does what it likes. Returns how many extra bolts fly. */
function surge(world: World, hero: Hero, power: number): number {
  const what = world.rng.pick(['bolts', 'heal', 'frost', 'burst', 'mana'] as const);
  world.emit({ type: 'words', text: t(`surge.${what}`), x: hero.x, y: hero.y - 1, tone: 'blue' });
  if (what === 'bolts') return 4;
  if (what === 'heal') world.heal(hero, hero.maxHp * 0.1);
  if (what === 'mana') hero.mana = Math.min(hero.maxMana, hero.mana + 25);
  if (what === 'frost' || what === 'burst') {
    const r = what === 'frost' ? 5 : 3.6;
    world.emit({ type: 'spell', x: hero.x, y: hero.y, r, element: what === 'frost' ? 'cold' : 'fire', big: true });
    for (const a of world.foes()) {
      if (a.gap(hero.x, hero.y) > r) continue;
      if (what === 'frost') afflict(world, a, 'chilled', 4, 0, hero);
      else world.strike(a, { amount: power * 1.3, x: hero.x, y: hero.y, knock: 7, by: hero, kind: 'fire' });
    }
  }
  return 0;
}

function ray(world: World, hero: Hero, s: SpellData, angle: number, power: number, wide: number): void {
  const x = hero.x + Math.cos(angle) * 0.7;
  const y = hero.y + Math.sin(angle) * 0.7;
  let length = 0.5;
  while (length < s.reach && !world.map.stopsShots(x + Math.cos(angle) * length, y + Math.sin(angle) * length)) length += 0.4;
  world.emit({ type: 'arc', x, y, tx: x + Math.cos(angle) * length, ty: y + Math.sin(angle) * length, element: s.element, straight: true, wide: s.width * wide });
  const lane = warning({ shape: 'lane', x, y, angle, length, width: s.width * wide, windup: 0, damage: 0 });
  for (const a of world.foes()) if (inside(lane, a.x, a.y, a.r) || a.gap(x, y) < 0.2) hero.splash(world, a, power, s.knock, hero.x, hero.y, { spell: s, element: s.element });
}

function chain(world: World, hero: Hero, s: SpellData, angle: number, at: Actor | null, power: number): void {
  let [x, y] = [hero.x + Math.cos(angle) * 0.7, hero.y + Math.sin(angle) * 0.7];
  if (!at) {
    world.emit({ type: 'arc', x, y, tx: x + Math.cos(angle) * s.reach * 0.7, ty: y + Math.sin(angle) * s.reach * 0.7, element: s.element, straight: false });
    return;
  }
  const hit = new Set<number>();
  let next: Actor | null = at;
  for (let i = 0; i < 4 && next; i++) {
    hit.add(next.id);
    world.emit({ type: 'arc', x, y, tx: next.x, ty: next.y, element: s.element, straight: false });
    hero.splash(world, next, power * 0.8 ** i, s.knock, x, y, { spell: s, element: s.element });
    [x, y] = [next.x, next.y];
    next = world.nearestFoe({ x, y }, s.blast, hit);
  }
}

/** The place a spell on the ground is meant for: the one aimed at, or a few steps ahead. */
function spot(world: World, hero: Hero, angle: number, at: Actor | null, reach: number): { x: number; y: number } {
  if (at) return { x: at.x, y: at.y };
  let far = 0;
  while (far < Math.min(5.5, reach) && !world.map.stopsShots(hero.x + Math.cos(angle) * (far + 0.5), hero.y + Math.sin(angle) * (far + 0.5))) far += 0.5;
  return { x: hero.x + Math.cos(angle) * far, y: hero.y + Math.sin(angle) * far };
}
