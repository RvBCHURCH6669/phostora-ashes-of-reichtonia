import { TICK } from '../core/loop';
import { levels, tuning } from '../core/data';
import { settings, type Point } from '../core/settings';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Soldier } from '../entities/allies';
import { pour } from './clans';
import { inSight } from './follow';
import { muster } from './muster';
import { party } from './party';
import { Road, type Column } from './road';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;
const P = story.pass;
interface Step {
  /** The step begins when the head of the column is here. */
  at: number[];
  from?: string;
  spawn?: Record<string, number>;
  bold?: number;
  /** The column stands still: at most this many seconds, or until the fight is over. */
  halt?: number;
  lanes?: number;
  brute?: string;
  hint?: string;
  say?: string[];
  mark?: string;
}
const STEPS = P.steps as unknown as Step[];
/** Demons keep this far away from everybody in the column when they appear, and the player is told this long before. */
const { spawnDistance: AWAY, warning: WARNING } = tuning.convoy;

/**
 * Where the next demons may appear: never on or near the column or the hero, and never in plain sight. `want` is where
 * the story would like them to come from. If that is too close, the next best place is taken.
 */
export function origin(s: Story, road: Road, column: Column, want: 'rear' | 'side' | 'ahead'): Point & { from: string } {
  const { world: w } = s;
  const good = (p: Point): boolean => !w.map.blocks(p.x, p.y) && !column.near(p, AWAY) && Math.hypot(p.x - w.hero.x, p.y - w.hero.y) >= AWAY && !inSight(w, p);
  const here = road.near(w.hero).s;
  const behind = (): Point | null => {
    for (let d = Math.min(column.s - LONG, here) - AWAY; d > 1; d -= 1.5) if (good(road.at(d))) return road.at(d);
    return null;
  };
  const ahead = (): Point | null => {
    for (let d = Math.max(column.s, here) + AWAY; d < road.length - 14; d += 1.5) if (good(road.at(d))) return road.at(d);
    return null;
  };
  const side = (): Point | null => (P.gullies as number[][]).map(([x, y]) => ({ x: x!, y: y! })).filter(good).sort((a, b) => Math.hypot(a.x - w.hero.x, a.y - w.hero.y) - Math.hypot(b.x - w.hero.x, b.y - w.hero.y))[0] ?? null;
  const all = { rear: behind, side, ahead };
  // A hero who has fallen far behind does not keep the demons away from the wagons: then they come from the front
  const lag = column.s - LONG - here > 20;
  for (const from of lag ? (['ahead', 'side', 'rear'] as const) : [want, ...(['rear', 'side', 'ahead'] as const).filter((x) => x !== want)]) {
    const p = all[from]();
    if (p) return { x: p.x, y: p.y, from };
  }
  // Nothing is far enough away: the very beginning of the road
  return { ...road.at(1), from: 'rear' };
}
/** How long the column is, from the first to the last. */
const LONG = 17;
/** The horn first, and then they come. */
function* wave(s: Story, road: Road, column: Column, want: 'rear' | 'side' | 'ahead', spawn: Record<string, number | undefined>, bold: number, foes: Actor[]): Script {
  s.alarm(origin(s, road, column, want));
  yield* s.wait(WARNING);
  const p = origin(s, road, column, want);
  foes.push(...pour(s, [[p.x, p.y], [p.x + 0.9, p.y - 1], [p.x + 0.9, p.y + 1]], spawn, column.s - LONG - road.near(s.world.hero).s > 20 ? 0 : bold));
}

/** Puts people on top of the great wall whose front stands at `front`. */
export function onWall(a: Actor, front: number, x: number, back: number, angle: number, clip = 'idle'): Actor {
  a.riding = { ship: { x: 0, y: front }, u: x, v: back, high: P.high };
  a.brain = null;
  a.hunted = false;
  a.angle = angle;
  a.play(clip, 0.8);
  return a;
}

/** Chapter 7: up the pass with the whole Legion behind, to a wall that has never fallen. */
export function* pass(s: Story): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  h.unarmed = false;
  h.cap = 4;
  const road = new Road((P.road as number[][]).map(([x, y]) => ({ x: x!, y: y! })));
  const gate = { x: 28, y: 16 };
  const end = road.near(gate).s;
  const starts: Record<string, number> = { start: road.near({ x: 125.6, y: 44.8 }).s, middle: road.near({ x: 90, y: 42.6 }).s, wall: road.near({ x: 33, y: 29 }).s };
  const from = starts[s.place] ?? starts.start!;
  flags.survivors = Number(flags.survivors ?? 0);
  const { column, lucian } = muster(s, road, from, P.clans, P.shown);
  const p0 = road.at(from - 17.5, 0.4);
  h.put(p0.x, p0.y);
  h.angle = 0;
  const { decimus: d, ewan } = party(s, [[-0.6, 1.3], [-0.4, -1.3]]);

  // ---- The wall is manned
  const archers = Array.from({ length: { low: 6, medium: 9, high: 12 }[settings.quality] }, (_, i) => onWall(w.join(i % 3 ? 'highlander_bow' : 'highlander_a', '', 'folk', 0, 0, 200), gate.y, 9 + i * (38 / { low: 6, medium: 9, high: 12 }[settings.quality]) + (Math.abs(9 + i * 3 - 28) < 1 ? 1 : 0), 0.7, SOUTH));
  const fergus = onWall(s.call('fergus', 'fergus', 'folk', 0, 0, 300), gate.y, gate.x + 3.4, 0.8, SOUTH);
  s.meanwhile((function* (): Script {
    // They shoot at whatever comes near the gate
    while (true) {
      yield* s.wait(P.arrows.every);
      const foes = w.foes().filter((a) => a.alive && a.alert && a.y < 31 && a.x < 46);
      const a = foes.length ? w.rng.pick(foes) : null;
      if (!a) continue;
      const who = archers.filter((b) => b.kind === 'highlander_bow').sort((b, c) => Math.abs(b.x - a.x) - Math.abs(c.x - a.x))[0]!;
      who.play('attack', 1, true);
      const angle = Math.atan2(a.y - gate.y - 0.6, a.x - who.x);
      w.shots.push({ kind: 'arrow', element: 'blow', spell: null, x: who.x, y: gate.y + 0.7, px: who.x, py: gate.y + 0.7, vx: Math.cos(angle) * 20, vy: Math.sin(angle) * 20, left: 1, damage: P.arrows.damage, knock: 1.2, by: who, team: 'hero', blast: 0, big: false });
    }
  })());

  // ---- How the column is doing
  const people = Number(flags.survivors);
  const strong = 1 - Math.min(P.life.most, people * P.life.perSurvivor);
  const hard = P.life.hard[settings.difficulty];
  let life = 1;
  let lost = false;
  const bodies = (): Actor[] => [...column.wagons, ...column.walkers].map((m) => m.a).filter((a) => a.alive && !a.gone);
  s.meanwhile((function* (): Script {
    let on = 0;
    let turn = 0;
    let shout = 0;
    while (true) {
      column.tick(1e9, P.pace);
      // Through the gate, and out of the storm
      for (const list of [column.wagons, column.walkers]) for (let i = list.length - 1; i >= 0; i--) {
        const { a } = list[i]!;
        if (a.y < gate.y - 3.4 && Math.abs(a.x - gate.x) < 3) {
          a.gone = true;
          for (const b of w.actors) if (b.riding?.ship === a) b.gone = true;
          list.splice(i, 1);
        }
      }
      if (++turn % 6 === 0) {
        const all = bodies();
        on = w.foes().filter((f) => f.alert && !f.high && all.some((a) => Math.hypot(a.x - f.x, a.y - f.y) < P.life.reach)).length;
      }
      if (!w.scene && !lost) {
        life += (on ? -Math.min(P.life.many, on) * P.life.drain * strong * hard : P.life.heal) * TICK;
        life = Math.min(1, life);
        shout -= TICK;
        if (life < 0.45 && on > 1 && shout < 0) {
          shout = 12;
          ewan.say('They\'re on the wagons! Get them OFF!', 2.2);
        }
        if (life <= 0) {
          lost = true;
          screen.news(t('pass.lost'), t('pass.lost.line'));
          s.meanwhile((function* (): Script {
            yield* s.wait(1.6);
            w.warnings = [];
            h.hp = 0;
            while (h.alive) {
              w.strike(h, { amount: 1e5, x: h.x + 1, y: h.y, knock: 0, by: null });
              yield;
            }
          })());
        }
      }
      s.gauges = [{ id: 'column', label: t('gauge.column'), share: Math.max(0, life), tone: 'life' }];
      s.tally = people ? [{ label: t('tally.survivors'), n: people, tone: 'good' }] : [];
      const head = road.at(column.s - 8);
      const mark = w.marks.find((m) => m.kind === 'column');
      if (mark) [mark.x, mark.y] = [head.x, head.y];
      else w.marks.push({ x: head.x, y: head.y, kind: 'column' });
      yield;
    }
  })());

  // ---- Up the mountain
  const tail = (): number => column.s - LONG;
  const speakers: Record<string, Actor> = { decimus: d, ewan, lucian, fergus };
  const foes: Actor[] = [];
  const clear = (): boolean => !foes.some((a) => a.alive);
  /** Behind this barricade something is awake. */
  const block = P.brute.barricade.map(([x, y]) => {
    const a = w.join('barricade', '', 'folk', x!, y!, 999);
    a.brain = null;
    return a;
  });
  const broken = STEPS.find((x) => x.brute)!.at;
  if (from > road.near({ x: broken[0]!, y: broken[1]! }).s) for (const a of block) a.gone = true;

  if (s.place === 'start') {
    s.mark('start');
    s.look({ x: h.x - 6, y: h.y });
    yield* s.wait(0.6);
    screen.black(null);
    yield* s.wait(1.2);
    screen.news(t('area.pass'), t('area.pass.line'));
    yield* s.wait(1.4);
    s.look(null);
  } else {
    yield* s.wait(0.4);
    screen.black(null);
  }
  s.aim('goal.pass');
  for (const step of STEPS) {
    const at = road.near({ x: step.at[0]!, y: step.at[1]! }).s;
    if (at < from - 1) continue;
    yield* s.until(() => column.s >= at);
    if (step.mark) s.mark(step.mark);
    if (step.say) speakers[step.say[0]!]!.say(step.say[1]!, 2.8);
    if (step.hint) {
      const key = step.hint;
      screen.hint(key);
      s.meanwhile((function* (): Script {
        yield* s.wait(7);
        screen.hint(null);
      })());
    }
    if (step.halt) column.halted = true;
    if (step.brute) s.meanwhile(breaks(s, block, foes));
    if (step.spawn) s.meanwhile(wave(s, road, column, (step.from ?? 'rear') as 'rear', step.spawn, step.bold ?? 0.45, foes));
    if (step.lanes) s.meanwhile(stampede(s, road, column, () => Math.min(tail(), road.near(h).s), step.lanes, foes));
    if (step.halt) {
      let left = step.halt;
      yield* s.until(() => (left -= TICK) < 0 || (left < step.halt! - 6 && clear()));
      column.halted = false;
    }
  }

  // ---- The gate is open, and not everybody is through it
  if (s.place !== 'wall') s.mark('wall');
  s.aim('goal.gate.hold');
  screen.news(t('pass.hold'), t('pass.hold.line'));
  fergus.say('INSIDE! All of you! Mind the step!', 2.6);
  s.meanwhile((function* (): Script {
    for (const next of P.last) {
      yield* s.wait(next.wait);
      if (!column.wagons.length && !column.walkers.length) return;
      s.meanwhile(wave(s, road, column, 'rear', next.spawn, 0.5, foes));
      if (next.lanes) s.meanwhile(stampede(s, road, column, () => Math.min(tail(), road.near({ x: 34, y: 30 }).s, road.near(h).s), next.lanes, foes));
    }
  })());
  yield* s.until(() => column.s > end + 4 && !column.wagons.length && !column.walkers.some((m) => !(m.a.brain instanceof Soldier)));

  // ---- In
  s.aim('goal.gate');
  w.beacon = { x: gate.x, y: gate.y - 0.4 };
  ewan.say('That\'s everybody! {name}! IN!'.replace('{name}', h.who.name.split(' ')[0] ?? ''), 2.4);
  yield* s.until(() => Math.abs(h.x - gate.x) < 2.6 && h.y < gate.y + 0.8);
  w.beacon = null;
  w.scene = true;
  lost = true;
  s.aim('');
  s.gauges = [];
  w.marks = [];
  w.warnings = [];
  screen.film(true);
  for (const a of [d, ewan]) a.brain = null;
  s.meanwhile(s.lead(h, [{ x: gate.x, y: gate.y - 3.6 }], 4.4));
  for (const [a, x] of [[d, -1], [ewan, 1]] as const) s.meanwhile((function* (): Script {
    if (Math.hypot(a.x - gate.x, a.y - gate.y) > 5) a.put(gate.x + x, gate.y + 2.4);
    yield* s.lead(a, [{ x: gate.x + x * 0.6, y: gate.y - 3.6 }], 4.6);
  })());
  s.look({ x: gate.x, y: gate.y + 3.4 });
  // The last of them see it, and run
  for (const a of w.foes()) a.lured = { to: h, left: 9 };
  pour(s, P.lastFrom, P.rush as Record<string, number>, 1);
  yield* s.wait(1.5);
  h.hidden = false;
  fergus.say('SHUT IT!', 1.6);
  yield* s.wait(0.7);
  screen.doors('gate', true);
  s.shake(9);
  w.emit({ type: 'blast', x: gate.x, y: gate.y + 0.4, r: 2, big: true });
  for (const a of [h, d, ewan]) a.put(a.x, gate.y - 4);
  // Those on top know what that means, and stay where they are
  for (const a of archers) a.angle = SOUTH;
  s.look({ x: gate.x, y: gate.y + 0.6 });
  s.meanwhile((function* (): Script {
    while (true) {
      yield* s.wait(0.3);
      w.rng.pick(archers).play('attack', 1, true);
      const close = w.foes().filter((a) => a.y < gate.y + 7);
      if (close.length) w.strike(w.rng.pick(close), { amount: 90, x: gate.x, y: gate.y - 2, knock: 3, by: null, kind: 'blow' });
    }
  })());
  yield* s.wait(3.4);
  screen.black('');
  yield* s.wait(1.2);
  h.cap = 5;
  h.learn(w, Math.max(0, levels[4]! - h.xp));
  h.refill();
  screen.go('the_wall', 'start');
  yield* s.wait(99);
}

/** Red lanes on the road, and hounds that come from far down the road and run along them. */
function* stampede(s: Story, road: Road, column: Column, near: () => number, n: number, foes: Actor[]): Script {
  const { world: w } = s;
  const L = P.lane;
  s.alarm(origin(s, road, column, 'rear'));
  yield* s.wait(WARNING * 0.6);
  for (let i = 0; i < n; i++) {
    const p = road.at(Math.max(1, near() - L.back), n > 1 ? (i % 2 ? 1 : -1) * L.side : 0);
    const to = road.at(Math.max(2, near() + L.ahead), n > 1 ? (i % 2 ? 1 : -1) * L.side : 0);
    const angle = Math.atan2(to.y - p.y, to.x - p.x);
    const length = Math.hypot(to.x - p.x, to.y - p.y);
    // It starts out of sight, and is at the beginning of the lane when the lane has filled
    const den = origin(s, road, column, 'rear');
    const a = w.spawn('hellhound', den.x, den.y, { health: L.health });
    foes.push(a);
    a.alert = true;
    const mind = a.brain;
    a.brain = null;
    let landed = false;
    s.meanwhile((function* (): Script {
      let k = road.near(a).s;
      const end = road.near(p).s;
      const v = Math.max(L.speed * 0.7, (end - k) / L.windup);
      while (a.alive && !landed && k < end - 0.3) {
        k += v * TICK;
        const q = road.at(Math.min(end, k), n > 1 ? (i % 2 ? 1 : -1) * L.side : 0);
        a.angle = Math.atan2(q.y - a.y, q.x - a.x);
        const far = Math.hypot(q.x - a.x, q.y - a.y);
        a.wx = Math.cos(a.angle) * Math.min(v * 1.3, far * 10);
        a.wy = Math.sin(a.angle) * Math.min(v * 1.3, far * 10);
        a.play('walk', 2);
        yield;
      }
      if (!landed) {
        a.wx = a.wy = 0;
        a.angle = angle;
      }
    })());
    w.warn({
      shape: 'lane', x: p.x, y: p.y, angle, length, width: L.width, windup: L.windup, damage: L.damage, knock: 7, linger: 0.5,
      land: () => {
        landed = true;
        s.meanwhile((function* (): Script {
          for (let left = length / L.speed; left > 0 && a.alive; left -= TICK) {
            a.angle = angle;
            a.wx = Math.cos(angle) * L.speed;
            a.wy = Math.sin(angle) * L.speed;
            a.play('walk', 2);
            yield;
          }
          a.wx = a.wy = 0;
          a.brain = mind;
          a.lured = { to: w.hero, left: 20 };
        })());
      },
    });
    yield* s.wait(L.between);
  }
}

/** Three blows against a barricade. Then there is no barricade. */
function* breaks(s: Story, block: Actor[], foes: Actor[]): Script {
  const { world: w } = s;
  const B = P.brute;
  const [mx, my] = [block.reduce((n, a) => n + a.x, 0) / block.length, block.reduce((n, a) => n + a.y, 0) / block.length];
  s.alarm({ x: mx, y: my });
  for (let i = 0; i < 3; i++) {
    s.shake(3 + i * 2);
    // Far up the road something wants to get out. The player sees it, unless they are in the middle of a fight.
    if (i === 1 && w.calm > 1) s.look({ x: mx, y: my + 2 });
    w.emit({ type: 'words', text: ['THUD!', 'THUD!', 'CRACK!'][i]!, x: mx, y: my, tone: 'white' });
    yield* s.wait(1);
  }
  s.meanwhile((function* (): Script {
    yield* s.wait(1.1);
    s.look(null);
  })());
  for (const a of block) a.gone = true;
  w.emit({ type: 'blast', x: mx, y: my, r: 2.4, big: true });
  s.shake(9);
  const brute = w.spawn('pit_brute', mx, my - 1.4, { health: B.health });
  brute.alert = true;
  brute.lured = { to: w.hero, left: 12 };
  foes.push(brute, ...pour(s, [[mx, my - 3], [mx, my - 5]], B.with as Record<string, number>, 0.4));
}
