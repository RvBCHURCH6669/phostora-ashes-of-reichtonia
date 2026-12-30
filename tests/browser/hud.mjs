// Checks that nothing in the interface covers anything else during a boss fight.
// Usage: node tests/browser/hud.mjs [size]
import { check, finish, open } from './driver.mjs';

const size = process.argv[2] ?? 'unfolded';
const g = await open(size);
await g.press(g.page.getByRole('button', { name: "Gravemaw's Lair" }));
await g.press(g.page.locator('.card').nth(1));
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
await g.page.waitForFunction(() => window.game.world.boss(), null, { timeout: 20000 });
await g.wait(500);
const hits = await g.page.evaluate(() => {
  const names = ['.status', '.bar.boss', '.side'];
  const boxes = names.map((n) => document.querySelector(n)?.getBoundingClientRect()).map((r, i) => ({ n: names[i], l: r?.left, r: r?.right, t: r?.top, b: r?.bottom }));
  const out = [];
  for (const a of boxes) for (const b of boxes) if (a.n < b.n && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) out.push(`${a.n} covers ${b.n}`);
  return { out, boxes };
});
check(`${size}: the bars do not cover each other`, hits.out.length === 0, hits.out.join(', ') || JSON.stringify(hits.boxes.map((b) => [b.n, Math.round(b.l), Math.round(b.r)])));
await g.shot('h-boss');
await g.browser.close();
finish();
