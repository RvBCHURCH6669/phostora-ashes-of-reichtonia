import { describe, expect, it } from 'vitest';
import { World } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import { classChoices, classes, levels, talents } from '../src/core/data';
import type { Action, Intent } from '../src/core/input';
import type { Actor } from '../src/entities/actor';
import { Hero } from '../src/entities/hero';
import { momentsOf, talentText } from '../src/entities/talents';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';

const idle: Intent = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, block: false, pressed: new Set() };
const press = (...a: Action[]): Intent => ({ ...idle, pressed: new Set(a) });
function stage(job: string, level = 25, path = '') {
  const c = plainCharacter(job);
  c.job = job;
  c.path = path || (classChoices[job]?.options[0]?.id ?? '');
  const h = new Hero(c).put(23, 17);
  h.setLevel(level);
  h.talents.extra = 9;
  const w = new World(new GameMap(mapData('proving_ground')), 3, h);
  const run = (seconds: number, i: Intent = idle): void => {
    for (let n = Math.max(1, Math.round(seconds * 60)); n > 0; n--) {
      w.tick(i, false);
      w.events.length = 0;
      i = { ...i, pressed: new Set() };
    }
  };
  const foe = (x = 24.3, y = 17): Actor => {
    const a = w.spawn('hell_thrall', x, y);
    a.brain = null;
    a.hp = a.maxHp = 9000;
    a.alert = true;
    Object.assign(a, { weight: 1e6 });
    return a;
  };
  return { w, h, run, foe };
}
/** Learns everything on the way to a talent, and the talent itself. */
function reach(h: Hero, give: string): void {
  for (const b of h.talents.tree) if (b.talents.some((x) => give in h.talents.shape(x).gives)) for (const x of b.talents) for (let i = 0; i < x.ranks; i++) h.talents.learn(x.id);
}
const JOBS = [...classes.keys()];

describe('the talent trees', () => {
  it('has one for every class: three branches, five tiers, and just enough points at the last level', () => {
    const all = levels.length - 1 + talents.moments.length;
    for (const job of JOBS) {
      const tree = talents.classes[job]!;
      expect(tree, job).toHaveLength(3);
      expect(tree.reduce((n, b) => n + b.talents.reduce((m, t) => m + t.ranks, 0), 0), job).toBe(all);
      const ids = tree.flatMap((b) => b.talents.map((t) => t.id));
      expect(new Set(ids).size).toBe(ids.length);
      for (const b of tree) {
        expect(b.talents.filter((t) => t.capstone)).toHaveLength(1);
        for (const t of b.talents) for (const f of t.from) expect(b.talents.find((x) => x.id === f)!.tier, t.id).toBeLessThan(t.tier);
      }
      // Whoever has reached the last level has room for everything, and nothing is out of reach
      const { h } = stage(job);
      for (const b of tree) for (const t of b.talents) for (let i = 0; i < t.ranks; i++) expect(h.talents.learn(t.id), `${job} ${t.id}`).toBe(true);
      expect(h.talents.left).toBe(0);
    }
  });
  it('writes every number it gives into its words, and nothing else', () => {
    for (const job of JOBS) for (const b of talents.classes[job]!) for (const t of b.talents) for (const x of [t, ...Object.values(t.byPath ?? {})]) {
      const named = [...x.text.matchAll(/\{([\w.]+)\}/g)].map((m) => m[1]!).sort();
      expect(named, `${job} ${x.name}`).toEqual(Object.keys(x.gives).sort());
      expect(talentText(x, 2)).not.toMatch(/[{}]/);
    }
  });
  it('uses every kind of number somewhere in the game', () => {
    const code = Object.values(import.meta.glob<string>('../src/{entities,combat}/*.ts', { query: '?raw', import: 'default', eager: true })).join('\n');
    const kinds = new Set(JOBS.flatMap((j) => talents.classes[j]!.flatMap((b) => b.talents.flatMap((t) => [t, ...Object.values(t.byPath ?? {})].flatMap((x) => Object.keys(x.gives))))));
    // The seven of the gear are added in one go, and waits and times are looked up by the name of the ability
    const gear = ['health', 'armour', 'damage', 'crit', 'speed', 'mana', 'stamina'];
    for (const k of kinds) expect(gear.includes(k) || code.includes(`'${k}'`) || (k.endsWith('.cool') && code.includes('`${id}.cool`')) || (k.endsWith('.time') && code.includes('`${id}.time`')), k).toBe(true);
  });
  it('opens tier by tier', () => {
    const { h } = stage('fighter');
    const T = h.talents;
    expect(T.why('steel_1')).toBe(null);
    expect(T.why('steel_2')).toBe('from');
    T.learn('steel_1');
    expect(T.why('steel_2')).toBe('needs');
    T.learn('steel_1');
    expect(T.learn('steel_2')).toBe(true);
    expect(T.why('steel_6')).toBe('from');
    expect(T.spent).toBe(3);
  });
  it('gives points for levels and for the great moments of the story', () => {
    const { h } = stage('bard', 1);
    h.talents.extra = 0;
    expect(h.talents.earned).toBe(0);
    h.setLevel(4);
    expect(h.talents.earned).toBe(3);
    const none = (): boolean => false;
    expect(momentsOf('tripolis_jail', none, 0, false)).toHaveLength(0);
    expect(momentsOf('tripolis_street', none, 0, false)).toHaveLength(1);
    expect(momentsOf('march', (a) => a === 'cove', 0, false)).toHaveLength(3);
    expect(momentsOf('midstad', none, 20, false)).toHaveLength(7);
    expect(momentsOf('march', none, 0, true)).toHaveLength(talents.moments.length);
  });
  it('gives everything back for coins, and keeps what was saved', () => {
    const { h } = stage('wizard', 9);
    for (const id of ['study_1', 'study_1', 'study_2']) h.talents.learn(id);
    const mana = h.maxMana;
    const copy = stage('wizard', 9).h;
    copy.talents.load(h.talents.save());
    expect(copy.maxMana).toBe(mana);
    expect(h.talents.respec()).toBe(false);
    h.coins = 1000;
    expect(h.talents.respec()).toBe(true);
    expect(h.coins).toBe(1000 - talents.respec.base - 9 * talents.respec.perLevel);
    expect(h.talents.spent).toBe(0);
    expect(h.maxMana).toBeLessThan(mana);
    // Somebody else's talents, or the old ones, simply give their points back
    copy.talents.load({ heavy_hand: 3, steel_1: 2 });
    expect(copy.talents.spent).toBe(0);
  });
});

describe('what talents do', () => {
  const blow = (job: string, give: string, act: Action, ready: (s: ReturnType<typeof stage>, a: Actor) => void = () => undefined): [number, number] => {
    const deal = (learned: boolean): number => {
      let sum = 0;
      for (let i = 0; i < 12; i++) {
        const s = stage(job);
        for (let k = 0; k < i; k++) s.w.rng.next();
        if (learned) reach(s.h, give);
        const a = s.foe();
        ready(s, a);
        const was = a.hp;
        s.run(0.1);
        s.run(1.6, press(act));
        sum += was - a.hp;
      }
      return sum;
    };
    return [deal(false), deal(true)];
  };
  it('makes light, heavy and special attacks stronger', () => {
    for (const [job, give, act] of [['fighter', 'light', 'attack1'], ['barbarian', 'heavy', 'attack2'], ['wizard', 'special', 'attack5'], ['sorcerer', 'spell', 'attack1'], ['ranger', 'damage', 'attack1']] as const) {
      const [plain, more] = blow(job, give, act);
      expect(plain, job).toBeGreaterThan(0);
      expect(more, `${job} ${give}`).toBeGreaterThan(plain * 1.05);
    }
  });
  it('finishes off whoever is nearly dead', () => {
    const low = (_s: unknown, a: Actor): void => void (a.hp = 2500);
    const [plain, more] = blow('rogue', 'execute', 'attack1', low);
    const [, full] = blow('rogue', 'execute', 'attack1');
    expect(more).toBeGreaterThan(plain * 1.2);
    expect(more).toBeGreaterThan(full * 1.1);
  });
  it('keeps somebody standing once, and only once', () => {
    const { w, h } = stage('barbarian');
    reach(h, 'undying');
    const die = (): void => void w.strike(h, { amount: 5000, x: 0, y: 0, knock: 0, by: null });
    die();
    expect(h.alive).toBe(true);
    expect(h.hp).toBe(Math.round(h.maxHp * 0.4));
    die();
    expect(h.alive).toBe(false);
  });
  it('gives a part of a blow back to whoever dealt it', () => {
    const { w, h, foe } = stage('barbarian');
    reach(h, 'thorns');
    const a = foe();
    w.strike(h, { amount: 60, x: a.x, y: a.y, knock: 0, by: a });
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(h.alive).toBe(true);
  });
  it('makes abilities longer and quicker to come back', () => {
    const s = stage('barbarian');
    s.run(0.1, press('attack3'));
    const [cool, long] = [s.h.powers.cool[0], s.h.powers.live.get('rage')!];
    const m = stage('barbarian');
    reach(m.h, 'rage.time');
    m.run(0.1, press('attack3'));
    expect(m.h.powers.cool[0]).toBeLessThan(cool);
    expect(m.h.powers.live.get('rage')!).toBeGreaterThan(long * 1.4);
  });
  it('lets a kill shorten the wait, and heals with it', () => {
    const { h, w, foe, run } = stage('barbarian');
    reach(h, 'killcool');
    run(0.1, press('attack3'));
    const cool = h.powers.cool[0];
    h.hp = 50;
    w.kill(foe());
    expect(h.powers.cool[0]).toBeCloseTo(cool - 1, 1);
    expect(h.hp).toBeGreaterThan(50);
  });
  it('knows the fighting style, the blood and the animal', () => {
    for (const [job, path, give] of [['fighter', 'two', 'heavy'], ['fighter', 'dual', 'haste'], ['fighter', 'shield', 'block'], ['sorcerer', 'wild', 'surge'], ['sorcerer', 'shadow', 'drink'], ['ranger', 'hawk', 'crit']] as const) {
      const { h } = stage(job, 25, path);
      reach(h, give);
      expect(h.talents.gives(give), `${job} ${path}`).toBeGreaterThan(0);
    }
  });
  it('trades the wolf for a hawk, and the shield for a second blade', () => {
    const { h, w, run } = stage('ranger', 25, 'wolf');
    reach(h, 'pet.health');
    run(0.1);
    const strong = w.pet!.maxHp;
    expect(strong).toBeGreaterThan(stage('ranger', 25, 'wolf').w.pet!.maxHp * 1.4);
    h.repath(w, 'hawk');
    expect(w.pet!.kind).toBe('hawk');
    expect(w.actors.filter((a) => a.kind === 'wolf' || a.kind === 'hawk')).toHaveLength(1);
    const f = stage('fighter', 25, 'shield');
    f.h.repath(f.w, 'dual');
    expect(f.h.weapon.shield).toBe(false);
  });
});
