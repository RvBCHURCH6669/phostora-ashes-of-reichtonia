import { describe, expect, it } from 'vitest';
import { World } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import { gear, tuning } from '../src/core/data';
import type { Intent } from '../src/core/input';
import { armoury, gearKey } from '../src/core/items';
import { Hero } from '../src/entities/hero';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';

import { SKILLS } from './bot';
import { tell } from './player';

declare const process: { env: Record<string, string | undefined>; stdout: { write(s: string): void } };
const B = tuning.block;
const still = (aim = 0, more: Partial<Intent> = {}): Intent => ({ move: { x: 0, y: 0 }, aim: { x: Math.cos(aim), y: Math.sin(aim) * 0.75 }, block: false, pressed: new Set(), ...more });
function stage(shield: string | null, job = 'fighter', seed = 4): { w: World; h: Hero } {
  const h = new Hero(plainCharacter(job, 'brandari')).put(23, 17);
  h.setLevel(12);
  if (shield) h.wear(shield, 'offhand');
  const w = new World(new GameMap(mapData('proving_ground')), seed, h);
  for (let i = 0; i < 30; i++) w.tick(still(), false);
  return { w, h };
}
/** Share of blows from this side that do nothing at all. */
function share(shield: string | null, side: number, n = 1000, more: Partial<Intent> = {}): number {
  const { w, h } = stage(shield);
  let stopped = 0;
  for (let i = 0; i < n; i++) {
    h.stamina = h.maxStamina;
    h.hp = h.maxHp;
    h.kx = h.ky = 0;
    h.put(23, 17);
    // Anywhere in that quarter, not always from the same place
    const a = h.angle + side + w.rng.range(-0.85, 0.85);
    if (!w.strike(h, { amount: 20, x: h.x + Math.cos(a) * 1.5, y: h.y + Math.sin(a) * 1.5, knock: 2, by: null, ...more })) stopped++;
    w.events.length = 0;
  }
  return stopped / n;
}
/** Every shield there is: the one the class starts with, and each kind from the smith in each quality. */
const KINDS = [...armoury.values()].filter((p) => p.sub === 'shield').map((p) => p.id);
const all: [string, string | null, number][] = [['own', null, 0], ...KINDS.flatMap((id) => (['common', 'fine', 'masterwork', 'legendary'] as const).map((q) => [`${id} ${q}`, gearKey(id, q, 3, 5), B.tiers[q]] as [string, string, number])), ...['scutum', 'azure_aegis'].map((id) => [id, id, B.tiers[gear.get(id)!.rarity]] as [string, string, number])];

describe('shields', () => {
  it('stop three of four blows from the front, and none from the side or from behind', () => {
    const rows: string[] = [];
    for (const [name, id, extra] of all) {
      const [front, side, back] = [share(id, 0), share(id, Math.PI / 2 + 0.45), share(id, Math.PI)];
      rows.push(`${name.padEnd(28)} ${(front * 100).toFixed(1).padStart(5)} ${(side * 100).toFixed(1).padStart(5)} ${(back * 100).toFixed(1).padStart(5)}`);
      expect(Math.abs(front - B.blockChance - extra), name).toBeLessThan(0.031);
      expect(side, name).toBe(0);
      expect(back, name).toBe(0);
    }
    if (process.env.TABLE) process.stdout.write(`\n${rows.join('\n')}\n`);
  });

  it('do nothing for somebody without one', () => {
    const h = new Hero(plainCharacter('rogue', 'brandari'));
    expect(h.blockChance).toBe(0);
  });

  it('do not stop fire, slams, or what is marked as too big', () => {
    expect(share(null, 0, 200, { kind: 'fire' } as never)).toBe(0);
    expect(share(null, 0, 200, { unblockable: true } as never)).toBe(0);
  });

  it('cost breath, and stop nothing without it', () => {
    const { w, h } = stage(null);
    h.stamina = 2;
    let through = 0;
    for (let i = 0; i < 50; i++) {
      h.hp = h.maxHp;
      if (w.strike(h, { amount: 20, x: h.x + 2, y: h.y, knock: 0, by: null })) through++;
    }
    expect(through).toBe(50);
    h.stamina = h.maxStamina;
    while (w.strike(h, { amount: 1, x: h.x + 2, y: h.y, knock: 0, by: null }));
    expect(h.maxStamina - h.stamina).toBeGreaterThan(1);
    expect(h.maxStamina - h.stamina).toBeLessThan(B.staminaPerHit * 1.3);
  });

  it('turn a blow back on whoever struck it when they come round just in time', () => {
    let [parries, late, blocks] = [0, 0, 0];
    for (let seed = 1; seed < 90; seed++) for (const wait of [3, 40]) {
      const { w, h } = stage(null, 'fighter', seed);
      const a = w.spawn('hell_thrall', h.x - 1.3, h.y);
      a.brain = null;
      w.events.length = 0;
      // Looks away, then turns to it
      for (let i = 0; i < wait; i++) w.tick(still(Math.PI), false);
      w.strike(h, { amount: 20, x: a.x, y: a.y, knock: 2, by: a });
      const e = w.events.find((q) => q.type === 'block');
      if (e?.type !== 'block') continue;
      if (wait > 20) {
        blocks++;
        late += e.parry ? 1 : 0;
        expect(a.stunned).toBe(0);
      } else {
        parries += e.parry ? 1 : 0;
        expect(a.stunned).toBeCloseTo(B.parryStagger);
      }
    }
    expect(parries).toBeGreaterThan(45);
    expect(late).toBe(0);
    expect(blocks).toBeGreaterThan(45);
  });

  it('keep facing whoever is locked on', () => {
    const { w, h } = stage(null);
    const a = w.spawn('hell_thrall', h.x, h.y - 3);
    a.brain = null;
    h.lock = a;
    for (let i = 0; i < 40; i++) w.tick({ ...still(), aim: null, move: { x: 1, y: 0 } }, false);
    expect(Math.abs(Math.atan2(a.y - h.y, a.x - h.x) - h.angle)).toBeLessThan(0.3);
  });
});

// What a shield is worth in the chapters: SHIELD=1 AREAS=tripolis_docks npx vitest run tests/shield.test.ts
it.runIf(process.env.SHIELD)('with and without', { timeout: 200000 }, () => {
  const chance = B.blockChance;
  const levels: Record<string, number> = { tripolis_jail: 1, tripolis_street: 1, tripolis_docks: 2, cove: 5, march: 6, pass: 8, the_wall: 9 };
  for (const area of process.env.AREAS!.split(',')) for (const job of (process.env.JOBS ?? 'fighter,paladin,cleric').split(',')) {
    const cells = [0, chance].map((c) => {
      (B as { blockChance: number }).blockChance = c;
      const runs = [1, 2, 3, 4, 5].map((seed) => tell(area, job, SKILLS.normal!, { seed, level: levels[area] ?? 1, people: 'brandari' }));
      const mean = (g: (r: (typeof runs)[0]) => number): number => runs.reduce((n, r) => n + g(r), 0) / runs.length;
      return `through ${runs.filter((r) => r.to).length}/5 fell ${runs.filter((r) => r.fell).length} ${Math.round(mean((r) => r.time))}s taken ${Math.round(mean((r) => r.taken))} low ${Math.round(mean((r) => r.low) * 100)}%`;
    });
    (B as { blockChance: number }).blockChance = chance;
    process.stdout.write(`\n${area.padEnd(16)}${job.padEnd(9)}without: ${cells[0]}  |  with: ${cells[1]}\n`);
  }
});
