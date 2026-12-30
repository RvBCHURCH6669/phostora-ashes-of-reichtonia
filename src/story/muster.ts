import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import type { Actor } from '../entities/actor';
import { clansman, fighter, manyOf } from './clans';
import { Column, type Road } from './road';
import type { Story } from './story';

type Many = { low: number; medium: number; high: number };
/** Who comes along from each village, those with weapons first. */
export const PEOPLE: Record<string, string[]> = {
  erlen: ['citizen_b', 'farmer_spear', 'farm_woman', 'citizen_d'],
  kornau: ['farmer_bow', 'farm_woman', 'farmer_spear', 'citizen_a', 'citizen_e'],
  konrad: ['old_legionary', 'farm_woman', 'citizen_b'],
  stein: ['farm_elder', 'farmer_spear', 'farm_woman', 'citizen_d', 'farmer_bow'],
  hoch: ['farmer_bow', 'farmer_bow', 'farmer_spear', 'farmer_spear', 'farm_elder', 'farm_woman'],
};
const ARMED = new Set(['farmer_spear', 'farmer_bow', 'old_legionary']);

export interface Muster {
  column: Column;
  lucian: Actor;
  /** One more person walks along. They come from `at`, or have been there all the time. */
  enrol(who: string, at: Point | null): void;
}

/** Lucian and his people on the road: two wagons, Highlanders on both sides, and everybody who was saved on the way. */
export function muster(s: Story, road: Road, start: number, clans: Many, most: Many): Muster {
  const { world: w, flags } = s;
  const column = new Column(w, road, start);
  const lucian = column.add(s.call('lucian', 'lucian', 'folk', 0, 0, 120), 2.4, -0.7);
  for (let i = 0; i < 2; i++) {
    const wagon = column.add(w.join('wagon', '', 'folk', 0, 0, 400), 6.4 + i * 5.6, 0);
    wagon.r = 0.7;
    for (const [k, who] of (i ? ['citizen_c', 'highlander_calm', 'citizen_b'] : ['citizen_b', 'citizen_a', 'citizen_d']).entries()) column.seat(w.join(who, '', 'folk', 0, 0, 40), wagon, -0.45 - k * 0.52, k % 2 ? 0.2 : -0.18, who === 'highlander_calm' ? 'sit' : 'idle');
  }
  const guards = manyOf(clans);
  for (let i = 0; i < guards; i++) column.add(fighter(w, clansman(i), 0, 0, Math.PI, 5), 1 + i * (15 / guards), i % 2 ? 1.9 : -1.9);
  for (const [i, who] of ['citizen_e', 'citizen_c', 'citizen_a'].entries()) column.add(w.join(who, '', 'folk', 0, 0, 40), 9 + i * 3.2, i % 2 ? -1.1 : 1.1);
  let shown = 0;
  const room = manyOf(most);
  const enrol = (who: string, at: Point | null): void => {
    if (shown >= room) return;
    const back = 3.2 + (shown % 9) * 1.75;
    const side = (shown % 2 ? 1.25 : -1.25) * (1 + (shown % 3) * 0.22);
    shown++;
    const a = ARMED.has(who) ? fighter(w, who, at?.x ?? 0, at?.y ?? 0, Math.PI, 5) : w.join(who, '', 'folk', at?.x ?? 0, at?.y ?? 0, 40);
    column.add(a, back, side, !!at);
  };
  // Whoever came along before is still there
  for (const v of story.march.villages) if (flags[v.id]) for (const who of PEOPLE[v.id]!) enrol(who, null);
  return { column, lucian, enrol };
}
