// The menu with its seven pages: every page opens, fits, and can be walked by finger, by key and by controller. Talent points
// are spent and taken back. node tests/browser/book.mjs phone|desktop|pad [job]
import { check, finish, open } from './driver.mjs';
const how = process.argv[2] ?? 'phone';
const job = process.argv[3] ?? 'fighter';
const size = how === 'phone' ? 'phone' : 'desktop';
const g = await open(size);
const { page } = g;
const TABS = [['sheet', 'Character'], ['bag', 'Inventory'], ['talents', 'Talents'], ['quests', 'Quests'], ['map', 'Map'], ['crew', 'Companions'], ['options', 'Options']];
if (how === 'pad') await page.evaluate(() => {
  const pad = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: () => Promise.resolve() } };
  navigator.getGamepads = () => [pad];
  window.pad = pad;
  window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: pad }));
});
await page.evaluate((job) => {
  const c = window.plain(job, 'reichtonian', 'f');
  c.name = 'Tessa Vale';
  const d = window.game.fresh(c, 'tripolis_street');
  d.checkpoint = 'plaza';
  d.flags = { stirred: true, stood: true, log: 'goal.cell,goal.weapon' };
  d.title.level = 9;
  d.player.powers = { learned: 2 };
  d.player.coins = 600;
  d.player.bag = ['legion_blade', 'phoenix_blade', 'scutum', 'legion_helm', 'legion_plate', 'line_grips', 'march_greaves', 'last_mile', 'guard_cloak', 'iron_oath', 'phoenix_ring', 'blood_ring', 'sun_medal'];
  d.player.worn = { weapon: 'legion_blade', chest: 'legion_plate', ring: 'iron_oath', head: 'legion_helm' };
  window.game.go(d);
}, job);
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 40000 });
await page.evaluate(() => { window.game.world.god = true; });
await g.wait(900);
const S = (f, a) => page.evaluate(`(${f})(window.game, window.game.world.hero, ${JSON.stringify(a ?? null)})`);
const B = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right'];
const push = async (b, ms = 70) => {
  await page.evaluate((i) => { window.pad.buttons[i] = { pressed: true, value: 1 }; }, B.indexOf(b));
  await g.wait(ms);
  await page.evaluate((i) => { window.pad.buttons[i] = { pressed: false, value: 0 }; }, B.indexOf(b));
  await g.wait(90);
};
const tabNow = () => page.evaluate(() => document.querySelector('.booktab[aria-selected=true]')?.dataset.key?.slice(5) ?? '');
const at = () => page.evaluate(() => document.activeElement?.dataset?.key ?? document.activeElement?.tagName);
await g.shot('book-hud');
if (how === 'pad') await push('start');
else if (how === 'desktop') await page.keyboard.press('c');
else await g.press(page.getByRole('button', { name: 'Character' }));
await page.waitForSelector('.book');
check('the menu opens', !!(await tabNow()), await tabNow());
for (const [id, name] of TABS) {
  if (how === 'pad') { for (let i = 0; i < 8 && (await tabNow()) !== id; i++) await push('rb'); }
  else if (how === 'desktop') await page.keyboard.press(String(TABS.findIndex((x) => x[0] === id) + 1));
  else await g.press(page.getByRole('tab', { name, exact: true }).first());
  await g.wait(id === 'map' ? 1100 : 650);
  const fit = await page.evaluate(() => {
    const p = document.querySelector('.bookbody').getBoundingClientRect();
    // Nothing sticks out of the page, except what can be scrolled
    const out = [...document.querySelectorAll('.bookbody button, .bookbody h2, .bookbody h3')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.scroll, .grid') && (r.right > p.right + 3 || r.left < p.left - 12 || r.bottom > p.bottom + 6); }).map((e) => e.textContent.trim().slice(0, 20) || e.className);
    return out;
  });
  check(`${name} opens and fits`, (await tabNow()) === id && !fit.length, `${await tabNow()} ${fit.join('|')}`);
  await g.shot(`book-${id}`);
  if (how !== 'phone' && id !== 'map') {
    // A walk over the page: the highlight always stays inside the menu, and down never throws it back to the tabs
    const seen = new Set();
    let lost = '';
    for (const d of ['down', 'right', 'right', 'down', 'left', 'down', 'up', 'right', 'down', 'down', 'left']) {
      if (how === 'pad') await push(d, 45);
      else { await page.keyboard.press(`Arrow${d[0].toUpperCase()}${d.slice(1)}`); await g.wait(20); }
      const now = await page.evaluate((d) => { const e = document.activeElement; return { key: e.dataset.key ?? e.dataset.slot ?? e.textContent.trim().slice(0, 14), in: !!e.closest('.book'), tab: !!e.closest('.booktop'), d }; }, d);
      if (!now.in || (now.tab && d === 'down')) lost = `${d}: ${now.key}`;
      seen.add(now.key);
    }
    check(`  walked by ${how === 'pad' ? 'controller' : 'key'}`, !lost && seen.size > (id === 'crew' ? 0 : 2), lost || [...seen].join(' '));
    if ((await tabNow()) !== id) check('  the page stayed', false, await tabNow());
  }
}
// ---- Talents: spend, look, take back ----
if (how === 'pad') { for (let i = 0; i < 8 && (await tabNow()) !== 'talents'; i++) await push('lb'); }
else if (how === 'desktop') await page.keyboard.press('t');
else await g.press(page.getByRole('tab', { name: 'Talents' }));
await g.wait(400);
const left = await S('(G, h) => h.talents.left');
check('there are points to spend', left >= 8, String(left));
check('the badge says so', (await page.locator('.booktab .nudge').first().textContent()) === String(left));
const first = await S('(G, h) => h.talents.tree[0].talents[0].id');
const take = async (id) => {
  const el = page.locator(`[data-key="talent-${id}"]`);
  if (how === 'phone') { await el.tap({ force: true }); await g.wait(60); await page.locator('[data-key=talent-learn]').tap({ force: true }); }
  else if (how === 'desktop') await el.click({ force: true });
  else { await el.evaluate((e) => e.focus()); await push('a'); }
  await g.wait(160);
};
const damage = await S('(G, h) => h.maxHp + h.might("light") * 100');
await take(first);
await take(first);
await take(await S('(G, h) => h.talents.tree[2].talents[0].id'));
check('three points spent', (await S('(G, h) => h.talents.spent')) === 3 && (await S('(G, h) => h.maxHp + h.might("light") * 100')) > damage, String(await S('(G, h) => h.talents.spent')));
await take(await S('(G, h) => h.talents.tree[0].talents[5].id'));
check('the end of a branch stays shut', (await S('(G, h) => h.talents.spent')) === 3);
await take(await S('(G, h) => h.talents.tree[0].talents[1].id'));
check('the second tier opens after two points', (await S('(G, h) => h.talents.spent')) === 4);
if (how !== 'phone') check('the highlight stays on what was learned', (await at()) === `talent-${await S('(G, h) => h.talents.tree[0].talents[1].id')}`, await at());
await g.wait(700);
await g.shot('book-learned');
const coins = await S('(G, h) => h.coins');
if (how === 'phone') await page.locator('[data-key=talent-forget]').tap(); else if (how === 'desktop') await page.locator('[data-key=talent-forget]').click(); else { await page.locator('[data-key=talent-forget]').evaluate((e) => e.focus()); await push('a'); }
await g.wait(250);
await g.shot('book-forget');
if (how === 'phone') await page.locator('[data-key=forget-yes]').tap(); else if (how === 'desktop') await page.locator('[data-key=forget-yes]').click(); else await push('a');
await g.wait(250);
check('everything is forgotten, for a price', (await S('(G, h) => h.talents.spent')) === 0 && (await S('(G, h) => h.coins')) < coins && (await S('(G, h) => h.talents.left')) === left, `${coins} -> ${await S('(G, h) => h.coins')}`);
if (await page.locator('[data-key=talent-path]').count()) {
  const was = await S('(G, h) => h.who.path');
  if (how === 'phone') await page.locator('[data-key=talent-path]').tap(); else if (how === 'desktop') await page.locator('[data-key=talent-path]').click(); else { await page.locator('[data-key=talent-path]').evaluate((e) => e.focus()); await push('a'); }
  await g.wait(250);
  await g.shot('book-path');
  const other = page.locator('.tpathrow:not(.on)').first();
  if (how === 'phone') await other.tap(); else if (how === 'desktop') await other.click(); else { await other.evaluate((e) => e.focus()); await push('a'); }
  await g.wait(250);
  check('another style can be chosen', (await S('(G, h) => h.who.path')) !== was, `${was} -> ${await S('(G, h) => h.who.path')}`);
}
// ---- Out again ----
if (how === 'pad') await push('b'); else if (how === 'desktop') await page.keyboard.press('t'); else await page.locator('.bookclose').tap();
await g.wait(300);
check('and closes again', await S('(G) => G.mode === "playing"'));
check('buttons made their small sounds', await S('(G) => (G.clicks.played.tap ?? 0) + (G.clicks.played.page ?? 0) + (G.clicks.played.move ?? 0) > 3 && G.clicks.played.learn >= 4'), JSON.stringify(await S('(G) => G.clicks.played')));
if (how === 'desktop') {
  for (const [key, id] of [['i', 'bag'], ['j', 'quests'], ['m', 'map'], ['t', 'talents'], ['c', 'sheet'], ['Escape', 'options']]) {
    await page.keyboard.press(key);
    await g.wait(250);
    const now = await tabNow();
    if (id === 'bag') {
      await page.locator('.bag .grid .cell').nth(2).hover();
      await g.wait(350);
      check('a word beside the thing under the mouse', (await page.locator('.itemtip').count()) === 1, await page.locator('.itemtip').innerText().catch(() => ''));
      await g.shot('book-tip');
      await page.mouse.move(4, 4);
    }
    await page.keyboard.press(key);
    await g.wait(200);
    check(`${key} opens and closes ${id}`, now === id && (await S('(G) => G.mode')) === 'playing', now);
  }
}
if (how === 'pad') for (const [b, id] of [['up', 'talents'], ['down', 'bag'], ['back', 'map']]) {
  await push(b);
  await g.wait(250);
  const now = await tabNow();
  await push('b');
  await g.wait(200);
  check(`${b} opens ${id}, B closes`, now === id && (await S('(G) => G.mode')) === 'playing', now);
}
check('no console errors', g.errors.length === 0, g.errors.slice(0, 4).join(' | '));
await g.browser.close();
finish();
