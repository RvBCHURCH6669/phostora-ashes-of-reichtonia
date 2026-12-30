import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import type { Actor } from '../entities/actor';
import { Bystander, Companion } from '../entities/allies';
import { arm } from './party';
import { doorkeepers, peoples } from './peoples';
import { CITIZENS } from './people';
import { populate } from './townsfolk';
import type { Script, Story } from './story';
import { ride } from './voyage';

const NORTH = -Math.PI / 2;
const A = story.arrival;
/** Where the ship lies when it has arrived. */
const BERTH = { x: 62.4, y: 69 };
/** Where it is on the map. */
const SEA = { x: 45, y: 92 };

/** The next morning: land, a white city, and a street that leads up to a hall. */
export function* arrival(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  h.cap = 3;
  h.unarmed = false;
  const later = s.place !== 'start';
  const stand = (who: string, x: number, y: number, face: number): Actor => {
    const a = w.join(who, '', 'folk', x, y, 60, new Bystander({ x, y }, face));
    a.angle = face;
    return a;
  };
  // ---- A city that is putting itself in order
  const mason = stand('azure', 109.8, 35.4, NORTH);
  mend(s, mason);
  mend(s, stand('azure', 91.4, 51.2, NORTH));
  const gardener = stand('citizen_d', 47.4, 38.6, 0.4);
  const council = s.place !== 'peoples' && s.place !== 'houses';
  const guard = council ? stand('azure_woman', 58, 22.6, Math.PI / 2) : null;
  stand('azure', 54.6, 21.8, Math.PI / 2);
  stand('azure', 61.4, 21.8, Math.PI / 2);
  stand('azure', 52, 59.2, Math.PI / 2);
  stand('azure', 64, 59.2, Math.PI / 2);
  // The people of Athanor: every race of Aeriador, and none of them the many
  const carter = stand('ath_centaur_a', 66.6, 60.2, Math.PI * 0.8);
  carter.r = 0.5;
  populate(s, 'athanor');
  doorkeepers(s);
  if (!council) {
    screen.move('ship', BERTH.x - SEA.x, BERTH.y - SEA.y);
    screen.sails('ship', false);
    s.chat(mason, 'mason');
    s.chat(gardener, 'gardener');
    s.chat(carter, 'carter');
    return yield* peoples(s);
  }

  if (!later) {
    h.team = 'folk';
    screen.film(true);
    w.scene = true;
    const ship: Point = { ...SEA };
    const home = { ...ship };
    ride(h, ship, 14.2, 3.2, NORTH);
    ride(s.call('decimus', 'decimus_armed', 'folk', 0, 0, 100), ship, 12.8, 3.4, NORTH);
    ride(s.call('nolan', 'nolan', 'folk', 0, 0, 90), ship, 18.4, 2, NORTH);
    ride(s.call('joseph', 'joseph_hurt', 'folk', 0, 0, 90), ship, 9.5, 1.7, Math.PI / 2, 'sit');
    ride(s.call('guide', 'azure_woman', 'folk', 0, 0, 90), ship, 11.6, 2.2, NORTH);
    ride(s.call('lucian', 'lucian', 'folk', 0, 0, 90), ship, 16.6, 1.2, NORTH);
    const look = ride(w.join('sailor', '', 'folk', 0, 0, 40), ship, 20.2, 2, NORTH);
    [[5.8, 2.9], [6.8, 1.6], [7.8, 3], [9, 3.2], [15.3, 2.9], [17.3, 3]].forEach(([u, v], i) => ride(w.join(CITIZENS[i % 5]!, '', 'folk', 0, 0, 40), ship, u!, v!, NORTH));
    // It comes in on its own, whatever the camera is looking at
    const time = A.sea + 2 + A.pan + A.sail;
    let gone = 0;
    s.meanwhile((function* (): Script {
      while (gone < 1) {
        gone = Math.min(1, gone + TICK / time);
        const k = 1 - (1 - gone) ** 2;
        ship.x = home.x + (BERTH.x - home.x) * k;
        ship.y = home.y + (BERTH.y - home.y) * k + Math.sin(w.time * 1.1) * 0.08 * (1 - k);
        screen.move('ship', ship.x - home.x, ship.y - home.y);
        yield;
      }
    })());
    const deck = (): void => s.look({ x: ship.x + 13, y: ship.y - 4 });
    deck();
    yield* s.wait(0.7);
    screen.black(null);
    yield* s.wait(A.sea, deck);
    look.play('climb', 0.5);
    look.say('LAND!', 2.4);
    yield* s.wait(1.9, deck);

    // ---- The camera goes ahead of them, slowly, up the whole street
    const from = { x: ship.x + 13, y: ship.y - 4 };
    const words = ['caption.standing', 'caption.gardens', 'caption.bells'];
    yield* s.wait(A.pan, (left) => {
      const k = 1 - left / A.pan;
      const e = k * k * (3 - 2 * k);
      s.look({ x: from.x + (58 - from.x) * Math.min(1, e * 1.6), y: from.y + (19 - from.y) * e });
      const n = Math.floor(k * 3.6 - 0.35);
      if (n >= 0 && words[0] && n >= 3 - words.length) screen.caption(words.shift()!);
    });
    screen.caption(null);
    yield* s.wait(1.6);
    screen.black('');
    yield* s.wait(1);
    gone = 1;
    for (const a of w.actors) if (a.riding && a !== h) a.gone = true;
    h.riding = null;
    h.z = 0;
  }

  // ---- On land
  h.team = 'hero';
  if (s.place !== 'hall') h.put(59.4, 61.2);
  h.angle = NORTH;
  screen.move('ship', BERTH.x - SEA.x, BERTH.y - SEA.y);
  screen.sails('ship', false);
  const d = s.call('decimus', 'decimus_armed', 'hero', h.x - 1.2, h.y + 0.6, 100);
  arm(d, h.level);
  const mind = d.brain as Companion;
  s.look(null);
  if (!later) {
    d.brain = null;
    d.angle = NORTH;
    const nolan = s.call('nolan', 'nolan', 'folk', 58.6, 58.6, 90);
    // He walks off the ship on his own feet, with somebody close enough to catch him
    const joseph = s.call('joseph', 'joseph_hurt', 'folk', 57, 58.2, 90);
    const guide = s.call('guide', 'azure_woman', 'folk', 56.2, 58.4, 90);
    const lucian = s.call('lucian', 'lucian', 'folk', 60.8, 58, 90);
    for (const a of [nolan, joseph, guide, lucian]) a.angle = Math.PI / 2;
    screen.film(false);
    yield* s.wait(0.4);
    screen.black(null);
    yield* s.wait(1.1);
    s.mark('pier');
    yield* s.talk('athanor');
    d.brain = mind;
    // They go up ahead of us
    for (const [a, x, speed] of [[nolan, 58.4, 2.1], [joseph, 57.3, 1.6], [guide, 56.6, 1.6], [lucian, 59.6, 2.2]] as const) s.meanwhile((function* (): Script {
      yield* s.lead(a, [{ x, y: 48 }, { x: x < 58 ? 54.6 : 61.6, y: 33 }, { x, y: 21.6 }], speed, a === joseph ? 'limp' : 'walk');
      a.gone = true;
    })());
  } else {
    if (s.place === 'hall') h.put(58, 25);
    screen.black(null);
  }
  w.scene = false;
  const old = stand('citizen_c', 63.4, 56.2, Math.PI);
  s.chat(mason, 'mason');
  s.chat(gardener, 'gardener');
  s.chat(old, 'refugee');
  s.chat(carter, 'carter');
  s.aim('goal.hall');
  w.beacon = { x: 58, y: 21.4 };
  yield* s.until(() => s.near(58, 22.4, 2.4));
  w.beacon = null;
  s.quiet();
  s.aim('');
  if (guard) guard.angle = Math.PI / 2;
  s.mark('hall');
  yield* s.talk('hall_door');
  screen.go('athanor_hall', 'start');
  yield* s.wait(99);
}

/** Works on a wall: a few blows, then a look at what is left to do. */
function mend(s: Story, a: Actor): void {
  a.brain = null;
  a.angle = NORTH;
  s.meanwhile((function* (): Script {
    yield* s.wait(s.world.rng.range(0, 1.5));
    while (!a.gone) {
      for (let i = 0; i < 4; i++) {
        a.play('attack', 0.8, true);
        yield* s.wait(0.55);
      }
      a.play('idle');
      yield* s.wait(1.8);
    }
  })());
}
