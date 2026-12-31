import { TICK } from '../core/loop';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Point } from '../core/settings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import type { City } from '../world/city';
import { populate, settle } from './citizens';
import { dawn } from './dawn';
import { dayOne, dayTen, dayTwenty } from './days';
import { Fallen } from './fallen';
import { nightDark } from './nightDark';
import { nightLord } from './nightLord';
import { nightOne } from './nightOne';
import { nightTen } from './nightTen';
import { nightTwenty } from './nightTwenty';
import { party } from './party';
import { Column, Road } from './road';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const M = story.midstad;

/** The days and nights of the siege, each a part of its own that a save can go on from. */
const PARTS: Record<string, (s: Story, city: City) => Script> = {
  day1: dayOne, night1: nightOne, night1b: nightOne,
  day10: dayTen, night10: nightTen, night10b: nightTen,
  day20: dayTwenty, night20: nightTwenty,
  night35: nightDark,
  night50: nightLord, night50b: nightLord,
  night60: dawn, night60b: dawn, ending: dawn,
};

/** The end of the long road: a city of walls inside walls. First from the road, then from above, and then from inside. */
export function* midstad(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const city = w.map.data.city!;
  const { fort } = city;
  h.unarmed = false;
  h.cap = 5;
  const gate = fort.at(fort.walls[0]!.to, SOUTH);
  const siege = city.night;
  // Every part begins with open gates. The days shut what is lost
  const fallen = new Fallen(s, city);
  const part = PARTS[s.place];
  if (part) return yield* part(s, city);
  if (s.place === 'start') yield* arrive(s, gate);

  // ---- Inside the gate
  h.team = 'hero';
  h.riding = null;
  h.put(gate.x, gate.y - 11);
  h.z = 0;
  h.angle = NORTH;
  s.look(null);
  const { decimus: d, ewan } = party(s, [[-1.3, 0.8], [1.4, 0.9]]);
  populate(s, city, siege < 20);
  settle(w);
  s.mark(siege ? 'siege' : 'city');
  screen.music(siege === 35 ? 'night35' : siege === 50 ? 'night50' : siege === 60 ? 'dawn' : siege ? 'midstad_siege' : 'midstad');
  screen.film(false);
  yield* s.wait(0.6);
  screen.black(null);
  w.scene = false;

  // ---- Which part of the city is this?
  const known = new Set<string>();
  let here = '';
  let next = 0;
  s.meanwhile((function* (): Script {
    while (true) {
      const q = fort.section(h.x, h.y);
      if (q && q.section.id !== here && (next -= TICK) < 0) {
        here = q.section.id;
        next = 1.2;
        screen.place(q.section.name);
        if (!known.has(here) && !siege) screen.news(q.section.name, q.section.line);
        known.add(here);
      }
      yield;
    }
  })());

  if (siege) {
    // Only to look at: how the city stands after so many nights
    screen.news(t('midstad.after', { n: siege }), t(`midstad.night.${siege}`));
    s.aim('goal.midstad.siege');
    fallen.close();
    s.meanwhile(fallen.watch({ x: fort.cx, y: fort.cy + (fallen.rings.includes('inner') ? 18 : fallen.rings.includes('old') ? 40 : 60) }));
    if (fallen.taken(h.x, h.y)) h.put(fort.cx, fort.cy + (fallen.rings.includes('inner') ? 17 : fallen.rings.includes('old') ? 40 : 60));
    yield* s.until(() => false);
  }

  // ---- People who have something to say, and signs that show the way
  const stand = (id: string, who: string, x: number, y: number, face: number): Actor => {
    const a = w.join(who, '', 'folk', x, y, 60, new Bystander({ x, y }, face));
    a.angle = face;
    a.z = w.map.rise(x, y);
    s.chat(a, id);
    return a;
  };
  for (const [id, who, near, dx, dy] of M.talkers as [string, string, string, number, number][]) {
    const m = city.landmarks.find((l) => l.name === near);
    if (m) stand(id, who, m.x + dx, m.y + dy, SOUTH);
  }
  for (const [i, o] of city.objects.filter((q) => q.type === 'signpost').entries()) w.uses.push({ x: o.x, y: o.y + 0.5, r: 1.7, label: 'use.read', act: () => s.meanwhile(s.talk(`sign_${i}`)) });
  // Lucian went ahead. He waits where he used to be a boy.
  const door = { x: fort.cx, y: fort.cy + 4.6 };
  const lucian = s.call('lucian', 'lucian', 'folk', door.x + 1.2, door.y + 0.4, 120);
  lucian.brain = new Bystander({ x: lucian.x, y: lucian.y }, SOUTH);
  lucian.z = w.map.rise(lucian.x, lucian.y);
  s.aim('goal.midstad');
  screen.news(t('area.midstad'), t('area.midstad.line'));
  yield* s.wait(2);
  ewan.say(M.welcome, 3.6);
  w.marks.push({ x: door.x, y: door.y + 1, kind: 'house' });
  let time = 0;
  yield* s.until(() => {
    time += TICK;
    // Somebody who has looked at everything is shown the way
    w.beacon = time > M.beacon && !w.scene ? { x: door.x, y: door.y + 1.4 } : null;
    return Math.hypot(h.x - door.x, h.y - door.y) < 3.2;
  });

  // ---- At the door of the castle
  w.beacon = null;
  w.marks = [];
  s.quiet();
  s.aim('');
  screen.film(true);
  w.scene = true;
  for (const a of [d, ewan, lucian]) a.brain = null;
  const face = (a: Actor, to: Point): void => void (a.angle = Math.atan2(to.y - a.y, to.x - a.x));
  face(h, lucian);
  face(lucian, h);
  s.meanwhile(s.lead(d, [{ x: door.x - 2.2, y: door.y + 1.6 }], 3));
  s.meanwhile(s.lead(ewan, [{ x: door.x + 3, y: door.y + 1.7 }], 3));
  s.look({ x: door.x + 0.6, y: door.y + 0.6 });
  yield* s.wait(1.4);
  yield* s.talk('midstad_door');
  w.scene = true;
  screen.black('');
  yield* s.wait(1.2);
  screen.go('midstad_hall', 'start');
  yield* s.wait(99);
}

/** On the cart: the first sight of it, the camera over the walls, and a gate that opens for its king. */
function* arrive(s: Story, gate: Point): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  const city = w.map.data.city!;
  const { fort } = city;
  h.team = 'folk';
  screen.film(true);
  w.scene = true;
  s.mark('start');
  screen.doors('outer', true);
  const road = new Road((M.road as number[][]).map(([x, y]) => ({ x: x!, y: y! })));
  const column = new Column(w, road, M.head);
  const carts = [0, 1, 2].map((i) => {
    const wagon = column.add(w.join('wagon', '', 'folk', 0, 0, 400), i * 6.2, 0);
    wagon.r = 0.7;
    return wagon;
  });
  // The king's cart goes in first
  const [first] = carts as [Actor, Actor, Actor];
  column.seat(s.call('lucian_cart', 'lucian_cart', 'folk', 0, 0, 120), first, -0.45, -0.2);
  column.seat(h, first, -1.05, 0.12, 'idle');
  column.seat(s.call('ewan_cart', 'ewan', 'folk', 0, 0, 120), first, -1.7, 0.26, 'idle');
  column.seat(s.call('decimus_cart', 'decimus_armed', 'folk', 0, 0, 120), first, -1.72, -0.28, 'idle');
  for (const [i, who] of ['citizen_b', 'citizen_a', 'citizen_c', 'citizen_d', 'highlander_calm', 'citizen_e'].entries()) column.seat(w.join(who, '', 'folk', 0, 0, 40), carts[1 + (i % 2)]!, -0.45 - Math.floor(i / 2) * 0.55, i % 4 < 2 ? 0.2 : -0.2, who === 'highlander_calm' ? 'sit' : 'idle');
  // Everybody got away on a cart, so everybody arrives on one. The more were saved, the longer the line
  const more = ['highlander_calm_f', 'farm_woman', 'highlander_calm', 'citizen_d', 'highlander_calm', 'citizen_e'];
  if (Number(flags.survivors ?? 0) >= 10) more.push('farmer_spear', 'farm_elder', 'farm_woman', 'farmer_bow', 'citizen_a', 'highlander_calm_f');
  for (let i = 0; i < more.length; i++) {
    if (i % 6 === 0) {
      carts.push(column.add(w.join('wagon', '', 'folk', 0, 0, 400), carts.length * 6.2, 0));
      carts.at(-1)!.r = 0.7;
    }
    column.seat(w.join(more[i]!, '', 'folk', 0, 0, 40), carts.at(-1)!, -0.45 - (i % 3) * 0.55, i % 6 < 3 ? 0.2 : -0.2, i % 2 ? 'sit' : 'idle');
  }
  const guards = [[-3.9, 'highlander_b'], [3.9, 'highlander_a']].map(([dx, who]) => {
    const a = w.join(String(who), '', 'folk', gate.x + Number(dx), gate.y + 2.2, 60, new Bystander({ x: gate.x + Number(dx), y: gate.y + 2.2 }, SOUTH));
    a.angle = SOUTH;
    return a;
  });
  const mine = [...w.actors].filter((a) => a !== h);
  const life = populate(s, city);
  life.crowd(true);
  settle(w);

  let pace = M.pace;
  let over = false;
  s.meanwhile((function* (): Script {
    while (!over) {
      column.tick(1e9, pace);
      yield;
    }
  })());
  const eye = (): Point => ({ x: first.x, y: first.y - 2.4 });
  s.look(eye());
  yield* s.wait(1);
  screen.black(null);
  screen.caption('caption.road1');
  yield* s.wait(3, () => s.look(eye()));
  screen.caption(null);
  yield* s.until(() => {
    s.look(eye());
    return column.s > M.see || s.skipped;
  });
  // Over the last hill: the wall, and the roofs behind it
  screen.zoom(M.near, 3);
  screen.music('midstad_reveal');
  const [low, high] = [eye(), { x: (first.x + gate.x) / 2, y: gate.y + 9 }];
  yield* s.wait(3, (left) => {
    const k = 1 - left / 3;
    const e = k * k * (3 - 2 * k);
    s.look({ x: low.x + (high.x - low.x) * e, y: low.y + (high.y - low.y) * e });
  });
  pace = 0.001;
  yield* s.recite('midstad_see');

  // ---- Up, over the outer wall, and slowly to the middle: walls inside walls inside walls
  const from = high;
  const stops = [[from.x, from.y], [gate.x, gate.y - 4], [fort.cx, fort.cy + 62], [fort.cx, fort.cy + 8]] as const;
  screen.zoom(M.high, M.rise);
  yield* s.wait(M.over, (left) => {
    const k = 1 - left / M.over;
    // Off to a slow start, slower again over the palace
    const e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2;
    const n = e * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(n));
    const q = n - i;
    const [a, b] = [stops[i]!, stops[i + 1]!];
    s.look({ x: a[0] + (b[0] - a[0]) * q, y: a[1] + (b[1] - a[1]) * q });
  });
  screen.news(t('area.midstad'), t('area.midstad.line'));
  yield* s.wait(M.hold);
  screen.black('');
  yield* s.wait(1);
  screen.zoom(1, 0);

  // ---- At the gate
  column.s = M.stop;
  for (const m of [...column.wagons, ...column.walkers]) {
    const p = road.at(column.s - m.back, m.side);
    m.a.put(p.x, p.y);
  }
  s.look({ x: gate.x, y: gate.y + 3 });
  yield* s.wait(0.4);
  s.look({ x: gate.x, y: gate.y + 3 });
  screen.black(null);
  yield* s.wait(0.9);
  guards[0]!.say('Who goes there?', 1.8);
  yield* s.wait(1.9);
  yield* s.recite('midstad_gate');
  s.shake(4);
  screen.doors('outer', false);
  yield* s.wait(1);
  for (const a of guards) a.angle = a.x < gate.x ? 0 : Math.PI;
  pace = M.pace;
  let patience = 9;
  yield* s.until(() => {
    s.look({ x: gate.x, y: Math.min(gate.y + 3, first.y - 1) });
    return first.y < gate.y - 3 || s.skipped || (patience -= TICK) < 0;
  });
  screen.black('');
  yield* s.wait(1.3);
  over = true;
  h.riding = null;
  for (const a of w.actors) if (a !== h) a.gone = true;
  void mine;
}
