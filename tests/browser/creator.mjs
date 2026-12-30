// The character creator at one screen size: every tab, the rules, and the way into the game and back.
// node tests/browser/creator.mjs phone [look]
import { check, finish, open } from './driver.mjs';

const [size = 'phone', job = 'all'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const $ = (s, text) => (text ? page.locator(s, { hasText: text }).first() : page.locator(s).first());
const tab = async (name) => {
  await g.press($('.ctab', name));
  await g.wait(60);
};
const pick = (key) => g.press($(`[data-key="${key}"]`));
const on = (key) => page.locator(`[data-key="${key}"]`).getAttribute('aria-pressed');
const toast = () => page.locator('.toast').textContent().catch(() => '');
/** Waits until the small pictures are drawn. */
const settled = () => page.waitForFunction(() => [...document.querySelectorAll('.cbody canvas.thumb')].every((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }), null, { timeout: 15000 });

await g.click('New Game');
await page.waitForSelector('.creator');
if (job !== 'rules') {
  // ---- How it looks: nothing sticks out, nothing is too small to tap, no word is cut off
  for (const name of ['Race', 'Body', 'Face', 'Hair', 'Features', 'Marks', 'Class', 'Stats']) {
    await tab(name);
    await settled();
    await g.wait(450);
    const fit = await page.evaluate(() => {
      const b = document.querySelector('.cbody');
      const p = document.querySelector('.cpanel').getBoundingClientRect();
      const seen = [...document.querySelectorAll('.creator button, .creator .swatch')].filter((e) => e.offsetParent);
      return {
        sideways: b.scrollWidth - b.clientWidth, inside: p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1,
        small: seen.filter((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height) < 41).map((e) => e.className),
        cut: [...document.querySelectorAll('.creator button, .creator .pick span, .cstatname')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.textContent),
      };
    });
    check(`${name} fits the screen`, fit.sideways <= 1 && fit.inside && !fit.small.length && !fit.cut.length, JSON.stringify(fit));
    await g.shot(`c-${name.toLowerCase()}`);
  }

}
if (job !== 'look') {
  // ---- The rules
  await tab('Race');
  await pick('home-brandari');
  check('a homeland can be chosen', (await $('.cinfo > b').textContent()) === 'Brandari');
  await tab('Class');
  await pick('job-paladin');
  check('others cannot be paladins, and are told why', (await toast()) === 'Reichtonians only.' && (await on('job-paladin')) === 'false' && (await on('job-fighter')) === 'true');
  await tab('Race');
  await pick('home-reichtonian');
  await tab('Class');
  await pick('job-paladin');
  check('Reichtonians can', (await on('job-paladin')) === 'true');
  await tab('Race');
  await pick('race-dwarf');
  check('leaving Reichtonia ends the oath', (await toast()) === 'Reichtonians only.');
  await tab('Class');
  check('and the hero becomes a fighter', (await on('job-fighter')) === 'true');

  await tab('Race');
  await pick('race-dragonborn');
  await tab('Features');
  await g.press(page.locator('[data-key^="anc-"]').nth(2));
  check('a dragonborn picks a colour under Features', (await page.locator('[data-key^="anc-"]').nth(2).getAttribute('aria-pressed')) === 'true');
  await g.wait(300);
  await g.shot('c-dragon');

  await tab('Class');
  await pick('job-sorcerer');
  await g.click('Done');
  check('a sorcerer needs a bloodline', (await toast()) === 'Pick a bloodline first.');
  await pick('path-storm');
  await g.wait(1300);
  await g.shot('c-storm');

  await tab('Stats');
  const left = async () => Number(await $('.cleft b').textContent());
  check('the recommended spread uses every point', (await left()) === 0);
  await $('[data-key="str1"]').click({ force: true }); // It looks grey, and pressing it must do nothing
  check('no points, no raise', (await left()) === 0);
  await pick('cha-1');
  check('taking back 15 gives two points', (await left()) === 2, String(await left()));
  await g.click('Done');
  check('unspent points: one warning', /2 points/.test(await toast()));
  await g.click('Recommended');
  check('Recommended puts them back', (await left()) === 0);
  await pick('name-wis');
  check('tapping a name explains it', /Cleric/.test(await $('.cexplain').textContent()));

  // ---- Dice, names and favourites
  await tab('Race');
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    await g.press($('.cdice'));
    await g.wait(120);
    seen.add(await $('.cname').inputValue());
  }
  check('the dice make new heroes with names', seen.size > 4 && ![...seen].some((n) => n.length < 4), [...seen].join(', '));
  await g.wait(500);
  await g.shot('c-dice');
  const rolled = await $('.cname').inputValue();
  await g.click('Favourites');
  await g.press(page.locator('.cslot').nth(1).getByRole('button', { name: 'Save here' }));
  await g.wait(200);
  await g.shot('c-favourites');
  await g.press(page.locator('.cover .row .btn').last());
  await g.press($('.cdice'));
  await g.click('Favourites');
  await g.press(page.locator('.cslot').nth(1).getByRole('button', { name: 'Use' }));
  check('a favourite comes back', (await $('.cname').inputValue()) === rolled);

  // ---- Back to the title and in again: the hero is still there
  await g.click('Back');
  check('Back shows the title', await $('.title .logo').isVisible());
  await g.click('New Game');
  check('the hero waited', (await $('.cname').inputValue()) === rolled);

  // ---- No name yet, then into the game
  await tab('Class');
  await pick('job-barbarian');
  await tab('Stats');
  await g.click('Recommended');
  await page.locator('.creator .ctop .cname').fill('');
  await g.click('Done');
  await g.wait(200);
  check('no name: the game asks', await $('.casks').isVisible());
  await g.shot('c-name');
  await page.locator('.casks .cname').fill('Test Hero of the Long Road');
  const t0 = Date.now();
  await g.press($('.cbegin'));
  const playing = () => page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 20000 });
  await playing();
  check('a new game begins in the jail', await page.evaluate(() => window.game.world.map.data.id === 'tripolis_jail' && window.game.world.hero.unarmed));
  console.log('     into the game in', Date.now() - t0, 'ms');
  const who = () => page.evaluate(() => { const h = window.game.world.hero; return JSON.stringify([h.name, h.who.people, h.who.job, h.who.skin, h.who.hair, h.weapon.id, h.maxHp]); });
  const before = await who();
  check('the hero is the one I made', before.includes('Test Hero of the Long Road') && before.includes('barbarian'), before);
  await g.wait(1800);
  await g.shot('c-ingame');

  // ---- Save, reload, continue
  // Demons keep climbing out for a moment, so clear them until the place is quiet
  await page.waitForFunction(() => { const { world, director } = window.game; director.finished = true; world.foes().forEach((a) => world.kill(a)); return !world.inCombat; }, null, { timeout: 15000, polling: 200 });
  await page.keyboard.press('Escape');
  await g.click('Save');
  await g.press(page.locator('.slot .main').first());
  await g.wait(150);
  check('it saves', (await toast()) === 'Saved.' || /saved/i.test(await toast()), await toast());
  await page.reload();
  await page.waitForSelector('.title .menu .btn.crimson');
  await g.press($('.title .menu .btn.crimson'));
  await playing();
  check('after a reload the same hero stands there', (await who()) === before, await who());
}
check('no errors', !g.errors.length, g.errors.join(' | '));
await g.browser.close();
finish();
