import { midstad } from '../core/midstadData';
import { hash2 } from '../core/rng';
import { cityMap, type CityPlan } from './city';
import { grow } from './grow';
import type { MapData } from './map';

const files = import.meta.glob<MapData>('/data/maps/*.json', { eager: true, import: 'default' });

/** Small things that make a street look lived in, and that nobody misses on a weak phone. */
const SMALL = new Set(['tuft', 'rock', 'barrel', 'crate', 'pots', 'sacks', 'woodpile', 'peat', 'nets', 'laundry_0', 'laundry_1']);
/** The same place with about half of its small things. They are really gone, so nobody walks into something unseen. */
export function sparse(map: MapData): MapData {
  return { ...map, objects: map.objects.filter((o) => !SMALL.has(o.type) || hash2(Math.round(o.x * 8), Math.round(o.y * 8), 17) < 0.45) };
}

/** `night` is how many nights of the siege Midstad has seen. Other places do not change. */
export function mapData(id: string, night = 0): MapData {
  if (id === 'midstad') return cityMap(midstad as unknown as CityPlan, night);
  const found = Object.values(files).find((m) => m.id === id);
  if (!found) throw new Error(`There is no map called "${id}" in data/maps.`);
  return grow(found);
}
