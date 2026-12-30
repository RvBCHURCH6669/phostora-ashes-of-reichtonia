import { clamp } from '../core/space';

/**
 * A round council chamber in the Greek manner: a floor, rings of steps around it that open to the south, and in the
 * north a throne above everybody, with one dais right below it and another one on the floor.
 */
export interface Council {
  /** The middle of the floor. */
  x: number;
  y: number;
  /** Radius of the floor, then how many steps, how deep and how high each of them is. */
  floor: number;
  steps: number;
  deep: number;
  high: number;
  /** Height of the round wall above the last step. */
  wall: number;
  /** How far south of the middle the rings end. */
  south: number;
  throne: number;
  dais: number;
}
export type Part = 'out' | 'floor' | 'step' | 'wall' | 'throne' | 'dais' | 'stair' | 'low' | 'pier';
export const DAIS = { throneWide: 2.55, throneDeep: 2.25, wide: 2.7, stair: 0.95, low: 2.5, lowHigh: 0.34 };
export const PIER = { wide: 3.3, deep: 1, high: 3.7, gate: 0.95 };

export const outer = (c: Council): number => c.floor + c.steps * c.deep;
/** The middle of the side gate: -1 is the one in the west, 1 the one in the east. */
export const gateAt = (c: Council, side: -1 | 1): { x: number; y: number } => ({ x: c.x + side * (outer(c) - 1.15), y: c.y + c.south });

/** What lies at a place, and how high it is. */
export function lay(c: Council, x: number, y: number): { part: Part; h: number; ring: number } {
  const dx = x - c.x;
  const dy = y - c.y;
  const r = Math.hypot(dx, dy);
  const R = outer(c);
  const side = Math.abs(dx);
  // The end walls with the gates
  if (dy > c.south - PIER.deep && dy <= c.south && side > R - PIER.wide + 0.9 && side < R + 0.9) return { part: 'pier', h: PIER.high, ring: 0 };
  if (dy > c.south) return side < R + 0.9 ? { part: 'floor', h: 0, ring: 0 } : { part: 'out', h: 0, ring: 0 };
  const back = c.y - R;
  const front = c.y - c.floor;
  if (r >= R) return r < R + 0.9 ? { part: 'wall', h: c.steps * c.high + c.wall, ring: 0 } : { part: 'out', h: 0, ring: 0 };
  // The middle of the north side belongs to the throne
  const end = back + DAIS.throneDeep;
  if (y < end && side <= DAIS.throneWide) return { part: 'throne', h: c.throne, ring: 0 };
  if (y < front && side <= DAIS.wide) {
    const k = (y - end) / 0.9;
    if (side <= DAIS.stair && k < 1) return { part: 'stair', h: c.dais + (c.throne - c.dais) * (1 - Math.ceil(k * 4) / 4), ring: 0 };
    return { part: 'dais', h: c.dais, ring: 0 };
  }
  if (y >= front) {
    const far = Math.hypot(dx, y - front);
    const k = (y - front) / 0.8;
    if (side <= DAIS.stair && k < 1) return { part: 'stair', h: DAIS.lowHigh + (c.dais - DAIS.lowHigh) * (1 - Math.ceil(k * 4) / 4), ring: 0 };
    if (far <= DAIS.low) return { part: 'low', h: DAIS.lowHigh, ring: 0 };
    if (far <= DAIS.low + 0.26) return { part: 'low', h: DAIS.lowHigh / 2, ring: 1 };
  }
  if (r < c.floor) return { part: 'floor', h: 0, ring: 0 };
  const ring = clamp(Math.floor((r - c.floor) / c.deep), 0, c.steps - 1);
  return { part: 'step', h: (ring + 1) * c.high, ring };
}
