import { midstad } from '../core/midstadData';
import { hash2 } from '../core/rng';
import { cityMap, type CityPlan } from './city';
import { grow } from './grow';
import { heal } from './open';
import type { MapData, MapObject } from './map';
import { sow } from './sow';
import { settleVillages } from './village';

const files = import.meta.glob<MapData>('/data/maps/*.json', { eager: true, import: 'default' });

/** Small things that make a street look lived in, and that nobody misses on a weak phone. */
const SMALL = new Set(['tuft', 'rock', 'barrel', 'crate', 'pots', 'sacks', 'woodpile', 'peat', 'nets', 'laundry_0', 'laundry_1', 'flowers_0', 'flowers_1', 'flowers_2', 'greens_0', 'greens_1', 'greens_2', 'fern_0', 'fern_1', 'canopy', 'moss_log', 'moss_rock_0', 'moss_rock_1', 'crab_pot', 'driftwood_0', 'driftwood_1']);
/** The same place with about half of its small things. They are really gone, so nobody walks into something unseen. */
export function sparse(map: MapData): MapData {
  return { ...map, objects: map.objects.filter((o) => !SMALL.has(o.type) || hash2(Math.round(o.x * 8), Math.round(o.y * 8), 17) < 0.45) };
}

/** An object of a map file can belong to one of the two times only: `"only": "war"` or `"only": "peace"`. */
const inTime = (list: readonly MapObject[], open: boolean): MapObject[] => list.filter((o) => !o.only || (o.only === 'peace') === open);

/** The maps of the open world that were made last. A large one takes a moment, and several parts of the game ask for it. */
const recent = new Map<string, MapData>();
/** `night` is how many nights of the siege Midstad has seen. `open` is the time after the war. */
export function mapData(id: string, night = 0, open = false): MapData {
  if (!open) return make(id, night, open);
  let m = recent.get(id);
  if (!m) {
    if (recent.size > 2) recent.delete(recent.keys().next().value!);
    recent.set(id, (m = make(id, night, open)));
  }
  return m;
}
function make(id: string, night: number, open: boolean): MapData {
  if (id === 'midstad') return open ? heal(cityMap(midstad as unknown as CityPlan, 0)) : cityMap(midstad as unknown as CityPlan, night);
  const found = Object.values(files).find((m) => m.id === id);
  if (!found) throw new Error(`There is no map called "${id}" in data/maps.`);
  const map: MapData = { ...found, objects: inTime(found.objects, open) };
  const grown = grow(settleVillages(open ? heal(map) : map, !open));
  return open ? sow(grown) : grown;
}
