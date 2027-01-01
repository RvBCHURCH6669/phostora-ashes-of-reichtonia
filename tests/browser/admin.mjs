// The lantern in the corner: the password, the lock, the tabs, the switch, and above all that the real save stays as it is.
// node tests/browser/admin.mjs phone lock|menu|save|pad
import { check, finish, open } from './driver.mjs';

const [size = 'phone', what = 'lock'] = process.argv.slice(2);
const pad = size === 'pad';
const g = await open(pad ? 'desktop' : size);
const { page, errors } = g;
const real = () => page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => k.includes('.save.')).sort().map((k) => [k, localStorage.getItem(k)])));
const lamp = async (where = '.title') => { await g.press(page.locator(`${where} .adminlamp`)); await page.waitForSelector('.adminbox .kkey'); await g.wait(250); };
const type = async (word) => { for (const c of word) await g.press(page.locator('.adminbox .kkey', { hasText: new RegExp(`^${c}$`) })); await g.press(page.locator('.adminbox .kkey.wide')); };
const word = await page.evaluate(async () => (await import('/src/admin/password.ts')).ADMIN_PASSWORD);
const enter = async (where) => { await lamp(where); await type(word); await page.waitForSelector('.admin .adminrow'); await g.wait(200); };
const playing = (ms = 90000) => page.waitForFunction(() => window.game.mode === 'playing' && window.game.world && !window.game.curtain.isDark, null, { timeout: ms });
const quit = async () => { await page.evaluate(() => window.game.toTitle()); await page.waitForSelector('.title'); await g.wait(300); };

if (what === 'lock') {
  await lamp();
  await g.shot('admin-password');
  check('the password is not written anywhere on the page', !(await page.evaluate((w) => document.body.innerText.includes(w) || document.documentElement.outerHTML.includes(w), word)));
  await type('NOPE');
  check('a wrong password only says so', (await page.locator('.adminbox .dimmed').innerText()) === 'Wrong password' && !(await page.locator('.admin').count()));
  for (const w of ['A', '1', 'ZZ']) await type(w);
  check('four wrong tries do not lock it yet', (await page.locator('.adminbox .kkey[disabled]').count()) === 0);
  await type('QQ');
  await g.wait(300);
  const say = await page.locator('.adminbox .dimmed').innerText();
  check('the fifth one locks it for 30 seconds', /in (30|29|28) seconds/.test(say) && (await page.locator('.adminbox .kkey:not([disabled])').count()) === 0, say);
  await g.shot('admin-locked');
  await page.reload();
  await g.again();
  await g.wait(500);
  await lamp();
  check('loading the page again does not open it', /Try again in/.test(await page.locator('.adminbox .dimmed').innerText()));
  await page.waitForFunction(() => !document.querySelector('.adminbox .kkey[disabled]'), null, { timeout: 36000 });
  await type(word);
  check('the right one opens the menu', await page.waitForSelector('.admin .adminrow', { timeout: 8000 }).then(() => true, () => false));
  // ---- And every time again
  await g.press(page.locator('.admin [data-back]'));
  await g.wait(300);
  await lamp();
  check('after closing the menu the password is asked for again', (await page.locator('.admin').count()) === 0 && (await page.locator('.adminbox').count()) === 1);
  await type(word);
  await page.waitForSelector('.admin .adminrow');
  await page.reload();
  await g.again();
  await g.wait(400);
  await lamp();
  check('after loading the page again as well', (await page.locator('.admin').count()) === 0 && (await page.locator('.adminbox').count()) === 1);
  check('the browser keeps nothing about it', await page.evaluate((w) => ![...Object.entries({ ...localStorage }), ...Object.entries({ ...sessionStorage })].some(([k, v]) => /admin|unlock/i.test(k) || v.includes(w)), word));
  if (size === 'desktop') {
    await page.keyboard.type('mix');
    await g.wait(150);
    check('a real keyboard types into the box, and opens nothing else', (await page.locator('.dots i.on').count()) === 3 && !(await page.locator('.book').count()));
    for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
    await page.keyboard.type(word.toLowerCase());
    await page.keyboard.press('Enter');
    check('and Enter lets somebody in', await page.waitForSelector('.admin .adminrow', { timeout: 8000 }).then(() => true, () => false));
  }
}

if (what === 'menu') {
  await enter();
  const names = ['story', 'points', 'bosses', 'scenes', 'maps'];
  for (const tab of names) {
    await g.press(page.locator(`[data-key="tab-${tab}"]`));
    await g.wait(250);
    const n = await page.locator('.adminlist .adminrow').count();
    const fits = await page.evaluate(() => { const p = document.querySelector('.admin .panel').getBoundingClientRect(); return p.top >= 0 && p.bottom <= innerHeight + 1 && p.right <= innerWidth + 1 && [...document.querySelectorAll('.admin .booktab span')].every((e) => e.getClientRects().length); });
    check(`the tab "${tab}" has something in it and fits the screen`, n > 0 && fits, `${n} entries`);
    await g.shot(`admin-${tab}`);
  }
  check('maps have a switch, and boss fights have none', (await page.locator('.adminswitch').count()) > 20 && (await (async () => { await g.press(page.locator('[data-key="tab-bosses"]')); await g.wait(200); return page.locator('.adminswitch').count(); })()) === 0);
  await g.press(page.locator('[data-key="tab-maps"]'));
  await g.wait(200);
  const ship = page.locator('[data-id="maps/the_ship"]');
  check('a map that exists only once says why, and the other side is switched off', (await ship.locator('[data-version=open][disabled]').count()) === 1 && (await ship.locator('small').innerText()).length > 12, await ship.locator('small').innerText());
  // ---- Searching
  await page.locator('.adminsearch').fill('night 50');
  await g.wait(200);
  check('the search looks through all tabs', await page.evaluate(() => new Set([...document.querySelectorAll('.adminlist h3')].map((e) => e.textContent.split(' · ')[0])).size > 1), `${await page.locator('.adminrow').count()} found`);
  await page.locator('.adminsearch').fill('');
  // ---- The same village in both times
  const go = async (version) => {
    await page.locator('.adminsearch').fill('kornau');
    await g.wait(200);
    const e = page.locator('[data-id="maps/village/kornau"]');
    await g.press(e.locator(`[data-version=${version}]`));
    await g.press(e.locator('.adminrow'));
    await playing();
    await page.waitForFunction(() => !window.game.arriving, null, { timeout: 60000 });
    await g.wait(900);
    await g.shot(`admin-kornau-${version}`);
    return page.evaluate(() => { const G = window.game, w = G.world, h = w.hero; return { area: w.map.data.id, open: G.flags.open === true, burning: w.map.data.objects.filter((o) => o.burn).length, off: Math.round(Math.hypot(h.x - 104, h.y - 110)), level: h.level, worn: Object.keys(h.worn).length, real: !G.saves.admin }; });
  };
  for (let i = 0; i < 4; i++) await g.press(page.locator('[data-key="level1"]'));
  for (let i = 0; i < 4; i++) await g.press(page.locator('[data-key="tier1"]'));
  const war = await go('campaign');
  check('Kornau in the campaign: it burns', war.area === 'march' && !war.open && war.burning > 0 && war.off < 12, JSON.stringify(war));
  check('level and gear are what was asked for', war.level === 4 && war.worn >= 9 && await page.evaluate(() => Object.values(window.game.world.hero.worn).every((id) => id.includes('.legendary.'))));
  await quit();
  await lamp();
  check('after a jump and back at the title the password is asked for again', (await page.locator('.admin').count()) === 0);
  await type(word);
  await page.waitForSelector('.admin .adminrow');
  const peace = await go('open');
  check('Kornau in the open world: nothing burns', peace.area === 'march' && peace.open && peace.burning === 0 && peace.off < 12, JSON.stringify(peace));
}

if (what === 'save') {
  // A player's own game, as it is after the first minutes
  await page.evaluate(async () => {
    const { plainCharacter } = await import('/src/core/character.ts');
    const who = plainCharacter('ranger', 'brandari', 'f');
    who.name = 'Real Person';
    window.game.go(window.game.fresh(who, 'the_wall'));
  });
  await playing();
  check('no lantern while somebody plays', (await page.locator('.adminlamp').count()) === 0);
  await page.keyboard.press('Backquote');
  await g.wait(200);
  await page.evaluate(() => document.querySelector('.debug')?.remove());
  await page.waitForFunction(() => !window.game.world.scene && !document.body.classList.contains('filming'), null, { timeout: 60000 }).catch(() => undefined);
  await page.evaluate(() => { const G = window.game; if (G.talk.open) G.talk.close(); G.save('1'); G.pause(); });
  await page.waitForSelector('.book .adminlamp');
  await g.shot('admin-pause');
  const before = await real();
  check('there is a real save to look after', before.includes('Real Person'));
  await enter('.book');
  check('the menu says that the real save stays as it is', /stays as it is/.test(await page.locator('.adminnote').textContent()));
  await g.press(page.locator('[data-key="tab-points"]'));
  await g.press(page.locator('[data-key="points/cove/won"]'));
  await page.waitForFunction(() => window.game.world?.map.data.id === 'cove' && window.game.mode === 'playing', null, { timeout: 90000 });
  check('the hero of the real save came along', await page.evaluate(() => window.game.world.hero.who.name) === 'Real Person');
  // Everything that saves, one after the other
  await page.evaluate(async () => {
    const G = window.game;
    G.reach('won');
    G.save('1');
    G.save('2');
    G.keep('3', G.snapshot('won'));
    G.saves.remove('1');
    G.saves.importText('1', G.saves.exportText('auto'));
  });
  await g.wait(1500);
  check('nothing of that is in the real save', (await real()) === before);
  await page.evaluate(() => window.game.pause());
  await page.waitForSelector('.book .railfoot small');
  check('the pause menu says that this is an admin session', /real save/.test(await page.locator('.railfoot small').innerText()));
  const late = await page.evaluate(() => { const G = window.game; window.late = G.snapshot('won'); return window.late.admin; });
  check('such a save is marked', late === true);
  // From one admin session straight into the next, and through the end of the story
  await enter('.book');
  await g.press(page.locator('[data-key="tab-maps"]'));
  await g.press(page.locator('[data-id="maps/old_road"] [data-version=open]'));
  await g.press(page.locator('[data-id="maps/old_road"] .adminrow'));
  await page.waitForFunction(() => window.game.world?.map.data.id === 'old_road' && window.game.mode === 'playing', null, { timeout: 90000 });
  await page.evaluate(() => window.game.setFree());
  await g.wait(600);
  check('the next jump changes nothing either', (await real()) === before);
  await quit();
  await page.evaluate(() => window.game.keep('auto', window.late));
  check('a save that comes too late is thrown away', (await real()) === before);
  const now = await page.evaluate(() => ({ admin: window.game.saves.admin, name: window.game.saves.read('auto').title.name, go: document.querySelector('.titem small')?.textContent }));
  check('"Continue" leads to the real game again', !now.admin && now.name === 'Real Person', JSON.stringify(now));
  await g.click('Continue');
  await page.waitForFunction(() => window.game.world?.map.data.id === 'the_wall' && window.game.mode === 'playing', null, { timeout: 90000 });
  check('and it can be played', await page.evaluate(() => !window.game.saves.admin && window.game.world.hero.who.name === 'Real Person'));
}
if (what === 'pad') {
  const I = { a: 0, b: 1, lb: 4, rb: 5, start: 9, up: 12, down: 13, left: 14, right: 15 };
  await page.evaluate(() => {
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
    window.pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
  });
  const hold = (b, on) => page.evaluate(([i, on]) => { const k = window.pad.buttons[i]; k.pressed = on; k.value = on ? 1 : 0; }, [I[b], on]);
  const tap = async (b) => { await hold(b, true); await g.wait(70); await hold(b, false); await g.wait(90); };
  const seek = async (css, most = 30) => {
    for (let i = 0; i < most; i++) {
      const way = await page.evaluate((css) => {
        const e = document.activeElement;
        const to = document.querySelector(css);
        if (!to) return 'gone';
        if (e === to) return 'there';
        const a = e.getBoundingClientRect(), b = to.getBoundingClientRect();
        const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
        return Math.abs(dy) > 14 ? (dy > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left';
      }, css);
      if (way === 'there') return true;
      if (way === 'gone') return false;
      await tap(i % 9 === 8 ? (way === 'down' || way === 'up' ? 'left' : 'down') : way);
    }
    return false;
  };
  await tap('down');
  check('the cross leads to the lantern on the title', await seek('.title .adminlamp'));
  await tap('a');
  await page.waitForSelector('.adminbox .kkey');
  await g.wait(300);
  let all = true;
  for (const c of word) {
    all &&= await seek(`.adminbox .kkey[aria-label="${c}"]`);
    await tap('a');
  }
  check('every letter can be reached and pressed', all && (await page.locator('.dots i.on').count()) === word.length);
  await g.shot('admin-pad-password');
  await seek('.adminbox .kkey.wide');
  await tap('a');
  check('the menu opens', await page.waitForSelector('.admin .adminrow', { timeout: 8000 }).then(() => true, () => false));
  await g.wait(400);
  const tab = () => page.evaluate(() => document.querySelector('.admin [role=tab][aria-selected=true]').dataset.key);
  const first = await tab();
  await tap('rb');
  await g.wait(200);
  const second = await tab();
  check('the bumpers turn the tabs, and something in the list is marked', first !== second && await page.evaluate(() => !!document.activeElement?.closest('.adminlist')), `${first} ${second}`);
  check('the search can be reached', await seek('.adminsearch', 14));
  await tap('a');
  await page.waitForSelector('.admin .cover .kkey');
  for (const c of 'FOG') { await seek(`.admin .cover .kkey[aria-label="${c}"]`); await tap('a'); }
  check('and the letters come up on the screen', (await page.locator('.adminsearch').inputValue()) === 'fog');
  await tap('b');
  await g.wait(200);
  check('B closes the letters, not the menu', (await page.locator('.admin').count()) === 1 && (await page.locator('.admin .cover').count()) === 0);
  await page.locator('.adminsearch').fill('');
  for (let i = 0; i < 5 && (await tab()) !== 'tab-maps'; i++) { await tap('rb'); await g.wait(200); }
  check('the switch can be reached', await seek('[data-id="maps/tripolis_street"] [data-version=open]', 14));
  await tap('a');
  check('and turned', await page.evaluate(() => document.querySelector('[data-id="maps/tripolis_street"] [data-version=open]').classList.contains('on')));
  await seek('[data-id="maps/tripolis_street"] .adminrow', 8);
  await g.shot('admin-pad-maps');
  await tap('a');
  await page.waitForFunction(() => window.game.world?.map.data.id === 'tripolis_street' && window.game.mode === 'playing', null, { timeout: 90000 });
  check('A starts it in the open world', await page.evaluate(() => window.game.flags.open === true));
  await g.wait(900);
  await tap('start');
  await page.waitForSelector('.book .adminlamp');
  await g.wait(300);
  check('in the pause menu the cross leads to the lantern as well', await seek('.book .adminlamp', 16));
}
check('no errors', errors.length === 0, errors[0]?.slice(0, 260) ?? '');
await g.browser.close();
finish();
