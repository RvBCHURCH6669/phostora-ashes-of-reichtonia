import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import type { City } from '../world/city';
import { party } from './party';
import { arrows, bar, morning, onward, retreat, send, Siege, sign, wounded } from './siege';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const N = D.night10;
const pt = (p: readonly number[]): Point => ({ x: p[0]!, y: p[1]! });

/** Night 10, the dead return. First what they throw over the wall. Then everything else. */
export function* nightTen(s: Story, _city: City): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  const fight = s.place === 'night10b';
  screen.sky(0.9);
  w.wallTop = false;
  w.quietPlace = false;
  h.team = 'hero';
  h.riding = null;
  h.put(120.8, 210.4);
  h.z = 0;
  h.angle = SOUTH;
  const { decimus: d, ewan } = party(s, [[-1.6, 0.4], [1.8, 0.2]]);
  const g = new Siege(s, { ...N.watch, posts: N.posts.map(pt), face: SOUTH, reserve: { x: 120, y: 196 } }, Number(flags.supplies ?? 0));
  const aila = s.call('aila', 'captain_aila', 'folk', 117, 208.6, 400);
  aila.angle = SOUTH;
  s.mark(fight ? 'night10b' : 'night10');
  if (!fight) yield* theyComeBack(s, g, d, ewan);
  else {
    screen.black(null);
    screen.film(false);
    w.scene = false;
  }

  // ---- Fire over the wall, and something at the gate
  flags.supplies = 0;
  screen.music('pass');
  aila.say('CATAPULTS! Off the red! OFF THE RED!', 3);
  s.meanwhile(g.run());
  s.aim('goal.night10');
  const strong = { now: 1 };
  const fires: { x: number; y: number; use: object; left: number }[] = [];
  s.meanwhile(rain(s, g, fires));
  s.meanwhile(arrows(s, g, { x: 111, y: 206 }, { x: 129.4, y: 211 }, 20));
  s.meanwhile(wounded(s, g, [{ x: 131, y: 214 }, { x: 108.6, y: 213.4 }, { x: 124, y: 215 }], { x: 120, y: 199 }, 32));
  s.meanwhile(bar(s, g, { x: 120, y: 216.6 }, strong));
  const holders = [-1.1, 1.1, 0].map((dx) => {
    const a = w.join('highlander_a', '', 'folk', 120 + dx, 217.4 + (dx ? 0 : 0.5), 90);
    a.angle = SOUTH;
    return a;
  });
  const gate = (): void => void (s.gauges = [...s.gauges.filter((q) => q.id !== 'gate'), { id: 'gate', label: t('gauge.gate'), share: Math.max(0, strong.now), tone: 'life' }]);
  let clock = N.gate.seconds;
  let next = 0;
  let wave = 0;
  s.meanwhile((function* (): Script {
    // Whoever gets over the wall comes down the stairs
    for (const x of N.waves) {
      yield* s.wait(x.wait);
      if (g.over) return;
      wave++;
      yield* send(s, N.stairs.map(pt), x.spawn, 0.9);
    }
  })());
  yield* s.until(() => {
    clock -= TICK;
    if ((next -= TICK) < 0) {
      next = N.gate.every;
      strong.now -= N.gate.blow;
      s.shake(3.4);
      w.emit({ type: 'dust', x: 120, y: 218 });
      for (const a of holders) a.kx += 0.6;
    }
    gate();
    return strong.now <= 0 || clock < 0 || g.spent;
  });
  strong.now = 0;
  gate();

  // ---- The gate
  s.shake(8);
  for (const x of [118.6, 120, 121.4]) w.emit({ type: 'blast', x, y: 218.6, r: 2, big: true });
  for (const a of holders) {
    a.hunted = true;
    w.kill(a);
  }
  aila.say('THE GATE! Something big! SOMETHING BIG!', 3.2);
  s.gauges = s.gauges.filter((q) => q.id !== 'gate');
  const brute = w.spawn('pit_brute', 120, 219, { health: N.brute });
  brute.alert = true;
  brute.lured = { to: h, left: 12 };
  s.aim('goal.brute');
  w.marks.push({ x: 120, y: 219, kind: 'house' });
  s.meanwhile(send(s, [{ x: 119, y: 219.4 }, { x: 121, y: 219.4 }], N.after, 0.8));
  let left = 95;
  yield* s.until(() => !brute.alive || (left -= TICK) < 0 || g.spent);
  if (!brute.alive) {
    screen.news(t('siege.brute'), t('siege.brute.line'));
    w.hero.learn(w, 60);
    yield* s.wait(2.2);
  }
  void wave;
  // Half the yard burns. It is time.
  for (const [x, y] of [[111, 210], [130, 208], [125, 214], [114, 215]] as const) w.emit({ type: 'blast', x, y, r: 2, big: true });
  yield* retreat(s, g, { way: [{ x: 120, y: 203 }, { x: 120, y: 194 }, { x: 120, y: 184 }], gate: { x: 120, y: 200.6 }, through: { x: 120, y: 189 }, from: [{ x: 119, y: 218 }, { x: 121, y: 218 }, { x: 131, y: 215 }, { x: 109, y: 215 }], spawn: N.cover, say: [aila, 'It\'s burning! Leave it! BACK TO THE MIDDLE WALL!'] });
  yield* morning(s, g, 'night10.over', N.coins);
  yield* onward(s, 'day20', 10);
}

/** They come back over the wall in their own plaids, two by two, on spears. Ewan knows them. */
function* theyComeBack(s: Story, g: Siege, d: Actor, ewan: Actor): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  screen.music('silence');
  screen.film(true);
  w.scene = true;
  s.look({ x: 120, y: 211 });
  yield* s.wait(0.5);
  screen.black(null);
  screen.news(t('siege.night', { n: 10 }), t('night10.line'));
  yield* s.wait(3.6);
  d.say('It\'s too quiet. I hate it when it\'s...', 1.8);
  yield* s.wait(2);
  const spots: Point[] = N.dead.map(pt);
  const bodies: Actor[] = [];
  const drop = function* (i: number): Script {
    const at = spots[i]!;
    const from = { x: at.x + w.rng.range(-5, 5), y: 243 };
    w.emit({ type: 'toss', x: from.x, y: from.y, z: 12, tx: at.x, ty: at.y, tz: 0.2, time: 1.5, what: `pinned_${i % 3}` });
    yield* s.wait(1.5);
    s.shake(3.4);
    w.emit({ type: 'stomp', x: at.x, y: at.y, r: 1.4 });
    for (let k = 0; k < 4; k++) w.emit({ type: 'spurt', x: at.x, y: at.y, z: 0.3, angle: k * 1.6, power: 0.8 });
    const a = w.join(`pinned_${i % 3}`, '', 'folk', at.x, at.y, 60);
    a.ghost = true;
    a.brain = null;
    bodies.push(a);
  };
  for (let i = 0; i < spots.length; i++) {
    s.meanwhile(drop(i));
    yield* s.wait([1.9, 1.1, 0.5, 0.4, 0.3, 0.2][i] ?? 0.2);
  }
  yield* s.wait(2.6);
  for (const p of g.line) p.a.angle = Math.atan2(spots[0]!.y - p.a.y, spots[0]!.x - p.a.x);
  // ---- He goes to the first one, and kneels down
  ewan.brain = null;
  const first = bodies[0]!;
  s.look({ x: first.x, y: first.y - 0.5 });
  screen.zoom(0.8, 2.4);
  yield* s.lead(ewan, [{ x: first.x + 0.9, y: first.y + 0.3 }], 2.2);
  ewan.angle = Math.PI;
  yield* s.wait(1.4);
  h.put(first.x + 2.6, first.y + 0.9);
  h.angle = Math.PI;
  yield* s.talk('night10_ewan');
  screen.zoom(1, 1.6);
  s.look(null);
  screen.film(false);
  w.scene = false;
  s.mark('night10');

  // ---- One at a time
  const row = (i: number): Point => ({ x: N.row[0]! + i * 1.9, y: N.row[1]! });
  const helps = flags.carried_dead === 1;
  s.aim(helps ? 'goal.carry' : 'goal.guard');
  let laid = 0;
  const taken = new Set<Actor>();
  const words = [...N.names];
  const lay = (a: Actor): void => {
    const to = row(laid++);
    a.riding = null;
    a.put(to.x, to.y);
    a.z = 0;
    const line = words.shift();
    if (line) ewan.say(line, 3.6);
    s.tally = [{ label: t('tally.home', { of: bodies.length }), n: laid, tone: 'good' }];
  };
  const carried = (a: Actor, by: Actor): void => {
    a.riding = { ship: by, u: 0, v: 0.1, high: 1.05 };
  };
  s.meanwhile((function* (): Script {
    while (laid + 0 < bodies.length) {
      const a = bodies.filter((b) => !taken.has(b)).sort((p, q) => Math.hypot(p.x - ewan.x, p.y - ewan.y) - Math.hypot(q.x - ewan.x, q.y - ewan.y))[0];
      if (!a) return;
      taken.add(a);
      yield* s.lead(ewan, [{ x: a.x + 0.6, y: a.y + 0.2 }], 3);
      yield* s.wait(0.9);
      carried(a, ewan);
      yield* s.lead(ewan, [{ x: row(laid).x, y: row(laid).y + 1 }], 2.1);
      lay(a);
      yield* s.wait(1.5);
    }
  })());
  if (helps) while (bodies.some((b) => !taken.has(b))) {
    const free = bodies.filter((b) => !taken.has(b));
    const uses = free.map((b) => ({ x: b.x, y: b.y, r: 1.7, label: 'use.carry', act: (): void => {
      if (taken.has(b) || mine) return;
      taken.add(b);
      mine = b;
    } }));
    let mine: Actor | null = null;
    w.uses.push(...uses);
    const marks = free.map((b) => sign(s, b.x, b.y));
    yield* s.until(() => {
      // What Ewan has picked up is his
      free.forEach((b, i) => {
        if (!taken.has(b)) return;
        w.uses = w.uses.filter((u) => u !== uses[i]);
        marks[i]!.gone();
      });
      return !!mine || bodies.every((b) => taken.has(b));
    });
    w.uses = w.uses.filter((u) => !uses.includes(u as (typeof uses)[number]));
    for (const m of marks) m.gone();
    const a = mine as Actor | null;
    if (!a) break;
    h.load = 'dead';
    carried(a, h);
    const goal = { x: N.row[0]! + 4, y: N.row[1]! + 1 };
    w.beacon = goal;
    yield* s.until(() => Math.hypot(h.x - goal.x, h.y - goal.y) < 2.2);
    w.beacon = null;
    h.load = '';
    lay(a);
  }
  yield* s.until(() => laid >= bodies.length);
  s.tally = [];
  yield* s.wait(2);
  s.aim('');
  screen.film(true);
  w.scene = true;
  const end = row(2);
  s.look({ x: end.x + 1, y: end.y });
  yield* s.lead(ewan, [{ x: end.x + 1, y: end.y + 1.6 }], 2);
  ewan.angle = NORTH;
  yield* s.wait(1.6);
  yield* s.talk('night10_after');
  s.look(null);
  party(s, [[-1.4, 0.6], [1.4, 0.6]]);
  screen.film(false);
  w.scene = false;
  s.mark('night10b');
}

/** Burning pitch from beyond the wall. The red circle comes first. What lands goes on burning until somebody puts it out. */
function* rain(s: Story, g: Siege, fires: { x: number; y: number; use: object; left: number }[]): Script {
  const { world: w } = s;
  const h = w.hero;
  s.meanwhile((function* (): Script {
    while (true) {
      // Nobody has time for the wall while the yard burns
      if (fires.length && !g.over) g.lose((fires.length * N.fire.wear * TICK) / 60);
      yield;
    }
  })());
  while (!g.over) {
    yield* s.wait(w.rng.range(N.fire.every[0]!, N.fire.every[1]!));
    if (g.over) return;
    const near = w.rng.chance(0.45);
    const at = { x: near ? h.x + w.rng.range(-1.6, 1.6) : 120 + w.rng.range(-15, 15), y: near ? h.y + w.rng.range(-1.2, 1.2) : w.rng.range(203, 216) };
    if (w.map.blocks(at.x, at.y)) continue;
    const time = N.fire.warning;
    const seed = w.rng.int(0, 9999);
    w.emit({ type: 'toss', x: at.x + w.rng.range(-4, 4), y: 246, z: 9, tx: at.x, ty: at.y, tz: 0.2, time, what: 'fire' });
    w.warn({ shape: 'circle', x: at.x, y: at.y, r: N.fire.radius, windup: time, damage: N.fire.damage, knock: 5, element: 'fire', land: () => {
      w.emit({ type: 'blast', x: at.x, y: at.y, r: N.fire.radius, big: true });
      s.shake(2.6);
      const patch = { kind: 'patch' as const, x: at.x, y: at.y, r: N.fire.radius * 0.7, left: 5, damage: N.fire.burn, next: 0.4, seed };
      w.hazards.push(patch);
      if (fires.length >= 4 || g.over) return;
      // This one has caught something
      patch.left = 60;
      const use = { x: at.x, y: at.y, r: 2.5, label: 'use.douse', hold: 1.1, act: () => {
        fire.left = -1;
        patch.left = 0;
        g.help(N.fire.helps);
      } };
      const fire = { x: at.x, y: at.y, use, left: 60 };
      w.uses.push(use);
      fires.push(fire);
      s.meanwhile((function* (): Script {
        yield* s.until(() => (fire.left -= TICK) < 0 || g.over);
        patch.left = Math.min(patch.left, 1);
        fires.splice(fires.indexOf(fire), 1);
        w.uses = w.uses.filter((u) => u !== use);
      })());
    } });
  }
}
