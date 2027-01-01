// Jumps to EVERY entry of the admin menu, in both versions where there are two, and prints a table of what worked.
// node tests/browser/adminall.mjs desktop [part/parts] [only]      PART 1/3 takes every third entry, beginning with the first
import { appendFileSync } from 'node:fs';
import { finish, open } from './driver.mjs';

const [size = 'desktop', part = '1/1', only = ''] = process.argv.slice(2);
const [k, n] = part.split('/').map(Number);
const g = await open(size);
const { page, errors } = g;
/** Goes through films, scenes and talks as quickly as it can. What is asked here is only whether the player can play in the end. */
await page.evaluate(() => {
  const G = window.game;
  G.saves.beginAdmin();
  window.hurry = setInterval(() => {
    if (!G.saves.admin || G.mode !== 'playing') return;
    if (G.talk.open && !G.talk.auto) {
      G.talk.shown = 1e4;
      const a = document.querySelector('.tanswer:not(.cannot)');
      if (a) a.click();
      else G.talk.advance();
    } else if (G.world?.scene || document.body.classList.contains('filming')) {
      if (!window.watching) G.skipFilm();
      for (let i = 0; i < 6; i++) G.tick();
    }
    const offer = document.querySelector('.reward [data-back]');
    if (offer) offer.click();
  }, 40);
});
const list = await page.evaluate(async () => {
  const { entries } = await import('/src/admin/entries.ts');
  return entries().flatMap((e) => (e.film ? ['film'] : Object.keys(e.to).filter((v) => e.to[v])).map((v) => ({ id: e.id, v, title: e.title })));
});
// `only`: a part of a name, or several with commas between them
const mine = list.filter((e) => !only || only.split(',').some((o) => `${e.id} ${e.v}`.includes(o))).filter((_, i) => i % n === k - 1);
let bad = 0;
for (const e of mine) {
  const before = errors.length;
  const t0 = Date.now();
  await page.evaluate(async ({ id, v }) => {
    const { entries } = await import('/src/admin/entries.ts');
    window.watching = v === 'film';
    const x = entries().find((q) => q.id === id);
    window.game.jump(x, v === 'film' ? 'campaign' : v, { level: null, tier: null });
  }, e);
  const ready = await page.waitForFunction(({ id, v }) => {
    const G = window.game;
    if (v === 'film') return G.projector.now ? 'film' : false;
    const w = G.world;
    // The last part of the story ends on its last page, with the way into the open world
    if (id.endsWith('midstad/ending') && document.querySelector('.theend .crimson')) return 'the last page of the story';
    if (G.mode !== 'playing' || !w || w.scene || G.talk.open || G.projector.now || G.curtain.isDark || document.body.classList.contains('filming')) return false;
    // A house or a village is only reached when the hero stands in it
    if (id.includes('/house/') && !G.outside) return false;
    if (G.arriving) return false;
    return `${G.outside ? 'inside ' : ''}${w.map.data.id}${G.flags.open ? ' (open)' : G.flags.siege ? ` (night ${G.flags.siege})` : ''}, level ${w.hero.level}`;
  }, e, { timeout: 160000, polling: 200 }).then((x) => x.jsonValue(), () => null);
  let note = ready ?? '';
  let ok = !!ready;
  if (ok) {
    // Alive for a moment, and the hero can be moved
    await page.waitForTimeout(700);
    const s = await page.evaluate(() => ({ mode: window.game.mode, film: !!window.game.projector.now, foes: window.game.world?.foes().length ?? 0, hp: window.game.world?.hero.hp ?? 1, error: !!document.querySelector('.error-screen') }));
    ok = e.v === 'film' ? s.film : ready.startsWith('the last page') || (s.mode === 'playing' && s.hp > 0);
    if (s.error) ok = false;
    note += s.foes ? `, ${s.foes} foes` : '';
  }
  // The sound card of a busy computer may give up. That is not about the game
  const own = errors.slice(before).filter((x) => !/audio device or the WebAudio renderer/.test(x));
  if (own.length) ok = false;
  if (!ok) bad++;
  const line = `${ok ? 'ok  ' : 'FAIL'} ${e.id.padEnd(34)} ${e.v.padEnd(9)} ${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${note}${own.length ? `  ERROR ${own[0].slice(0, 200)}` : ''}`;
  console.log(line);
  if (process.env.TABLE) appendFileSync(process.env.TABLE, `${line}\n`);
  if (!ready) console.log('     ', await page.evaluate(() => { const G = window.game; return JSON.stringify({ mode: G.mode, scene: G.world?.scene, goal: G.director?.goal, place: G.director?.place, talk: G.talk.open, dark: G.curtain.isDark, filming: document.body.className, arriving: !!G.arriving }); }));
}
console.log(`${bad ? 'FAIL' : 'ok  '} ${mine.length - bad} of ${mine.length} entries work`);
await g.browser.close();
if (bad) process.exitCode = 1;
else finish();
