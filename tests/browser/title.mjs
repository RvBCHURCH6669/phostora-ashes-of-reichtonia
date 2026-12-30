// The menu picture: is it always moving, does it stay smooth on a slow phone, and does it come back cleanly?
// node tests/browser/title.mjs phone [slowdown] [quality]
import { check, finish, open } from './driver.mjs';
const [size = 'phone', slow = '1', quality = ''] = process.argv.slice(2);
const g = await open(size);
if (quality) {
  await g.page.evaluate((q) => localStorage.setItem('phostora-ashes.settings', JSON.stringify({ quality: q })), quality);
  await g.page.reload();
  await g.page.waitForSelector('.title .logo canvas');
}
await g.wait(900);

/** How much of each part of the picture changed between two photos, as a share of its pixels. */
const moved = async (gap) => {
  const a = (await g.page.screenshot()).toString('base64');
  await g.wait(gap);
  const b = (await g.page.screenshot()).toString('base64');
  return g.page.evaluate(async ([p, q]) => {
    const read = async (d) => {
      const i = new Image();
      i.src = 'data:image/png;base64,' + d;
      await i.decode();
      const c = new OffscreenCanvas(i.width, i.height).getContext('2d');
      c.drawImage(i, 0, 0);
      return c.getImageData(0, 0, i.width, i.height);
    };
    const [m, n] = [await read(p), await read(q)];
    const part = (x0, y0, x1, y1) => {
      let hit = 0, all = 0;
      for (let y = Math.floor(y0 * m.height); y < y1 * m.height; y += 3)
        for (let x = Math.floor(x0 * m.width); x < x1 * m.width; x += 3) {
          const i = (y * m.width + x) * 4;
          all++;
          if (Math.abs(m.data[i] - n.data[i]) + Math.abs(m.data[i + 1] - n.data[i + 1]) + Math.abs(m.data[i + 2] - n.data[i + 2]) > 24) hit++;
        }
      return Math.round((hit / all) * 100);
    };
    return { tear: part(0, 0, 1, 0.12), left: part(0, 0.4, 0.18, 1), right: part(0.82, 0.4, 1, 1) };
  }, [a, b]);
};
if (slow === '1') {
  for (let i = 0; i < 4; i++) {
    const m = await moved(400);
    check('the whole picture is moving', m.tear > 15 && m.left > 8 && m.right > 8, JSON.stringify(m));
  }
  await g.shot('t-title');
}

await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
await g.wait(600);
const fps = () => g.page.evaluate(() => new Promise((done) => {
  const gaps = [];
  let last = performance.now();
  const start = last;
  const f = (now) => {
    gaps.push(now - last);
    last = now;
    if (now - start < 3000) requestAnimationFrame(f);
    else done({ fps: Math.round((gaps.length * 1000) / (now - start)), worst: Math.round(gaps.sort((p, q) => q - p)[2]) });
  };
  requestAnimationFrame(f);
}));
const f = await fps();
check(`smooth at ${slow}x slowdown ${quality}`, f.fps >= 50, `${f.fps} fps, slow frame ${f.worst} ms`);
await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

if (slow === '1') {
  // Into a place and back again, three times: nothing may pile up
  for (let i = 0; i < 3; i++) {
    await g.click('The Old Road');
    await g.press(g.page.locator('.card').first());
    await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 30000 });
    await g.wait(400);
    if (size === 'desktop') await g.page.keyboard.press('Escape');
    else await g.press(g.page.getByLabel('Paused'));
    await g.click('Quit to title');
    await g.page.waitForSelector('.title .logo canvas');
    await g.wait(300);
  }
  const after = await fps();
  const m = await moved(400);
  check('still smooth and moving after three visits', after.fps >= 50 && m.tear > 15, `${after.fps} fps, ${JSON.stringify(m)}`);
  await g.shot('t-title-again');
}
check('no errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
await g.browser.close();
finish();
