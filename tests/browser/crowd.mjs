// Speed test: a crowd of demons, fire and warnings, with the processor slowed down like a mid-range phone.
// Usage: node tests/browser/crowd.mjs phone medium 4 ["The Old Road"]
import { check, finish, open } from './driver.mjs';
const [size = 'phone', quality = 'medium', slow = '4', place = ''] = process.argv.slice(2);
const g = await open(size);
await g.page.evaluate((q) => localStorage.setItem('phostora-ashes.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('phostora-ashes.settings') ?? '{}'), quality: q })), quality);
await g.page.reload();
await g.page.waitForSelector('.title .logo canvas');
if (place) await g.press(g.page.getByRole('button', { name: place }));
else await g.click('New Game');
await g.press(g.page.locator('.card').first());
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
await g.page.evaluate(() => {
  const { world: w, director: d } = window.game;
  d.finished = true;
  w.hero.maxHp = w.hero.hp = 1e7;
  for (let i = 0; i < 56; i++) {
    const p = w.spotNear(w.hero, 3, 13, 0.4);
    w.spawn(['hell_thrall', 'imp', 'hell_thrall', 'hellhound'][i % 4], p.x, p.y).alert = true;
  }
  const b = w.spotNear(w.hero, 6, 9, 1.2);
  w.spawn('gravemaw', b.x, b.y);
});
await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
await g.wait(1500);
if (process.env.PROFILE) { await g.cdp.send('Profiler.enable'); await g.cdp.send('Profiler.start'); }
const r = await g.page.evaluate(() => new Promise((done) => {
  const gaps = [];
  let last = performance.now();
  const t0 = last;
  const f = (t) => { gaps.push(t - last); last = t; t - t0 < 7000 ? requestAnimationFrame(f) : done({ gaps, alive: window.game.world.foes().length, sim: window.game.world.time }); };
  requestAnimationFrame(f);
}));
if (process.env.PROFILE) {
  const { profile } = await g.cdp.send('Profiler.stop');
  const dt = (profile.endTime - profile.startTime) / profile.samples.length;
  const own = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  for (const id of profile.samples) { const n = byId.get(id).callFrame; const k = `${n.functionName || '(anon)'} ${n.url.split('/').pop().split('?')[0]}:${n.lineNumber + 1}`; own.set(k, (own.get(k) ?? 0) + dt); }
  const files = new Map();
  for (const [k, v] of own) { const f = k.split(' ').pop().replace(/:\d+$/, ''); files.set(f, (files.get(f) ?? 0) + v); }
  console.log([...files].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${((v / (profile.endTime - profile.startTime)) * 100).toFixed(1)}% ${k}`).join(', '));
  console.log(await g.page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl'); const x = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(x.UNMASKED_RENDERER_WEBGL); }));
  const all = [...own].sort((a, b) => b[1] - a[1]).slice(0, 28);
  for (const [k, v] of all) console.log(`${((v / (profile.endTime - profile.startTime)) * 100).toFixed(1)}%  ${k}`);
}
const sorted = r.gaps.slice(2).sort((a, b) => a - b);
const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
const p95 = sorted[Math.floor(sorted.length * 0.95)];
await g.shot(`crowd-${place ? 'wilds-' : ''}${quality}`);
check(`${place || 'dungeon'}, ${size}, ${quality}, processor ${slow}x slower, ${r.alive} demons: smooth`, 1000 / mean > 30 && p95 < 50, `${(1000 / mean).toFixed(0)} fps, slowest 5% ${p95.toFixed(0)} ms`);
check('no console errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
await g.browser.close();
finish();
