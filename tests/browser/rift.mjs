// A demon incursion in the open world, from the news to the chest. node tests/browser/rift.mjs phone
import { check, finish, open } from './driver.mjs';
const [size = 'phone'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const until = (f, a, ms = 30000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const demons = /^(imp|hell_thrall|hellhound|winged_fiend|burning_legion|infernal_hexer|pit_brute)$/;
await page.evaluate(() => window.game.debugMenu.host.goTo('open/march'));
await until(() => window.game.mode === 'playing' && window.game.flags.open && window.game.world?.map.data.id === 'march', null, 60000);
await g.wait(1200);
check('no demons without an incursion', await page.evaluate((r) => !window.game.world.actors.some((a) => new RegExp(r).test(a.kind)), demons.source));
// ---- One breaks out here
const at = await page.evaluate(async () => {
  const G = window.game;
  const { default: rules } = await import('/data/open.json');
  const at = rules.areas.march.rifts[0];
  const save = G.snapshot('stone:march');
  const world = JSON.parse(String(save.flags.world ?? '{}'));
  save.flags = { ...save.flags, world: JSON.stringify({ ...world, days: 5, nextRift: 99, rift: { area: 'march', at, until: 99, wave: 0 } }) };
  delete save.player.x; delete save.player.y;
  G.go(save);
  return at;
});
await until(() => window.game.mode === 'playing' && window.game.world?.marks.some((m) => m.kind === 'danger'), null, 60000);
check('it is marked as a danger on the map', await page.evaluate(() => window.game.world.marks.some((m) => m.kind === 'danger')));
await g.wait(600);
// The great map says so as well
await page.evaluate(() => window.game.openMenu('map'));
await g.wait(900);
await g.shot('rift-map');
await page.evaluate(() => window.game.resume());
await page.evaluate(([x, y]) => { const w = window.game.world; w.hero.untouchable = true; w.hero.put(x + 5, y + 6); }, at);
check('they come when somebody comes near', await until((r) => window.game.world.foes().filter((a) => new RegExp(r).test(a.kind)).length > 6, demons.source));
await g.wait(700);
await g.shot('rift-fight');
const level = await page.evaluate(() => { const w = window.game.world; return [w.hero.level, w.foes()[0].level]; });
check('stronger than the hero', level[1] > level[0], level.join(' and '));
// Even right beside a village, where weapons stay in their sheaths, the hero can fight now
check('and the hero may draw a weapon', await page.evaluate(([x, y]) => { const w = window.game.world; const v = w.map.data.villages; w.hero.put(x - 3, y + 6); return v.length > 0; }, at) && (await g.wait(300), await page.evaluate(() => !window.game.world.peace)));
// ---- Four waves
let waves = 0;
for (let i = 0; i < 60; i++) {
  const s = await page.evaluate(() => { const w = window.game.world; const f = w.foes().filter((a) => a.alive); for (const a of f) if (Math.hypot(a.x - w.hero.x, a.y - w.hero.y) < 40) w.kill(a); return { n: f.length, rift: JSON.parse(window.game.flags.world).rift, gauge: window.game.director.gauges.length }; });
  if (s.n) waves++;
  if (!(await page.evaluate(() => window.game.director.gauges.length)) && i > 6 && !(await page.evaluate(() => window.game.world.marks.some((m) => m.kind === 'danger')))) break;
  await g.wait(700);
}
check('after the last wave it is over', !(await page.evaluate(() => window.game.world.marks.some((m) => m.kind === 'danger'))), `${waves} waves`);
await g.wait(900);
const bag = await page.evaluate(() => window.game.world.hero.pack.used);
const spot = await page.evaluate(([x, y]) => { const w = window.game.world; w.hero.put(x, y + 1); return w.uses.some((u) => u.label === 'use.open' && Math.hypot(u.x - x, u.y - y) < 3); }, at);
check('and leaves a chest', spot);
await g.wait(400);
await page.evaluate(() => window.game.world.use?.act());
await g.wait(1500);
// Whatever lies around is picked up by walking over it
for (let i = 0; i < 30; i++) { if (!(await page.evaluate(() => { const w = window.game.world; const d = w.drops.find((q) => q.gear); if (d) w.hero.put(d.x, d.y); return !!d; }))) break; await g.wait(260); }
await g.shot('rift-chest');
const got = await page.evaluate(() => ({ used: window.game.world.hero.pack.used, best: window.game.world.hero.bag.map((id) => id.split('.')[1]).filter(Boolean), closed: 0 }));
await page.evaluate(() => window.game.save('1'));
got.closed = await page.evaluate(() => JSON.parse(window.game.saves.read('1').flags.world).closed);
check('with strong loot', got.used > bag && got.best.some((t) => ['fine', 'masterwork', 'legendary'].includes(t)), JSON.stringify(got));
check('and the world remembers it', got.closed === 1);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
