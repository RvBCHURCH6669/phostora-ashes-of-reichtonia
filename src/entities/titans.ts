import type { BossAttack } from '../core/data';
import { TICK } from '../core/loop';
import { turnTo } from '../core/space';
import { inside, type Warning } from '../combat/hazards';
import type { World } from '../combat/world';
import type { Actor } from './actor';

// What only the three world bosses can do. Every attack is a row in data/bosses.json; `kind` says which of these it is.
// All of them warn first: on the ground, with the body, and with the red star if no shield can stop them.

type Script = Generator<void, void, void>;
const RAD = Math.PI / 180;
export interface Turn {
  name: string;
  a: BossAttack;
  self: Actor;
  world: World;
  /** Whom it is for. */
  t: Actor;
  haste: number;
  windup: number;
  unblockable: boolean;
  n(key: string, plain?: number): number;
  wait(seconds: number, each?: (left: number) => void): Script;
  flush(left: number): void;
  say(when: string): string | undefined;
}
const way = (a: Actor, b: { x: number; y: number }): number => Math.atan2(b.y - a.y, b.x - a.x);
/** Everybody on the hero's side who stands in a warning. */
const caught = (world: World, w: Warning): Actor[] => world.actors.filter((b) => b.team === 'hero' && b.alive && !b.aloft && inside(w, b.x, b.y, b.r));
/** Flies or glides to a place, without walking into anything. Ends when it is there, or after `most` seconds. */
function* glide(c: Turn, to: { x: number; y: number }, speed: number, most: number, clip = 'walk'): Script {
  const { self } = c;
  for (let left = most; left > 0; left -= TICK) {
    const d = Math.hypot(to.x - self.x, to.y - self.y);
    if (d < 0.4) return;
    self.play(clip);
    const k = Math.min(speed, d / 0.12) / d;
    self.wx = (to.x - self.x) * k;
    self.wy = (to.y - self.y) * k;
    self.angle = way(self, c.t);
    yield;
  }
}

export const TITANS: Record<string, (c: Turn) => Script> = {
  // ---- The Demon Lord
  /** The ground breaks open in a star around him, and a moment later between the first cracks. */
  *cracks(c) {
    const { self, world, n } = c;
    const lanes = n('count');
    const first = way(self, c.t);
    self.play('cast');
    for (let i = 0; i < n('times'); i++) {
      const windup = i ? n('again') / c.haste : c.windup;
      const turn = first + (i * Math.PI) / lanes;
      for (let k = 0; k < lanes; k++) {
        const angle = turn + (k / lanes) * Math.PI * 2;
        const at = { x: self.x + Math.cos(angle) * 1.4, y: self.y + Math.sin(angle) * 1.4 };
        let length = 1;
        while (length < n('length') && !world.map.stopsShots(at.x + Math.cos(angle) * length, at.y + Math.sin(angle) * length)) length += 0.5;
        world.warn({ shape: 'lane', ...at, angle, length, width: n('width'), windup, damage: 0, owner: self, unblockable: c.unblockable, linger: n('lasts'), land: (w) => void w.hazards.push({ kind: 'beam', ...at, angle, length, width: n('width'), left: n('lasts'), damage: n('damage'), every: n('every'), next: 0, seed: w.rng.int(0, 999) }) });
      }
      yield* c.wait(windup, c.flush);
      self.flush = 0;
      self.play('attack', 1, true);
      world.emit({ type: 'shake', power: 7 });
      world.emit({ type: 'stomp', x: self.x, y: self.y, r: 3 });
      yield* c.wait(0.3);
      self.play('cast');
    }
    yield* c.wait(0.9);
  },

  // ---- The Fallen Angel
  /** Hangs in the air for a moment, then falls along the red lane. Afterwards she stands on the ground, and a sword reaches her. */
  *dive(c) {
    const { self, world, n } = c;
    for (let i = 0; i < n('times', 1); i++) {
      self.high = true;
      self.angle = way(self, c.t);
      self.play('windup');
      const windup = i ? n('again', c.a.warning) / c.haste : c.windup;
      const length = Math.hypot(c.t.x - self.x, c.t.y - self.y) + n('past');
      world.warn({ shape: 'lane', x: self.x, y: self.y, angle: self.angle, length, width: n('width'), windup, damage: 0, owner: self, unblockable: c.unblockable, linger: (length / n('speed')) * 0.9 });
      yield* c.wait(windup, (left) => {
        c.flush(left);
        self.z += (2.3 - self.z) * 0.08;
      });
      self.ghost = true;
      self.high = false;
      const hit = new Set<number>();
      for (let s = length / n('speed'); s > 0; s -= TICK) {
        self.play('run', 1.3);
        self.z = Math.max(0, self.z - TICK * 7);
        self.wx = Math.cos(self.angle) * n('speed');
        self.wy = Math.sin(self.angle) * n('speed');
        for (const b of world.actors) {
          if (b.team !== 'hero' || !b.alive || hit.has(b.id) || self.gap(b.x, b.y) > b.r + 0.35) continue;
          hit.add(b.id);
          const off = Math.sign(turnTo(self.angle, way(self, b))) || 1;
          const out = self.angle + (off * Math.PI) / 2.4;
          world.strike(b, { amount: n('damage'), x: b.x - Math.cos(out), y: b.y - Math.sin(out), knock: n('knock'), by: self, unblockable: c.unblockable });
        }
        yield;
      }
      self.ghost = false;
      self.wx = self.wy = 0;
      world.emit({ type: 'stomp', x: self.x, y: self.y, r: 1.7 });
    }
    self.flush = 0;
    self.z = 0;
    yield* c.wait(n('rest'), () => self.play('hurt'));
  },
  /** Fans of black feathers. A shield stops them. */
  *feathers(c) {
    const { self, world, n } = c;
    self.play('cast');
    for (let i = 0; i < n('volleys'); i++) {
      self.angle = way(self, c.t);
      const spread = n('spreadDegrees') * RAD;
      const windup = i ? n('every') / c.haste : c.windup;
      world.warn({ shape: 'cone', x: self.x, y: self.y, angle: self.angle, length: n('shown'), spread, windup, damage: 0, owner: self, unblockable: c.unblockable, linger: 0.1 });
      yield* c.wait(windup, c.flush);
      self.flush = 0;
      const many = n('count');
      for (let k = 0; k < many; k++) {
        const angle = self.angle + (k / (many - 1) - 0.5) * spread + (i % 2 ? spread / many / 2 : 0);
        world.shots.push({ kind: 'feather', element: 'blow', spell: null, x: self.x, y: self.y, px: self.x, py: self.y, vx: Math.cos(angle) * n('speed'), vy: Math.sin(angle) * n('speed'), left: n('reach') / n('speed'), damage: n('damage'), knock: 1, by: self, team: 'demon', blast: 0, big: false });
      }
      world.emit({ type: 'shoot', x: self.x, y: self.y, angle: self.angle, kind: 'feather' });
    }
    yield* c.wait(0.4);
  },
  /** She comes down and strikes, again and again, each time from the other side. */
  *combo(c) {
    const { self, world, n } = c;
    const t0 = c.t;
    const near = Math.hypot(t0.x - self.x, t0.y - self.y);
    if (near > 2.6) yield* glide(c, { x: t0.x - ((t0.x - self.x) / near) * 2.1, y: t0.y - ((t0.y - self.y) / near) * 2.1 }, n('come'), 1.4);
    self.high = false;
    for (let i = 0; i < n('count'); i++) {
      const last = i === n('count') - 1;
      self.angle = way(self, c.t);
      const windup = (i ? n('every') : c.a.warning) * (last ? 1.5 : 1) / c.haste;
      self.play('windup');
      world.warn({ shape: 'cone', x: self.x, y: self.y, angle: self.angle, length: n('reach') * (last ? 1.2 : 1), spread: n('spreadDegrees') * RAD, windup, damage: n('damage') * (last ? 1.5 : 1), knock: n('knock') * (last ? 2 : 1), owner: self, unblockable: c.unblockable, linger: 0.1 });
      yield* c.wait(windup, (left) => {
        c.flush(left);
        self.z *= 0.8;
      });
      self.play('attack', 1, true);
      self.kx += Math.cos(self.angle) * 9;
      self.ky += Math.sin(self.angle) * 9;
      world.emit({ type: 'swing', actor: self, angle: self.angle, dir: i % 2 ? 1 : -1, reach: n('reach'), heavy: last });
      yield* c.wait(0.16);
    }
    self.flush = 0;
    yield* c.wait(n('rest'), () => self.play('stand'));
  },
  /** One beat of the wings, and everybody in front of her flies backwards. */
  *gust(c) {
    const { self, world, n } = c;
    self.angle = way(self, c.t);
    self.play('cast', 0.6);
    const w = world.warn({ shape: 'cone', x: self.x, y: self.y, angle: self.angle, length: n('reach'), spread: n('spreadDegrees') * RAD, windup: c.windup, damage: 0, owner: self, unblockable: c.unblockable, linger: 0.3, land: () => {
      for (const b of caught(world, w)) {
        const a = way(self, b);
        if (b.untouchable) continue;
        world.strike(b, { amount: n('damage'), x: self.x, y: self.y, knock: 2, by: self, unblockable: c.unblockable });
        b.kx += Math.cos(a) * n('push');
        b.ky += Math.sin(a) * n('push');
      }
      world.emit({ type: 'shake', power: 4 });
      for (let i = 0; i < 9; i++) {
        const a = self.angle + world.rng.range(-0.5, 0.5) * n('spreadDegrees') * RAD;
        world.emit({ type: 'cloud', x: self.x + Math.cos(a) * 2, y: self.y + Math.sin(a) * 2, r: 1.5, vx: Math.cos(a) * 11, vy: Math.sin(a) * 11, life: 0.9 });
      }
    } });
    yield* c.wait(c.windup, c.flush);
    self.flush = 0;
    self.play('attack', 1, true);
    yield* c.wait(0.7);
  },

  // ---- The lady of Stillmere
  /** Rings of notes that go out from her like rings in a pond. There is a way between them, and a shield stops each of them. */
  *song(c) {
    const { self, world, n } = c;
    self.play('cast');
    world.warn({ shape: 'circle', x: self.x, y: self.y, r: 2, windup: c.windup, damage: 0, owner: self, unblockable: c.unblockable });
    yield* c.wait(c.windup, c.flush);
    self.flush = 0;
    const many = n('count');
    let turn = way(self, c.t);
    for (let i = 0; i < n('rings'); i++) {
      for (let k = 0; k < many; k++) {
        // Every ring has one wide gap, and it wanders
        if (k >= Math.round(many * 0.42) && k < Math.round(many * 0.42) + n('gap')) continue;
        const angle = turn + (k / many) * Math.PI * 2;
        world.shots.push({ kind: 'note', element: 'blow', spell: null, x: self.x, y: self.y, px: self.x, py: self.y, vx: Math.cos(angle) * n('speed'), vy: Math.sin(angle) * n('speed'), left: n('reach') / n('speed'), damage: n('damage'), knock: 0.8, by: self, team: 'demon', blast: 0, big: false });
      }
      world.emit({ type: 'shoot', x: self.x, y: self.y, angle: turn, kind: 'note' });
      turn += (Math.PI / many) * (i % 2 ? 3 : 1);
      yield* c.wait(n('every') / c.haste, () => self.play('cast'));
    }
    yield* c.wait(0.4);
  },
  /** The ribbon: one long lash, or two that cross. */
  *lash(c) {
    const { self, world, n } = c;
    const first = way(self, c.t);
    self.angle = first;
    for (let i = 0; i < n('times'); i++) {
      const windup = i ? n('every') / c.haste : c.windup;
      const both = n('cross', 0) > 0 && i === n('times') - 1 ? [-0.34, 0.34] : [0];
      const aim = way(self, c.t);
      self.angle = aim;
      self.play('windup');
      for (const d of both) world.warn({ shape: 'lane', x: self.x, y: self.y, angle: aim + d, length: n('length'), width: n('width'), windup, damage: n('damage'), knock: n('knock'), owner: self, unblockable: c.unblockable, linger: 0.12 });
      yield* c.wait(windup, c.flush);
      self.play('attack', 1, true);
      for (const d of both) world.emit({ type: 'arc', x: self.x, y: self.y - 0.1, tx: self.x + Math.cos(aim + d) * n('length'), ty: self.y + Math.sin(aim + d) * n('length'), element: 'wild', straight: true, wide: 0.5 });
      world.emit({ type: 'swing', actor: self, angle: aim, dir: i % 2 ? 1 : -1, reach: 3, heavy: true });
      yield* c.wait(0.22);
    }
    self.flush = 0;
    yield* c.wait(0.5);
  },
  /** Her tongue is as long as a cart and a horse. Whoever it finds is brought to her, and she is not pleased to see them. */
  *tongue(c) {
    const { self, world, n } = c;
    self.angle = way(self, c.t);
    self.play('tongue', 0.01);
    let got = false;
    const w = world.warn({ shape: 'lane', x: self.x, y: self.y, angle: self.angle, length: n('length'), width: n('width'), windup: c.windup, damage: 0, owner: self, unblockable: c.unblockable, linger: 0.15, land: () => {
      world.emit({ type: 'arc', x: self.x, y: self.y - 0.1, tx: self.x + Math.cos(self.angle) * n('length'), ty: self.y + Math.sin(self.angle) * n('length'), element: 'wild', straight: true, wide: 0.7 });
      for (const b of caught(world, w)) {
        if (!world.strike(b, { amount: n('damage'), x: self.x, y: self.y, knock: 0, by: self, unblockable: c.unblockable })) continue;
        const d = Math.hypot(b.x - self.x, b.y - self.y);
        // The push runs out by itself after a ninth of a second, so this is the way times nine
        const pull = Math.max(0, d - 1.9) * 9;
        b.kx -= Math.cos(self.angle) * pull;
        b.ky -= Math.sin(self.angle) * pull;
        got ||= b === c.t;
      }
    } });
    yield* c.wait(c.windup, c.flush);
    self.play('tongue', 1, true);
    yield* c.wait(0.3);
    if (got) {
      self.angle = way(self, c.t);
      self.play('windup');
      world.warn({ shape: 'cone', x: self.x, y: self.y, angle: self.angle, length: n('slapReach'), spread: 130 * RAD, windup: n('slapIn'), damage: n('slap'), knock: 12, owner: self, unblockable: false, linger: 0.1 });
      yield* c.wait(n('slapIn'));
      self.play('attack', 1, true);
      world.emit({ type: 'swing', actor: self, angle: self.angle, dir: 1, reach: n('slapReach'), heavy: true });
    }
    self.flush = 0;
    yield* c.wait(0.55);
  },
  /** Up and out of the picture, and down on a shadow that grows. */
  *leap(c) {
    const { self, world, n } = c;
    for (let i = 0; i < n('times', 1); i++) {
      self.play('crouch');
      yield* c.wait(n('crouch') / c.haste);
      world.emit({ type: 'splash', x: self.x, y: self.y, power: 2.4 });
      const air = c.windup;
      self.aloft = self.ghost = self.untouchable = true;
      const from = { x: self.x, y: self.y };
      const to = { x: c.t.x, y: c.t.y };
      const w = world.warn({ shape: 'circle', ...to, r: n('radius'), windup: air, damage: n('damage'), knock: n('knock'), owner: self, unblockable: c.unblockable });
      for (let s = 0; s < air; s += TICK) {
        self.play('leap');
        // The shadow follows for a while. Then it has made up its mind
        if (air - s > n('lock')) {
          to.x += (c.t.x - to.x) * 0.1;
          to.y += (c.t.y - to.y) * 0.1;
          world.map.collide(to, 0.9);
          [w.x, w.y] = [to.x, to.y];
        }
        const k = s / air;
        self.x = from.x + (to.x - from.x) * k;
        self.y = from.y + (to.y - from.y) * k;
        self.z = Math.sin(k * Math.PI) * 8;
        yield;
      }
      self.aloft = self.ghost = self.untouchable = false;
      self.z = 0;
      self.put(to.x, to.y);
      self.play('crouch');
      world.emit({ type: 'shake', power: 6 });
      world.emit({ type: 'stomp', x: self.x, y: self.y, r: n('radius') });
      for (let k = 0; k < 8; k++) world.emit({ type: 'splash', x: self.x + Math.cos(k * 0.785) * 1.8, y: self.y + Math.sin(k * 0.785) * 1.4, power: 1.8 });
      world.hazards.push({ kind: 'ring', x: self.x, y: self.y, r: n('radius') * 0.8, reach: n('reach'), speed: n('speed'), damage: n('wave'), hit: new Set(), seed: world.rng.int(0, 999), look: 'water' });
      yield* c.wait(0.35);
    }
    yield* c.wait(n('rest'), () => self.play('idle'));
  },
  /**
   * The great song, and the thing one has to learn about her: the whole pool rises against whoever stands in it. Only the
   * lilies that have come up and opened are safe. Later one of them closes again while she sings.
   */
  *flood(c) {
    const { self, world, n } = c;
    const pool = world.pool;
    if (!pool) return;
    yield* glide(c, pool, 5, 1.6);
    self.say(c.say('flood'), 2.2);
    self.play('cast');
    // The ones close to the hero, so that there is always a way; never all of them in one corner
    const near = [...world.pads].sort((a, b) => Math.hypot(a.x - c.t.x, a.y - c.t.y) - Math.hypot(b.x - c.t.x, b.y - c.t.y));
    const rise = near.slice(0, n('pads') + n('false', 0));
    const wrong = n('false', 0) ? rise.shift()! : null;
    for (const p of wrong ? [wrong, ...rise] : rise) p.to = 1;
    const safe = [...rise, ...(wrong ? [wrong] : [])].map((p) => ({ x: p.x, y: p.y, r: p.r }));
    const w = world.warn({ shape: 'pool', x: pool.x, y: pool.y, r: pool.rx, width: pool.ry, windup: c.windup, damage: n('damage'), knock: 2, owner: self, unblockable: c.unblockable, element: 'magic', safe });
    yield* c.wait(c.windup, (left) => {
      c.flush(left);
      self.play('cast');
      if (wrong && wrong.to && left < c.windup * 0.55) {
        // The nearest one was not meant for guests
        wrong.to = 0;
        w.safe = safe.filter((p) => p.x !== wrong.x || p.y !== wrong.y);
        world.emit({ type: 'splash', x: wrong.x, y: wrong.y, power: 1.6 });
      }
    });
    self.flush = 0;
    world.emit({ type: 'shake', power: 8 });
    for (let i = 0; i < 26; i++) {
      const a = world.rng.range(0, Math.PI * 2);
      const k = Math.sqrt(world.rng.next());
      world.emit({ type: 'splash', x: pool.x + Math.cos(a) * pool.rx * k, y: pool.y + Math.sin(a) * pool.ry * k, power: 2.6 });
    }
    yield* c.wait(0.9);
    for (const p of world.pads) p.to = 0;
    yield* c.wait(n('rest'), () => self.play('idle'));
  },

  // ---- For more than one of them
  /** Something falls out of the sky on the place where somebody stands, and around it. Without fire, unlike `rain`. */
  *fall(c) {
    const { self, world, n, t } = c;
    self.play('cast');
    for (let i = 0; i < n('count'); i++) {
      const spread = i % 3 === 0 ? 0 : n('spread');
      const x = t.x + world.rng.range(-spread, spread);
      const y = t.y + world.rng.range(-spread, spread);
      if (world.map.blocks(x, y)) continue;
      const element = c.a.element === 'shadow' ? 'shadow' : 'magic';
      world.warn({ shape: 'circle', x, y, r: n('radius'), windup: c.windup, damage: n('damage'), knock: 3, owner: self, unblockable: c.unblockable, element, land: (w) => w.emit({ type: 'spell', x, y, r: n('radius'), element, big: false }) });
      yield* c.wait(n('every') / c.haste, () => void (self.angle = way(self, t)));
    }
    yield* c.wait(0.5);
  },
  /** Rings one has to roll through, one behind the other. */
  *chorus(c) {
    const { self, world, n } = c;
    self.play('cast');
    world.warn({ shape: 'circle', x: self.x, y: self.y, r: n('stomp'), windup: c.windup, damage: n('damage'), knock: 7, owner: self, unblockable: c.unblockable, element: 'magic' });
    yield* c.wait(c.windup, c.flush);
    self.flush = 0;
    for (let i = 0; i < n('count'); i++) {
      world.hazards.push({ kind: 'ring', x: self.x, y: self.y, r: n('stomp'), reach: n('reach'), speed: n('speed') * c.haste, damage: n('damage'), hit: new Set(), seed: world.rng.int(0, 999), look: 'song' });
      world.emit({ type: 'shake', power: 2 });
      if (i + 1 < n('count')) yield* c.wait(n('gap'), () => self.play('cast'));
    }
    yield* c.wait(0.6);
  },
  /** Small helpers, never more than `most` at a time. */
  *call(c) {
    const { self, world, n } = c;
    self.play('cast');
    yield* c.wait(c.windup, c.flush);
    self.flush = 0;
    for (const [id, many] of Object.entries((c.a.who ?? {}) as Record<string, number>)) for (let i = 0; i < many; i++) {
      if (world.foes().length > n('most')) break;
      const p = world.spotNear(self, 2.5, 6.5, 0.5);
      world.emit({ type: 'splash', x: p.x, y: p.y, power: 1.6 });
      const b = world.spawn(id, p.x, p.y, { level: self.level || undefined });
      b.alert = b.poor = true;
    }
    yield* c.wait(0.4);
  },
};
