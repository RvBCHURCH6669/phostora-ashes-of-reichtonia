// After the credits: into the open world, a small task, three journeys, save and load. node tests/browser/open.mjs phone
import { check, finish, open } from './driver.mjs';
const [size = 'phone'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const S = (f) => page.evaluate(`(() => { const G = window.game, w = G.world, h = w?.hero, d = G.director; return (${f})(G, w, h, d); })()`);
const at = (area) => page.waitForFunction((a) => window.game.world?.map.data.id === a && window.game.world.map.data.open && window.game.mode === 'playing' && !window.game.world.scene && !document.querySelector('.curtain.dark, .loading'), area, { timeout: 40000 }).then(() => true, () => false);
// ---- The last page of the story
await page.evaluate(async () => {
  const { plainCharacter } = await import('/src/core/character.ts');
  const c = plainCharacter('fighter', 'reichtonian', 'f');
  c.name = 'Tessa Vale';
  const d = window.game.fresh(c, 'midstad');
  d.checkpoint = 'city';
  d.title.level = 7;
  d.player.coins = 300;
  d.flags = { ...d.flags, side: 'brandaria', siege: 0, survivors: 30 };
  window.game.go(d);
});
await page.waitForFunction(() => window.game.world?.map.data.id === 'midstad' && window.game.mode === 'playing', null, { timeout: 40000 });
await page.evaluate(() => window.game.finale());
const go = page.getByRole('button', { name: 'Continue in the open world' });
await go.waitFor({ timeout: 20000 });
await g.wait(300);
await g.shot('open-0-credits');
await g.press(go);
check('the credits lead into the open world', await at('midstad'));
await g.wait(1500);
await g.shot('open-1-midstad');
let now = await S('(G, w, h) => ({ level: h.level, coins: h.coins, siege: G.flags.siege, open: G.flags.open, foes: w.foes().length, folk: w.actors.filter((a) => a.team === "folk").length })');
check('level and purse come along, and the siege is over', now.level === 7 && now.coins === 300 && now.siege === undefined && now.open === true, JSON.stringify(now));
check('the city is full of people, and no demon is left', now.folk > 20 && now.foes === 0, JSON.stringify(now));
// ---- Fast travel, from the map
const travel = async (area, stone, how) => {
  await page.evaluate(() => { window.game.openMenu('map'); });
  await page.waitForSelector('.mapscreen', { timeout: 9000 });
  await g.wait(300);
  const went = await page.evaluate(([area, stone]) => {
    const G = window.game;
    const page2 = G.chartPage;
    page2.area(area);
    const chart = page2.chart;
    const s = chart.spots().find((q) => q.id === stone) ?? { id: stone, kind: 'stone', x: 0, y: 0, name: stone };
    chart.chosen = s;
    chart.pick(s);
    const b = document.querySelector('.mapinfo .btn.crimson');
    if (!b) return document.querySelector('.mapinfo')?.textContent ?? 'no box';
    b.click();
    return 'ok';
  }, [area, stone]);
  const ok = went === 'ok' && (await at(area));
  check(`travels to ${area}${how}`, ok, went);
  return ok;
};
await page.evaluate(() => { for (const s of ['march/kornau', 'tripolis_street/tripolis', 'the_wall/wall']) { window.game.journal.stones.add(s); window.game.journal.visit(s.split('/')[0]); } });
await travel('march', 'kornau', ' by its stone');
await g.wait(1800);
await g.shot('open-2-valley');
// ---- A task: the priest wants yarrow
await page.evaluate(() => { window.game.view.sky.day = 0.4; Object.defineProperty(window.game.world, 'god', { get: () => true, set() {} }); });
await g.wait(800);
await page.waitForFunction(() => window.game.world.marks.some((m) => m.kind === 'quest'), null, { timeout: 12000 }).catch(() => undefined);
const asks = await S('(G, w) => w.marks.filter((m) => m.kind === "quest").length');
check('people have something to ask', asks >= 5, asks >= 5 ? `${asks} signs` : JSON.stringify(await S('(G, w, h, d) => ({ t: w.time, scene: w.scene, mode: G.mode, fin: d.finished, marks: w.marks, tasks: JSON.parse(G.flags.world).tasks, talk: G.talk.open })')));
const talk = async (pick) => {
  await page.waitForSelector('.talk', { timeout: 9000 });
  for (let i = 0; i < 30 && (await page.locator('.talk').count()); i++) {
    await g.wait(160);
    await page.evaluate(() => { if (window.game.talk.open) window.game.talk.shown = 1e4; });
    await g.wait(90);
    const a = page.locator('.tanswer');
    if (await a.count()) { if (!i || i === 1) await g.shot('open-3-ask'); await g.press(a.nth(pick)); } else if (await page.locator('.tbox .ttext').count()) await g.press(page.locator('.tbox .ttext'));
  }
};
const visit = async (kind) => {
  // Walks up to whoever has this sign, and uses the button
  await page.evaluate((kind) => { const w = window.game.world; const m = w.marks.find((q) => q.kind === kind && q.name === 'White Heads by the Roadside'); w.hero.put(m.x + 0.9, m.y + 0.7); }, kind);
  await page.waitForFunction(() => window.game.world.use?.label === 'use.talk', null, { timeout: 9000 });
  if (size === 'desktop') await page.keyboard.press('KeyE');
  else await g.press(page.locator('.tbtn[data-id=interact]'));
};
await visit('quest');
await talk(0);
await g.wait(500);
check('the task is taken', (await S('(G) => JSON.parse(G.flags.world).tasks.yarrow?.s')) === 'on');
for (let i = 0; i < 24 && (await S('(G) => JSON.parse(G.flags.world).tasks.yarrow?.s')) === 'on'; i++) {
  await page.evaluate(() => { const w = window.game.world; const it = w.items[0]; if (it) w.hero.put(it.x, it.y); });
  await g.wait(260);
}
check('the herbs are picked', (await S('(G) => JSON.parse(G.flags.world).tasks.yarrow?.s')) === 'found', JSON.stringify(await S('(G, w, h) => ({ have: h.pack.count("yarrow"), items: w.items.length })')));
await visit('questEnd');
const purse = await S('(G, w, h) => h.coins');
await talk(0);
await g.wait(600);
await g.shot('open-4-paid');
check('and paid for', (await S('(G, w, h) => h.coins')) > purse && (await S('(G) => JSON.parse(G.flags.world).tasks.yarrow?.s')) === 'done');
// ---- Night: people go to bed
await page.evaluate(() => { const w = window.game.world; window.lit = w.actors.filter((a) => a.team === 'folk' && /folk_|legionary/.test(a.kind)).length; window.night = setInterval(() => { window.game.view.sky.day = 0.95; }, 30); });
await page.waitForFunction(() => { const n = window.game.world.actors.filter((a) => a.team === 'folk' && !a.gone && /^folk_/.test(a.kind)).length; return n < window.lit * 0.6; }, null, { timeout: 25000 }).then(() => check('at night most of them sleep', true), async () => check('at night most of them sleep', false, JSON.stringify(await S('(G, w) => ({ day: w.day, n: w.actors.filter((a) => /^folk_/.test(a.kind)).length, was: window.lit })'))));
await page.evaluate(() => clearInterval(window.night));
await travel('tripolis_street', 'tripolis', ', the city that burned');
await g.wait(900);
await g.shot('open-5-tripolis');
await travel('the_wall', 'wall', ', the old wall');
await g.wait(900);
await g.shot('open-6-wall');
// ---- On foot into the next area
await page.evaluate(() => { const w = window.game.world; w.hero.put(4.2, 53.4); });
await g.wait(400);
await page.evaluate(() => { const w = window.game.world; w.hero.put(1.4, 53.6); });
check('and on foot into the pass', await at('pass'));
await g.wait(700);
// ---- Save, load, and everything is still there
const before = await S('(G, w, h) => ({ area: w.map.data.id, level: h.level, coins: h.coins, x: Math.round(h.x), y: Math.round(h.y), stones: G.journal.stones.size, tasks: Object.keys(JSON.parse(G.flags.world).tasks).length })');
const saved = await page.evaluate(() => window.game.save('1'));
check('it saves', saved === null, String(saved));
await page.reload();
await page.waitForSelector('.title .logo canvas', { timeout: 30000 });
await g.wait(600);
await page.evaluate(() => window.game.go(window.game.saves.read('1')));
await at('pass');
const after = await S('(G, w, h) => ({ area: w.map.data.id, level: h.level, coins: h.coins, x: Math.round(h.x), y: Math.round(h.y), stones: G.journal.stones.size, tasks: Object.keys(JSON.parse(G.flags.world).tasks).length })');
check('and loads the same world', JSON.stringify(after) === JSON.stringify(before), `${JSON.stringify(before)} / ${JSON.stringify(after)}`);
check('"Continue" on the title page leads into the open world', await page.evaluate(() => window.game.saves.read(window.game.saves.latest())?.flags.open === true));
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 400));
await g.browser.close();
finish();
