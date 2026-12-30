// Midstad after one of the nights of the siege, as the debug menu shows it. node tests/browser/midnights.mjs phone 20
import { check, finish, open } from './driver.mjs';
const [size = 'phone', night = '20'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
await page.evaluate((n) => window.game.debugMenu.host.goTo(`midstad/${n}`), night);
await page.waitForFunction(() => window.game.mode === 'playing' && window.game.world?.map.data.id === 'midstad' && !window.game.world.scene, null, { timeout: 60000 });
await g.wait(1500);
await g.shot(`night${night}-a`);
check('the city shows this night', (await page.evaluate(() => window.game.world.map.data.city.night)) === Number(night));
for (const [k, x, y, far] of [['b', 120, 200, 2], ['c', 120, 168, 2], ['d', 120, 130, 2]]) {
  await page.evaluate(([x, y, far]) => { const w = window.game.world; w.hero.put(x, y); w.hero.z = w.map.rise(x, y); window.game.view.zoom(far, 0); }, [x, y, far]);
  await g.wait(1300);
  await g.shot(`night${night}-${k}`);
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
