// Pictures per second in the model village, in Midstad, on a map of the open world, in the last night and in the film of the armies.
// node tests/browser/fps.mjs phone [slowdown of the processor]
import { check, finish, open } from './driver.mjs';
const [size = 'phone', slow = '1'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const cdp = await page.context().newCDPSession(page);
const rows = [];
for (const [id, area, where, name] of [['open/march', 'march', [108, 112], 'the model village'], ['open/midstad', 'midstad', [120, 168], 'Midstad in peace'], ['midstad/10', 'midstad', [120, 150], 'Midstad in the siege'], ['open/old_road', 'old_road', null, 'a map of the open world'], ['midstad/50/night50b', 'midstad', [119, 151], 'the last night'], ['midstad/60/night60', 'midstad', null, 'the film of the armies']]) {
  await page.evaluate((i) => window.game.debugMenu.host.goTo(i), id);
  await page.waitForFunction((a) => window.game.mode === 'playing' && window.game.world?.map.data.id === a && !window.game.curtain.isDark, area, { timeout: 80000 });
  await page.evaluate((at) => { const w = window.game.world; w.hero.untouchable = true; if (at) w.hero.put(...at); }, where);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
  // The film is at its fullest when both armies are there
  await g.wait(name.includes('film') ? 21000 : 2500);
  const r = await page.evaluate(() => new Promise((done) => { let n = 0; const t0 = performance.now(); const count = () => { n++; performance.now() - t0 < 4000 ? requestAnimationFrame(count) : done({ screen: (n * 1000) / (performance.now() - t0), game: window.game.loop.fps, alive: window.game.world.actors.length, quality: document.querySelector('.fps') ? '' : '' }); }; requestAnimationFrame(count); }));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  rows.push(`${name}: ${r.game.toFixed(1)}`);
  check(`${name}`, r.game >= (size === 'desktop' ? 45 : 27), `${r.game.toFixed(1)} pictures a second, ${r.alive} alive`);
}
console.log(`FPS ${size} x${slow} | ${rows.join(' | ')}`);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
