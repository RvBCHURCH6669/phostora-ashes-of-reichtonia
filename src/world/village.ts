import villagesJson from '../../data/villages.json';
import { hash2 } from '../core/rng';
import type { GrowPlan } from './grow';
import type { MapData, MapObject } from './map';

// The village kit. A village is a list of buildings, yards and things around a middle point. From that list the same code
// builds two villages on the same ground: the one that burns in the story, and the one that lives in the open world.
// docs/villages.md explains every piece.

/** The usual size of every building in metres: width, depth, height of the walls. */
export const SIZES: Record<string, [number, number, number]> = {
  farmhouse: [6.4, 4, 3.6], cottage: [4.4, 3.6, 2.2], homestead: [8.6, 4.4, 3.8], bigbarn: [7, 4.6, 3], stable: [6.4, 3.6, 2.8], mill: [5.4, 4, 3.8], chapel: [6, 5, 3.4], watchtower: [3.4, 3.2, 5], bakehouse: [5.4, 3.8, 3.2], forge: [5.6, 3.8, 3], shed: [3.2, 2.4, 1.9],
  // Brandaria builds with other pieces
  blackhouse: [7, 4, 2], croft: [4.4, 3.8, 2.2], towerhouse: [5, 4, 6], broch: [6, 6, 5], granary: [5, 4, 4], smithy: [5.4, 3.8, 2.8], kirk: [6, 5, 3.4], store: [5, 3.6, 2.6], barracks: [8, 4, 3],
};
/** Where the door is, in metres from the left end of a building's front. */
export function doorOf(kind: string, w: number, look: number): number {
  if (kind === 'farmhouse') {
    const n = Math.max(2, Math.floor((w * 16 - 6) / 27));
    return (w / n) * ((look % n) + 0.5);
  }
  if (kind === 'cottage') return w * (look % 2 ? 0.3 : 0.5);
  if (kind === 'mill') return w * 0.2 + 0.47;
  if (kind === 'bakehouse') return w * 0.1 + 0.44;
  if (kind === 'shed') return w * 0.3 + 0.34;
  return w / 2;
}
/** The place in front of a building's door. The building needs an `id` in its map or village. */
export function doorstep(map: MapData, id: string): { x: number; y: number } {
  const o = map.objects.find((q) => q.id === id);
  if (!o) throw new Error(`The map "${map.id}" has no building called "${id}".`);
  return { x: o.x + (o.type === 'building' ? doorOf(String(o.style), Number(o.w), Number(o.look ?? 0)) : 0), y: o.y + 0.5 };
}
/** One building: which, the left end of its front, its variant, and what the war has done to it: 0 nothing, 1 it burns, 2 it has burnt. */
export type HousePlan = [kind: string, x: number, y: number, look: number, war: number, more?: Record<string, unknown>];
/** A piece of ground with a fence around it: what for, its upper left corner, and its size. */
export type YardPlan = [kind: 'garden' | 'fold' | 'orchard' | 'vines' | 'hay' | 'graves' | 'market' | 'pond', x: number, y: number, w: number, h: number];
export interface VillagePlan {
  name: string;
  /** Whose pieces are used. */
  land: 'reichtonia' | 'brandaria';
  /** Where its middle is on its map. Everything else counts from there. */
  x: number;
  y: number;
  /** How far the woods keep away. */
  r: number;
  houses: HousePlan[];
  yards?: YardPlan[];
  /** Things that stand here, in peace, in war, or always. */
  props?: [type: string, x: number, y: number, when?: 'peace' | 'war', more?: Record<string, unknown>][];
  /** Lanes between the houses. */
  lanes?: { width: number; points: [number, number][]; paved?: boolean }[];
  worn?: { x: number; y: number; rx: number; ry: number; paved?: boolean }[];
  /** Fences and walls: a kind, and the corners they go through. */
  fences?: [kind: 'rail' | 'stone' | 'wattle' | 'palisade', points: [number, number][]][];
  /** Who lives here in peace, and where they work and rest. See data/open.json. */
  folk?: unknown;
}
export const VILLAGES = villagesJson as unknown as Record<string, VillagePlan>;

/** Two pieces for every kind of fence: across the picture, and into it. */
const FENCES = { rail: ['railing', 'railside'], stone: ['drywall', 'drywall_v'], wattle: ['wattle', 'railside'], palisade: ['palisade', 'palisade_v'] } as const;
const BROKEN: Record<string, string> = { railing: 'railing_broken', railside: 'railside_broken' };

/** Builds a village into a map. `war` says which of the two it is. */
export function raise(v: VillagePlan, war: boolean): { objects: MapObject[]; plan: Pick<GrowPlan, 'roads' | 'clearings'> & { worn: NonNullable<GrowPlan['worn']> } } {
  const objects: MapObject[] = [];
  const chance = (x: number, y: number, n = 0): number => hash2(Math.round((v.x + x) * 7), Math.round((v.y + y) * 7), n + 3);
  const put = (type: string, x: number, y: number, more: Record<string, unknown> | null = {}): void => void objects.push({ type, x: v.x + x, y: v.y + y, ...more });
  const fence = (kind: keyof typeof FENCES, points: readonly (readonly [number, number])[]): void => {
    const [flat, up] = FENCES[kind];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const across = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(long / 1.95));
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        const [x, y] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        const type = across ? flat : up;
        if (war && chance(x, y, 5) > 0.72) continue;
        put(war && BROKEN[type] && chance(x, y, 6) > 0.5 ? BROKEN[type]! : type, x, y);
      }
    }
  };
  /** A fence all around, with a gap in the front for a gate. */
  const ring = (kind: keyof typeof FENCES, x: number, y: number, w: number, h: number, gap = 1.8): void => {
    fence(kind, [[x, y], [x + w, y]]);
    fence(kind, [[x, y], [x, y + h]]);
    fence(kind, [[x + w, y], [x + w, y + h]]);
    const mid = x + w * 0.5;
    if (mid - gap / 2 - x > 1) fence(kind, [[x, y + h], [mid - gap / 2, y + h]]);
    if (x + w - mid - gap / 2 > 1) fence(kind, [[mid + gap / 2, y + h], [x + w, y + h]]);
  };

  for (const [kind, x, y, look, hurt, more] of v.houses) {
    const [w, d, h] = SIZES[kind] ?? [5, 4, 3];
    const burn = war ? hurt : 0;
    put('building', x, y, { style: kind, w, d, h, look, burn, ...more });
    if (war) {
      if (burn === 2 && chance(x, y, 7) > 0.4) put('smoke', x + w * 0.5, y - 1, { z: 2.4 });
      if (burn && chance(x, y, 8) > 0.55) put('rubble', x + w + 1, y + 0.6);
      continue;
    }
    // A lamp beside most doors, flowers beside others
    const side = chance(x, y, 9);
    if (side > 0.5) put(`flowers_${look % 3}`, x + w + 0.35, y + 0.4);
    if (side < 0.62) put('streetlight', x - 0.5, y + 0.7);
    if (kind === 'cottage' || kind === 'farmhouse') {
      if (chance(x, y, 10) > 0.6) put('bench', x + w * 0.76, y + 0.55);
      else if (chance(x, y, 11) > 0.6) put('woodpile', x + w + 1.2, y - 0.4);
    }
  }
  for (const [kind, x, y, w, h] of v.yards ?? []) {
    if (kind === 'garden') {
      ring('wattle', x, y, w, h, 1.4);
      for (let j = 0; j * 1.25 < h - 1.4; j++) for (let i = 0; i * 2.1 < w - 1.8; i++) if (!war || chance(x + i, y + j) > 0.66) put(`greens_${(j + Math.round(x)) % 3 < 0 ? 0 : Math.abs(j + Math.round(x)) % 3}`, x + 1.25 + i * 2.1, y + 1 + j * 1.25);
    } else if (kind === 'fold') {
      ring('rail', x, y, w, h, 2);
      put('trough', x + w * 0.5, y + 0.8);
      if (!war) put('hay', x + w - 1.1, y + 1);
    } else if (kind === 'orchard') {
      for (let j = 0; j * 3 < h - 1; j++) for (let i = 0; i * 3.1 < w - 1; i++) put('tree', x + 1.4 + i * 3.1 + (j % 2) * 0.8, y + 1.6 + j * 3, { kind: war ? 'charred' : (i + j) % 4 === 3 ? 'blossom' : 'apple', look: Math.floor(chance(i, j, 2) * 3) });
      fence('stone', [[x, y], [x + w, y]]);
    } else if (kind === 'vines') {
      for (let j = 0; j * 1.5 < h - 0.5; j++) for (let i = 0; i * 2 < w - 1; i++) if (!war || chance(x + i, y + j) > 0.25) put(war ? 'vines_2' : `vines_${j % 2}`, x + 1 + i * 2, y + 1 + j * 1.5);
    } else if (kind === 'hay') {
      for (let i = 0; i * 2.4 < w - 1; i++) put(war ? (i % 2 ? 'smoke' : 'hay') : i % 2 ? 'sheaves' : 'haystack', x + 1.1 + i * 2.4, y + h * (i % 2 ? 0.75 : 0.4), war && i % 2 ? { z: 0.3 } : {});
    } else if (kind === 'graves') {
      fence('stone', [[x, y + h], [x, y], [x + w, y], [x + w, y + h]]);
      for (let j = 0; j * 1.7 < h - 1; j++) for (let i = 0; i * 1.5 < w - 1; i++) if (chance(x + i * 2, y + j * 3) > 0.2) put(`grave_${(i + j) % 2}`, x + 1 + i * 1.5, y + 1 + j * 1.7);
    } else if (kind === 'market') {
      const types = ['stall', 'stall_1', 'stall_2', 'stall_3'];
      for (let i = 0; i * 4 < w - 2; i++) if (war) put(i % 2 ? 'rubble' : 'wreck', x + 2 + i * 4, y + h * 0.5);
      else put(types[(i + Math.abs(Math.round(x))) % 4]!, x + 2 + i * 4, y + h * 0.5);
    }
  }
  for (const [kind, points] of v.fences ?? []) fence(kind, points);
  for (const [type, x, y, when, more] of v.props ?? []) if (!when || (when === 'war') === war) put(type, x, y, more);
  const at = (p: [number, number]): [number, number] => [v.x + p[0], v.y + p[1]];
  return {
    objects,
    plan: {
      roads: (v.lanes ?? []).map((l) => ({ ...l, points: l.points.map(at) })),
      clearings: [{ x: v.x, y: v.y, r: v.r }],
      worn: [...(v.worn ?? []).map((q) => ({ ...q, x: v.x + q.x, y: v.y + q.y })), ...v.houses.map(([kind, x, y]) => {
        const [w] = SIZES[kind] ?? [5];
        return { x: v.x + x + w / 2, y: v.y + y + 0.4, rx: w * 0.56, ry: 1.5 };
      })],
    },
  };
}

/** Puts every village of a map in its place. */
export function settleVillages(map: MapData, war: boolean): MapData {
  if (!map.villages?.length) return map;
  const built = map.villages.map((id) => {
    const v = VILLAGES[id];
    if (!v) throw new Error(`data/villages.json has no village called "${id}".`);
    return { id, v, ...raise(v, war) };
  });
  return {
    ...map,
    objects: [...map.objects, ...built.flatMap((b) => b.objects)],
    places: [...(map.places ?? []), ...built.map(({ id, v }) => ({ id, name: v.name, kind: 'village', x: v.x, y: v.y, r: Math.max(12, v.r) }))],
    ...(map.grow ? { grow: { ...map.grow, roads: [...map.grow.roads, ...built.flatMap((b) => b.plan.roads)], clearings: [...map.grow.clearings, ...built.flatMap((b) => b.plan.clearings)], worn: [...(map.grow.worn ?? []), ...built.flatMap((b) => b.plan.worn)] } } : {}),
  };
}
