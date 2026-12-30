import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { onWall } from './pass';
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
  h.team = 'folk';
  const front = W.front;
  const high = story.pass.high;

  // ---- Up on the wall they fight. Down on this side the carts are waiting.
  const line = Array.from({ length: 11 }, (_, i) => {
    const x = 11 + i * 3.6;
    return onWall(w.join(i % 3 === 1 ? 'highlander_a' : i % 3 ? 'highlander_f' : 'highlander_bow', '', 'folk', 0, 0, 200), front, x, 3.35, NORTH);
  }).filter((a) => Math.abs(a.riding!.u - W.fergus) > 1.6 || (a.gone = true, false));
  const fergus = onWall(s.call('fergus', 'fergus', 'folk', 0, 0, 300), front, W.fergus, 1.9, NORTH);
  const road = new Road((W.road as number[][]).map(([x, y]) => ({ x: x!, y: y! })));
  const column = new Column(w, road, W.head);
  const carts = [0, 1, 2].map((i) => {
    const wagon = column.add(w.join('wagon', '', 'folk', 0, 0, 400), i * 6.2, 0);
    wagon.r = 0.7;
    return wagon;
  });
  const last = carts[2]!;
  const lucian = column.seat(s.call('lucian', 'lucian_cart', 'folk', 0, 0, 120), last, -0.5, -0.2);
  const ewan = column.seat(s.call('ewan', 'ewan', 'folk', 0, 0, 120), last, -1.75, 0.24, 'idle');
  const d = column.seat(s.call('decimus', 'decimus_armed', 'folk', 0, 0, 120), last, -1.7, -0.3, 'idle');
  for (const [i, who] of ['citizen_b', 'citizen_a', 'citizen_c', 'citizen_d', 'highlander_calm', 'citizen_e'].entries()) column.seat(w.join(who, '', 'folk', 0, 0, 40), carts[i % 2]!, -0.45 - Math.floor(i / 2) * 0.55, i % 4 < 2 ? 0.2 : -0.2, who === 'highlander_calm' ? 'sit' : 'idle');
  for (const [i, who] of ['farm_woman', 'highlander_calm_f', 'citizen_d'].entries()) column.add(w.join(who, '', 'folk', 0, 0, 40), 3.6 + i * 5.4, i % 2 ? 1.3 : -1.3);
  let pace = 0;
  let rolling = 0;
  s.meanwhile((function* (): Script {
    while (true) {
      pace += Math.max(-0.02, Math.min(0.02, rolling - pace));
      column.tick(road.length - 0.5, pace);
      yield;
    }
  })());

  // ---- Beyond the wall
  let storm = 1;
  const waves: Actor[] = [];
  s.meanwhile((function* (): Script {
    let next = 0;
    let flash = 0;
    while (true) {
      next -= TICK;
      flash -= TICK;
      if (storm > 0 && next < 0 && waves.filter((a) => !a.gone).length < 16) {
        next = 0.4 / storm;
        const a = w.join(w.rng.pick(['imp', 'hell_thrall', 'hell_thrall_2', 'burning_legion', 'hell_thrall_3']), '', 'folk', W.gate + w.rng.range(-17, 17), 0.6, 40);
        a.brain = null;
        a.ghost = true;
        a.hunted = false;
        waves.push(a);
      }
      for (const a of waves) if (!a.gone) {
        a.wy = 3.1;
        a.angle = SOUTH;
        a.play('walk', 1.1);
        if (a.y > front - 4.6) a.gone = true;
      }
      if (storm > 0 && flash < 0) {
        flash = w.rng.range(0.5, 1.5) / storm;
        const x = W.gate + w.rng.range(-18, 18);
        w.emit({ type: 'blast', x, y: w.rng.range(3, 9), r: w.rng.range(1, 2), big: w.rng.chance(0.3) });
        if (w.rng.chance(0.5)) s.shake(1.4);
        w.rng.pick(line).play('attack', 1, true);
      }
      yield;
    }
  })());

  if (s.place !== 'flask') {
    h.riding = { ship: { x: 0, y: front }, u: W.fergus + 6.4, v: 1.7, high, walk: { u: [10, 46], v: [0.7, 2.6], round: [[W.fergus, 1.9, 0.3]] } };
    h.angle = Math.PI;
    h.z = high;
    w.scene = true;
    screen.film(true);
    const eye = (): void => s.look({ x: h.x - 3, y: front - 6 });
    s.mark('start');
    s.look({ x: W.gate, y: front - 6 });
    yield* s.wait(0.8);
    screen.black(null);
    yield* s.wait(1);
    screen.news(t('area.the_wall'), t('area.the_wall.line'));
    yield* s.wait(2.6);
    screen.film(false);
    w.scene = false;
    s.aim('goal.fergus');
    let met = false;
    w.uses.push({ x: 0, y: 0, r: 1.9, label: 'use.talk', on: fergus, act: () => (met = true) });
    let time = 0;
    while (!met) {
      time += TICK;
      eye();
      w.beacon = time > 9 ? { x: fergus.x, y: front } : null;
      if (Math.hypot(h.x - fergus.x, h.y - fergus.y) < 3) fergus.angle = Math.atan2(h.y - fergus.y, h.x - fergus.x);
      yield;
    }
    w.beacon = null;
    s.quiet();
    s.aim('');

    // ---- The commander of the wall
    delete h.riding!.walk;
    screen.film(true);
    w.scene = true;
    const seat = h.riding!;
    const side = seat.u < fergus.riding!.u ? -1 : 1;
    fergus.angle = side < 0 ? Math.PI : 0;
    s.look({ x: fergus.x, y: front - 6 });
    for (let k = 0; k < 40; k++) {
      seat.u += (fergus.riding!.u + side * 1.25 - seat.u) * 0.12;
      seat.v += (fergus.riding!.v - seat.v) * 0.12;
      h.angle = side < 0 ? 0 : Math.PI;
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
      seat.u += (fergus.riding!.u + side * 0.62 - seat.u) * 0.16;
      seat.high += (high + 0.85 - seat.high) * 0.14;
      h.angle = side < 0 ? 0 : Math.PI;
      h.play('hurt', 0.2);
      yield;
    }
    yield* s.wait(0.9);
    rolling = W.pace * 0.55;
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
      h.riding = { ship: { x: 0, y: 0 }, u: start.x + (to.x - start.x) * e, v: -(start.y + (to.y - start.y) * e), high: start.z + (to.z - start.z) * e * e + Math.sin(e * Math.PI) * 1.5 };
      h.angle = SOUTH;
      h.play('roll', 1);
      s.look({ x: start.x + (to.x - start.x) * e, y: front - 6 + (to.y - front + 6) * e });
      yield;
    }
    column.seat(h, last, -1.1, 0.02, 'idle');
    s.shake(5);
    ewan.say('Got you!', 1.6);
    yield* s.wait(0.9);
    // And the flask after
    const at = spot();
    w.emit({ type: 'toss', x: fergus.x, y: fergus.y, z: high + 1.2, tx: at.x, ty: at.y + W.pace * 0.6, tz: 1, time: 1.1 });
    fergus.play('attack', 0.8, true);
    s.look({ x: (fergus.x + at.x) / 2, y: (front + at.y) / 2 - 1 });
    yield* s.wait(1.15);
    screen.card('flask', 'card.flask', 'card.flask.line');
    s.look(null);
    fergus.angle = NORTH;
    s.mark('flask');
  } else {
    column.s = W.head + 6;
    column.tick(road.length, 0.01);
    for (const m of [...column.wagons, ...column.walkers]) {
      const p = road.at(column.s - m.back, m.side);
      m.a.put(p.x, p.y);
    }
    column.seat(h, last, -1.1, 0.02, 'idle');
    screen.black(null);
  }

  // ---- On the cart
  rolling = W.pace;
  h.team = 'folk';
  screen.film(false);
  w.scene = false;
  const eye = (): void => s.look({ x: last.x, y: last.y - 1.5 });
  s.aim('goal.flask');
  let given = false;
  w.uses.push({ x: 0, y: 0, r: 3, label: 'use.flask', on: lucian, act: () => (given = true) });
  // The road is long enough. If it weren't, the horses would wait.
  yield* s.until(() => {
    eye();
    if (column.s > road.length - 12) rolling = 0;
    return given;
  });
  s.quiet();
  s.aim('');
  screen.film(true);
  w.scene = true;
  flags.flask = true;
  screen.music('silence');
  storm = 0.55;
  yield* s.wait(0.6, eye);
  yield* s.talk('flask_give');
  w.scene = true;
  yield* s.wait(W.stare, eye);
  lucian.play('drink', 0.7, true);
  yield* s.wait(1.6, eye);
  lucian.play('sit', 0.6);
  yield* s.wait(0.7, eye);
  yield* s.talk('flask_after');
  w.scene = true;
  yield* s.wait(0.8, eye);

  // ---- Behind them
  const wall = { x: W.gate, y: front - 6 };
  const from = { x: last.x, y: last.y - 1.5 };
  yield* s.wait(W.back, (left) => {
    const k = 1 - left / W.back;
    const e = k * k * (3 - 2 * k);
    s.look({ x: from.x + (wall.x - from.x) * e, y: from.y + (wall.y - from.y) * e });
  });
  screen.caption('caption.wall1');
  storm = 1.2;
  yield* s.wait(W.fight);
  screen.caption(null);
  storm = 0;
  yield* s.wait(1.6);
  for (const a of waves) a.gone = true;
  yield* s.wait(1);
  screen.caption('caption.wall2');
  yield* s.wait(W.quiet);
  screen.caption(null);
  screen.black('');
  yield* s.wait(1.6);
  screen.go('midstad_gate', 'start');
  yield* s.wait(99);
  void d;
}
