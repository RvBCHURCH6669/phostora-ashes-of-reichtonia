// Five attacks, by key, by thumb and by controller. Each press is one blow, and nothing strikes by itself. node tests/browser/controls.mjs phone|desktop|pad
import { check, finish, open } from './driver.mjs';
const how = process.argv[2] ?? 'desktop';
const size = how === 'phone' ? 'phone' : 'desktop';
const g = await open(size);
const { page } = g;
const PAD = { attack1: 5, attack2: 7, attack3: 4, attack4: 6, attack5: 3, dodge: 1, potion: 2, lock: 11 };
const KEY = { attack1: 'Digit1', attack2: 'Digit2', attack3: 'Digit3', attack4: 'Digit4', attack5: 'Digit5', dodge: 'Space', potion: 'KeyR', lock: 'Tab' };
if (how === 'pad') await page.evaluate(() => {
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
  window.pad = pad;
  Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
});
const press = async (a, long = 60) => {
  if (how === 'pad') {
    await page.evaluate(([i, on]) => { const k = window.pad.buttons[i]; k.pressed = on; k.value = on ? 1 : 0; }, [PAD[a], true]);
    await g.wait(long);
    await page.evaluate((i) => { const k = window.pad.buttons[i]; k.pressed = false; k.value = 0; }, PAD[a]);
  } else if (how === 'phone') {
    const b = await page.locator(`.tbtn[data-id=${a}]`).boundingBox();
    await g.finger(5, b.x + b.width / 2, b.y + b.height / 2);
    await g.wait(long);
    await g.lift(5);
  } else {
    await page.keyboard.down(KEY[a]);
    await g.wait(long);
    await page.keyboard.up(KEY[a]);
  }
};
await page.evaluate(async () => {
  const { plainCharacter } = await import('/src/core/character.ts');
  const c = plainCharacter('fighter', 'reichtonian', 'm');
  c.name = 'Tessa Vale';
  const d = window.game.fresh(c, 'proving_ground');
  d.title.level = 6;
  window.game.go(d);
});
await page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 40000 });
await page.evaluate(() => {
  const { world: w, director, hud } = window.game;
  director.finished = true;
  hud.bannerEl.classList.remove('show');
  w.hero.put(23, 18);
  Object.defineProperty(w, 'god', { get: () => true, set() {} });
  const a = w.spawn('hell_thrall', 24.3, 18);
  a.brain = null; a.hp = a.maxHp = 9e5; a.alert = true; Object.assign(a, { weight: 1e6 });
  window.blows = []; window.powers = [];
  const old = w.emit.bind(w);
  w.emit = (e) => { if (e.type === 'swing' && e.actor === w.hero) window.blows.push(e.heavy ? 'heavy' : 'light'); if (e.type === 'power') window.powers.push(e.id); old(e); };
});
if (how === 'pad') await page.evaluate(() => { window.pad.axes = [0.9, 0, 0, 0]; setTimeout(() => (window.pad.axes = [0, 0, 0, 0]), 60); });
await g.wait(300);
const seen = () => page.evaluate(() => ({ blows: [...window.blows], powers: [...window.powers] }));
const clear = () => page.evaluate(() => { window.blows.length = window.powers.length = 0; });
// ---- Aiming alone does nothing
if (how === 'pad') await page.evaluate(() => (window.pad.axes = [0, 0, 1, 0]));
else if (how === 'phone') { await g.finger(2, 520, 200); await g.finger(2, 575, 200); } else { await page.mouse.move(900, 400); await page.mouse.move(940, 380); }
await g.wait(1600);
let s = await seen();
check('aiming alone never strikes', s.blows.length + s.powers.length === 0, JSON.stringify(s));
await g.shot(`controls-${how}`);
if (how === 'pad') await page.evaluate(() => (window.pad.axes = [0, 0, 0, 0]));
if (how === 'phone') await g.lift(2);
// ---- A long press is still one blow
await press('attack1', 1200);
await g.wait(300);
s = await seen();
check('attack 1: held for a second, one light blow', s.blows.join() === 'light', JSON.stringify(s));
await clear();
for (let i = 0; i < 3; i++) { await press('attack1'); await g.wait(430); }
s = await seen();
check('three presses, three blows', s.blows.length === 3, JSON.stringify(s));
await clear();
await g.wait(300);
await press('attack2');
await g.wait(900);
s = await seen();
check('attack 2: one heavy blow', s.blows.join() === 'heavy', JSON.stringify(s));
await clear();
await page.evaluate(() => { window.game.world.hero.hp = 40; });
await press('attack3');
await g.wait(200);
await press('attack4');
await g.wait(200);
s = await seen();
check('attacks 3 and 4: the two abilities, once each', s.powers.join() === 'second_wind,action_surge', JSON.stringify(s));
await clear();
await press('attack5');
await g.wait(1300);
s = await seen();
check('attack 5: the special', s.powers.join() === 'blade_storm' && s.blows.length >= 4, JSON.stringify(s));
const cool = await page.evaluate((touch) => [...document.querySelectorAll(touch ? '.tbtn' : '.slot-box')].filter((e) => parseFloat(e.style.getPropertyValue('--cool')) > 20).length, how === 'phone');
check('the buttons that wait are dark', cool >= 2, `${cool} buttons`);
await g.shot(`controls-${how}-cool`);
await page.evaluate(() => { window.game.world.hero.angle = 0; });
await press('lock');
await g.wait(150);
check('one enemy can be kept in sight', await page.evaluate(() => !!window.game.world.hero.lock));
await g.shot(`controls-${how}-lock`);
await press('dodge');
await g.wait(80);
check('and the roll still rolls', await page.evaluate(() => window.game.world.hero.dodgeCooldown > 0));
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
