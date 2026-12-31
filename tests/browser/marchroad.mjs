// The column follows the winding road from the beach to the pass, and nobody is lost on the way. node tests/browser/marchroad.mjs phone
process.argv.splice(3, 0, 'march', 'start');
const { check, finish, g, page, S, safe, shot, talk, fast } = await import('./story.mjs');
await safe();
await talk(0);
await page.evaluate(async () => {
  const { Road } = await import('/src/story/road.ts');
  const w = window.game.world;
  const road = new Road(w.map.data.grow.roads[0].points.map(([x, y]) => ({ x, y })));
  window.log = { off: 0, far: 0, lost: [], arrow: 0, map: 0, gap: 99, s: [] };
  // The hero leads, as a player would who follows the road. Whoever attacks is gone after a moment: this is about the road
  window.lead = setInterval(() => {
    const now = window.game.world;
    if (now !== w) return clearInterval(window.lead);
    const L = window.log;
    const h = w.hero;
    const n = road.near(h);
    window.wish.fight = false;
    window.wish.to = road.at(Math.min(road.length - 1, n.s + 3));
    for (const a of w.foes()) {
      if (!a.seen0) { a.seen0 = w.time; L.gap = Math.min(L.gap, ...w.actors.filter((q) => q.kind === 'wagon').map((q) => Math.hypot(q.x - a.x, q.y - a.y))); }
      if (w.time - a.seen0 > 1.5) w.kill(a);
    }
    const wagons = w.actors.filter((a) => a.kind === 'wagon' && !a.gone);
    for (const a of wagons) L.off = Math.max(L.off, road.near(a).off);
    L.s.push(wagons.length ? Math.round(road.near(wagons[0]).s) : -1);
    const cam = window.game.view;
    const walkers = w.actors.filter((a) => a.alive && !a.gone && a.team === 'hero' && a !== h && /highlander|lucian|citizen/.test(a.kind) && !a.riding);
    const late = walkers.filter((a) => n.s - road.near(a).s > 60 && road.near(a).off > 8);
    if (late.length) L.lost.push(`${late[0].kind} at ${late[0].x.toFixed(0)}, ${late[0].y.toFixed(0)}`);
    window.end = { s: n.s, length: road.length, walkers: walkers.length };
  }, 50);
});
await fast(6);
let last = 0;
for (let i = 0; i < 160 && (await S('(G, w) => w.map.data.id')) === 'march'; i++) {
  if (await page.locator('.talk').count()) await talk(0);
  const s = await page.evaluate(() => window.end?.s ?? 0);
  if (s > last + 90) { last = s; await fast(1); await g.wait(250); await shot(`at${Math.round(s)}`); await fast(6); }
  await g.wait(250);
}
await page.waitForFunction(() => window.game.world?.map.data.id === 'pass', null, { timeout: 30000 }).then(() => check('from the beach to the pass', true), async () => check('from the beach to the pass', false, JSON.stringify(await page.evaluate(() => ({ ...window.end, s: window.game.world.hero.x, y: window.game.world.hero.y })))));
const L = await page.evaluate(() => ({ ...window.log, s: Math.max(...window.log.s), lost: window.log.lost.slice(0, 4), n: window.log.lost.length, ...window.end, at: window.log.s.at(-1) }));
check('the wagons never leave the road', L.off < 1, `${L.off.toFixed(2)} m`);
check('and reach the mountain with everybody', L.at > L.length - 40 && L.n === 0, `${L.at} of ${Math.round(L.length)} m, lost: ${L.lost.join('; ')}`);
check('no demon appears on top of the wagons', L.gap > 7, `${L.gap.toFixed(1)} m`);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
