// The last night, both ways out of it: "horn" waits for the sun, "dead" kills the Demon Lord with the debug command. After it the
// armies, the charge and what the save says have to be the same. node tests/browser/lastnight.mjs phone horn|dead
import { check, finish, open } from './driver.mjs';
const [size = 'phone', way = 'dead'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const until = (f, a, ms = 40000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
await page.evaluate(() => window.game.debugMenu.host.goTo('midstad/50/night50b'));
await until(() => window.game.mode === 'playing' && window.game.director?.place === 'night50b' && !window.game.world.scene, null, 60000);
// Lines go by on their own from here
const tap = setInterval(() => page.evaluate(() => window.game.talk.open && window.game.talk.advance()).catch(() => {}), 500);
await page.evaluate(() => { const w = window.game.world; w.hero.untouchable = true; w.hero.put(119, 150); });
check('the horde stands around the square', await page.evaluate(() => window.game.view.crowd.filter((c) => c.x > 0).length > 60));
await g.wait(1500);
await g.shot(`lastnight-${way}-a`);
if (way === 'dead') {
  await page.evaluate(() => window.game.debugMenu.host.weaken());
  // One percent is left, and the friends take care of it
  check('the Demon Lord can be killed', await until(() => { const b = window.game.world.boss(); return !b || !b.alive || b.hp < 1; }, null, 60000));
  await g.wait(1200);
  await g.shot('lastnight-dead-b');
} else {
  // Time flies, but the fight goes on
  await page.evaluate(() => { const G = window.game; window.fly = setInterval(() => { const w = G.world; for (const a of w.actors) if (a.team === 'hero') a.hp = a.maxHp; const b = w.boss(); if (b) b.hp = b.maxHp; if (!w.scene) for (let i = 0; i < 12; i++) G.tick(); }, 16); });
  check('the horn comes', await until(() => window.game.world.scene && !window.game.director.gauges.length, null, 90000));
  await page.evaluate(() => clearInterval(window.fly));
  check('and the Demon Lord still stands', await page.evaluate(() => window.game.world.actors.some((a) => a.kind === 'demon_lord' && a.alive)));
  await g.wait(1200);
  await g.shot('lastnight-horn-b');
}
check('no clock runs any more', await page.evaluate(() => !window.game.director.gauges.length && !window.game.director.goal));
check('the armies come', await until(() => window.game.outro?.count, null, 60000));
const save = await page.evaluate(() => { const d = window.game.saves.read('auto'); return { area: d.area, at: d.checkpoint, siege: d.flags.siege, level: d.title.level }; });
check('saved before the film, the same both ways', JSON.stringify(save) === JSON.stringify({ area: 'midstad', at: 'night60', siege: 60, level: 6 }), JSON.stringify(save));
const n = await page.evaluate(() => ({ ...window.game.outro.count }));
check('thousands of them, and two great armies', n.demons >= 1000 && n.reichtonia >= 350 && n.allies >= 200, JSON.stringify(n));
await g.wait(12500);
await g.shot(`lastnight-${way}-c`);
const fps = await page.evaluate(() => Math.round(window.game.loop.fps));
check('and it runs smoothly', fps >= (size === 'desktop' ? 45 : 28), `${fps} fps`);
if (way === 'dead') {
  // Somebody loads the save in the middle of the film: it begins again, and nothing of the old one is left
  await page.evaluate(() => { window.game.pause(); window.old = window.game.outro; window.game.go(window.game.saves.read('auto')); });
  check('a save can be loaded in the middle of it', await until(() => window.game.outro && window.game.outro !== window.old && window.game.outro.seconds < 6, null, 40000));
  await g.wait(1500);
}
await g.press(page.locator('.filmskip.on'));
check('it can be skipped, and the charge begins', await until(() => window.game.director.place === 'night60b' && window.game.director.goal && !window.game.world.scene, null, 40000));
await g.wait(900);
await g.shot(`lastnight-${way}-d`);
clearInterval(tap);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
