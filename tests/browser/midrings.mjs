// Midstad, ring by ring: what stands behind a wall or a shut gate cannot be seen, the flags stand on their towers, and nothing
// looks modern. Takes pictures of every ring and of the way up to the palace. node tests/browser/midrings.mjs phone|desktop
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'desktop';
const g = await open(size);
const { page } = g;
const load = async (night, place) => {
  await page.evaluate(([night, place]) => {
    const c = window.plain('fighter', 'brandari', 'f');
    c.name = 'Tessa Vale';
    const d = window.game.fresh(c, 'midstad');
    d.checkpoint = place;
    d.flags = { ...d.flags, side: 'brandaria', ewan: true, day: 0.45, ...(night ? { siege: night } : {}) };
    d.title.level = 5;
    window.game.go(d);
  }, [night, place]);
  await page.waitForFunction(() => window.game.mode === 'playing' && !document.querySelector('.dark.on'), null, { timeout: 60000 });
  await page.evaluate(() => { const w = window.game.world; w.god = true; window.game.view.sky.set?.(0.45, 1); });
  await g.wait(1200);
};
const at = async (x, y, z = 0, wait = 700) => {
  await page.evaluate(([x, y, z]) => { const h = window.game.world.hero; h.put(x, y); h.z = z; h.angle = Math.PI / 2; }, [x, y, z]);
  await g.wait(wait);
};
await load(0, 'city');
await page.evaluate(() => { window.game.hud.el.style.opacity = '0'; });
// ---- Every ring by day
for (const [name, deg, r] of [['outer-south', 78, 91], ['outer-west', 176, 91], ['outer-north', 292, 91], ['old-south', 72, 62], ['old-west', 190, 62], ['old-north', 285, 62], ['inner-west', 200, 41], ['inner-east', 340, 41], ['inner-river', 60, 41]]) {
  await at(120 + Math.cos((deg * Math.PI) / 180) * r, 120 + Math.sin((deg * Math.PI) / 180) * r);
  await g.shot(`ring-${name}`);
}
for (const [i, [x, y]] of [[120, 156], [120, 146], [120, 138.6], [120, 128]].entries()) { await at(x, y); await g.shot(`palace-${i}`); }
const flags = await page.evaluate(() => { const sc = window.game.view.scenery; return { n: sc.poles.length, wrong: sc.poles.filter((p) => p.y < p.z - 80 && !sc.map.data.objects.some((o) => (o.type === 'tower' || o.type === 'building') && Math.abs(o.y * 12 + 1 - p.z) < 1.6)).length }; });
check('flags on the towers stand in front of their tower', flags.n >= 20 && flags.wrong === 0, JSON.stringify(flags));
// ---- Behind every gate of every wall: with the gate shut the hero is nowhere to be seen
const gates = await page.evaluate(() => window.game.world.map.fort.walls.flatMap((w) => w.gates.map((a) => [w.id, a, w.from, w.to])));
check('nine gates in four walls', gates.length === 9, String(gates.length));
/** How deep in the picture somebody at this place is drawn. */
const seen = (x, y) => page.evaluate(([x, y]) => window.game.view.scenery.depth(x, y, 0), [x, y]);
let bad = [];
for (const [wall, deg, from, to] of gates) {
  const a = (deg * Math.PI) / 180;
  const south = Math.sin(a) >= 0;
  // Behind the gate means: on the side the picture does not show
  const r = south ? from - 0.9 : to + 0.9;
  const [x, y] = [120 + Math.cos(a) * r, 120 + Math.sin(a) * r];
  await page.evaluate(([w, d]) => window.game.view.scenery.doors(`${w}:${d}`, true), [wall, deg]);
  await page.evaluate(([x, y]) => { const G = window.game; const h = G.world.hero; h.put(x, y); h.z = 0; for (const o of G.world.actors) if (o !== h && Math.hypot(o.x - x, o.y - y) < 14) o.gone = true; }, [x, y]);
  await g.wait(450);
  await g.shot(`gate-${wall}-${deg}`);
  const inside = await seen(120 + Math.cos(a) * ((from + to) / 2), 120 + Math.sin(a) * ((from + to) / 2));
  const own = (120 + Math.sin(a) * ((from + to) / 2)) * 12;
  if (!(inside < own - 1)) bad.push(`${wall}:${deg} passage ${inside.toFixed(0)} not behind ${own.toFixed(0)}`);
  await page.evaluate(([w, d]) => window.game.view.scenery.doors(`${w}:${d}`, false), [wall, deg]);
}
check('whoever walks through a gate is behind the wall above it', !bad.length, bad.join(' | '));
check('no wall turns to glass any more', await page.evaluate(() => window.game.view.scenery.bodies.every((b) => b.s.alpha === 1 && !window.game.view.scenery.standing.some((t) => t.s === b.s))));
// ---- The lost ring on day 20
await load(10, 'day20');
await at(120, 190.4, 0, 900);
await g.shot('lost-gate');
await page.evaluate(() => { window.game.hud.el.style.opacity = '1'; const G = window.game; G.explored.reveal(120, 170, 70); });
await g.wait(400);
await g.shot('lost-hud');
await page.evaluate(() => window.game.openMenu('map'));
await g.wait(900);
await g.shot('lost-map');
await page.evaluate(() => window.game.resume());
const lost = await page.evaluate(() => ({ shut: window.game.world.map.fort.shut.size, taken: window.game.world.taken.length, danger: window.game.world.marks.filter((m) => m.kind === 'danger').length }));
check('the lost ring is shut and marked', lost.shut === 3 && lost.taken === 1 && lost.danger === 3, JSON.stringify(lost));
await page.evaluate(() => { const w = window.game.world; w.uses.find((u) => u.on?.kind === 'mid_sergeant').act(); });
await page.waitForSelector('.talk', { timeout: 6000 });
for (let i = 0; i < 9 && !(await page.locator('.tanswer').count()); i++) { await page.evaluate(() => window.game.talk.advance()); await g.wait(180); }
await page.locator('.tanswer').first().evaluate((e) => e.click());
for (let i = 0; i < 9 && (await page.evaluate(() => window.game.talk.open)); i++) { await page.evaluate(() => window.game.talk.advance()); await g.wait(180); }
await page.waitForFunction(() => window.game.world.foes().length > 4, null, { timeout: 9000 });
await g.wait(1500);
await g.shot('lost-mission');
check('a mission goes out there, and the gate is open for it', await page.evaluate(() => window.game.world.hero.y > 195 && window.game.world.map.fort.shut.size === 2));
await page.evaluate(() => { const w = window.game.world; for (const i of [...w.items]) i.act(); w.items = []; w.hero.put(120, 202); });
await g.wait(300);
await at(120, 194.6, 0, 2600);
check('and comes back, and it is shut again', await page.evaluate(() => window.game.world.hero.y < 192 && window.game.world.map.fort.shut.size === 3 && !window.game.world.foes().length));
// ---- Saved and loaded: still lost
await page.evaluate(() => { const G = window.game; G.go(G.saves.read('auto')); });
await g.wait(500);
await page.waitForFunction(() => window.game.mode === 'playing' && window.game.world.map.fort?.shut.size === 3 && window.game.world.taken.length === 1, null, { timeout: 60000 });
check('a saved game remembers it', await page.evaluate(() => window.game.flags.barley === 2 && window.game.world.taken.length === 1));
check('no console errors', g.errors.length === 0, g.errors.slice(0, 4).join(' | '));
await g.browser.close();
finish();
