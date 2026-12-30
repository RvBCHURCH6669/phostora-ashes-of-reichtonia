import { levels } from '../core/data';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { tuning } from '../core/data';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import { fighter, pour } from './clans';
import { muster, PEOPLE } from './muster';
import { party } from './party';
import { drop } from './people';
import { Road, type Column } from './road';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;
const M = story.march;
const P = tuning.pursuit;
/** From this close the prompt with the right button shows. */
const REACH = 2.8;
type Village = (typeof M.villages)[number];

interface Trek {
  column: Column;
  road: Road;
  /** Adds people from a village to the column. */
  join(v: Village, from: Point): void;
  /** Somebody at `at` needs help: a sign over the door, an arrow, and what to do. With `fight` they are outside, in the middle of it. */
  plea(v: Village, at: Point, fight?: boolean): void;
  /** Saved, or left behind. */
  hush(v: Village): void;
}

/** Chapter 6: two days through burnt country, with the hunt behind and people to save on both sides of the road. */
export function* march(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const { flags } = s;
  h.unarmed = false;
  h.cap = 4;
  const road = new Road((w.map.data.grow!.roads[0]!.points as [number, number][]).map(([x, y]) => ({ x, y })));
  const from = { start: 9, middle: road.near({ x: 100, y: 32 }).s, foot: road.near({ x: 13, y: 26 }).s }[s.place] ?? 9;
  const p0 = road.at(from + 2.5, 0.6);
  h.put(p0.x, p0.y);
  h.angle = Math.PI;
  const { decimus: d, ewan } = party(s, [[1.4, 1], [1.2, -1]]);
  flags.survivors = Number(flags.survivors ?? 0);
  flags.potions = h.potions;

  // ---- The column
  const { column, enrol } = muster(s, road, from - 3, M.clans, M.shown);
  const trek: Trek = {
    column, road,
    join: (v, at) => {
      flags[v.id] = 1;
      flags.survivors = Number(flags.survivors) + v.people;
      const cost = help?.id === v.id ? Math.round((pursuit - help.pursuit) * 100) : 0;
      trek.hush(v);
      PEOPLE[v.id]!.forEach((who, i) => enrol(who, { x: at.x + (i % 3) * 0.7 - 0.7, y: at.y + 0.6 + Math.floor(i / 3) * 0.6 }));
      screen.news(t('march.joined', { n: v.people }), t(cost > 0 ? 'march.joined.cost' : 'march.joined.line', { p: cost }));
      s.meanwhile((function* (): Script {
        yield* s.wait(0.2);
        s.mark(s.place);
      })());
    },
    plea: (v, at, fight = false) => {
      help = { id: v.id, at, pursuit, fight };
      w.marks = w.marks.filter((m) => Math.hypot(m.x - v.x, m.y - v.y) > 1);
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
      w.marks = w.marks.filter((m) => Math.hypot(m.x - v.x, m.y - v.y) > 1 && !(help?.id === v.id && m.kind === 'rescue'));
      if (help?.id === v.id) {
        help = null;
        screen.hint(null);
      }
      goal();
    },
  };

  // ---- The hunt
  let pursuit = s.place === 'start' ? P.start : Number(flags.pursuit ?? P.start * 100) / 100;
  let help = null as { id: string; at: Point; pursuit: number; fight: boolean } | null;
  let best = road.near(h).s;
  let chasing = false;
  const goal = (): void => {
    if (!chasing) s.aim(help ? (help.fight ? 'goal.survivors.fight' : 'goal.survivors') : 'goal.march');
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
        pursuit += (P.always + (away || on <= 0 ? P.standing : 0)) * TICK;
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
  function* chase(): Script {
    chasing = true;
    pursuit = 1;
    column.halted = true;
    s.aim('goal.chase');
    screen.news(t('march.chase'), t('march.chase.line'));
    s.shake(3);
    const back = Math.max(1, Math.min(column.s - 16, road.near(h).s) - tuning.convoy.spawnDistance);
    const p = road.at(back);
    s.alarm(p);
    const pack = pour(s, [[p.x, p.y], [p.x + 1.5, p.y - 3], [p.x + 1.5, p.y + 3]], M.chase, 0.35);
    d.say('Behind us! They are HERE!', 2.4);
    yield* s.until(() => !pack.some((a) => a.alive));
    pursuit = P.afterChase;
    column.halted = false;
    chasing = false;
    screen.news(t('march.away'), t('march.away.line'));
    goal();
  }

  // ---- The villages, as long as the column has not passed them
  for (const v of M.villages) if (!flags[v.id] && road.near(v).s > from - 6) {
    w.marks.push({ x: v.x, y: v.y, kind: 'village' });
    s.meanwhile(village(s, v, trek, [d, ewan]));
  }
  s.meanwhile(pack(s, d));

  if (s.place === 'start') {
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

  // ---- The bridge
  if (s.place === 'start') {
    yield* s.until(() => h.x < M.river.x && Math.abs(h.y - 31) < 9);
    column.halted = true;
    s.aim('goal.river');
    s.shake(4);
    ewan.say('The bridge! They\'re on the BRIDGE!', 2.4);
    const foes = pour(s, M.river.from, M.river.foes, 0.4);
    yield* s.until(() => !foes.some((a) => a.alive));
    column.halted = false;
    goal();
    yield* s.until(() => h.x < 101.5);
    s.mark('middle');
    d.say('A fire. Somebody left it burning. God bless them.', 3);
  }

  // ---- On to the mountain
  if (s.place !== 'foot') {
    yield* s.until(() => h.x < 17 && road.near(h).off < 8 && !chasing);
    s.place = 'foot';
  }
  w.scene = true;
  column.halted = false;
  w.beacon = null;
  s.quiet();
  s.aim('');
  screen.film(true);
  let patience = 7;
  s.look({ x: 13, y: 25 });
  yield* s.until(() => column.s > road.near(h).s - M.behind - 1.5 || (patience -= TICK) < 0);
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
  screen.go('pass', 'start');
  yield* s.wait(99);
}

/** One village: what is wrong there, and who comes along when it is put right. */
function* village(s: Story, v: Village, trek: Trek, [d, ewan]: [Actor, Actor]): Script {
  const { world: w } = s;
  const h = w.hero;
  const near = (r: number): boolean => Math.hypot(h.x - v.x, h.y - v.y) < r;
  const passed = (): boolean => trek.road.near(h).s > trek.road.near(v).s + 30;
  const turn = trek.road.at(trek.road.near(v).s);
  // Smoke over the trees, and somebody notices
  yield* s.until(() => Math.hypot(h.x - turn.x, h.y - turn.y) < 16 || near(18) || passed());
  if (passed()) return;
  const calls: Record<string, [Actor, string]> = {
    erlen: [d, 'Smoke, north of the road. And a door. Somebody is hammering on a door.'],
    kornau: [ewan, 'A barn is burning, over there! I can hear them SINGING in it!'],
    konrad: [d, 'North of the road. That\'s a legion helmet. One of ours is still up.'],
    stein: [ewan, 'That village is whole. Too quiet. I don\'t like a quiet village.'],
    hoch: [d, 'Up there! They\'re still fighting! By God, they\'re still fighting!'],
  };
  const [who, words] = calls[v.id]!;
  if (!w.scene) who.say(words, 3.6);
  yield* s.until(() => near(24) || passed());
  if (passed()) return;

  const spots: Record<string, number[][]> = {
    erlen: [[155, 15.8], [153.6, 16.4], [156.4, 16.6]], kornau: [[133, 46], [137.6, 46.6], [135, 48]], konrad: [[90.4, 16.6], [91.4, 18], [89.6, 18.4]],
    hoch: [[33.4, 21], [36, 22.4], [31, 20], [41.6, 21.6]],
  };
  const foes: Actor[] = [];
  if (spots[v.id]) for (const a of pour(s, spots[v.id]!, v.foes)) {
    a.alert = false;
    foes.push(a);
  }
  const clear = (): boolean => !foes.some((a) => a.alive);
  /** The sign hangs over this door from here on. Returns once somebody went in, or true when the column has moved on without them. */
  const enter = function* (door: Point, ready: () => boolean, each?: () => void): Generator<void, boolean, void> {
    trek.plea(v, door);
    let open = false;
    const use = { x: door.x, y: door.y, r: REACH, label: 'use.rescue', act: () => {
      if (ready()) open = true;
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
  const beat = (words2: string[], at: Point, every: number): Script => (function* (): Script {
    let next = 1;
    while (!clear()) {
      if ((next -= TICK) < 0 && near(14)) {
        next = every;
        w.emit({ type: 'words', text: w.rng.pick(words2), x: at.x, y: at.y, tone: 'white' });
      }
      yield;
    }
  })();
  /** They come out one after the other. */
  const out = function* (at: Point, talk: string): Script {
    w.scene = true;
    s.look({ x: at.x, y: at.y + 1 });
    const people = PEOPLE[v.id]!.map((who2, i) => {
      const a = w.join(who2, '', 'folk', at.x, at.y, 40);
      a.brain = null;
      s.meanwhile((function* (): Script {
        a.hidden = true;
        yield* s.wait(i * 0.3);
        a.hidden = false;
        yield* s.lead(a, [{ x: at.x + (i - 2) * 0.95, y: at.y + 1.2 + (i % 2) * 0.7 }], 2.4);
        a.angle = SOUTH;
      })());
      return a;
    });
    yield* s.wait(2);
    yield* s.talk(talk);
    for (const a of people) a.gone = true;
    trek.join(v, { x: at.x, y: at.y + 0.8 });
    s.look(null);
    w.scene = false;
  };

  if (v.id === 'erlen') {
    const door = { x: 155, y: 14.4 };
    s.meanwhile(beat(['Scratch...', 'Scratch, scratch...', 'Go away! GO AWAY!'], door, 2.6));
    if (yield* enter(door, clear)) yield* out(door, 'erlen');
  } else if (v.id === 'kornau') {
    const door = { x: 135, y: 44.5 };
    s.meanwhile(beat(['Herr, erbarme dich...', 'Help! In here!', 'Somebody! Please!'], door, 2.8));
    let next = 2;
    const open = yield* enter(door, clear, () => {
      // The roof will not wait for anybody
      if ((next -= TICK) < 0 && Math.hypot(h.x - door.x, h.y - door.y) < 7 && !w.scene) {
        next = w.rng.range(1.6, 2.8);
        drop(w, door.x + w.rng.range(-3.4, 3.4), door.y + w.rng.range(0.9, 3.4), false, 1.2);
      }
    });
    if (!open) return;
    s.shake(5);
    w.warnings = [];
    w.emit({ type: 'blast', x: door.x, y: door.y, r: 1.6, big: false });
    yield* out({ x: door.x, y: door.y + 1 }, 'kornau');
  } else if (v.id === 'konrad') {
    trek.plea(v, { x: 93.2, y: 15.6 }, true);
    const konrad = fighter(w, 'old_legionary', 93.2, 15.6, SOUTH, 2.4);
    konrad.maxHp = konrad.hp = 260;
    const wives = ['farm_woman', 'citizen_b'].map((who2, i) => {
      const a = w.join(who2, '', 'folk', 94.6 + i * 0.9, 14.2, 40);
      const b = new Bystander({ x: a.x, y: a.y }, SOUTH);
      b.afraid = true;
      a.brain = b;
      return a;
    });
    while (!clear() && !passed()) {
      konrad.hp = Math.max(konrad.hp, 60);
      yield;
    }
    yield* s.until(() => Math.hypot(h.x - konrad.x, h.y - konrad.y) < 3 || passed());
    if (passed()) return trek.hush(v);
    w.scene = true;
    konrad.brain = null;
    konrad.play('sit', 0.6);
    yield* s.wait(0.6);
    s.flags.potions = h.potions;
    yield* s.talk('konrad');
    if (s.flags.gave && h.potions > 0) h.potions--;
    for (const a of [konrad, ...wives]) a.gone = true;
    trek.join(v, { x: 93.2, y: 15.6 });
    w.scene = false;
  } else if (v.id === 'stein') {
    const door = { x: 73.4, y: 45.6 };
    if (!(yield* enter(door, clear))) return;
    yield* s.talk('stein_knock');
    yield* out(door, 'stein');
    yield* s.wait(1.2);
    ewan.say('Hounds! They smelled us!', 2);
    pour(s, [[55, 48.6], [93, 50.6]], v.foes, 0.7);
  } else {
    trek.plea(v, { x: 38.6, y: 16.4 }, true);
    const wall = [[37.2, 15.4, 'farmer_bow'], [40.2, 15.6, 'farmer_bow'], [38.6, 17.4, 'farmer_spear'], [35.8, 16.8, 'farmer_spear']].map(([x, y, who2]) => {
      const a = fighter(w, String(who2), Number(x), Number(y), SOUTH, 3.4);
      a.armour = 0.4;
      return a;
    });
    while (!clear() && !passed()) {
      // They have held out for two days. They hold out a little longer.
      for (const a of wall) if (a.alive) a.hp = Math.max(a.hp, a.maxHp * 0.3);
      yield;
    }
    yield* s.until(() => near(6) || passed());
    if (passed()) return trek.hush(v);
    for (const a of wall) a.gone = true;
    yield* out({ x: 38.6, y: 14.6 }, 'hoch');
  }
}

/** Three hounds in a black field. They wait for whoever comes too close. */
function* pack(s: Story, d: Actor): Script {
  const { world: w } = s;
  const h = w.hero;
  const P = M.pack;
  yield* s.until(() => Math.hypot(h.x - P.x, h.y - P.y) < P.r + 10);
  const hounds = pour(s, [[P.x, P.y], [P.x + 2, P.y + 1.4], [P.x - 2, P.y + 0.8]], { hellhound: P.count });
  for (const a of hounds) a.alert = false;
  yield* s.until(() => Math.hypot(h.x - P.x, h.y - P.y) < P.r || h.x < P.x - 24);
  if (h.x < P.x - 24) return;
  for (const a of hounds) a.alert = true;
  d.say('In the field. Three of them. Don\'t run.', 2.4);
}
