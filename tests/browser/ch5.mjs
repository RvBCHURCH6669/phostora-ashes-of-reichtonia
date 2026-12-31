// The council in Athanor: Joseph's words, the flags, and the cheer. node tests/browser/ch5.mjs phone [people] [job] [body]
process.argv.splice(3, 0, 'athanor_hall', 'start');
const { check, finish, g, page, route, S, said, shot, talk, fast } = await import('./story.mjs');
await fast(2);
await talk(0);
await talk(0);
await talk(0);
await talk(0);
check('Joseph speaks', said.some((x) => /We will never live under another banner again/.test(x)));
await fast(1);
await page.waitForFunction(() => window.game.view.scenery.old.some((f) => f.state === 'burns' && f.time > 1), null, { timeout: 15000 });
await shot('blue-fire');
await page.waitForFunction(() => window.game.view.scenery.old.every((f) => f.state === 'falls' || f.state === 'new'), null, { timeout: 9000 });
await g.wait(1300);
await shot('phoenix');
check('the new flags hang', await page.evaluate(() => window.game.view.scenery.old.length === 6 && window.game.view.scenery.old.every((f) => f.s.visible)));
const shouts = new Set();
for (let i = 0; i < 40 && !(await page.locator('.talk').count()); i++) {
  for (const x of await S('(G, w) => w.actors.filter((a) => a.bark && /REICHTONIA/.test(a.bark.text)).map((a) => a.kind + ": " + a.bark.text)')) shouts.add(x);
  if (i === 14) await shot('cheer');
  await g.wait(130);
}
check('the Reichtonians cheer in Latin, and Joseph does not', [...shouts].some((x) => /PRO REICHTONIA!/.test(x)) && [...shouts].some((x) => /VICTORIA REICHTONIAE!/.test(x)) && shouts.size >= 6 && ![...shouts].some((x) => /joseph/.test(x)), `${shouts.size} shouts`);
await talk(0);
await talk(0);
await talk(0);
await page.waitForFunction(() => window.game.director.goal && !window.game.world.scene, null, { timeout: 12000 });
await g.wait(500);
await shot('free');
check('the leaders have gone out', await S('(G, w) => !w.actors.some((a) => ["nolan", "joseph_hurt", "lucian", "brunna"].includes(a.kind) && !a.gone)'));
await route([{ x: 20, y: 28.8 }]);

await page.waitForFunction(() => window.game.world?.map.data.id === 'athanor', null, { timeout: 40000 });
check('out of the door lies the city', true);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
