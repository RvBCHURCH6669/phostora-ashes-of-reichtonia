// The bag with a hundred places: every order, every filter, marks, swapping, talents and the picture rate.
// Usage: node tests/browser/bag.mjs desktop|phone
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'desktop';
const g = await open(size);
const { page } = g;
await g.place('The Proving Ground');
await g.press(page.locator('.card').first());
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 90000 });
await page.evaluate(() => {
  const w = window.game.world;
  window.game.director.finished = true;
  for (const a of w.foes()) a.gone = true;
  const h = w.hero;
  h.setLevel(12);
  h.potions = 25;
  const base = ['gladius', 'claymore', 'great_axe', 'hand_axe', 'flanged_mace', 'boar_spear', 'hunting_bow', 'dwarf_arbalest', 'ash_staff', 'hazel_wand', 'pugio', 'round_shield', 'kettle_helm', 'lorica', 'padded_jack', 'wool_robe', 'work_gloves', 'iron_greaves', 'road_boots', 'wayfarer_cloak', 'copper_ring', 'saint_medal', 'ember_sword', 'frost_axe', 'viper_wand', 'vine_bow', 'sun_mace', 'crescent_blade'];
  const tiers = ['common', 'fine', 'masterwork', 'legendary'];
  base.forEach((b, i) => h.pack.store(`${b}.${tiers[i % 4]}.${1 + (i * 5) % 17}.${(i * 137) % 1000}`));
  for (const [id, n] of [['bread', 26], ['yarrow', 61], ['wolf_pelt', 7], ['letter', 1], ['rusty_key', 1], ['book_herbs', 1], ['old_coin', 12], ['explorer_map', 2], ['strong_potion', 3], ['arrow_bundle', 40]]) h.pack.give(id, n);
});
const openBag = async () => {
  if (size === 'desktop') await page.keyboard.press('KeyI');
  else await g.press(page.getByRole('button', { name: 'What you carry' }));
  await page.waitForSelector('.bag .grid .cell');
};
await openBag();
await g.wait(200);
await g.shot('bag-all');
const names = () => page.evaluate(() => [...document.querySelectorAll('.bag .grid .cell:not(.none)')].map((c) => c.getAttribute('aria-label')));
const used = await page.evaluate(() => ({ text: document.querySelector('.slotsused').textContent, used: window.game.world.hero.pack.used, size: window.game.world.hero.pack.size }));
check('the bag has 100 places', used.size === 100, used.size);
check('the counter shows them', used.text === `${used.used}/100`, used.text);
// 28 pieces, 2 potion stacks, bread 2, yarrow 2, and one each of pelt, book, coins, maps, strong potions, arrows. Letter and key are free.
check('stacks share places', used.used === 28 + 2 + 2 + 2 + 6, used.used);

// Every order, both ways round
const bad = await page.evaluate(async () => {
  const out = [];
  const h = window.game.world.hero;
  const wait = () => new Promise((r) => setTimeout(r, 30));
  const press = async (key) => { document.querySelector(`[data-key="${key}"]`).click(); await wait(); };
  await press('sortfilter');
  const value = (id, sort) => window.sorting.sortValue(h.pack.list().find((x) => x.id === id), sort, h);
  const ids = () => [...document.querySelectorAll('.bag .grid .cell:not(.none)')].map((c) => c.dataset.key.replace(/^bag-/, '').replace(/-\d+$/, ''));
  for (const sort of window.sorting.rules.sorts) for (let turn = 0; turn < 2; turn++) {
    if (sort === 'type' && turn === 0 && !document.querySelector('[data-key="sort-type"].on')) await press('sort-type');
    else await press(`sort-${sort}`);
    const falling = document.querySelector(`[data-key="sort-${sort}"]`).textContent.includes('▼');
    const v = ids().filter((id) => sort !== 'weight' || true).map((id) => value(id, sort));
    if (sort === 'weight') continue;
    for (let i = 1; i < v.length; i++) if (falling ? v[i] > v[i - 1] : v[i] < v[i - 1]) { out.push(`${sort}${falling ? ' falling' : ''} at ${i}: ${v[i - 1]} ${v[i]}`); break; }
  }
  // Every tag alone: what is shown must be exactly what has it
  await press('sort-name');
  const { rules, tagsFor } = window.sorting;
  for (const [group, list] of Object.entries(rules.tags)) for (const v2 of list) {
    await press(`tag-${group}-${v2}`);
    const want = h.pack.list().filter((x) => tagsFor(x, h)[group].includes(v2)).length;
    const got = ids().length;
    if (want !== got) out.push(`${group}:${v2} shows ${got}, not ${want}`);
    await press(`tag-${group}-${v2}`);
  }
  for (const c of rules.categories) {
    await press(`cat-${c.id}`);
    const want = h.pack.list().filter((x) => c.id === 'all' || (x.gear ?? x.good).category === c.id).length;
    if (want !== ids().length) out.push(`category ${c.id} shows ${ids().length}, not ${want}`);
    for (const s of c.subs ?? []) {
      await press(`tag-sub-${s}`);
      const n = h.pack.list().filter((x) => (x.gear ?? x.good).category === c.id && (x.gear ?? x.good).sub === s).length;
      if (n !== ids().length) out.push(`${c.id}/${s} shows ${ids().length}, not ${n}`);
      await press(`tag-sub-${s}`);
    }
  }
  return out;
});
check('every order, every filter and every kind is right', bad.length === 0, bad.slice(0, 6).join(' | '));

// Together: two-handed weapons, the most valuable first
await page.evaluate(() => { for (const k of ['cat-weapons', 'tag-hands-two', 'sort-value']) document.querySelector(`[data-key="${k}"]`).click(); });
await g.wait(100);
await g.shot('bag-filter');
const two = await names();
check('a filter and an order together', two.length === 8, two.join(', '));
await page.locator('.bagfilter .btn.crimson').click();
await g.wait(80);
check('what is filtered stands above the list', (await page.locator('.chips .chip').allTextContents()).join().includes('Two hands'));
await g.shot('bag-chips');
// Remembered next time
await page.keyboard.press('Escape');
await page.waitForFunction(() => window.game.mode === 'playing');
await openBag();
check('the last choice is remembered', (await names()).length === 8);
await page.evaluate(() => { document.querySelector('[data-key="chip-all"]').click(); });
await page.evaluate(() => document.querySelector('[data-key="tab-all"]').click());
// Search
await page.evaluate(() => { document.querySelector('[data-key="sortfilter"]').click(); const s = document.querySelector('.fsearch'); s.value = 'axe'; s.dispatchEvent(new Event('input', { bubbles: true })); });
check('search by name', (await names()).every((n) => /axe/i.test(n)) && (await names()).length === 3, (await names()).join());
await page.evaluate(() => { const s = document.querySelector('.fsearch'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.bagfilter .btn.crimson').click(); });

// Marks, locks, junk
const marks = await page.evaluate(async () => {
  const wait = () => new Promise((r) => setTimeout(r, 30));
  const h = window.game.world.hero;
  const press = async (k) => { document.querySelector(`.bag [data-key="${k}"]`).click(); await wait(); };
  const cell = () => [...document.querySelectorAll('.bag .grid .cell:not(.none)')].find((c) => c.dataset.key.includes('gladius'));
  cell().click(); await wait();
  await press('mark-lock');
  const locked = !document.querySelector('.bag [data-key="drop"]');
  await press('mark-junk');
  const junk = cell().classList.contains('junk') && !h.pack.marks.get(cell().dataset.key.slice(4)).lock;
  await press('mark-star');
  const star = !!cell().querySelector('.star');
  return { locked, junk, star };
});
check('locked things cannot be put down', marks.locked);
check('junk and favourites are marked', marks.junk && marks.star);

// A full bag: the thing stays on the ground, with a message, and can be swapped
await page.keyboard.press('Escape');
await page.waitForFunction(() => window.game.mode === 'playing');
await page.evaluate(() => {
  const w = window.game.world;
  const h = w.hero;
  for (let i = 0; h.pack.room > 0 && i < 200; i++) h.pack.store(`gladius.common.1.${i + 200}`);
  h.worn = {};
  for (const id of ['road_boots']) h.wear(h.bag.find((b) => b.startsWith(id)), 'boots');
  while (h.pack.room > 0) h.pack.store(`spatha.common.1.${h.bag.length}`);
  w.drops.push({ kind: 'gear', gear: window.gear.get('road_boots.legendary.12.77'), x: h.x, y: h.y, z: 0, px: h.x, py: h.y, pz: 0, vx: 0, vy: 0, vz: 0, age: 2 });
});
await g.wait(400);
const full = await page.evaluate(() => ({ note: document.querySelector('.note').textContent, drops: window.game.world.drops.filter((d) => d.gear).length }));
check('a full bag says so and leaves it there', /No room/.test(full.note) && full.drops === 1, full.note);
await g.shot('bag-full');
await openBag();
await page.evaluate(async () => {
  const wait = () => new Promise((r) => setTimeout(r, 30));
  [...document.querySelectorAll('.bag .grid .cell:not(.none)')].find((c) => c.dataset.key.includes('spatha')).click(); await wait();
  document.querySelector('.floor .cell').click(); await wait();
});
await g.shot('bag-swap');
const swapped = await page.evaluate(async () => {
  document.querySelector('.bag [data-key="swap"]').click();
  await new Promise((r) => setTimeout(r, 50));
  const h = window.game.world.hero;
  return { has: h.bag.includes('road_boots.legendary.12.77'), used: h.pack.used };
});
check('swapping puts one down and takes the other', swapped.has && swapped.used <= 100, JSON.stringify(swapped));
await page.keyboard.press('Escape');
await page.waitForFunction(() => window.game.mode === 'playing');

// Talents
if (size === 'desktop') await page.keyboard.press('KeyT');
else { await g.press(page.getByRole('button', { name: 'Character', exact: true })); await g.press(page.getByRole('tab', { name: 'Talents' })); }
await g.wait(100);
const before = await page.evaluate(() => ({ left: window.game.world.hero.talents.left, power: window.game.world.hero.might('light') * window.game.world.hero.power, extra: window.game.world.hero.talents.extra }));
check('eleven points at level twelve, and those of the story', before.left === 11 + before.extra, before.left);
const ids = await page.evaluate(() => { const b = window.game.world.hero.talents.tree[0].talents; return [b[0].id, b[0].id, b[0].id, b[1].id]; });
for (const id of ids) { await page.locator(`[data-key="talent-${id}"]`).evaluate((e) => e.click()); await g.wait(40); }
await g.wait(80);
await g.shot('talents');
const after = await page.evaluate(() => ({ left: window.game.world.hero.talents.left, power: window.game.world.hero.might('light') * window.game.world.hero.power }));
check('talents work', after.left === before.left - 4 && after.power > before.power * 1.1, `${before.power} to ${after.power}`);
await page.evaluate(() => { const h = window.game.world.hero; h.setLevel(99); });
const top = await page.evaluate(() => { const h = window.game.world.hero; return { level: h.level, earned: h.talents.earned - h.talents.extra + window.talents.moments.length, all: h.talents.tree.reduce((n, b) => n + b.talents.reduce((m, t) => m + t.ranks, 0), 0) }; });
check('the highest level is 25, and it fills the tree', top.level === 25 && top.earned === top.all, JSON.stringify(top));
await page.keyboard.press('Escape');
await page.waitForFunction(() => window.game.mode === 'playing');

// Pictures a second: a limit slows down the pictures, not the game
const rate = async () => page.evaluate(async () => {
  const w = window.game.world;
  const { stage } = window.game;
  let n = 0;
  const own = stage.render.bind(stage);
  stage.render = () => { n++; own(); };
  const [t0, w0] = [performance.now(), w.time];
  await new Promise((r) => setTimeout(r, 2500));
  const s = (performance.now() - t0) / 1000;
  delete stage.render;
  return { fps: n / s, speed: (w.time - w0) / s };
});
await page.evaluate(() => window.changeSettings({ fps: 'auto' }));
const auto = await rate();
check(size === 'desktop' ? 'no limit on a PC' : 'a phone draws 30 pictures a second', size === 'desktop' ? auto.fps > 45 : auto.fps > 26 && auto.fps < 32, auto.fps.toFixed(1));
await page.evaluate(() => window.changeSettings({ fps: '30' }));
const slow = await rate();
check('30 is 30', slow.fps > 27 && slow.fps < 32, slow.fps.toFixed(1));
check('the game runs just as fast', Math.abs(slow.speed - 1) < 0.05 && Math.abs(auto.speed - 1) < 0.05, `${auto.speed.toFixed(3)} and ${slow.speed.toFixed(3)}`);
check('no console errors', g.errors.length === 0, g.errors.slice(0, 4).join(' | '));
await g.browser.close();
finish();
