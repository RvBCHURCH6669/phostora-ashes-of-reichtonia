import { TICK } from '../core/loop';
import { story } from '../core/storyData';
import type { Actor } from '../entities/actor';
import type { Column } from './road';
import type { Script, Story } from './story';

const W = story.wall;
const F = W.flee;

/** How fast the carts roll, how fast they should roll, and how quickly the horses get there. */
export interface Pace {
  now: number;
  want: number;
  step: number;
}

/**
 * The old wall comes down, and the carts run from it. Everybody sits on one of them: there is nothing here for the player to
 * do but hold on. The film goes on by itself until the dust has swallowed the picture.
 */
export function* flight(s: Story, column: Column, last: Actor, pace: Pace, crew: { ewan: Actor; d: Actor; lucian: Actor }): Script {
  const { world: w, screen } = s;
  const { rng } = w;
  const { road } = column;
  let run = true;
  /** 0 is a tremble, 1 is the end of the world. */
  let mad = 0.12;
  let broken = false;
  screen.wheels(0.2);
  screen.zoom(F.zoom, 1.3);
  s.look({ x: W.gate, y: W.front + 1.5 });

  // ---- What the wall throws after them
  s.meanwhile((function* (): Script {
    let dust = 0;
    let stone = 0;
    let quake = 0;
    /** How far the great cloud has come down the road. */
    let chase = 0;
    while (run) {
      column.jolt = Math.min(1, pace.now / F.pace);
      if ((quake -= TICK) < 0) {
        quake = 0.16;
        s.shake(1 + mad * 7);
      }
      if (broken) {
        const behind = road.near(last).s - 2.4;
        chase = Math.min(behind, chase + TICK * F.dust);
        if ((dust -= TICK) < 0) {
          dust = 0.045;
          const p = road.at(Math.max(0, chase - rng.range(0, 6)), rng.range(-6, 6));
          const v = Math.min(F.dust, pace.now * 1.3 + 1.6) * 0.8;
          w.emit({ type: 'cloud', x: p.x, y: p.y, r: rng.range(2.2, 4.2), vx: Math.cos(p.angle) * v, vy: Math.sin(p.angle) * v, life: rng.range(2.2, 3.6) });
        }
        if ((stone -= TICK) < 0) {
          stone = 0.09;
          const to = road.at(Math.max(1, road.near(last).s - rng.range(-3, 9)), (rng.chance(0.5) ? 1 : -1) * rng.range(1.4, 5));
          w.emit({ type: 'toss', x: to.x + rng.range(-3, 3), y: Math.max(W.front, to.y - rng.range(5, 9)), z: rng.range(3, 6), tx: to.x, ty: to.y, tz: 0, time: rng.range(0.6, 0.95), what: 'stone' });
        }
      }
      yield;
    }
    column.jolt = 0;
  })());

  // ---- First it only trembles
  yield* s.wait(F.tremble, (left) => (mad = 0.12 + 0.3 * (1 - left / F.tremble)));
  crew.ewan.say(F.words[0]!, 2);
  screen.crumble('gate', F.fall);
  screen.roar();
  broken = true;
  mad = 0.7;
  pace.want = F.pace;
  pace.step = F.haste;
  screen.wheels(1);
  yield* s.wait(0.9);
  crew.d.say(F.words[1]!, 2);
  // ---- And then there is no wall any more
  let time = 0;
  let said = false;
  while (!s.skipped && column.s < F.to && time < 9) {
    time += TICK;
    mad = Math.min(1, 0.7 + time * 0.1);
    // At first the wall stays in the picture, then only the carts and what comes after them
    const e = Math.min(1, time / 1.6);
    s.look({ x: last.x + Math.cos(last.angle) * (1 + pace.now * 0.3) * e, y: last.y - 5.5 + e * 3.4 + Math.sin(last.angle) * pace.now * 0.3 * e });
    if (time > 2.2 && !said) {
      said = true;
      crew.lucian.say(F.words[2]!, 2.4);
      screen.zoom(F.near, 2);
    }
    yield;
  }
  // The dust is faster than any horse
  for (let i = 0; i < 40; i++) {
    if (i % 2) yield;
    w.emit({ type: 'cloud', x: last.x + 9 - i * 0.42 + rng.range(-2, 2), y: last.y + rng.range(-7, 6), r: rng.range(3.4, 5.6), vx: -6, vy: 1, life: 3 });
  }
  yield* s.wait(0.7);
  screen.black('');
  screen.wheels(0.3);
  yield* s.wait(1.2);
  run = false;
}
