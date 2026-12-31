import attacks from '../../data/attacks.json';
import { need, spells, type Element } from '../core/data';
import { TICK } from '../core/loop';
import { afflict, stun } from '../combat/status';
import type { World } from '../combat/world';
import type { Point } from '../core/settings';
import type { Hero } from './hero';

/** The numbers of data/attacks.json. */
export const ATTACK_RULES = attacks;
/** The fifth attack of a class. */
export interface Special {
  id: string;
  name: string;
  text: string;
  cooldown: number;
  mana?: number;
}
const S = attacks.specials;
export const specialOf = (job: string): Special => (S as unknown as Record<string, Special>)[job]!;
/** Something that goes on for a while, one step with every update. */
export type Act = Generator<void, void, void>;

function* wait(seconds: number, each?: (left: number) => void): Act {
  for (let left = seconds; left > 0; left -= TICK) {
    each?.(left);
    yield;
  }
}
/** The place a special is meant for: the enemy aimed at, or a few steps ahead. */
function target(world: World, h: Hero, reach: number): Point {
  const a = h.lock?.alive ? h.lock : (world.aimed(h, h.angle, reach, 40) ?? null);
  if (a && a.gap(h.x, h.y) < reach) return { x: a.x, y: a.y };
  let far = 1;
  while (far < Math.min(5.5, reach) && !world.map.stopsShots(h.x + Math.cos(h.angle) * (far + 0.5), h.y + Math.sin(h.angle) * (far + 0.5))) far += 0.5;
  return { x: h.x + Math.cos(h.angle) * far, y: h.y + Math.sin(h.angle) * far };
}
/** Everybody within `r` of a place takes a blow. */
function around(world: World, h: Hero, p: Point, r: number, damage: number, knock: number, element?: Element, each?: (a: Parameters<typeof stun>[1]) => void): void {
  for (const a of world.actors) {
    if ((a.team !== 'demon' && a.team !== 'wild') || !a.alive || a.gap(p.x, p.y) > r) continue;
    h.splash(world, a, damage, knock, p.x, p.y, { element, echo: true });
    each?.(a);
  }
}

/** The specials of the nine classes. Each returns what it does over the next moments. */
export const SPECIALS: Record<string, (world: World, h: Hero, power: number) => Act> = {
  *blade_storm(world, h, power) {
    const R = S.fighter;
    for (let n = 0; n < R.turns; n++) {
      h.guarded = R.every + 0.1;
      h.play('attack', 1.4, true);
      h.swing = 1;
      h.swingTime = R.every;
      h.swingDir = 1;
      world.emit({ type: 'swing', actor: h, angle: h.angle, dir: n % 2 ? -1 : 1, reach: R.reach, heavy: true });
      world.emit({ type: 'swing', actor: h, angle: h.angle + Math.PI, dir: n % 2 ? -1 : 1, reach: R.reach, heavy: true });
      around(world, h, h, R.reach, power * R.damage, R.knock);
      world.emit({ type: 'shake', power: 1.6 });
      yield* wait(R.every, () => void (h.spin = (h.spin + (TICK / R.every) * Math.PI * 2) % (Math.PI * 2)));
    }
    h.spin = 0;
  },
  *earthshaker(world, h, power) {
    const R = S.barbarian;
    const to = target(world, h, R.leap);
    const from = { x: h.x, y: h.y };
    h.angle = Math.atan2(to.y - from.y, to.x - from.x);
    h.untouchable = h.ghost = true;
    world.emit({ type: 'roar', actor: h });
    yield* wait(R.time, (left) => {
      const k = 1 - left / R.time;
      h.x = from.x + (to.x - from.x) * k;
      h.y = from.y + (to.y - from.y) * k;
      h.z = Math.sin(k * Math.PI) * 2.2;
      h.play('attack', 0.4);
    });
    h.z = 0;
    h.untouchable = h.ghost = false;
    world.map.collide(h, h.r);
    world.emit({ type: 'stomp', x: h.x, y: h.y, r: R.radius });
    world.emit({ type: 'shake', power: 6 });
    around(world, h, h, R.radius, power * R.damage, R.knock, undefined, (a) => stun(world, a, R.stun));
  },
  *hallowed_ground(world, h, power) {
    const R = S.paladin;
    const zone = { x: h.x, y: h.y, r: R.radius, left: R.lasts, life: R.lasts, colour: 0xffd878, kind: 'holy' as const };
    world.zones.push(zone);
    world.emit({ type: 'spell', x: h.x, y: h.y, r: R.radius, element: 'holy', big: true });
    for (let t = 0; t < R.lasts; t += R.every) {
      around(world, h, zone, R.radius, power * R.damage, 0, 'holy');
      for (const a of world.friends()) if (Math.hypot(a.x - zone.x, a.y - zone.y) < R.radius && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * R.heal * h.powers.healing);
      yield* wait(R.every);
    }
  },
  *knife_fan(world, h, power) {
    const R = S.rogue;
    const spread = (R.spreadDegrees * Math.PI) / 180;
    for (let i = 0; i < R.knives; i++) {
      const a = h.angle + (i / (R.knives - 1) - 0.5) * spread;
      const [x, y] = [h.x + Math.cos(a) * 0.5, h.y + Math.sin(a) * 0.5];
      world.shots.push({ kind: 'arrow', element: 'blow', spell: null, x, y, px: x, py: y, vx: Math.cos(a) * R.speed, vy: Math.sin(a) * R.speed, left: R.reach / R.speed, damage: power * R.damage, knock: 2, by: h, team: 'hero', blast: 0, big: false, cut: { power: R.bleed, time: R.bleedTime } });
      world.emit({ type: 'shoot', x, y, angle: a, kind: 'arrow', element: 'blow' });
    }
    yield;
  },
  *arrow_rain(world, h, power) {
    const R = S.ranger;
    const p = target(world, h, R.reach);
    world.zones.push({ ...p, r: R.radius, left: R.delay + R.waves * R.every, life: R.delay + R.waves * R.every, colour: 0xa8e08a, kind: 'aim' });
    for (let i = 0; i < 6; i++) world.emit({ type: 'rain', x: h.x, y: h.y, r: 0.5, up: true });
    yield* wait(R.delay);
    for (let n = 0; n < R.waves; n++) {
      world.emit({ type: 'rain', x: p.x, y: p.y, r: R.radius, up: false });
      around(world, h, p, R.radius, power * R.damage, 0.6);
      yield* wait(R.every);
    }
  },
  *falling_star(world, h, power) {
    const R = S.wizard;
    const p = target(world, h, R.reach);
    world.zones.push({ ...p, r: R.radius, left: R.delay, life: R.delay, colour: 0xff9a4a, kind: 'aim' });
    world.emit({ type: 'fall', x: p.x, y: p.y, time: R.delay, stays: false });
    yield* wait(R.delay);
    world.emit({ type: 'blast', x: p.x, y: p.y, r: R.radius, big: true });
    world.emit({ type: 'shake', power: 7 });
    around(world, h, p, R.radius, power * R.damage, R.knock, 'fire', (a) => afflict(world, a, 'burning', 4, 4 + h.level * 0.4, h));
  },
  *wellspring(world, h, power) {
    const R = S.sorcerer;
    const own = need(spells, String(h.powers.spell || 'ember'), 'spells.csv').element;
    const element: Element = own === 'wild' ? world.rng.pick(['fire', 'cold', 'lightning', 'holy'] as const) : own;
    for (let n = 1; n <= 3; n++) {
      world.emit({ type: 'spell', x: h.x, y: h.y, r: (R.radius * n) / 3, element, big: n === 3 });
      yield* wait(0.07);
    }
    world.emit({ type: 'shake', power: 5 });
    around(world, h, h, R.radius, power * R.damage, R.knock, element);
    h.powers.cool[0] = 0;
  },
  *lantern_choir(world, h, power) {
    const R = S.cleric;
    h.powers.live.set('lantern_choir', R.lasts);
    for (let t = 0; t < R.lasts && h.alive; t += R.every) {
      around(world, h, h, R.radius, power * R.damage, 0.8, 'holy');
      for (const a of world.friends()) if (Math.hypot(a.x - h.x, a.y - h.y) < R.radius && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * R.heal * h.powers.healing);
      yield* wait(R.every);
    }
  },
  *crescendo(world, h, power) {
    const R = S.bard;
    for (let n = 0; n < R.waves; n++) {
      const r = (R.radius * (n + 2)) / (R.waves + 1);
      world.emit({ type: 'spell', x: h.x, y: h.y, r, element: 'magic', big: n === R.waves - 1 });
      world.emit({ type: 'shake', power: 1.5 + n * 1.6 });
      around(world, h, h, r, power * R.damage[n]!, R.knock * (n + 1) * 0.6, 'magic', (a) => n === R.waves - 1 && stun(world, a, R.stun));
      yield* wait(R.every);
    }
  },
};
