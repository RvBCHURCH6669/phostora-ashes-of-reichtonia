import type { Character } from '../core/character';
import { bake, type Picture } from './bake';
import { figureDef, heroDef, strip, type Side } from './defs';
import { hero, portrait, STAND } from './hero';

/** Something to draw, written down so it can be sent to a worker. */
export type Job =
  | { kind: 'strip'; who: string | Character; clip: string; side: Side }
  | { kind: 'portrait'; who: Character; size: number; whole: boolean }
  | { kind: 'stand'; who: Character; armed: boolean; w: number; h: number; ox: number; oy: number; ppm: number; facing: number };
export type Done = { strip: ReturnType<typeof strip>; portrait: Pick<Picture, 'w' | 'h' | 'px'>; stand: Pick<Picture, 'w' | 'h' | 'px'> };

export function doJob(job: Job): Done[Job['kind']] {
  if (job.kind === 'strip') return strip(typeof job.who === 'string' ? figureDef(job.who) : heroDef(job.who), job.clip, job.side);
  const p = job.kind === 'portrait' ? portrait(job.who, job.size, { whole: job.whole, armed: job.whole }) : bake(hero(job.who, STAND, { fine: true, armed: job.armed }), { ...job, camera: 0.13 });
  return { w: p.w, h: p.h, px: p.px };
}
