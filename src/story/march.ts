import { levels, tuning } from '../core/data';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import type { MapData } from '../world/map';
import { doorstep } from '../world/village';
import { fighter, pour } from './clans';
import { inSight } from './follow';
import { muster } from './muster';
import { party } from './party';
import { drop } from './people';
import { Road, type Column } from './road';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;
const M = story.march;
const P = tuning.pursuit;
/** From this close the prompt with the right button shows. */
const REACH = 2.8;

/** One place by the road where somebody needs help. All of them are in data/story.json. */
export interface Stop {
  id: string;
  /** The `id` of a house on the map, or a place on it. */
  at: string | number[];
  /** What has to be done there: see `stop()` below. */
  kind: string;
  /** Only a few people: there is no sign over it from afar. */
  small?: boolean;
  people: number;
  who: string[];
  pet?: string;
  foes?: Record<string, number | undefined>;
  spots?: number[][];
  cries?: string[];
  call: string[];
  defend?: (string | number)[][];
  folk?: (string | number)[][];
}
const STOPS = (M.stops as unknown as Stop[]).filter((v) => tuning.march.stops.includes(v.id));
/** Where on the map a stop is: in front of its door. */
export const placeOf = (map: MapData, v: Stop): Point => (typeof v.at === 'string' ? doorstep(map, v.at) : { x: v.at[0]!, y: v.at[1]! });

interface Trek {
  column: Column;
  road: Road;
  /** Adds people from a stop to the column. */
  join(v: Stop, from: Point): void;
  /** Somebody at `at` needs help: a sign over the door, an arrow, and what to do. With `fight` they are outside, in the middle of it. */
  plea(v: Stop, at: Point, fight?: boolean): void;
  /** Saved, or left behind. */
  hush(v: Stop): void;
}

/** Chapter 6: two days through burnt country, with the hunt behind and people to save on both sides of a winding road. */
export function* march(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const { flags } = s;
  h.unarmed = false;
  h.cap = 4;
  const road = new Road((w.map.data.grow!.roads[0]!.points as [number, number][]).map(([x, y]) => ({ x, y })));
  const stages = Object.entries(M.stages as Record<string, number[]>).map(([id, [x, y]]) => ({ id, s: Math.max(9, road.near({ x: x!, y: y! }).s) }));
  const from = stages.find((q) => q.id === s.place)?.s ?? 9;
  const p0 = road.at(from + 2.5, 0.6);
  h.put(p0.x, p0.y);
  h.angle = p0.angle;
  const { decimus: d, ewan } = party(s, [[1.4, 1], [1.2, -1]]);
  flags.survivors = Number(flags.survivors ?? 0);
  flags.potions = h.potions;

  // ---- The column
  const { column, enrol, follow } = muster(s, road, from - 3, M.clans, M.shown);
  // Whoever is found in one of the other houses walks with the column as well, and gives it a little courage
  s.freed = (people, at) => {
    flags.survivors = Number(flags.survivors) + people.length;
    flags.rescued = Number(flags.rescued ?? 0) + people.length;
    pursuit = Math.max(0, pursuit - P.perRescue * 0.6);
    people.forEach((m, i) => enrol(m.who, { x: at.x + (i % 3) * 0.7 - 0.7, y: at.y + 0.6 }));
    screen.news(t(people.length === 1 ? 'march.joined.one' : 'march.joined', { n: people.length }), t('march.joined.line'));
  };
  const places = new Map(STOPS.map((v) => [v.id, placeOf(w.map.data, v)]));
  const trek: Trek = {
    column, road,
    join: (v, at) => {
      flags[v.id] = 1;
      flags.survivors = Number(flags.survivors) + v.people;
      const cost = help?.id === v.id ? Math.round((pursuit - help.pursuit) * 100) : 0;
      // Every door that opens gives the whole column new courage, and longer legs
      pursuit = Math.max(0, pursuit - P.perRescue);
      trek.hush(v);
      v.who.forEach((who, i) => enrol(who, { x: at.x + (i % 3) * 0.7 - 0.7, y: at.y + 0.6 + Math.floor(i / 3) * 0.6 }));
      if (v.pet) follow(v.pet, at);
      screen.news(t(v.people === 1 ? 'march.joined.one' : 'march.joined', { n: v.people }), t(cost > 0 ? 'march.joined.cost' : 'march.joined.line', { p: cost }));
      s.meanwhile((function* (): Script {
        yield* s.wait(0.2);
        s.mark(s.place);
      })());
    },
    plea: (v, at, fight = false) => {
      help = { id: v.id, at, pursuit, fight };
      const q = places.get(v.id)!;
      w.marks = w.marks.filter((m) => Math.hypot(m.x - q.x, m.y - q.y) > 3);
      w.marks.push({ x: at.x, y: at.y, kind: 'rescue' });
      goal();
      if (flags.taughtRescue || fight) return;
      // The first time in words
      flags.taughtRescue = true;
      screen.hint('rescue');
      s.meanwhile((function* (): Script {
        let left = 9;
        yield* s.until(() => (left -= TICK) < 0);
        screen.hint(null);
      })());
    },
    hush: (v) => {
      const q = places.get(v.id)!;
      const mine = help?.id === v.id ? help.at : q;
      w.marks = w.marks.filter((m) => Math.hypot(m.x - q.x, m.y - q.y) > 3 && Math.hypot(m.x - mine.x, m.y - mine.y) > 1);
      if (help?.id === v.id) {
        help = null;
        screen.hint(null);
      }
      goal();
    },
  };

  // ---- The hunt
  let pursuit = s.place === 'start' && flags.pursuit === undefined ? P.start : Number(flags.pursuit ?? P.start * 100) / 100;
  let help = null as { id: string; at: Point; pursuit: number; fight: boolean } | null;
  let best = road.near(h).s;
  let chasing = false;
  let ambush = false;
  const haste = P.difficulty[settings.difficulty];
  const goal = (): void => {
    if (!chasing) s.aim(ambush ? 'goal.river' : help ? (help.fight ? 'goal.survivors.fight' : 'goal.survivors') : 'goal.march');
  };
  s.meanwhile((function* (): Script {
    let idle = 0;
    while (true) {
      const n = road.near(h);
      const away = n.off > 6;
      column.tick(away ? column.s : n.s - M.behind, M.pace);
      s.tally = [{ label: t('tally.survivors'), n: Number(flags.survivors), tone: 'good' }];
      s.gauges = [{ id: 'pursuit', label: t('gauge.pursuit'), share: pursuit, tone: 'hunt' }];
      if (!w.scene && !chasing && !column.halted) {
        const on = n.s - best;
        if (!away && on > 0) {
          best = n.s;
          pursuit -= on * P.perMetre;
          idle = Math.max(0, idle - TICK * 3);
        } else idle += TICK;
        pursuit += (P.always + (away || on <= 0 ? P.standing : 0)) * haste * TICK;
        pursuit = Math.max(0, pursuit);
        if (pursuit >= 1) s.meanwhile(chase());
      }
      // Lost? The arrow points down the road.
      const lost = idle > 9 && !away && !w.scene && w.calm > 3;
      const call = help && !w.scene && !chasing && !s.near(help.at.x, help.at.y, REACH + 0.6) ? help.at : null;
      w.beacon = call ?? (lost ? road.at(Math.min(road.length - 4, n.s + 20)) : null);
      flags.potions = h.potions;
      flags.pursuit = Math.round(pursuit * 100);
      yield;
    }
  })());
  /** The place behind the column where the hunt comes from. On a bend it goes back further, until nobody of the column is close. */
  const behind = (): Point => {
    let back = Math.min(column.s - 16, road.near(h).s) - tuning.convoy.spawnDistance;
    while (back > 1 && (column.near(road.at(back), tuning.convoy.spawnDistance) || Math.hypot(road.at(back).x - h.x, road.at(back).y - h.y) < tuning.convoy.spawnDistance)) back -= 1;
    return road.at(Math.max(1, back));
  };
  function* chase(): Script {
    chasing = true;
    pursuit = 1;
    column.halted = true;
    s.aim('goal.chase');
    screen.news(t('march.chase'), t('march.chase.line'));
    s.shake(3);
    const p = behind();
    s.alarm(p);
    const pack = pour(s, [[p.x, p.y], [p.x + 1.5, p.y - 3], [p.x + 1.5, p.y + 3]], M.chase, 0.35);
    d.say(w.rng.pick(['Behind us! They are HERE!', 'They\'ve found us! Turn around!', 'Shields to the back! NOW!']), 2.4);
    yield* s.until(() => !pack.some((a) => a.alive));
    pursuit = P.afterChase;
    column.halted = false;
    chasing = false;
    screen.news(t('march.away'), t('march.away.line'));
    goal();
  }

  // ---- The stops, as long as the column has not passed them
  for (const v of STOPS) {
    const q = places.get(v.id)!;
    if (flags[v.id] || road.near(q).s <= from - 6) continue;
    if (!v.small) w.marks.push({ x: q.x, y: q.y + 1.6, kind: 'village' });
    s.meanwhile(stop(s, v, q, trek, [d, ewan]));
  }
  if (from < 40) s.meanwhile(pack(s, d));

  if (s.place === 'start' && !flags.begun) {
    flags.begun = true;
    s.mark('start');
    s.look({ x: h.x - 5, y: h.y });
    yield* s.wait(0.7);
    screen.black(null);
    yield* s.wait(1.4);
    screen.news(t('area.march'), t('area.march.line'));
    yield* s.talk('march_first');
    s.look(null);
    screen.hint('pursuit');
    s.meanwhile((function* (): Script {
      let left = 10;
      yield* s.until(() => (left -= TICK) < 0);
      screen.hint(null);
    })());
  } else {
    yield* s.wait(0.4);
    screen.black(null);
  }
  goal();

  // ---- The next places to get up again, one after the other
  s.meanwhile((function* (): Script {
    const words: Record<string, [Actor, string]> = {
      kornau: [d, 'That\'s Kornau. I bought a horse there once. It was blind.'],
      middle: [ewan, 'Over the river! Keep them rolling!'],
      hills: [ewan, 'Look, the mountains. The white ones. Home is on the other side.'],
    };
    for (const q of stages) {
      if (q.id === 'start' || q.id === 'foot' || q.s <= from + 1) continue;
      yield* s.until(() => road.near(h).s > q.s && road.near(h).off < 12 && !chasing && !ambush && !w.scene);
      s.mark(q.id);
      const line = words[q.id];
      if (line) line[0].say(line[1], 3.4);
    }
  })());

  // ---- The bridge
  const R = M.river;
  const bridge = { x: R.at[0]!, y: R.at[1]! };
  if (road.near(bridge).s > from + 4) {
    yield* s.until(() => Math.hypot(h.x - bridge.x, h.y - bridge.y) < R.r || road.near(h).s > road.near(bridge).s + 4);
    if (h.x > 96) {
      ambush = true;
      column.halted = true;
      goal();
      s.shake(4);
      ewan.say('The bridge! They\'re on the BRIDGE!', 2.4);
      const foes = pour(s, R.from, R.foes, 0.4);
      yield* s.until(() => !foes.some((a) => a.alive));
      ambush = false;
      column.halted = false;
      goal();
    }
  }

  // ---- On to the mountain
  if (s.place !== 'foot') {
    yield* s.until(() => h.x < 13 && road.near(h).off < 8 && !chasing);
    s.place = 'foot';
  }
  w.scene = true;
  column.halted = false;
  w.beacon = null;
  s.quiet();
  s.aim('');
  screen.film(true);
  // Whoever took the short way waits here for the others. They are already on the last hill
  const end = road.near(h).s - M.behind;
  let back = end - 8;
  while (back > column.s && inSight(w, road.at(back))) back -= 1;
  if (back > column.s) column.jump(back);
  let patience = 8;
  s.look({ x: 11, y: 54 });
  yield* s.until(() => column.s > end - 1.5 || (patience -= TICK) < 0);
  screen.film(false);
  yield* s.talk('march_end');
  w.scene = true;
  h.cap = 0;
  h.learn(w, Math.max(0, levels[3]! - h.xp));
  h.refill();
  yield* s.wait(1.6);
  screen.black('');
  yield* s.wait(1.2);
  s.gauges = [];
  delete flags.pursuit;
  delete flags.begun;
  screen.go('pass', 'start');
  yield* s.wait(99);
}

/**
 * One stop: what is wrong there, and who comes along when it is put right.
 * door: demons outside a door, people behind it. barn: the same, and the roof is coming down. well: only a way out is missing.
 * quiet: they do not even know. knock: they do not trust anybody, and the noise calls the hounds. fight: they hold out in the open.
 * hidden: they watch from behind something.
 */
function* stop(s: Story, v: Stop, door: Point, trek: Trek, [d, ewan]: [Actor, Actor]): Script {
  const { world: w } = s;
  const h = w.hero;
  const mine = trek.road.near(door).s;
  const near = (r: number): boolean => Math.hypot(h.x - door.x, h.y - door.y) < r;
  const passed = (): boolean => !near(26) && trek.road.near(h).s > mine + 34;
  const turn = trek.road.at(mine);
  // Smoke over the trees, and somebody notices
  yield* s.until(() => Math.hypot(h.x - turn.x, h.y - turn.y) < 13 || near(18) || passed());
  if (passed()) return trek.hush(v);
  if (!w.scene) (v.call[0] === 'ewan' ? ewan : d).say(v.call[1]!, 3.8);
  yield* s.until(() => near(v.small ? 14 : 22) || passed());
  if (passed()) return trek.hush(v);

  const foes: Actor[] = [];
  if (v.foes && v.kind !== 'knock') for (const a of pour(s, v.spots!.map(([x, y]) => [door.x + x!, door.y + y!]), Object.fromEntries(Object.entries(v.foes).map(([k, n]) => [k, Math.round((n ?? 0) * tuning.march.foes)])))) {
    a.alert = false;
    foes.push(a);
  }
  const clear = (): boolean => !foes.some((a) => a.alive);
  if (v.cries) s.meanwhile((function* (): Script {
    let next = 1;
    while (!s.flags[v.id] && !passed()) {
      if ((next -= TICK) < 0 && near(15) && !w.scene) {
        next = 2.7;
        w.emit({ type: 'words', text: w.rng.pick(v.cries!), x: door.x, y: door.y - 1.2, tone: 'white' });
      }
      yield;
    }
  })());
  /** The sign hangs over this door from here on. Returns once somebody went in, or false when the column has moved on without them. */
  const enter = function* (each?: () => void): Generator<void, boolean, void> {
    trek.plea(v, door);
    let open = false;
    const use = { x: door.x, y: door.y, r: REACH, label: v.kind === 'well' ? 'use.pull' : 'use.rescue', act: () => {
      if (clear()) open = true;
      else w.emit({ type: 'note', key: 'note.demonsFirst' });
    } };
    w.uses.push(use);
    while (!open && !passed()) {
      each?.();
      yield;
    }
    w.uses = w.uses.filter((u) => u !== use);
    if (!open) trek.hush(v);
    return open;
  };
  /** They come out one after the other. */
  const out = function* (at: Point, talk: string): Script {
    w.scene = true;
    s.look({ x: at.x, y: at.y + 1 });
    const n = v.who.length;
    const people = v.who.map((who, i) => {
      const a = w.join(who, '', 'folk', at.x, at.y, 40);
      a.brain = null;
      s.meanwhile((function* (): Script {
        a.hidden = true;
        yield* s.wait(i * 0.3);
        a.hidden = false;
        yield* s.lead(a, [{ x: at.x + (i - (n - 1) / 2) * 0.95, y: at.y + 1.2 + (i % 2) * 0.7 }], 2.4);
        a.angle = SOUTH;
      })());
      return a;
    });
    yield* s.wait(n > 2 ? 2 : 1.2);
    yield* s.talk(talk);
    for (const a of people) a.gone = true;
    trek.join(v, { x: at.x, y: at.y + 0.8 });
    s.look(null);
    w.scene = false;
  };

  if (v.kind === 'door' || v.kind === 'quiet') {
    if (yield* enter()) yield* out(door, v.id);
    return;
  }
  if (v.kind === 'well') {
    const dog = w.join(v.pet!, '', 'folk', door.x + 1.3, door.y + 0.4, 40);
    dog.brain = null;
    dog.angle = Math.PI;
    if (yield* enter()) {
      yield* out({ x: door.x, y: door.y + 0.3 }, v.id);
      dog.gone = true;
    }
    return;
  }
  if (v.kind === 'barn') {
    let next = 2;
    const open = yield* enter(() => {
      // The roof will not wait for anybody
      if ((next -= TICK) < 0 && near(7) && !w.scene) {
        next = w.rng.range(1.6, 2.8);
        drop(w, door.x + w.rng.range(-3.4, 3.4), door.y + w.rng.range(0.9, 3.4), false, 1.2);
      }
    });
    if (!open) return;
    s.shake(5);
    w.warnings = [];
    w.emit({ type: 'blast', x: door.x, y: door.y, r: 1.6, big: false });
    return yield* out({ x: door.x, y: door.y + 0.6 }, v.id);
  }
  if (v.kind === 'knock') {
    if (!(yield* enter())) return;
    yield* s.talk(`${v.id}_knock`);
    yield* out(door, v.id);
    yield* s.wait(1.2);
    ewan.say('Hounds! They smelled us!', 2);
    pour(s, v.spots!.map(([x, y]) => [door.x + x!, door.y + y!]), v.foes!, 0.7);
    return;
  }
  if (v.kind === 'hidden') {
    const men = v.who.map((who, i) => {
      const a = w.join(who, '', 'folk', door.x + i * 0.9, door.y - 0.8 - i * 0.2, 60);
      a.brain = null;
      a.angle = SOUTH;
      return a;
    });
    trek.plea(v, door);
    yield* s.until(() => (near(3.4) && w.calm > 1) || passed());
    if (passed()) return trek.hush(v);
    w.scene = true;
    for (const [i, a] of men.entries()) s.meanwhile(s.lead(a, [{ x: door.x + i * 1.1 - 0.4, y: door.y + 0.7 }], 2));
    yield* s.wait(0.9);
    yield* s.talk(v.id);
    for (const a of men) a.gone = true;
    trek.join(v, door);
    w.scene = false;
    return;
  }

  // ---- They fight in the open, and have held out for a long time. They hold out a little longer
  trek.plea(v, door, true);
  const men = (v.defend ?? []).map(([who, x, y]) => {
    const a = fighter(w, String(who), door.x + Number(x), door.y + Number(y), SOUTH, 3);
    a.armour = 0.4;
    if (who === 'old_legionary') a.maxHp = a.hp = 260;
    return a;
  });
  const folk = (v.folk ?? []).map(([who, x, y]) => {
    const a = w.join(String(who), '', 'folk', door.x + Number(x), door.y + Number(y), 40);
    const b = new Bystander({ x: a.x, y: a.y }, SOUTH);
    b.afraid = true;
    a.brain = b;
    return a;
  });
  while (!clear() && !passed()) {
    for (const a of men) if (a.alive) a.hp = Math.max(a.hp, a.maxHp * 0.3);
    yield;
  }
  const first = men[0]!;
  yield* s.until(() => near(5) || Math.hypot(h.x - first.x, h.y - first.y) < 3 || passed());
  if (passed()) return trek.hush(v);
  if (v.id !== 'konrad') {
    for (const a of [...men, ...folk]) a.gone = true;
    return yield* out({ x: door.x, y: door.y + 0.2 }, v.id);
  }
  // Konrad has stood since yesterday. Now he sits down
  w.scene = true;
  first.brain = null;
  first.play('sit', 0.6);
  yield* s.wait(0.6);
  s.flags.potions = h.potions;
  yield* s.talk('konrad');
  if (s.flags.gave && h.potions > 0) h.potions--;
  for (const a of [...men, ...folk]) a.gone = true;
  trek.join(v, door);
  w.scene = false;
}

/** Three hounds in a black field. They wait for whoever comes too close. */
function* pack(s: Story, d: Actor): Script {
  const { world: w } = s;
  const h = w.hero;
  const K = M.pack;
  const away = (r: number): boolean => Math.hypot(h.x - K.x, h.y - K.y) < r;
  yield* s.until(() => away(K.r + 10));
  const hounds = pour(s, [[K.x, K.y], [K.x + 2, K.y + 1.4], [K.x - 2, K.y + 0.8]], { hellhound: K.count });
  for (const a of hounds) a.alert = false;
  yield* s.until(() => away(K.r) || h.x < K.x - 24);
  if (h.x < K.x - 24) return;
  for (const a of hounds) a.alert = true;
  d.say('In the field. Three of them. Don\'t run.', 2.4);
}
