// The end of the ship scene, by ear: quiet at sea, the menu music while the camera pulls back, and the blow with the title.
// Needs a browser that plays AAC, so it uses the Edge that comes with Windows. node tests/browser/ending.mjs phone [noshake]
import { check, finish, open } from './driver.mjs';
const g = await open(process.argv[2] ?? 'phone', { channel: 'msedge' });
const { page } = g;
const still = process.argv[3] === 'noshake';
await g.wait(500);
await g.press(page.locator('.title .logo'));
await g.wait(500);
await page.evaluate(async (still) => {
  const { plainCharacter } = await import('/src/core/character.ts');
  const { changeSettings } = await import('/src/core/settings.ts');
  if (still) changeSettings({ shake: false });
  const d = window.game.fresh(plainCharacter('fighter'), 'the_ship');
  d.flags = { stirred: true, stood: true };
  window.game.go(d);
}, still);
await page.waitForFunction(() => window.game.world?.map.data.id === 'the_ship' && window.game.mode === 'playing', null, { timeout: 40000 });
const sea = await page.evaluate(() => window.game.music.state);
check('quiet music at sea', !/menu|chant|fight/.test(sea.file), sea.file);
// Everything that goes to the speakers, measured twenty times a second
await page.evaluate(() => {
  const m = window.game.music, x = m.output.context.createAnalyser();
  x.fftSize = 2048; m.output.connect(x);
  const t = new Float32Array(2048);
  window.heard = [];
  const boom = m.boom.bind(m);
  m.boom = (p) => { window.boomAt = performance.now(); boom(p); };
  setInterval(() => { x.getFloatTimeDomainData(t); let s = 0; for (const v of t) s += v * v; window.heard.push([performance.now(), 10 * Math.log10(s / 2048 + 1e-12)]); const h = document.querySelector('.slam.hit'); if (h && !window.hitAt) window.hitAt = performance.now(); }, 50);
});
// Up the deck to Nolan, who stands at the front
await page.evaluate(() => { const { input } = window.game; const old = input.sample.bind(input); input.sample = () => { const i = old(); const w = window.game.world; const h = w?.hero; if (!h?.riding?.walk || w.scene) return i; const [x, y] = [h.riding.ship.x + 18.6 - h.x, h.riding.ship.y - 1.9 - h.y]; const d = Math.hypot(x, y) || 1; return { ...i, move: { x: x / d, y: (y / d) * 0.75 } }; }; });
for (let i = 0; i < 4 && !(await page.evaluate(() => !!window.game.outro)); i++) {
  await page.waitForFunction(() => window.game.outro || document.querySelector('.tbox'), null, { timeout: 30000 });
  if (await page.locator('.tbox').count()) { await g.press(page.locator('.tbox .ttext')); await g.wait(500); }
}
await page.waitForFunction(() => window.game.outro, null, { timeout: 15000 });
const began = await page.evaluate(() => performance.now());
await g.wait(1500);
const music = await page.evaluate(() => window.game.music.decks.filter((d) => !d.leaving).map((d) => ({ file: d.file, at: d.el.currentTime, playing: !d.el.paused })));
check('the menu music plays over the pull-back', music.length === 1 && /menu|chant/.test(music[0].file) && music[0].playing, JSON.stringify(music));
await page.waitForFunction(() => window.hitAt, null, { timeout: 25000 });
const end = await page.evaluate(() => window.game.music.decks.map((d) => ({ file: d.file, at: d.el.currentTime })));
await g.wait(400);
const jolt = await page.evaluate(() => { const s = document.querySelector('.slam'); const a = getComputedStyle(s).animationName, k = [...s.children].map((c) => getComputedStyle(c).animationName).join(' '); return `${s.className} / ${a} ${k}`; });
await g.wait(5200);
const r = await page.evaluate((began) => { const mean = (a, b) => { const l = window.heard.filter(([t]) => t >= a && t < b).map(([, d]) => d); return Math.round(l.reduce((n, d) => n + d, 0) / (l.length || 1)); }; const h = window.hitAt; return { boom: Math.round(window.boomAt - h), before: mean(h - 3000, h), sea: mean(began - 1500, began), after: mean(h + 4400, h + 5200) }; }, began);
check('the boom comes with the title', Math.abs(r.boom) < 200, JSON.stringify(r));
const peak = await page.evaluate(async () => { const a = (await import('/data/audio.json')).default.tracks.menu.peak; return a; });
const swell = Object.entries(peak).find(([n]) => end[0]?.file.includes(n.split('/').pop()))?.[1];
check('on the last swell of the music', Math.abs(end[0]?.at - swell) < 0.4, `${end[0]?.at} of ${swell}`);
check('then everything dies away', r.after < r.before - 12, JSON.stringify(r));
check(still ? 'and nothing shakes' : 'the picture shakes', /quake/.test(jolt) === !still, jolt);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
