import { it } from 'vitest';
import { changeSettings } from '../src/core/settings';
import { play, SKILLS } from './bot';
import { tell } from './player';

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

// How hard the story is for every class: STORY=1 npx vitest run tests/balance.test.ts
it.runIf(process.env.STORY)('story table', { timeout: 100000 }, () => {
  for (const difficulty of (process.env.LEVELS ?? 'normal').split(',') as ('story' | 'normal' | 'grim')[]) {
    changeSettings({ difficulty });
    for (const area of (process.env.AREAS ?? 'tripolis_jail,tripolis_street,tripolis_docks').split(',')) {
      for (const job of (process.env.JOBS ?? 'fighter,barbarian,paladin,rogue,ranger,wizard,sorcerer,cleric,bard').split(',')) {
        const cells = Object.entries(SKILLS).map(([name, skill]) => {
          const runs = [1, 2, 3, 4, 5, 6].map((seed) => tell(area, job, skill, { seed, level: area === 'tripolis_docks' ? 2 : 1 }));
          const mean = (f: (r: (typeof runs)[0]) => number): number => runs.reduce((n, r) => n + f(r), 0) / runs.length;
          return `${name} ${runs.filter((r) => r.to).length}/6 fell ${runs.filter((r) => r.fell).length} ${Math.round(mean((r) => r.time))}s taken ${Math.round(mean((r) => r.taken))} low ${Math.round(mean((r) => r.low) * 100)}% potions ${mean((r) => r.potions).toFixed(1)}${area === 'tripolis_docks' ? ` saved ${Math.round(mean((r) => Number(r.flags.rescued ?? 0)))} lost ${Math.round(mean((r) => Number(r.flags.lost ?? 0)))}` : ''}`;
        });
        console.log(`${difficulty} ${area.slice(9).padEnd(7)}${job.padEnd(10)}${cells.join('  |  ')}`);
      }
    }
  }
});
