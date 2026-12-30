// Walks through every tab of the character creator with the cross of a made-up controller. node tests/browser/creatorPad.mjs phone|desktop|unfolded
import { check, finish, open } from './driver.mjs';
const g = await open(process.argv[2] ?? 'phone');
const { page } = g;
const I = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, up: 12, down: 13, left: 14, right: 15 };
await page.evaluate(() => {
  window.pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), timestamp: 0 };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad, null, null, null], configurable: true });
});
const hold = (b, on) => page.evaluate(([i, on]) => { const k = window.pad.buttons[i]; k.pressed = on; k.value = on ? 1 : 0; }, [I[b], on]);
const tap = async (b, n = 1) => { for (let i = 0; i < n; i++) { await hold(b, true); await g.wait(45); await hold(b, false); await g.wait(45); } };
const key = () => page.evaluate(() => { const e = document.activeElement; return e?.dataset?.key ?? e?.textContent?.trim() ?? ''; });
const tab = () => page.evaluate(() => document.querySelector('.creator [role=tab][aria-selected=true]')?.dataset.key.slice(4));
/** Presses a row of buttons and says where the highlight was after each. */
const walk = async (...way) => { const out = []; for (const w of way) { await tap(w); out.push(await key()); } return out; };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
const to = async (name) => { for (let i = 0; i < 9 && (await tab()) !== name; i++) await tap('rb'); await g.wait(60); };
/** Which rows of buttons there are, as the eye sees them. */
const rows = () => page.evaluate(() => {
  const out = [];
  for (const e of document.querySelectorAll('.cbody button, .cbody input')) {
    if (e.closest('.cinfo')) continue;
    const box = e.closest('.cgrid, .csexes, .cshapes, .cswatches, .cblood, .cstattop, .cstats');
    const r = e.getBoundingClientRect(), y = (r.top + r.bottom) / 2, last = out.at(-1);
    if (last && last.box === box && Math.abs(last.y - y) < r.height / 2) last.keys.push(e.dataset.key ?? e.textContent.trim());
    else out.push({ box, y, keys: [e.dataset.key ?? e.textContent.trim()] });
  }
  return out.map((r) => r.keys);
});
/** Up and down through all rows, and left and right in each of them: nothing may jump. */
const comb = async (name) => {
  const all = await rows();
  const faults = [];
  let at = await key();
  let here = all.findIndex((r) => r.includes(at));
  if (here < 0) return check(`${name}: begins on a choice`, false, at);
  for (; here > 0; here--) { await tap('up'); if (!all[here - 1].includes(await key())) faults.push(`up from row ${here} to ${await key()}`); }
  for (let i = 0; i < all.length; i++) {
    const row = all[i];
    for (let n = 0; n < row.length && (await key()) !== row[0]; n++) await tap('left');
    if ((await key()) !== row[0]) faults.push(`row ${i} has no beginning: ${await key()}`);
    await tap('left');
    if ((await key()) !== row[0]) faults.push(`left out of row ${i} to ${await key()}`);
    // To the middle, down and up again: the place is remembered
    const mid = Math.min(row.length - 1, 1);
    for (let n = 0; n < mid; n++) await tap('right');
    if ((await key()) !== row[mid]) faults.push(`right in row ${i} goes to ${await key()}`);
    if (i < all.length - 1) {
      await tap('down');
      if (!all[i + 1].includes(await key())) faults.push(`down from row ${i} to ${await key()}`);
      await tap('up');
      if ((await key()) !== row[mid]) faults.push(`row ${i} forgot its place: ${await key()}`);
      await tap('down');
    } else {
      await tap('down');
      if ((await key()) !== row[mid]) faults.push(`down out of the last row to ${await key()}`);
    }
  }
  check(`${name}: ${all.length} rows, and every one keeps to itself`, !faults.length, faults.slice(0, 4).join(' | '));
};

// ---- 34: races
await g.click('New Game');
await page.waitForSelector('.creator');
await g.wait(400);
await tap('rb'); await tap('lb');
same('the race page begins on the chosen race', [await key()], ['race-human']);
same('right along the races, then the homelands, then back', await walk('right', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'left', 'left', 'left', 'left'),
  ['race-lowell', 'race-half_elf', 'race-dwarf', 'home-reichtonian', 'home-brandari', 'home-sundarian', 'home-silvacin', 'home-silvacin', 'home-sundarian', 'home-brandari', 'home-reichtonian', 'race-human']);
same('down from Dwarf is Goblin, and up is Dwarf', await walk('right', 'right', 'right', 'down', 'down', 'up'), ['race-lowell', 'race-half_elf', 'race-dwarf', 'race-goblin', 'race-goblin', 'race-dwarf']);
check('the homelands stand in one row', await page.evaluate(() => new Set([...document.querySelectorAll('.chome .btn')].map((b) => Math.round(b.getBoundingClientRect().top))).size === 1 && [...document.querySelectorAll('.chome .btn')].every((b) => b.scrollWidth <= b.clientWidth + 1)));
await g.shot('cpad-race');
await tap('left', 3); await tap('a');
same('choosing Human leaves the cursor on Human', [await key()], ['race-human']);
await tap('right', 4); await tap('a'); await g.wait(80);
same('choosing a homeland leaves the cursor on it', [await key()], ['home-reichtonian']);
await tap('left');
await comb('races');

// ---- 38: body
await to('body');
same('the body page begins on the chosen body', [await key()], ['body-m']);
await tap('right'); await tap('a'); await g.wait(80);
same('after male or female the cursor stays there', [await key()], ['body-f']);
check('and it is marked as chosen', await page.evaluate(() => document.activeElement.matches('.on[aria-pressed=true]')));
await tap('down'); await tap('right', 2); const skin = await key(); await tap('a'); await g.wait(80);
check('a skin tone keeps the cursor too', skin.startsWith('skin') && (await key()) === skin, `${skin}, then ${await key()}`);
await g.shot('cpad-body');
await comb('body');

// ---- 36: face, hair, features, marks
await to('face');
await tap('right'); const face = await key(); await tap('a'); await g.wait(80);
check('after a face the cursor stays on it', face.startsWith('face') && (await key()) === face, `${face}, then ${await key()}`);
// The last one of a list, and one in the middle: never back to the top
for (const n of [9, 2]) {
  await tap(n > 5 ? 'right' : 'left', n); const last = await key(); await tap('a'); await g.wait(80);
  check('choosing another one does not jump to the first', last !== 'face0' && (await key()) === last && (await page.evaluate(() => document.activeElement.matches('.on'))), `${last}, then ${await key()}`);
}
await comb('face');
for (const t of ['hair', 'marks']) {
  await to(t);
  await tap('right', 2); const mine = await key(); await tap('a'); await g.wait(80);
  check(`${t}: the cursor stays on what was chosen`, (await key()) === mine, `${mine}, then ${await key()}`);
  await comb(t);
}
// A woman of Reichtonia has nothing to choose here: the highlight waits on the tab, not on Done
await to('features');
same('an empty page keeps the highlight on its tab', [await key()], ['tab-features']);

// ---- 37: classes
await to('class');
await tap('up', 3); await tap('down');
same('the class grid: left from Barbarian is Fighter', await walk('down', 'right', 'up', 'left'), ['job-rogue', 'job-ranger', 'job-barbarian', 'job-fighter']);
same('right from the chosen Fighter opens the fighting styles, left comes back', await walk('right', 'left'), ['path-shield', 'job-fighter']);
same('nothing falls out of the grid', await walk('down', 'right', 'right', 'right', 'down', 'right', 'down', 'left', 'left', 'left'), ['job-rogue', 'job-ranger', 'job-wizard', 'job-wizard', 'job-bard', 'job-bard', 'job-bard', 'job-cleric', 'job-sorcerer', 'job-sorcerer']);
const bar = await walk('up', 'up', 'up');
check('the bar at the top only by going up from the first row, and never onto Done', bar[0] === 'job-rogue' && bar[1] === 'job-fighter' && bar[2].startsWith('top-') && !(await page.evaluate(() => document.activeElement.matches('.cdone'))), bar.join(', '));
await g.shot('cpad-class');
await tap('down'); await tap('down', 2); await tap('a'); await g.wait(120);
check('choosing Sorcerer leaves the cursor on it', (await key()) === 'job-sorcerer' && (await page.evaluate(() => document.querySelector('[data-key="job-sorcerer"]').classList.contains('on'))), await key());
await tap('right', 2); const blood = await key(); await tap('a'); await g.wait(80);
check('and a bloodline stays marked after choosing it', (await key()) === blood && blood.startsWith('path-'), `${blood}, then ${await key()}`);
for (let i = 0; i < 6 && (await key()) !== 'job-sorcerer'; i++) await tap('left');
same('left leads back to the Sorcerer', [await key()], ['job-sorcerer']);
await tap('up'); await tap('right'); await tap('a'); await g.wait(120);
check('choosing Ranger leaves the cursor on it', (await key()) === 'job-ranger' && (await page.evaluate(() => document.querySelector('[data-key="job-ranger"]').classList.contains('on'))), await key());

// ---- Points
await to('stats');
same('the points begin on a plus', [await key()], ['str1']);
await tap('left'); await tap('a', 2); await g.wait(60);
same('taking points away keeps the place', [await key()], ['str-1']);
await comb('stats');

// ---- 35: the colours of the dragonborn
await to('race');
for (let i = 0; i < 3 && !(await key()).startsWith('race-'); i++) await tap('left');
for (let i = 0; i < 4 && (await key()) !== 'race-dragonborn'; i++) await tap((await key()) === 'race-human' ? 'down' : 'left');
await tap('a'); await g.wait(120);
same('another race stays marked after choosing it', [await key()], ['race-dragonborn']);
same('without homelands, right stays inside the races', await walk('right', 'right', 'right', 'right'), ['race-aarakocra', 'race-minotaur', 'race-goblin', 'race-goblin']);
await to('features');
await comb('dragonborn features');
await to('race'); await tap('right', 2); await tap('a');
await to('features'); await comb('minotaur features');
await to('race'); await tap('left', 3); await tap('up'); await tap('a'); await to('body'); await tap('up', 2); await tap('down'); await tap('left'); await tap('a');
await to('features'); await comb('beards');

// ---- Turning the figure, and Done on purpose
await to('body');
const side = await page.evaluate(() => document.querySelector('.cview canvas').toDataURL().length);
await tap('rt'); await g.wait(500);
check('the triggers turn the figure', (await page.evaluate(() => document.querySelector('.cview canvas').toDataURL().length)) !== side);
await tap('up', 4);
for (let i = 0; i < 6; i++) await tap('right');
check('Done can be reached along the bar', await page.evaluate(() => document.activeElement.matches('.cdone')), await key());
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
