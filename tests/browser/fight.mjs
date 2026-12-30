// A bot plays the Proving Ground for 40 seconds with real keys and mouse. Usage: node tests/browser/fight.mjs fighter [wave]
import { check, finish, open } from './driver.mjs';
const [job = 'fighter', wave = '0'] = process.argv.slice(2);
const g = await open('desktop');
await g.click("The Proving Ground");
await g.press(g.page.locator('.card').nth(['fighter', 'ranger', 'wizard'].indexOf(job)));
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
await g.page.evaluate((n) => { if (n) window.game.director.wave = n; }, Number(wave));
const keys = new Set();
const hold = async (k, on) => {
  if (on === keys.has(k)) return;
  on ? keys.add(k) : keys.delete(k);
  await g.page.keyboard[on ? 'down' : 'up'](k);
};
await g.page.mouse.move(640, 300);
await g.page.mouse.down();
const start = Date.now();
let end = '';
let shots = 0;
let lastWave = -1;
while (Date.now() - start < 40000) {
  // Everything the bot knows is what a player could see on screen.
  const s = await g.page.evaluate(() => {
    const { world: w, director: d, stage, mode } = window.game;
    const h = w.hero;
    const foes = w.foes().map((a) => ({ x: a.x, y: a.y, gap: a.gap(h.x, h.y), boss: a.boss }));
    const danger = w.warnings.filter((v) => v.windup - v.time < 0.7 && v.time < v.windup + v.linger).map((v) => ({ ...v, owner: null, land: null }));
    const fire = w.hazards.map((v) => ({ ...v, hit: null }));
    foes.sort((a, b) => a.gap - b.gap);
    const f = foes[0];
    return { mode, wave: d.wave, done: d.finished, hp: h.hp / h.maxHp, pots: h.potions, x: h.x, y: h.y, reach: h.weapon.reach, melee: h.weapon.kind === 'melee', f, page: f && stage.toPage(f.x, f.y, 0.4), danger, fire, n: foes.length, boss: w.boss()?.hp };
  });
  if (s.wave !== lastWave) {
    lastWave = s.wave;
    console.log(`wave ${s.wave} at ${((Date.now() - start) / 1000).toFixed(0)}s, health ${Math.round(s.hp * 100)}%, potions ${s.pots}`);
  }
  if (s.done) { end = 'won'; break; }
  if (s.mode === 'fallen' || s.hp <= 0) { end = 'fell'; break; }
  if (s.page) await g.page.mouse.move(Math.max(5, Math.min(1275, s.page.x)), Math.max(5, Math.min(715, s.page.y)));
  let mx = 0, my = 0, dodge = false;
  const add = (x, y, k) => { const n = Math.hypot(x, y) || 1; mx += (x / n) * k; my += (y / n) * k; };
  if (s.f) {
    const want = s.melee ? 0.8 : 5;
    if (s.f.gap > want) add(s.f.x - s.x, s.f.y - s.y, 1);
    else if (!s.melee && s.f.gap < 3.5) add(s.x - s.f.x, s.y - s.f.y, 1);
    if (!s.melee) add(-(s.f.y - s.y), s.f.x - s.x, 0.7);
    add(23 - s.x, 17 - s.y, Math.hypot(23 - s.x, 17 - s.y) > 9 ? 1.2 : 0.1);
  }
  for (const w of s.danger) {
    const dx = s.x - w.x, dy = s.y - w.y;
    if (w.shape === 'circle') { if (Math.hypot(dx, dy) < w.r + 0.6) { add(dx || 1, dy, 4); dodge ||= w.windup - w.time < 0.3; } continue; }
    const c = Math.cos(w.angle), k = Math.sin(w.angle);
    const along = dx * c + dy * k, across = -dx * k + dy * c;
    if (along < -0.5 || along > w.length + 0.5) continue;
    const half = w.shape === 'lane' ? w.width / 2 : Math.tan(Math.min(1.3, w.spread / 2)) * Math.max(0.5, along);
    if (Math.abs(across) < half + 0.6) { const q = across >= 0 ? 1 : -1; add(-k * q, c * q, 5); dodge ||= w.windup - w.time < 0.35; }
  }
  for (const h of s.fire) {
    const d = Math.hypot(s.x - h.x, s.y - h.y);
    if (h.kind === 'patch' && d < h.r + 0.4) add(s.x - h.x || 1, s.y - h.y, 3);
    if (h.kind === 'ring' && h.r < d && d - h.r < 1.3) { add(h.x - s.x, h.y - s.y, 6); dodge = d - h.r < 0.9; }
    if (h.kind === 'wall') {
      const ahead = (s.x - h.x) * Math.cos(h.angle) + (s.y - h.y) * Math.sin(h.angle);
      if (ahead > 0 && ahead < 1.4) { add(-Math.cos(h.angle), -Math.sin(h.angle), 6); dodge = ahead < 0.95; }
    }
  }
  await hold('KeyA', mx < -0.35); await hold('KeyD', mx > 0.35); await hold('KeyW', my < -0.35); await hold('KeyS', my > 0.35);
  if (dodge) await g.page.keyboard.press('Space');
  if (s.hp < 0.5 && s.pots > 0) await g.page.keyboard.press('KeyR');
  if (s.boss && shots < 8 && (Date.now() - start) % 4 < 1) await g.shot(`fight-${job}-${shots++}`);
  await g.wait(25);
}
const last = await g.page.evaluate(() => { const w = window.game.world; return { hp: Math.round(w.hero.hp), pots: w.hero.potions, boss: w.boss()?.hp, foes: w.foes().length }; });
console.log(job, end || 'still fighting', `${((Date.now() - start) / 1000).toFixed(0)}s`, JSON.stringify(last));
await g.shot(`fight-${job}-end`);
check('no console errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
await g.browser.close();
finish();
