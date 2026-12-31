// Midstad: the first sight of it, the camera over the walls, the gate, and a walk through the city.
// node tests/browser/ch8city.mjs phone [people] [job] [body]
process.argv.splice(3, 0, 'midstad', 'start');
const { check, finish, g, page, said, shot, talk, fast } = await import('./story.mjs');
await g.wait(2600);
await shot('road');
await fast(3);
await page.waitForSelector('.talk', { timeout: 40000 });
await fast(1);
await talk(0, 'see');
// The great film: from the road over the wall and once around the city
check('the camera flies over the city', await page.waitForFunction(() => window.game.film, null, { timeout: 40000 }).then(() => true, () => false));
const crowd = await page.evaluate(() => ({ ...window.game.film.count }));
check('guards on every wall, and full streets', crowd.guards >= 50 && crowd.folk >= 60, JSON.stringify(crowd));
for (const n of ['rise', 'gatehouse', 'rings', 'palace']) {
  await g.wait(5600);
  await shot(n);
}
await page.waitForSelector('.talk', { timeout: 40000 });
await shot('gate');
await talk(0);
await g.wait(1900);
await shot('opens');
await page.waitForFunction(() => window.game.world && !window.game.world.scene, null, { timeout: 40000 }).then(() => check('the hero is inside the gate', true), () => check('the hero is inside the gate', false));
await g.wait(1500);
await shot('inside');
check('Decimus finds it beautiful', said.some((x) => /Decimus.*such a beautiful city/.test(x)), said.join(' / ').slice(0, 300));
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
