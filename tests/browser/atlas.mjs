// The great map on the table of the council: the way into it, what it shows, and the way out.
// Usage: node tests/browser/atlas.mjs desktop|phone [slowdown]
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'desktop';
const g = await open(size);
const { page } = g;
// Somebody who has come this far has touched the screen before, so there is sound
await g.press(page.locator('.title .logo'));
await g.wait(300);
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
// Every picture of the way in and out: how large the map is on the page, be it painted on the table or a sheet of paper
await page.evaluate(() => {
  const G = window.game;
  const game = document.querySelector('#game');
  window.way = [];
  const look = (t) => {
    requestAnimationFrame(look);
    const el = document.querySelector('.atlas > .sheet');
    if (!el || !G.dive) return;
    // Only what is written down is read: measuring the page every time would itself cost the most
    const a = G.stage.toPage(17.9, 19.75, 0.835), b = G.stage.toPage(22.1, 19.75, 0.835), grown = (s) => Number(/scale\(([\d.]+)/.exec(s)?.[1] ?? 1);
    window.way.push({ t, table: (b.x - a.x) * grown(game.style.transform), sheet: innerWidth * grown(el.style.transform), seen: Number(el.style.opacity) });
  };
  requestAnimationFrame(look);
});
const slow = Number(process.argv[3] ?? 1);
if (slow > 1) await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
/** Is it one move, without a jump and without a step back? And is it quick enough? */
const smooth = async (name, sign) => {
  const way = (await page.evaluate(() => window.way.splice(0))).filter((f) => f.table > 1);
  const long = way.at(-1).t - way[0].t;
  const steps = way.slice(1).map((f, i) => Math.log(f.table / way[i].table) * sign);
  check(`${name}: one move without a jump`, way.length > 20 && Math.min(...steps) > -0.01 && Math.max(...steps) < 0.34, `${way.length} pictures in ${(long / 1000).toFixed(1)} s, largest step ${Math.max(...steps).toFixed(2)}, smallest ${Math.min(...steps).toFixed(3)}`);
  check(`${name}: the paper lies on the painted map`, way.filter((f) => f.seen > 0.05).every((f) => Math.abs(Math.log(f.sheet / f.table)) < 0.9), '');
  // Only pictures in which something has moved count. At the very beginning and the very end almost nothing does
  const mid = way.filter((f) => f.seen > 0.02 && f.seen < 0.999 || steps[way.indexOf(f) - 1] > 0.004);
  const rate = (mid.filter((f, i) => i && Math.abs(f.table - mid[i - 1].table) > 0.01).length / (mid.at(-1).t - mid[0].t)) * 1000;
  check(`${name}: quick enough`, rate > (size === 'desktop' ? 40 : 26), `${Math.round(rate)} pictures a second`);
};
if (size === 'desktop') await page.keyboard.press('KeyE');
else await g.press(page.locator('.tbtn[data-id=interact]'));
await page.waitForSelector('.atlas.there .chart', { timeout: 15000 });
await smooth('the way in', 1);
await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
await g.wait(500);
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
if (slow > 1) await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
if (size === 'desktop') await page.keyboard.press('Escape'); else await g.press(page.locator('.atlas [data-back]'));
// Right after two fingers the browser now and then makes no click of a press. Then it is pressed again, as anybody would
if (size !== 'desktop' && !(await page.waitForFunction(() => !document.querySelector('.atlas.there'), null, { timeout: 2000 }).then(() => true, () => false))) await g.press(page.locator('.atlas [data-back]'));
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 9000 });
await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
await smooth('the way out', -1);
await g.wait(600);
check('nothing of it is left', await page.evaluate(() => !document.querySelector('.atlas, .motes') && !window.game.dive && !window.game.closing));
check('back at the table', (await page.evaluate(() => !window.game.world.scene && window.game.stage.height === 1 && !document.querySelector('#game').style.transform)));
check('no console errors', g.errors.length === 0, g.errors.slice(0, 4).join(' | '));
await g.browser.close();
finish();
