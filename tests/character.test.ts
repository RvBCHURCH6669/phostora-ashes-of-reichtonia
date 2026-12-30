import { describe, expect, it } from 'vitest';
import {
  canRaise, copyCharacter, dressAs, featuresOf, featureCount, looksOf, mayBe, needsPath, plainCharacter, pointsLeft, randomCharacter, randomName, readCharacter, recommended, scoresOf, setJob, settle, skinsOf, stepCost, weaponOf,
} from '../src/core/character';
import { classChoices, classes, looks, names, peoples, STATS, weapons } from '../src/core/data';
import { MARK_IDS } from '../src/art/marks';
import { heroDef } from '../src/art/defs';
import { bake } from '../src/art/bake';
import { portrait } from '../src/art/hero';
import { readPresets, writePreset } from '../src/core/presets';
import { t } from '../src/core/strings';
import { Hero } from '../src/entities/hero';

/** The same chance every time, so a failure can be repeated. */
const chance = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

describe('points', () => {
  it('costs one up to 13 and two after that', () => {
    expect([8, 12, 13, 14].map(stepCost)).toEqual([1, 1, 2, 2]);
    expect(pointsLeft(recommended('fighter'))).toBe(0);
  });
  it('every recommended spread is worth exactly the whole pool', () => {
    for (const id of classes.keys()) expect([id, pointsLeft(recommended(id))]).toEqual([id, 0]);
  });
  it('stops at 15 and at an empty pool', () => {
    const p = { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };
    while (canRaise(p, 'str')) p.str++;
    expect([p.str, pointsLeft(p)]).toEqual([15, 18]);
    for (const s of STATS) while (canRaise(p, s)) p[s]++;
    expect(pointsLeft(p)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...Object.values(p))).toBe(15);
  });
  it('adds what the people gives on top, for free', () => {
    const c = plainCharacter('fighter', 'reichtonian');
    expect(scoresOf(c).con).toBe(c.points.con + 2);
  });
});

describe('peoples and classes', () => {
  it('has eight races, four homelands and nine classes', () => {
    expect(new Set([...peoples.values()].map((p) => p.race)).size).toBe(8);
    expect([...peoples.values()].filter((p) => p.race === 'human').length).toBe(4);
    expect(classes.size).toBe(9);
  });
  it('lets only Reichtonians be paladins', () => {
    for (const p of peoples.keys()) expect(mayBe(p, 'paladin')).toBe(p === 'reichtonian');
    const c = plainCharacter('paladin');
    c.people = 'dwarf';
    expect(settle(c).job).toBe('fighter');
  });
  it('makes sorcerers choose their blood', () => {
    const c = plainCharacter();
    setJob(c, 'sorcerer');
    expect(needsPath(c)).toBe(true);
    expect(classChoices.sorcerer!.options.length).toBe(5);
  });
  it('gives every class and style a real weapon', () => {
    for (const job of classes.keys()) {
      const c = plainCharacter(job);
      for (const path of classChoices[job]?.options.map((o) => o.id) ?? ['']) expect(weapons.has(weaponOf({ job, path }))).toBe(true);
      expect(new Hero(c).maxHp).toBeGreaterThan(20);
    }
  });
  it('has at least twenty names of each kind for every people', () => {
    for (const p of peoples.keys()) for (const k of ['m', 'f', 'last'] as const) expect([p, k, new Set(names[p]![k]).size >= 20]).toEqual([p, k, true]);
    for (const p of peoples.keys()) for (const body of ['m', 'f'] as const) for (let i = 0; i < 40; i++) expect(randomName({ people: p, body }, chance(i)).length).toBeLessThanOrEqual(28);
  });
  it('has a picture and a word for every mark and feature', () => {
    for (const p of peoples.keys()) {
      for (const m of looksOf({ people: p }).marks) {
        expect(MARK_IDS).toContain(m);
        expect(t(`mark.${m}`)).not.toBe(`mark.${m}`);
      }
      for (const f of looksOf({ people: p }).features) expect(t(`feature.${f.key}`)).not.toBe(`feature.${f.key}`);
    }
  });
});

describe('heroes by chance and from saves', () => {
  it('only ever makes heroes that follow the rules', () => {
    for (let i = 0; i < 400; i++) {
      const c = randomCharacter(chance(i * 77));
      expect(mayBe(c.people, c.job)).toBe(true);
      expect(needsPath(c)).toBe(false);
      expect(skinsOf(c)).toContain(c.skin);
      expect(pointsLeft(c.points)).toBeLessThanOrEqual(1);
      expect(pointsLeft(c.points)).toBeGreaterThanOrEqual(0);
      expect(c.name.length).toBeGreaterThan(3);
      for (const f of featuresOf(c)) if (f.kind !== 'colour') expect(c.features[f.key]).toBeLessThan(featureCount(f));
      expect(readCharacter(JSON.parse(JSON.stringify(c)))).toEqual(settle(copyCharacter(c)));
    }
  });
  it('still opens saves from before the creator', () => {
    expect(readCharacter(undefined, 'ranger').job).toBe('ranger');
    expect(readCharacter(null, 'nonsense').job).toBe('fighter');
  });
  it('repairs a damaged hero instead of failing', () => {
    const c = readCharacter({ people: 'ghost', body: 'x', skin: 'red', hair: 99, face: -4, job: 'king', points: { str: 900 }, scars: 'no', mark: 'moon', features: null } as never);
    expect([c.people, c.body, c.hair, c.face, c.job, c.mark]).toEqual(['reichtonian', 'm', 7, 0, 'fighter', '']);
    expect(pointsLeft(c.points)).toBeGreaterThanOrEqual(0);
  });
  it('keeps three favourites', () => {
    const box = new Map<string, string>();
    const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) };
    expect(readPresets(store)).toEqual([null, null, null]);
    const c = randomCharacter(chance(5));
    writePreset(store, 1, c);
    expect(readPresets(store)[1]).toEqual(settle(copyCharacter(c)));
    expect(readPresets(store)[0]).toBeNull();
  });
});

describe('the pictures', () => {
  it('draws every people and body, inside the frame', () => {
    for (const p of peoples.keys()) {
      for (const body of ['m', 'f'] as const) {
        const c = dressAs(plainCharacter(), p, body);
        const face = portrait(c, 48);
        const whole = portrait(c, 56, { whole: true });
        const full = (q: { px: ArrayLike<number>; w: number; h: number }): number => {
          let n = 0;
          for (let i = 3; i < q.px.length; i += 4) if (q.px[i]! > 0) n++;
          return n / (q.w * q.h);
        };
        expect([p, body, full(face) > 0.3, full(whole) > 0.08]).toEqual([p, body, true, true]);
        // Nothing touches the top edge: no horn or crest is cut off
        expect([p, body, [...whole.px.slice(0, whole.w * 4)].every((v, i) => i % 4 !== 3 || v === 0)]).toEqual([p, body, true]);
      }
    }
  });
  it('makes a battlefield figure for each class', () => {
    for (const job of classes.keys()) expect(heroDef(plainCharacter(job)).id).toBe('hero');
    expect(typeof bake).toBe('function');
    expect(looks.ancestry.length).toBe(5);
  });
});
