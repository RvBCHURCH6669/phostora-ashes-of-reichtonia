// After a choice the cursor stays on what was chosen, in every menu with a list: by controller, by keyboard and by touch. node tests/browser/cursor.mjs phone|desktop
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'phone';
const g = await open(size);
const { page } = g;
const I = { a: 0, b: 1, lb: 4, rb: 5, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
await page.evaluate(() => {
  window.pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), timestamp: 0 };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad, null, null, null], configurable: true });
});
const hold = (b, on) => page.evaluate(([i, on]) => { const k = window.pad.buttons[i]; k.pressed = on; k.value = on ? 1 : 0; }, [I[b], on]);
const tap = async (b, n = 1) => { for (let i = 0; i < n; i++) { await hold(b, true); await g.wait(50); await hold(b, false); await g.wait(50); } };
const here = () => page.evaluate(() => { const e = document.activeElement; return { text: (e?.getAttribute('aria-label') ?? e?.textContent ?? '').trim(), on: !!e?.matches('.on'), body: e === document.body, row: e?.closest('.setting')?.firstChild?.textContent ?? '', key: e?.dataset?.key ?? '' }; });
/** Puts the cursor somewhere, as if the player had walked there. */
const at = (css, n = 0) => page.evaluate(([css, n]) => { const e = document.querySelectorAll(css)[n]; e.focus(); return !!e; }, [css, n]);
await page.evaluate(async () => {
  const { plainCharacter } = await import('/src/core/character.ts');
  const c = plainCharacter('fighter', 'reichtonian', 'm');
  c.name = 'Tessa Vale';
  const d = window.game.fresh(c, 'old_road');
  window.game.go(d);
});
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 30000 });
await page.evaluate(() => { window.game.director.finished = true; const h = window.game.world.hero; h.bag.push('sun_medal', 'lantern_charm'); });

// ---- Settings: every row of choices is drawn again after a choice
for (let i = 0; i < 4 && !(await page.evaluate(() => window.game.mode === 'paused')); i++) { await tap('start'); await g.wait(200); }
await page.evaluate(() => [...document.querySelectorAll('.panel button')].find((b) => b.textContent === 'Settings').click());
await g.wait(200);
for (const [label, pick] of [['Difficulty', 'Grim'], ['Graphics quality', 'High'], ['Graphics quality', 'Low'], ['Screen shake', 'Off'], ['Difficulty', 'Normal']]) {
  await page.evaluate(([label, pick]) => { const row = [...document.querySelectorAll('.setting')].find((r) => r.firstChild.textContent === label); [...row.querySelectorAll('button')].find((b) => b.textContent === pick).focus(); }, [label, pick]);
  await tap('a'); await g.wait(90);
  const h = await here();
  check(`settings, controller: ${label} ${pick} keeps the cursor and is marked`, h.text === pick && h.on && h.row === label, JSON.stringify(h));
}
await page.evaluate(() => { const row = [...document.querySelectorAll('.setting')].find((r) => r.firstChild.textContent === 'Camera distance'); [...row.querySelectorAll('button')][2].focus(); });
await page.keyboard.press('Enter'); await g.wait(90);
check('settings, keyboard: the cursor stays', (await here()).text === 'Far' && (await here()).on, JSON.stringify(await here()));
const top = await page.evaluate(() => { const s = document.querySelector('.settings .scroll'); [...document.querySelectorAll('.setting')].find((e) => e.textContent.includes('Camera distance')).scrollIntoView({ block: 'center' }); return s.scrollTop; });
const wide = page.locator('.setting', { hasText: 'Camera distance' }).getByRole('button', { name: 'Normal' });
await g.press(wide); await g.wait(90);
check(`settings, ${size === 'desktop' ? 'mouse' : 'touch'}: the list does not jump`, Math.abs((await page.evaluate(() => document.querySelector('.settings .scroll').scrollTop)) - top) < 60 && (await wide.evaluate((b) => b.classList.contains('on'))));
await tap('b'); await tap('b'); await g.wait(200);

// ---- The bag and the character page
await page.evaluate(() => window.game.openMenu('bag')); await g.wait(200);
await at('.bag .grid .cell[data-key^="bag-lantern"]', 0);
const cell = (await here()).text;
await tap('a'); await g.wait(90);
check('bag: the cursor stays on the piece that was chosen', (await here()).text === cell && (await here()).on, `${cell}, then ${JSON.stringify(await here())}`);
await page.evaluate(() => document.querySelector('.bag .info button').focus());
await tap('a'); await g.wait(90);
check('bag: after putting it on the cursor stays on the button', (await here()).key === 'wear', JSON.stringify(await here()));
await tap('b'); await g.wait(200);
await page.evaluate(() => window.game.openMenu('sheet')); await g.wait(400);
await at('.sheet [data-slot=head]');
await tap('a'); await g.wait(90);
check('character page: the cursor stays on the place', /^Head/.test((await here()).text) && (await here()).on, JSON.stringify(await here()));
const worn = await page.evaluate(() => { const b = document.querySelector('.sheet [data-key^=gear-]'); b?.focus(); return b?.dataset.key ?? ''; });
if (worn) { await tap('a'); await g.wait(90); check('character page: and on the piece', (await here()).key === worn, `${worn}, then ${JSON.stringify(await here())}`); }
await tap('b'); await g.wait(200);

// ---- The debug menu
await page.keyboard.press('Backquote'); await g.wait(200);
await page.evaluate(() => [...document.querySelectorAll('.debug .row button')].find((b) => b.textContent === '5').focus());
await page.keyboard.press('Enter'); await g.wait(90);
check('debug menu: the cursor stays on the level', (await here()).text === '5' && (await here()).on, JSON.stringify(await here()));
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
