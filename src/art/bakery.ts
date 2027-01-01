import { settings } from '../core/settings';
import type { MapData, MapObject } from '../world/map';
import type { BuildingPicture, BuildingPlan } from './buildings';
import type { Piece } from './cityWalls';
import { studio } from './studio';

// Draws everything large before a place opens: houses, city walls and the ground of Midstad. The work is shared out
// among the background workers, and houses that look the same are drawn only once.

export const planOf = (o: MapObject): BuildingPlan => ({ style: o.style as BuildingPlan['style'], w: Math.round(Number(o.w) * 16) / 16, d: Number(o.d), h: Math.round(Number(o.h) * 16) / 16, look: Number(o.look ?? 0), burn: Number(o.burn ?? 0), ...(o.flag ? { flag: String(o.flag) } : {}) });
export const planKey = (p: BuildingPlan): string => `${p.style}/${p.w}/${p.d}/${p.h}/${p.look}/${p.burn}/${p.flag ?? ''}`;

export interface GroundPart {
  x: number;
  y: number;
  w: number;
  h: number;
  px: Uint8ClampedArray;
  /** The water in it, with its depth. */
  wet?: Uint8Array | null;
}
/** The size of one piece of ground, in pixels. */
const PART = { w: 512, h: 384 };

export interface Baked {
  houses: Map<string, BuildingPicture>;
  walls: Piece[];
  ground: GroundPart[];
  /** How many pixels of the map one pixel of the ground covers. */
  coarse: number;
}

type Step = (done: number, all: number) => void;
/** One large place that is being drawn before anybody goes there. */
let early: { key: string; baked: Promise<Baked>; step: Step } | null = null;
/** The place where the hero was last. Whoever falls gets up in the same one, and nobody should wait for that. */
let last: { key: string; baked: Promise<Baked> } | null = null;
const keyOf = (map: MapData): string => `${map.id}/${map.city?.night ?? 0}/${!!map.open}/${settings.quality === 'low'}`;
/** Starts on a place while the story is still somewhere else, so that the way there is short. */
export function bakeAhead(map: MapData): void {
  if (early?.key === keyOf(map)) return;
  const e = { key: keyOf(map), step: (() => undefined) as Step, baked: null as unknown as Promise<Baked> };
  e.baked = bake(map, (n, all) => e.step(n, all));
  early = e;
}
/** `step` is called with every finished piece: how many are done, out of how many. */
export function bakeMap(map: MapData, step: Step): Promise<Baked> {
  const e = early;
  const key = keyOf(map);
  early = null;
  if (last?.key === key) return last.baked;
  last = null;
  const baked = e?.key === key ? e.baked : bake(map, step);
  if (e?.key === key) e.step = step;
  last = { key, baked };
  // What has failed once may work the next time
  baked.catch(() => (last = null));
  return baked;
}
async function bake(map: MapData, step: Step): Promise<Baked> {
  const out: Baked = { houses: new Map(), walls: [], ground: [], coarse: settings.quality === 'low' ? 2 : 1 };
  const jobs: Promise<void>[] = [];
  let done = 0;
  const add = <T>(p: Promise<T>, keep: (v: T) => void): void => void jobs.push(p.then((v) => {
    keep(v);
    step(++done, jobs.length);
  }));
  const plans = new Map<string, BuildingPlan>();
  for (const o of map.objects) if (o.type === 'building' || o.type === 'tower') {
    const p = planOf(o);
    plans.set(planKey(p), p);
  }
  for (const [key, plan] of plans) add(studio.house(plan), (p) => out.houses.set(key, p));
  const c = map.city;
  if (c) {
    const { fort, night } = c;
    const first = Math.floor(((fort.cx - fort.walls[0]!.to - 1) * 16) / 32);
    const last = Math.ceil(((fort.cx + fort.walls[0]!.to + 1) * 16) / 32);
    for (let s = first; s <= last; s += 5) add(studio.walls(night, s, Math.min(last, s + 4)), (p) => out.walls.push(...p));
    add(studio.walls(night, -1, -1), (p) => out.walls.push(...p));
  }
  if (c || map.decor) {
    const [wide, high] = [map.rows[0]!.length * 16, map.rows.length * 12];
    for (let y = 0; y < high; y += PART.h) for (let x = 0; x < wide; x += PART.w) {
      const [w, h] = [Math.min(PART.w, wide - x), Math.min(PART.h, high - y)];
      // Open sea is not painted
      if (map.decor && map.rows.slice(Math.floor(y / 12), Math.ceil((y + h) / 12)).every((r) => /^S*$/.test(r.slice(x / 16, Math.ceil((x + w) / 16))))) continue;
      add(studio.ground(c?.night ?? 0, x, y, w, h, out.coarse, c ? undefined : map.id), (px) => out.ground.push({ x, y, w: w / out.coarse, h: h / out.coarse, px }));
    }
  }
  if (map.grow) {
    const [wide, high] = [map.grow.w * 16, map.grow.h * 12];
    // What the hero sees first is drawn first
    const parts: [number, number][] = [];
    for (let y = 0; y < high; y += PART.h) for (let x = 0; x < wide; x += PART.w) parts.push([x, y]);
    const [sx, sy] = [map.start.x * 16, map.start.y * 12];
    parts.sort((a, b) => Math.hypot(a[0] + 256 - sx, a[1] + 192 - sy) - Math.hypot(b[0] + 256 - sx, b[1] + 192 - sy));
    for (const [x, y] of parts) {
      const [w, h] = [Math.min(PART.w, wide - x), Math.min(PART.h, high - y)];
      add(studio.country(map.id, 0, !!map.open, x, y, w, h, out.coarse), (c) => out.ground.push({ x, y, w: w / out.coarse, h: h / out.coarse, px: c.px, wet: c.wet }));
    }
  }
  await Promise.all(jobs);
  return out;
}
