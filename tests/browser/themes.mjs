// Every theme can be heard, they fade into each other, and the music steps back while people talk. node tests/browser/themes.mjs phone
process.argv.splice(3, 1, 'athanor', 'pier');
const { check, finish, g, page, talk } = await import('./story.mjs');
const state = () => page.evaluate(() => window.game.music.state);
const gain = () => page.evaluate(() => window.game.music.output?.gain.value ?? 0);
await page.waitForFunction(() => window.game.director?.goal && !window.game.world.scene, null, { timeout: 25000 });
await page.evaluate(() => { const d = window.game.director; d.meanwhile(d.talk('refugee')); });
await page.waitForSelector('.talk', { timeout: 5000 });
await g.press(page.locator('.tbox .ttext'));
await g.wait(1500);
const a = await state();
check('Athanor has its own music', a.track === 'athanor' && a.running, JSON.stringify(a));
const low = await gain();
check('it steps back while they talk', a.ducked && low < a.level * 0.55, `${low} of ${a.level}`);
await talk(0);
await g.wait(2600);
const b = await state();
const high = await gain();
check('and comes back afterwards', !b.ducked && high > b.level * 0.85, `${high} of ${b.level}`);
const list = [['tripolis_street', 'tripolis'], ['tripolis_docks', 'docks'], ['the_ship', 'ship'], ['march', 'road'], ['pass', 'pass'], ['midstad_reveal', 'brandari'], ['midstad', 'midstad'], ['night35', 'night35'], ['night50', 'night50'], ['dawn', 'dawn'], ['credits', 'credits'], ['last_stand', 'last_stand'], ['horde', 'horde'], ['flask', 'flask']];
for (const [scene, track] of list) {
  await page.evaluate((s) => window.game.music.scene(s), scene);
  await g.wait(260);
  const both = (await state()).decks;
  await page.waitForFunction((t) => { const s = window.game.music.state; return s.track === t && s.running && s.time > 0.25; }, track, { timeout: 6000 }).then(() => check(`${scene} plays ${track}`, both >= 2, `${both} at once while they change`), async () => check(`${scene} plays ${track}`, false, JSON.stringify(await state())));
}
await page.evaluate(() => window.game.music.scene('cut'));
await g.wait(500);
check('the cut is silence', (await state()).decks === 0);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
