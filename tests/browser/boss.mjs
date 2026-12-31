// Pictures of the whole boss fight: staff fire, pack shield, fury, beam, stun, the end, treasure, level up, bag.
// Usage: node tests/browser/boss.mjs [size] [weapon 0-2]
import { check, finish, open } from './driver.mjs';

const size = process.argv[2] ?? 'desktop';
const card = Number(process.argv[3] ?? 2);
const g = await open(size);
await g.press(g.page.getByRole('button', { name: "Gravemaw's Lair" }));
await g.press(g.page.locator('.card').nth(card));
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
// Keeps the hero alive, faces the boss, and presses the attack buttons through the game's own controls
await g.page.evaluate(() => {
  const { input } = window.game;
  window.fight = { attack: true };
  setInterval(() => {
    const w = window.game.world;
    if (!w) return;
    w.hero.hp = Math.max(w.hero.hp, w.hero.maxHp * 0.7);
    const f = window.fight.target?.() ?? w.boss() ?? w.foes()[0];
    if (f) input.touch.aim = { x: f.x - w.hero.x, y: (f.y - w.hero.y) * 0.75 };
    input.device = 'touch';
    // A thumb that taps, with a heavy blow whenever there is one
    if (window.fight.attack && f && (window.taps = (window.taps ?? 0) + 1) % 9 === 0) input.press(w.hero.heavyCooldown <= 0 ? 'attack2' : 'attack1');
  }, 16);
});
const until = (fn, ms = 25000) => g.page.waitForFunction(fn, null, { timeout: ms, polling: 30 });
await g.wait(900);
await g.shot('b1-idle');
await until(() => window.game.world.boss());
await g.wait(2600);
await g.shot('b2-fire');
// Only the staff throws great balls of fire
if (card === 2) {
  await until(() => window.game.world.shots.some((s) => s.big));
  await g.wait(60);
  await g.shot('b3-big');
  await until(() => window.game.view.rings.some((r) => r.broken));
  await g.shot('b4-blast');
}
await g.page.evaluate(() => { const b = window.game.world.boss(); b.hp = b.maxHp * 0.655; });
await until(() => window.game.world.boss().ward);
await g.wait(900);
await g.shot('b5-shield');
check('nothing hurts her behind the shield', await g.page.evaluate(() => { const w = window.game.world; const b = w.boss(); const hp = b.hp; w.strike(b, { amount: 100, x: 0, y: 0, knock: 0, by: null }); return b.hp === hp; }));
await g.page.evaluate(() => { const w = window.game.world; for (const a of w.foes()) if (!a.boss) w.kill(a); });
await until(() => window.game.world.boss().stunned > 0);
await g.wait(300);
await g.shot('b6-stunned');
await g.page.evaluate(() => { const b = window.game.world.boss(); b.hp = b.maxHp * 0.325; });
await until(() => window.game.world.fury);
await g.wait(1200);
await g.shot('b7-fury');
await g.page.evaluate(() => (window.game.world.boss().brain.next = 2)); // The beam comes next
await until(() => window.game.world.hazards.some((h) => h.kind === 'beam'), 40000);
await g.wait(250);
await g.shot('b8-beam');
await g.page.evaluate(() => { const b = window.game.world.boss(); b.hp = 1; });
await until(() => window.game.world.finale);
await g.wait(1300);
await g.shot('b9-finale');
await until(() => !window.game.world.finale && window.game.world.drops.length > 10);
await g.shot('b10-burst');
await g.wait(1300);
await g.shot('b11-treasure');
// Walk to the gear
const got = await g.page.evaluate(async () => {
  const w = window.game.world;
  // A second copy turns into coins, and something may already have been picked up on the way
  const n = new Set([...w.hero.bag, ...w.drops.filter((d) => d.gear).map((d) => d.gear.id)]).size;
  for (const d of w.drops.filter((q) => q.gear)) {
    w.hero.put(d.x, d.y);
    await new Promise((r) => setTimeout(r, 160));
  }
  return { n, bag: w.hero.bag, worn: w.hero.worn, level: w.hero.level, xp: w.hero.xp, coins: w.hero.coins, health: w.hero.maxHp };
});
console.log(JSON.stringify(got));
await g.wait(300);
await g.shot('b12-picked');
check('gear went into the bag', got.bag.length === got.n && got.n >= 3, got.n);
check('the hero levelled up', got.level > 1, got.level);
await g.page.evaluate(() => { window.fight.attack = false; window.game.world.hero.learn(window.game.world, 400); });
await g.wait(420);
await g.shot('b13-level');
await g.press(g.page.getByRole('button', { name: 'What you carry' }).first());
await g.wait(250);
await g.shot('b14-bag');
await g.press(g.page.getByRole('button', { name: 'Close', exact: true }));
check('the bag closes back into the game', await g.page.evaluate(() => window.game.mode === 'playing'));
check('no console errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
await g.browser.close();
finish();
