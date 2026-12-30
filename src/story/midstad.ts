import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import { Column, Road } from './road';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;
const M = story.midstad;

/** The end of the long road: a city of walls inside walls, and a gate that opens for its king. */
export function* midstad(s: Story): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  h.unarmed = false;
  h.team = 'folk';
  h.cap = 5;
  screen.film(true);
  w.scene = true;
  s.mark('start');
  const road = new Road((M.road as number[][]).map(([x, y]) => ({ x: x!, y: y! })));
  const column = new Column(w, road, M.head);
  const carts = [0, 1, 2].map((i) => {
    const wagon = column.add(w.join('wagon', '', 'folk', 0, 0, 400), i * 6.2, 0);
    wagon.r = 0.7;
    return wagon;
  });
  // The king's cart goes in first
  const [first] = carts as [Actor, Actor, Actor];
  const lucian = column.seat(s.call('lucian', 'lucian_cart', 'folk', 0, 0, 120), first, -0.45, -0.2);
  column.seat(h, first, -1.05, 0.12, 'idle');
  const ewan = column.seat(s.call('ewan', 'ewan', 'folk', 0, 0, 120), first, -1.7, 0.26, 'idle');
  const d = column.seat(s.call('decimus', 'decimus_armed', 'folk', 0, 0, 120), first, -1.72, -0.28, 'idle');
  for (const [i, who] of ['citizen_b', 'citizen_a', 'citizen_c', 'citizen_d', 'highlander_calm', 'citizen_e'].entries()) column.seat(w.join(who, '', 'folk', 0, 0, 40), carts[1 + (i % 2)]!, -0.45 - Math.floor(i / 2) * 0.55, i % 4 < 2 ? 0.2 : -0.2, who === 'highlander_calm' ? 'sit' : 'idle');
  const walkers = ['highlander_calm_f', 'farm_woman', 'highlander_calm', 'citizen_d', 'highlander_calm', 'citizen_e', 'highlander_calm_f'];
  if (Number(flags.survivors ?? 0) >= 10) walkers.push('farmer_spear', 'farm_elder', 'farm_woman', 'farmer_bow', 'citizen_a');
  walkers.forEach((who, i) => column.add(w.join(who, '', 'folk', 0, 0, 40), 4 + i * 1.7, (i % 2 ? 1.5 : -1.5) * (1 + (i % 3) * 0.15)));
  // Those who keep the gate, and those who came before us
  const stand = (who: string, x: number, y: number, face: number): Actor => {
    const a = w.join(who, '', 'folk', x, y, 60, new Bystander({ x, y }, face));
    a.angle = face;
    return a;
  };
  const guards = [stand('highlander_calm', 38.6, 50.2, SOUTH), stand('highlander_calm_f', 45.4, 50.2, SOUTH)];
  for (const [who, x, y, face] of [['citizen_b', 34, 54.4, 0.4], ['citizen_c', 32, 55.8, 0.2], ['citizen_a', 51, 54.6, 2.6], ['piper', 57, 57.6, 3], ['farm_elder', 59, 58.4, 2.8], ['citizen_d', 28.4, 53.4, 0.6]] as const) stand(who, x, y, face);

  let pace = M.pace;
  s.meanwhile((function* (): Script {
    while (true) {
      column.tick(1e9, pace);
      yield;
    }
  })());
  const eye = (): void => s.look({ x: first.x, y: first.y - 3 });
  eye();
  yield* s.wait(1);
  screen.black(null);
  screen.caption('caption.road1');
  yield* s.wait(3.4, eye);
  screen.caption(null);
  yield* s.until(() => {
    eye();
    return column.s > M.see;
  });
  yield* s.talk('midstad_see');
  w.scene = true;

  // ---- The camera goes ahead, up the hill, ring after ring
  const from = { x: first.x, y: first.y - 3 };
  yield* s.wait(M.up, (left) => {
    const k = 1 - left / M.up;
    const e = k * k * (3 - 2 * k);
    s.look({ x: from.x + (M.city[0]! - from.x) * e, y: from.y + (M.city[1]! - from.y) * e });
  });
  screen.news(t('area.midstad_gate'), t('area.midstad_gate.line'));
  s.shake(2);
  yield* s.wait(M.hold);
  const low = { x: 42, y: 49 };
  yield* s.wait(1.8, (left) => {
    const e = 1 - left / 1.8;
    s.look({ x: M.city[0]! + (low.x - M.city[0]!) * e, y: M.city[1]! + (low.y - M.city[1]!) * e });
  });
  pace = 0.001;
  yield* s.until(() => true);
  guards[0]!.say('Who goes there?', 1.8);
  yield* s.wait(1.9);
  yield* s.talk('midstad_gate');
  w.scene = true;
  s.shake(4);
  screen.doors('gate', false);
  yield* s.wait(1);
  for (const a of guards) a.angle = a.x < 42 ? 0 : Math.PI;
  pace = M.pace;
  yield* s.until(() => {
    s.look({ x: 42, y: Math.min(50, first.y - 1) });
    return first.y < 47.4;
  });
  screen.black('');
  yield* s.wait(1.8);
  screen.end();
  yield* s.wait(99);
  void lucian;
  void ewan;
  void d;
}
