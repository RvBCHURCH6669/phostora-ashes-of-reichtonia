// The great map on the table of the council: the way into it, what it shows, and the way out.
// Usage: node tests/browser/atlas.mjs desktop|phone
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'desktop';
const g = await open(size);
const { page } = g;
await page.evaluate(() => {
  const d = window.game.fresh(window.game.world?.hero.who ?? { ...window.plain() }, 'athanor_hall');
  d.checkpoint = 'after';
  d.journal = { route: ['tripolis_jail', 'tripolis_street', 'tripolis_docks', 'the_ship', 'athanor', 'athanor_hall'] };
  window.game.go(d);
});
await page.waitForFunction(() => window.game.mode === 'playing' && window.game.world.map.data.id === 'athanor_hall' && !window.game.curtain.isDark, null, { timeout: 90000 });
await g.wait(900);
await page.evaluate(() => { const h = window.game.world.hero; h.put(20, 22.6); h.angle = -Math.PI / 2; });
await g.wait(500);
check('the table can be used after the talking', (await page.evaluate(() => window.game.world.use?.label)) === 'use.atlas');
await g.shot('atlas-table');
if (size === 'desktop') await page.keyboard.press('KeyF');
else await g.press(page.locator('.tbtn[data-id=interact]'));
await g.wait(500);
await g.shot('atlas-dive');
await page.waitForSelector('.atlas .chart', { timeout: 5000 });
await g.wait(1400);
await g.shot('atlas');
const chart = () => page.evaluate(() => { const c = window.charts.get(document.querySelector('.atlas')); return { zoom: c.zoom, x: c.x, y: c.y, chosen: c.chosen?.id ?? '' }; });
// Touch Athanor
const spot = async (id) => page.evaluate((x) => { const c = window.charts.get(document.querySelector('.atlas')); const p = window.atlas.places.find((q) => q.id === x); const r = c.canvas.getBoundingClientRect(); return { x: r.left + (p.x - c.x) * c.zoom + r.width / 2, y: r.top + (p.y - c.y) * c.zoom + r.height / 2 }; }, id);
let p = await spot('athanor');
if (size === 'desktop') await page.mouse.click(p.x, p.y); else await page.touchscreen.tap(p.x, p.y);
await g.wait(700);
check('a place tells about itself', (await chart()).chosen === 'athanor' && /Athanor/.test(await page.locator('.mapinfo b').textContent()));
check('and what the player has seen there', (await page.locator('.mapinfo .beat').count()) === 2, await page.locator('.mapinfo .beat').count());
await g.shot('atlas-athanor');
await page.evaluate(() => { const c = window.charts.get(document.querySelector('.atlas')); c.choose(window.atlas.places.find((q) => q.id === 'midstad')); });
await g.wait(700);
check('what nobody has seen stays unknown', (await page.locator('.mapinfo b').textContent()) === 'Unknown');
await g.shot('atlas-unknown');
const z = (await chart()).zoom;
if (size === 'desktop') { await page.mouse.move(640, 400); await page.mouse.wheel(0, -400); }
else { await g.finger(1, 400, 220); await g.finger(2, 500, 220); await g.finger(2, 560, 220); await g.finger(2, 660, 220); await g.lift(2); await g.lift(1); }
await g.wait(200);
check('it can be looked at from nearer', (await chart()).zoom > z * 1.1);
if (size === 'desktop') await page.keyboard.press('Escape'); else await g.press(page.locator('.atlas [data-back]'));
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 5000 });
await g.wait(1000);
check('back at the table', (await page.evaluate(() => !window.game.world.scene && window.game.stage.height === 1)));
check('no console errors', g.errors.length === 0, g.errors.slice(0, 4).join(' | '));
await g.browser.close();
finish();
