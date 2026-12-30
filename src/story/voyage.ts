import { SHIP } from '../art/ship';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import type { Actor } from '../entities/actor';
import { CITIZENS } from './people';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const V = story.ship;

/** Puts somebody on the deck. */
export function ride(a: Actor, ship: Point, u: number, v: number, angle: number, clip = 'idle'): Actor {
  a.riding = { ship, u, v, high: SHIP.high };
  a.brain = null;
  a.hunted = false;
  a.angle = angle;
  a.play(clip, 0.7);
  return a;
}
/** Up and down with the waves, and slowly onward. */
export function* swell(s: Story, ship: Point, speed: Point = { x: 0, y: 0 }): Script {
  const home = { ...ship };
  let far = { x: 0, y: 0 };
  while (true) {
    far = { x: far.x + speed.x * TICK, y: far.y + speed.y * TICK };
    ship.x = home.x + far.x;
    ship.y = home.y + far.y + Math.sin(s.world.time * 1.1) * 0.09;
    s.screen.move('ship', ship.x - home.x, ship.y - home.y);
    yield;
  }
}

/** Chapter 4, at night: one question, one answer. Then Tripolis for the last time, and the title. */
export function* voyage(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const ship: Point = { x: 26, y: 28 };
  h.team = 'folk';
  h.cap = 3;
  screen.film(true);
  w.scene = true;
  s.mark('start');
  ride(h, ship, 8.7, 3.3, NORTH);
  const d = ride(s.call('decimus', 'decimus_armed', 'folk', 0, 0, 100), ship, 9.9, 3.4, NORTH);
  // Joseph has let himself sink down and does not get up again
  const joseph = ride(s.call('joseph', 'joseph_hurt', 'folk', 0, 0, 90), ship, 10.4, 1.7, Math.PI / 2, 'sit');
  const guide = ride(s.call('guide', 'azure_woman', 'folk', 0, 0, 90), ship, 11.7, 2.4, Math.PI);
  ride(s.call('bearer', 'bearer_legion', 'folk', 0, 0, 90), ship, 4.7, 2.2, NORTH);
  const nolan = ride(s.call('nolan', 'nolan', 'folk', 0, 0, 90), ship, 15.8, 1.7, NORTH);
  const lucian = ride(s.call('lucian', 'lucian', 'folk', 0, 0, 90), ship, 19.6, 2.1, 0);
  const seats: [number, number, string][] = [[5.8, 2.9, 'pray'], [6.6, 1.4, 'idle'], [7.6, 1.3, 'pray'], [12.6, 1.1, 'idle'], [12.4, 3.5, 'idle'], [14.6, 3.2, 'pray'], [16.9, 3, 'idle'], [17.7, 1.3, 'pray']];
  const folk = seats.map(([u, v, clip], i) => ride(w.join(CITIZENS[i % CITIZENS.length]!, '', 'folk', 0, 0, 40), ship, u, v, NORTH, clip));
  ride(w.join('sailor', '', 'folk', 0, 0, 40), ship, 20.6, 1.7, 0);
  s.meanwhile(swell(s, ship, { x: 0.16, y: 0.05 }));
  const eye = (): void => s.look({ x: ship.x + 12, y: ship.y - 5 });
  eye();
  yield* s.wait(0.6);
  screen.black(null);
  yield* s.wait(V.quiet, eye);

  // ---- Somebody has to ask it. Not a soldier, and nobody important.
  const one = folk[3 + w.rng.int(0, 2)]!;
  one.play('idle', 0.8);
  const near = { u: 13.4, v: 1.3 };
  const from = { u: one.riding!.u, v: one.riding!.v };
  for (let k = 0; k < 1 && !s.skipped; k += TICK / 1.1) {
    one.riding!.u = from.u + (near.u - from.u) * k;
    one.riding!.v = from.v + (near.v - from.v) * k;
    one.angle = near.u > from.u ? 0 : Math.PI;
    one.play('walk', 0.8);
    eye();
    yield;
  }
  one.riding!.u = near.u;
  one.riding!.v = near.v;
  one.play('idle', 0.8);
  // First at the Emperor, who does not look up. Then at the king.
  one.angle = Math.atan2(-(joseph.riding!.v - near.v), joseph.riding!.u - near.u);
  yield* s.wait(V.looks, eye);
  one.angle = Math.atan2(-(nolan.riding!.v - near.v), nolan.riding!.u - near.u);
  yield* s.wait(V.looks * 0.6, eye);
  nolan.angle = Math.PI;
  yield* s.wait(0.5, eye);
  yield* s.talk('ship_fallen', one.kind);
  w.scene = true;
  nolan.angle = NORTH;
  for (const a of [d, guide, lucian, h]) a.angle = NORTH;
  yield* s.wait(V.after, eye);
  screen.black('');
  yield* s.wait(1);

  // ---- Tripolis, and then the name of all this
  let over = false;
  screen.outro(() => (over = true));
  yield* s.until(() => over);
  screen.go('athanor', 'start');
  yield* s.wait(99);
}
