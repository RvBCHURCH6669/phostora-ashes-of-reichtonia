import { noise3 } from './noise';

export const FIRE_COLOURS = [0xc22a1a, 0xf0581c, 0xff9430, 0xffcf5a, 0xfff4c8] as const;

/**
 * The colour of a flame at one spot, or -1 outside it. `u` runs from -1 to 1 across and `v` from 0 (bottom) to 1 (tip).
 */
export function flameColour(u: number, v: number, frame: number): number {
  if (v < -0.16 || v > 1) return -1;
  const sway = (noise3(v * 2.2 - frame * 0.9, frame * 0.37, 1, 7) - 0.5) * 1.5 * Math.max(0, v);
  const wide = v < 0.18 ? Math.sqrt(Math.max(0, 1 - ((0.18 - v) / 0.36) ** 2)) : Math.max(0, 1 - (v - 0.18) / 0.82) ** 0.85;
  if (wide <= 0.02) return -1;
  const tongue = (noise3(u * 2.4, v * 4 - frame * 1.3, frame * 0.2, 3) - 0.5) * 0.75;
  const heat = 1 - Math.abs(u - sway) / wide + tongue - Math.max(0, v) * 0.42;
  if (heat < 0.06) return -1;
  return FIRE_COLOURS[heat < 0.24 ? 0 : heat < 0.46 ? 1 : heat < 0.7 ? 2 : heat < 0.98 ? 3 : 4]!;
}
