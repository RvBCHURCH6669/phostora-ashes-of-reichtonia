// Nobody can skip a cutscene: no button, no key, no controller. But pausing works, and a scene that hangs is ended. node tests/browser/noskip.mjs desktop|phone
import { check, finish, open } from './driver.mjs';
const [size = 'desktop'] = process.argv.slice(2);
const g = await open(size, { url: (process.env.GAME_URL ?? 'http://localhost:5183/') });
const { page } = g;
const warned = [];
page.on('console', (m) => m.type() === 'warning' && warned.push(m.text()));
await page.evaluate(() => {
  window.pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
  window.padOn = false;
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.padOn ? window.pad : null, null, null, null], configurable: true });
});
const hold = (i, on) => page.evaluate(([i, on]) => { window.padOn = true; const k = window.pad.buttons[i]; k.pressed = on; k.value = on ? 1 : 0; }, [i, on]);
const film = () => page.evaluate(() => window.game.film?.time ?? null);
check('there is no Skip on the page', await page.evaluate(() => !document.querySelector('.filmskip') && !/skip/i.test(document.querySelector('#ui').innerText)));
await page.evaluate(() => void window.game.debugMenu.host.goTo('midstad/0/start'));
await page.waitForFunction(() => window.game.film && !window.game.curtain.isDark, null, { timeout: 90000 });
await g.wait(800);
const t0 = await film();
await page.keyboard.down('Space'); await g.wait(1500); await page.keyboard.up('Space');
await page.keyboard.down('Enter'); await g.wait(1200); await page.keyboard.up('Enter');
check('holding Space or Enter does nothing', (await film()) > t0);
if (size === 'phone') { await g.finger(1, 700, 380); await g.wait(1400); await g.lift(1); check('holding a finger on the picture does nothing', (await film()) > t0); }
for (const [name, i] of [['A', 0], ['B', 1]]) { await hold(i, true); await g.wait(1400); await hold(i, false); check(`holding ${name} does nothing`, (await film()) !== null); }
check('no words about skipping', await page.evaluate(() => !/skip/i.test(document.querySelector('#ui').innerText)));
// Start pauses, and only that
await hold(9, true); await g.wait(90); await hold(9, false);
await g.wait(700);
const p1 = await film();
await g.wait(900);
const p2 = await film();
await g.shot('film-paused');
check('Start pauses the film', (await page.evaluate(() => window.game.mode)) === 'paused' && p1 === p2, `${p1} ${p2}`);
const words = await page.evaluate(() => document.querySelector('#ui').innerText);
check('the pause menu offers to go on, the settings and the title, and no Skip', /Resume/i.test(words) && /Settings|Options/i.test(words) && /title/i.test(words) && !/skip/i.test(words), words.replace(/\s+/g, ' ').slice(0, 160));
await hold(1, true); await g.wait(90); await hold(1, false);
await g.wait(700);
check('and it goes on', (await page.evaluate(() => window.game.mode)) === 'playing' && (await film()) > p2);
check('it was saved right before', await page.evaluate(() => { const a = window.game.saves.read('auto'); return !!a && a.area === 'midstad'; }));
// A film whose clock stands still
await page.evaluate(() => { const f = window.game.film; Object.defineProperty(f, 'time', { get: () => 2, set: () => undefined }); window.game.sceneFor = f.seconds * 3 - 1; });
await page.waitForFunction(() => !window.game.film, null, { timeout: 20000 }).then(() => check('a film that hangs is ended', true), () => check('a film that hangs is ended', false));
await page.waitForFunction(() => window.game.mode === 'playing' && !window.game.curtain.isDark, null, { timeout: 30000 }).then(() => check('and the game goes on', true), () => check('and the game goes on', false));
check('and it is written down', warned.some((w) => w.includes('[cutscene]')), warned.slice(-2).join(' | '));
check('no errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | ').slice(0, 400));
await g.browser.close();
finish();
