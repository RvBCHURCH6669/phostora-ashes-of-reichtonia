import { expect, it } from 'vitest';
import { SKILLS } from './bot';
import { ARENAS, fightLair } from './lairs';

declare const process: { env: Record<string, string | undefined> };

// How hard the three world bosses are: LAIRS=1 npx vitest run tests/lairs.test.ts   (JOBS, AREAS, LEVEL, TIER, SKILL, SEEDS)
it.runIf(process.env.LAIRS)('world boss table', { timeout: 110000 }, () => {
  const e = process.env;
  for (const area of (e.AREAS ?? ARENAS.join()).split(',')) for (const job of (e.JOBS ?? 'fighter,ranger,wizard').split(',')) for (const [name, skill] of Object.entries(SKILLS).filter(([k]) => (e.SKILL ?? 'good').split(',').includes(k))) {
    const runs = (e.SEEDS ?? '1,2,3').split(',').map((s) => fightLair(area, job, skill, { seed: Number(s), level: Number(e.LEVEL ?? 25), tier: Number(e.TIER ?? 4), alone: !!e.ALONE, limit: Number(e.LIMIT ?? 600) }));
    const mean = (f: (r: (typeof runs)[0]) => number): number => runs.reduce((n, r) => n + f(r), 0) / runs.length;
    console.log(`${area.padEnd(7)}${job.padEnd(10)}${name.padEnd(7)}L${e.LEVEL ?? 25} T${e.TIER ?? 4}  won ${runs.filter((r) => r.won).length}/${runs.length}  ${Math.round(mean((r) => r.time))} s  taken ${Math.round(mean((r) => r.taken))} of ${runs[0]!.world.hero.maxHp}  potions ${mean((r) => r.potions).toFixed(1)}  boss left ${Math.round(mean((r) => r.left) * 100)}%  parts ${runs[0]!.parts.join('/')}`);
  }
});
it('the numbers are there', () => void expect(ARENAS.length).toBe(3));
