// The city after the council: the stag of Brandaria, six doors, six offers, and the choice. node tests/browser/ch5city.mjs phone [people] [job] [body]
process.argv.splice(3, 0, 'athanor', 'peoples');
const { check, finish, g, page, S, said, shot, talk, fast, size } = await import('./story.mjs');
await page.waitForFunction(() => window.game.view.scenery.old.some((f) => f.kind === 'eagle' && f.state === 'burns' && f.time > 1.1), null, { timeout: 20000 });
await shot('eagle-burns');
await page.waitForFunction(() => window.game.view.scenery.old.filter((f) => f.kind === 'eagle').every((f) => f.state === 'falls' || f.state === 'new'), null, { timeout: 9000 });
await g.wait(1400);
await shot('stag');
check('the stag of Brandaria hangs where the eagle was', await page.evaluate(() => window.game.view.scenery.old.filter((f) => f.then === 'brandaria' && f.s.visible).length === 2));
await fast(2);
await talk(0);
await page.waitForFunction(() => window.game.director.goal && !window.game.world.scene, null, { timeout: 12000 });
await g.wait(600);
await shot('city');
check('six doors on the map', await S('(G, w) => w.marks.filter((m) => m.kind === "house").length === 6'));
/** Walks up to a leader and reads the offer. */
const visit = async (kind) => {
  await page.evaluate((kind) => { const w = window.game.world; const a = w.actors.find((x) => x.kind === kind); w.hero.put(a.x - 0.5, a.y + 0.8); }, kind);
  await g.wait(450);
  await shot(`door-${kind}`);
  if (size === 'desktop') await page.keyboard.press('KeyF');
  else await g.press(page.locator('.tbtn[data-id=interact]'));
  await talk(0);
  await page.waitForSelector('.reward', { timeout: 6000 });
  await g.wait(300);
};
const fits = () => page.evaluate(() => { const r = document.querySelector('.rpanel').getBoundingClientRect(); const c = document.querySelector('.rcards'); return { in: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1, scrolls: c.scrollHeight - c.clientHeight }; });
let seen = 0;
for (const [kind, name] of [['nolan', 'Aeriador'], ['joseph_hurt', 'Reichtonia'], ['thane', 'The Dwarves'], ['sunspeaker', 'The Sundarians'], ['envoy', 'Silvacin'], ['lucian', 'Brandaria']]) {
  await visit(kind);
  const f = await fits();
  check(`${name}: the offer fits the screen`, f.in && f.scrolls < 3, JSON.stringify(f));
  check(`${name}: the companion has numbers, not a story`, (await page.locator('.rstats > div').count()) === 10 && (await page.locator('.rcard').first().locator('p').count()) === 0);
  check(`${name}: three rewards`, (await page.locator('.rcard').count()) === 3 && (await page.locator('.rhead h2').innerText()) === name);
  await shot(`offer-${kind}`);
  const stand = page.getByRole('button', { name: 'Stand with them' });
  check(`${name}: the button is never grey`, await stand.isEnabled());
  if (kind === 'lucian') break;
  await g.press(stand);
  check(`${name}: under development`, (await page.locator('.rnote').innerText()) === 'This path is under development.');
  await g.press(page.getByRole('button', { name: 'Look at the others' }));
  check(`${name}: back in the street`, (await page.locator('.reward').count()) === 0 && !(await S('(G, w) => w.scene')));
  seen++;
}
await g.press(page.getByRole('button', { name: 'Stand with them' }));
await page.waitForSelector('.talk', { timeout: 12000 });
await g.wait(900);
await shot('chosen');
await talk(0);
await g.wait(700);
await shot('stands');
check('level 3, the gift and the gear', await S('(G, w, h) => h.level === 3 && h.gift === "same_land" && !!h.worn.cloak && /highland/.test(h.worn.chest)'));
await fast(4);
await talk(0);
check('Nolan came over with his ships', said.some((x) => /My ships are ready/.test(x)));
check('all the others were read first', seen === 5);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
