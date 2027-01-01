import { beforeEach, describe, expect, it } from 'vitest';
import { changeSettings } from '../src/core/settings';
import type { Intent } from '../src/core/input';
import { inside, warning } from '../src/combat/hazards';
import { arena, play, SKILLS } from './bot';

const still = (more: Partial<Intent> = {}): Intent => ({ move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set(), ...more });
beforeEach(() => changeSettings({ difficulty: 'normal' }));

describe('the hero', () => {
  it('runs one way and aims the other', () => {
    const { world: w } = arena('ranger');
    const x = w.hero.x;
    for (let i = 0; i < 30; i++) w.tick(still({ move: { x: -1, y: 0 }, aim: { x: 1, y: 0 }, pressed: new Set(['attack1'] as const) }), false);
    expect(w.hero.x).toBeLessThan(x - 1.5);
    expect(Math.cos(w.hero.angle)).toBeCloseTo(1);
    expect(w.shots.some((s) => s.vx > 0)).toBe(true);
  });
  it('cannot be hurt in the middle of a dodge, and pays stamina for it', () => {
    const { world: w } = arena('fighter');
    w.tick(still({ pressed: new Set(['dodge']) }), false);
    for (let i = 0; i < 8; i++) w.tick(still(), false);
    expect(w.strike(w.hero, { amount: 50, x: 0, y: 0, knock: 0, by: null })).toBe(0);
    expect(w.hero.stamina).toBeLessThan(w.hero.maxStamina);
    for (let i = 0; i < 30; i++) w.tick(still(), false);
    expect(w.strike(w.hero, { amount: 50, x: 0, y: 0, knock: 0, by: null })).toBeGreaterThan(0);
  });
  it('blocks from the front but not from behind', () => {
    const { world: w } = arena('fighter');
    const h = w.hero;
    for (let i = 0; i < 20; i++) w.tick(still({ aim: { x: 1, y: 0 }, block: true }), false);
    const from = (x: number): number => {
      let sum = 0;
      for (let i = 0; i < 40; i++) {
        h.hp = h.maxHp = 9000;
        h.stamina = h.maxStamina;
        sum += w.strike(h, { amount: 40, x: h.x + x, y: h.y, knock: 0, by: null });
      }
      return sum / 40;
    };
    const front = from(2);
    // The button held: three of four are stopped, and the rest loses half its force
    expect(front).toBeLessThan(from(-2) * 0.3);
  });
  it('heals over time from a potion', () => {
    const { world: w } = arena('fighter');
    w.hero.hp = 20;
    w.tick(still({ pressed: new Set(['potion']) }), false);
    expect(w.hero.hp).toBeLessThan(25);
    for (let i = 0; i < 130; i++) w.tick(still(), false);
    expect(w.hero.hp).toBeCloseTo(20 + w.hero.maxHp * 0.4, 0);
    expect(w.hero.potions).toBe(2);
  });
});

describe('floor warnings', () => {
  it('cover the shape they draw', () => {
    const lane = warning({ shape: 'lane', x: 0, y: 0, windup: 1, damage: 1, angle: Math.PI / 2, length: 10, width: 2 });
    expect(inside(lane, 0, 9, 0.3)).toBe(true);
    expect(inside(lane, 2, 5, 0.3)).toBe(false);
    const cone = warning({ shape: 'cone', x: 0, y: 0, windup: 1, damage: 1, angle: 0, length: 5, spread: 1 });
    expect(inside(cone, 4, 1, 0.3)).toBe(true);
    expect(inside(cone, 4, 4, 0.3)).toBe(false);
    expect(inside(cone, -2, 0, 0.3)).toBe(false);
  });
  it('hurt only after they fill, and only if you stay', () => {
    const { world: w } = arena('fighter');
    const h = w.hero;
    w.warn({ shape: 'circle', x: h.x, y: h.y, r: 2, windup: 1, damage: 30 });
    for (let i = 0; i < 55; i++) w.tick(still(), false);
    expect(h.hp).toBe(h.maxHp);
    for (let i = 0; i < 10; i++) w.tick(still(), false);
    expect(h.hp).toBeLessThan(h.maxHp);
  });
});

describe('demons', () => {
  it('surround the hero without stacking up', () => {
    const { world: w } = arena('fighter');
    w.god = true;
    for (let i = 0; i < 24; i++) w.spawn('hell_thrall', 18 + (i % 8), 12 + Math.floor(i / 8)).alert = true;
    for (let i = 0; i < 480; i++) w.tick(still(), false);
    const list = w.foes();
    for (const a of list) for (const b of list) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.45);
    const sides = new Set(list.map((a) => Math.floor(((Math.atan2(a.y - w.hero.y, a.x - w.hero.x) + Math.PI) / (Math.PI * 2)) * 4) % 4));
    expect(sides.size).toBeGreaterThanOrEqual(3);
  });
  it('take turns: only a few strike at once', () => {
    const { world: w } = arena('fighter');
    w.god = true;
    for (let i = 0; i < 20; i++) w.spawn('hell_thrall', 18 + (i % 8), 14 + Math.floor(i / 8)).alert = true;
    let most = 0;
    for (let i = 0; i < 900; i++) {
      w.tick(still(), false);
      most = Math.max(most, w.foes().filter((a) => (a.brain as unknown as { striking: boolean }).striking).length);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(3);
  });
  it('never end up inside walls or lava', () => {
    play('fighter', SKILLS.normal!, 5, 2, 90, (w) => {
      for (const a of w.actors) if (w.map.blocks(a.x, a.y)) throw new Error(`${a.name} is inside a wall at ${a.x.toFixed(1)}, ${a.y.toFixed(1)}`);
    });
  });
});

describe('the whole Proving Ground', () => {
  it('plays out the same way from the same seed', () => {
    expect(play('ranger', SKILLS.normal!, 9, 0, 40)).toEqual(play('ranger', SKILLS.normal!, 9, 0, 40));
  });
});

describe('Gravemaw', () => {
  it('runs across the room when she charges, and is only dazed by a wall', () => {
    const runs: number[] = [];
    let from: { x: number; y: number } | null = null;
    for (const seed of [1, 2]) {
      play('ranger', SKILLS.normal!, seed, 3, 60, (w) => {
        const boss = w.boss();
        if (!boss) return;
        // She passes through people only while she is charging
        if (boss.ghost && !from) from = { x: boss.x, y: boss.y };
        if (boss.ghost || !from) return;
        runs.push(Math.hypot(boss.x - from.x, boss.y - from.y));
        from = null;
      });
      from = null;
    }
    expect(runs.length).toBeGreaterThan(3);
    expect(Math.min(...runs)).toBeGreaterThan(4);
  });
});
