import type { Actor } from '../entities/actor';
import { Runner, Soldier, Stray, type Fighter } from '../entities/allies';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { pair, story } from '../core/storyData';
import type { World } from '../combat/world';
import type { Script, Story } from './story';

export const CITIZENS = ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d', 'citizen_e'];
export const AZURE: Fighter = { damage: 7, reach: 1.8, every: 0.95, speed: 3.6 };
export const LEGION: Fighter = { damage: 6, reach: 1.7, every: 0.95, speed: 3.5 };
/** A few words from people who run for their lives. */
const CRIES = ['Danke! Danke!', 'Gott schütze euch!', 'Lauft! Zu den Schiffen!', 'Keep hold of my hand!', 'Danke!', 'Don\'t look back!'];
/** Reichtonians pray. A few of them would rather pray than run. */
const PRAYERS = ['Herr, erbarme dich.', 'Lord, take the children first.', 'Stay with us tonight. Stay with us.', 'Forgive us. Forgive us.', 'Lord, spare my boy.', 'Into Your hands, Lord.', 'Do not turn Your face away.'];
const HUNGRY = ['Too many. Too many...', 'Come closer. Alone.', 'Lost? Come here...', 'So warm. So soft...'];

/** Demons in the way that count: not the frightened ones, and not those the guards deal with. */
export const threats = (w: World): Actor[] => w.foes().filter((a) => !a.shy && !a.poor);

export function soldier(s: Story, id: string, who: string, x: number, y: number, face: number, leash = 3.2): Actor {
  const a = s.call(id, who, 'hero', x, y, 220, new Soldier(who.startsWith('azure') ? AZURE : LEGION, { x, y }, leash, face));
  a.guards = true;
  a.armour = 0.3;
  a.angle = face;
  return a;
}
/** Soldiers of a line that must not break yet: they get hurt, but they stand. */
export function steady(line: readonly Actor[]): void {
  for (const a of line) if (a.alive) a.hp = Math.max(a.hp, a.maxHp * 0.35);
}

/** Something burning falls from above. A red circle shows where, in good time. */
export function drop(w: World, x: number, y: number, stays: boolean, time = 1.2): void {
  w.emit({ type: 'fall', x, y, time, stays });
  w.warn({
    shape: 'circle', x, y, r: 1.5, windup: time, damage: 13, knock: 6, element: 'fire',
    land: (world) => {
      world.emit({ type: 'shake', power: 3 });
      if (!stays) return void world.hazards.push({ kind: 'patch', x, y, r: 0.9, left: 3.5, damage: 3, next: 0.4, seed: x * 7 + y });
      for (const [dx, dy, r] of [[-0.6, 0.1, 0.5], [0.1, 0, 0.6], [0.7, 0.1, 0.5]] as const) world.map.addObstacle({ x: x + dx, y: y + dy, r });
    },
  });
}

/** A demon that hides in a side street until the hero comes there without the crowd. */
export function stray(s: Story, kind: string, den: Point, street: readonly [number, number, number, number]): Actor {
  const a = s.world.spawn(kind, den.x, den.y);
  const [x0, y0, x1, y1] = street;
  a.brain = new Stray(a.brain!, den, (w, self) => {
    const h = w.hero;
    return h.x > x0 && h.x < x1 && h.y > y0 && h.y < y1 && Math.hypot(h.x - self.x, h.y - self.y) < 10;
  }, HUNGRY);
  a.shy = true;
  return a;
}

/** People run past, from behind the hero to far ahead, for as long as `on` says. */
export function* stream(s: Story, road: (y: number) => Point[], lanes: readonly [number, number], on: () => boolean): Script {
  const { world: w } = s;
  const h = w.hero;
  const most = { low: 7, medium: 11, high: 14 }[settings.quality];
  let crowd: Actor[] = [];
  let next = 0;
  let sincePrayer = 0;
  const send = (x: number): void => {
    const y = w.rng.range(lanes[0], lanes[1]);
    const who = w.rng.pick(CITIZENS);
    const speed = (who === 'citizen_c' ? 3.5 : 4.2) + w.rng.range(0, 0.9);
    // Every few seconds one of them stops to pray, but never all of them
    const P = story.street;
    const kneels = sincePrayer <= 0 && crowd.filter((c) => (c.brain as Runner | null)?.prays).length < P.prayMost;
    if (kneels) sincePrayer = w.rng.range(...pair(P.prayEvery));
    const prayer = kneels ? { after: Math.max(0.4, (h.x + w.rng.range(-3, 6) - x) / speed), seconds: P.prayTime + w.rng.range(-1, 1.5), words: w.rng.pick(PRAYERS) } : null;
    const a = s.world.join(who, '', 'folk', x, y, 30, new Runner(road(y).filter((p) => p.x > x + 1), speed, CRIES, undefined, prayer));
    w.map.collide(a, a.r);
    crowd.push(a);
  };
  for (let i = 0; i < most * 0.7; i++) send(Math.max(1.4, h.x + w.rng.range(-9, 15)));
  while (true) {
    crowd = crowd.filter((a) => {
      if (Math.abs(a.x - h.x) > 24) a.gone = true;
      return !a.gone;
    });
    sincePrayer -= TICK;
    if ((next -= TICK) < 0 && crowd.length < most && on()) {
      next = w.rng.range(0.3, 1.1);
      send(Math.max(1.4, h.x - 17));
    }
    yield;
  }
}
/** Demons that keep throwing themselves at a line of soldiers. They give nothing: this is not the hero's fight. */
export function* siege(s: Story, from: () => Point, most: () => number, kinds: readonly string[], every: readonly [number, number] = [0.7, 1.8], bold = 0): Script {
  const { world: w } = s;
  let own: Actor[] = [];
  let next = 0;
  while (true) {
    own = own.filter((a) => a.alive);
    if ((next -= TICK) < 0 && own.length < most()) {
      next = w.rng.range(every[0], every[1]);
      const p = from();
      const a = w.spawn(w.rng.pick(kinds), p.x, p.y);
      a.poor = true;
      a.alert = true;
      // Some of them see only the hero
      if (w.rng.chance(bold)) a.lured = { to: w.hero, left: 60 };
      own.push(a);
    }
    yield;
  }
}
