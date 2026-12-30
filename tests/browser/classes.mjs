// Every class fights for a few seconds with its own weapon, as a different people each time.
// node tests/browser/classes.mjs desktop 0 (first, second or third group of three)
import { check, finish, open } from './driver.mjs';
const [size = 'desktop', group = '0'] = process.argv.slice(2);
const ALL = [['fighter', 'reichtonian', 'm', 'shield'], ['barbarian', 'minotaur', 'm', ''], ['paladin', 'reichtonian', 'f', ''], ['rogue', 'goblin', 'f', ''], ['ranger', 'brandari', 'f', 'wolf'], ['wizard', 'lowell', 'm', ''], ['sorcerer', 'dragonborn', 'm', 'storm'], ['cleric', 'dwarf', 'f', ''], ['bard', 'aarakocra', 'm', '']];
const g = await open(size);
const { page } = g;
for (const [job, people, body, path] of ALL.slice(Number(group) * 3, Number(group) * 3 + 3)) {
  await page.evaluate(async ([job, people, body, path]) => {
    const { plainCharacter } = await import('/src/core/character.ts');
    const c = plainCharacter(job, people, body);
    c.name = `${people} ${job}`;
    if (path) c.path = path;
    window.game.go(window.game.fresh(c, 'proving_ground'));
  }, [job, people, body, path]);
  await page.waitForFunction((n) => window.game.mode === 'playing' && window.game.world?.hero.name === n, `${people} ${job}`, { timeout: 20000 });
  await page.evaluate(() => { window.game.world.god = true; });
  await g.wait(3300);
  const hp = () => page.evaluate(() => window.game.world.foes().reduce((n, a) => n + a.hp, 0));
  const before = await hp();
  // Walk to the nearest demon and strike at it
  let hurt = false;
  for (let i = 0; i < 36 && !hurt; i++) {
    const at = await page.evaluate(() => {
      const { world, stage } = window.game;
      const h = world.hero;
      const near = world.foes().sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
      if (!near) return null;
      if (h.weapon.kind === 'melee' && Math.hypot(near.x - h.x, near.y - h.y) > 1.4) h.put(near.x, near.y + 1.1);
      const p = stage.toPage(near.x, near.y, 0.6);
      return { x: p.x, y: p.y };
    });
    if (!at) break;
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await g.wait(130);
    await page.mouse.up();
    if (i === 1) await g.shot(`k-${job}`);
    hurt = (await hp()) < before;
  }
  check(`${job} (${people}) hurts demons`, hurt, await page.evaluate(() => { const h = window.game.world.hero; return `${h.weapon.id}, ${h.maxHp} health, shield ${h.weapon.shield}`; }));
  await g.shot(`k-${job}2`);
}
check('no errors', !g.errors.length, g.errors.join(' | '));
await g.browser.close();
finish();
