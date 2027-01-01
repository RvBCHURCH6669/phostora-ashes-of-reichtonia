// The pass: the hounds, the brute, and the gate. node tests/browser/ch7.mjs phone [start|wall] [people] [job] [body]
const from = ['start', 'middle', 'wall'].includes(process.argv[3]) ? process.argv.splice(3, 1)[0] : 'start';
process.argv.splice(3, 0, 'pass', from);
const { check, finish, g, page, S, safe, shot, fast } = await import('./story.mjs');
await safe();
await page.waitForFunction(() => window.game.director.goal, null, { timeout: 15000 });
await page.evaluate(() => {
  // Counts every red lane when it is made: at five times the speed it is gone before anybody can look
  const first = window.game.world;
  const warn = first.warn.bind(first);
  window.lanes = 0;
  first.warn = (q) => { if (q.shape === 'lane') window.lanes++; return warn(q); };
  // Stays with the last wagon, as the goal asks
  window.guide = setInterval(() => {
    const G = window.game;
    const w = G.world;
    if (!w || w.map.data.id !== 'pass') return;
    const wagons = w.actors.filter((a) => a.kind === 'wagon' && !a.gone);
    const last = wagons.at(-1);
    window.wish.to = last ? { x: last.x + 2.4, y: last.y + 1 } : { x: 28, y: 15.2 };
    window.wish.fight = !!last;
  }, 100);
});
check('the column and its bar are there', await S('(G, w, h, d) => w.actors.filter((a) => a.kind === "wagon").length === 2 && d.gauges[0].id === "column"'));
check('the bar is on the screen', await page.locator('.gauges').isVisible());
await g.wait(1500);
await shot('start');
await fast(5);
const seen = new Set();
let last = '';
let lane = false;
let brute = false;
for (let i = 0; i < 400; i++) {
  const now = await S('(G, w, h, d) => ({ goal: d.goal, area: w.map.data.id, place: d.place, lanes: w.warnings.filter((v) => v.shape === "lane").length, brute: w.actors.some((a) => a.kind === "pit_brute" && a.alive), film: document.body.classList.contains("filming"), near: w.foes().filter((a) => a.gap(h.x, h.y) < 7).length })');
  if (now.area !== 'pass') break;
  if (now.lanes > 1 && !lane) { lane = true; await fast(1); await shot('hounds'); await fast(5); }
  if (now.brute && !brute) { brute = true; await fast(1); await g.wait(700); await shot('brute'); await fast(5); }
  if (from === 'start' && brute && now.place === 'middle' && i > 20) { await g.wait(1500); break; }
  if (now.place !== last) { last = now.place; seen.add(last); await shot(`at-${last}`); }
  if (now.film && !seen.has('film')) { seen.add('film'); await fast(1); await g.wait(900); await shot('gate'); await g.wait(2200); await shot('shut'); }
  await g.wait(250);
}
if (from === 'start') {
  check('hounds come down red lanes', lane || (await page.evaluate(() => window.lanes)) > 1);
  check('a brute breaks the barricade', brute);
  check('a checkpoint halfway', seen.has('middle'), [...seen].join(' '));
} else await page.waitForFunction(() => window.game.world?.map.data.id === 'the_wall', null, { timeout: 40000 }).then(() => check('through the gate', true), () => check('through the gate', false));
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
