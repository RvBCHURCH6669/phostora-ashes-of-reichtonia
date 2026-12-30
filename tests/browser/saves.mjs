// Starts a new game from the title, then loads every checkpoint of the story after closing the page. node tests/browser/saves.mjs phone
import { check, finish, open } from './driver.mjs';
const g = await open(process.argv[2] ?? 'phone');
const { page } = g;
const state = () => page.evaluate(() => { const G = window.game, w = G.world; return { area: w?.map.data.id, place: G.director?.place, mode: G.mode, unarmed: w?.hero.unarmed, learned: w?.hero.powers.learned, level: w?.hero.level, flags: { ...G.director?.flags }, friend: !!w?.actors.find((a) => /decimus/.test(a.figure) && Math.hypot(a.x - w.hero.x, a.y - w.hero.y) < 6), dark: document.querySelector('.dark').classList.contains('on'), coins: w?.hero.coins }; });
const playing = () => page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 40000 });
for (const [area, place, flags, extra] of [
  ['tripolis_jail', 'armed', { torn: true, fight: true, taken: true, kindness: 2 }, { powers: { learned: 1 } }],
  ['tripolis_street', 'plaza', { kindness: 3, saved: true }, { powers: { learned: 1 } }],
  ['tripolis_street', 'plaza', { stirred: true, stood: true }, { powers: { learned: 2 } }],
  ['tripolis_docks', 'start', { stirred: true, stood: true }, { powers: { learned: 2 } }],
  ['athanor', 'pier', { stirred: true, stood: true, rescued: 61, lost: 20 }, { powers: { learned: 2 } }],
]) {
  await page.evaluate(async ([area, place, flags, extra]) => {
    const { plainCharacter } = await import('/src/core/character.ts');
    const c = plainCharacter('paladin', 'dwarf', 'f');
    c.name = 'Tessa Vale';
    const d = window.game.fresh(c, area);
    d.checkpoint = place;
    d.flags = flags;
    d.player.coins = 37;
    d.title.level = extra.powers.learned;
    Object.assign(d.player, extra);
    window.game.go(d);
  }, [area, place, flags, extra]);
  await playing();
  await g.wait(600);
  await page.evaluate(() => window.game.saves.write('auto', window.game.snapshot(window.game.director.place)));
  await page.reload();
  await page.waitForFunction(() => window.game?.mode === 'title', null, { timeout: 40000 });
  await g.press(page.getByRole('button', { name: /continue/i }).first());
  await playing();
  await g.wait(2600);
  const s = await state();
  const ok = s.area === area && s.place === place && !s.unarmed && s.learned === extra.powers.learned && s.coins === 37 && s.friend && !s.dark && Object.entries(flags).every(([k, v]) => s.flags[k] === v);
  check(`${area} goes on at "${place}"`, ok, ok ? '' : JSON.stringify(s));
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
