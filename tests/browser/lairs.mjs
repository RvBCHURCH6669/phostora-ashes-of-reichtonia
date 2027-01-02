// The three world bosses in a real browser. node tests/browser/lairs.mjs phone|desktop|pad crater|choir|mire look|warn|play|way|pad|speed
//   look: every part of the fight with pictures   play: in through the gate, over the line, fall, rewards, cooldown   speed: pictures a second
import { check, finish, open } from './driver.mjs';
const [size = 'phone', area = 'crater', what = 'look', quality = 'high'] = process.argv.slice(2);
const g = await open(size);
const { page, errors } = g;
const boss = { crater: 'lord_risen', choir: 'black_wing', mire: 'mire_lady' }[area];
await page.evaluate(async (q) => { const { changeSettings } = await import('/src/core/settings.ts'); changeSettings({ quality: q }); }, quality);
/** Somebody of level 25 with the best gear, in the open world, at a place of our choice. */
const start = (place, flags = {}, level = 25) => page.evaluate(async ({ area, place, flags, level }) => {
  const { stateAt } = await import('/src/admin/state.ts');
  const { plainCharacter } = await import('/src/core/character.ts');
  const d = stateAt({ area, place, open: true }, plainCharacter('fighter'), { level, tier: 4 });
  delete d.admin;
  Object.assign(d.flags, flags);
  window.game.go(d);
}, { area, place, flags, level });
const ready = () => page.waitForFunction((a) => window.game.mode === 'playing' && window.game.world?.map.data.id === a && !window.game.curtain.isDark, area, { timeout: 60000 });
const S = (f, a) => page.evaluate(f, a);
const fighting = () => page.waitForFunction(() => { const w = window.game.world; return w?.boss() && !w.scene; }, null, { timeout: 30000 });
const god = (on = true) => S((on) => Object.defineProperty(window.game.world, 'god', { get: () => on, set() {}, configurable: true }), on);

if (what === 'look') {
  await start('fight');
  await ready();
  await god();
  await page.waitForFunction(() => document.body.classList.contains('filming'), null, { timeout: 20000 });
  await g.wait(2600);
  await g.shot(`lair-${area}-0-hello`);
  await fighting();
  check('its name stands over the bar', (await page.locator('.boss-name').innerText()).length > 5, await page.locator('.boss-name').innerText());
  const seen = new Set();
  const red = {};
  for (const [part, share] of [[0, 1], [1, 0.6], [2, 0.3]]) {
    await S((k) => { const b = window.game.world.boss(); b.hp = Math.min(b.hp, b.maxHp * k); }, share);
    await page.waitForFunction((n) => window.game.world.boss()?.phase === n, part, { timeout: 20000 });
    // The first big warning of this part, half filled
    for (let i = 0; i < 2; i++) {
      await page.waitForFunction(() => { const w = window.game.world; return w.warnings.some((v) => v.owner?.boss && v.time > v.windup * 0.45 && v.time < v.windup * 0.8); }, null, { timeout: 15000, polling: 30 });
      await g.shot(`lair-${area}-${part + 1}-${i}`);
      await g.wait(900);
    }
  }
  const own = await page.evaluate(async (id) => { const { bosses } = await import('/src/core/data.ts'); return bosses[id].phases.length; }, boss);
  check('it has three parts', own === 3);
  await S(() => { const b = window.game.world.boss(); b.hp = 1; });
  await god(false);
  void seen; void red;
}

if (what === 'warn') {
  // Every attack once: does the ground or the body say so, and does the red star come where no shield helps?
  await start('fight');
  await ready();
  await god();
  await fighting();
  const names = await page.evaluate(async (id) => { const { bosses } = await import('/src/core/data.ts'); return Object.entries(bosses[id].attacks).map(([k, a]) => [k, !!a.unblockable, a.kind ?? k]); }, boss);
  for (const [name, unblockable, kind] of names) {
    const r = await page.evaluate(async ({ name, id }) => {
      const { bosses } = await import('/src/core/data.ts');
      const w = window.game.world;
      const b = w.boss();
      const P = bosses[id].phases;
      window.keep ??= P.map((p) => p.attacks);
      for (const p of P) p.attacks = [name];
      b.hp = b.maxHp;
      b.brain.interrupt?.(b, w);
      b.brain.script = null;
      b.brain.life = Object.getPrototypeOf(b.brain).life;
      b.high = b.aloft = b.untouchable = b.ghost = false;
      b.z = 0;
      w.warnings = [];
      w.hero.put(b.x + 3.4, b.y + 2.4);
      const out = { warned: false, star: false, ground: 0 };
      const t0 = performance.now();
      const old = w.emit.bind(w);
      w.emit = (e) => { if (e.type === 'danger') out.star = true; old(e); };
      await new Promise((res) => {
        const look = () => {
          for (const v of w.warnings) if (v.owner === b) { out.warned = true; out.ground = Math.max(out.ground, v.windup); if (v.unblockable) out.un = true; }
          if (out.warned && performance.now() - t0 > 2600 || performance.now() - t0 > 7000) return res();
          requestAnimationFrame(look);
        };
        look();
      });
      w.emit = old;
      return out;
    }, { name, id: boss });
    const helper = kind === 'call';
    check(`${name}: ${helper ? 'calls helpers' : unblockable ? 'warned, with the red star' : 'warned, a shield may stop it'}`, helper || (r.warned && r.star === unblockable && !!r.un === unblockable), JSON.stringify(r));
  }
}

if (what === 'play') {
  await start('start');
  await ready();
  await g.wait(1500);
  const lair = await page.evaluate(async (a) => (await import('/src/world/open.ts')).OPEN[a].boss, area);
  const here = await S(() => { const w = window.game.world; return { mark: w.marks.find((m) => m.kind === 'boss')?.name, waits: w.actors.some((a) => a.untouchable && a.team === 'folk' && Math.abs(a.y - 0) > 0), boss: !!w.boss() }; });
  check('the map says who lives here and how strong one should be', /25/.test(here.mark ?? ''), here.mark);
  check('it waits, and does not fight yet', !here.boss);
  await g.shot(`lair-${area}-gate`);
  // The sign
  await S((l) => window.game.world.hero.put(l.sign[0], l.sign[1] + 0.9), lair);
  await page.waitForFunction(() => window.game.world.use?.label === 'use.read', null, { timeout: 8000 });
  await S(() => window.game.world.use.act());
  await page.waitForSelector('.talk');
  await g.wait(1400);
  const lore = await S(() => window.game.talk.full);
  check('a sign tells its story', lore.length > 80 && /25/.test(lore), lore.slice(0, 70));
  await g.shot(`lair-${area}-sign`);
  await S(() => { const G = window.game.talk; while (G.open) { G.shown = 1e4; G.advance(); } });
  const over = () => S((l) => window.game.world.hero.put(l.gate[0], l.gate[1] - 3.2), lair);
  await over();
  await page.waitForSelector('.tanswer', { timeout: 15000 }).catch(() => undefined);
  await S(() => { window.game.talk.shown = 1e4; });
  await g.wait(300);
  const answers = await page.locator('.tanswer').allInnerTexts();
  check('before it begins one is asked', answers.length === 2, answers.join(' | '));
  await g.shot(`lair-${area}-ask`);
  await g.press(page.locator('.tanswer').nth(1));
  await g.wait(700);
  check('"Not yet" leads back over the line', await S((l) => !window.game.world.boss() && window.game.world.hero.y > l.gate[1] - 1.5, lair));
  const before = await S(() => localStorage.getItem('phostora-ashes.save.auto').length);
  await g.wait(900);
  await over();
  await page.waitForSelector('.tanswer', { timeout: 15000 });
  await S(() => { window.game.talk.shown = 1e4; });
  await g.wait(200);
  await g.press(page.locator('.tanswer').nth(0));
  await fighting();
  check('"Step over the line" begins the fight', before > 0);
  check('there is no saving in the fight', (await S(() => window.game.save('1'))) !== null);
  // Nobody can leave
  await S((l) => window.game.world.hero.put(l.ring.x, l.ring.y + l.ring.ry + 3), lair);
  await g.wait(700);
  check('nobody leaves the ring', await S((l) => { const h = window.game.world.hero; return Math.hypot((h.x - l.ring.x) / l.ring.rx, (h.y - l.ring.y) / l.ring.ry) < 1.03; }, lair));
  // ---- To fall, and to get up again
  await S(() => { const w = window.game.world; w.boss().hp *= 0.5; w.hero.hp = 1; w.kill(w.hero); });
  await page.waitForSelector('.fallen', { timeout: 15000 });
  await g.press(page.locator('.fallen .crimson'));
  await g.wait(600);
  await ready();
  await g.wait(1200);
  const up = await S((l) => { const w = window.game.world; return { boss: !!w.boss(), far: Math.hypot(w.hero.x - l.gate[0], w.hero.y - l.gate[1]), hp: w.hero.hp / w.hero.maxHp }; }, lair);
  check('whoever falls gets up in front of the line, and it waits again', !up.boss && up.far < 4 && up.hp > 0.7, JSON.stringify(up));
  // ---- To win
  await g.wait(600);
  await over();
  await page.waitForSelector('.tanswer', { timeout: 15000 });
  await S(() => { window.game.talk.shown = 1e4; });
  await g.wait(200);
  await g.press(page.locator('.tanswer').nth(0));
  await fighting();
  check('it has all its health again', await S(() => window.game.world.boss().hp === window.game.world.boss().maxHp));
  const had = await S(() => ({ coins: window.game.world.hero.coins, bag: [...window.game.world.hero.bag] }));
  await god();
  await S(() => { const w = window.game.world; const b = w.boss(); b.hp = 2; b.untouchable = false; w.strike(b, { amount: 9e5, x: w.hero.x, y: w.hero.y, knock: 0, by: w.hero, pierce: true }); });
  await page.waitForFunction(() => window.game.world.drops.length > 8 || window.game.world.hero.coins > 900, null, { timeout: 30000 });
  await g.wait(500);
  await g.shot(`lair-${area}-won`);
  // Everything is picked up by walking over it
  for (let i = 0; i < 14; i++) await S(() => { const w = window.game.world; const d = w.drops.find((x) => x.age > 0.6); if (d) w.hero.put(d.x, d.y); }).then(() => g.wait(260));
  await g.wait(3200);
  const got = await S((had) => { const h = window.game.world.hero; return { coins: h.coins - had.coins, gear: h.bag.filter((x) => !had.bag.includes(x)) }; }, had);
  const item = await page.evaluate(async (id) => { const { bosses, gear } = await import('/src/core/data.ts'); const i = bosses[id].reward.item; return { id: i, name: gear.get(i).name }; }, boss);
  check('gold and the one piece that only it has', got.coins > 800 && got.gear.includes(item.id), `${got.coins} coins, ${item.name}`);
  check('its name says that it comes from a boss', /\(Boss\)/.test(item.name));
  const save = await S(() => JSON.parse(JSON.parse(localStorage.getItem('phostora-ashes.save.auto')).flags.world));
  check('the save remembers the victory', save.fell[Object.keys(save.fell)[0]]?.n === 1, JSON.stringify(save.fell));
  await over();
  await g.wait(1500);
  check('it is away for a while', await S(() => !window.game.world.boss() && !document.querySelector('.tanswer')));
  // Twenty minutes later
  const played = save.played + 21;
  await start('start', { world: JSON.stringify({ ...save, played }) });
  await g.wait(500);
  await ready();
  await g.wait(1000);
  await over();
  await page.waitForSelector('.tanswer', { timeout: 15000 });
  await S(() => { window.game.talk.shown = 1e4; });
  await g.wait(200);
  await g.press(page.locator('.tanswer').nth(0));
  await fighting();
  await god();
  const c0 = await S(() => window.game.world.hero.coins);
  await S(() => { const w = window.game.world; const b = w.boss(); b.hp = 2; b.untouchable = false; w.strike(b, { amount: 9e5, x: w.hero.x, y: w.hero.y, knock: 0, by: w.hero, pierce: true }); });
  await page.waitForFunction(() => window.game.world.drops.length > 8, null, { timeout: 30000 });
  const again = await S(() => ({ coins: window.game.world.drops.filter((d) => d.kind === 'coin').reduce((n, d) => n + (d.n ?? 1), 0), gear: window.game.world.drops.filter((d) => d.kind === 'gear').length }));
  check('after 20 minutes it is back, and gives less', again.coins + (await S(() => window.game.world.hero.coins)) - c0 < 500 && again.gear === 0, JSON.stringify(again));
}

if (what === 'way') {
  // From the ordinary country to the arena, on foot
  const from = { crater: 'old_road', choir: 'pass', mire: 'march' }[area];
  await page.evaluate(async ({ from }) => {
    const { stateAt } = await import('/src/admin/state.ts');
    const { plainCharacter } = await import('/src/core/character.ts');
    const d = stateAt({ area: from, place: 'start', open: true }, plainCharacter('fighter'), { level: 9, tier: 2 });
    delete d.admin;
    window.game.go(d);
  }, { from });
  await page.waitForFunction((a) => window.game.mode === 'playing' && window.game.world?.map.data.id === a && !window.game.curtain.isDark, from, { timeout: 90000 });
  const e = await page.evaluate(async ({ from, area }) => (await import('/src/world/open.ts')).OPEN[from].exits.find((x) => x.to === area), { from, area });
  await god();
  // First the area says its own name
  await g.wait(4200);
  const near = { x: e.in[0], y: e.in[1] };
  await S((p) => window.game.world.hero.put(p.x, p.y), near);
  await page.waitForFunction(() => [...document.querySelectorAll('.levelup')].some((x) => /25/.test(x.textContent)), null, { timeout: 8000 }).catch(() => undefined);
  check('whoever comes near is told how dangerous it is', await S(() => [...document.querySelectorAll('.levelup')].some((x) => /level 25, you are 9/.test(x.textContent))), await S(() => document.querySelector('.levelup')?.textContent ?? 'nothing'));
  await g.shot(`lair-${area}-way`);
  check('the map has a skull there', await S(() => window.game.world.marks.some((m) => m.kind === 'boss')));
  if (size === 'desktop') {
    await page.keyboard.press('KeyM');
    await g.wait(900);
    await g.shot(`lair-${area}-map`);
    await page.keyboard.press('KeyM');
    await g.wait(300);
  }
  // The last steps with the keys or the stick
  await page.evaluate((e) => {
    const { input } = window.game;
    const old = input.sample.bind(input);
    input.sample = () => { const i = old(); const h = window.game.world?.hero; if (!h || window.game.world.scene) return i; const a = Math.atan2(e.at[1] - h.y, e.at[0] - h.x); return { ...i, move: { x: Math.cos(a), y: Math.sin(a) * 0.75 } }; };
  }, e);
  check('and one can walk there', await page.waitForFunction((a) => window.game.world?.map.data.id === a && window.game.mode === 'playing', area, { timeout: 60000 }).then(() => true, () => false));
}

if (what === 'pad') {
  // The whole fight with a controller: in over the line, yes with A, strike, roll, potion
  const I = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, start: 9 };
  await page.evaluate(() => {
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
    window.pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
  });
  const tap = (b) => page.evaluate(async (i) => { const k = window.pad.buttons[i]; k.pressed = true; k.value = 1; await new Promise((r) => setTimeout(r, 70)); k.pressed = false; k.value = 0; await new Promise((r) => setTimeout(r, 60)); }, I[b]);
  await start('start');
  await ready();
  await g.wait(1200);
  const lair = await page.evaluate(async (a) => (await import('/src/world/open.ts')).OPEN[a].boss, area);
  await S((l) => window.game.world.hero.put(l.gate[0], l.gate[1] + 0.5), lair);
  await S(() => (window.pad.axes = [0, -1, 0, 0]));
  await page.waitForSelector('.tanswer', { timeout: 20000, state: 'attached' }).catch(() => undefined);
  await S(() => (window.pad.axes = [0, 0, 0, 0]));
  check('the stick leads over the line, and the question comes', (await page.locator('.tanswer').count()) === 2);
  // The first press may only put the highlight on the answers
  for (let i = 0; i < 4 && (await page.locator('.tanswer').count()); i++) { await tap('a'); await g.wait(250); }
  await fighting();
  check('A says yes', true);
  await god();
  // Toward it, and strike
  await page.evaluate(() => { window.steer = setInterval(() => { const w = window.game.world, b = w?.boss(); if (!b) return void (window.pad.axes = [0, 0, 0, 0]); const h = w.hero; const d = b.gap(h.x, h.y); const a = Math.atan2(b.y - h.y, b.x - h.x); window.pad.axes = d > 1.1 ? [Math.cos(a), Math.sin(a), 0, 0] : [0, 0, 0, 0]; }, 60); });
  const buttons = await S(() => Object.fromEntries(['attack1', 'attack2', 'dodge', 'potion'].map((a) => [a, window.game.pad.buttonOf?.(a) ?? null])));
  for (const share of [1, 0.6, 0.3]) {
    await S((k) => { const b = window.game.world.boss(); b.hp = Math.min(b.hp, b.maxHp * k); }, share);
    const before = await S(() => window.game.world.boss().hp);
    for (let i = 0; i < 26; i++) await tap(['rb', 'rb', 'rt', 'rb', 'x', 'rb'][i % 6]);
    const after = await S(() => window.game.world.boss()?.hp ?? 0);
    check(`part ${[1, 0.6, 0.3].indexOf(share) + 1}: the controller hurts it`, after < before, `${Math.round(before)} to ${Math.round(after)}`);
  }
  void buttons;
  await g.shot(`lair-${area}-pad`);
}

if (what === 'speed') {
  await start('fight');
  await ready();
  await god();
  await fighting();
  for (const share of [1, 0.6, 0.3]) {
    await S((k) => { const b = window.game.world.boss(); b.hp = Math.min(b.hp, b.maxHp * k); }, share);
    await g.wait(1200);
    const r = await S(() => new Promise((res) => { const d = []; let last = performance.now(); const t0 = last; const f = (t) => { d.push(t - last); last = t; if (t - t0 < 7000) requestAnimationFrame(f); else { d.sort((a, b) => a - b); res({ fps: Math.round((d.length / (t - t0)) * 1000), worst: Math.round(d.at(-1)), p95: Math.round(d[Math.floor(d.length * 0.95)]) }); } }; requestAnimationFrame(f); }));
    check(`${quality}, part ${[1, 0.6, 0.3].indexOf(share) + 1}: smooth enough`, r.fps >= (size === 'desktop' ? 45 : 26), `${r.fps} pictures a second, 95 of 100 within ${r.p95} ms, longest ${r.worst} ms`);
  }
}
check('no errors', errors.filter((x) => !/audio device/.test(x)).length === 0, errors[0]?.slice(0, 300) ?? '');
await g.browser.close();
finish();
