// The character menu: opens with C and with the button, shows every slot, wears something, and lists the companion. node tests/browser/sheet.mjs phone
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'phone';
const g = await open(size);
const { page } = g;
await page.evaluate(async () => {
  const { plainCharacter } = await import('/src/core/character.ts');
  const c = plainCharacter('paladin', 'reichtonian', 'f');
  c.name = 'Tessa Vale';
  const d = window.game.fresh(c, 'tripolis_street');
  d.checkpoint = 'plaza';
  d.flags = { stirred: true, stood: true };
  d.title.level = 2;
  d.player.powers = { learned: 2 };
  d.player.bag = ['legion_blade', 'phoenix_blade', 'scutum', 'legion_helm', 'legion_plate', 'line_grips', 'march_greaves', 'last_mile', 'guard_cloak', 'iron_oath', 'phoenix_ring', 'blood_ring', 'sun_medal'];
  d.player.worn = { weapon: 'legion_blade', armour: 'legion_plate', ring: 'iron_oath', head: 'legion_helm', cloak: 'guard_cloak' };
  window.game.go(d);
});
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 40000 });
await g.wait(900);
const S = (f) => page.evaluate(`(${f})(window.game, window.game.world.hero)`);
check('an old save keeps its armour', await S('(G, h) => h.worn.chest === "legion_plate"'));
if (size === 'desktop') await page.keyboard.press('c');
else await g.press(page.getByRole('button', { name: 'Character' }));
await page.waitForSelector('.sheet');
await g.wait(900);
await g.shot('sheet');
check('eleven places on the body', (await page.locator('.sdoll [data-slot]').count()) === 11);
const text = await page.locator('.sheet').innerText();
for (const w of ['Tessa Vale', 'Reichtonian', 'Paladin', 'Level 2', 'STR', 'Armour', 'Damage', 'Critical', 'Holy Smite', 'Legion Drill', 'None yet']) check(`shows ${w}`, text.includes(w));
await g.press(page.locator('[data-slot=ring2]'));
await g.wait(200);
const before = await S('(G, h) => h.maxHp');
await g.press(page.locator('.sitem', { hasText: 'Phoenix Signet' }).getByRole('button'));
await g.wait(300);
check('a second ring on the other hand', await S('(G, h) => h.worn.ring === "iron_oath" && h.worn.ring2 === "phoenix_ring"') && (await S('(G, h) => h.maxHp')) > before);
await g.press(page.getByRole('tab', { name: 'Companions' }));
await g.wait(900);
await g.shot('sheet-decimus');
check('Decimus has a page', (await page.locator('.sheet').innerText()).includes('Legion Shield'));
const fit = await page.evaluate(() => { const r = document.querySelector('.bookpanel').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; });
check('fits the screen', fit);
if (size === 'desktop') await page.keyboard.press('Escape');
else await g.press(page.getByRole('button', { name: 'Close' }));
await g.wait(200);
check('closes again', await S('(G) => G.mode === "playing"'));
// Commands
const told = () => S('(G) => G.world.crew()[0]?.brain.told?.kind ?? null');
if (size === 'desktop') {
  await page.keyboard.press('z');
  await page.keyboard.press('x');
} else {
  await g.press(page.locator('[data-id=commandCycle]'));
  await g.press(page.locator('[data-id=command]'));
}
await g.wait(200);
check('Decimus holds his place when told', (await told()) === 'hold', String(await told()));
if (size === 'desktop') { await page.keyboard.press('z'); await page.keyboard.press('x'); } else { await g.press(page.locator('[data-id=commandCycle]')); await g.press(page.locator('[data-id=command]')); }
await g.wait(200);
check('and follows again', (await told()) === null);
await g.shot('commands');
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 400));
await g.browser.close();
finish();
