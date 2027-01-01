import { describe, expect, it } from 'vitest';
import { furnish, walkable, type Door } from '../src/world/home';
import { GameMap } from '../src/world/map';

const door = (i: number, land: string, size: number, burning = false): Door => ({ id: `test/${i * 7}.${i * 13}`, name: '', x: 10, y: 10, land, size, burning });
const LANDS = ['reichtonia', 'brandaria', 'aeriador'];

describe('houses', () => {
  it('looks the same whenever somebody comes in again', () => {
    for (let i = 0; i < 40; i++) expect(furnish(door(i, LANDS[i % 3]!, (i % 3) + 1), 'day')).toEqual(furnish(door(i, LANDS[i % 3]!, (i % 3) + 1), 'day'));
  });

  it('uses all three plans, both ways round', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const h = furnish(door(i, LANDS[i % 3]!, (i % 3) + 1), 'day');
      seen.add(`${h.plan}/${h.flip}`);
    }
    expect([...seen].sort()).toEqual(['cottage/false', 'cottage/true', 'large/false', 'large/true', 'two/false', 'two/true']);
  });

  it('never blocks the door, a person or a chest', () => {
    let rooms = 0;
    for (let i = 0; i < 300; i++) {
      const h = furnish(door(i, LANDS[i % 3]!, ((i * 5) % 3) + 1, i % 4 === 0), i % 4 === 0 ? 'fire' : 'night');
      const map = new GameMap(h.map);
      const all = walkable(map, h.map.start);
      const near = (p: { x: number; y: number }, r: number): boolean => all.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < r);
      const what = `${h.door.id} ${h.plan} ${h.flip}`;
      expect(all.length, what).toBeGreaterThan(90);
      expect(near(h.sill, 0.6), `${what} door`).toBe(true);
      for (const s of h.spots) expect(near(s, 0.5), `${what} person ${s.x} ${s.y}`).toBe(true);
      for (const s of h.stores) expect(near(s, 1.15), `${what} ${s.type}`).toBe(true);
      expect(h.spots.length, what).toBeGreaterThan(1);
      rooms++;
    }
    expect(rooms).toBe(300);
  });

  it('burns only when the house burns, and leaves a way through the fire', () => {
    for (let i = 0; i < 60; i++) {
      expect(furnish(door(i, 'reichtonia', 2), 'day').flames).toEqual([]);
      const h = furnish(door(i, 'reichtonia', (i % 3) + 1, true), 'fire');
      expect(h.flames.length).toBeGreaterThan(2);
      for (const f of h.flames) expect(Math.hypot(f.x - h.sill.x, f.y - h.sill.y)).toBeGreaterThan(1.3);
    }
  });
});
