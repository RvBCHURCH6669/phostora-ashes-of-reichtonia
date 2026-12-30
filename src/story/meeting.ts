import { need, gear, levels, type GearSlot } from '../core/data';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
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
const MID = { x: 20, y: 19 };
/** Who speaks for each people. */
const LEADERS: [string, string][] = [['aeriador', 'nolan'], ['reichtonia', 'joseph'], ['brandaria', 'lucian'], ['dwarves', 'thane'], ['sundarians', 'sunspeaker'], ['silvacin', 'envoy']];
/** A place in the ring: degrees from the throne, to the right, and metres from the middle. */
const ring = (degrees: number, far: number): Point => ({ x: MID.x + Math.sin((degrees * Math.PI) / 180) * far, y: MID.y - Math.cos((degrees * Math.PI) / 180) * far });
/** The four who came with people of their own: they stand on the floor, in front of the steps. */
const GUESTS: [string, number, string[]][] = [['envoy', -76, ['silva_guard', 'silva_guard']], ['sunspeaker', -44, ['sun_guard', 'sun_guard']], ['lucian', 42, ['highlander_calm', 'highlander_calm_f']], ['thane', 76, ['dwarf_guard', 'dwarf_guard_f']]];
/** Up at the throne, and on the two daises below it. */
const HIGH: [string, string, number, number][] = [
  ['alexandria', 'alexandria', 18.55, 10.35], ['joseph', 'joseph_hurt', 21.4, 10.35], ['az1', 'azure', 18.1, 12.5], ['az2', 'azure_woman', 21.9, 12.5],
  ['reich_elder', 'reich_elder', 21.2, 14.9], ['leg1', 'legionary', 22.3, 14.5], ['leg2', 'centurion', 18.8, 14.7],
];
/** The council of Aeriador, tier by tier: Fire, Water, Earth, Air. */
const COUNCIL = [
  ['sen_dragon_red', 'sen_minotaur_m', 'sen_human_m', 'sen_dwarf_f', 'sen_dragon_black'],
  ['sen_lowell_f', 'sen_dragon_blue', 'sen_half_elf_f', 'sen_human_f', 'sen_aarakocra_m'],
  ['sen_goblin_m', 'sen_dwarf_m', 'sen_minotaur_f', 'sen_dragon_green'],
  ['sen_aarakocra_f', 'sen_half_elf_m', 'sen_dragon_white', 'sen_goblin_f', 'sen_lowell_m'],
] as const;
export const COUNCILLORS: string[] = [...COUNCIL.flat(), 'sen_centaur'];
const FROM = [-94, -54, 24, 60];

/** Chapter 5: the meeting of the six peoples, the day Reichtonia chose itself, and the choice that follows. */
export function* meeting(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  h.unarmed = false;
  h.cap = 3;
  h.team = 'folk';
  const face = (a: Actor, to: Point): void => void (a.angle = Math.atan2(to.y - a.y, to.x - a.x));
  const mind = (a: Actor): void => void (a.brain = new Bystander({ x: a.x, y: a.y }, a.angle));
  const everyone: Actor[] = [];
  const put = (id: string, who: string, at: Point): Actor => {
    const a = s.call(id, who, 'folk', at.x, at.y, 90);
    a.z = w.map.rise(at.x, at.y);
    face(a, MID);
    everyone.push(a);
    return a;
  };
  for (const [id, who, x, y] of HIGH) put(id, who, { x, y }).angle = SOUTH;
  for (const [id, k, with_] of GUESTS) {
    put(id, id, ring(k, 4.75));
    with_.forEach((who, i) => put(`${id}${i}`, who, ring(k + (i ? 7 : -7), 5.95)));
  }
  put('ewan', 'ewan', ring(54, 4.95));
  // Every race of Aeriador has its seats. A stronger device shows more of them.
  const rows = { low: 1, medium: 2, high: 2 }[settings.quality];
  const council: Actor[] = [];
  COUNCIL.forEach((list, tier) => {
    for (let i = 0; i < rows * 4 + (list.length > 4 ? 1 : 0); i++) {
      const row = 4 - (i % rows);
      const n = Math.floor(i / rows);
      const wide = 36 / Math.ceil((rows * 4 + 1) / rows);
      const at = ring(FROM[tier]! + 3 + n * wide + (row % 2) * wide * 0.5, 5.4 + (row + 0.46) * 0.95);
      const a = put(`council${tier}_${i}`, list[i % list.length]!, at);
      council.push(a);
    }
  });
  put('centaur', 'sen_centaur', { x: 14.9, y: 20.2 }).r = 0.5;
  const folk = ([['citizen_a', 17, 24.6], ['citizen_c', 16, 25.4], ['citizen_d', 23, 24.8], ['citizen_b', 24.2, 25.4]] as const).map(([who, x, y], i) => put(`folk${i}`, who, { x, y }));
  const d = put('decimus', 'decimus_armed', { x: 11, y: 22 });
  const nolan = put('nolan', 'nolan', { x: 20, y: 10.02 });
  const joseph = s.get('joseph');
  const lucian = s.get('lucian');
  const alexandria = s.get('alexandria');
  /** On the throne, or up from it. */
  const seat = (on: boolean): void => {
    nolan.riding = on ? { ship: { x: 20, y: 10.02 }, u: 0, v: 0, high: 2.77 } : null;
    nolan.angle = SOUTH;
    nolan.play(on ? 'seat' : 'idle', 1, true);
    if (!on) nolan.put(20, 10.62);
  };
  let hush = false;
  // Somebody in the ring is always whispering
  s.meanwhile((function* (): Script {
    while (true) {
      yield* s.wait(w.rng.range(1.2, 3));
      const a = w.rng.pick(council);
      if (hush) continue;
      a.play('talk', 0.9);
      yield* s.wait(w.rng.range(1.4, 2.6));
      a.play('idle', 0.8);
    }
  })());

  if (s.place !== 'choice') {
    s.mark('start');
    screen.film(true);
    w.scene = true;
    seat(true);
    // In through the side gate, along the blue runner
    h.put(11, 22.2);
    h.angle = SOUTH;
    s.look({ x: 14, y: 17 });
    yield* s.wait(0.5);
    screen.black(null);
    s.meanwhile(s.lead(h, [{ x: 11.2, y: 22.9 }, { x: 19.2, y: 22.9 }], 2.7));
    s.meanwhile((function* (): Script {
      yield* s.wait(0.7);
      yield* s.lead(d, [{ x: 11.2, y: 22.9 }, { x: 18, y: 23.2 }], 2.7);
    })());
    yield* s.wait(H.enter);
    s.look({ x: 20, y: 16 });
    yield* s.until(() => !h.led);
    h.angle = d.angle = NORTH;
    // Up from the floor to the two daises, the throne, and the flags of the world
    s.look({ x: 20, y: 9.4 });
    yield* s.wait(H.up);
    s.look({ x: 20, y: 13.6 });
    yield* s.wait(1);
    yield* s.talk('hall_open');
    w.scene = true;

    // ---- Nolan speaks first
    s.look({ x: 20, y: 10 });
    yield* s.wait(0.9);
    yield* s.talk('hall_nolan');
    w.scene = true;
    // He leaves the throne. Two kings, side by side.
    seat(false);
    yield* s.wait(0.5);
    yield* s.lead(nolan, [{ x: 20.45, y: 10.75 }], 1.4);
    face(nolan, joseph);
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
    hush = true;
    for (const a of council) a.play('idle', 0.5);
    yield* s.wait(H.hush);
    nolan.play('cast', 1, true);
    w.emit({ type: 'spell', x: nolan.x, y: nolan.y, r: 0.7, element: 'lightning', big: false });
    w.emit({ type: 'shake', power: 3 });
    yield* s.wait(0.35);
    screen.banners('burn');
    s.look({ x: 20, y: 9 });
    for (const a of everyone) if (a !== nolan && !HIGH.some(([id]) => s.get(id) === a)) a.angle = NORTH;
    yield* s.wait(H.burn);
    screen.music('empire');
    screen.banners('new');
    yield* s.wait(0.6);
    w.emit({ type: 'shake', power: 2 });
    hush = false;
    // One voice, then another, then all of them
    s.meanwhile((function* (): Script {
      for (const [a, words] of [[s.get('leg1'), 'Reichtonia...'], [folk[2]!, 'Joseph!'], [s.get('leg2'), 'FÜR UNS!'], [folk[0]!, 'REICHTONIA!']] as const) {
        a.say(words, 1.5);
        yield* s.wait(0.85);
      }
    })());
    for (const a of [folk[1]!, folk[3]!]) a.play('pray', 1);
    screen.news(t('hall.empire'), t('hall.empire.line'));
    yield* s.wait(H.fall);
    face(alexandria, nolan);
    face(nolan, alexandria);
    yield* s.talk('hall_flags');
    w.scene = true;
    nolan.angle = alexandria.angle = SOUTH;

    // ---- And then they all look at one man
    for (const a of everyone) if (a !== lucian) face(a, lucian);
    face(h, lucian);
    hush = true;
    s.look({ x: 22, y: 14.6 });
    yield* s.wait(H.lucian);
    hush = false;
    yield* s.talk('hall_lucian');
    w.scene = true;
    yield* s.wait(0.7);
    for (const a of everyone) face(a, MID);
    for (const a of [folk[1]!, folk[3]!]) a.play('idle', 0.8);
    s.look({ x: 20, y: 14 });
    yield* s.wait(0.6);
    yield* s.talk('hall_together');
    nolan.angle = SOUTH;
    screen.film(false);
    s.look(null);
    screen.music('athanor_hall');
    s.mark('choice');
  } else {
    screen.banners('new');
    seat(false);
    nolan.put(20.2, 10.75);
    h.put(19.2, 22.9);
    d.put(18, 23.2);
    h.angle = NORTH;
    yield* s.wait(0.3);
    screen.black(null);
  }

  // ---- Everybody may be spoken to, and every offer can be read before one is taken
  w.scene = false;
  s.aim('goal.sides');
  for (const a of everyone) if (a.kind !== 'joseph_hurt') mind(a);
  s.once(d, 'hall_decimus');
  s.once(alexandria, 'hall_alexandria');
  s.once(council.find((a) => a.kind === 'sen_goblin_m')!, 'hall_krunt');
  s.once(council.find((a) => a.kind === 'sen_aarakocra_f')!, 'hall_selyne');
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
  d.put(21.6, 17.6);
  s.meanwhile(s.lead(h, [{ x: 22.3, y: 16.4 }], 3));
  s.look({ x: 22.6, y: 14.8 });
  let patience = 5;
  yield* s.until(() => !h.led || (patience -= TICK) < 0);
  face(h, lucian);
  face(lucian, h);
  face(ewan, h);
  face(d, ewan);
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
