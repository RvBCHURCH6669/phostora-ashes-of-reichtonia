// The way home: the ship, the cove at night, the march. node tests/browser/ch6.mjs phone the_crossing|cove|march [people] [job] [body]
const area = ['the_crossing', 'cove', 'march'].includes(process.argv[3]) ? process.argv.splice(3, 1)[0] : 'the_crossing';
process.argv.splice(3, 0, area, 'start');
const { check, finish, g, page, S, safe, said, shot, talk, fast, size } = await import('./story.mjs');
const next = (id) => page.waitForFunction((id) => window.game.world?.map.data.id === id, id, { timeout: 40000 }).then(() => check(`on to ${id}`, true), () => check(`on to ${id}`, false));
await safe();
if (area === 'the_crossing') {
  await page.waitForFunction(() => window.game.director.goal && !window.game.world.scene, null, { timeout: 25000 });
  await shot('deck');
  check('a green flag at the mast, and people who can be spoken to', await S('(G, w) => w.uses.length >= 4'));
  await page.evaluate(() => { const h = window.game.world.hero; window.wish.to = { x: h.riding.ship.x + 18.6, y: h.riding.ship.y - 1.9 }; });
  await talk(0);
  check('Ewan speaks of the harbour', said.some((x) => /We won't sail into our own harbour/.test(x)));
  await next('cove');
} else if (area === 'cove') {
  await fast(3);
  await talk(0);
  await page.waitForFunction(() => window.game.world.foes().some((a) => a.alert), null, { timeout: 40000 });
  await fast(1);
  await g.wait(1200);
  await shot('beach');
  check('Highlanders fight on the beach', await S('(G, w) => w.actors.filter((a) => a.kind.startsWith("highlander") && a.team === "hero").length >= 5'));
  await fast(5);
  await page.evaluate(() => { window.guide = setInterval(() => { const h = window.game.world?.hero; if (h) window.wish.to = window.game.director.goal.includes('inland') ? (h.y > 20 ? { x: 30, y: 19 } : h.x > 25 ? { x: 24, y: 14.8 } : { x: 5, y: 11.4 }) : { x: 30, y: 24.6 }; }, 100); });
  for (let i = 0; i < 90 && (await S('(G, w) => w.map.data.id')) === 'cove'; i++) { if (await page.locator('.talk').count()) await talk(0); await g.wait(400); }
  await next('march');
} else {
  await talk(0);
  await g.wait(900);
  await shot('road');
  check('the hunt has a bar, and five villages a sign', (await page.locator('.gauges').isVisible()) && (await S('(G, w) => w.marks.filter((m) => m.kind === "village").length === 5')));
  // The first village: a door that somebody is scratching at
  await page.evaluate(() => { const w = window.game.world; w.hero.put(156, 17.6); });
  await fast(4);
  await page.evaluate(() => { window.wish.to = { x: 155, y: 15.4 }; });
  await page.waitForFunction(() => window.game.world.use?.label === 'use.door' && !window.game.world.foes().some((a) => a.alert && a.alive && a.gap(155, 15) < 9), null, { timeout: 30000 });
  await fast(1);
  await g.wait(300);
  await shot('door');
  if (size === 'desktop') { await page.keyboard.down('KeyF'); await g.wait(1800); await page.keyboard.up('KeyF'); }
  else await page.evaluate(() => { const { input } = window.game; const old = input.sample.bind(input); input.sample = () => ({ ...old(), held: true }); });
  await talk(0);
  await g.wait(700);
  await shot('joined');
  check('five people join the column', (await S('(G, w, h, d) => d.flags.survivors')) === 5);
  check('and the game is saved', (await S('(G, w, h, d) => !w.marks.some((m) => Math.hypot(m.x - 159, m.y - 17.4) < 1)')));
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
