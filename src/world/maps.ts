import { midstad } from '../core/midstadData';
import { cityMap, type CityPlan } from './city';
import { grow } from './grow';
import type { MapData } from './map';

const files = import.meta.glob<MapData>('/data/maps/*.json', { eager: true, import: 'default' });

/** `night` is how many nights of the siege Midstad has seen. Other places do not change. */
export function mapData(id: string, night = 0): MapData {
  if (id === 'midstad') return cityMap(midstad as unknown as CityPlan, night);
  const found = Object.values(files).find((m) => m.id === id);
  if (!found) throw new Error(`There is no map called "${id}" in data/maps.`);
  return grow(found);
}
