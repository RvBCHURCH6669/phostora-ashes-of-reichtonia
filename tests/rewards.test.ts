import { beforeEach, describe, expect, it } from 'vitest';
import { gear, levels, loot, enemies, bosses } from '../src/core/data';
import { changeSettings } from '../src/core/settings';
import type { Intent } from '../src/core/input';
import { levelFor, worth } from '../src/combat/stats';
import type { World, WorldEvent } from '../src/combat/world';
import { arena } from './bot';

const still = (more: Partial<Intent> = {}): Intent => ({ move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set(), ...more });
beforeEach(() => changeSettings({ difficulty: 'normal' }));

/** Runs until `done` or the time is up, and hands back everything that happened. */
function run(w: World, seconds: number, done: () => boolean = () => false, intent = still()): WorldEvent[] {
  const seen: WorldEvent[] = [];
  for (let i = 0; i < seconds * 60 && !done(); i++) {
    w.tick(intent, false);
    seen.push(...w.events.splice(0));
  }
  return seen;
}
const blow = (amount: number) => ({ amount, x: 0, y: 0, knock: 0, by: null });

describe('the burning staff', () => {
  it('burns the one it hits and everyone close by, but not those further off', () => {
    const { world: w } = arena('wizard');
    const { x, y } = w.hero;
    const [hit, near, far] = [w.spawn('hell_thrall', x + 5, y), w.spawn('hell_thrall', x + 5.6, y + 0.8), w.spawn('hell_thrall', x + 5, y + 5)];
    const seen = run(w, 1.5, () => hit.hp < hit.maxHp, still({ aim: { x: 1, y: 0 }, pressed: new Set(['attack1'] as const) }));
    expect(seen.some((e) => e.type === 'blast')).toBe(true);
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(near.maxHp - near.hp).toBeLessThan(hit.maxHp - hit.hp);
    expect(far.hp).toBe(far.maxHp);
  });
  it('throws plain fire with the light blow, and a great ball of fire with the heavy one', () => {
    const { world: w } = arena('wizard');
    const big: boolean[] = [];
    for (let i = 0; i < 240 && big.length < 4; i++) {
      const before = new Set(w.shots);
      w.tick(still({ aim: { x: 1, y: 0 }, pressed: new Set([big.length === 2 ? 'attack2' : 'attack1'] as const) }), false);
      for (const s of w.shots) if (!before.has(s)) big.push(s.big);
    }
    expect(big).toEqual([false, false, true, false]);
  });
});

describe('the boss', () => {
  it('cannot be hurt while her pack lives, and is stunned when the last one falls', () => {
    const { world: w } = arena('fighter');
    w.god = true;
    const b = w.spawn('gravemaw', w.hero.x, w.hero.y - 7);
    b.hp = b.maxHp * 0.6;
    run(w, 20, () => !!b.ward);
    expect(b.ward).not.toBeNull();
    const hp = b.hp;
    expect(w.strike(b, blow(200))).toBe(0);
    expect(b.hp).toBe(hp);
    const pack = w.foes().filter((a) => a !== b);
    expect(pack.length).toBe(3);
    for (const a of pack) w.kill(a);
    run(w, 5, () => b.stunned > 0);
    expect(b.ward).toBeNull();
    const dazed = Array.from({ length: 20 }, () => w.strike(b, blow(20))).reduce((n, v) => n + v, 0);
    b.stunned = 0;
    const awake = Array.from({ length: 20 }, () => w.strike(b, blow(20))).reduce((n, v) => n + v, 0);
    expect(dazed / awake).toBeGreaterThan(1.3);
  });
  it('rages at the end, and the rage stops when she dies', () => {
    const { world: w } = arena('fighter');
    w.god = true;
    const b = w.spawn('gravemaw', w.hero.x, w.hero.y - 7);
    b.hp = b.maxHp * 0.2;
    run(w, 20, () => w.fury);
    expect(w.fury).toBe(true);
    w.kill(b);
    expect(w.fury).toBe(false);
  });
  it('blows apart before the treasure falls, and her promised piece is always in it', () => {
    const { world: w } = arena('ranger');
    const b = w.spawn('gravemaw', w.hero.x, w.hero.y - 7);
    w.kill(b);
    expect(w.finale).not.toBeNull();
    expect(w.drops.length).toBe(0);
    const seen = run(w, 4, () => !w.finale);
    expect(seen.filter((e) => e.type === 'death').length).toBe(1);
    const found = w.drops.filter((d) => d.kind === 'gear').map((d) => d.gear!.id);
    for (const id of loot.drops.gravemaw!.always ?? []) expect(found).toContain(id);
    expect(new Set(found).size).toBe(found.length);
    for (const id of found) expect(w.hero.canWear(gear.get(id)!)).toBe(true);
  });
});

describe('growing stronger', () => {
  it('goes up a level at the right amount of experience, and every wound closes', () => {
    for (let i = 1; i < levels.length; i++) {
      expect(levelFor(levels[i]! - 1)).toBe(i);
      expect(levelFor(levels[i]!)).toBe(i + 1);
    }
    const { world: w } = arena('fighter');
    const h = w.hero;
    const before = h.maxHp;
    h.hp = 10;
    h.learn(w, levels[2]!);
    expect(h.level).toBe(3);
    expect(h.maxHp).toBeGreaterThan(before);
    expect(h.hp).toBe(h.maxHp);
    expect(w.events.filter((e) => e.type === 'level').length).toBe(2);
    h.learn(w, 1e6);
    expect(h.level).toBe(levels.length);
  });
});

describe('gear', () => {
  const drop = (w: World, id: string): void => {
    const h = w.hero;
    w.drops.push({ kind: 'gear', gear: gear.get(id)!, x: h.x, y: h.y, z: 0, px: h.x, py: h.y, pz: 0, vx: 0, vy: 0, vz: 0, age: 0 });
    run(w, 1);
  };
  const forFighter = [...gear.values()].filter((g) => g.fits === 'any' || g.fits === 'sword');
  it('fills an empty place at once, but never swaps what the player chose', () => {
    const { world: w } = arena('fighter');
    const [first, second] = forFighter.filter((g) => g.slot === 'chest');
    drop(w, first!.id);
    expect(w.hero.worn.chest).toBe(first!.id);
    drop(w, second!.id);
    expect(w.hero.bag).toEqual([first!.id, second!.id]);
    expect(w.hero.worn.chest).toBe(first!.id);
  });
  it('gives exactly what it promises, and takes it back when removed', () => {
    const { world: w } = arena('fighter');
    const h = w.hero;
    const plain = { hp: h.maxHp, power: h.power, armour: h.armour };
    for (const g of forFighter) {
      h.wear(g.id, g.slot);
      expect(h.maxHp).toBe(plain.hp + g.bonus.health);
      expect(h.power).toBeCloseTo(plain.power * (1 + g.bonus.damage / 100));
      expect(h.armour).toBeCloseTo(plain.armour + g.bonus.armour / 100);
      expect(worth(g)).toBeGreaterThan(0);
      h.wear(null, g.slot);
    }
    expect({ hp: h.maxHp, power: h.power, armour: h.armour }).toEqual(plain);
  });
  it('turns into coins when the hero already has one', () => {
    const { world: w } = arena('fighter');
    drop(w, forFighter[0]!.id);
    drop(w, forFighter[0]!.id);
    expect(w.hero.bag.length).toBe(1);
    expect(w.hero.coins).toBe(loot.duplicateCoins);
  });
});

describe('reward data', () => {
  it('only names enemies and gear that exist', () => {
    for (const [id, row] of Object.entries(loot.drops)) {
      expect(enemies.has(id), id).toBe(true);
      for (const g of row.always ?? []) expect(gear.has(g), g).toBe(true);
    }
  });
  it('gives every boss attack in every stage its numbers', () => {
    for (const [id, b] of Object.entries(bosses)) for (const p of b.phases) for (const a of [...p.attacks, ...(p.guard?.attacks ?? [])]) expect(b.attacks[a], `${id} ${a}`).toBeDefined();
  });
});
