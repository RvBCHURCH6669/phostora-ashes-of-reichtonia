import { describe, expect, it } from 'vitest';
import { grow, roadEdge } from '../src/world/grow';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { doorOf } from '../src/world/village';
import { placeOf, type Stop } from '../src/story/march';
import numbers from '../data/story.json';
import raw from '../data/maps/old_road.json';
import type { MapData } from '../src/world/map';

const STEP = 0.25;

/** Every spot the hero can walk to from the start, on a fine grid. */
function reachable(map: GameMap): (x: number, y: number) => boolean {
  const w = Math.ceil(map.w / STEP);
  const h = Math.ceil(map.h / STEP);
  const seen = new Uint8Array(w * h);
  const free = (i: number): boolean => !map.collide({ x: ((i % w) + 0.5) * STEP, y: (Math.floor(i / w) + 0.5) * STEP }, 0.35);
  const queue = [Math.floor(map.data.start.y / STEP) * w + Math.floor(map.data.start.x / STEP)];
  seen[queue[0]!] = 1;
  for (let at = 0; at < queue.length; at++) {
    const i = queue[at]!;
    const x = i % w;
    for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (n < 0 || n >= seen.length || seen[n] || !free(n)) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return (x, y) => seen[Math.floor(y / STEP) * w + Math.floor(x / STEP)] === 1;
}

describe('the grown countryside', () => {
  const data = mapData('old_road');
  const map = new GameMap(data);

  it('grows the same way every time, so saves and fights stay fair', () => {
    expect(grow(raw as unknown as MapData)).toEqual(data);
  });
  it('never starts the hero inside something', () => {
    expect(map.collide({ ...data.start }, 0.35)).toBe(false);
  });
  it('lets the hero walk every road and into every clearing', () => {
    const can = reachable(map);
    const near = (x: number, y: number): boolean => [0, 0.5, -0.5, 1, -1].some((dx) => [0, 0.5, -0.5, 1, -1].some((dy) => can(x + dx, y + dy)));
    const lost: string[] = [];
    for (const road of data.grow!.roads) {
      for (let i = 1; i < road.points.length; i++) {
        const [ax, ay] = road.points[i - 1]!;
        const [bx, by] = road.points[i]!;
        for (let k = 0; k <= 1; k += 0.05) {
          const x = ax + (bx - ax) * k;
          const y = ay + (by - ay) * k;
          if (x > 1.5 && y > 1.5 && x < map.w - 1.5 && y < map.h - 1.5 && !near(x, y)) lost.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        }
      }
    }
    expect(lost).toEqual([]);
  });
  it('keeps trees and rocks off the roads', () => {
    const inTheWay = data.objects.filter((o) => (o.type === 'tree' || o.type === 'rock') && roadEdge(data.grow!, o.x, o.y) < 0.4);
    expect(inTheWay).toEqual([]);
  });
});

describe('the valley of the march', () => {
  for (const open of [false, true]) {
    const data = mapData('march', 0, open);
    const map = new GameMap(data);
    const can = reachable(map);
    const near = (x: number, y: number, r = 1): boolean => [0, 0.5, -0.5, r, -r].some((dx) => [0, 0.5, -0.5, r, -r].some((dy) => can(x + dx, y + dy)));
    const name = open ? 'in peace' : 'in the war';
    it(`has a main road that nothing stands on, ${name}`, () => {
      const lost: string[] = [];
      const [road] = data.grow!.roads;
      for (const [x, y] of road!.points) if (x > 1 && x < map.w - 1 && map.collide({ x, y }, 0.9)) lost.push(`${x},${y}`);
      expect(lost).toEqual([]);
    });
    it(`has side roads, doors and people that can all be reached, ${name}`, () => {
      const lost: string[] = [];
      for (const road of data.grow!.roads) for (const [x, y] of road.points) if (x > 1.5 && y > 1.5 && x < map.w - 1.5 && y < map.h - 1.5 && !near(x, y)) lost.push(`road ${x},${y}`);
      for (const o of data.objects) if (o.type === 'building') {
        const x = o.x + doorOf(String(o.style), Number(o.w), Number(o.look ?? 0));
        if (!near(x, o.y + 0.8)) lost.push(`${o.style} ${o.id ?? ''} at ${o.x},${o.y}`);
      }
      for (const v of numbers.march.stops as unknown as Stop[]) {
        const p = placeOf(data, v);
        if (!near(p.x, p.y + 0.6)) lost.push(`stop ${v.id}`);
        for (const [x, y] of v.spots ?? []) if (!near(p.x + x!, p.y + y!)) lost.push(`demons of ${v.id} at ${p.x + x!},${p.y + y!}`);
      }
      expect(lost).toEqual([]);
    });
    it(`has no house that stands on another, ${name}`, () => {
      const houses = data.objects.filter((o) => o.type === 'building');
      const over: string[] = [];
      for (const [i, a] of houses.entries()) for (const b of houses.slice(i + 1)) if (a.x < b.x + Number(b.w) && b.x < a.x + Number(a.w) && a.y > b.y - Number(b.d) && b.y > a.y - Number(a.d)) over.push(`${a.style} ${a.x},${a.y} and ${b.style} ${b.x},${b.y}`);
      expect(over).toEqual([]);
    });
  }
});
