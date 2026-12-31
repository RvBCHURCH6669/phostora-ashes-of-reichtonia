// A made-up controller plays the game: menus, creator, talks, fighting, commands, bending spells, changing buttons. node tests/browser/gamepad.mjs desktop
import { check, finish, open } from './driver.mjs';
const size = process.argv[2] ?? 'desktop';
const g = await open(size);
const { page } = g;
const I = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 };
await page.evaluate(() => {
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0, shakes: 0 };
  pad.vibrationActuator = { playEffect: () => (pad.shakes++, Promise.resolve('complete')) };
  window.pad = pad;
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.padGone ? null : pad, null, null, null], configurable: true });
});
const hold = (b, on) => page.evaluate(([i, on]) => { const k = window.pad.buttons[i]; k.pressed = on; k.value = on ? 1 : 0; }, [I[b], on]);
const tap = async (b, n = 1) => { for (let i = 0; i < n; i++) { await hold(b, true); await g.wait(60); await hold(b, false); await g.wait(70); } };
const sticks = (lx = 0, ly = 0, rx = 0, ry = 0) => page.evaluate((a) => (window.pad.axes = a), [lx, ly, rx, ry]);
const focus = () => page.evaluate(() => { const e = document.activeElement; return `${e?.textContent?.trim().slice(0, 40)}|${e?.dataset?.key ?? ''}`; });
/** Steers the highlight toward something on the page, as somebody who looks at the screen would. */
const seek = async (css, most = 40) => {
  const path = [];
  for (let i = 0; i < most; i++) {
    const way = await page.evaluate((css) => {
      const e = document.activeElement;
      const to = document.querySelector(css);
      if (!to) return 'gone';
      if (e === to) return 'there';
      const a = e.getBoundingClientRect(), b = to.getBoundingClientRect();
      const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
      return Math.abs(dy) > 12 ? (dy > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left';
    }, css);
    if (way === 'there') return { ok: true, path };
    if (way === 'gone') break;
    await tap(i % 9 === 8 ? (way === 'down' || way === 'up' ? 'right' : 'down') : way);
    path.push(`${way}:${await focus()}`);
  }
  return { ok: false, path };
};
const S = (f) => page.evaluate(`(${f})(window.game, window.game.world?.hero)`);

// ---- Title and creator
await tap('down');
check('a press turns the game into controller mode', await page.evaluate(() => document.body.classList.contains('usingpad') && window.game.input.device === 'gamepad'));
for (let i = 0; i < 6 && !/New Game/i.test(await focus()); i++) await tap(i < 3 ? 'up' : 'down');
check('something is marked on the title', /New Game/i.test(await focus()), await focus());
await g.shot('pad-title');
await tap('a');
await page.waitForSelector('.creator');
await g.wait(500);
const tab = () => page.evaluate(() => document.querySelector('.creator [role=tab][aria-selected=true]')?.dataset.key);
const first = await tab();
await tap('rb');
const second = await tab();
await tap('lb');
check('LB and RB change the creator tabs', first !== second && (await tab()) === first, `${first} ${second}`);
for (let i = 0; i < 9 && (await tab()) !== 'tab-stats'; i++) await tap('rb');
const left = () => page.evaluate(() => Number(document.querySelector('.cleft b')?.textContent));
const had = await left();
const minus = await seek('[data-key="str-1"]');
await tap('a');
const spent = (await left()) !== had;
check('points can be moved with the controller', spent, `${had} to ${await left()} ${spent ? '' : minus.path.join(' > ')}`);
await g.shot('pad-creator');
await tap('b');
await g.wait(300);
check('B goes back to the title', await page.evaluate(() => !document.querySelector('.creator')?.getClientRects().length));

// ---- Playing
const go = async (area, place, job, extra = {}) => {
  await page.evaluate(async ([area, place, job, extra]) => {
    const { plainCharacter } = await import('/src/core/character.ts');
    const c = plainCharacter(job, 'reichtonian', 'm');
    c.name = 'Tessa Vale';
    if (job === 'sorcerer') c.path = 'storm';
    const d = window.game.fresh(c, area);
    d.checkpoint = place;
    d.flags = { stirred: true, stood: true };
    d.player.powers = { learned: 2 };
    Object.assign(d.player, extra);
    window.game.go(d);
  }, [area, place, job, extra]);
  await page.waitForFunction((a) => window.game.world?.map.data.id === a && window.game.mode === 'playing', area, { timeout: 40000 });
  await g.wait(700);
};
await go('tripolis_street', 'plaza', 'fighter', { hp: 40 });
const at = await S('(G, h) => ({ x: h.x, y: h.y })');
await sticks(1, 0);
await g.wait(500);
const to = await S('(G, h) => ({ x: h.x, y: h.y })');
check('the left stick walks', to.x - at.x > 1, `${(to.x - at.x).toFixed(1)} m`);
await sticks(-1, 0, 1, 0);
await g.wait(450);
const fight = await S('(G, h) => ({ x: h.x, angle: h.angle, swing: h.swing, cool: h.attackCooldown })');
check('the right stick turns the hero one way while the feet go the other, and nothing strikes', fight.x < to.x && Math.abs(fight.angle) < 0.3 && fight.swing <= 0 && fight.cool <= 0, JSON.stringify(fight));
await sticks(0.1, 0.05);
await g.wait(250);
const still = await S('(G, h) => h.x');
await g.wait(300);
check('a trembling stick does nothing', Math.abs((await S('(G, h) => h.x')) - still) < 0.05);
await sticks();
await tap('x');
check('X drinks', (await S('(G, h) => h.potions')) === 2);
await tap('b');
check('B rolls', await S('(G, h) => h.dodgeCooldown > 0'));
await g.wait(700);
await tap('rb');
check('RB is the light attack', await S('(G, h) => h.swing > 0 || h.attackCooldown > 0'));
await g.wait(900); await tap('rt');
check('RT is the heavy attack', await S('(G, h) => h.heavyCooldown > 0'));
await g.wait(700); await tap('lb');
check('LB is the first ability', await S('(G, h) => h.powers.cool[0] > 0'));
await tap('lt');
check('LT is the second ability', await S('(G, h) => h.powers.cool[1] > 0 || h.powers.on("action_surge")'));
await page.evaluate(() => window.game.world.hero.setLevel(5));
await tap('y');
check('Y is the special', await S('(G, h) => h.powers.cool[2] > 0'));
await page.evaluate(() => { const w = window.game.world; const a = w.spawn('hell_thrall', w.hero.x + 3, w.hero.y); a.hp = a.maxHp = 5000; a.alert = true; });
await g.wait(300); await tap('rs'); await g.wait(80);
check('the right stick click locks on', await S('(G, h) => !!h.lock'));
await tap('rs');
await page.evaluate(() => window.game.world.foes().forEach((a) => (a.gone = true)));
await tap('left'); await tap('right'); await g.wait(100);
check('the cross commands the companion', (await S('(G) => G.world.crew()[0]?.brain.told?.kind')) === 'hold');
const span = await S('(G) => G.hud.map.span'); await tap('ls');
check('the left stick click zooms the map', (await S('(G) => G.hud.map.span')) !== span);
check('the hotbar shows controller buttons', await page.evaluate(() => [...document.querySelectorAll('.hotbar .glyph')].map((e) => e.textContent).join(' ')) === 'RB RT LB LT Y B X →', await page.evaluate(() => [...document.querySelectorAll('.hotbar .glyph')].map((e) => e.textContent).join(' ')));
await g.shot('pad-play');
const shakes = await S('() => window.pad.shakes');
await page.evaluate(() => { const w = window.game.world; w.strike(w.hero, { amount: 40, x: w.hero.x - 1, y: w.hero.y, knock: 1, by: null }); });
await g.wait(200);
check('a big blow shakes the controller', (await S('() => window.pad.shakes')) > shakes);
await tap('back'); await g.wait(500);
check('Back opens the map', (await page.locator('.mapscreen').count()) === 1);
await tap('b'); await g.wait(300);
await page.evaluate(() => window.game.openSheet()); await g.wait(500);
await tap('rb'); await g.wait(200);
check('RB turns to the companion', (await page.locator('.sheet').innerText()).includes('Legion Shield'));
await tap('b'); await g.wait(250);
check('and B closes it', await S('(G) => G.mode === "playing"'));
await tap('start'); await g.wait(250);
check('Start pauses', await S('(G) => G.mode === "paused"'));

// ---- The page with every button
for (let i = 0; i < 9 && !/^Settings/.test(await focus()); i++) await tap('down');
await tap('a'); await g.wait(200);
for (let i = 0; i < 40 && !/See and change/.test(await focus()); i++) await tap('down');
await tap('a'); await g.wait(300);
check('Controls page', (await page.locator('.padpic').count()) === 1);
await g.shot('pad-controls');
const way = await seek('[data-pad=potion]');
await tap('a'); await g.wait(260); await tap('b'); await g.wait(200);
const set = await page.evaluate(() => JSON.parse(localStorage.getItem('phostora-ashes.settings') ?? '{}').pad);
check('buttons can be changed, and swap', set?.potion === 'b' && set?.dodge === 'x', set?.potion ? '' : way.path.join(' > '));
await seek('.controls input[type=range]');
const v = await page.evaluate(() => document.activeElement.value);
await tap('right');
check('left and right move a slider', (await page.evaluate(() => document.activeElement.value)) !== v);
await tap('b'); await g.wait(120); await tap('b'); await g.wait(120); await tap('start'); await g.wait(200);
check('back in the game', await S('(G) => G.mode === "playing"'));

// ---- Bending spells with the cross
await go('tripolis_street', 'plaza', 'sorcerer');
await tap('lb'); await g.wait(200);
check('LB opens the bending menu', (await page.locator('.picker').count()) === 1);
await g.shot('pad-meta');
await tap('up'); await g.wait(150);
check('up takes the middle one', (await page.locator('.picker').count()) === 0 && (await S('(G, h) => h.powers.bent?.id ?? h.powers.bent')) !== null, String(await S('(G, h) => JSON.stringify(h.powers.bent)')));

// ---- A talk
await go('athanor', 'pier', 'bard');
await page.evaluate(() => { const G = window.game; G.director.meanwhile(G.director.talk('gardener')); });
await page.waitForSelector('.talk');
await g.wait(300); await tap('a'); await g.wait(300);
check('an answer is marked', await page.evaluate(() => document.activeElement?.matches('.tanswer')));
await tap('down');
check('the cross moves between answers', await page.evaluate(() => document.activeElement === document.querySelectorAll('.tanswer')[1]));
await tap('a'); await g.wait(250);
check('A chooses', await S('(G) => G.director.flags.honesty === 1'));
await tap('a', 2); await g.wait(200);

// ---- Other makers, and back to keys
await page.evaluate(() => { window.padGone = true; window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: window.pad })); });
await g.wait(100);
check('without the controller the keys are back', (await S('(G) => G.input.device')) === 'keyboard');
await page.evaluate(() => { window.pad.id = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'; window.padGone = false; });
await tap('ls'); await g.wait(150);
check('PlayStation signs on a PlayStation controller', (await page.evaluate(() => document.querySelector('.hotbar .glyph').textContent)) === 'R1', await page.evaluate(() => document.querySelector('.hotbar').textContent));
await page.mouse.move(300, 300); await page.mouse.move(420, 340); await g.wait(120);
check('the mouse takes over again', (await S('(G) => G.input.device')) === 'keyboard' && (await page.evaluate(() => document.querySelectorAll('.hotbar .glyph').length)) === 0);
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 400));
await g.browser.close();
finish();
