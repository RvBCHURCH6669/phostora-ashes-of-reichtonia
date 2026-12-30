import { grow } from './grow';
import type { MapData } from './map';

const files = import.meta.glob<MapData>('/data/maps/*.json', { eager: true, import: 'default' });

export function mapData(id: string): MapData {
  const found = Object.values(files).find((m) => m.id === id);
  if (!found) throw new Error(`There is no map called "${id}" in data/maps.`);
  return grow(found);
}
