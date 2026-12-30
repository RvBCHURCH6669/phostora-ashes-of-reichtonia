// Pictures of the countryside at the camp, the pond, the side road and the southern woods.
import { open } from './driver.mjs';

const size = process.argv[2] ?? 'phone';
const g = await open(size);
await g.wait(400);
await g.press(g.page.getByRole('button', { name: 'The Old Road' }));
await g.wait(200);
const t0 = Date.now();
await g.press(g.page.locator('.card').nth(1));
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
console.log(size, 'loaded in', Date.now() - t0, 'ms,', await g.page.evaluate(() => window.game.world.map.data.objects.length), 'things');
await g.wait(1200);
await g.shot('w-camp');
for (const [name, x, y] of [['pond', 20, 29], ['edge', 60, 21], ['woods', 33, 38]]) {
  await g.page.evaluate(([x, y]) => {
    window.game.director.finished = true;
    window.game.world.hero.put(x, y);
  }, [x, y]);
  await g.wait(name === 'pond' ? 3600 : 1000);
  await g.shot(`w-${name}`);
}
console.log(size, g.errors.join('|') || 'no errors');
await g.browser.close();
process.exitCode = g.errors.length ? 1 : 0;
