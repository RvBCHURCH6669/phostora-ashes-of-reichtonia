import { abilities } from '../core/data';
import { TICK } from '../core/loop';
import { TAU } from '../core/space';
import { afflict, stun } from '../combat/status';
import type { World } from '../combat/world';
import { Actor, type Brain } from './actor';
import { toward, turn, walk } from './brains';

const W = abilities.animal_companion.wolf;
const H = abilities.animal_companion.hawk;
/** Further than this from the hero, an animal simply appears beside them again. */
const LOST = 17;

/** The ranger's wolf or hawk. It fights by itself, and listens when called. */
export function makePet(kind: string, level: number): Actor {
  const hawk = kind === 'hawk';
  const a = new Actor('hero', hawk ? 'hawk' : 'wolf', hawk ? 'Hawk' : 'Wolf', hawk ? 'hawk' : 'wolf', hawk ? 1 : W.health + W.perLevel * (level - 1), hawk ? 0.2 : W.radius, hawk ? 0 : 0.5, 1.1, 0.1);
  a.brain = hawk ? new HawkBrain() : new WolfBrain();
  if (hawk) {
    a.aloft = a.ghost = a.untouchable = true;
    a.z = 2.3;
  }
  return a;
}

/** Whoever is closest to the hero and awake, or whoever the hero pointed at. */
function quarry(self: Actor, world: World, wanted: Actor | null, reach: number): Actor | null {
  if (wanted?.alive && !wanted.ward) return wanted;
  const h = world.hero;
  let best: Actor | null = null;
  let score = Infinity;
  for (const a of world.actors) {
    if (a.team !== 'demon' || !a.alive || a.ward || !a.alert) continue;
    const d = Math.hypot(a.x - h.x, a.y - h.y);
    if (d > reach) continue;
    const s = d + Math.hypot(a.x - self.x, a.y - self.y) * 0.8;
    if (s < score && world.map.clearPath(self, a)) {
      score = s;
      best = a;
    }
  }
  return best;
}

class WolfBrain implements Brain {
  private wanted: Actor | null = null;
  private cooldown = 0;
  private busy = 0;
  private leap = 0;
  private bit = false;

  /** "Get them." Returns null when it understood. */
  order(self: Actor, world: World, target: Actor | null): string | null {
    if (!self.alive) {
      rise(self, world, 0.5);
      return null;
    }
    if (!target) return 'note.noTarget';
    this.wanted = target;
    self.angle = toward(self, target);
    this.leap = Math.min(0.55, Math.hypot(target.x - self.x, target.y - self.y) / 15 + 0.06);
    this.bit = false;
    self.ghost = true;
    return null;
  }

  think(self: Actor, world: World): void {
    const h = world.hero;
    // It grows with its master, and with what they have learned
    const most = Math.round((W.health + W.perLevel * (h.level - 1)) * h.talents.more('pet.health'));
    if (self.maxHp !== most) [self.hp, self.maxHp] = [Math.max(1, (self.hp / self.maxHp) * most), most];
    this.cooldown -= TICK * (self.inspired > 0 ? 2 : 1);
    this.busy -= TICK;
    if (this.leap > 0) {
      // In the air, jaws first
      this.leap -= TICK;
      self.play('run', 1.5);
      self.wx = Math.cos(self.angle) * 15;
      self.wy = Math.sin(self.angle) * 15;
      const t = this.wanted;
      if (t?.alive && !this.bit && t.gap(self.x, self.y) < self.r + 0.4) {
        this.bit = true;
        this.leap = Math.min(this.leap, 0.05);
        world.strike(t, { amount: this.bite(world) * W.leapDamage, x: self.x, y: self.y, knock: 5, by: self });
        stun(world, t, W.stun);
        afflict(world, t, 'bleeding', 4, 4, self);
        world.emit({ type: 'shake', power: 1.6 });
      }
      if (this.leap <= 0) {
        self.ghost = false;
        this.busy = 0.25;
      }
      return;
    }
    if (Math.hypot(h.x - self.x, h.y - self.y) > LOST) {
      const p = world.spotNear(h, 1, 2, 0.4);
      self.put(p.x, p.y);
      this.wanted = null;
    }
    if (this.wanted && !this.wanted.alive) this.wanted = null;
    // Out of a fight it licks its wounds
    if (world.calm > 2) self.hp = Math.min(self.maxHp, self.hp + self.maxHp * 0.08 * TICK);
    if (this.busy > 0) return;
    const t = h.hidden && !this.wanted ? null : quarry(self, world, this.wanted, 10);
    if (t) {
      const gap = t.gap(self.x, self.y) - self.r;
      if (gap < 0.5) {
        turn(self, toward(self, t), 14);
        if (this.cooldown > 0) {
          self.play('idle');
          return;
        }
        this.cooldown = W.every;
        this.busy = 0.28;
        self.play('attack', 1, true);
        self.kx += Math.cos(self.angle) * 3;
        self.ky += Math.sin(self.angle) * 3;
        world.strike(t, { amount: this.bite(world), x: self.x, y: self.y, knock: 1.6, by: self });
        return;
      }
      walk(self, world, t, W.speed);
      self.play('run', 1);
      return;
    }
    // At heel, a little to the side
    const a = h.angle + Math.PI - 0.7;
    const home = { x: h.x + Math.cos(a) * 1.5, y: h.y + Math.sin(a) * 1.5 };
    const far = Math.hypot(home.x - self.x, home.y - self.y);
    if (far > 0.7) {
      walk(self, world, home, far > 4 ? W.speed * 1.15 : Math.min(W.speed, 1.5 + far * 1.6));
      self.play(far > 4 ? 'run' : 'walk', 1.1);
    } else self.play('idle');
  }

  private bite(world: World): number {
    return W.damage + W.damagePerLevel * world.hero.level + Math.max(0, Math.floor((world.hero.scores.wis - 10) / 2));
  }
}

/** Circles above and ahead, shows what waits there, and comes down on whoever it is sent at. */
class HawkBrain implements Brain {
  private turnAt = 0;
  private dive: { at: Actor; hard: boolean; left: number } | null = null;
  private next = 3;

  order(self: Actor, _world: World, target: Actor | null): string | null {
    void self;
    if (!target) return 'note.noTarget';
    this.dive = { at: target, hard: true, left: 1.6 };
    return null;
  }

  think(self: Actor, world: World): void {
    const h = world.hero;
    this.next -= TICK * (self.inspired > 0 ? 2 : 1);
    const d = this.dive;
    if (d) {
      d.left -= TICK;
      const far = Math.hypot(d.at.x - self.x, d.at.y - self.y);
      self.angle = toward(self, d.at);
      self.wx = Math.cos(self.angle) * H.speed * 1.9;
      self.wy = Math.sin(self.angle) * H.speed * 1.9;
      self.z += (0.7 - self.z) * Math.min(1, TICK * (far < 3 ? 12 : 3));
      self.play('dive');
      if (far < 0.6 + d.at.r && d.at.alive) {
        const base = H.damage + H.damagePerLevel * h.level;
        world.strike(d.at, { amount: base * (d.hard ? H.diveDamage : 1), x: self.x, y: self.y, knock: 2, by: self });
        // Claws at the eyes
        if (d.hard) afflict(world, d.at, 'weakened', 10, H.weaken, self, H.hits);
        this.dive = null;
        this.next = H.every;
      } else if (d.left <= 0 || !d.at.alive) this.dive = null;
      return;
    }
    if (this.next <= 0 && !h.hidden) {
      const t = quarry(self, world, null, 11);
      if (t) this.dive = { at: t, hard: false, left: 1.4 };
      this.next = H.every;
    }
    // Wide circles, further ahead while the hero walks
    this.turnAt = (this.turnAt + TICK * 1.1) % TAU;
    const ahead = Math.hypot(h.wx, h.wy) > 1 ? 4.5 : 0;
    const gx = h.x + Math.cos(h.angle) * ahead + Math.cos(this.turnAt) * 3.4;
    const gy = h.y + Math.sin(h.angle) * ahead + Math.sin(this.turnAt) * 2.6;
    const far = Math.hypot(gx - self.x, gy - self.y);
    if (far > 30) self.put(gx, gy);
    const a = Math.atan2(gy - self.y, gx - self.x);
    const v = Math.min(H.speed * 1.4, far * 3);
    self.wx = Math.cos(a) * v;
    self.wy = Math.sin(a) * v;
    if (v > 0.6) self.angle = a;
    self.z += (2.3 - self.z) * Math.min(1, TICK * 3);
    self.play('idle', 1);
  }
}

/** A fallen animal gets back on its feet. */
export function rise(self: Actor, world: World, share: number, here = false): void {
  if (self.alive) return;
  self.stunned = 0;
  const p = here ? { x: self.x, y: self.y } : world.spotNear(world.hero, 0.9, 1.8, 0.4);
  self.dead = -1;
  self.hp = self.maxHp * share;
  self.put(p.x, p.y);
  self.on.clear();
  self.play('idle', 1, true);
  world.emit({ type: 'heal', actor: self, amount: Math.round(self.hp) });
}
