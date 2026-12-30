import { it } from 'vitest';
import { changeSettings } from '../src/core/settings';
import { play, SKILLS } from './bot';

declare const process: { env: Record<string, string | undefined> };

// Not a pass or fail test. It prints how hard each fight is: BALANCE=1 npx vitest run tests/balance.test.ts
it.runIf(process.env.BALANCE)('balance table', { timeout: 60000 }, () => {
  for (const difficulty of (process.env.LEVELS ?? 'normal').split(',') as ('story' | 'normal' | 'grim')[]) {
    changeSettings({ difficulty });
    for (const job of (process.env.JOBS ?? 'fighter,barbarian,paladin,rogue,ranger,wizard,sorcerer,cleric,bard').split(',')) {
      for (const [name, skill] of Object.entries(SKILLS)) {
        for (const from of process.env.BOSS ? [3] : [0]) {
          const runs = [1, 2, 3, 4, 5, 6].map((seed) => play(job, skill, seed, from, 300, undefined, process.env.PEOPLE));
          const mean = (f: (r: (typeof runs)[0]) => number): number => Math.round(runs.reduce((n, r) => n + f(r), 0) / runs.length);
          console.log(`${difficulty.padEnd(6)} ${job.padEnd(8)} ${name.padEnd(6)} ${from ? 'boss' : 'all '} won ${runs.filter((r) => r.won).length}/6  time ${mean((r) => r.time)}s  taken ${mean((r) => r.taken)}  boss left ${mean((r) => r.bossLeft)}  waves ${runs[0]!.waves.join(' ')}`);
        }
      }
    }
  }
});
