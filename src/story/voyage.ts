import { SHIP } from '../art/ship';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import type { Actor, Seat } from '../entities/actor';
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
export function* swell(s: Story, ship: Point, speed: Point = { x: 0, y: 0 }, id = 'ship'): Script {
  const home = { ...ship };
  let far = { x: 0, y: 0 };
  while (true) {
    far = { x: far.x + speed.x * TICK, y: far.y + speed.y * TICK };
    ship.x = home.x + far.x;
    ship.y = home.y + far.y + Math.sin(s.world.time * 1.1 + home.x) * 0.09;
    s.screen.move(id, ship.x - home.x, ship.y - home.y);
    yield;
  }
}

/** Where the hero may walk on a trireme, around the masts and the hatch. */
export function deckWalk(others: readonly Actor[] = []): NonNullable<Seat['walk']> {
  return { u: [1.7, 19.4], v: [0.75, 3.2], round: [[8.5, 1.95, 0.2], [14.9, 1.95, 0.2], [12.7, 2.05, 0.42], [13.4, 2.05, 0.42], ...others.filter((a) => a.riding).map((a) => [a.riding!.u, a.riding!.v, 0.1] as const)], bow: { from: 14.8, v: 1.85 } };
}

/** Chapter 4, at night: a walk along the deck, one question, one answer. Then Tripolis for the last time, and the title. */
export function* voyage(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const ship: Point = { x: 26, y: 28 };
  h.team = 'folk';
  h.cap = 3;
  screen.film(true);
  w.scene = true;
  s.mark('start');
  ride(h, ship, 4.6, 3, 0);
  const d = ride(s.call('decimus', 'decimus_armed', 'folk', 0, 0, 100), ship, 6.4, 3.1, NORTH);
  // Joseph has let himself sink down and does not get up again
  const joseph = ride(s.call('joseph', 'joseph_hurt', 'folk', 0, 0, 90), ship, 9.5, 1.7, Math.PI / 2, 'sit');
  const guide = ride(s.call('guide', 'azure_woman', 'folk', 0, 0, 90), ship, 11.6, 2.9, Math.PI);
  ride(s.call('bearer', 'bearer_legion', 'folk', 0, 0, 90), ship, 2.6, 2.2, NORTH);
  const nolan = ride(s.call('nolan', 'nolan', 'folk', 0, 0, 90), ship, 18.7, 1.8, 0);
  const lucian = ride(s.call('lucian', 'lucian', 'folk', 0, 0, 90), ship, 15.7, 3.15, NORTH);
  const seats: [number, number, string][] = [[4.2, 1.2, 'pray'], [7.6, 1.2, 'idle'], [8.4, 3, 'idle'], [11.3, 1, 'idle'], [13.7, 0.95, 'idle'], [6, 1.3, 'pray'], [16.1, 1.2, 'pray'], [2.9, 1.1, 'idle']];
  const folk = seats.map(([u, v, clip], i) => ride(w.join(CITIZENS[i % CITIZENS.length]!, '', 'folk', 0, 0, 40), ship, u, v, NORTH, clip));
  ride(w.join('sailor', '', 'folk', 0, 0, 40), ship, 20.6, 1.7, 0);
  s.meanwhile(swell(s, ship, { x: 0.16, y: 0.05 }));
  const eye = (): void => s.look({ x: ship.x + 12, y: ship.y - 5 });
  eye();
  yield* s.wait(0.6);
  screen.black(null);
  yield* s.wait(V.quiet, eye);

  // ---- A while on deck. Nobody hurries.
  screen.film(false);
  w.scene = false;
  h.riding!.walk = deckWalk([d, joseph, guide, nolan, lucian, ...folk]);
  s.aim('goal.deck');
  s.once(d, 'deck_decimus');
  s.once(joseph, 'deck_joseph');
  s.once(lucian, 'deck_lucian');
  s.once(guide, 'deck_guard');
  s.once(folk[1]!, 'deck_mother');
  s.once(folk[3]!, 'deck_girl');
  s.once(folk[2]!, 'deck_oldman');
  let time = 0;
  while (h.riding!.u < V.front) {
    time += TICK;
    // Whoever is spoken to looks up
    for (const a of [d, guide, folk[1]!, folk[2]!, folk[3]!]) a.angle = Math.hypot(a.x - h.x, a.y - h.y) < 1.8 ? Math.atan2(h.y - a.y, h.x - a.x) : a === guide ? Math.PI : NORTH;
    if (time > V.beacon && !w.beacon) w.beacon = { x: 0, y: 0 };
    if (w.beacon) w.beacon = { x: nolan.x - 0.9, y: nolan.y - 1.4 };
    eye();
    yield;
  }
  w.beacon = null;
  s.quiet();
  s.aim('');
  delete h.riding!.walk;
  screen.film(true);
  w.scene = true;
  h.angle = 0;
  h.play('idle', 0.7);
  yield* s.wait(0.9, eye);

  // ---- Somebody has to ask it. Not a soldier, and nobody important.
  const one = folk[w.rng.pick([3, 4])]!;
  one.play('idle', 0.8);
  const near = { u: 16.4, v: h.riding!.v > 2 ? 1.2 : 2.6 };
  const from = { u: one.riding!.u, v: one.riding!.v };
  for (let k = 0; k < 1 && !s.skipped; k += TICK / 1.6) {
    one.riding!.u = from.u + (near.u - from.u) * k;
    one.riding!.v = from.v + (near.v - from.v) * k;
    one.angle = 0;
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
  nolan.angle = 0;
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
