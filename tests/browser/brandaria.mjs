// Stands with Brandaria again and again, as different players would, and checks that chapter 6 always begins.
// node tests/browser/brandaria.mjs phone [times]. Every other time the player presses Skip during the films.
const [size = 'phone', times = '20'] = process.argv.slice(2);
process.argv.splice(2, process.argv.length - 2, size, 'athanor', 'houses');
const { check, finish, g, page } = await import('./story.mjs');
/** Runs in the page: did the game's own clock stop? A page that hangs in a loop never answers. */
const alive = async () => (await Promise.race([page.evaluate(() => true), new Promise((r) => setTimeout(() => r(false), 6000))])) === true;
let good = 0;
let slowest = 0;
let hung = 0;
const jobs = ['fighter', 'ranger', 'wizard', 'cleric', 'rogue', 'bard', 'barbarian', 'sorcerer'];
for (let i = 0; i < Number(times); i++) {
  const skips = i % 2 === 1;
  await page.evaluate(([job, n]) => {
    const G = window.game;
    const who = { ...G.world.hero.who, job, name: `Runner ${n}` };
    const d = G.fresh(who, 'athanor');
    d.checkpoint = 'houses';
    d.title.level = 2;
    d.flags = { stirred: true, stood: true };
    G.go(d);
  }, [jobs[i % jobs.length], i]);
  await page.waitForFunction(() => window.game.mode === 'playing' && window.game.director?.goal && !window.game.world.scene && window.game.world.map.data.id === 'athanor', null, { timeout: 30000 });
  const began = Date.now();
  await page.evaluate(() => {
    const w = window.game.world;
    const a = w.actors.find((x) => x.kind === 'lucian');
    w.hero.put(a.x - 0.5, a.y + 0.8);
  });
  const step = async (ok, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; ) {
      const s = await Promise.race([
        page.evaluate((skips) => {
          const G = window.game;
          if (document.querySelector('.reward')) { document.querySelector('.reward .crimson').click(); return 'offer'; }
          if (G.talk.open) { const b = document.querySelector('.tanswer'); G.talk.born = 0; if (b) b.click(); else { G.talk.shown = 1e4; G.talk.tap(); } return 'talk'; }
          if (document.body.classList.contains('filming')) { document.querySelector('.filmskip').dispatchEvent(new PointerEvent(skips ? 'pointerdown' : 'pointerup')); if (skips) return 'skip'; }
          if (G.world?.map.data.id === 'athanor' && G.director?.goal && G.world.use) G.world.use.act();
          return `${G.mode}:${G.world?.map.data.id}`;
        }, skips),
        new Promise((r) => setTimeout(() => r('HANGS'), 6000)),
      ]);
      if (s === 'HANGS') return s;
      if (ok(s)) return 'ok';
      await new Promise((r) => setTimeout(r, 40));
    }
    return 'timeout';
  };
  const r = await step((s) => s === 'playing:the_crossing', 60000);
  slowest = Math.max(slowest, Date.now() - began);
  if (r === 'ok') good++;
  else {
    hung++;
    console.log(`     run ${i + 1}${skips ? ' with Skip' : ''}: ${r}`);
    if (!(await alive())) break;
  }
}
check(`chapter 6 begins ${times} times out of ${times}`, good === Number(times), `${good} good, ${hung} stuck, slowest ${(slowest / 1000).toFixed(1)} s`);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
if (hung) process.exit(1);
await g.browser.close();
finish();
