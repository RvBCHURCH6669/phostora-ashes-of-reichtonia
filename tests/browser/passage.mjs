// What happens when the next part of the story does not come, and when the game saves by itself. node tests/browser/passage.mjs phone
const [size = 'phone'] = process.argv.slice(2);
process.argv.splice(2, process.argv.length - 2, size, 'athanor', 'pier');
const { check, finish, g, page, S, shot, talk } = await import('./story.mjs');
const logs = [];
page.on('console', (m) => /^\[passage\]/.test(m.text()) && logs.push(m.text()));
const auto = () => page.evaluate(() => window.game.saves.read('auto'));
const drop = () => page.evaluate(() => localStorage.removeItem('phostora-ashes.save.auto'));

// ---- Saves after an answer
await page.waitForFunction(() => !window.game.world.scene, null, { timeout: 15000 });
await drop();
await page.evaluate(() => { const w = window.game.world; const a = w.actors.find((x) => x.kind === 'citizen_d' && Math.hypot(x.x - 89.4, x.y - 82.6) < 2); w.hero.put(a.x + 0.8, a.y + 0.4); });
await g.wait(400);
if (size === 'desktop') await page.keyboard.press('KeyE');
else await g.press(page.locator('.tbtn[data-id=interact]'));
await talk(0);
await g.wait(150);
check('the save sign shows', await page.evaluate(() => Number(getComputedStyle(document.querySelector('.saving')).opacity) > 0.1));
await shot('saving');
const a1 = await auto();
check('saved after an answer', a1?.area === 'athanor' && a1.flags.humour === 1, JSON.stringify(a1?.flags));

// ---- Saves before leaving, and tells how long the way took
await drop();
await page.evaluate(() => window.game.director.screen.go('athanor_hall', 'start'));
await g.wait(200);
const a2 = await auto();
check('saved before leaving, on the other side of the door', a2?.area === 'athanor_hall' && a2.checkpoint === 'start' && a2.player.x === undefined);
await page.waitForFunction(() => window.game.world.map.data.id === 'athanor_hall' && window.game.mode === 'playing' && !window.game.curtain.isDark, null, { timeout: 30000 });
await g.wait(300);
check('the console tells how long it took', logs.some((l) => /athanor to athanor_hall\/start: fade \d+ ms, \d+ figures \d+ ms, map \d+ ms, black \d+ ms\. [\d.]+ s in all/.test(l)), logs.at(-1));
check('Continue takes the newest save', await page.evaluate(() => { const s = window.game.saves; const d = s.read('auto'); s.write('2', { ...d, savedAt: d.savedAt - 1000 }); return s.latest() === 'auto'; }));

// ---- A worker that never answers
const errors = g.errors.length;
await page.evaluate(() => {
  // Every worker falls silent, as if the phone had put them to sleep
  window.realPost = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function () {};
  window.game.director.screen.go('the_crossing', 'start');
});
await g.wait(9000);
check('no message while it is only slow', (await page.locator('.slow').count()) === 0);
await page.waitForSelector('.slow', { timeout: 16000 });
await g.wait(300);
await shot('slow');
check('the message fits the screen', await page.evaluate(() => { const r = document.querySelector('.slow .panel').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
await page.evaluate(() => { Worker.prototype.postMessage = window.realPost; });
await g.press(page.getByRole('button', { name: 'Retry' }));
await page.waitForFunction(() => window.game.world.map.data.id === 'the_crossing' && window.game.mode === 'playing' && !window.game.curtain.isDark, null, { timeout: 30000 });
// The lantern takes a moment to go out
await page.waitForFunction(() => !document.querySelector('.slow, .loading'), null, { timeout: 8000 }).catch(() => undefined);
check('Retry goes on from the autosave', (await page.locator('.slow, .loading').count()) === 0 && (await S('(G, w, h, d) => d.place === "start"')));

// ---- Something breaks for real
await page.evaluate(() => { window.game.director.tick = () => { throw new Error('a test'); }; });
await page.waitForSelector('.error-screen', { timeout: 5000 });
await shot('error');
check('the card is friendly and says what happens next', /Something went wrong/.test(await page.locator('.error-screen').innerText()) && /Returning to your last checkpoint/.test(await page.locator('.error-screen').innerText()));
await page.waitForSelector('.error-screen', { state: 'detached', timeout: 8000 });
await page.waitForFunction(() => window.game?.world?.map.data.id === 'the_crossing' && window.game.mode === 'playing', null, { timeout: 40000 });
check('after an error it goes on from the last save', true);
check('no errors besides the one made here', g.errors.length - errors <= 1, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
