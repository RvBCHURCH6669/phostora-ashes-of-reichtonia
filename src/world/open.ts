import openJson from '../../data/open.json';
import type { Point } from '../core/settings';
import type { Way } from './grow';
import type { MapData, MapObject } from './map';

/** A way out of an area. Whoever walks into the circle at `at` goes on to `to`, and arrives there at the `in` of the way back. */
export interface Exit {
  to: string;
  at: [number, number];
  r: number;
  in: [number, number];
}
/** Where a world boss waits. Its fight stands in data/bosses.json. */
export interface Lair {
  /** A row of enemies.csv and of bosses.json. */
  id: string;
  /** The fighting ground. Nobody leaves it until the fight is over. */
  ring: { x: number; y: number; rx: number; ry: number };
  /** Where it waits, and where one comes in. */
  waits: [number, number];
  gate: [number, number];
  /** A sign that says what this is. */
  sign: [number, number];
  /** The edge of the ring, and the sparks in the air in each part of the fight. */
  tint: string;
  motes: string[];
  /** The light in each part of the fight: the hour of the day, and how much of it is left. */
  sky: [number, number][];
  /** The ring is a pool, and these are its leaves. */
  pool?: boolean;
  pads?: [number, number][];
}
type Thing = [type: string, x: number, y: number, more?: Record<string, unknown>];
/** What the open world makes of one map. All of it is in data/open.json. */
export interface OpenArea {
  name: string;
  region: string;
  /** Who lives here: see data/people.json. */
  mix: string;
  /** From 0 (a town) to 5 (nobody goes there alone). */
  danger: number;
  kind: 'city' | 'hall' | 'hamlet' | 'country' | 'wild';
  theme?: string;
  exits: Exit[];
  stones?: { id: string; x: number; y: number; name: string }[];
  /** A gate through something thick: whoever walks in on one side comes out on the other. */
  gates?: [[number, number], [number, number]][];
  /** Where a ship waits, and its captain. */
  harbour?: [number, number];
  villages?: string[];
  roads?: Way[];
  add?: Thing[];
  camps?: { at: [number, number] }[];
  packs?: { at: [number, number] }[];
  rifts?: [number, number][];
  chests?: [number, number, number][];
  /** Places without trees, for whatever happens there. */
  clear?: [number, number, number][];
  /** Old, deep forest: how large, and how little light comes down. */
  deep?: { x: number; y: number; rx: number; ry: number; dark: number }[];
  /** Small things that stand there although nobody lives near them. */
  shade?: Thing[];
  /** One of the three world bosses lives here. */
  boss?: Lair;
  brooks?: Way[];
  /** By the sea: how far one can walk into the water, and where piers go out (left, top, width, length). */
  wade?: number;
  piers?: [number, number, number, number][];
}
export const OPEN = openJson.areas as unknown as Record<string, OpenArea>;

/** What only a war leaves behind. */
const WAR = new Set(['rubble', 'wreck', 'blaze', 'smoke', 'barricade', 'bones', 'skyline', 'charred_0', 'charred_1', 'charred_2', 'stump']);

/** The same place a year after the war: nothing burns, everything stands, and somebody has put flowers there. */
export function heal(map: MapData): MapData {
  const o = OPEN[map.id];
  if (!o) return map;
  const objects: MapObject[] = map.objects.filter((q) => !WAR.has(q.type)).map((q) => (q.type === 'fountain' ? { ...q, type: 'spring' } : q.burn ? { ...q, burn: 0 } : q.type === 'rampart' ? { ...q, shut: 0 } : q));
  for (const [type, x, y, more] of [...(o.add ?? []), ...(o.shade ?? [])]) objects.push({ type, x, y, ...more });
  // A camp looks like one, also when nobody is at home
  for (const c of o.camps ?? []) {
    const [x, y] = c.at;
    for (const [type, dx, dy] of [['tent', -3, -1.6], ['tent', 3.4, -2.8], ['campfire', 0, 0], ['log', -1.7, 0.9], ['log', 1.7, 0.7], ['hides', -0.6, -3.6], ['barrel', 4.6, -0.6], ['crate', 5.2, 0.4]] as const) objects.push({ type, x: x + dx, y: y + dy });
  }
  const free = [...(o.camps ?? []).map((c) => ({ x: c.at[0], y: c.at[1], r: 6 })), ...(o.packs ?? []).map((c) => ({ x: c.at[0], y: c.at[1], r: 3.5 })), ...(o.rifts ?? []).map(([x, y]) => ({ x, y, r: 6 })), ...(o.chests ?? []).map(([x, y]) => ({ x, y, r: 2 })), ...o.exits.map((e) => ({ x: e.in[0], y: e.in[1], r: 3 })), ...(o.clear ?? []).map(([x, y, r]) => ({ x, y, r }))];
  for (const s of o.stones ?? []) if (!objects.some((q) => q.type === 'waystone' && Math.hypot(q.x - s.x, q.y - s.y) < 1)) objects.push({ type: 'waystone', ...s });
  for (const s of o.stones ?? []) for (const q of objects) if (q.type === 'waystone' && Math.hypot(q.x - s.x, q.y - s.y) < 1) Object.assign(q, { id: s.id, name: s.name });
  return {
    ...map, open: true, objects,
    theme: o.theme ?? (map.grow ? (map.id === 'old_road' ? map.theme : 'valley') : map.theme),
    outdoors: map.outdoors || (o.kind !== 'hall' && !map.grow),
    peaceful: o.kind === 'city' || o.kind === 'hall',
    dayMinutes: 15,
    villages: [...(map.villages ?? []), ...(o.villages ?? [])],
    ...(map.grow ? { grow: { ...map.grow, burnt: false, clearings: [...map.grow.clearings, ...free], roads: [...map.grow.roads, ...(o.roads ?? [])], ...(o.deep ? { deep: o.deep } : {}), ...(o.brooks ? { rivers: [...(map.grow.rivers ?? []), ...o.brooks.map((b) => ({ ...b, shoal: true }))] } : {}) } } : {}),
    ...(o.wade ? { wade: o.wade } : {}),
    ...(o.piers ? { rows: map.rows.map((r, y) => [...r].map((c, x) => (o.piers!.some(([px, py, w, h]) => x >= px && x < px + w && y >= py && y < py + h) ? 'q' : c)).join('')) } : {}),
  };
}
export const exitTo = (area: string, to: string): Exit | undefined => OPEN[area]?.exits.find((e) => e.to === to);
/** Where somebody arrives who comes from another area. */
export function arriveAt(map: MapData, from: string): Point {
  const e = exitTo(map.id, from) ?? OPEN[map.id]?.exits[0];
  return e ? { x: e.in[0], y: e.in[1] } : map.start;
}
