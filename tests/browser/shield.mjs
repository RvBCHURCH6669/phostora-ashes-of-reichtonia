// The shield: blocks from the front, none from behind, parry, no breath left, too big to block, lock-on, and a long fight. node tests/browser/shield.mjs desktop|phone
import { check, finish, open } from './driver.mjs';
const [size = 'desktop'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const S = (f, a) => page.evaluate(`(${f})(window.game, window.game.world, window.game.world?.hero, ${JSON.stringify(a ?? null)})`);
await page.evaluate(() => void window.game.debugMenu.host.goTo('proving_ground'));
await page.waitForFunction(() => window.game.mode === 'playing' && window.game.world?.map.data.id === 'proving_ground', null, { timeout: 60000 });
await S('(G, w, h) => { G.director = { tick() {}, goal: "", wave: 0 }; for (const a of w.foes()) w.kill(a); h.setLevel(8); }');
await g.wait(900);
const has = await S('(G, w, h) => ({ chance: h.blockChance, sign: getComputedStyle(document.querySelector(".guard")).display !== "none" })');
check('a fighter has a shield, and the sign stands beside the stamina', has.chance >= 0.75 && has.sign, JSON.stringify(has));
/** So many blows from one side, `angle` away from where the hero looks. */
const blows = (angle, n = 60, more = {}) => S(`(G, w, h, a) => {
  const foe = w.actors.find((q) => q.kind === 'hell_thrall' && q.alive) ?? w.spawn('hell_thrall', h.x + 2, h.y);
  foe.brain = null;
  let stopped = 0;
  for (let i = 0; i < a.n; i++) {
    h.hp = h.maxHp; if (!a.empty) h.stamina = h.maxStamina; else h.stamina = 0;
    const q = h.angle + a.angle;
    if (!w.strike(h, { amount: 9, x: h.x + Math.cos(q), y: h.y + Math.sin(q), knock: 0, by: null, ...a.more })) stopped++;
  }
  return stopped;
}`, { angle, n, more, empty: more.empty });
const front = await blows(0);
check('most blows from the front are blocked', front > 34 && front < 58, `${front} of 60`);
check('none from behind', (await blows(Math.PI)) === 0);
check('none without breath', (await blows(0, 60, { empty: true })) === 0);
check('none that is too big', (await blows(0, 60, { unblockable: true })) === 0);
check('no fire', (await blows(0, 60, { kind: 'fire' })) === 0);
/** One picture of a block or a parry, from a real demon that stands in front. */
const picture = async (parry) => {
  for (let i = 0; i < 30; i++) {
    const how = await S(`(G, w, h, parry) => {
      for (const a of w.foes()) a.gone = true;
      h.hp = h.maxHp; h.stamina = h.maxStamina; h.lock = null;
      h.put(23, 17); h.angle = 0;
      const a = w.spawn('hell_thrall', 24.2, 17);
      a.brain = null; a.angle = Math.PI; a.play('attack', 1, true);
      h.looks.length = 0;
      if (parry) h.looks.push(Math.PI, Math.PI);
      w.events.length = 0;
      w.strike(h, { amount: 9, x: a.x, y: a.y, knock: 2, by: a });
      const e = w.events.find((q) => q.type === 'block');
      return e ? (e.parry ? (a.stunned > 0.5 ? 'parry, and it staggers' : 'parry') : 'block') : '';
    }`, parry);
    if (how) { await g.wait(70); await g.shot(parry ? 'parry' : 'block'); return how; }
    await g.wait(60);
  }
  return '';
};
check('a block', (await picture(false)) === 'block');
await g.wait(300);
check('a parry, and whoever struck staggers', (await picture(true)) === 'parry, and it staggers');
// The sign that no shield helps
await S('(G, w, h) => { for (const a of w.foes()) a.gone = true; const a = w.spawn("gravemaw", h.x + 6, h.y); a.alert = true; w.god = true; }');
await page.waitForFunction(() => window.game.view.glints.some((q) => q.on), null, { timeout: 30000 }).then(() => check('a red star warns of a blow no shield stops', true), () => check('a red star warns of a blow no shield stops', false));
await g.wait(120);
await g.shot('danger');
// Lock-on keeps the shield between the two
await S('(G, w, h) => { for (const a of w.foes()) a.gone = true; h.put(23, 17); const a = w.spawn("hell_thrall", 23, 13); a.brain = null; h.lock = a; }');
if (size === 'desktop') { await page.keyboard.down('KeyD'); await g.wait(500); await page.keyboard.up('KeyD'); } else await g.wait(500);
check('with a lock the hero faces the enemy while walking aside', await S('(G, w, h) => { const a = h.lock; return !!a && Math.abs(Math.atan2(a.y - h.y, a.x - h.x) - h.angle) < 0.5; }'));
// A long fight
await S('(G, w, h) => { h.lock = null; w.god = true; }');
let blocks = 0;
const t0 = Date.now();
while (Date.now() - t0 < 25000) {
  blocks += await S('(G, w, h) => { G.seen ??= 0; if (w.foes().length < 9) for (let i = 0; i < 4; i++) { const a = w.spawn(["hell_thrall", "imp", "hell_thrall", "hellhound"][i], h.x + Math.cos(i * 1.6) * 7, h.y + Math.sin(i * 1.6) * 5); a.alert = true; } h.hp = h.maxHp; const n = G.foley.played.block ?? 0; const d = n - G.seen; G.seen = n; return d; }');
  if (size === 'desktop') { await page.keyboard.press('Digit1'); await page.keyboard.press(['KeyA', 'KeyD', 'KeyW', 'KeyS'][Math.floor(Math.random() * 4)], { delay: 120 }); }
  await g.wait(150);
}
await g.shot('fight');
check('a long fight, with blocks in it', blocks > 3, `${blocks} heard`);
check('no errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | ').slice(0, 400));
await g.browser.close();
finish();
