// The model village, burning and in peace, by day and by night. node tests/browser/village.mjs phone
import { check, finish, open } from './driver.mjs';
const [size = 'phone'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const S = (f) => page.evaluate(`(() => { const G = window.game, w = G.world, h = w?.hero, d = G.director; return (${f})(G, w, h, d); })()`);
for (const peace of [false, true]) {
  await page.evaluate(async (peace) => {
    const { plainCharacter } = await import('/src/core/character.ts');
    const d = window.game.fresh(plainCharacter('fighter', 'reichtonian', 'm'), 'march');
    d.checkpoint = peace ? 'start' : 'kornau';
    d.flags = { ...d.flags, open: peace, begun: true };
    window.game.go(d);
  }, peace);
  await page.waitForFunction((peace) => window.game.world?.map.data.id === 'march' && !!window.game.world.map.data.open === peace && window.game.mode === 'playing', peace, { timeout: 40000 });
  await page.evaluate(() => { const w = window.game.world; Object.defineProperty(w, 'god', { get: () => true, set() {} }); w.hero.put(108, 112); clearInterval(window.sun); window.day = 0.5; window.sun = setInterval(() => { window.game.view.sky.day = window.day; }, 30); });
  await g.wait(1800);
  const name = peace ? 'peace' : 'war';
  await g.shot(`village-${name}-day`);
  const fps = await page.evaluate(() => new Promise((done) => { let n = 0; const t0 = performance.now(); const count = () => { n++; performance.now() - t0 < 4000 ? requestAnimationFrame(count) : done({ frames: (n * 1000) / (performance.now() - t0), game: window.game.loop.fps }); }; requestAnimationFrame(count); }));
  check(`${name}: the game keeps its pace`, fps.game > (size === 'desktop' ? 45 : 27), `${fps.game.toFixed(1)} pictures a second`);
  await page.evaluate(() => { window.day = 0.95; window.game.world.hero.put(108, 112); });
  await g.wait(900);
  await g.shot(`village-${name}-night`);
  const seen = await S('(G, w) => ({ burning: w.map.data.objects.filter((o) => o.type === "building" && Number(o.burn) > 0).length, houses: w.map.data.objects.filter((o) => o.type === "building").length, fire: w.map.data.objects.filter((o) => /blaze|rubble|wreck|smoke/.test(o.type)).length, water: G.nature.level.water, crickets: G.nature.level.crickets })');
  if (peace) check('in peace nothing burns, and every house stands', seen.burning === 0 && seen.fire === 0 && seen.houses > 40, JSON.stringify(seen));
  else check('in the war most of it burns', seen.burning > 20 && seen.fire > 20, JSON.stringify(seen));
  check('the river can be heard', seen.water > 0.2, JSON.stringify(seen));
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
