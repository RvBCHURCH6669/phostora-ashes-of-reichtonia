import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Soldier } from '../entities/allies';
import { clansman, fighter, manyOf } from './clans';
import { flight, type Pace } from './flight';
import { lastStand } from './lastStand';
import { party } from './party';
import { Column, Road } from './road';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const W = story.wall;

/** The other side of the wall: Fergus, one swig, a throw, and a flask that has to be handed on. */
export function* theWall(s: Story): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  h.unarmed = false;
  h.cap = 5;

  // ---- The walk on top of the wall is the ground here. Down on this side the carts are waiting.
  for (const [x, y] of W.towers) w.map.addObstacle({ x: x!, y: y!, r: 1.35 });
  const many = manyOf(W.clans);
  const posts = Array.from({ length: many }, (_, i) => 11 + i * (37 / (many - 1))).map((x) => (W.towers.some(([t2]) => Math.abs(x - t2!) < 2) ? x + 2.4 : x));
  const line = posts.map((x, i) => {
    const a = fighter(w, clansman(i), x, W.top - 1.1, NORTH, 3.4);
    a.maxHp = a.hp = 260;
    return a;
  });
  const fergus = s.call('fergus', 'fergus', 'hero', W.fergus, W.top, 2400, new Soldier(W.giant, { x: W.fergus, y: W.top }, 5, NORTH));
  fergus.brain = new Soldier(W.giant, { x: W.fergus, y: W.top }, 5, NORTH);
  fergus.armour = 0.5;
  fergus.r = 0.45;
  fergus.angle = NORTH;
  const road = new Road((W.road as number[][]).map(([x, y]) => ({ x: x!, y: y! })));
  const column = new Column(w, road, W.head);
  const carts = [0, 1, 2].map((i) => {
    const wagon = column.add(w.join('wagon', '', 'folk', 0, 0, 400), i * 6.2, 0);
    wagon.r = 0.7;
    return wagon;
  });
  const last = carts[2]!;
  const lucian = column.seat(s.call('lucian', 'lucian_cart', 'folk', 0, 0, 120), last, -0.5, -0.2);
  /** Ewan and Decimus, down with the king. */
  const aboard = (): { ewan: Actor; d: Actor } => ({
    ewan: column.seat(s.call('ewan', 'ewan', 'folk', 0, 0, 120), last, -1.75, 0.24, 'idle'),
    d: column.seat(s.call('decimus', 'decimus_armed', 'folk', 0, 0, 120), last, -1.7, -0.3, 'idle'),
  });
  for (const [i, who] of ['citizen_b', 'citizen_a', 'citizen_c', 'citizen_d', 'highlander_calm', 'citizen_e'].entries()) column.seat(w.join(who, '', 'folk', 0, 0, 40), carts[i % 2]!, -0.45 - Math.floor(i / 2) * 0.55, i % 4 < 2 ? 0.2 : -0.2, who === 'highlander_calm' ? 'sit' : 'idle');
  // Everybody has a place on a cart. Nobody has to walk today
  for (const [i, who] of ['farm_woman', 'highlander_calm_f', 'citizen_d'].entries()) column.seat(w.join(who, '', 'folk', 0, 0, 40), carts[i % 2]!, -0.45 - (i ? 0.55 : 0), i % 2 ? -0.2 : i ? 0.2 : -0.2, 'sit');
  const pace: Pace = { now: 0, want: 0, step: 0.02 };
  s.meanwhile((function* (): Script {
    while (true) {
      pace.now += Math.max(-0.04, Math.min(pace.step, pace.want - pace.now));
      column.tick(road.length - 0.5, pace.now);
      yield;
    }
  })());

  // ---- Beyond the wall
  let storm = 1;
  const waves: Actor[] = [];
  const horde = manyOf(W.horde);
  s.meanwhile((function* (): Script {
    let next = 0;
    let flash = 0;
    while (true) {
      next -= TICK;
      flash -= TICK;
      if (storm > 0 && next < 0 && waves.filter((a) => !a.gone).length < horde) {
        next = 0.4 / storm;
        const a = w.join(w.rng.pick(['imp', 'hell_thrall', 'hell_thrall_2', 'burning_legion', 'hell_thrall_3']), '', 'folk', W.gate + w.rng.range(-17, 17), W.north - 9, 40);
        a.brain = null;
        a.ghost = true;
        a.hunted = false;
        waves.push(a);
      }
      for (const a of waves) if (!a.gone) {
        a.wy = 3.1;
        a.angle = SOUTH;
        a.play('walk', 1.1);
        if (a.y > W.north) a.gone = true;
      }
      if (storm > 0 && flash < 0) {
        flash = w.rng.range(0.5, 1.5) / storm;
        const x = W.gate + w.rng.range(-18, 18);
        w.emit({ type: 'blast', x, y: W.north - w.rng.range(0.6, 6.6), r: w.rng.range(1, 2), big: w.rng.chance(0.3) });
        if (w.rng.chance(0.5)) s.shake(1.4);
        const one = w.rng.pick(line);
        if (!one.brain) one.play('attack', 1, true);
      }
      yield;
    }
  })());

  let crew: { ewan: Actor; d: Actor };
  if (s.place !== 'flask') {
    if (s.place !== 'held') yield* hold(s, line, fergus);
    else {
      h.put(W.fergus + 4, W.top + 0.8);
      h.angle = Math.PI;
      yield* s.wait(0.3);
      screen.black(null);
    }
    // ---- The storm draws breath
    w.quietPlace = true;
    h.team = 'folk';
    for (const [i, a] of line.entries()) {
      // For every one who fell another steps up
      const x = posts[i]!;
      const b = a.alive ? a : fighter(w, clansman(i), x, W.top - 1.1, NORTH);
      if (b !== a) line[i] = b;
      b.team = 'folk';
      b.hunted = false;
      b.brain = null;
      b.hp = b.maxHp;
      b.angle = NORTH;
      s.meanwhile(s.lead(b, [{ x, y: W.top - 1.1 }], 2.4));
    }
    s.meanwhile((function* (): Script {
      yield* s.wait(1.5);
      for (const a of line) a.angle = NORTH;
    })());
    fergus.team = 'folk';
    fergus.brain = null;
    s.meanwhile(s.lead(fergus, [{ x: W.fergus, y: W.top }], 2.6));
    crew = aboard();
    const { ewan } = crew;
    s.aim('goal.fergus');
    let met = false;
    w.uses.push({ x: 0, y: 0, r: 1.9, label: 'use.talk', on: fergus, act: () => (met = true) });
    let time = 0;
    while (!met) {
      time += TICK;
      w.beacon = time > 6 ? { x: fergus.x, y: fergus.y } : null;
      if (!fergus.led && Math.hypot(h.x - fergus.x, h.y - fergus.y) < 3) fergus.angle = Math.atan2(h.y - fergus.y, h.x - fergus.x);
      yield;
    }
    w.beacon = null;
    s.quiet();
    s.aim('');

    // ---- The commander of the wall
    screen.film(true);
    w.scene = true;
    fergus.led = false;
    fergus.wx = fergus.wy = 0;
    const side = h.x < fergus.x ? -1 : 1;
    const toward = side < 0 ? 0 : Math.PI;
    fergus.angle = side < 0 ? Math.PI : 0;
    s.look({ x: fergus.x, y: W.top + 3 });
    // From here on nobody walks but the story
    h.riding = { ship: { x: 0, y: 0 }, u: h.x, v: -h.y, high: 0 };
    const seat = h.riding;
    for (let k = 0; k < 40; k++) {
      seat.u += (fergus.x + side * 1.25 - seat.u) * 0.12;
      seat.v += (-fergus.y - seat.v) * 0.12;
      h.angle = toward;
      h.play('walk', 0.7);
      yield;
    }
    h.play('idle', 0.8);
    yield* s.talk('fergus');
    w.scene = true;
    ewan.say('FERGUS! Get down here, you old fool!', 2.4);
    yield* s.wait(1.6);
    // One long swig
    fergus.angle = SOUTH;
    yield* s.wait(0.4);
    fergus.play('drink', 0.8, true);
    yield* s.wait(W.swig);
    fergus.play('idle', 0.8);
    fergus.angle = side < 0 ? Math.PI : 0;
    yield* s.talk('fergus_drink');
    w.scene = true;
    // He picks the hero up as if there were nobody inside the armour
    fergus.play('grip', 1, true);
    for (let k = 0; k < 30; k++) {
      seat.u += (fergus.x + side * 0.62 - seat.u) * 0.16;
      seat.high += (0.85 - seat.high) * 0.14;
      h.angle = toward;
      h.play('hurt', 0.2);
      yield;
    }
    yield* s.wait(0.9);
    pace.want = W.pace * 0.55;
    yield* s.wait(1.1);
    fergus.angle = SOUTH;
    fergus.play('heave', 1, true);
    yield* s.wait(0.2);
    // ---- Down
    const start = { x: h.x, y: h.y, z: seat.high };
    h.riding = null;
    const spot = (): Point & { z: number } => ({ x: last.x + Math.cos(last.angle) * -1.1, y: last.y + Math.sin(last.angle) * -1.1, z: 0.64 });
    for (let k = 0; k < 1; k += TICK / W.fall) {
      const to = spot();
      const e = Math.min(1, k);
      h.riding = { ship: { x: 0, y: 0 }, u: start.x + (to.x - start.x) * e, v: -(start.y + (to.y - start.y) * e * e), high: start.z + (to.z - start.z) * e * e + Math.sin(e * Math.PI) * 1.5 };
      h.angle = SOUTH;
      h.play('roll', 1);
      s.look({ x: start.x + (to.x - start.x) * e, y: W.top + 3 + (to.y - W.top - 3) * e });
      yield;
    }
    column.seat(h, last, -1.1, 0.02, 'idle');
    s.shake(5);
    ewan.say('Got you!', 1.6);
    yield* s.wait(0.9);
    // And the flask after
    const at = spot();
    w.emit({ type: 'toss', x: fergus.x, y: fergus.y, z: 1.4, tx: at.x, ty: at.y + W.pace * 0.6, tz: 1, time: 1.1 });
    fergus.play('attack', 0.8, true);
    s.look({ x: (fergus.x + at.x) / 2, y: (W.top + at.y) / 2 + 1 });
    yield* s.wait(1.15);
    screen.card('flask', 'card.flask', 'card.flask.line');
    // ---- What the carts leave behind
    storm = 0;
    for (const a of waves) a.gone = true;
    pace.want = W.pace;
    yield* lastStand(s, line, fergus, () => ({ x: last.x, y: last.y - 1.5 }), () => {
      // While the camera is up there the carts have not come far
      column.jump(W.flee.from);
      pace.want = W.pace * 0.6;
    });
    column.jump(W.flee.from);
    s.mark('flask');
  } else {
    storm = 0;
    fergus.gone = true;
    for (const a of line) a.gone = true;
    for (const a of [...line, fergus]) {
      a.team = 'folk';
      a.brain = null;
    }
    crew = aboard();
    column.jump(W.flee.from);
    pace.want = pace.now = W.pace * 0.6;
    column.seat(h, last, -1.1, 0.02, 'idle');
    screen.film(true);
    w.scene = true;
    screen.music('horde');
    screen.zoom(W.flee.zoom, 0);
    s.look({ x: W.gate, y: W.front + 1.5 });
    yield* s.wait(0.6);
    screen.black(null);
  }
  h.team = 'folk';
  screen.ahead('midstad');

  // ---- Behind them the wall comes down. From here on the film runs by itself, all the way to the walls of Midstad
  yield* flight(s, column, last, pace, { ...crew, lucian });
  for (const a of w.actors) if (a.team === 'folk' && !a.riding && a.kind !== 'wagon' && a !== h) a.gone = true;

  // ---- Later. Nothing moves any more but the horses
  column.jump(W.rest.from);
  pace.now = pace.want = W.rest.pace;
  pace.step = 0.02;
  screen.wheels(0);
  screen.zoom(1, 0);
  screen.music('flask');
  const eye = (): void => s.look({ x: last.x - 1, y: last.y + 1.2 });
  yield* s.wait(1, eye);
  screen.black(null);
  yield* s.wait(1.8, eye);
  flags.flask = true;
  yield* s.recite('flask_give', eye);
  yield* s.wait(W.stare, eye);
  lucian.play('drink', 0.7, true);
  yield* s.wait(1.6, eye);
  lucian.play('sit', 0.6);
  yield* s.wait(0.7, eye);
  yield* s.recite('flask_after', eye);
  yield* s.wait(1.6, eye);
  screen.black('');
  yield* s.wait(1.4);
  screen.go('midstad', s.skipped ? 'city' : 'start', true);
  yield* s.wait(99);
}

/** Three times they come over the edge, and three times they go back down. */
function* hold(s: Story, line: Actor[], fergus: Actor): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  w.quietPlace = false;
  w.peace = false;
  h.team = 'hero';
  h.put(36.6, W.top + 1.1);
  h.angle = Math.PI;
  const { decimus: d, ewan } = party(s, [[1.4, 0.2], [2.8, -0.1]]);
  s.mark('start');
  screen.film(true);
  w.scene = true;
  s.look({ x: W.gate + 3, y: W.top + 3 });
  yield* s.wait(0.7);
  screen.black(null);
  yield* s.wait(0.9);
  screen.news(t('area.the_wall'), t('area.the_wall.line'));
  yield* s.wait(2.2);
  fergus.say('You! With the good boots! Over here!', 2.6);
  yield* s.wait(1.3);
  s.look(null);
  screen.film(false);
  w.scene = false;
  s.aim('goal.wall');
  const foes: Actor[] = [];
  const up = (): number => foes.filter((a) => a.alive).length;
  for (const wave of W.waves) {
    yield* s.wait(wave.wait);
    fergus.say(wave.say, 2.6);
    const ladders = wave.ladders.map((x) => {
      const a = w.join('ladder', '', 'folk', x, W.north + 0.35, 99);
      a.brain = null;
      a.ghost = true;
      w.emit({ type: 'blast', x, y: W.north + 0.3, r: 0.6, big: false });
      return a;
    });
    s.shake(3);
    yield* s.wait(0.5);
    let n = 0;
    for (const [kind, count] of Object.entries(wave.climb)) for (let i = 0; i < count!; i++) {
      const x = wave.ladders[n++ % wave.ladders.length]! + w.rng.range(-0.3, 0.3);
      const a = w.spawn(kind, x, W.north - 0.6, {});
      foes.push(a);
      s.meanwhile(over(s, a));
      yield* s.wait(W.between);
    }
    for (let i = 0; i < ('fly' in wave ? wave.fly! : 0); i++) {
      const a = w.spawn('winged_fiend', W.gate + w.rng.range(-14, 14), W.north + 1.2, {});
      a.alert = true;
      foes.push(a);
    }
    let left = W.patience;
    yield* s.until(() => {
      // They get hurt, but this line does not break while the hero stands in it
      for (const a of line) if (a.alive) a.hp = Math.max(a.hp, a.maxHp * 0.2);
      fergus.hp = Math.max(fergus.hp, fergus.maxHp * 0.6);
      return up() <= W.left || (left -= TICK) < 0;
    });
    for (const a of ladders) {
      a.gone = true;
      w.emit({ type: 'blast', x: a.x, y: a.y, r: 0.5, big: false });
    }
  }
  yield* s.until(() => !up());
  s.aim('');
  screen.news(t('wall.held'), t('wall.held.line'));
  fergus.say('Ha! And DON\'T come back!', 2.2);
  yield* s.wait(1.8);
  // The king needs his friends more than the wall does
  fergus.say('You two! Down to your king! Off with you!', 2.8);
  for (const [i, a] of [ewan, d].entries()) {
    a.keeps = false;
    a.team = 'folk';
    s.meanwhile((function* (): Script {
      yield* s.lead(a, [{ x: 44 + i, y: W.top + 1.3 }, { x: 50.6, y: W.top + 1.3 }], 4.6);
      a.gone = true;
    })());
  }
  yield* s.wait(1.6);
  s.mark('held');
}

/** Up the last rungs, over the edge, and into the fight. */
function* over(s: Story, a: Actor): Script {
  const mind = a.brain;
  const from = a.y;
  a.brain = null;
  for (let k = 0; k < 1 && a.alive; k += TICK / 0.75) {
    a.riding = { ship: { x: 0, y: 0 }, u: a.x, v: -(from + 1.5 * k), high: Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.95 };
    a.angle = SOUTH;
    a.play('walk', 1.6);
    yield;
  }
  a.riding = null;
  a.z = 0;
  a.brain = mind;
  a.alert = true;
  if (s.world.rng.chance(0.8)) a.lured = { to: s.world.hero, left: 16 };
}
