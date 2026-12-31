// The map that opens as you explore: only what was seen is drawn, it is saved, and it can be steered with everything.
// Usage: node tests/browser/map.mjs desktop|phone
import { check, finish, open, SIZES } from './driver.mjs';
const size = process.argv[2] ?? 'desktop';
const g = await open(size);
const { page } = g;
const go = async (id) => {
  await page.evaluate((x) => window.game.debugMenu.host.goTo(x), id);
  await page.waitForFunction((x) => window.game.mode === 'playing' && window.game.world.map.data.id === x, id, { timeout: 90000 });
};
await go('old_road');
await g.wait(600);
const known = () => page.evaluate(() => { const e = window.game.explored; let n = 0; for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) if (e.has(x, y)) n++; return { n, all: e.w * e.h }; });
const first = await known();
check('at first only the ground around the hero is known', first.n > 40 && first.n < first.all * 0.2, `${first.n} of ${first.all}`);
// Walk a few metres
await page.evaluate(() => { const w = window.game.world; w.god = true; for (const a of w.foes()) a.gone = true; const h = w.hero; const p = w.flow; void p; for (let i = 0; i < 10; i++) { h.x += 1.2; window.game.look(w); } });
const later = await known();
check('walking opens more of it', later.n > first.n + 10, `${first.n} to ${later.n}`);
// By key, by the button in the corner, and by touching the small map
if (size === 'desktop') await page.keyboard.press('KeyM');
else {
  await g.press(page.locator('.corner').getByRole('button', { name: 'Map', exact: true }));
  await page.waitForSelector('.mapscreen .chart');
  await g.press(page.getByRole('button', { name: 'Close', exact: true }));
  await page.waitForFunction(() => window.game.mode === 'playing');
  const box = await page.locator('.mapbox').boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}
await page.waitForSelector('.mapscreen .chart');
await g.wait(500);
await g.shot('map-area');
check('the map opens', (await page.locator('.mapname b').textContent()) === 'The Old Road');
// Is something drawn that nobody has seen? Compare the picture with the veil
const secret = await page.evaluate(() => {
  const c = window.game.chartPage.chart;
  const e = window.game.explored;
  const pic = c.shown;
  const k = pic.width / e.w;
  const d = pic.getContext('2d').getImageData(0, 0, pic.width, pic.height).data;
  let bad = 0;
  for (let y = 1; y < e.h - 1; y++) for (let x = 1; x < e.w - 1; x++) {
    let near = false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (e.has(x + i, y + j)) near = true;
    if (near) continue;
    if (d[((Math.floor((y + 0.5) * k)) * pic.width + Math.floor((x + 0.5) * k)) * 4 + 3] > 8) bad++;
  }
  return bad;
});
check('nothing shows that was not seen', secret === 0, secret);
const zoom = () => page.evaluate(() => window.game.chartPage.chart.zoom);
const z0 = await zoom();
if (size === 'desktop') await page.keyboard.press('Equal');
else await g.press(page.getByRole('button', { name: 'Nearer', exact: true }));
await g.wait(500);
check('it comes nearer', (await zoom()) > z0 * 1.2, `${z0.toFixed(1)} to ${(await zoom()).toFixed(1)}`);
const at0 = await page.evaluate(() => window.game.chartPage.chart.x);
if (size === 'desktop') {
  await page.mouse.move(500, 400); await page.mouse.down(); await page.mouse.move(380, 400, { steps: 4 }); await page.mouse.up();
  await page.mouse.wheel(0, 300);
} else {
  await g.finger(1, 500, 250); await g.finger(1, 380, 250); await g.lift(1);
  const z1 = await zoom();
  await g.finger(1, 400, 220); await g.finger(2, 500, 220); await g.finger(2, 560, 220); await g.finger(2, 640, 220); await g.lift(2); await g.lift(1);
  check('two fingers bring it nearer', (await zoom()) > z1 * 1.15);
}
await g.wait(300);
check('it can be pushed', (await page.evaluate(() => window.game.chartPage.chart.x)) > at0 + 1);
// A pin in the middle
await page.evaluate(() => window.game.chartPage.chart.pin());
check('a pin can be set', (await page.evaluate(() => window.game.journal.pins.get('old_road').length)) === 1);
await g.press(page.getByRole('button', { name: 'Signs on the map' }));
await g.wait(200);
await g.shot('map-legend');
await g.press(page.getByRole('button', { name: 'The whole continent' }));
await page.waitForSelector('.landcard');
await g.wait(500);
await g.shot('map-world');
check('only regions that were found have a card', (await page.locator('.landcard').count()) === 1, await page.locator('.landcard').count());
await g.press(page.locator('.landcard').first());
await page.waitForSelector('.mapscreen .chart');
// A controller steers it too
await page.evaluate(() => {
  const b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  window.pad = { id: 'Xbox', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: b, timestamp: 0 };
  navigator.getGamepads = () => [window.pad];
});
const x0 = await page.evaluate(() => window.game.chartPage.chart.x);
await page.evaluate(() => { window.pad.axes = [1, 0, 0, 0]; });
await g.wait(500);
await page.evaluate(() => { window.pad.axes = [0, 0, 0, 0]; });
check('a stick pushes the map', (await page.evaluate(() => window.game.chartPage.chart.x)) > x0 + 3);
const z2 = await zoom();
await page.evaluate(() => { window.pad.buttons[4] = { pressed: true, value: 1 }; });
await g.wait(450);
await page.evaluate(() => { window.pad.buttons[4] = { pressed: false, value: 0 }; });
check('a shoulder button takes it farther', (await zoom()) < z2 * 0.85);
await page.evaluate(() => { window.pad.buttons[1] = { pressed: true, value: 1 }; });
await page.waitForFunction(() => window.game.mode === 'playing');
await page.evaluate(() => { window.pad.connected = false; navigator.getGamepads = () => []; });
check('B closes it', true);
// Saved with the game, and in every slot on its own
await page.evaluate(() => { window.game.world.calm = 99; window.game.save('1'); });
const saved = await known();
await page.reload();
await page.waitForSelector('.title .logo canvas');
await page.evaluate(() => window.game.go(window.game.saves.read('1')));
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 90000 });
await g.wait(300);
const back = await known();
check('what was seen is still known after loading', back.n >= saved.n && back.n < saved.n + 60, `${saved.n}, then ${back.n}`);
check('the pin is still there', (await page.evaluate(() => window.game.journal.pins.get('old_road').length)) === 1);
await page.evaluate(() => window.game.world.emit({ type: 'reveal', x: window.game.world.hero.x, y: window.game.world.hero.y, r: 42 }));
await g.wait(200);
check('an explorer\'s map uncovers a wide circle', (await known()).n > back.n * 1.8, `${back.n} to ${(await known()).n}`);
await g.shot('map-mini');
check('no console errors', g.errors.length === 0, g.errors.slice(0, 4).join(' | '));
void SIZES;
await g.browser.close();
finish();
