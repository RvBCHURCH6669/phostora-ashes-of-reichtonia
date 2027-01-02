// Gathering and crafting: every kind of node, every recipe, a full bag, what grows again, saving, and a long walk through the densest forest.
// node tests/browser/gather.mjs desktop|phone nodes|craft|forest [pad] [low|high] [seconds]
import { check, finish, open } from './driver.mjs';
const [size = 'desktop', part = 'nodes', ...more] = process.argv.slice(2);
const pad = more.includes('pad');
const quality = more.find((x) => ['low', 'medium', 'high'].includes(x));
const seconds = Number(more.find((x) => /^\d+$/.test(x)) ?? 60);
const g = await open(size);
const { page } = g;
if (quality) {
  await page.evaluate((q) => { const k = 'phostora-ashes.settings'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) ?? '{}'), quality: q })); }, quality);
  await page.reload();
  await g.again();
}
if (pad) await page.evaluate(() => {
  window.pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad, null, null, null], configurable: true });
});
const tapPad = async (i, ms = 90) => { await page.evaluate((i) => { const k = window.pad.buttons[i]; k.pressed = true; k.value = 1; }, i); await g.wait(ms); await page.evaluate((i) => { const k = window.pad.buttons[i]; k.pressed = false; k.value = 0; }, i); };
const use = async () => {
  if (pad) return tapPad(0);
  if (size !== 'phone') return page.keyboard.press('KeyE', { delay: 90 });
  const b = await page.evaluate(() => { const r = window.game.hud.touch.buttonElement('interact').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await g.finger(3, b.x, b.y); await g.wait(90); await g.lift(3);
};
const S = (f, a) => page.evaluate(`(${f})(window.game, window.game.world, window.game.world?.hero, ${JSON.stringify(a ?? null)})`);
const go = async (name) => { await page.evaluate((x) => void window.game.debugMenu.host.goTo(x), `open/${name}`); await page.waitForFunction((x) => window.game.mode === 'playing' && window.game.world?.map.data.id === x && !window.game.curtain.isDark, name, { timeout: 120000 }); await g.wait(900); };
/** The world in which all this happens: nobody attacks, and the hero stands at the next one of a kind. */
const stand = (kind, nth = 0) => S('async (G, w, h, [kind, nth]) => { w.god = true; for (const a of w.foes()) a.gone = true; w.calm = 9; const n = w.map.data.nodes.filter((q) => q.kind === kind)[nth]; if (!n) return null; h.put(n.at.x, n.at.y); w.map.collide(h, h.r); for (const a of w.crew()) a.put(h.x + 3, h.y + 2); return n; }', [kind, nth]);

if (part === 'nodes') {
  const where = { march: ['wood', 'stone', 'iron', 'yarrow', 'heartleaf', 'flax', 'berry', 'mushroom', 'moonwort'], ...(size === 'phone' ? {} : { old_road: ['silver', 'fish'] }) };
  for (const [area, kinds] of Object.entries(where)) {
    await go(area);
    for (const kind of kinds) {
      const n = await stand(kind);
      if (!n) { check(`${area}: there is ${kind}`, false); continue; }
      await g.wait(500);
      // Some of it lies beside a den. Nobody works while the beast that was just sent away still counts as a fight
      await page.waitForFunction(() => window.game.world.calm > 1, null, { timeout: 8000 });
      const label = await S('(G, w) => w.use?.label ?? ""');
      const before = await S('(G, w, h) => [...h.pack.goods.values()].reduce((a, b) => a + b, 0)');
      await use();
      await g.wait(kind === 'wood' ? 700 : 300);
      if (kind === 'wood' || kind === 'berry') await g.shot(`gather-${kind}${pad ? '-pad' : ''}`);
      await page.waitForFunction((b) => [...window.game.world.hero.pack.goods.values()].reduce((a, c) => a + c, 0) > b, before, { timeout: 9000 }).catch(() => undefined);
      const after = await S('(G, w, h) => ({ n: [...h.pack.goods.values()].reduce((a, b) => a + b, 0), gone: Object.keys(JSON.parse(String(G.flags.world ?? "{}")).gone ?? {}).length })');
      check(`${area}: ${kind} can be gathered`, label === `use.gather.${kind}` && after.n > before, `${label}, ${after.n - before} more`);
      await g.wait(400);
      const gone = await S('(G, w, h, key) => JSON.parse(String(G.flags.world ?? "{}")).gone?.[key] !== undefined', `node:${area}:${n.id}`);
      check(`${area}: ${kind} is gone afterwards`, gone);
    }
    if (area !== 'march') continue;
    // Somebody who walks on while working gets nothing
    await stand('stone', 1);
    await g.wait(500);
    await use();
    await g.wait(250);
    await S('(G, w, h) => h.put(h.x + 1.2, h.y + 0.6)');
    const b = await S('(G, w, h) => h.pack.count("stone")');
    await g.wait(2200);
    check('whoever walks on leaves it', (await S('(G, w, h) => h.pack.count("stone")')) === b);
    // A full bag
    await S('(G, w, h) => { window.kept = [...h.bag]; h.pack.goods.delete("berries"); for (let i = 0; h.pack.room > 0 && i < 200; i++) h.pack.store(`gladius.common.${1 + (i % 9)}.${i}`, true); }');
    await stand('berry', 2);
    await g.wait(500);
    await use();
    await g.wait(1500);
    check('with a full bag nothing is taken, and the game says so', (await S('(G, w, h) => h.pack.count("berries")')) === 0 && /full|room/i.test(await page.evaluate(() => document.querySelector('#ui').innerText)), (await page.evaluate(() => document.querySelector('#ui').innerText)).replace(/\s+/g, ' ').slice(0, 120));
    await S('(G, w, h) => { h.bag = window.kept; }');
    // Save, load: what was taken is still gone
    const empty = await S('(G) => { G.saves.write("auto", G.snapshot("here")); return Object.keys(JSON.parse(String(G.flags.world)).gone).filter((k) => k.startsWith("node:")).length; }');
    await S('(G) => void G.go(G.saves.read("auto"))');
    await g.wait(500);
    await page.waitForFunction(() => window.game.mode === 'playing' && !window.game.curtain.isDark && !window.game.passage.running, null, { timeout: 120000 });
    await g.wait(700);
    await stand('wood');
    await g.wait(600);
    check('after loading, what was taken is still gone', empty > 6 && (await S('(G, w) => w.use?.label ?? ""')) !== 'use.gather.wood', `${empty} places`);
    // And after some days it has grown again
    await S('(G, w) => { const s = JSON.parse(String(G.flags.world)); s.days += 4; G.flags.world = JSON.stringify(s); G.saves.write("auto", G.snapshot("here")); }');
    await S('(G) => void G.go(G.saves.read("auto"))');
    await g.wait(500);
    await page.waitForFunction(() => window.game.mode === 'playing' && !window.game.curtain.isDark && !window.game.passage.running, null, { timeout: 120000 });
    await stand('wood');
    await g.wait(600);
    check('after four days it has grown again', (await S('(G, w) => w.use?.label ?? ""')) === 'use.gather.wood');
  }
} else if (part === 'craft') {
  await go('cove');
  const recipes = await S('async (G, w, h) => { const c = await import("/src/open/craft.ts"); h.setLevel(12); w.god = true; for (const a of w.foes()) a.gone = true; window.C = c; return c.RECIPES.map((r) => [r.id, r.at, !!r.lift]); }');
  let made = 0;
  const failed = [];
  for (const [id, at, lift] of recipes) {
    await S('(G, w, h, [id, lift]) => { const r = window.C.RECIPES.find((q) => q.id === id); if (lift) for (const [k, s] of [["gladius.common.4.7", "weapon"], ["lorica.common.4.7", "chest"]]) { h.pack.store(k, true); h.wear(k, s); } h.pack.goods.clear(); h.potions = 1; for (const [k, n] of window.C.planOf(h, r).needs) h.pack.give(k, n); window.was = { bag: h.bag.length, goods: h.pack.count(r.makes?.[0] ?? "") , worn: JSON.stringify(h.worn) }; G.director.craftAt(r.at); }', [id, lift]);
    await g.wait(120);
    const b = page.locator(`[data-key="make-${id}"]`);
    if (pad) { await b.focus(); await tapPad(0); } else await g.press(b);
    await g.wait(120);
    const ok = await S('(G, w, h, id) => { const r = window.C.RECIPES.find((q) => q.id === id); return r.lift ? JSON.stringify(h.worn) !== window.was.worn : r.gear ? h.bag.length > window.was.bag : r.makes[0] === "potion" ? h.potions > window.was.goods : h.pack.count(r.makes[0]) > 0; }', id);
    if (ok) made++; else failed.push(id);
    if (id === 'bow') await g.shot(`craft-${at}${pad ? '-pad' : ''}`);
    if (pad) await tapPad(1); else await S('(G) => G.craft.back()');
    await g.wait(80);
  }
  check('every recipe can be made in its menu', made === recipes.length, `${made} of ${recipes.length} ${failed}`);
  check('B, or Leave, closes it', await S('(G, w) => !G.craft.open && !w.scene'));
  // Several at once, and what is missing
  await S('(G, w, h) => { h.pack.goods.clear(); h.pack.give("flax", 10); G.director.craftAt("bench"); }');
  await g.wait(200);
  for (let i = 0; i < 2; i++) await g.press(page.locator('[data-key="more-linen"]'));
  await g.press(page.locator('[data-key="make-linen"]'));
  await g.wait(200);
  check('three at once take nine', (await S('(G, w, h) => [h.pack.count("linen_cloth"), h.pack.count("flax")].join()')) === '3,1');
  const fit = await page.evaluate(() => { const p = document.querySelector('.craft .panel').getBoundingClientRect(); const out = [...document.querySelectorAll('.craft .ware')].filter((e) => e.scrollWidth > e.clientWidth + 1).length; return { in: p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight, out }; });
  check('the menu fits the screen', fit.in && !fit.out, JSON.stringify(fit));
  await g.shot('craft-fits');
  check('what is missing says so', await page.evaluate(() => /Not enough/.test(document.querySelector('.craft').innerText)));
} else {
  await go('march');
  await S('(G, w) => { w.god = true; }');
  const ground = [[143, 25], [150, 15], [139, 20], [158, 12], [131, 21], [146, 30]];
  /** What is really in use after the rubbish was taken out. `performance.memory` is rounded and hours old, so it is no good for this. */
const heap = async () => { await g.cdp.send('HeapProfiler.collectGarbage'); return Math.round((await g.cdp.send('Runtime.getHeapUsage')).usedSize / 1e6); };
  await S('(G, w, h) => { h.put(143, 25); w.map.collide(h, h.r); }');
  await g.wait(3000);
  const first = await heap();
  const times = [];
  const t0 = Date.now();
  for (let i = 0; Date.now() - t0 < seconds * 1000; i++) {
    const [x, y] = ground[i % ground.length];
    await S('(G, w, h, [x, y]) => { h.put(x, y); w.map.collide(h, h.r); for (const a of w.foes()) a.gone = true; }', [x, y]);
    if (size === 'desktop') { const k = ['KeyA', 'KeyD', 'KeyW', 'KeyS'][i % 4]; await page.keyboard.down(k); times.push(...(await page.evaluate(() => new Promise((ok) => { const out = []; let last = performance.now(); const end = last + 4200; const f = (t) => { out.push(t - last); last = t; t < end ? requestAnimationFrame(f) : ok(out.slice(2)); }; requestAnimationFrame(f); })))); await page.keyboard.up(k); }
    else times.push(...(await page.evaluate(() => new Promise((ok) => { const out = []; const end = performance.now() + 4200; const f = () => { out.push(1000 / Math.max(1, window.game.loop.fps)); performance.now() < end ? setTimeout(f, 200) : ok(out); }; f(); }))));
    if (i === 1) await g.shot(`forest-${quality ?? 'auto'}`);
  }
  const last = await heap();
  times.sort((a, b) => a - b);
  const at = (k) => 1000 / times[Math.floor(times.length * k)];
  check('it stays smooth in the densest forest', at(0.95) >= (size === 'phone' ? 26 : 30), `middle ${at(0.5).toFixed(0)}, one in twenty ${at(0.95).toFixed(0)} frames a second, ${times.length} measured`);
  check('the memory does not grow', last - first < 25, `${first.toFixed(0)} -> ${last.toFixed(0)} MB in ${seconds} s`);
  await S('(G, w) => { w.day = 0.95; G.screen().hour(0.95); }');
  await g.wait(3500);
  await g.shot(`forest-night-${quality ?? 'auto'}`);
}
check('no errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | ').slice(0, 400));
await g.browser.close();
finish();
