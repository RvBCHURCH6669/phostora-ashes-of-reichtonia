// Counts the parts of Midstad in the running game: the walls must cut it into 6, 4, 3 and 1. node tests/browser/midsections.mjs phone
import { check, finish, open } from './driver.mjs';
const g = await open(process.argv[2] ?? 'phone');
const { page } = g;
await page.evaluate(async () => {
  window.game.debugMenu.host.goTo('midstad/0');
});
await page.waitForFunction(() => window.game.mode === 'playing' && window.game.world?.map.data.id === 'midstad' && !window.game.world.scene, null, { timeout: 60000 });
const n = await page.evaluate(async () => {
  const { census } = await import('/src/world/city.ts');
  return census(window.game.world.map.data.city);
});
check('the outer ring has six parts', n.outer === 6, JSON.stringify(n));
check('the next ring has four parts', n.old === 4, JSON.stringify(n));
check('the next ring has three parts', n.inner === 3, JSON.stringify(n));
check('the palace is one part', n.palace === 1, JSON.stringify(n));
await page.evaluate(() => window.game.debugMenu.toggle());
await g.press(page.locator('.debug button', { hasText: 'Count the parts' }));
await page.evaluate(() => window.game.debugMenu.toggle());
const shown = await page.locator('.sections').innerText();
check('the overlay shows the same', /outer: 6 of 6\s+old: 4 of 4\s+inner: 3 of 3\s+palace: 1 of 1/.test(shown), shown);
await g.wait(600);
await g.shot('sections');
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
