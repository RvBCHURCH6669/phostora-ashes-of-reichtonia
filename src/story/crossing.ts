import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import type { Script, Story } from './story';
import { deckWalk, ride, swell } from './voyage';

const NORTH = -Math.PI / 2;
const C = story.crossing;

/** Chapter 6 begins: three ships of Nolan's carry Lucian and his people back over the sea. */
export function* crossing(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const ship: Point = { x: 30, y: 36 };
  h.team = 'folk';
  h.cap = 4;
  screen.film(true);
  w.scene = true;
  s.mark('start');
  ride(h, ship, 4.4, 2.9, 0);
  const d = ride(s.call('decimus', 'decimus_armed', 'folk', 0, 0, 100), ship, 6.6, 3.1, NORTH);
  const ewan = ride(s.call('ewan', 'ewan', 'folk', 0, 0, 100), ship, 18.6, 1.9, 0);
  const lucian = ride(s.call('lucian', 'lucian', 'folk', 0, 0, 90), ship, 15.7, 3.15, NORTH);
  const piper = ride(s.call('piper', 'piper', 'folk', 0, 0, 60), ship, 11.2, 1.1, Math.PI / 2, 'sit');
  const woman = ride(s.call('woman', 'highlander_calm_f', 'folk', 0, 0, 60), ship, 8.2, 1.2, NORTH);
  const crew = ([['highlander_calm', 10.4, 2.9, 'sit'], ['highlander_calm', 5.4, 1.2, 'idle'], ['highlander_calm_f', 12, 1, 'sit'], ['citizen_a', 2.8, 1.5, 'idle'], ['citizen_b', 3, 2.8, 'idle'], ['highlander_calm', 16.2, 1.1, 'idle'], ['sailor', 20.6, 1.7, 'idle']] as const)
    .map(([who, u, v, clip]) => ride(w.join(who, '', 'folk', 0, 0, 40), ship, u, v, clip === 'sit' ? Math.PI / 2 : NORTH, clip));
  // The other two, with the rest of his people
  for (const [id, x, y] of [['ship2', 3, 20], ['ship3', 52, 17]] as const) {
    const deck: Point = { x, y };
    [[5, 1.4], [7.4, 2.6], [10.6, 1.4], [12, 2.8], [15, 1.6], [16.6, 2.4]].forEach(([u, v], i) => ride(w.join(i % 3 ? 'highlander_calm' : 'highlander_calm_f', '', 'folk', 0, 0, 40), deck, u!, v!, NORTH, i % 2 ? 'sit' : 'idle'));
    s.meanwhile(swell(s, deck, { x: 0.15, y: 0.03 }, id));
  }
  s.meanwhile(swell(s, ship, { x: 0.16, y: 0.03 }));
  const eye = (): void => s.look({ x: ship.x + 11, y: ship.y - 5.4 });
  s.look({ x: 44, y: 22 });
  yield* s.wait(0.6);
  screen.black(null);
  yield* s.wait(0.8);
  screen.caption('caption.song1');
  yield* s.wait(C.song);
  screen.caption('caption.song2');
  yield* s.wait(C.song * 0.8, eye);
  screen.caption(null);

  screen.film(false);
  w.scene = false;
  h.riding!.walk = deckWalk([d, ewan, lucian, piper, woman, ...crew]);
  s.aim('goal.crossing');
  s.once(d, 'cross_decimus');
  s.once(lucian, 'cross_lucian');
  s.once(piper, 'cross_piper');
  s.once(woman, 'cross_woman');
  let time = 0;
  while (h.riding!.u < C.front) {
    time += TICK;
    for (const a of [d, woman, ewan]) a.angle = Math.hypot(a.x - h.x, a.y - h.y) < 1.8 ? Math.atan2(h.y - a.y, h.x - a.x) : a === ewan ? 0 : NORTH;
    w.beacon = time > C.beacon ? { x: ewan.x - 0.9, y: ewan.y - 1.4 } : null;
    eye();
    yield;
  }
  w.beacon = null;
  s.quiet();
  s.aim('');
  delete h.riding!.walk;
  w.scene = true;
  h.angle = 0;
  h.play('idle', 0.7);
  ewan.angle = Math.PI;
  yield* s.wait(0.6, eye);
  yield* s.talk('cross_ewan');
  w.scene = true;
  ewan.angle = 0;
  yield* s.wait(1.4, eye);
  screen.black('');
  yield* s.wait(1);
  screen.go('cove', 'start');
  yield* s.wait(99);
}
