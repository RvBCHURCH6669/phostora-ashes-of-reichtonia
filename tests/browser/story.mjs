// Plays the story with real presses: talks, walks, fights. node tests/browser/story.mjs phone tripolis_jail [start]
import { check, finish, open } from './driver.mjs';
const [size = 'phone', area = 'tripolis_jail', from = 'start', people = 'reichtonian', job = 'fighter', body = 'm'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
await page.evaluate(async ([area, from, people, job, body]) => {
  const { plainCharacter } = await import('/src/core/character.ts');
  const c = plainCharacter(job, people, body);
  c.name = 'Tessa Vale';
  if (job === 'sorcerer') c.path = 'storm';
  const d = window.game.fresh(c, area);
  d.checkpoint = from;
  window.game.go(d);
}, [area, from, people, job, body]);
await page.waitForFunction((a) => window.game.world?.map.data.id === a && window.game.mode === 'playing', area, { timeout: 40000 });
/** What a player would do: step on at the talk, walk to the goal, hit what is near. */
await page.evaluate(() => {
  const { input } = window.game;
  const old = input.sample.bind(input);
  window.wish = { to: null, fight: true };
  input.sample = () => {
    const i = old();
    const w = window.game.world;
    if (!w || w.scene) return i;
    const h = w.hero;
    const foe = window.wish.fight && !h.unarmed ? w.foes().filter((a) => !a.untouchable && a.gap(h.x, h.y) < 7).sort((a, b) => a.gap(h.x, h.y) - b.gap(h.x, h.y))[0] : null;
    const go = foe ? foe : window.wish.to;
    const d = go ? Math.hypot(go.x - h.x, go.y - h.y) : 0;
    const near = foe && h.weapon.kind === 'melee' ? 1.1 : foe ? 5 : 0.4;
    let a = go ? Math.atan2(go.y - h.y, go.x - h.x) : 0;
    if (go && !w.map.clearPath(h, go)) { w.flow2 ??= null; }
    const move = go && d > near ? { x: Math.cos(a), y: Math.sin(a) * 0.75 } : { x: 0, y: 0 };
    return { ...i, move, aim: foe ? { x: foe.x - h.x, y: (foe.y - h.y) * 0.75 } : i.aim, pressed: new Set([...i.pressed, ...(h.hp < h.maxHp * 0.4 ? ['potion'] : []), ...(foe && d < (h.weapon.kind === 'melee' ? 2.2 : 9) && w.ticks % 9 === 0 ? [h.heavyCooldown <= 0 && h.stamina > 45 ? 'attack2' : 'attack1'] : [])]) };
  };
});
const wish = (to) => page.evaluate((to) => { window.wish.to = to; }, to);
const S = (f) => page.evaluate(`(() => { const G = window.game, w = G.world, h = w?.hero, d = G.director; return (${f})(G, w, h, d); })()`);
let shots = 0;
const shot = (n) => g.shot(`s-${area}-${String(shots++).padStart(2, '0')}-${n}`);
/** Goes through a talk and returns what was said. */
const said = [];
async function talk(pick = 0, name = '') {
  await page.waitForSelector('.talk', { timeout: 25000 });
  let first = true;
  for (let i = 0; i < 60 && (await page.locator('.talk').count()); i++) {
    await g.wait(230);
    const text = await page.evaluate(() => { const b = document.querySelector('.talk'); if (!b) return null; const G = window.game.talk; G.shown = 1e4; return `${b.querySelector('.tname').textContent}: ${G.full}`; });
    if (text === null) break;
    said.push(text);
    await g.wait(90);
    const answers = page.locator('.tanswer');
    if (await answers.count()) {
      if (name && first) { await shot(name); first = false; }
      const fit = await page.evaluate(() => { const r = document.querySelector('.tbox').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      if (!fit) check('the talk box fits the screen', false, text);
      await g.press(answers.nth(Math.min(pick, (await answers.count()) - 1)));
    } else await g.press(page.locator('.tbox .ttext'));
  }
}
/** Lets the game run n times as fast. */
const fast = (n) => page.evaluate((n) => { clearInterval(window.rush); if (n > 1) window.rush = setInterval(() => { for (let i = 1; i < n; i++) window.game.tick(); }, 1000 / 60); }, n);
/** Walks along some places, fighting what comes near. Stops when a talk opens. */
async function route(way, seconds = 25) {
  for (const p of way) {
    await wish(p);
    const ok = await page.waitForFunction((p) => { const h = window.game.world?.hero; return !h || Math.hypot(h.x - p.x, h.y - p.y) < 1.3 || !!document.querySelector('.talk') || document.body.classList.contains('filming'); }, p, { timeout: seconds * 1000 }).then(() => true, () => false);
    if (!ok) check(`could walk to ${p.x}, ${p.y}`, false, await page.evaluate(() => { const h = window.game.world.hero; return `stands at ${h.x.toFixed(1)}, ${h.y.toFixed(1)}, health ${Math.round(h.hp)}, foes ${window.game.world.foes().filter((a) => !a.shy).length}`; }));
    if (await page.locator('.talk').count()) return;
  }
}
/** Nobody dies in a walk-through: that is measured elsewhere. */
const safe = () => page.evaluate(() => Object.defineProperty(window.game.world, 'god', { get: () => true, set() {} }));
export { area, fast, route, safe, check, finish, from, g, page, S, said, shot, size, talk, wish };
