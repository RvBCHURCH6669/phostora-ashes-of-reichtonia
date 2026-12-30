import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import type { Actor } from '../entities/actor';
import type { Script, Story } from './story';

/** Two people with a stretcher between them, and somebody on it. */
export interface Litter {
  man: Actor;
  front: Actor;
  back: Actor;
}
/** How far the carriers stand from the middle, in metres. */
const REACH = 1.28;

/** An Azure Guard in front, a legionary behind, and the Emperor of Reichtonia between them. */
export function litter(s: Story, at: Point, angle: number): Litter {
  const l: Litter = {
    man: s.call('joseph', 'joseph_carried', 'folk', at.x, at.y, 90),
    front: s.call('guide', 'bearer_azure', 'folk', at.x, at.y, 90),
    back: s.call('bearer', 'bearer_legion', 'folk', at.x, at.y, 90),
  };
  for (const a of [l.man, l.front, l.back]) {
    a.brain = null;
    a.ghost = true;
    a.angle = angle;
  }
  settle(l, 'hold');
  for (const a of [l.man, l.front, l.back]) a.put(a.x, a.y);
  return l;
}

function settle(l: Litter, step: string): void {
  const { man, front, back } = l;
  const c = Math.cos(man.angle);
  const n = Math.sin(man.angle);
  for (const [a, k] of [[front, REACH], [back, -REACH]] as const) {
    a.x = man.x + c * k;
    a.y = man.y + n * k;
    a.angle = man.angle;
    a.play(step, 1);
  }
  man.play(step === 'haul' ? 'walk' : 'idle');
}

/** They carry the stretcher along a few places, turning slowly, because of him. */
export function* bear(s: Story, l: Litter, way: readonly Point[], speed: number): Script {
  const { man } = l;
  for (const p of way) {
    if (s.skipped) man.put(p.x, p.y);
    for (let patience = 14; Math.hypot(p.x - man.x, p.y - man.y) > 0.3 && patience > 0; patience -= TICK) {
      const to = Math.atan2(p.y - man.y, p.x - man.x);
      const off = Math.atan2(Math.sin(to - man.angle), Math.cos(to - man.angle));
      man.angle += Math.max(-2.6 * TICK, Math.min(2.6 * TICK, off));
      const v = speed * Math.max(0.25, Math.cos(off));
      man.x += Math.cos(to) * v * TICK;
      man.y += Math.sin(to) * v * TICK;
      settle(l, 'haul');
      yield;
    }
  }
  settle(l, 'hold');
}
