import type { Point } from './settings';

/** Pixels per metre. The hero is about 30 pixels tall. */
export const PPM = 16;
/** The camera looks down at an angle, so ground that goes "up" the screen looks shorter. */
export const SQUASH = 0.75;
export const TAU = Math.PI * 2;

/** Turns a place on the ground (metres) into a place in the picture (art pixels). */
export const toPicture = (x: number, y: number, z = 0): Point => ({ x: x * PPM, y: y * PPM * SQUASH - z * PPM });

/** While people fight on top of a wall, everything that lies on its walk is drawn up there. 0 everywhere else. */
export const deck: { lift: ((x: number, y: number) => number) | null } = { lift: null };
/** Like toPicture, for things that lie or hover over whatever ground the fight is on. */
export const toFloor = (x: number, y: number, z = 0): Point => toPicture(x, y, z + (deck.lift?.(x, y) ?? 0));

/** The shortest way round from one angle to another, from -PI to PI. */
export function turnTo(from: number, to: number): number {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** How an angle on the ground looks in the picture. */
export const pictureAngle = (a: number): number => Math.atan2(Math.sin(a) * SQUASH, Math.cos(a));

/** Distance from a point to a straight line between two points. */
export function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const n = dx * dx + dy * dy;
  const k = n === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / n, 0, 1);
  return Math.hypot(px - ax - dx * k, py - ay - dy * k);
}
