// Every film of the siege can be skipped, and the last one ends on the last page. node tests/browser/siegeskip.mjs phone [part siege area]
import { check, finish, open } from './driver.mjs';
const [size = 'phone', part = 'ending', siege = '61', area = 'midstad'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
await page.evaluate((id) => window.game.debugMenu.host.goTo(id), `${area}/${siege}/${part}`);
await page.waitForFunction((p) => window.game.mode === 'playing' && window.game.director?.place === p, part, { timeout: 50000 });
await g.wait(1200);
const t0 = Date.now();
let taps = 0;
const over = () => page.evaluate((p) => (p === 'ending' ? !!document.querySelector('.theend') : window.game.mode === 'playing' && !window.game.world.scene && !document.querySelector('.talk')), part);
while (!(await over()) && Date.now() - t0 < 32000) {
  const a = page.locator('.tanswer');
  const skip = page.locator('.filmskip.on');
  if (await a.count()) {
    // A question is never skipped
    if (await skip.isVisible()) check('no Skip over the answers', false);
    await g.press(a.first()).catch(() => {});
  } else if (await skip.isVisible().catch(() => false)) {
    await g.skip(1000).catch(() => {});
    taps++;
  }
  await g.wait(250);
}
check(`${part} can be skipped`, await over(), `${((Date.now() - t0) / 1000).toFixed(0)}s, ${taps} taps`);
await g.shot(`skip-${part}`);
if (part === 'ending') {
  check('the five other paths are listed', (await page.locator('.theend .paths li').count()) === 5);
  check('and who made it', /Nick/.test(await page.locator('.theend .credits').innerText()));
  await g.press(page.getByRole('button', { name: 'Back to the title' }));
  await page.waitForSelector('.title .logo canvas', { timeout: 15000 });
  check('the title comes back', (await page.locator('.theend').count()) === 0);
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 400));
await g.browser.close();
finish();
