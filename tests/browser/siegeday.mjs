// One day of the siege: everybody who has something to say, and everything there is to buy.
// node tests/browser/siegeday.mjs phone|desktop 1|10|20|50 [pad]
import { check, finish, open } from './driver.mjs';
const [size = 'phone', day = '1', how = ''] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const S = (f, a) => page.evaluate(f, a);
if (how === 'pad') await S(() => {
  window.pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad, null, null, null], configurable: true });
});
const hit = async (b) => {
  for (const on of [true, false]) {
    await S(([b, on]) => { window.pad.buttons[b].pressed = on; window.pad.buttons[b].value = on ? 1 : 0; }, [b, on]);
    await g.wait(110);
  }
};
const night = { 1: 0, 10: 1, 20: 10, 50: 50 }[day];
const area = day === '50' ? 'midstad_hall' : 'midstad';
await S((id) => window.game.debugMenu.host.goTo(id), `${area}/${night}/day${day}`);
await page.waitForFunction((d) => window.game.mode === 'playing' && window.game.director?.place === d, `day${day}`, { timeout: 50000 });
const said = [];
const talk = async (pick = 0) => {
  for (let n = 0; n < 60; n++) {
    const s = await S(() => { const el = document.querySelector('.talk'); if (el) window.game.talk.shown = 1e4; return { t: el ? `${el.querySelector('.tname').textContent}: ${window.game.talk.full}` : '', scene: window.game.world?.scene, mode: window.game.mode }; });
    if (s.t) {
      if (s.t !== said.at(-1)) said.push(s.t);
      const a = page.locator('.tanswer');
      const c = await a.count();
      if (c) await g.press(a.nth(Math.min(pick, c - 1)));
      else await page.locator('.tbox .ttext').click({ timeout: 700, force: true }).catch(() => {});
    } else if (!s.scene) return;
    await g.wait(s.t ? 90 : 250);
  }
};
for (let i = 0; i < 30 && !(await S(() => window.game.world.uses.some((u) => u.label.startsWith('use.shop')))); i++) { await g.wait(400); await talk(); }
await talk();
await g.wait(600);
const uses = await S(() => window.game.world.uses.map((u) => ({ label: u.label, x: u.x, y: u.y })));
const shops = uses.filter((u) => u.label.startsWith('use.shop'));
check('traders are there', shops.length === (day === '50' ? 2 : 4), shops.map((u) => u.label).join());
const stand = async (u) => {
  await S(({ x, y, r }) => { const w = window.game.world, h = w.hero; for (const [dx, dy] of [[0, 1.1], [1.1, 0], [-1.1, 0], [0, -1.1]]) { const p = { x: x + dx, y: y + dy, z: 0 }; if (w.map.blocks(p.x, p.y)) continue; h.put(p.x, p.y); h.z = 0; break; } void r; }, u);
  await g.wait(450);
};
const press = async () => {
  if (how === 'pad') await hit(await S(() => ({ KeyF: 2 })[''] ?? 0));
  else if (size === 'desktop') await page.keyboard.press('KeyE');
  else await g.press(page.locator('.tbtn[data-id=interact]'));
  await g.wait(450);
};
await g.shot(`day${day}-start`);
// ---- The shops
await S(() => { window.game.world.hero.coins = 900; window.game.world.hero.hp = 60; });
for (const u of shops) {
  const kind = u.label.split('.').pop();
  await stand(u);
  await press();
  const open = await page.locator('.shop').count();
  check(`${kind} opens`, open === 1);
  if (!open) continue;
  await g.shot(`day${day}-${kind}${how}`);
  const before = await S(() => ({ c: window.game.world.hero.coins, hp: window.game.world.hero.hp, p: window.game.world.hero.potions }));
  if (kind === 'seer') {
    await (how === 'pad' ? hit(0) : size === 'desktop' ? page.keyboard.press('Enter') : g.press(page.locator('.shop [data-key=drink]')));
    await g.wait(200);
    check('scores can be spread again', (await page.locator('.shop .points').count()) === 1);
    await g.shot(`day${day}-seer2${how}`);
    await g.press(page.locator('.shop [data-key="str-"]').or(page.locator('.shop [data-key="dex-"]')).and(page.locator(':enabled')).first());
    await g.press(page.locator('.shop [data-key="con+"]').or(page.locator('.shop [data-key="wis+"]')).and(page.locator(':enabled')).first()).catch(() => {});
    await g.press(page.locator('.shop [data-key=done]'));
  } else {
    if (how === 'pad') await hit(0);
    else if (size === 'desktop') await page.keyboard.press('Enter');
    else await g.press(page.locator('.shop .ware button:enabled').first());
    await g.wait(200);
    const after = await S(() => ({ c: window.game.world.hero.coins, hp: window.game.world.hero.hp }));
    check(`${kind} sells`, after.c < before.c || after.hp > before.hp, JSON.stringify([before, after]));
    if (how === 'pad') await hit(1);
    else if (size === 'desktop') await page.keyboard.press('Escape');
    else await g.press(page.locator('.shop [data-key=leave]'));
  }
  await g.wait(300);
  check(`${kind} closes, and the game goes on`, (await page.locator('.shop').count()) === 0 && (await S(() => window.game.mode === 'playing')));
}
// ---- Everybody else
if (how !== 'pad') {
  let n = 0;
  for (const u of uses.filter((u) => /talk|sit|look|names/.test(u.label))) {
    const had = said.length;
    await stand(u);
    await S((u) => { const w = window.game.world; w.uses.find((q) => q.label === u.label && Math.hypot(q.x - u.x, q.y - u.y) < 0.6)?.act(); }, u);
    await g.wait(700);
    if (/sit|look|names/.test(u.label)) { await g.wait(2300); await g.shot(`day${day}-${u.label.slice(4)}`); }
    await talk(n++ % 2);
    check(`${u.label} ${u.x.toFixed(0)},${u.y.toFixed(0)}`, said.length > had, said[had]?.slice(0, 80));
  }
  await g.shot(`day${day}-end`);
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 500));
await g.browser.close();
finish();
