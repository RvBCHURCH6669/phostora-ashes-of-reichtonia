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
  await page.evaluate(() => { window.guide = setInterval(() => { const h = window.game.world?.hero; if (h) window.wish.to = /inland|last/.test(window.game.director.goal) ? (h.y > 20 ? { x: 30, y: 19 } : h.x > 25 ? { x: 24, y: 14.8 } : { x: 5, y: 11.4 }) : { x: 30, y: 24.6 }; }, 100); });
  let gathered = false;
  // Written down in the game itself: at this speed a look from outside can miss it
  await page.evaluate(() => { window.seen = { goals: new Set(), most: 0 }; setInterval(() => { const d = window.game.director; if (/Gather/.test(d?.goal ?? '')) window.seen.most = Math.max(window.seen.most, d.tally[0]?.n ?? 0); }, 20); });
  let left = null;
  for (let i = 0; i < 90 && (await S('(G, w) => w.map.data.id')) === 'cove'; i++) {
    if (await page.locator('.talk').count()) await talk(0);
    if (!gathered && (await S('(G, w, h, d) => /Gather/.test(d.goal) && d.tally[0]?.n >= 6'))) { gathered = true; await fast(1); await shot('gather'); await fast(5); }
    left = (await S('(G, w, h, d) => d.flags.ashore ? { ashore: d.flags.ashore, inland: d.flags.inland, carried: d.flags.carried ?? 0 } : null')) ?? left;
    await g.wait(300);
  }
  await next('march');
  left = await S('(G, w, h, d) => ({ ashore: d.flags.ashore, inland: d.flags.inland, carried: d.flags.carried ?? 0 })');
  const most = await page.evaluate(() => window.seen.most);
  check('everybody gathers first', most >= 6, `${most} at the meeting place`);
  check('every friend reaches the next area on their own feet', left.ashore >= 10 && left.inland === left.ashore && left.carried === 0, JSON.stringify(left));
} else {
  await talk(0);
  await g.wait(900);
  await shot('road');
  check('the hunt has a bar, and the villages a sign', (await page.locator('.gauges').isVisible()) && (await S('(G, w) => w.marks.filter((m) => m.kind === "village").length')) >= 7);
  // The first village: a door that somebody is scratching at
  const door = await page.evaluate(async () => { const { doorstep } = await import('/src/world/village.ts'); return doorstep(window.game.world.map.data, 'erlen_door'); });
  await page.evaluate((d) => { window.game.world.hero.put(d.x + 1, d.y + 3.6); window.wish.to = { x: d.x, y: d.y + 1 }; }, door);
  await fast(4);
  await page.waitForFunction(() => window.game.world.marks.some((m) => m.kind === 'rescue'), null, { timeout: 9000 });
  check('it says what to do', (await S('(G, w, h, d) => d.goal')) === 'Survivors inside: help them');
  await page.waitForFunction((d) => window.game.world.use?.label === 'use.rescue' && !window.game.world.foes().some((a) => a.alive && a.gap(d.x, d.y) < 14), door, { timeout: 30000 });
  await fast(1);
  await g.wait(300);
  await shot('door');
  check('the prompt names the right button', /^(Tap|Press).*to enter and help$/s.test((await page.locator('.prompt').innerText()).trim()) && (await page.locator('.prompt').isVisible()), await page.locator('.prompt').innerText());
  // From a few steps away: the sign over the door, and the arrow
  await page.evaluate((d) => { window.wish.to = null; window.game.world.hero.put(d.x + 5, d.y + 5); }, door);
  await g.wait(900);
  await shot('sign');
  await page.evaluate((d) => { window.game.world.hero.put(d.x, d.y + 1.4); }, door);
  await g.wait(300);
  if (size === 'desktop') await page.keyboard.press('KeyE');
  else await g.press(page.locator('.tbtn[data-id=interact]'));
  await talk(0);
  await g.wait(700);
  await shot('joined');
  const won = await page.locator('.levelup').textContent();
  check('and it says what that cost', /\+5 survivors/.test(won) && /hunt is \d+% closer|join the column/.test(won), won);
  check('five people join the column', (await S('(G, w, h, d) => d.flags.survivors')) === 5);
  check('and its sign is gone', await page.evaluate((d) => !window.game.world.marks.some((m) => Math.hypot(m.x - d.x, m.y - d.y) < 2), door));
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
