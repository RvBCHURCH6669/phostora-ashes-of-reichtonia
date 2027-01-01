// The great films, each as the story shows it: does it come, are the crowds as large as they should be, does it run smoothly, does
// Skip only work when it is held, and does the story go on afterwards? node tests/browser/films.mjs phone dawn [finger|mouse|key|whole] [slowdown]
import { check, finish, open } from './driver.mjs';
/** Where the story shows it, what has to be there before it comes, and what is true after it. */
const FILMS = {
  flask: { go: 'midstad/61/ending', after: (G) => !G.film && G.flags.finished && /theend/.test(document.querySelector('#ui')?.innerHTML ?? ''), crowd: { armies: 1000, folk: 120 } },
  athanor: { go: 'athanor', after: (G) => G.world?.map.data.id === 'athanor' && !G.film && !G.curtain.isDark, crowd: { crowd: 150, houses: 100, peoples: 12 } },
  tripolis: { go: 'the_ship', before: () => { const h = window.game.world.hero; if (h.riding) h.riding.u = 17; }, after: (G) => G.world?.map.data.id === 'athanor', crowd: { demons: 1500, wings: 60, houses: 350 } },
  dawn: { go: 'midstad/60/night60', saved: 'night60', after: (G) => G.director.place === 'night60b' && !G.film, crowd: { demons: 5000, reichtonia: 600, allies: 500 } },
  wall: { go: 'the_wall//flask', after: (G) => G.world?.map.data.id === 'the_wall' && !G.film && !G.curtain.isDark && G.world.actors.some((a) => a.kind === 'lucian_cart'), crowd: { demons: 5000, line: 14 } },
  reveal: { go: 'midstad/0/start', after: (G) => G.director.place === 'start' && !G.curtain.isDark && !G.film, crowd: { guards: 50, folk: 60 } },
};
const [size = 'phone', id = 'reveal', how = size === 'desktop' ? 'mouse' : 'finger', slow = '1'] = process.argv.slice(2);
const F = FILMS[id];
const g = await open(size);
const { page } = g;
const until = (f, a, ms = 60000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
// Without a touch there is no sound, and sound costs something too
await g.press(page.locator('.title .logo'));
await g.wait(300);
await page.evaluate((go) => window.game.debugMenu.host.goTo(go), F.go);
await until(() => window.game.mode === 'playing');
// Talks go by on their own
const tap = setInterval(() => page.evaluate(() => { const T = window.game.talk; if (T.open) T.advance(); }).catch(() => {}), 500);
// What a player would have to do to get there, as often as it takes
const push = F.before && setInterval(() => page.evaluate(`window.game.film || (${F.before})()`).catch(() => {}), 400);
check(`"${id}" comes`, await until(() => window.game.film, null, 90000));
if (push) clearInterval(push);
const count = await page.evaluate(() => ({ ...window.game.film.count }));
check('there is sound', await page.evaluate(() => window.game.music.context?.state) === 'running');
check('the crowds are large', Object.entries(F.crowd).every(([k, n]) => count[k] >= n), JSON.stringify(count));
check('it says what it saved before', !F.saved || (await page.evaluate(() => window.game.saves.read('auto').checkpoint)) === F.saved, F.saved ?? '-');
if (Number(slow) > 1) await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
const long = await page.evaluate(() => window.game.film.seconds);
const t0 = Date.now();
if (how === 'whole') {
  // Speed and pictures all the way through
  const speed = [];
  for (let i = 0; await page.evaluate(() => !!window.game.film); i++) {
    await g.wait(2000);
    const s = await page.evaluate(() => window.game.film && [Math.round(window.game.film.time), Math.round(window.game.loop.fps)]);
    if (s) speed.push(s);
    if (i % 3 === 0) await g.shot(`film-${id}-${String(i).padStart(2, '0')}`);
  }
  const worst = Math.min(...speed.slice(1).map((s) => s[1]));
  check('it runs smoothly from beginning to end', worst >= (size === 'desktop' ? 45 : 27), `worst ${worst} of ${speed.map((s) => s.join('s:')).join(' ')}`);
  console.log(`     ${long.toFixed(0)} seconds of film, ${((Date.now() - t0) / 1000).toFixed(0)} seconds on the clock`);
} else {
  await g.wait(2500);
  await g.shot(`film-${id}`);
  await g.skip(250, how);
  await g.wait(400);
  check('a short press does not end it', await page.evaluate(() => !!window.game.film));
  await g.skip(1300, how);
  check('holding Skip ends it', await until(() => !window.game.film, null, 4000));
}
await g.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
check('and the story goes on', await until(`(${F.after})(window.game)`, null, 60000));
check('nothing of it is left', await page.evaluate(() => !document.querySelector('.filmstage')));
clearInterval(tap);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 400));
await g.browser.close();
finish();
