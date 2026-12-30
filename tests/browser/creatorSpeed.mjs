// Is the character creator smooth on a slow phone? node tests/browser/creatorSpeed.mjs phone 4
import { check, finish, open } from './driver.mjs';
const [size = 'phone', slow = '4'] = process.argv.slice(2);
const g = await open(size);
await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
await g.click('New Game');
await g.page.waitForSelector('.creator');
const watch = (ms) => g.page.evaluate((ms) => new Promise((done) => { const t = []; let last = performance.now(); const end = last + ms; const f = (n) => { t.push(n - last); last = n; n < end ? requestAnimationFrame(f) : done({ fps: Math.round((t.length * 1000) / ms), worst: Math.round(Math.max(...t)) }); }; requestAnimationFrame(f); }), ms);
for (const name of ['Race', 'Hair', 'Marks', 'Class', 'Stats']) {
  await g.press(g.page.locator('.ctab', { hasText: name }));
  const first = await watch(1500);
  const t = Date.now();
  await g.page.waitForFunction(() => window.game && [...document.querySelectorAll('.cbody canvas.thumb')].every((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v)), null, { timeout: 15000 });
  const later = await watch(1500);
  check(`${name} stays usable`, later.fps >= 24, `opening ${first.fps} fps, worst frame ${first.worst} ms; after that ${later.fps} fps, worst ${later.worst} ms; pictures ready +${Date.now() - t - 1500} ms`);
}
check('no errors', !g.errors.length, g.errors.join(' | '));
await g.browser.close();
finish();
