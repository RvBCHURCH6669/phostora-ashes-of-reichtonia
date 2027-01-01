import json from '../../data/houses.json';
import { Rng } from '../core/rng';
import type { Point } from '../core/settings';
import { GameMap, type MapData, type MapObject } from './map';

/** A door somebody can go through, as it is painted on the front of a house. */
export interface Door extends Point {
  /** Made from the place on the map, so it is the same every time. */
  id: string;
  /** What the map calls the house, if it has a part in the story. */
  name: string;
  land: string;
  /** 1 small, 2 middle, 3 large. */
  size: number;
  burning: boolean;
}
interface Layout {
  rows: string[];
  door: number[];
  hearth: number[][];
  bed: number[][];
  wall: number[][];
  window: number[];
  table: number[][];
  rug: number[][];
  side: number[][];
  people: number[][];
  kitchen?: number[][];
  oven?: number[][];
}
interface LandStyle {
  floor: string;
  wall: string[];
  side: string[];
  rugs: string[][];
  curtains: string[];
}
export const houses = json;
const LAYOUTS = json.layouts as Record<string, Layout>;
const LANDS = json.lands as unknown as Record<string, LandStyle>;
const STYLES = json.styles as unknown as Record<string, [string, number]>;

/** One house from inside. */
export interface Home {
  door: Door;
  plan: string;
  flip: boolean;
  map: MapData;
  /** Where one comes in, and goes out again. */
  sill: Point;
  /** Free places where somebody may stand, sit or hide. */
  spots: Point[];
  /** Chests and cupboards with something in them, perhaps. */
  stores: (Point & { type: string })[];
  /** Where it burns. */
  flames: (Point & { r: number })[];
}

const number = (id: string): number => [...id].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
/** Whether one can go into a house of this kind at all, and what it is like then. */
export function enterable(o: MapObject): { land: string; size: number } | null {
  const s = STYLES[String(o.style)];
  // A burnt-out shell has no rooms left
  if (o.type !== 'building' || !s || Number(o.burn ?? 0) === 2) return null;
  const w = Number(o.w);
  return { land: s[0], size: w < 5 ? 1 : w > 8.4 ? 3 : s[1] };
}

/** Furnishes a house. Everything comes from its id, so it is the same whenever somebody looks in again. */
export function furnish(door: Door, light: 'day' | 'night' | 'fire'): Home {
  const rng = new Rng(number(door.id));
  const odds = Object.entries((json.weights as Record<string, Record<string, number>>)[String(door.size)]!);
  let roll = rng.next();
  const plan = (odds.find(([, w]) => (roll -= w) < 0) ?? odds.at(-1)!)[0];
  const L = LAYOUTS[plan]!;
  const S = LANDS[door.land] ?? LANDS.reichtonia!;
  const wide = L.rows[0]!.length;
  const flip = rng.chance(0.5);
  const X = (x: number): number => (flip ? wide - x : x);
  const rows = L.rows.map((r) => (flip ? [...r].reverse().join('') : r).replaceAll('q', S.floor));
  const objects: MapObject[] = [];
  const stores: Home['stores'] = [];
  const put = (type: string, x: number, y: number, more: Record<string, unknown> = {}): void => {
    objects.push({ type, x: X(x), y, ...more });
    if (/^(chest|home_dresser|home_cupboard|barrel|sacks|pots|crate)$/.test(type)) stores.push({ x: X(x), y, type });
  };

  // Rugs first: they lie under everything
  const colours = rng.pick(S.rugs).map((c) => parseInt(c.slice(1), 16));
  for (const [x, y, w, h] of L.rug) if (rng.chance(0.8)) put('rug', x!, y!, { w, h, colours, look: rng.int(1, 99) });
  put('rug', L.door[0]!, L.door[1]! - 0.8, { w: 1.7, h: 0.9, colours: [0x4a4234, 0x6a6048, 0x5a5240], look: 3 });
  const curtain = parseInt(rng.pick(S.curtains).slice(1), 16);
  for (const x of L.window) if (rng.chance(0.85)) put('casement', x, 1, { curtain, light });
  for (const [x, y] of L.hearth) {
    put('home_hearth', x!, y!);
    // Nobody has made a fire where somebody hides
    if (light !== 'fire') put('embers', x!, y! - 0.02, { z: 0.34 });
  }
  const quilt = rng.int(0, 2);
  L.bed.forEach(([x, y], i) => void ((i === 0 || rng.chance(0.75)) && put(`home_bed_${(quilt + i) % 3}`, x!, y!)));
  const walls = rng.shuffle([...S.wall]);
  L.wall.forEach(([x, y], i) => void (rng.chance(0.9) && put(walls[i % walls.length]!, x!, y!)));
  for (const [x, y] of L.table) {
    const type = `home_table_${rng.int(0, 3)}`;
    put(type, x!, y!);
    for (const [dx, dy] of [[-1.12, 0.02], [1.12, 0.02], [0, -0.78]] as const) if (rng.chance(0.68)) put('home_chair', x! + dx, y! + dy);
    if (rng.chance(0.5)) put('home_candle', x! + (rng.chance(0.5) ? 1.9 : -1.9), y! - 0.9);
  }
  for (const [x, y] of L.kitchen ?? []) put('home_counter', x!, y!);
  for (const [x, y] of L.oven ?? []) put('home_oven', x!, y!);
  const side = rng.shuffle([...S.side]);
  let n = 0;
  for (const [x, y] of L.side) if (rng.chance(0.74)) put(side[n++ % side.length]!, x! + rng.range(-0.08, 0.08), y! + rng.range(-0.1, 0.1));
  const sill = { x: X(L.door[0]!), y: L.door[1]! };
  put('glimmer', L.door[0]!, L.door[1]! - 0.2, { z: 0.5, r: 3.4, colour: { day: 0xcfdcdc, night: 0x6c8cb8, fire: 0xff8a40 }[light], power: 0.75 });

  const flames: Home['flames'] = [];
  if (light === 'fire') {
    const [a, b] = json.rescue.fire.spots as [number, number];
    const edge = [...L.side, ...L.wall].map(([x, y]) => [X(x!), y!] as const);
    for (const [x, y] of rng.shuffle([...edge]).slice(0, rng.int(a, b))) {
      const size = rng.chance(0.4) ? 'medium' : 'small';
      objects.push({ type: 'blaze', x, y: y + 0.3, size });
      flames.push({ x, y: y + 0.3, r: size === 'medium' ? 0.85 : 0.6 });
    }
    objects.push({ type: 'smoke', x: wide / 2, y: 3, z: 1 });
  }

  const map: MapData = { id: light === 'fire' ? 'home_fire' : 'home', theme: `home_${door.land in LANDS ? door.land : 'reichtonia'}`, rows, start: { x: sill.x, y: sill.y - 1 }, objects, home: true };
  const home: Home = { door, plan, flip, map, sill, spots: L.people.map(([x, y]) => ({ x: X(x!), y: y! })), stores, flames };
  clear(home);
  return home;
}

/** Everything that matters has to be reached from the door. Whatever is in the way is carried out again, the smallest things first. */
function clear(home: Home): void {
  const loose = /^(barrel|sacks|pots|crate|bucket|home_(chair|candle|tub|wheel|cradle|game_\d)|woodpile|peat|flowers_\d|chest)$/;
  for (let round = 0; round < 12; round++) {
    const map = new GameMap(home.map);
    const seen = walkable(map, home.map.start);
    const open = (p: Point, r: number): boolean => seen.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < r);
    home.spots = home.spots.filter((p) => round < 11 || open(p, 0.5));
    const shut = [...home.spots.filter((p) => !open(p, 0.5)), ...home.stores.filter((p) => !open(p, 1.15))];
    if (!shut.length) return;
    const p = shut[0]!;
    const near = home.map.objects.filter((o) => loose.test(o.type)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (!near) return;
    home.map.objects = home.map.objects.filter((o) => o !== near);
    home.stores = home.stores.filter((s) => s.x !== near.x || s.y !== near.y);
  }
}
/** Every place a grown person can get to from here, four to a metre. */
export function walkable(map: GameMap, from: Point, r = 0.34): Point[] {
  const S = 4;
  const key = (x: number, y: number): number => y * 1000 + x;
  const free = (x: number, y: number): boolean => {
    const p = { x: x / S, y: y / S };
    if (map.blocks(p.x, p.y)) return false;
    const q = { ...p };
    map.collide(q, r);
    return Math.hypot(q.x - p.x, q.y - p.y) < 0.09;
  };
  const start: [number, number] = [Math.round(from.x * S), Math.round(from.y * S)];
  const seen = new Set([key(...start)]);
  const list = [start];
  for (let i = 0; i < list.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const [x, y] = [list[i]![0] + dx, list[i]![1] + dy];
    if (x < 0 || y < 0 || x > map.w * S || y > map.h * S || seen.has(key(x, y)) || !free(x, y)) continue;
    seen.add(key(x, y));
    list.push([x, y]);
  }
  return list.map(([x, y]) => ({ x: x / S, y: y / S }));
}
