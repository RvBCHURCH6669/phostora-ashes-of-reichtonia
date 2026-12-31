import type { Point } from '../core/settings';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import type { City } from '../world/city';
import { populate, settle } from './citizens';
import { barley, Fallen } from './fallen';
import { party } from './party';
import { stand } from './siege';
import type { Script, Story } from './story';

export interface DayPlan {
  day: number;
  /** Where the hero wakes up. */
  start: number[];
  /** Where the night begins. */
  goal: number[];
  /** Key of the goal line. */
  aim: string;
  light: number;
  traders: Record<string, number[]>;
  /** Somebody who knows of something that was left behind in a lost ring. */
  sergeant?: number[];
  /** Talks: id, who, x, y, and "once" if they have a long story to tell. */
  folk: (string | number)[][];
}

/** The nearest place where somebody can stand. */
export function free(s: Story, x: number, y: number): Point {
  const { map } = s.world;
  for (let r = 0; r < 6; r += 0.5) for (let i = 0; i < 12; i++) {
    const p = { x: x + Math.cos(i * 0.524) * r, y: y + Math.sin(i * 0.524) * r, z: 0 };
    if (map.blocks(p.x, p.y) || map.rise(p.x, p.y) > 0.4) continue;
    const q = { ...p };
    if (!map.collide(q, 0.4)) return { x: p.x, y: p.y };
  }
  return { x, y };
}
const FACES: Record<string, string> = { smith: 'mid_smith', healer: 'mid_nurse', supplies: 'quartermaster', seer: 'old_seer' };

/** One day between two nights: sleep, talk, buy, and walk to the wall when you are ready. */
export function* day(s: Story, city: City, K: DayPlan, scenes?: (s: Story, city: City, friends: { decimus: Actor; ewan: Actor }) => void): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  h.team = 'hero';
  h.riding = null;
  h.load = '';
  h.put(K.start[0]!, K.start[1]!);
  h.z = w.map.rise(h.x, h.y);
  h.angle = Math.PI / 2;
  w.quietPlace = true;
  w.wallTop = false;
  w.torch = null;
  w.lamps = [];
  screen.sky(K.light);
  s.look(null);
  const friends = party(s, [[-1.3, 0.8], [1.4, 0.9]]);
  // A night's sleep, or what they call one
  h.refill();
  h.powers.rest();
  populate(s, city, K.day < 15);
  settle(w);
  s.mark(`day${K.day}`);
  flags.supplies = Number(flags.supplies ?? 0);
  screen.music('midstad');
  screen.film(false);
  yield* s.wait(0.5);
  screen.black(null);
  w.scene = false;
  screen.news(t('siege.day', { n: K.day }), t(`day${K.day}.line`));
  for (const [kind, at] of Object.entries(K.traders)) {
    const p = free(s, at[0]!, at[1]!);
    const a = w.join(FACES[kind]!, '', 'folk', p.x, p.y, 60, new Bystander(p, Math.PI / 2));
    a.angle = Math.PI / 2;
    s.trade(a, kind as 'smith');
    w.marks.push({ x: p.x, y: p.y, kind: 'house' });
  }
  for (const [id, who, x, y, once] of K.folk) {
    const p = free(s, Number(x), Number(y));
    stand(s, String(id), String(who), p.x, p.y, Math.PI / 2, once === 'once');
  }
  // What is lost is shut off, and everybody can see it
  const fallen = new Fallen(s, city);
  fallen.close();
  s.meanwhile(fallen.watch({ x: K.start[0]!, y: K.start[1]! }));
  if (K.sergeant) {
    const p = free(s, K.sergeant[0]!, K.sergeant[1]!);
    const a = w.join('mid_sergeant', '', 'folk', p.x, p.y, 60, new Bystander(p, -Math.PI / 2));
    barley(s, fallen, a, free(s, K.goal[0]! + 1.5, K.goal[1]! - 3));
  }
  fireside(s, city, K, friends);
  scenes?.(s, city, friends);
  s.aim(K.aim);
  const goal = { x: K.goal[0]!, y: K.goal[1]! };
  w.beacon = goal;
  let go = false;
  s.offer(goal.x, goal.y, 2.6, 'use.night', () => (go = true));
  yield* s.until(() => go);
  w.scene = true;
  screen.black('');
  yield* s.wait(1.3);
  s.hush();
  yield* s.wait(0.1);
}

/** A fire, two old enemies, and a piece of bread. Every day there is time for that once. */
function fireside(s: Story, city: City, K: DayPlan, { decimus: d, ewan }: { decimus: Actor; ewan: Actor }): void {
  const { world: w, screen } = s;
  const h = w.hero;
  const [x, y] = city.hurt.hearth!;
  const at = { x: x!, y: y! };
  const mark = { x: at.x, y: at.y - 0.2, kind: 'village' as const };
  w.marks.push(mark);
  const use = { x: at.x, y: at.y, r: 2.4, label: 'use.sit', act: () => s.meanwhile((function* (): Script {
    w.uses = w.uses.filter((u) => u !== use);
    w.marks = w.marks.filter((m) => m !== mark);
    w.scene = true;
    screen.film(true);
    d.brain = ewan.brain = null;
    s.look({ x: at.x, y: at.y - 0.4 });
    screen.zoom(0.8, 2);
    s.meanwhile(s.lead(h, [{ x: at.x - 0.3, y: at.y + 2 }], 2.6));
    s.meanwhile(s.lead(d, [{ x: at.x - 1.5, y: at.y }], 3.4));
    s.meanwhile(s.lead(ewan, [{ x: at.x + 1.5, y: at.y }], 3.4));
    yield* s.wait(2.2);
    h.angle = -Math.PI / 2;
    d.angle = 0;
    ewan.angle = Math.PI;
    yield* s.talk(`day${K.day}_fire`);
    screen.zoom(1, 1.4);
    s.look(null);
    h.learn(w, D.fireXp);
    party(s, [[-1.3, 0.6], [1.3, 0.6]]);
    screen.film(false);
    w.scene = false;
  })()) };
  w.uses.push(use);
}
export const plan = (n: number): DayPlan => (D.days as unknown as Record<string, DayPlan>)[String(n)]!;
