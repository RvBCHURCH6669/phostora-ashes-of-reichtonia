import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import type { City } from '../world/city';
import { party } from './party';
import { arrows, morning, onward, retreat, Siege, wounded } from './siege';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const RAD = Math.PI / 180;
const N = D.night1;
/** How many of those who only stand in the field each quality draws. */
const CROWD = { low: 0.35, medium: 0.6, high: 1 } as const;
/** The middle of the walk on top of the outer wall. */
const WALK = 105;

/** Night 1, the climb. They have no towers and no plan. They have each other to stand on. */
export function* nightOne(s: Story, city: City): Script {
  const { world: w, screen } = s;
  const { fort } = city;
  const h = w.hero;
  const high = fort.walls[0]!.high;
  const top = (deg: number, r = WALK): Point => fort.at(r, deg * RAD);
  screen.sky(0.95);
  screen.music('pass');
  w.wallTop = true;
  w.quietPlace = false;
  h.team = 'hero';
  h.riding = null;
  const begin = top(91.2, 104.6);
  h.put(begin.x, begin.y);
  w.lift(h);
  h.angle = SOUTH;
  const { decimus: d, ewan } = party(s, [[-1.6, 0], [1.7, 0.1]]);
  for (const a of [d, ewan]) w.lift(a);
  const g = new Siege(s, { ...N.watch, posts: N.posts.map((x) => top(x, 105.6)), face: SOUTH, reserve: top(86.2, 104.2), high: true }, Number(s.flags.supplies ?? 0));
  const aila = s.call('aila', 'captain_aila', 'folk', top(88.8, 104.3).x, top(88.8, 104.3).y, 400);
  w.lift(aila);
  aila.angle = SOUTH;
  const again = s.place === 'night1b';
  const rory = again ? null : s.call('rory', 'rory', 'folk', top(90.5, 105.6).x, top(90.5, 105.6).y, 100);
  if (rory) w.lift(rory).angle = SOUTH;

  // ---- What they climb on: a heap of their own, and the lowest ones are still alive
  const heaps = N.heaps.map((deg) => heap(s, fort.at(107, deg * RAD), high));
  // The field behind them, as far as anybody can see
  const horde: Actor[] = [];
  for (let i = 0; i < Math.round(46 * CROWD[settings.quality]); i++) {
    const a = w.join(w.rng.pick(['hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'imp', 'burning_legion']), '', 'folk', 120 + w.rng.range(-24, 24), w.rng.range(236, 262), 40);
    a.ghost = true;
    a.angle = NORTH;
    horde.push(a);
  }
  s.meanwhile((function* (): Script {
    while (true) {
      for (const a of horde) if (!a.gone) {
        a.wy = -1.7;
        a.angle = NORTH;
        a.play('walk', 0.8);
        if (a.y < 231.5) a.put(120 + w.rng.range(-24, 24), w.rng.range(250, 262));
      }
      yield;
    }
  })());
  // Nobody leaves the wall tonight before the horn
  let bound = true;
  s.meanwhile((function* (): Script {
    while (bound) {
      const q = fort.polar(h.x, h.y);
      const a = Math.max(78.4 * RAD, Math.min(101.8 * RAD, q.a));
      const r = Math.max(103.35, Math.min(106.5, q.r));
      if (a !== q.a || r !== q.r) [h.x, h.y] = [fort.cx + Math.cos(a) * r, fort.cy + Math.sin(a) * r];
      yield;
    }
  })());

  if (again) {
    screen.black(null);
    screen.film(false);
  } else {
  screen.film(true);
  w.scene = true;
  s.mark('night1');
  s.look({ x: 120, y: 240 });
  screen.zoom(1.5, 0);
  yield* s.wait(0.6);
  screen.black(null);
  screen.news(t('siege.night', { n: 1 }), t('night1.line'));
  yield* s.wait(3.4);
  screen.zoom(1, 2.4);
  s.look({ x: begin.x, y: begin.y });
  yield* s.wait(2.2);
  yield* s.talk('night1_start');
  w.scene = true;
  s.look(null);
  screen.film(false);
  yield* s.wait(0.5);
  }
  w.scene = false;
  s.meanwhile(g.run());
  s.aim('goal.night1');
  s.meanwhile(arrows(s, g, top(83.4, 103.9), top(97, 104.6), 16));
  s.meanwhile(wounded(s, g, [top(99.4, 104.8), top(80.6, 104.8), top(95.6, 104.4)], top(86.6, 103.9), 34));

  const foes: Actor[] = [];
  const up = (): number => foes.filter((a) => a.alive && !a.gone).length;
  let ladders = 0;
  for (const [i, wave] of N.waves.entries()) {
    if (again && i < 2) continue;
    yield* s.wait(wave.wait);
    aila.say(wave.say, 2.8);
    if (i === 1) screen.hint('ladder');
    // Up the heap, a few steps at a time
    const climbers = Object.entries(wave.heap).flatMap(([kind, n]) => Array.from({ length: Math.max(1, Math.round(n! * w.load)) }, () => kind));
    s.meanwhile((function* (): Script {
      for (const [k, kind] of climbers.entries()) {
        const at = heaps[k % heaps.length]!;
        foes.push(climb(s, kind, at.foot, at.edge, high));
        yield* s.wait(N.between);
      }
    })());
    for (let k = 0; k < wave.ladders; k++) s.meanwhile(ladder(s, fort.at(107, N.ladders[(i + k) % 3]! * RAD), high, wave.climb, wave.ladders, foes, (n) => (ladders += n)));
    yield* s.wait(4);
    let left = N.patience;
    yield* s.until(() => {
      // The horn waits until Rory has had his moment
      if (rory && i < 2) g.left = Math.max(g.left, N.watch.least + 6);
      return (up() <= N.left && !ladders) || (left -= TICK) < 0 || g.spent;
    });
    if (i === 1 && rory) {
      screen.hint(null);
      yield* roryFalls(s, rory, d, aila, foes);
      s.aim('goal.night1');
    }
    if (g.spent) break;
  }
  g.over = true;

  // ---- The horn. For the first time, and nobody knows yet how often they will hear it
  yield* s.wait(0.8);
  bound = false;
  w.quietPlace = false;
  for (const a of foes) if (a.alive) a.lured = { to: h, left: 20 };
  const stairs = fort.stairs.find((q) => q.wall.id === 'outer' && q.dir === 1 && q.a > 88 * RAD && q.a < 100 * RAD)!;
  const step = (q: number, r = 102.2): Point => fort.at(r, stairs.a + (q * stairs.dir) / 103);
  aila.say('BACK! Back to the Middle Wall! GO!', 3.4);
  const yard = { x: 120, y: 203 };
  yield* retreat(s, g, {
    way: [step(0.6, 103.6), step(0.7), step(stairs.long + 1.2), yard, { x: 120, y: 192 }, { x: 120, y: 186 }], gate: { x: step(1.4, 103.9).x, y: step(1.4, 103.9).y }, through: { x: 120, y: 190.5 },
    from: [top(82, 106), top(98.5, 106)], spawn: N.cover as Record<string, number>, say: [aila, 'BACK! Back to the Middle Wall! GO!'],
  });
  s.meanwhile(s.lead(aila, [step(0.7), yard, { x: 121.4, y: 188 }], 4.6));
  yield* morning(s, g, 'night1.over', N.coins);
  yield* onward(s, 'day10', 1);
}

interface Heap {
  foot: Point;
  edge: Point;
}
/** Bodies piled up against the wall until they reach the top. They hold on to each other. The lowest ones scream. */
export function heap(s: Story, edge: Point, high: number): Heap {
  const { world: w } = s;
  const rows = [7, 6, 5, 4, 4, 3, 2];
  const all: { a: Actor; x: number; y: number; z: number; k: number; row: number }[] = [];
  rows.forEach((n, row) => {
    for (let i = 0; i < Math.max(1, Math.round(n * (0.45 + 0.55 * CROWD[settings.quality]))); i++) {
      const x = edge.x + ((i + 0.5) / n - 0.5) * (4.8 - row * 0.52) + w.rng.range(-0.16, 0.16);
      const y = edge.y + 3 - row * 0.4 + w.rng.range(-0.1, 0.1);
      const z = (row / rows.length) * high * 0.92;
      const a = w.join(w.rng.pick(['hell_thrall', 'hell_thrall_2', 'hell_thrall_3']), '', 'folk', x, y, 40);
      a.ghost = true;
      a.hunted = false;
      a.angle = w.rng.range(-2.4, -0.7);
      a.riding = { ship: { x: 0, y: 0 }, u: x, v: -y, high: z };
      a.play(w.rng.pick(['walk', 'attack', 'hurt', 'walk']), w.rng.range(0.3, 0.7));
      all.push({ a, x, y, z, k: w.rng.range(0, 9), row });
    }
  });
  s.meanwhile((function* (): Script {
    let cry = 3;
    while (true) {
      for (const b of all) {
        // The whole thing breathes
        const v = Math.sin(w.time * 2.1 + b.k);
        b.a.riding!.u = b.x + v * 0.07;
        b.a.riding!.high = Math.max(0, b.z + Math.sin(w.time * 1.3 + b.row * 0.7) * 0.09);
        if (b.a.clip === 'attack' && b.a.clipT > 0.6) b.a.play('attack', 0.35, true);
      }
      if (w.scene) cry = 4;
      if ((cry -= TICK) < 0) {
        cry = w.rng.range(3, 7);
        const low = w.rng.pick(all.filter((b) => b.row < 2)).a;
        low.say(w.rng.pick(['GET OFF ME!', 'I can\'t breathe! I can\'t...', 'Not on my face! NOT ON MY FACE!', 'Higher! Stand on him! Stand on HIM!', 'Is it over? Is it over yet?']), 2);
      }
      yield;
    }
  })());
  return { foot: { x: edge.x, y: edge.y + 4 }, edge };
}

/** One of them runs up over the others and comes over the edge. */
function climb(s: Story, kind: string, foot: Point, edge: Point, high: number, time = 1.9): Actor {
  const { world: w } = s;
  const x = edge.x + w.rng.range(-0.8, 0.8);
  const a = w.spawn(kind, x, edge.y - 1.6, {});
  const mind = a.brain;
  a.brain = null;
  a.untouchable = true;
  const [ship, from] = [{ x: 0, y: 0 }, { x: foot.x + w.rng.range(-1.8, 1.8), y: foot.y + w.rng.range(-0.3, 1.4) }];
  a.riding = { ship, u: from.x, v: -from.y, high: 0 };
  s.meanwhile((function* (): Script {
    for (let k = 0; k < 1; k += TICK / time) {
      const seat = a.riding;
      if (!seat || !a.alive) return;
      seat.u = from.x + (x - from.x) * k;
      seat.v = -(from.y + (edge.y - 0.2 - from.y) * k);
      seat.high = high * Math.min(1, k * 1.04) + Math.abs(Math.sin(k * 19)) * 0.16;
      a.angle = NORTH;
      a.play('walk', 1.9);
      yield;
    }
    // One leap over the battlements
    for (let k = 0; k < 1; k += TICK / 0.34) {
      const seat = a.riding;
      if (!seat) return;
      seat.v = -(edge.y - 0.2 - 1.3 * k);
      seat.high = high + 0.5 + Math.sin(k * Math.PI) * 0.7 - 0.5 * k;
      yield;
    }
    a.riding = null;
    a.untouchable = false;
    a.put(a.x, edge.y - 1.5);
    w.lift(a);
    a.brain = mind;
    a.alert = true;
    if (w.rng.chance(D.bold)) a.lured = { to: w.hero, left: 24 };
  })());
  return a;
}

/** A ladder. Whoever is on it when it goes over does not come back. */
function* ladder(s: Story, edge: Point, high: number, load: Record<string, number | undefined>, share: number, foes: Actor[], count: (n: number) => void): Script {
  const { world: w } = s;
  count(1);
  const seat = { ship: { x: 0, y: 0 }, u: edge.x, v: -(edge.y + 0.35), high: 0 };
  const it = w.join('siege_ladder', '', 'folk', edge.x, edge.y, 99);
  it.ghost = true;
  it.riding = seat;
  // It swings up out of the crowd
  for (let k = 0; k < 1; k += TICK / 0.7) {
    seat.high = -3.4 * (1 - k * k);
    yield;
  }
  seat.high = 0;
  s.shake(2.4);
  w.emit({ type: 'dust', x: edge.x, y: edge.y });
  let down = false;
  const use = { x: edge.x, y: edge.y - 1.3, r: 1.7, label: 'use.ladder', hold: 0.7, act: () => void (down = true) };
  w.uses.push(use);
  const mark = { x: edge.x, y: edge.y - 1, kind: 'task' as const };
  w.marks.push(mark);
  const list = Object.entries(load).flatMap(([kind, n]) => Array.from({ length: Math.max(1, Math.round((n! * w.load) / share + 0.5)) }, () => kind));
  const mine: Actor[] = [];
  for (const kind of list) {
    if (down) break;
    const a = climb(s, kind, { x: edge.x, y: edge.y + 1.2 }, edge, high, 2.6);
    mine.push(a);
    foes.push(a);
    let next = 2.4;
    yield* s.until(() => down || (next -= TICK) < 0);
  }
  let rest = 7;
  yield* s.until(() => down || (rest -= TICK) < 0);
  w.uses = w.uses.filter((u) => u !== use);
  w.marks = w.marks.filter((m) => m !== mark);
  if (down) {
    s.shake(3);
    w.hero.learn(w, 12);
    w.emit({ type: 'words', text: t('siege.ladder'), x: edge.x, y: edge.y - 1, tone: 'gold' });
    for (const a of mine) if (a.alive && a.riding) {
      a.brain = null;
      s.meanwhile((function* (): Script {
        for (let k = 0; k < 1 && a.riding; k += TICK / 0.8) {
          a.riding.v -= TICK * 5;
          a.riding.high = Math.max(0, a.riding.high - TICK * (2 + k * 9));
          a.play('hurt');
          yield;
        }
        a.untouchable = false;
        w.kill(a);
        a.gone = true;
      })());
    }
  }
  for (let k = 0; k < 1; k += TICK / 0.8) {
    seat.v -= TICK * (down ? 4 : 0.4);
    seat.high = down ? -k * k * 4.6 : -k * 5;
    yield;
  }
  it.gone = true;
  count(-1);
}

/** Rory Kerr is nineteen. One of the armoured ones comes over the wall beside him. */
function* roryFalls(s: Story, rory: Actor, d: Actor, aila: Actor, foes: Actor[]): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  screen.film(true);
  w.scene = true;
  for (const a of foes) if (a.alive) w.kill(a);
  const at = { x: rory.x, y: rory.y };
  s.look({ x: at.x, y: at.y });
  rory.say('That\'s all? That\'s ALL of you?', 2.4);
  rory.angle = SOUTH;
  yield* s.wait(1.7);
  const a = w.join('burning_legion', '', 'folk', at.x + 1.1, at.y, 200);
  a.ghost = true;
  a.angle = Math.PI;
  a.riding = { ship: { x: 0, y: 0 }, u: at.x + 1.6, v: -(at.y + 2), high: 3 };
  for (let k = 0; k < 1; k += TICK / 0.42) {
    a.riding.u = at.x + 1.6 - 0.55 * k;
    a.riding.v = -(at.y + 2 - 1.95 * k);
    a.riding.high = 3 + (rory.z - 3) * k + Math.sin(k * Math.PI) * 1.3;
    yield;
  }
  a.riding = null;
  a.put(at.x + 1.05, at.y + 0.05);
  w.lift(a);
  a.play('attack', 0.8, true);
  yield* s.wait(0.22);
  s.shake(5);
  w.emit({ type: 'swing', actor: a, angle: Math.PI, dir: 1, reach: 1.9, heavy: true });
  for (let i = 0; i < 5; i++) w.emit({ type: 'spurt', x: at.x, y: at.y, z: 1, angle: Math.PI + i * 0.5 - 1, power: 1.4 });
  rory.gone = true;
  const low = s.call('rory_low', 'rory_low', 'folk', at.x + 0.5, at.y + 0.5, 60);
  const half = s.call('rory_up', 'rory_up', 'folk', at.x - 0.55, at.y - 0.1, 60);
  for (const x of [low, half]) {
    x.ghost = true;
    w.lift(x);
  }
  yield* s.wait(0.7);
  // Decimus does not say anything. He only hits it.
  d.brain = null;
  d.put(at.x + 2.2, at.y - 0.6);
  w.lift(d);
  d.angle = Math.PI;
  d.play('attack', 1, true);
  yield* s.wait(0.2);
  w.emit({ type: 'spurt', x: a.x, y: a.y, z: 1.2, angle: Math.PI, power: 1.2 });
  a.play('death', 1, true);
  a.say(undefined);
  yield* s.wait(0.9);
  a.gone = true;
  screen.music('flask');
  h.put(at.x - 1.7, at.y - 0.3);
  w.lift(h);
  h.angle = 0.2;
  aila.put(at.x + 0.3, at.y - 1.2);
  w.lift(aila);
  screen.zoom(0.8, 2);
  yield* s.wait(1.2);
  half.play('talk');
  yield* s.talk('night1_rory');
  w.scene = true;
  half.play('idle', 0.2);
  yield* s.wait(2.6);
  yield* s.talk('night1_after');
  screen.zoom(1, 1.2);
  screen.music('pass');
  s.look(null);
  party(s, [[1.4, -0.2], [-1.4, 0.2]]).ewan.angle = SOUTH;
  for (const c of [s.get('decimus'), s.get('ewan')]) w.lift(c);
  screen.film(false);
  w.scene = false;
  s.mark('night1b');
}
