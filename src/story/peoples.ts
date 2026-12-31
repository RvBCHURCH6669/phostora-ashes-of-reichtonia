import { gear, levels, need, type GearSlot } from '../core/data';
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
const P = story.peoples;
type House = (typeof P.houses)[number];
/** Everybody who stands at a door, for the list of pictures to draw. */
export const AT_DOORS: string[] = [...new Set(P.houses.flatMap((v) => [v.leader, v.companion, ...v.guards, ...v.folk.map((f) => f.who)]))];
export const DOOR_SPEAKERS: string[] = [...new Set(P.houses.flatMap((v) => [v.leader, v.companion, ...v.folk.filter((f) => f.talk).map((f) => f.who)]))];

/** Those who keep the door of each house. They are there from the first day. */
export function doorkeepers(s: Story): void {
  for (const v of P.houses) v.guards.forEach((who, i) => {
    const at = { x: v.x + (i ? 1 : -1) * v.wide, y: v.y - 0.7 };
    s.world.join(who, '', 'folk', at.x, at.y, 90, new Bystander(at, SOUTH)).angle = SOUTH;
  });
}

/** Out of the chamber and into the city: the old eagle comes down, and every people waits at its own door. */
export function* peoples(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const face = (a: Actor, to: Point): void => void (a.angle = Math.atan2(to.y - a.y, to.x - a.x));
  h.team = 'folk';
  h.put(100, 66.6);
  h.angle = SOUTH;
  screen.banners('new', 'crimson');
  if (s.place === 'houses') screen.banners('new', 'eagle');
  const d = s.call('decimus', 'decimus_armed', 'hero', 98.9, 66.2, 100);
  arm(d, h.level);
  const mind = d.brain;
  const stand = (who: string, x: number, y: number, angle = SOUTH): Actor => {
    const a = s.call(who, who, 'folk', x, y, 90, new Bystander({ x, y }, angle));
    a.angle = angle;
    return a;
  };
  const places = P.houses.map((v) => {
    for (const f of v.folk) {
      const a = stand(f.who, v.x + f.x, v.y + f.y, f.turn);
      if (f.talk) s.chat(a, f.talk);
    }
    // Whoever speaks for the dwarves and for the Sundarians is the one who would come along
    const alone = v.companion === v.leader;
    const leader = stand(v.leader, v.x - (alone ? 0 : 0.8), v.y + 0.5);
    return { v, leader, companion: alone ? leader : stand(v.companion, v.x + 1.4, v.y + 0.6) };
  });
  const home = places.find(({ v }) => v.side === 'brandaria')!;
  const lucian = home.leader;
  const ewan = home.companion;

  // ---- The eagle comes down
  if (s.place !== 'houses') {
    s.mark('peoples');
    screen.film(true);
    w.scene = true;
    d.brain = null;
    for (const a of [lucian, ewan]) a.brain = null;
    lucian.put(home.v.x, home.v.y + 3.6);
    ewan.put(home.v.x + 1.9, home.v.y + 3.9);
    lucian.angle = ewan.angle = NORTH;
    s.look({ x: 100, y: 69 });
    yield* s.wait(0.6);
    screen.black(null);
    s.meanwhile(s.lead(h, [{ x: 100, y: 69.4 }], 2.4));
    s.meanwhile(s.lead(d, [{ x: 98.8, y: 69 }], 2.4));
    yield* s.wait(2.2);
    face(h, home.v);
    face(d, home.v);
    s.look({ x: home.v.x, y: home.v.y - 1.5 });
    yield* s.wait(P.across);
    // He walks up to it alone, and looks at it for as long as he needs
    yield* s.lead(lucian, [{ x: home.v.x, y: home.v.y + 1.3 }], 1.3);
    lucian.angle = NORTH;
    yield* s.wait(P.stare);
    screen.banners('burn', 'eagle');
    s.shake(2);
    yield* s.wait(P.burn);
    screen.banners('new', 'eagle');
    yield* s.wait(0.8);
    s.shake(2);
    screen.news(t('peoples.stag'), t('peoples.stag.line'));
    yield* s.wait(P.fall);
    ewan.angle = NORTH;
    yield* s.talk('peoples_flag');
    w.scene = true;
    s.meanwhile(s.lead(lucian, [{ x: home.v.x - 0.8, y: home.v.y + 0.5 }], 1.8));
    s.meanwhile(s.lead(ewan, [{ x: home.v.x + 1.4, y: home.v.y + 0.6 }], 1.8));
    s.look(null);
    screen.film(false);
    yield* s.wait(1.4);
    for (const a of [lucian, ewan]) {
      a.angle = SOUTH;
      a.brain = new Bystander({ x: a.x, y: a.y }, SOUTH);
    }
    d.brain = mind;
    s.mark('houses');
  } else {
    yield* s.wait(0.3);
    screen.black(null);
  }

  // ---- Six doors
  w.scene = false;
  s.aim('goal.sides');
  let chosen = '';
  for (const { v, leader, companion } of places) {
    const mark = { x: v.x, y: v.y, kind: 'house' as 'house' | 'done' };
    w.marks.push(mark);
    if (v.companionTalk) s.once(companion, v.companionTalk);
    let met = false;
    const use = { x: leader.x, y: leader.y, r: 1.8, label: 'use.talk', on: leader, act: () => s.meanwhile((function* (): Script {
      face(leader, h);
      yield* s.talk(met ? `lead_${v.talk}_again` : `lead_${v.talk}`);
      met = true;
      mark.kind = 'done';
      yield* s.offerOf(v.side, (yes) => void (yes && (chosen = v.side)));
    })()) };
    w.uses.push(use);
  }
  yield* s.until(() => !!chosen);
  yield* stood(s, chosen, home.v, places.find(({ v }) => v.side === 'aeriador')!.leader, { lucian, ewan, d });
}

/** The path of Brandaria. */
function* stood(s: Story, chosen: string, v: House, nolan: Actor, { lucian, ewan, d }: Record<'lucian' | 'ewan' | 'd', Actor>): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const face = (a: Actor, to: Point): void => void (a.angle = Math.atan2(to.y - a.y, to.x - a.x));
  s.quiet();
  s.aim('');
  screen.film(true);
  w.scene = true;
  w.marks = [];
  s.flags.side = chosen;
  s.flags.ewan = true;
  // Everything that comes with the choice is there at once, and saved at once: from here on the way leads over the sea
  give(s, chosen);
  h.cap = 0;
  h.learn(w, Math.max(0, levels[2]! - h.xp));
  h.cap = 4;
  screen.save('start', 'the_crossing');
  for (const a of [lucian, ewan, d, nolan]) a.brain = null;
  let patience = 5;
  s.meanwhile(s.lead(h, [{ x: v.x - 0.7, y: v.y + 1.9 }], 3));
  s.meanwhile(s.lead(d, [{ x: v.x + 1.8, y: v.y + 2.4 }], 3.4));
  // Nolan has seen it from his steps, and comes over
  s.meanwhile(s.lead(nolan, [{ x: v.x - 9, y: v.y + 2 }, { x: v.x - 3.2, y: v.y + 1.7 }], 4.4));
  s.look({ x: v.x, y: v.y });
  yield* s.until(() => !h.led || (patience -= TICK) < 0);
  face(h, lucian);
  face(lucian, h);
  face(ewan, h);
  face(d, ewan);
  yield* s.wait(0.6);
  yield* s.talk('choose_brandaria');
  w.scene = true;
  h.team = 'hero';
  screen.news(t('hall.stand'), t('hall.stand.line'));
  arm(ewan, h.level, 'ewan');
  ewan.brain = null;
  yield* s.wait(3.4);
  patience = 6;
  yield* s.until(() => !nolan.led || (patience -= TICK) < 0);
  face(nolan, lucian);
  for (const a of [h, lucian, ewan, d]) face(a, nolan);
  yield* s.talk('choose_ships');
  w.scene = true;
  yield* s.wait(0.8);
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
