// Pictures of the countryside: `places` (camp, pond, side road, woods) or `hours` (dawn, noon, dusk, night).
// node tests/browser/wilds.mjs [size] [places|hours]. The two parts can run at the same time.
import { open } from './driver.mjs';

const size = process.argv[2] ?? 'phone';
const part = process.argv[3] ?? 'all';
const g = await open(size);
await g.wait(400);
await g.press(g.page.getByRole('button', { name: 'The Old Road' }));
await g.wait(200);
const t0 = Date.now();
await g.press(g.page.locator('.card').nth(1));
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
console.log(size, 'loaded in', Date.now() - t0, 'ms,', await g.page.evaluate(() => window.game.world.map.data.objects.length), 'things');
await g.wait(1200);
if (part !== 'hours') await g.shot('w-camp');
for (const [name, x, y] of part === 'hours' ? [] : [['pond', 20, 29], ['edge', 60, 21], ['woods', 33, 38]]) {
  await g.page.evaluate(([x, y]) => {
    window.game.director.finished = true;
    window.game.world.hero.put(x, y);
  }, [x, y]);
  await g.wait(name === 'pond' ? 3600 : 1000);
  await g.shot(`w-${name}`);
}
// The same camp and meadow at four times of day
const hours = { dawn: 0.25, noon: 0.48, dusk: 0.72, night: 0.95 };
for (const [name, day] of part === 'places' ? [] : Object.entries(hours)) {
  for (const [place, x, y] of [['camp', 33, 21.6], ['road', 47, 22]]) {
    await g.page.evaluate(([x, y, day]) => {
      window.game.world.hero.put(x, y);
      window.game.view.sky.day = day;
    }, [x, y, day]);
    await g.wait(900);
    await g.shot(`w-${place}-${name}`);
  }
}
console.log(size, g.errors.join('|') || 'no errors');
await g.browser.close();
process.exitCode = g.errors.length ? 1 : 0;
