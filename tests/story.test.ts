import { describe, expect, it } from 'vitest';
import raw from '../data/cast.json';
import { cast, inCast } from '../src/core/cast';
import { plainCharacter } from '../src/core/character';
import { World } from '../src/combat/world';
import { Hero } from '../src/entities/hero';
import { CHAPTERS, LINES } from '../src/story/chapters';
import { Talk, able, holds, type Flags, type Line, type Listener } from '../src/story/talk';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { SKILLS } from './bot';
import { tell } from './player';

const listener = (people = 'dwarf', body: 'm' | 'f' = 'f', flags: Flags = {}): Listener => {
  const who = plainCharacter('fighter', people, body);
  who.name = 'Tessa Vale';
  return { who, scores: { str: 15, dex: 10, con: 12, int: 9, wis: 11, cha: 13 }, flags };
};
const every = (lines: readonly Line[]): Line[] => lines.flatMap((l) => [l, ...(l.choices ?? []).flatMap((c) => every(c.then ?? []))]);

describe('talks', () => {
  it('checks people, body, scores and what has happened', () => {
    const l = listener('dwarf', 'f', { saved: true });
    expect(holds('people=dwarf', l)).toBe(true);
    expect(holds('body=m', l)).toBe(false);
    expect(holds('str>=15 & saved', l)).toBe(true);
    expect(holds('!saved | people=goblin', l)).toBe(false);
    expect(able('str 13', l)).toBe(true);
    expect(able('int 13', l)).toBe(false);
  });
  it('skips what does not fit, fills in the name, and adds up hidden numbers', () => {
    const l = listener();
    const talk = new Talk([{ who: 'decimus', if: 'people=goblin', text: 'no' }, { who: 'decimus', text: 'Hello, {name}.', choices: [{ text: 'a', need: 'int 18' }, { text: 'b', set: { kindness: 2 }, then: [{ who: 'decimus', text: 'then' }] }] }, { who: '', text: 'end' }], l);
    expect(talk.text).toBe('Hello, Tessa.');
    talk.choose(0);
    expect(talk.text).toBe('Hello, Tessa.');
    talk.choose(1);
    expect(l.flags.kindness).toBe(2);
    expect(talk.text).toBe('then');
    expect(talk.next()).toBe(true);
    expect(talk.next()).toBe(false);
  });
  it('only lets people speak who exist, with at most four answers and no banned words', () => {
    for (const [id, lines] of Object.entries(LINES)) {
      for (const line of every(lines)) {
        expect(line.who === '' || line.who === 'you' || inCast(line.who), `${id}: ${line.who}`).toBe(true);
        expect(line.choices?.length ?? 0).toBeLessThanOrEqual(4);
        expect(line.text.length, `${id}: ${line.text}`).toBeLessThan(210);
        const all = [line.text, ...(line.choices ?? []).map((c) => c.text)].join(' ');
        expect(all).not.toMatch(/ashvole|ashfall|aeridor|coalition|\b(damn|hell|shit|bastard|bitch)\b/i);
      }
    }
  });
  it('leaves nobody without an answer that works', () => {
    const weak: Listener = { ...listener(), scores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 } };
    for (const [id, lines] of Object.entries(LINES)) for (const line of every(lines)) if (line.choices) expect(line.choices.some((c) => !c.if && able(c.need, weak)), id).toBe(true);
  });
});

describe('the cast', () => {
  it('can all be read', () => {
    for (const id of Object.keys(raw)) expect(cast(id).name.length).toBeGreaterThan(0);
  });
  it('is ready for every chapter that needs it', () => {
    for (const c of Object.values(CHAPTERS)) {
      for (const id of [...c.cast, ...c.speakers]) expect(inCast(id), id).toBe(true);
      const map = new GameMap(mapData(c.area));
      expect(map.collide({ ...map.data.start }, 0.34), c.area).toBe(false);
    }
  });
});

describe('chapters', () => {
  // Three different ways to fight, on every road of the story. The table for all classes is in balance.test.ts.
  for (const [job, people, body] of [['fighter', 'reichtonian', 'm'], ['wizard', 'silvacin', 'f'], ['rogue', 'goblin', 'f']] as const) {
    it(`the jail lets a ${job} out`, { timeout: 30000 }, () => {
      const r = tell('tripolis_jail', job, SKILLS.normal!, { people, body });
      expect(r.said.join('\n')).toContain("don't let Reichtonia fall.");
      expect(r.to).toBe('tripolis_street');
      expect(r.saves).toEqual(['armed']);
      expect(r.world.hero.unarmed).toBe(false);
      expect(r.world.actors.find((a) => a.name === 'Decimus Varro')?.team).toBe('hero');
      expect(r.level).toBe(1);
    });
    it(`the streets lead a ${job} to the docks`, { timeout: 30000 }, () => {
      const r = tell('tripolis_street', job, SKILLS.normal!, { people, body });
      expect(r.to).toBe('tripolis_docks');
      expect(r.saves).toEqual(['start', 'plaza', 'plaza']);
      expect(r.level).toBe(2);
      expect(r.world.hero.powers.learned).toBe(2);
      // Only Reichtonians worry about women who fight, and they say it kindly
      expect(r.said.some((x) => /You shouldn't be out here/.test(x))).toBe(body === 'f');
    });
    it(`the last gate holds with a ${job}, and the ship leaves`, { timeout: 30000 }, () => {
      const r = tell('tripolis_docks', job, SKILLS.normal!, { people, body, level: 2 });
      expect(r.to).toBe('end');
      expect(r.saves).toEqual(['start', 'after']);
      expect(r.world.hero.riding).not.toBeNull();
      expect(r.world.actors.filter((a) => a.maxHp === 1e6 && a.alive)).toHaveLength(0);
    });
  }
  it('can go on from every checkpoint', { timeout: 30000 }, () => {
    expect(tell('tripolis_jail', 'cleric', SKILLS.good!, { place: 'armed', flags: { torn: true, fight: true, taken: true } }).to).toBe('tripolis_street');
    expect(tell('tripolis_street', 'cleric', SKILLS.good!, { place: 'plaza' }).level).toBe(2);
    const late = tell('tripolis_street', 'cleric', SKILLS.good!, { place: 'plaza', level: 2, flags: { stirred: true, stood: true } });
    expect(late.to).toBe('tripolis_docks');
    expect(late.time).toBeLessThan(40);
    expect(tell('tripolis_docks', 'cleric', SKILLS.good!, { place: 'after' }).to).toBe('end');
  });
  it('leaves strays in the side streets alone while the hero stays with the crowd', { timeout: 30000 }, () => {
    const r = tell('tripolis_street', 'fighter', SKILLS.good!, { limit: 14 });
    const shy = r.world.foes().filter((a) => a.shy);
    expect(shy.length).toBeGreaterThan(6);
    expect(shy.every((a) => a.hp === a.maxHp)).toBe(true);
  });
  it('holds back level 2 until its moment', () => {
    const w = new World(new GameMap(mapData('proving_ground')), 1, new Hero(plainCharacter('fighter')).put(20, 17));
    w.hero.cap = 1;
    w.hero.learn(w, 5000);
    expect(w.hero.level).toBe(1);
    w.hero.cap = 0;
    w.hero.learn(w, 1);
    expect(w.hero.level).toBe(2);
  });
});
