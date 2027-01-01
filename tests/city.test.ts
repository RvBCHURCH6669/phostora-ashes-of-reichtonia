import { ATHANOR } from '../src/art/athanor';
import { GREAT_HALL } from '../src/art/greatHall';
import { HOUSES } from '../src/art/houses';
import { MIDSTAD } from '../src/art/midstad';
import { WHITE_CITY } from '../src/art/whiteCity';
import { describe, expect, it } from 'vitest';
import { midstad } from '../src/core/midstadData';
import { census, city, cityMap, type CityPlan } from '../src/world/city';
import { GameMap } from '../src/world/map';
import { mapData, sparse } from '../src/world/maps';

const plan = midstad as unknown as CityPlan;

describe('Midstad', () => {
  const c = city(plan, 0);
  it('has six, four, three and one part', () => {
    expect(census(c)).toEqual({ outer: 6, old: 4, inner: 3, palace: 1 });
    expect(c.fort.walls.map((w) => w.id)).toEqual(['outer', 'middle', 'divider', 'inner']);
    // The divider is the low one
    expect(Math.min(...c.fort.walls.map((w) => w.high))).toBe(c.fort.walls[2]!.high);
  });
  it('only takes the short way through its sums where no wall, stair or hill is near', () => {
    const f = c.fort;
    let plain = 0;
    for (let i = 0; i < 40000; i++) {
      const [x, y] = [(i * 0.6180339887 % 1) * c.w, (i * 0.7548776662 % 1) * c.h];
      if (!f.plain(x, y)) continue;
      plain++;
      const { r, a } = f.polar(x, y);
      expect(f.gap(x, y, true, true)).toBeGreaterThan(2.2);
      expect(f.stairAt(r, a)).toBe(null);
      expect(r).toBeGreaterThan(f.plan.mound.r + f.plan.mound.long);
    }
    // Most of the city is street, or this would not be worth it
    expect(plain).toBeGreaterThan(16000);
  });
  it('can be walked through, from the gate into every part and up to the castle', () => {
    const m = new GameMap(cityMap(plan, 0));
    // Whoever is one metre wide gets through
    const free = new Uint8Array(m.w * m.h);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const p = { x: x + 0.5, y: y + 0.5, z: m.rise(x + 0.5, y + 0.5) };
      m.collide(p, 0.35);
      free[y * m.w + x] = !m.blocks(x + 0.5, y + 0.5) && Math.hypot(p.x - x - 0.5, p.y - y - 0.5) < 0.3 ? 1 : 0;
    }
    const start = Math.floor(c.fort.cy + 95) * m.w + c.fort.cx;
    const seen = new Set([start]);
    for (const q of seen) for (const d of [1, -1, m.w, -m.w]) if (free[q + d] && !seen.has(q + d)) seen.add(q + d);
    const found = new Set<string>();
    for (const q of seen) {
      const s = c.fort.section((q % m.w) + 0.5, Math.floor(q / m.w) + 0.5);
      if (s) found.add(s.section.id);
    }
    expect([...found].sort()).toEqual(c.fort.rings.flatMap((r) => r.sections.map((s) => s.id)).sort());
    expect([4, 5, 6, 7, 8].filter((d) => seen.has(Math.floor(c.fort.cy + d) * m.w + c.fort.cx))).toEqual([4, 5, 6, 7, 8]);
  });
  it('looks worse after every night, ring by ring', { timeout: 40000 }, () => {
    const at = [1, 10, 20, 35, 50, 60].map((n) => city(plan, n));
    const sum = (n: number, id: string): number => at[n]!.objects.filter((o) => o.type === 'building' && Number(o.burn ?? 0) > 0 && c.fort.section(o.x + Number(o.w) / 2, o.y + 0.6)?.ring.id === id).length;
    expect(sum(1, 'outer')).toBeGreaterThan(10);
    expect(sum(3, 'outer')).toBeGreaterThan(sum(1, 'outer'));
    expect(sum(1, 'old')).toBe(0);
    expect(sum(4, 'old')).toBeGreaterThan(sum(3, 'old'));
    expect(sum(2, 'inner')).toBe(0);
    expect(sum(4, 'inner')).toBeGreaterThan(0);
  });
  it('is thinned out for weak phones, like Athanor, but keeps its houses, signs and lamps', () => {
    for (const id of ['midstad', 'athanor']) {
      const all = mapData(id).objects;
      const few = sparse(mapData(id)).objects;
      const count = (list: typeof all, f: (t: string) => boolean): number => list.filter((o) => f(o.type)).length;
      const small = (t: string): boolean => ['tuft', 'barrel', 'crate', 'pots', 'sacks'].includes(t);
      expect(count(few, small)).toBeLessThan(count(all, small) * 0.65);
      for (const type of ['building', 'tower', 'signpost', 'lamp', 'flag', 'stall']) expect(count(few, (t) => t === type)).toBe(count(all, (t) => t === type));
    }
  });
  it('never shares the name of a house with another city, or one of them gets the wrong houses', () => {
    const names = [ATHANOR, WHITE_CITY, HOUSES, MIDSTAD, GREAT_HALL].flatMap((x) => Object.keys(x));
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    // And every city only builds in its own style
    const styles = (id: string): string[] => [...new Set(mapData(id).objects.filter((o) => o.type === 'building').map((o) => String(o.style)))];
    expect(styles('midstad').filter((n) => !(n in MIDSTAD))).toEqual([]);
    expect(styles('athanor').filter((n) => n in MIDSTAD)).toEqual([]);
  });
});
