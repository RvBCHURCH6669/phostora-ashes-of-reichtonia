import { describe, expect, it } from 'vitest';
import { entries } from '../src/admin/entries';
import { LINE } from '../src/admin/line';
import { Lock, SHUT_SECONDS, TRIES } from '../src/admin/lock';
import { ADMIN_PASSWORD } from '../src/admin/password';
import { stateAt } from '../src/admin/state';
import { plainCharacter } from '../src/core/character';
import { gear } from '../src/core/data';
import { Saves, type SaveData, type Store } from '../src/core/save';
import { Hero } from '../src/entities/hero';
import { mapData } from '../src/world/maps';

const SOURCES = import.meta.glob<string>('/src/story/*.ts', { eager: true, query: '?raw', import: 'default' });
const memory = (): Store & { all: Map<string, string> } => {
  const all = new Map<string, string>();
  return { all, getItem: (k) => all.get(k) ?? null, setItem: (k, v) => void all.set(k, v), removeItem: (k) => void all.delete(k) };
};
const some = (name: string): SaveData => ({ version: 1, savedAt: 1, title: { name, place: 'x', level: 3 }, area: 'march', checkpoint: 'start', seed: 1, player: {}, flags: {} });

describe('the password', () => {
  it('lets in who knows it, in capital or small letters, and nobody else', () => {
    const lock = new Lock(() => 0, null);
    expect(lock.try('nope')).toBe('wrong');
    expect(lock.try('')).toBe('wrong');
    expect(lock.try(ADMIN_PASSWORD)).toBe('right');
    expect(lock.try(ADMIN_PASSWORD.toLowerCase())).toBe('right');
  });
  it('shuts for a while after too many wrong tries, and loading the page again does not help', () => {
    let now = 1000;
    const store = memory();
    const lock = new Lock(() => now, store);
    for (let i = 1; i < TRIES; i++) expect(lock.try('X')).toBe('wrong');
    expect(lock.try('X')).toBe('shut');
    expect(lock.try(ADMIN_PASSWORD)).toBe('shut');
    expect(new Lock(() => now, store).try(ADMIN_PASSWORD)).toBe('shut');
    now += SHUT_SECONDS * 1000 + 1;
    expect(lock.try(ADMIN_PASSWORD)).toBe('right');
  });
  it('is not written anywhere else, and nothing says that somebody knew it', () => {
    const store = memory();
    new Lock(() => 0, store).try(ADMIN_PASSWORD);
    expect([...store.all.values()].join()).toBe('0 0');
  });
});

describe('the real save', () => {
  it('is not touched by anything an admin session does', () => {
    const store = memory();
    const saves = new Saves(store);
    saves.write('auto', some('mine'));
    saves.write('1', some('mine too'));
    const before = JSON.stringify([...store.all]);
    saves.beginAdmin();
    expect(saves.read('auto')).toBeNull();
    saves.write('auto', some('test'));
    saves.write('1', some('test'));
    saves.importText('2', saves.exportText('auto'));
    saves.remove('1');
    expect(saves.read('auto')!.title.name).toBe('test');
    expect(JSON.stringify([...store.all])).toBe(before);
    const late = saves.read('auto')!;
    saves.endAdmin();
    // Something that was still on its way comes too late
    saves.write('auto', late);
    expect(JSON.stringify([...store.all])).toBe(before);
    expect(saves.read('auto')!.title.name).toBe('mine');
  });
});

describe('the entries', () => {
  const all = entries();
  it('has every checkpoint that a chapter can set', () => {
    const known = new Set(LINE.map((p) => p.place));
    const found = new Set<string>();
    for (const text of Object.values(SOURCES)) for (const m of text.matchAll(/\bs\.mark\(([^;]*)\)/g)) for (const q of m[1]!.matchAll(/'([^']+)'/g)) found.add(q[1]!);
    const missing = [...found].filter((p) => !known.has(p) && !['siege', 'city'].includes(p));
    expect(missing).toEqual([]);
  });
  it('gives every entry a name of its own and a place to go to', () => {
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
    for (const e of all) {
      expect(e.title, e.id).not.toMatch(/^admin\.|^area\./);
      expect(!!e.film || !!e.to.campaign || !!e.to.open, e.id).toBe(true);
      if (e.both && !(e.to.campaign && e.to.open)) expect(e.why, e.id).not.toBe('');
    }
  });
  it('makes a save for every point that the hero can really wear and use', () => {
    for (const job of ['fighter', 'ranger', 'wizard', 'rogue', 'cleric']) for (const p of LINE) for (const tier of [null, 4]) {
      const d = stateAt({ area: p.area, place: p.place, point: p }, plainCharacter(job), { level: null, tier });
      expect(d.admin).toBe(true);
      const hero = new Hero(plainCharacter(job));
      hero.setLevel(d.title.level);
      const worn = d.player.worn as Record<string, string>;
      for (const id of Object.values(worn)) expect(hero.canWear(gear.get(id)!), `${job} ${p.id} ${id}`).toBe(true);
      expect(worn.weapon, `${job} ${p.id}`).toBeTruthy();
      hero.talents.extra = Number(d.player.moments);
      hero.talents.load(d.player.talents);
      expect(hero.talents.left, `${job} ${p.id}`).toBe(0);
    }
  });
  it('knows the right night, flags and time for a few points', () => {
    const at = (id: string): SaveData => {
      const p = LINE.find((q) => q.id === id)!;
      return stateAt({ area: p.area, place: p.place, point: p }, plainCharacter(), { level: null, tier: null });
    };
    expect(at('tripolis_jail/start').flags.torn).toBeUndefined();
    expect(at('midstad/night50b').flags).toMatchObject({ siege: 50, side: 'brandaria', flask: true });
    expect(at('midstad/day1').flags.siege).toBeUndefined();
    const open = stateAt({ area: 'midstad', place: 'start', open: true }, plainCharacter(), { level: 25, tier: 4 });
    expect(open.flags).toMatchObject({ open: true });
    expect(open.flags.siege).toBeUndefined();
    expect(open.title.level).toBe(25);
  });
  it('only leads to maps that exist', () => {
    for (const e of all) for (const v of ['campaign', 'open'] as const) {
      const j = e.to[v];
      if (j) expect(() => mapData(j.area, j.night ?? j.point?.night ?? 0, j.open === true), `${e.id} ${v}`).not.toThrow();
    }
  });
});
