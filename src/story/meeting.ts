import { settings, type Point } from '../core/settings';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const H = story.hall;
const MID = { x: 20, y: 19 };
/** A place in the ring: degrees from the throne, to the right, and metres from the middle. */
const ring = (degrees: number, far: number): Point => ({ x: MID.x + Math.sin((degrees * Math.PI) / 180) * far, y: MID.y - Math.cos((degrees * Math.PI) / 180) * far });
/** The four who came with people of their own: they stand on the floor, in front of the steps. */
const GUESTS: [string, number, string[]][] = [['envoy', -76, ['silva_guard', 'silva_guard']], ['sunspeaker', -44, ['sun_guard', 'sun_guard']], ['lucian', 42, ['highlander_calm', 'highlander_calm_f']], ['thane', 76, ['dwarf_guard', 'dwarf_guard_f']]];
/** Up at the throne, and on the two daises below it. */
const HIGH: [string, string, number, number][] = [
  ['alexandria', 'alexandria', 18.55, 10.35], ['joseph', 'joseph_hurt', 21.4, 10.35], ['az1', 'azure', 18.1, 12.5], ['az2', 'azure_woman', 21.9, 12.5],
  ['reich_elder', 'reich_elder', 21.2, 14.9], ['leg1', 'legionary_cheers', 22.3, 14.5], ['leg2', 'centurion_cheers', 18.8, 14.7],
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

/** Chapter 5: the meeting of the six peoples, and the day Reichtonia chose itself. */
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
  const folk = ([['reich_baker', 17, 24.6], ['reich_old', 15.9, 25.5], ['reich_girl', 23, 24.8], ['reich_mother', 24.2, 25.5], ['reich_smith', 14.6, 24.7], ['reich_baker', 25.4, 24.6]] as const).map(([who, x, y], i) => put(`folk${i}`, who, { x, y }));
  const d = put('decimus', 'decimus_cheers', { x: 11, y: 22 });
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

  if (s.place !== 'after') {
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
    // One voice, then another, then every Reichtonian in the room. Only Joseph says nothing: he can't
    const crowd = [s.get('leg2'), s.get('leg1'), s.get('reich_elder'), d, ...folk];
    screen.news(t('hall.empire'), t('hall.empire.line'));
    s.meanwhile((function* (): Script {
      for (const [i, a] of crowd.entries()) {
        a.play('cheer', 0.9 + (i % 3) * 0.12, true);
        if (i < 2) {
          a.say(H.cheers[i % 2]!, 1.6);
          yield* s.wait(0.75);
        }
      }
    })());
    yield* s.wait(H.fall * 0.6);
    s.look({ x: 20, y: 18.6 });
    // Three times, and each time others are the loudest, far enough apart to be read
    for (const loud of [[s.get('leg1'), folk[4]!, folk[3]!], [s.get('reich_elder'), folk[1]!, folk[5]!], [s.get('leg2'), d, folk[2]!]]) {
      loud.forEach((a, i) => a.say(H.cheers[i % 2]!, 1.2));
      s.shake(1);
      yield* s.wait(1.25);
    }
    yield* s.wait(0.5);
    for (const a of crowd) a.play('idle', 0.9);
    for (const a of [folk[1]!, folk[3]!]) a.play('pray', 1);
    s.look({ x: 20, y: 9 });
    yield* s.wait(0.6);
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
    // The council breaks up, and one after the other they go out to their own
    screen.black(t('hall.later'));
    yield* s.wait(H.later);
    screen.film(false);
    s.look(null);
    screen.music('athanor_hall');
    s.mark('after');
  } else screen.banners('new');
  for (const id of ['nolan', 'joseph', 'leg1', 'leg2', 'ewan', ...GUESTS.flatMap(([id2, , with_]) => [id2, ...with_.map((_, i) => `${id2}${i}`)])]) s.get(id).gone = true;
  h.put(19.4, 22.9);
  d.put(18, 23.2);
  h.angle = SOUTH;
  yield* s.wait(0.4);
  screen.black(null);

  // ---- The leaders are outside already. Whoever is still here may be spoken to
  w.scene = false;
  s.aim('goal.outside');
  for (const a of everyone) if (!a.gone) mind(a);
  s.once(d, 'hall_decimus');
  s.once(alexandria, 'hall_alexandria');
  s.once(council.find((a) => a.kind === 'sen_goblin_m')!, 'hall_krunt');
  s.once(council.find((a) => a.kind === 'sen_aarakocra_f')!, 'hall_selyne');
  s.once(s.get('reich_elder'), 'hall_consul');
  // The talking is done. The map on the table is free for whoever wants to know where all of this lies
  s.atlasAt({ x: MID.x, y: 19.75 }, 3.7);
  w.beacon = { x: 20, y: 28.6 };
  yield* s.until(() => s.near(20, 28.8, 1.7));
  w.beacon = null;
  s.quiet();
  s.aim('');
  screen.black('');
  yield* s.wait(0.9);
  screen.go('athanor', 'peoples');
  yield* s.wait(99);
}
