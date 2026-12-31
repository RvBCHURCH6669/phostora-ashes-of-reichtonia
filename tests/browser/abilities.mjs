// Presses both abilities of every class with real touches or keys, and photographs them.
// node tests/browser/abilities.mjs phone 0 (first, second or third group of three)
import { check, finish, open } from './driver.mjs';
const [size = 'phone', group = '0'] = process.argv.slice(2);
const ALL = [
  ['fighter', 'reichtonian', 'm', 'shield'], ['barbarian', 'minotaur', 'm', ''], ['paladin', 'reichtonian', 'f', ''],
  ['rogue', 'goblin', 'f', ''], ['ranger', 'brandari', 'f', 'wolf'], ['wizard', 'lowell', 'f', ''],
  ['sorcerer', 'dragonborn', 'm', 'storm'], ['cleric', 'dwarf', 'f', ''], ['bard', 'half_elf', 'm', ''],
];
const g = await open(size);
const { page } = g;
const touch = size !== 'desktop';
const use = async (slot) => (touch ? page.locator(`.tbtn[data-id="attack${slot + 2}"]`).tap() : page.keyboard.press(`Digit${slot + 2}`));
const hero = (f) => page.evaluate(`(() => { const w = window.game.world, h = w.hero, P = h.powers; return (${f})(h, P, w); })()`);
const ring = (n = 6, id = 'hell_thrall') => page.evaluate(([n, id]) => {
  const w = window.game.world;
  w.foes().forEach((a) => { a.dead = 99; });
  for (let i = 0; i < n; i++) {
    const q = (i / n) * 6.283 + 0.4;
    const a = w.spawn(id, w.hero.x + Math.cos(q) * 2.6, w.hero.y + Math.sin(q) * 2.4);
    a.hp = a.maxHp = 900;
    a.alert = true;
  }
}, [n, id]);
for (const [job, people, body, path] of ALL.slice(Number(group) * 3, Number(group) * 3 + 3)) {
  await page.evaluate(async ([job, people, body, path]) => {
    const { plainCharacter } = await import('/src/core/character.ts');
    const c = plainCharacter(job, people, body);
    c.name = `${people} ${job}`;
    if (path) c.path = path;
    window.game.go(window.game.fresh(c, 'proving_ground'));
  }, [job, people, body, path]);
  await page.waitForFunction((n) => window.game.mode === 'playing' && window.game.world?.hero.name === n, `${people} ${job}`, { timeout: 25000 });
  await page.evaluate(() => { const { world, director, hud } = window.game; director.finished = true; Object.defineProperty(world, 'god', { get: () => true, set: () => undefined }); hud.bannerEl.classList.remove('show'); world.hero.put(23, 18); });
  if (!touch) await page.mouse.move(900, 330);
  await g.wait(200);
  await ring();
  await g.wait(250);
  const shot = (n) => g.shot(`a-${job}-${n}`);
  if (job === 'fighter') {
    await page.evaluate(() => { window.game.world.hero.hp = 30; });
    await use(1);
    await g.wait(450);
    await shot(1);
    await g.wait(1900);
    check('Second Wind heals', await hero('(h) => h.hp === h.maxHp'));
    await use(2);
    await g.wait(300);
    await shot(2);
    check('Action Surge runs', await hero('(h, P) => P.on("action_surge")'));
  } else if (job === 'barbarian') {
    await use(1);
    await g.wait(280);
    await shot(1);
    await use(2);
    await g.wait(400);
    await shot(2);
    check('Rage and Reckless Attack run', await hero('(h, P) => P.on("rage") && P.on("reckless_attack")'));
  } else if (job === 'paladin') {
    await page.evaluate(() => { const h = window.game.world.hero; h.hp = 40; h.powers.charges = 2; });
    await use(1);
    await g.wait(180);
    await shot(1);
    check('Lay on Hands heals', await hero('(h) => h.hp > 70'));
    await use(2);
    await g.wait(250);
    check('Holy Smite is ready', await hero('(h, P) => P.on("holy_smite") && P.charges === 1'));
    await page.evaluate(() => { const w = window.game.world; const a = w.foes()[0]; a.put(w.hero.x + 1.1, w.hero.y); w.hero.land(w, a, 10, 2, w.hero.x, w.hero.y); });
    await g.wait(110);
    await shot(2);
  } else if (job === 'rogue') {
    await use(1);
    await g.wait(150);
    check('Cutthroat is ready', await hero('(h, P) => P.on("cutthroat")'));
    await use(2);
    await g.wait(700);
    await shot(2);
    const v = await hero('(h, P, w) => ({ hidden: h.hidden, alert: w.foes().filter((a) => a.alert).length, left: P.live.get("vanish"), cool: P.cool[1] })');
    check('Vanish hides', v.hidden && v.alert === 0, JSON.stringify(v));
  } else if (job === 'ranger') {
    await use(1);
    await g.wait(220);
    await shot(1);
    await g.wait(500);
    check('the wolf leapt', await hero('(h, P, w) => P.cool[0] > 5 && w.foes().some((a) => a.on.has("bleeding") || a.stunned > 0)'));
    await use(2);
    await page.evaluate(() => { const w = window.game.world; w.spawn('hellhound', 12, 6); w.spawn('imp', 37, 27); });
    await g.wait(500);
    await shot(2);
  } else if (job === 'wizard') {
    await page.evaluate(() => { const P = window.game.world.hero.powers; for (const s of ['lightning', 'roots', 'venom']) P.learn(s); });
    await use(1);
    await g.wait(200);
    check('the spell menu opens and the world waits', await page.locator('.picker').isVisible());
    await shot('menu');
    const fit = await page.evaluate(() => { const r = document.querySelector('.picker').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
    check('and fits the screen', fit);
    if (touch) await page.locator('.pchoice', { hasText: 'Chain Lightning' }).tap();
    else await page.keyboard.press('Digit5');
    await g.wait(100);
    check('a spell is chosen', (await hero('(h, P) => P.spell')) === 'lightning');
    for (const s of ['lightning', 'frost', 'roots', 'venom', 'bolt', 'ward']) {
      await ring(6);
      await page.evaluate((s) => { const w = window.game.world, h = w.hero; h.mana = h.maxMana; h.angle = 0.2; h.powers.choose(w, 0, s); }, s);
      await page.evaluate((s) => { window.casting?.(); if (s === 'ward') return; const { input } = window.game; const old = input.sample.bind(input); input.sample = () => ({ ...old(), aim: { x: 1, y: 0.15 }, pressed: new Set(['attack1']) }); window.casting = () => { input.sample = old; window.casting = null; }; }, s);
      await g.wait(s === 'venom' ? 900 : s === 'roots' ? 420 : 320);
      await shot(s);
    }
    await page.evaluate(() => { window.casting?.(); window.game.world.hero.mana = 3; });
    await use(2);
    await g.wait(120);
    check('Arcane Recovery', await hero('(h) => h.mana > 20'));
  } else if (job === 'sorcerer') {
    await use(1);
    await g.wait(200);
    await shot('menu');
    if (touch) await page.locator('.pchoice').nth(2).tap();
    else {
      await page.mouse.wheel(0, 100);
      await page.mouse.wheel(0, 100);
      await page.keyboard.press('Enter');
    }
    await g.wait(100);
    check('a spell is bent', (await hero('(h, P) => P.bent?.id')) === 'twinned');
    await use(2);
    await g.wait(300);
    check('Innate Sorcery runs', await hero('(h, P) => P.on("innate_sorcery")'));
    await page.evaluate(() => { const { input } = window.game; const old = input.sample.bind(input); input.sample = () => ({ ...old(), aim: { x: 1, y: 0 }, pressed: new Set(['attack1']) }); setTimeout(() => { input.sample = old; }, 700); });
    await g.wait(300);
    await shot(2);
  } else if (job === 'cleric') {
    await use(1);
    await g.wait(170);
    await shot(1);
    check('Channel Divinity frightens', await hero('(h, P, w) => w.foes().some((a) => a.on.has("feared"))'));
    await page.evaluate(() => { window.game.world.hero.hp = 30; });
    await use(2);
    await g.wait(150);
    await shot(2);
    check('Healing Word heals', await hero('(h) => h.hp > 45'));
  } else {
    await use(2);
    await g.wait(300);
    await shot(2);
    check('Vicious Mockery', await hero('(h, P, w) => !!h.bark && w.foes().some((a) => a.on.has("weakened"))'));
    await use(1);
    await g.wait(900);
    await shot(1);
    check('Inspiring Song plays', await hero('(h, P) => P.on("inspiring_song") && h.clip === "song"'));
  }
}
if (group === '0') {
  // By the fire
  await page.evaluate(() => { const w = window.game.world; w.foes().forEach((a) => { a.dead = 99; }); w.hero.put(26, 26.4); w.calm = 5; w.hero.hp = 20; });
  await g.wait(900);
  await g.shot('a-rest');
  if (touch) await page.locator('.tbtn[data-id="interact"]').tap();
  else await page.keyboard.press('KeyE');
  await g.wait(200);
  check('resting by the fire heals', await hero('(h) => h.hp === h.maxHp'));
}
check('no errors', !g.errors.length, g.errors.join(' | '));
await g.browser.close();
finish();
