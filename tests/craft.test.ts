import { describe, expect, it } from 'vitest';
import gatherJson from '../data/gather.json';
import { plainCharacter } from '../src/core/character';
import { gear } from '../src/core/data';
import { goods, POTION } from '../src/core/items';
import { siege } from '../src/core/siegeData';
import { t } from '../src/core/strings';
import { World } from '../src/combat/world';
import { Hero } from '../src/entities/hero';
import { MEALS, useGood } from '../src/entities/use';
import { make, planOf, RECIPES, valueOf } from '../src/open/craft';
import { asks } from '../src/open/market';
import { TASKS } from '../src/open/errands';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { NODE_KINDS, nodesOf } from '../src/world/sow';

const AREAS = ['march', 'cove', 'pass', 'the_wall', 'old_road'];
const hero = (level = 10): Hero => {
  const h = new Hero(plainCharacter('fighter', 'reichtonian')).put(23, 17);
  h.setLevel(level);
  return h;
};

describe('gathering', () => {
  it('puts everything where somebody can get to it, always in the same places', { timeout: 30000 }, () => {
    for (const area of AREAS) {
      const map = mapData(area, 0, true);
      const m = new GameMap(map);
      const nodes = nodesOf(map);
      const wish = (gatherJson.areas as unknown as Record<string, [string, number][]>)[area]!.reduce((n, [, k]) => n + k, 0);
      expect(nodes.length, area).toBeGreaterThan(wish * 0.8);
      for (const n of nodes) {
        expect(m.blocks(n.at.x, n.at.y), `${area} ${n.kind} ${n.at.x} ${n.at.y}`).toBe(false);
        if (n.kind === 'fish') expect(['water', 'sea']).toContain(m.cell(n.x, n.y));
      }
      expect(nodesOf(mapData(area, 0, true))).toEqual(nodes);
    }
  });
  it('gives each region something of its own, and the rare things to the dangerous ones', { timeout: 30000 }, () => {
    const all = Object.fromEntries(AREAS.map((a) => [a, nodesOf(mapData(a, 0, true))]));
    const has = (area: string, kind: string): number => all[area]!.filter((n) => n.kind === kind).length;
    expect(has('march', 'silver')).toBeLessThan(2);
    expect(has('old_road', 'silver') + has('pass', 'silver')).toBeGreaterThan(6);
    expect(has('cove', 'fish')).toBeGreaterThan(2);
    for (const k of Object.keys(NODE_KINDS)) expect(AREAS.some((a) => has(a, k)), k).toBe(true);
    // No war, no gathering: the campaign maps stay as they are
    for (const a of AREAS) expect(nodesOf(mapData(a, 0, false))).toEqual([]);
  });
});

describe('making things', () => {
  it('knows every thing it needs and every word it says', () => {
    expect(RECIPES.length).toBeGreaterThan(29);
    for (const r of RECIPES) {
      for (const id of [...Object.keys(r.needs), ...(r.makes && !r.gear ? [r.makes[0]] : [])]) expect(id === POTION.id || goods.has(id), `${r.id} ${id}`).toBe(true);
      if (r.lift) expect(t(`craft.lift.${r.id}`)).not.toContain('craft.');
    }
    for (const g of goods.values()) expect(t(`sub.${g.sub}`), g.id).not.toContain('sub.');
    for (const [id, m] of Object.entries(MEALS)) expect(goods.get(id)?.use, `${id} ${m.minutes}`).toBe('meal');
    for (const q of TASKS) for (const id of Object.keys(q.needs ?? {})) expect(goods.has(id), q.id).toBe(true);
  });
  it('can make every recipe, takes what it needs, and leaves the rest', () => {
    for (const r of RECIPES) {
      const h = hero(12);
      if (r.lift) for (const id of ['gladius.common.4.7', 'lorica.common.4.7']) {
        h.pack.store(id);
        h.wear(id, gear.get(id)!.slot);
      }
      for (const [id, n] of planOf(h, r).needs) h.pack.give(id, n + 2);
      const before = planOf(h, r);
      expect(before.no, `${r.id}: ${before.no}`).toBeNull();
      const had = r.makes && !r.gear ? h.pack.count(r.makes[0]) : 0;
      const store = Object.fromEntries(before.needs.map(([id]) => [id, h.pack.count(id)]));
      expect(make(h, r)).toBe(1);
      for (const [id, n] of before.needs) if (id !== before.good) expect(h.pack.count(id), `${r.id} ${id}`).toBe(store[id]! - n);
      if (before.good) expect(h.pack.count(before.good)).toBe(had + before.n - (before.needs.find(([id]) => id === before.good)?.[1] ?? 0));
      if (before.gear && !r.lift) expect(h.bag).toContain(before.gear.id);
      if (r.lift) expect(h.worn[r.lift[0]]).toBe(before.gear!.id);
    }
  });
  it('costs a little less than buying it', () => {
    for (const level of [5, 10, 16]) for (const r of RECIPES) {
      const h = hero(level);
      if (r.lift) continue;
      const p = planOf(h, r);
      const cost = p.needs.reduce((n, [id, k]) => n + valueOf(id) * k, 0);
      const price = p.gear ? asks(p.gear) : Math.ceil(valueOf(p.good!) * siege.shop.dearGoods) * p.n;
      expect(cost / price, `${r.id} at level ${level}: ${cost} for ${price}`).toBeLessThan(1);
      expect(cost / price, `${r.id} at level ${level}: ${cost} for ${price}`).toBeGreaterThan(0.18);
      // And nobody gets rich by making things and selling them
      const sold = p.gear ? p.gear.value * siege.shop.sells : valueOf(p.good!) * siege.shop.sellsGoods * p.n;
      expect(sold, `${r.id} sells for more than it costs`).toBeLessThan(cost * 1.35 + 2);
    }
  });
  it('never makes the best there is', () => {
    for (const r of RECIPES) expect(r.gear).not.toBe('legendary');
    const h = hero(12);
    h.pack.store('gladius.masterwork.12.7');
    h.wear('gladius.masterwork.12.7', 'weapon');
    expect(planOf(h, RECIPES.find((r) => r.id === 'betterweapon')!).no).not.toBeNull();
  });
  it('a full bag says so, and nothing is lost', () => {
    const h = hero(12);
    const r = RECIPES.find((q) => q.id === 'helm')!;
    for (const [id, n] of planOf(h, r).needs) h.pack.give(id, n);
    for (let i = 0; h.pack.room > 0; i++) h.pack.store(`gladius.common.${1 + (i % 9)}.${i}`);
    const had = h.pack.count('iron_scrap');
    expect(planOf(h, r).no).toBe(t('shop.bagfull'));
    expect(make(h, r)).toBe(0);
    expect(h.pack.count('iron_scrap')).toBe(had);
  });
  it('a meal helps for some minutes, and then it is over', () => {
    const h = hero(10);
    const w = new World(new GameMap(mapData('proving_ground')), 3, h);
    const before = h.maxHp;
    h.pack.give('hunters_stew');
    expect(useGood(w, 'hunters_stew', () => false)).toBe('use.fed');
    expect(h.maxHp).toBe(before + MEALS.hunters_stew!.bonus.health!);
    for (const m of h.fed.values()) m.left = 0.05;
    for (let i = 0; i < 10; i++) w.tick({ move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set() }, false);
    expect(h.maxHp).toBe(before);
  });
});
