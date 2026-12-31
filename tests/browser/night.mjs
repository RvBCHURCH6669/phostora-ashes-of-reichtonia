// One part of the siege from the debug menu, with a hero who fights by himself and cannot die.
// node tests/browser/night.mjs phone night1 0 [seconds]
import { check, finish, open } from './driver.mjs';
const [part = 'night1', siege = '0', seconds = '60', speed = '1', area = 'midstad'] = process.argv.slice(3);
const g = await open(process.argv[2] ?? 'phone');
const { page } = g;
await page.evaluate(([p, n, a]) => window.game.debugMenu.host.goTo(`${a}/${n}/${p}`), [part, siege, area]);
await page.waitForFunction((p) => window.game.mode === 'playing' && window.game.director?.place === p, part, { timeout: 50000 });
await page.evaluate(() => Object.defineProperty(window.game.world, 'god', { get: () => true, set() {} }));
await page.evaluate((n) => { const { input } = window.game; const old = input.sample.bind(input); window.wish = null;
  input.sample = () => { const i = old(); const w = window.game.world; if (!w || w.scene) return i; const h = w.hero;
    const use = w.use; const foe = w.foes().filter((a) => !a.untouchable && !a.riding).sort((a, b) => a.gap(h.x, h.y) - b.gap(h.x, h.y))[0];
    const task = w.beacon ?? w.marks.find((m) => m.kind === 'task');
    const fallen = w.beacon && w.actors.find((a) => a.team === 'hero' && a !== h && !a.alive);
    const near = !fallen && foe && foe.gap(h.x, h.y) < 6;
    if (use && /night|sleep|read/.test(use.label) && w.time < 25) return i;
    const to = window.wish ?? (task && (!near || h.load) ? task : foe ?? task);
    const d = to ? Math.hypot(to.x - h.x, to.y - h.y) : 0;
    const a = to ? Math.atan2(to.y - h.y, to.x - h.x) : 0;
    const press = new Set(i.pressed); if (use && !use.hold && w.ticks % 40 === 0) press.add('interact');
    return { ...i, move: to && d > (to === foe ? 1 : 0.5) ? { x: Math.cos(a), y: Math.sin(a) * 0.75 } : { x: 0, y: 0 }, aim: foe ? { x: foe.x - h.x, y: (foe.y - h.y) * 0.75 } : i.aim, held: !!use?.hold, pressed: near && !use?.hold && h.load !== 'wounded' && w.ticks % 9 === 0 ? new Set([...press, h.heavyCooldown <= 0 && h.stamina > 45 ? 'attack2' : 'attack1']) : press }; };
  if (n > 1) setInterval(() => { for (let i = 1; i < n; i++) window.game.tick(); }, 1000 / 60); }, Number(speed));
const t0 = Date.now(); let k = 0; let last = '';
const said = [];
let goal = '';
let goals = 0;
while ((Date.now() - t0) / 1000 < Number(seconds)) {
  await g.wait(400);
  const s = await page.evaluate(() => { const G = window.game, w = G.world, h = w?.hero; if (!w) return null; const talk = document.querySelector('.talk'); if (talk) { const T = G.talk; T.shown = 1e4; } return { talk: talk ? `${talk.querySelector('.tname').textContent}: ${G.talk.full}` : '', place: G.director?.place, area: w.map.data.id, goal: G.director?.goal, g: G.director?.gauges?.map((x) => `${x.id} ${x.text}`).join(), foes: w.foes().length, x: h.x.toFixed(1), y: h.y.toFixed(1), z: h.z.toFixed(1), scene: w.scene, alive: h.alive, uses: w.uses.map((u) => u.label).join(), mode: G.mode }; });
  if (!s) continue;
  if (s.talk) { if (s.talk !== last) { said.push(s.talk); console.log('  ', s.talk.slice(0, 150)); last = s.talk; if (said.length % 3 === 1) await g.shot(`${part}-talk${said.length}`); } const a = page.locator('.tanswer'); if (await a.count()) await g.press(a.first()); else await page.locator('.tbox .ttext').click({ timeout: 800, force: true }).catch(() => {}); continue; }
  if (s.goal && s.goal !== goal) {
    goal = s.goal;
    await g.wait(900 / Number(speed));
    await g.shot(`${part}-goal${++goals}`);
  }
  if (Date.now() - t0 > k * 5000) { k++; await g.shot(`${part}-${String(k).padStart(2, '0')}`); console.log(((Date.now() - t0) / 1000).toFixed(0), JSON.stringify(s)); }
  if (!s.place.startsWith(part) && s.mode === 'playing') { console.log('reached', s.area, s.place); break; }
  if (g.errors.length) break;
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 600));
await g.browser.close();
finish();
