// Shared helpers for the browser tests. Start the game first (npm run dev), then run a test with node.
import { chromium } from 'playwright';
import { appendFileSync, mkdirSync } from 'node:fs';

// ?debug brings back the fast way through films. Players never see it
export const URL_ = `${process.env.GAME_URL ?? 'http://localhost:5183/'}?debug`;
export const SHOTS = process.env.SHOTS ?? 'tests/browser/shots';
mkdirSync(SHOTS, { recursive: true });

export const SIZES = {
  phone: { viewport: { width: 900, height: 420 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  unfolded: { viewport: { width: 860, height: 740 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
};

/** Opens the game at one screen size and hands back helpers. Every console error is collected. */
export async function open(size, { channel, gate = false, taught = true, url = URL_ } = {}) {
  const browser = await chromium.launch({ channel, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ ...SIZES[size], acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.PATIENCE ?? 20000)); // A missing button should fail quickly, but not on a computer that is held back
  // SLOW=3 gives everything three times as long: for a computer that is held back, or busy with something else
  const slow = Number(process.env.SLOW ?? 1);
  if (slow > 1) for (const k of ['waitForFunction', 'waitForSelector']) {
    const own = page[k].bind(page);
    page[k] = (a, b, c) => (k === 'waitForFunction' ? own(a, b, { ...c, timeout: (c?.timeout ?? 20000) * slow }) : own(a, { ...b, timeout: (b?.timeout ?? 20000) * slow }));
  }
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  // The card with the controls comes once in a lifetime. Only the test that is about it wants to see it
  await page.addInitScript((known) => {
    const key = 'phostora-ashes.settings';
    const s = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (s.taught === undefined) localStorage.setItem(key, JSON.stringify({ controls: 2, ...s, taught: known }));
  }, taught);
  // RECORD=file writes down what is known at every checkpoint. data/admin.json was made from that
  if (process.env.RECORD) {
    await page.exposeFunction('__record', (line) => appendFileSync(process.env.RECORD, `${line}\n`));
    await page.addInitScript(() => {
      const own = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (/save\.auto$/.test(k)) { const d = JSON.parse(v); window.__record(JSON.stringify({ area: d.area, place: d.checkpoint, level: d.title.level, coins: d.player.coins, xp: d.player.xp, potions: d.player.potions, learned: d.player.powers?.learned, flags: d.flags })); }
        return own.call(this, k, v);
      };
    });
  }
  await page.goto(url);
  await page.waitForSelector('.gate', { timeout: 30000 });
  // The first press, which also lets the browser make sounds
  const begin = () => (SIZES[size].hasTouch ? page.locator('.gate').tap() : page.locator('.gate').click());
  if (!gate) {
    await begin();
    await page.waitForSelector('.title .logo canvas', { timeout: 30000 });
  }
  const cdp = await context.newCDPSession(page);
  const touches = new Map();
  const send = (type) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...touches].map(([id, p]) => ({ id, x: p.x, y: p.y })) });
  return {
    browser, page, errors, cdp, begin,
    /** The title again, after the page was loaded afresh. */
    async again() {
      await page.waitForSelector('.gate', { timeout: 30000 });
      await begin();
      await page.waitForSelector('.title .logo canvas', { timeout: 30000 });
    },
    /** One of the training grounds of the title. */
    async place(name) {
      await this.click('Training Grounds');
      await this.click(name);
    },
    shot: (name) => page.screenshot({ path: `${SHOTS}/${size}-${name}.png` }),
    async finger(id, x, y) {
      const isNew = !touches.has(id);
      touches.set(id, { x, y });
      await send(isNew ? 'touchStart' : 'touchMove');
    },
    async lift(id) {
      touches.delete(id);
      await send('touchEnd');
    },
    // Phones tap, desktops click: the game changes its controls depending on which one it sees.
    press: (locator) => (SIZES[size].hasTouch ? locator.tap() : locator.click()),
    click(text) {
      return this.press(page.getByRole('button', { name: text, exact: true }).first());
    },
    wait: (ms) => page.waitForTimeout(ms),
    /** Holds Skip until the film gives in: with a finger, with the mouse, or with a key. */
    async skip(ms = 1300, how = size === 'desktop' ? 'mouse' : 'finger') {
      await page.waitForSelector('.filmskip.on', { timeout: 20000 });
      const box = await page.locator('.filmskip').boundingBox();
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      if (how === 'key') await page.keyboard.down('Space');
      else if (how === 'mouse') { await page.mouse.move(at.x, at.y); await page.mouse.down(); }
      else await this.finger(9, at.x, at.y);
      await page.waitForTimeout(ms);
      if (how === 'key') await page.keyboard.up('Space');
      else if (how === 'mouse') await page.mouse.up();
      else await this.lift(9);
    },
  };
}

let failed = 0;
export function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== '' ? `  (${detail})` : ''}`);
}
export const finish = () => (process.exitCode = failed ? 1 : 0);
