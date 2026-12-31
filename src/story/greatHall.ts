import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import { party } from './party';
import { onward, stand } from './siege';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;

/** The great hall of Midstad: soup, a chair nobody wants to sit in, and a very simple plan. */
export function* greatHall(s: Story): Script {
  if (s.place === 'day50') return yield* lastDay(s);
  const { world: w, screen } = s;
  const h = w.hero;
  h.unarmed = false;
  h.cap = 6;
  h.put(14, 37);
  h.angle = NORTH;
  const { decimus: d, ewan } = party(s, [[-1.2, 0.5], [1.2, 0.6]]);
  const lucian = s.call('lucian', 'lucian', 'folk', 16.2, 13.4, 120, new Bystander({ x: 16.2, y: 13.4 }, SOUTH));
  const aila = s.call('aila', 'captain_aila', 'folk', 12, 14, 120, new Bystander({ x: 12, y: 14 }, 0));
  const pike = s.call('pike', 'quartermaster', 'folk', 18.6, 14.4, 60, new Bystander({ x: 18.6, y: 14.4 }, Math.PI));
  // Everybody who still has a place at a table
  const eat = ['mid_old', 'mid_tam', 'mid_weaver', 'highlander_calm', 'mid_drover', 'highlander_calm_f', 'mid_lass', 'citizen_b', 'mid_monk', 'highlander_calm', 'mid_widow', 'citizen_c'];
  eat.forEach((who, i) => {
    const [x, y] = [i % 2 ? 20.6 : 7.4, 17.4 + Math.floor(i / 4) * 5];
    const a = w.join(who, '', 'folk', x + ((i >> 1) % 2 ? 1.1 : -0.9), y + (i % 4 < 2 ? -1.15 : 1.15), 60, null);
    a.angle = i % 4 < 2 ? SOUTH : NORTH;
    a.brain = new Bystander({ x: a.x, y: a.y }, a.angle);
  });
  for (const [x, y, who] of [[9, 36.6, 'highlander_a'], [19, 36.6, 'highlander_b']] as const) w.join(who, '', 'folk', x, y, 60, new Bystander({ x, y }, NORTH)).angle = NORTH;
  s.mark('start');
  screen.music('flask');
  w.scene = true;
  screen.film(true);
  s.look({ x: 14, y: 15 });
  screen.zoom(1.5, 0);
  yield* s.wait(0.5);
  screen.black(null);
  screen.zoom(1, 5);
  yield* s.wait(1.6);
  for (const a of [d, ewan]) a.brain = null;
  s.meanwhile(s.lead(h, [{ x: 14, y: 24 }, { x: 14.2, y: 16.4 }], 3.4));
  s.meanwhile(s.lead(d, [{ x: 12.6, y: 25 }, { x: 12.6, y: 17.2 }], 3.4));
  s.meanwhile(s.lead(ewan, [{ x: 15.6, y: 25 }, { x: 15.9, y: 17.2 }], 3.4));
  yield* s.wait(7.4);
  const face = (a: Actor, x: number, y: number): void => void (a.angle = Math.atan2(y - a.y, x - a.x));
  for (const a of [h, d, ewan]) face(a, lucian.x, lucian.y);
  face(lucian, h.x, h.y);
  s.look({ x: 14.6, y: 15.6 });
  yield* s.talk('hall_plan');
  w.scene = false;
  screen.film(false);
  s.look(null);
  party(s, [[-1.2, 0.5], [1.2, 0.6]]);
  s.once(lucian, 'hall_lucian_chair');
  s.once(aila, 'hall_aila');
  s.once(pike, 'hall_pike');
  stand(s, 'hall_morag', 'old_seer', 9.6, 11.8, SOUTH, true);
  s.aim('goal.sleep');
  const bed = { x: 14, y: 37.4 };
  w.beacon = bed;
  let go = false;
  s.offer(bed.x, bed.y, 2, 'use.sleep', () => (go = true));
  yield* s.until(() => go);
  w.scene = true;
  screen.black('');
  yield* s.wait(1.2);
  yield* onward(s, 'day1', 0);
}

/** Day 50. The hall is the last house that is left, and everybody writes their name on it. */
function* lastDay(s: Story): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  h.unarmed = false;
  h.put(14, 35.4);
  h.angle = NORTH;
  h.refill();
  h.powers.rest();
  const { decimus: d, ewan } = party(s, [[-1.6, -0.6], [1.6, -0.5]]);
  const bed = (who: string, x: number, y: number): Actor => {
    const a = w.join(who, '', 'folk', x, y - 0.05, 60);
    a.ghost = true;
    a.play('death');
    a.clipT = 9;
    return a;
  };
  // Where people ate, people lie
  [[6.4, 17], [6.4, 20.4], [6.4, 23.8], [21.6, 17], [21.6, 20.4], [21.6, 23.8]].forEach(([x, y]) => bed('wounded', x!, y!));
  const boy = bed('dying_boy', 9.4, 27.4);
  boy.play('idle', 0.3);
  const nurse = stand(s, '', 'mid_nurse', 10.8, 27, Math.PI);
  stand(s, '', 'mid_nurse', 8, 20.8, 0);
  const aila = stand(s, '', 'captain_aila', 16.6, 31.4, Math.PI);
  const lucian = s.call('lucian', 'lucian', 'folk', 17.4, 12.2, 120, new Bystander({ x: 17.4, y: 12.2 }, SOUTH));
  for (const [x, y, who, a] of [[4.6, 12.4, 'highlander_a', NORTH], [7.4, 11.4, 'highlander_f', NORTH], [22.6, 11.6, 'highlander_b', NORTH], [20, 11.4, 'mid_tam', NORTH], [12, 34, 'mid_smith', 0]] as const) w.join(who, '', 'folk', x, y, 60, new Bystander({ x, y }, a)).angle = a;
  s.mark('day50');
  screen.music('flask');
  yield* s.wait(0.4);
  screen.black(null);
  w.scene = false;
  screen.news(t('siege.day', { n: 50 }), t('day50.line'));
  yield* s.wait(3);
  yield* s.talk('day50_start');
  const kinds = ['healer', 'smith'] as const;
  s.trade(stand(s, '', 'mid_nurse', 20.4, 27.6, Math.PI), kinds[0]);
  s.trade(stand(s, '', 'mid_smith', 17.4, 34, Math.PI), kinds[1]);
  s.once(lucian, 'day50_lucian');
  s.once(aila, 'day50_aila');

  // ---- The names. Everybody writes one, so that somebody will know that they were here
  let named = false;
  s.aim('goal.names');
  const wall = { x: 8.8, y: 10.6 };
  w.marks.push({ x: wall.x, y: wall.y, kind: 'task' }, { x: 10.4, y: 28.2, kind: 'task' });
  const use = (x: number, y: number, r: number, label: string, act: () => void): void => {
    const u = { x, y, r, label, act: (): void => {
      w.uses = w.uses.filter((q) => q !== u);
      w.marks = w.marks.filter((m) => Math.hypot(m.x - x, m.y - y) > 1.5);
      act();
    } };
    w.uses.push(u);
  };
  use(wall.x, wall.y + 0.8, 2.2, 'use.names', () => s.meanwhile((function* (): Script {
    screen.film(true);
    w.scene = true;
    d.brain = ewan.brain = null;
    s.look({ x: 9.4, y: 10.8 });
    screen.zoom(0.85, 2);
    s.meanwhile(s.lead(h, [{ x: 9, y: 11.4 }], 2.4));
    s.meanwhile(s.lead(d, [{ x: 7, y: 11.3 }], 3));
    s.meanwhile(s.lead(ewan, [{ x: 11, y: 11.4 }], 3));
    yield* s.wait(2);
    for (const a of [h, d, ewan]) a.angle = NORTH;
    d.play('attack', 0.4, true);
    yield* s.wait(1.2);
    yield* s.talk('day50_names');
    w.scene = true;
    h.play('attack', 0.35, true);
    yield* s.wait(2.4);
    screen.zoom(1, 1.4);
    s.look(null);
    party(s, [[-1.4, 0.8], [1.4, 0.8]]);
    screen.film(false);
    w.scene = false;
    named = true;
    s.mark('day50');
  })()));
  use(10.4, 28, 1.9, 'use.talk', () => s.meanwhile((function* (): Script {
    screen.film(true);
    w.scene = true;
    nurse.brain = null;
    s.look({ x: 9.8, y: 27 });
    screen.zoom(0.72, 3);
    s.meanwhile(s.lead(h, [{ x: 9.9, y: 28.3 }], 2));
    yield* s.wait(1.6);
    h.angle = NORTH;
    const before = Number(flags.held_hand ?? 0);
    yield* s.talk('day50_boy');
    w.scene = true;
    if (Number(flags.held_hand ?? 0) > before) {
      h.play('pray');
      screen.heart(0.3);
      yield* s.wait(4);
      screen.heart(0.14);
      yield* s.wait(3.4);
      screen.heart(0);
      yield* s.wait(3);
      yield* s.talk('day50_boy_after');
      w.scene = true;
      w.hero.learn(w, 60);
    }
    screen.zoom(1, 1.6);
    s.look(null);
    screen.film(false);
    w.scene = false;
  })()));
  w.beacon = { x: wall.x, y: wall.y + 1 };
  yield* s.until(() => named);
  s.aim('goal.day50');
  const door = { x: 14, y: 37.4 };
  w.beacon = door;
  let go = false;
  s.offer(door.x, door.y, 2, 'use.night', () => (go = true));
  yield* s.until(() => go);
  w.scene = true;
  screen.black('');
  yield* s.wait(1.2);
  yield* onward(s, 'night50', 50);
}
