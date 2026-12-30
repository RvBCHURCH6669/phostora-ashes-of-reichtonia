import { need, gear, levels, type GearSlot } from '../core/data';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { SIDES } from '../core/sides';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import { arm } from './party';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const H = story.hall;
const TABLE = { x: 19, y: 12.8 };
/** Who speaks for each people. */
const LEADERS: [string, string][] = [['aeriador', 'nolan'], ['reichtonia', 'joseph'], ['brandaria', 'lucian'], ['dwarves', 'thane'], ['sundarians', 'sunspeaker'], ['silvacin', 'envoy']];
/** Everybody around the table: name on stage, who it is, and where they stand. */
const PLACES: [string, string, number, number][] = [
  ['nolan', 'nolan', 16.9, 9.2], ['az1', 'azure', 15.2, 7.4], ['az2', 'azure_woman', 17.6, 7.2],
  ['joseph', 'joseph_hurt', 20.6, 9.2], ['reich_elder', 'reich_elder', 22, 8], ['leg1', 'legionary', 20.2, 7.2], ['leg2', 'centurion', 23.4, 7.2],
  ['lucian', 'lucian', 25.4, 11.4], ['ewan', 'ewan', 26.9, 10.4], ['hi1', 'highlander_calm', 27.6, 12.2], ['hi2', 'highlander_calm_f', 26.6, 13],
  ['thane', 'thane', 24.3, 15.8], ['dw1', 'dwarf_guard', 26.2, 16], ['dw2', 'dwarf_guard_f', 25.2, 17.2],
  ['sunspeaker', 'sunspeaker', 13.6, 15.8], ['su1', 'sun_guard', 11.8, 16.2],
  ['envoy', 'envoy', 12.4, 11.6], ['si1', 'silva_guard', 10.8, 12.2],
];
const WATCHERS: [string, number, number][] = [['citizen_a', 13.4, 20.6], ['citizen_c', 14.8, 21.4], ['citizen_d', 23.4, 21], ['citizen_b', 24.8, 20.4], ['citizen_e', 12.2, 19.6], ['azure', 16, 25.2], ['azure', 22, 25.2]];

/** Chapter 5: the meeting of the six peoples, the day Reichtonia chose itself, and the choice that follows. */
export function* meeting(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  h.unarmed = false;
  h.cap = 3;
  h.team = 'folk';
  const face = (a: Actor, to: Point): void => void (a.angle = Math.atan2(to.y - a.y, to.x - a.x));
  const mind = (a: Actor): void => void (a.brain = new Bystander({ x: a.x, y: a.y }, a.angle));
  for (const [id, who, x, y] of PLACES) {
    const a = s.call(id, who, 'folk', x, y, 90);
    face(a, TABLE);
  }
  const folk = WATCHERS.map(([who, x, y]) => {
    const a = w.join(who, '', 'folk', x, y, 60);
    face(a, TABLE);
    return a;
  });
  const d = s.call('decimus', 'decimus_armed', 'folk', 17.4, 25.4, 100);
  const nolan = s.get('nolan');
  const joseph = s.get('joseph');
  const lucian = s.get('lucian');
  const everyone = [...PLACES.map(([id]) => s.get(id)), ...folk, d];

  if (s.place !== 'choice') {
    s.mark('start');
    screen.film(true);
    w.scene = true;
    h.put(19.6, 25.6);
    h.angle = NORTH;
    s.look({ x: 19, y: 17 });
    yield* s.wait(0.5);
    screen.black(null);
    s.meanwhile(s.lead(h, [{ x: 19.8, y: 19.4 }], 2.6));
    s.meanwhile(s.lead(d, [{ x: 18, y: 19.8 }], 2.6));
    yield* s.wait(H.enter);
    h.angle = d.angle = NORTH;
    s.look({ x: 19, y: 12.6 });
    yield* s.wait(1.2);
    yield* s.talk('hall_open');
    w.scene = true;

    // ---- Nolan speaks first
    nolan.angle = SOUTH;
    yield* s.wait(0.5);
    yield* s.talk('hall_nolan');
    w.scene = true;
    // Two kings, side by side
    yield* s.lead(nolan, [{ x: 19.4, y: 8.8 }], 1.8);
    face(nolan, joseph);
    s.look({ x: 20, y: 10.4 });
    yield* s.wait(0.9);
    yield* s.talk('hall_brothers');
    w.scene = true;
    yield* s.wait(1.2);
    face(joseph, nolan);
    yield* s.wait(1.3);
    // He looks at his people, not at the flags
    joseph.angle = SOUTH;
    joseph.play('idle', 1, true);
    yield* s.wait(0.9);
    yield* s.talk('hall_joseph');
    w.scene = true;

    // ---- Nobody moves
    screen.music('silence');
    yield* s.wait(H.hush);
    nolan.play('cast', 1, true);
    w.emit({ type: 'spell', x: nolan.x, y: nolan.y, r: 0.7, element: 'lightning', big: false });
    w.emit({ type: 'shake', power: 3 });
    yield* s.wait(0.35);
    screen.banners('burn');
    s.look({ x: 19, y: 8.4 });
    for (const a of everyone) if (a !== nolan) a.angle = NORTH;
    yield* s.wait(H.burn);
    screen.music('empire');
    screen.banners('new');
    yield* s.wait(0.6);
    w.emit({ type: 'shake', power: 2 });
    // One voice, then another, then all of them
    s.meanwhile((function* (): Script {
      for (const [a, words] of [[s.get('leg1'), 'Reichtonia...'], [folk[4]!, 'Joseph!'], [s.get('leg2'), 'FÜR UNS!'], [folk[0]!, 'REICHTONIA!']] as const) {
        a.say(words, 1.5);
        yield* s.wait(0.85);
      }
    })());
    for (const a of [folk[1]!, folk[3]!]) a.play('pray', 1);
    screen.news(t('hall.empire'), t('hall.empire.line'));
    yield* s.wait(H.fall);

    // ---- And then they all look at one man
    for (const a of everyone) if (a !== lucian) face(a, lucian);
    face(h, lucian);
    s.look({ x: 23, y: 12 });
    yield* s.wait(H.lucian);
    yield* s.talk('hall_lucian');
    w.scene = true;
    yield* s.wait(0.7);
    for (const a of everyone) face(a, TABLE);
    for (const a of [folk[1]!, folk[3]!]) a.play('idle', 0.8);
    s.look({ x: 19, y: 12.6 });
    yield* s.wait(0.6);
    yield* s.talk('hall_together');
    w.scene = true;
    // Room for everybody who wants to talk to them
    yield* s.lead(nolan, [{ x: 16.6, y: 9 }], 2.2);
    nolan.angle = SOUTH;
    screen.film(false);
    s.look(null);
    screen.music('athanor_hall');
    s.mark('choice');
  } else {
    screen.banners('new');
    h.put(19.8, 19.4);
    d.put(18, 19.8);
    h.angle = NORTH;
    yield* s.wait(0.3);
    screen.black(null);
  }

  // ---- Everybody may be spoken to, and every offer can be read before one is taken
  w.scene = false;
  s.aim('goal.sides');
  for (const a of everyone) if (a.kind !== 'joseph_hurt') mind(a);
  s.once(d, 'hall_decimus');
  s.once(s.get('reich_elder'), 'hall_consul');
  let chosen = '';
  for (const [side, id] of LEADERS) {
    const a = s.get(id);
    let met = false;
    w.uses.push({ x: a.x, y: a.y, r: 1.8, label: 'use.talk', on: a, act: () => s.meanwhile((function* (): Script {
      yield* s.talk(met ? `lead_${id}_again` : `lead_${id}`);
      met = true;
      yield* s.offerOf(side, (yes) => void (yes && (chosen = side)));
    })()) });
  }
  yield* s.until(() => !!chosen);

  // ---- The path of Brandaria
  s.quiet();
  s.aim('');
  screen.film(true);
  w.scene = true;
  s.flags.side = chosen;
  const ewan = s.get('ewan');
  for (const a of [lucian, ewan, d]) a.brain = null;
  s.meanwhile(s.lead(d, [{ x: 20.6, y: 17.4 }, { x: 22.8, y: 13.6 }], 3));
  s.meanwhile(s.lead(h, [{ x: h.x > 22 ? h.x : 21.8, y: 17 }, { x: 23.8, y: 12.4 }], 3));
  s.look({ x: 24, y: 11.6 });
  let patience = 5;
  yield* s.until(() => !h.led || (patience -= TICK) < 0);
  face(h, lucian);
  face(lucian, h);
  face(ewan, h);
  yield* s.wait(0.6);
  give(s, chosen);
  yield* s.talk('choose_brandaria');
  w.scene = true;
  h.team = 'hero';
  h.cap = 0;
  h.learn(w, Math.max(0, levels[2]! - h.xp));
  h.cap = 4;
  screen.news(t('hall.stand'), t('hall.stand.line'));
  s.flags.ewan = true;
  arm(ewan, h.level, 'ewan');
  ewan.brain = null;
  yield* s.wait(4.2);
  screen.black('');
  yield* s.wait(1.2);
  screen.go('the_crossing', 'start');
  yield* s.wait(99);
}

/** The gear and the gift of a people. The hero puts it on at once. */
export function give(s: Story, side: string): void {
  const { hero } = s.world;
  const S = SIDES[side]!;
  const own = S.gear[hero.weapon.family as 'sword'] ?? S.gear.sword;
  for (const id of 'ids' in own ? own.ids : []) {
    const g = need(gear, id, 'gear.csv');
    if (!hero.bag.includes(id)) hero.bag.push(id);
    hero.wear(id, g.slot as GearSlot);
    s.world.emit({ type: 'take', kind: 'gear', gear: g, worn: true, better: false, coins: 0 });
  }
  hero.gift = S.perk.id;
  s.screen.redress();
}
