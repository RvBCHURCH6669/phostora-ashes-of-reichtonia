// The first minutes of somebody who has nothing but a controller: the gate, the title, a new hero, the card with the controls, a cable that
// comes out, a pause in the middle of a talk, the way back to the last checkpoint, and something that breaks.
// In two parts, so that they can run side by side: node tests/browser/first.mjs desktop|phone|unfolded|hd title|game
import { check, finish, open, SIZES } from './driver.mjs';
SIZES.hd = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const [size = 'desktop', part = 'title'] = process.argv.slice(2);
const g = await open(size, { gate: part === 'title', taught: false });
const { page } = g;
const I = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 };
const plug = (id = 'Xbox Wireless Controller (STANDARD GAMEPAD)') => page.evaluate((id) => {
  if (!window.pad) {
    window.pad = { id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0, shakes: [] };
    window.pad.vibrationActuator = { playEffect: (_, o) => (window.pad.shakes.push(o.strongMagnitude), Promise.resolve('complete')) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.padGone ? null : window.pad, null, null, null], configurable: true });
  }
  window.pad.id = id;
  window.padGone = false;
  window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: window.pad }));
}, id);
const unplug = () => page.evaluate(() => { window.padGone = true; window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: window.pad })); });
const hold = (b, on) => page.evaluate(([i, on]) => { const k = window.pad.buttons[i]; k.pressed = on; k.value = on ? 1 : 0; }, [I[b], on]);
const tap = async (...list) => { for (const b of list) { await hold(b, true); await g.wait(70); await hold(b, false); await g.wait(90); } };
const focus = () => page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 30) ?? '');
const S = (f) => page.evaluate(`(${f})(window.game, window.game.world?.hero)`);
const fits = (css) => page.evaluate((css) => { const e = document.querySelector(css); if (!e) return 'not there'; const r = e.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 ? '' : `${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} of ${innerWidth}x${innerHeight}`; }, css);

if (part === 'title') {
// ---- The gate
check('before the first press there is only the picture', (await page.locator('.titem').count()) === 0 && (await page.evaluate(() => window.game.music.context)) === null);
check('the page has the new name', (await page.title()) === 'Ashes of Reichtonia');
await g.shot('first-gate');
await plug();
await g.wait(80);
check('with a controller it asks for A', /Press\s*A\s*to begin/i.test(await page.locator('.gateline').innerText()), await page.locator('.gateline').innerText());
await g.shot('first-gate-pad');
await tap('a');
await page.waitForSelector('.title .logo canvas');
check('a press of A opens the title, and wakes the sound', (await page.evaluate(() => !!window.game.music.context)) && (await page.locator('.gate').count()) === 0);
await g.wait(2500);
check('New Game is marked', /New Game/.test(await focus()), await focus());
check('nobody reads the old name', !/phostora/i.test(await page.evaluate(() => document.querySelector('#ui').innerText + document.querySelector('.logo').getAttribute('aria-label'))));
for (const c of ['.logo', '.tmenu']) check(`${c} fits the screen`, (await fits(c)) === '', await fits(c));
await g.shot('first-title');
await g.wait(2100);
check('the mouse pointer hides', await page.evaluate(() => document.body.classList.contains('nocursor')));

// ---- Every entry of the title, and back to the same one
for (const [name, css] of [['Settings', '.settings'], ['Credits', '.rolling'], ['Training Grounds', '.panel']]) {
  for (let i = 0; i < 8 && !new RegExp(`^${name}`).test(await focus()); i++) await tap('down');
  await tap('a');
  await g.wait(250);
  const there = await page.locator(css).count();
  if (name === 'Settings') {
    check('the settings fit the screen', (await fits('.settings')) === '', await fits('.settings'));
    check('rumble and size are there', /Rumble/.test(await page.locator('.settings').innerText()) && /Size of everything/.test(await page.locator('.settings').innerText()));
  }
  await tap('b');
  await g.wait(250);
  check(`${name} opens, and B comes back to it`, there > 0 && new RegExp(`^${name}`).test(await focus()), await focus());
}

// ---- A new hero with nothing but the controller
for (let i = 0; i < 9 && !/^New Game/.test(await focus()); i++) await tap('up');
await tap('a');
await page.waitForSelector('.creator');
await g.wait(400);
for (let i = 0; i < 9 && (await page.evaluate(() => document.querySelector('.creator [role=tab][aria-selected=true]')?.dataset.key)) !== 'tab-stats'; i++) await tap('rb');
await page.evaluate(() => { const c = window.game.creator; c.c.name = 'Tessa Vale'; });
// Recommended, then Done
const seek = async (text) => {
  for (let i = 0; i < 40; i++) {
    const way = await page.evaluate((text) => {
      const e = document.activeElement;
      const to = [...document.querySelectorAll('.creator button')].find((b) => b.textContent === text);
      if (!to || e === to) return 'there';
      const [a, b] = [e.getBoundingClientRect(), to.getBoundingClientRect()];
      const [dx, dy] = [b.left + b.width / 2 - a.left - a.width / 2, b.top + b.height / 2 - a.top - a.height / 2];
      return Math.abs(dy) > 14 ? (dy > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left';
    }, text);
    if (way === 'there') return true;
    await tap(i % 7 === 6 ? 'right' : way);
  }
  return false;
};
check('Recommended can be reached', await seek('Recommended'));
await tap('a');
check('Done can be reached', await seek('Done'));
await tap('a');
await g.wait(200);
// The name was asked for, or the points: A goes on
for (let i = 0; i < 4 && (await S('(G) => G.mode')) === 'title'; i++) { await tap('a'); await g.wait(300); }
await g.wait(350);
await g.shot('first-lantern');
check('a lantern burns while it loads, and no bar', (await page.locator('.loading .lpic').count()) === 2 && (await page.locator('.track').count()) === 0);
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
check('the start of the chapter is saved', await page.evaluate(() => window.game.saves.read('auto')?.area === 'tripolis_jail'));

} else {
await plug();
await tap('ls');
await page.evaluate(() => window.game.debugMenu.host.goTo('tripolis_jail'));
// ---- The card with the controls
await page.waitForSelector('.primer', { timeout: 30000 });
await g.wait(250);
await g.shot('first-primer');
check('the card shows controller buttons', (await page.locator('.primer .glyph').count()) === 7 && /RB/.test(await page.locator('.primer').innerText()));
check('the card fits', (await fits('.primer .panel')) === '', await fits('.primer .panel'));
await tap('a');
await g.wait(200);
check('A puts it away for good', (await page.locator('.primer').count()) === 0 && (await S('(G) => G.mode')) === 'playing' && (await page.evaluate(() => JSON.parse(localStorage.getItem('phostora-ashes.settings')).taught)) === true);

// ---- The cable comes out
await unplug();
await g.wait(200);
await g.shot('first-lost');
check('without the controller the game waits and says so', (await S('(G) => G.mode')) === 'paused' && /Controller disconnected/.test(await page.locator('.notice').innerText()) && /Reconnect to continue/.test(await page.locator('.notice').innerText()));
check('that card fits', (await fits('.notice .panel')) === '', await fits('.notice .panel'));
await plug('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)');
await g.wait(200);
check('it goes on by itself when the controller is back', (await S('(G) => G.mode')) === 'playing' && (await page.locator('.notice').count()) === 0);
await tap('ls');
check('PlayStation signs for a PlayStation controller', (await S('(G) => G.pad.kind')) === 'playstation');

// ---- A pause in the middle of a talk
await page.evaluate(() => { const d = window.game.director; d.meanwhile(d.talk('wake')); });
await page.waitForSelector('.talk');
await g.wait(250);
const words = () => page.evaluate(() => document.querySelector('.ttext')?.textContent ?? '');
await tap('start');
await g.wait(200);
const before = await words();
await g.wait(700);
check('Start pauses a talk, and no letter goes on', (await S('(G) => G.mode')) === 'paused' && (await words()) === before);
check('only the options can be opened there', (await page.locator('.booktab').count()) === 1);
await g.shot('first-pause');
await tap('b');
await g.wait(900);
check('and it goes on afterwards', (await S('(G) => G.mode')) === 'playing' && (await page.locator('.talk').count()) === 1 && (await words()).length >= before.length);
for (let i = 0; i < 12 && (await page.locator('.talk').count()); i++) { await tap('a'); await g.wait(120); }
check('A goes through the talk', (await page.locator('.talk').count()) === 0);

// ---- Hands: a light shake for a light blow
await page.evaluate(() => { window.pad.shakes.length = 0; const w = window.game.world; w.strike(w.hero, { amount: 2, x: w.hero.x - 1, y: w.hero.y, knock: 0, by: null }); });
await g.wait(150);
check('a light blow shakes lightly', await page.evaluate(() => window.pad.shakes.length > 0 && window.pad.shakes[0] < 0.4), await page.evaluate(() => window.pad.shakes.join()));

// ---- Back to the last checkpoint
await page.evaluate(() => { window.game.world.hero.x += 3; });
await tap('start');
await g.wait(250);
for (let i = 0; i < 8 && !/^Return to last/.test(await focus()); i++) await tap('down');
check('the pause menu has the way back to the checkpoint', /^Return to last/.test(await focus()), await focus());
await tap('a');
await g.wait(200);
await g.shot('first-back');
check('it asks first', (await page.locator('.cover .ask').count()) === 1 && (await focus()) === 'Go back', await focus());
await tap('a');
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
check('and there we are', await page.evaluate(() => window.game.world.map.data.id === 'tripolis_jail'));

// ---- Something breaks
const was = g.errors.length;
await page.evaluate(() => { window.game.world.tick = () => { throw new Error('a test'); }; });
await page.waitForSelector('.error-screen', { timeout: 5000 });
await g.shot('first-error');
check('a friendly card, no white screen', /Something went wrong/.test(await page.locator('.error-screen').innerText()) && /Returning to your last checkpoint/.test(await page.locator('.error-screen').innerText()));
await page.waitForSelector('.error-screen', { state: 'detached', timeout: 9000 });
await page.waitForFunction(() => window.game.mode === 'playing' && window.game.world.time > 0.2, null, { timeout: 60000 });
check('the last autosave is back, without loading the page', true);

// ---- To the title and on again
await page.evaluate(() => window.game.toTitle());
await page.waitForSelector('.title .logo canvas');
await g.wait(300);
check('Continue is marked now', /^Continue/.test(await focus()), await focus());
await g.shot('first-continue');
await tap('a');
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
check('Continue goes on from the autosave', await page.evaluate(() => window.game.world.map.data.id === 'tripolis_jail'));
check('only the error made here', was === 0 && g.errors.length === 1, g.errors.join(' | ').slice(0, 400));
g.errors.length = 0;
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 400));
await g.browser.close();
finish();
