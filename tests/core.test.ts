import { describe, expect, it } from 'vitest';
import { num, parseCsv } from '../src/core/csv';
import { Rng } from '../src/core/rng';
import { SAVE_VERSION, Saves, type SaveData } from '../src/core/save';
import { GameMap, type MapData } from '../src/world/map';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
const save: SaveData = {
  version: SAVE_VERSION, savedAt: 5, title: { name: 'Größe', place: 'Tripolis', level: 2 }, area: 'x', checkpoint: 'a', seed: 1, player: { x: 1 }, flags: {},
};

describe('data files', () => {
  it('reads quoted commas and names the bad cell', () => {
    const [row] = parseCsv('id,name,hp\nimp,"Small, nasty",30\n');
    expect(row).toEqual({ id: 'imp', name: 'Small, nasty', hp: '30' });
    expect(num(row!, 'hp', 'enemies.csv')).toBe(30);
    expect(() => num(row!, 'name', 'enemies.csv')).toThrow(/imp.*name/);
  });
});

describe('saves', () => {
  it('survives an export and import', () => {
    const s = new Saves(memory());
    s.write('1', save);
    const text = s.exportText('1');
    const other = new Saves(memory());
    other.importText('2', `  ${text.slice(0, 20)}\n${text.slice(20)} `);
    expect(other.read('2')).toEqual(save);
    expect(other.latest()).toBe('2');
  });
  it('refuses junk', () => {
    const s = new Saves(memory());
    expect(() => s.importText('1', 'hello')).toThrow();
    expect(() => s.importText('1', 'PHOSTORA1:!!!!')).toThrow(/damaged/);
  });
});

describe('random numbers', () => {
  it('repeats with the same seed', () => {
    const a = new Rng(7);
    const b = new Rng(7);
    expect([a.next(), a.int(1, 9), a.next()]).toEqual([b.next(), b.int(1, 9), b.next()]);
  });
});

describe('walls', () => {
  const data: MapData = { id: 't', theme: 'dungeon', rows: ['#####', '#...#', '#...#', '#####'], start: { x: 2, y: 2 }, objects: [] };
  it('keeps a body inside the room', () => {
    const map = new GameMap(data);
    const p = { x: 0.5, y: 1.1 };
    expect(map.collide(p, 0.35)).toBe(true);
    expect(p.x).toBeGreaterThanOrEqual(1.34);
    expect(p.y).toBeGreaterThanOrEqual(1.34);
  });
});
