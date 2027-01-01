// Houses: in and out, rescue, saving and falling inside, fifty in a row. node tests/browser/houses.mjs desktop rescue|safe|fifty [pad]
import { check, finish, open } from './driver.mjs';
const [size = 'desktop', part = 'rescue', how = ''] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const pad = how === 'pad';
if (pad) await page.evaluate(() => {
  window.pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad, null, null, null], configurable: true });
});
/** Presses whatever means "use" on this device, for so long. */
const use = async (ms = 90) => {
  if (pad) { await page.evaluate(() => { const k = window.pad.buttons[0]; k.pressed = true; k.value = 1; }); await g.wait(ms); await page.evaluate(() => { const k = window.pad.buttons[0]; k.pressed = false; k.value = 0; }); }
  else if (size === 'phone') { const b = await page.evaluate(() => { const r = window.game.hud.touch.buttonElement('interact').getBoundingClientRect(); const G = window.game; return { x: r.x, y: r.y, width: r.width, height: r.height, device: G.input.device, use: G.world.use?.label, active: G.touch.active, film: document.body.className, top: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.className }; }); if (b.width < 10 || process.env.TALK) console.log('     button', JSON.stringify(b)); await g.finger(3, b.x + b.width / 2, b.y + b.height / 2); await g.wait(ms); await g.lift(3); }
  else { await page.keyboard.down('KeyE'); await g.wait(ms); await page.keyboard.up('KeyE'); }
};
const S = (f, a) => page.evaluate(`(${f})(window.game, window.game.world, window.game.world?.hero, ${JSON.stringify(a ?? null)})`);
const go = async (name) => { await page.evaluate((x) => void window.game.debugMenu.host.goTo(x), name); await page.waitForFunction((x) => window.game.mode === 'playing' && window.game.world?.map.data.id === x, name.split('/')[0] === 'open' ? 'midstad' : name.split('/')[0], { timeout: 90000 }); };
const inside = async () => { const ok = await page.waitForFunction(() => window.game.outside && !window.game.crossing, null, { timeout: 5000 }).then(() => true, () => false); if (ok) return; const b = await page.evaluate(() => { const G = window.game, w = G.world, h = w.hero, r = G.hud.touch?.buttonElement('interact')?.getBoundingClientRect(); return { mode: G.mode, scene: w.scene, crossing: G.crossing, use: w.usable?.label, doors: w.doors.map((d) => Math.round(Math.hypot(d.x - h.x, d.y - h.y) * 10) / 10), uses: w.uses.map((u) => [u.label, Math.round(Math.hypot(u.x - h.x, u.y - h.y) * 10) / 10]), button: r && [r.x, r.y, r.width], at: [h.x, h.y], alive: h.alive, menu: document.querySelector('.screen')?.className }; }); await g.shot('stuck'); throw new Error(`not inside: ${JSON.stringify(b)}`); };
const outside = () => page.waitForFunction(() => window.game.world && !window.game.outside && !window.game.crossing, null, { timeout: 15000 });
/** Stands in front of a door, as if one had walked there. */
const before = (i) => S('(G, w, h, i) => { const d = G.households.doors[i]; h.put(d.x, d.y + 0.5); w.scene = false; return { x: d.x, y: d.y, id: d.id }; }', i);

if (part === 'rescue' || part === 'safe') {
  await go('tripolis_street');
  await g.wait(600);
  // The opening talk is not what this is about
  await S('(G, w) => { G.director.talking = false; G.hud.talk?.close?.(); G.director.script = (function* () { while (true) yield; })(); G.director.extras.length = 0; w.scene = false; for (const a of w.foes()) w.kill(a); G.god = w.god = true; document.querySelectorAll(".talkbox").forEach((e) => e.remove()); G.curtain.black(null); G.curtain.film(false); G.view.film = false; G.touch.setActive(true); }');
  const all = await S('(G) => G.households.doors.map((d) => ({ id: d.id, n: G.households.of(d).inmates.length, hides: G.households.of(d).inmates.some((m) => m.hides), foes: G.households.of(d).foes.length, burning: d.burning }))');
  check('the street has houses one can go into', all.length > 5, `${all.length}, ${all.filter((d) => d.n).length} with people`);
  if (part === 'rescue') {
    let done = 0;
    for (const [i, d] of all.entries()) {
      if (!d.n || done >= 3) continue;
      await before(i);
      await g.wait(500);
      const label = await page.evaluate(() => document.querySelector('#ui')?.innerText.includes('Go in') || window.game.hud.touch.buttonElement('interact').getBoundingClientRect().width > 20);
      if (!done) { check('the door offers to go in', label); await g.shot(`door${how}`); }
      const was = await S('(G, w) => ({ r: Number(G.flags.rescued ?? 0), crew: w.crew().length })');
      await use();
      await inside();
      await g.wait(500);
      const at = await S('(G, w, h) => ({ people: w.actors.filter((a) => a.team === "folk").length, crew: w.crew().length, up: Math.abs(h.angle + Math.PI / 2) < 0.2 })');
      if (!done) await g.shot(`inside${how}`);
      check(`house ${i}: somebody is there, and whoever comes along is inside too`, at.people === d.n && at.crew === was.crew && (at.up || d.foes > 0 || (size === 'desktop' && !pad)), JSON.stringify(at));
      // Demons first, then the people
      await S('(G, w, h) => { for (const a of w.foes()) w.kill(a); const u = w.uses.find((q) => q.on); h.put(u.x, u.y + 0.9); }');
      await g.wait(400);
      await use(d.hides ? 1700 : 120);
      await g.wait(300);
      check(`house ${i}: they come along`, (await S('(G) => G.outside.saved.length')) === d.n);
      if (!done) { await g.wait(900); await g.shot(`found${how}`); }
      await S('(G, w, h) => h.put(G.outside.home.sill.x, G.outside.home.sill.y - 0.3)');
      await g.wait(300);
      await use();
      await outside();
      await g.wait(200);
      const now = await S('(G, w, h) => ({ r: Number(G.flags.rescued ?? 0), crew: w.crew().length, homes: G.flags.homes, tally: G.director.tally[0]?.n })');
      check(`house ${i}: they count once they are out`, now.r === was.r + d.n && now.tally === now.r && now.crew === was.crew, JSON.stringify(now));
      if (!done) await g.shot(`out${how}`);
      await before(i);
      await g.wait(500);
      await use();
      await inside();
      check(`house ${i}: nobody is there a second time`, (await S('(G, w) => w.actors.filter((a) => a.team === "folk").length')) === 0);
      await S('(G) => G.goOut()');
      await outside();
      done++;
    }
    check('people could be saved', done > 0, `${done} houses`);
  } else {
    await before(1);
    await g.wait(400);
    await use();
    await inside();
    const s = await S('(G) => { const a = G.snapshot("start"); const d = G.outside.home.door; return { area: a.area, near: Math.hypot(a.player.x - d.x, a.player.y - d.y), same: G.reach("somewhere") === G.checkpoint }; }');
    check('a save made inside stands in front of the door, and nothing saves itself', s.area === 'tripolis_street' && s.near < 1 && s.same, JSON.stringify(s));
    await S('(G, w) => { w.god = false; w.kill(w.hero); }');
    await page.waitForFunction(() => window.game.mode === 'fallen', null, { timeout: 20000 });
    await g.wait(900);
    await g.shot(`fallen${how}`);
    await g.press(page.locator('.fallen button, .dead button').first().or(page.getByRole('button', { name: /again|up/i }).first()).first());
    await outside();
    await g.wait(500);
    const u = await S('(G, w, h) => { const d = G.households.doors[1]; return { mode: G.mode, alive: h.alive, hp: h.hp / h.maxHp, near: Math.hypot(h.x - d.x, h.y - d.y) }; }');
    check('whoever falls inside gets up in front of the door', u.mode === 'playing' && u.alive && u.hp > 0.5 && u.near < 1.5, JSON.stringify(u));
    // Somebody leaves for the title from inside a house
    await before(2);
    await g.wait(600);
    await use();
    await inside();
    await S('(G) => G.toTitle()');
    await page.waitForSelector('.title .logo canvas', { timeout: 60000 });
    check('the way to the title from inside a house', await S('(G) => !G.outside && !document.body.classList.contains("indoors") && !G.world'));
  }
} else {
  await page.evaluate(() => { const k = 'phostora-ashes.settings'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) ?? '{}'), quality: 'low' })); });
  await page.reload();
  await g.again();
  await go('athanor');
  await g.wait(1500);
  const n = await S('(G) => G.households.doors.length');
  await S('(G, w, h) => { const d = G.households.doors[0]; w.scene = false; h.put(d.x, d.y + 0.5); }');
  await g.wait(1500);
  /** What is really in use after the rubbish was taken out. `performance.memory` is rounded and hours old, so it is no good for this. */
const heap = async () => { await g.cdp.send('HeapProfiler.collectGarbage'); return Math.round((await g.cdp.send('Runtime.getHeapUsage')).usedSize / 1e6); };
  const kids = () => S('(G) => { const s = G.stage; return ["ground", "decals", "sorted", "glow", "lights", "above"].map((k) => s[k].children.length); }');
  const stand = async () => { await S('(G, w, h) => { const d = G.households.doors[0]; h.put(d.x, d.y + 0.5); }'); await g.wait(1500); };
  const first = await heap();
  let sprites = [];
  let after = 0;
  const plans = {};
  const rates = [];
  for (let i = 0; i < 50; i++) {
    const r = await page.evaluate(async (i) => {
      const G = window.game;
      const d = G.households.doors[(i * 7) % G.households.doors.length];
      G.world.scene = false;
      G.world.hero.put(d.x, d.y + 0.5);
      await G.goIn(d);
      if (!G.outside) return { bad: `not in ${d.id} ${G.mode}` };
      const w = G.world;
      // Pushes around in the room, and looks whether somebody gets stuck in anything
      const t0 = performance.now();
      let frames = 0;
      while (performance.now() - t0 < 260) { frames++; await new Promise(requestAnimationFrame); }
      const plan = G.outside.home.plan;
      const fps = (frames * 1000) / (performance.now() - t0);
      G.goOut();
      while (G.outside || G.crossing) await new Promise(requestAnimationFrame);
      const h = G.world.hero;
      return { plan, fps, off: Math.hypot(h.x - d.x, h.y - d.y) };
    }, i);
    if (r.bad || r.off > 1.6) check(`house ${i}`, false, JSON.stringify(r));
    plans[r.plan] = (plans[r.plan] ?? 0) + 1;
    rates.push(r.fps);
    if (i % 10 === 9) { await stand(); const k = await kids(); if (i === 9) after = await heap(); if (i === 39) sprites = k; console.log(`     after ${i + 1}: ${k}  ${(await heap()).toFixed(0)} MB`); }
  }
  const last = await heap();
  await S('(G, w, h) => { const d = G.households.doors[0]; h.put(d.x, d.y + 0.5); }');
  await g.wait(1500);
  const now = await kids();
  rates.sort((a, b) => a - b);
  check('fifty houses in a row', Object.values(plans).reduce((a, b) => a + b, 0) === 50, JSON.stringify(plans));
  check('nothing is left behind on the stage', sprites.every((k, i) => now[i] - k < 90), `${sprites} -> ${now}`);
  check('the memory does not grow', last - after < 30, `${first.toFixed(0)} MB, after ten ${after.toFixed(0)}, after fifty ${last.toFixed(0)}`);
  console.log(`frames a second inside on Low: middle ${rates[25].toFixed(0)}, slowest ${rates[2].toFixed(0)}, ${n} doors in the city`);
}
check('no errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | ').slice(0, 400));
await g.browser.close();
finish();
