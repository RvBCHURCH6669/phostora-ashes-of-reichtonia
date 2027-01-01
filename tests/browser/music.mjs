// Is there really sound, does it follow the player, loop, pause and obey the volume?
// Needs a browser that plays AAC, so it uses the Edge that comes with Windows. node tests/browser/music.mjs phone
import { check, finish, open } from './driver.mjs';
const g = await open(process.argv[2] ?? 'phone', { channel: 'msedge', gate: true });
const { page } = g;
const state = () => page.evaluate(() => window.game.music.state);
/** How loud the last moment was, in decibels, and how much of it was bright. */
const hear = (ms = 900) => page.evaluate(async (ms) => {
  const out = window.game.music.output;
  if (!out) return { db: -999, bright: 0 };
  const a = (window.ear ??= (() => { const x = out.context.createAnalyser(); x.fftSize = 2048; x.smoothingTimeConstant = 0; out.connect(x); return x; })());
  const t = new Float32Array(2048), f = new Uint8Array(1024);
  let sum = 0, n = 0, hi = 0, all = 0;
  for (const end = performance.now() + ms; performance.now() < end; ) {
    a.getFloatTimeDomainData(t);
    for (const v of t) sum += v * v;
    n += t.length;
    a.getByteFrequencyData(f);
    for (let i = 0; i < 1024; i++) { all += f[i]; if (i > 60) hi += f[i]; }
    await new Promise((r) => setTimeout(r, 40));
  }
  return { db: Math.round(10 * Math.log10(sum / n + 1e-12)), bright: Math.round((hi / (all || 1)) * 100) };
}, ms);

await g.wait(600);
check('silent before the first tap', !(await state()).running);
await g.begin();
await page.waitForSelector('.title .logo canvas', { timeout: 30000 });
await g.press(page.locator('.title .logo'));
await g.wait(3600);
const first = await state();
const loud = await hear();
check('the menu music starts with the first tap', first.running && first.track === 'title' && loud.db > -45, JSON.stringify({ ...first, ...loud }));

await g.click('New Game');
await g.wait(500);
check('the creator keeps the menu music', (await state()).file === first.file && (await state()).time > first.time && (await state()).decks === 1);
await g.click('Back');
await g.place('The Old Road');
await g.press(page.locator('.card').first());
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 20000 });
await page.evaluate(() => { window.game.director.finished = true; window.game.world.calm = 99; });
await g.wait(300);
check('both tracks sound during the change', (await state()).decks === 2);
await g.wait(3600);
const place = await state();
const open_ = await hear();
check('calm music in the world', place.track === 'calm' && place.running && place.decks === 1 && place.file !== first.file && open_.db > -50, JSON.stringify({ ...place, ...open_ }));

await page.keyboard.press('Escape');
await g.wait(700);
const behind = await hear();
check('muffled behind the pause menu', (behind.bright < open_.bright * 0.7 || behind.db < open_.db - 5), JSON.stringify({ open_, behind }));
await page.keyboard.press('Escape');

// A demon comes: the heavy music takes over. It dies: the calm goes on where it stopped.
const spawn = () => page.evaluate(() => { const w = window.game.world; const p = w.spotNear(w.hero, 4, 6, 0.4); const a = w.spawn('imp', p.x, p.y); a.alert = true; a.brain = null; w.calm = 0; });
const at = (await state()).time;
await spawn();
await g.wait(2200);
const fight = await state();
check('a fight brings the heavy music', fight.track === 'fight' && fight.running && fight.file !== place.file, JSON.stringify(fight));
await page.evaluate(() => { const w = window.game.world; w.foes().forEach((a) => w.kill(a)); w.calm = 4.9; });
await g.wait(3800);
const after = await state();
check('and the calm goes on from where it was', after.track === 'calm' && after.time > at && after.time < at + 9, `${at.toFixed(1)} s, then ${after.time.toFixed(1)} s`);

// Jump close to the end: the next round must start before this one is over
await page.evaluate(() => { const m = window.game.music; const d = m.decks[0]; d.el.currentTime = d.el.duration - 4.5; });
let quiet = 0;
for (let i = 0; i < 9; i++) quiet = Math.min(quiet, (await hear(600)).db);
const again = await state();
check('the next piece follows without a hole', again.running && again.track === 'calm2' && again.time < 8 && quiet > -75, JSON.stringify({ quiet, ...again }));

// The settings can only be reached from outside in the development version, not in the finished one
const dev = await page.evaluate(() => import('/src/core/settings.ts').then(() => true, () => false));
const volume = (v) => page.evaluate(async (v) => { const { changeSettings } = await import('/src/core/settings.ts'); changeSettings({ music: v }); }, v);
if (dev) {
  await volume(0);
  await g.wait(900);
  const off = await state();
  // Horns and hooves use the same sound engine, so it stays awake. What counts is what one hears.
  const none = await hear();
  check('music volume 0 is silence', none.db < -80, JSON.stringify(none));
  await volume(0.7);
  await g.wait(900);
  check('and comes back where it was', (await state()).running && (await hear()).db > -55 && Math.abs((await state()).time - off.time) < 5);
}
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await g.wait(300);
check('leaving the app stops the music', !(await state()).running);
const errors = g.errors.filter((e) => dev || !/404/.test(e)); // The finished version has no settings file to ask for
check('no errors', !errors.length, errors.join(' | '));
await g.browser.close();
finish();
