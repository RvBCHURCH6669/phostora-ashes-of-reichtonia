import type { Character } from '../core/character';
import { bake, type Picture } from './bake';
import { DOWN, figureDef, heroDef, SIDE, strip, thinned, UP, type Bytes } from './defs';
import { lay, type Sheet } from './sheet';
import { hero, portrait, STAND } from './hero';
import { building, type BuildingPicture, type BuildingPlan } from './buildings';
import { midstad } from '../core/midstadData';
import { city, type CityPlan } from '../world/city';
import type { MapData } from '../world/map';
import { mapData } from '../world/maps';
import { paintGround } from './cityGround';
import { paintCountry, type Country } from './country';
import { paintPort } from './portGround';
import { bridgePieces, rockPieces, stairPieces, wallStrip, type Piece } from './cityWalls';
import { reel, type ReelJob, type ReelPicture } from './reel';

/** Something to draw, written down so it can be sent to a worker. */
export type Job =
  /** Every move of somebody from every side, already on one sheet. */
  | { kind: 'figure'; who: string | Character; thin: boolean }
  | { kind: 'portrait'; who: Character; size: number; whole: boolean }
  | { kind: 'stand'; who: Character; armed: boolean; w: number; h: number; ox: number; oy: number; ppm: number; facing: number }
  | { kind: 'house'; plan: BuildingPlan }
  /** A move for one of the great films. */
  | ({ kind: 'reel' } & ReelJob)
  /** Strips of the walls of Midstad, or, from -1, the stairs, the rock and the bridges. */
  | { kind: 'walls'; night: number; from: number; to: number }
  /** Without a night it is the ground of the map with this name. */
  /** A piece of open country, with the water in it. */
  | { kind: 'country'; map: string; night: number; open: boolean; x: number; y: number; w: number; h: number; coarse: number }
  | { kind: 'ground'; map?: string; night: number; x: number; y: number; w: number; h: number; coarse: number };
/** Which pictures of the sheet belong to which move: its name, and for every step the number of the body and of what shines on it, or -1. */
export interface FigureSheet extends Sheet {
  moves: { name: string; steps: [number, number][] }[];
}
export type Done = { figure: FigureSheet; reel: ReelPicture; country: Country; house: BuildingPicture; walls: Piece[]; ground: Uint8ClampedArray; portrait: Pick<Picture, 'w' | 'h' | 'px'>; stand: Pick<Picture, 'w' | 'h' | 'px'> };

/** Every second pixel of every second row. */
function half<T extends Uint8Array | Uint8ClampedArray>(px: T, w: number, h: number, out: T): T {
  for (let y = 0; y < h >> 1; y++) for (let x = 0; x < w >> 1; x++) for (let k = 0; k < 4; k++) out[(y * (w >> 1) + x) * 4 + k] = px[(y * 2 * w + x * 2) * 4 + k]!;
  return out;
}
/** The place that was asked for last. Growing a forest again for every piece of it would take too long. */
let grown: { key: string; map: MapData } | null = null;

function figure(who: string | Character, thin: boolean): FigureSheet {
  const full = typeof who === 'string' ? figureDef(who) : heroDef(who);
  const def = thin ? { ...full, clips: Object.fromEntries(Object.entries(full.clips).map(([k, c]) => [k, thinned(c)])) } : full;
  const pictures: Bytes[] = [];
  const moves: FigureSheet['moves'] = [];
  for (const clip of Object.keys(def.clips)) for (const side of def.sides ?? ([DOWN, SIDE, UP] as const)) {
    moves.push({ name: `${clip}/${side}`, steps: strip(full, clip, side, thin).map((p) => [pictures.push(p.body) - 1, p.glow ? pictures.push(p.glow) - 1 : -1]) });
  }
  return { ...lay(pictures), moves };
}

export function doJob(job: Job): Done[Job['kind']] {
  if (job.kind === 'figure') return figure(job.who, job.thin);
  if (job.kind === 'house') return building(job.plan);
  if (job.kind === 'reel') return reel(job);
  if (job.kind === 'walls') {
    const c = city(midstad as unknown as CityPlan, job.night);
    if (job.from < 0) return [...stairPieces(c), ...rockPieces(c), ...bridgePieces(c)];
    return Array.from({ length: job.to - job.from + 1 }, (_, i) => wallStrip(c, job.from + i)).flat();
  }
  if (job.kind === 'country') {
    const key = `${job.map}/${job.night}/${job.open}`;
    if (grown?.key !== key) grown = { key, map: mapData(job.map, job.night, job.open) };
    const c = paintCountry(grown.map, job.x, job.y, job.w, job.h);
    if (job.coarse < 2) return c;
    const n = (job.w >> 1) * (job.h >> 1) * 4;
    return { px: half(c.px, job.w, job.h, new Uint8ClampedArray(n)), wet: c.wet && half(c.wet, job.w, job.h, new Uint8Array(n)) };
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
