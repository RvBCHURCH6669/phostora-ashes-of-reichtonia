import { dim } from './colour';

// The ornament of Aeriador, after that of the Anglo-Saxons: ribbons of one width that run over and under each other
// without an end, and stepped cells of garnet and blue glass between thin walls of gold.

const TAU = Math.PI * 2;

/**
 * Two ribbons that wind around each other in a band `high` pixels tall, and take turns on top. `u` runs along it, `v` across.
 * 0 is the ground between them, 1 the dark edge where one goes under the other, 2 a ribbon, 3 a ribbon in the light.
 */
export function plaited(u: number, v: number, high: number): 0 | 1 | 2 | 3 {
  if (v < 0 || v >= high) return 0;
  const long = high * 2.5;
  const half = Math.max(0.72, high * 0.132);
  const turn = (((u / long) % 1) + 1) % 1;
  const top = Math.floor(turn * 2 + 0.5) % 2;
  let best = -9;
  let out: 0 | 1 | 2 | 3 = 0;
  for (const k of [0, 1]) {
    const p = TAU * (turn + k / 2);
    const mid = high / 2 + Math.sin(p) * (high / 2 - half - 0.2);
    const off = Math.abs(v + 0.5 - mid);
    // A ribbon looks thinner where it runs steeply, so it is drawn a little wider there
    const wide = half * (1 + Math.abs(Math.cos(p)) * 0.5);
    if (off > wide + 0.8) continue;
    const over = (k === top ? 1 : 0) - off * 0.01;
    if (over < best) continue;
    best = over;
    out = off > wide ? 1 : v + 0.5 < mid ? 3 : 2;
  }
  return out;
}
/** The same plait in two colours. */
export function knotwork(u: number, v: number, high: number, ribbon: number, ground: number): number {
  const k = plaited(u, v, high);
  return k === 0 ? ground : k === 1 ? dim(ground, 0.62) : k === 2 ? dim(ribbon, 0.8) : ribbon;
}

const GARNET = 0xa01c30;
const GLASS = 0x2f62c8;
const WALLS = 0xe8b850;
/** Stepped cells in a band `high` pixels tall: garnet, and every other one blue glass. */
export function stepped(u: number, v: number, high: number): number {
  const wide = 12;
  const cell = Math.floor(u / wide);
  const x = Math.abs((((u % wide) + wide) % wide) - wide / 2 + 0.5);
  const y = Math.abs(v + 0.5 - high / 2);
  // A lozenge whose sides go down in steps
  const step = Math.floor((y / (high / 2)) * 3) * 1.6;
  const edge = wide / 2 - 0.6 - step - x;
  if (Math.abs(edge) < 0.62 || v < 0.6 || v > high - 1.4) return WALLS;
  if (edge < 0) return dim(GARNET, 0.72);
  return x < 1.2 && y < 1.2 ? 0xffe0a0 : (((cell % 2) + 2) % 2 ? GLASS : GARNET);
}
