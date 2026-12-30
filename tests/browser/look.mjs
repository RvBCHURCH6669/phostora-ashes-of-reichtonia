// Takes pictures of the fight at one screen size, to compare with the reference stills. Usage: node tests/browser/look.mjs desktop
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'desktop';
const g = await open(size);
await g.wait(900);
await g.shot('title');
await g.click("The Proving Ground");
await g.wait(300);
await g.shot('weapons');
const t0 = Date.now();
await g.press(g.page.locator('.card').first());
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
console.log('loading took', Date.now() - t0, 'ms');
await g.wait(700);
await g.shot('room');
await g.page.evaluate(() => { const w = window.game.world; w.god = true; });
await g.wait(3000);
await g.shot('wave1');
await g.page.evaluate(() => {
  const w = window.game.world;
  w.hero.put(23, 15);
  const b = w.spawn('gravemaw', 23, 9);
  window.boss = b;
});
await g.wait(1500);
await g.shot('boss-arrives');
// Puts one of each warning and fire on the floor
await g.page.evaluate(() => {
  const w = window.game.world;
  w.hero.maxHp = w.hero.hp = 5000;
  w.warn({ shape: 'circle', x: 19, y: 14, r: 1.7, windup: 1.6, damage: 0 });
  w.warn({ shape: 'lane', x: 27, y: 8, angle: 1.9, length: 12, width: 3, windup: 1.6, damage: 0 });
  w.hazards.push({ kind: 'ring', x: 23, y: 10, r: 1, reach: 14, speed: 4, damage: 1, hit: new Set(), seed: 5 });
  w.hazards.push({ kind: 'patch', x: 26, y: 15, r: 1.5, left: 6, damage: 0, next: 9, seed: 8 });
});
await g.wait(850);
await g.shot('warnings');
for (let i = 0; i < 6; i++) {
  await g.wait(1300);
  await g.shot(`boss-${i}`);
}
check('no console errors', g.errors.length === 0, g.errors.slice(0, 4).join(' | '));
await g.browser.close();
finish();
