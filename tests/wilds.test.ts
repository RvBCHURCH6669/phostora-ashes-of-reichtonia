import { describe, expect, it } from 'vitest';
import { grow, roadEdge } from '../src/world/grow';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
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
