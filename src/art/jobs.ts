import type { Character } from '../core/character';
import { bake, type Picture } from './bake';
import { figureDef, heroDef, strip, type Side } from './defs';
import { hero, portrait, STAND } from './hero';
import { building, type BuildingPicture, type BuildingPlan } from './buildings';
import { midstad } from '../core/midstadData';
import { city, type CityPlan } from '../world/city';
import { mapData } from '../world/maps';
import { paintGround } from './cityGround';
import { paintPort } from './portGround';
import { bridgePieces, rockPieces, stairPieces, wallStrip, type Piece } from './cityWalls';

/** Something to draw, written down so it can be sent to a worker. */
export type Job =
  | { kind: 'strip'; who: string | Character; clip: string; side: Side }
  | { kind: 'portrait'; who: Character; size: number; whole: boolean }
  | { kind: 'stand'; who: Character; armed: boolean; w: number; h: number; ox: number; oy: number; ppm: number; facing: number }
  | { kind: 'house'; plan: BuildingPlan }
  /** Strips of the walls of Midstad, or, from -1, the stairs, the rock and the bridges. */
  | { kind: 'walls'; night: number; from: number; to: number }
  /** Without a night it is the ground of the map with this name. */
  | { kind: 'ground'; map?: string; night: number; x: number; y: number; w: number; h: number; coarse: number };
export type Done = { house: BuildingPicture; walls: Piece[]; ground: Uint8ClampedArray; strip: ReturnType<typeof strip>; portrait: Pick<Picture, 'w' | 'h' | 'px'>; stand: Pick<Picture, 'w' | 'h' | 'px'> };

export function doJob(job: Job): Done[Job['kind']] {
  if (job.kind === 'strip') return strip(typeof job.who === 'string' ? figureDef(job.who) : heroDef(job.who), job.clip, job.side);
  if (job.kind === 'house') return building(job.plan);
  if (job.kind === 'walls') {
    const c = city(midstad as unknown as CityPlan, job.night);
    if (job.from < 0) return [...stairPieces(c), ...rockPieces(c), ...bridgePieces(c)];
    return Array.from({ length: job.to - job.from + 1 }, (_, i) => wallStrip(c, job.from + i)).flat();
  }
  if (job.kind === 'ground') {
    const px = job.map ? paintPort(mapData(job.map), job.x, job.y, job.w, job.h) : paintGround(city(midstad as unknown as CityPlan, job.night), job.x, job.y, job.w, job.h);
    if (job.coarse < 2) return px;
    const [w, h] = [job.w / 2, job.h / 2];
    const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set(px.subarray((y * 2 * job.w + x * 2) * 4, (y * 2 * job.w + x * 2) * 4 + 4), (y * w + x) * 4);
    return out;
  }
  const p = job.kind === 'portrait' ? portrait(job.who, job.size, { whole: job.whole, armed: job.whole }) : bake(hero(job.who, STAND, { fine: true, armed: job.armed }), { ...job, camera: 0.13 });
  return { w: p.w, h: p.h, px: p.px };
}
