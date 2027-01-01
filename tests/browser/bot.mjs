// A player that never gets tired: goes through every chapter and the open world for so many real minutes, and writes down memory, speed and
// every error. node tests/browser/bot.mjs desktop [minutes] [low|medium|high]
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { check, finish, open } from './driver.mjs';
const [size = 'desktop', minutes = '20', quality = ''] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const log = process.env.BOTLOG ?? 'tests/browser/shots/bot.txt';
writeFileSync(log, '');
const say = (s) => { console.log(s); appendFileSync(log, `${s}\n`); };
// A scene that had to be ended, or a place that was loaded again, is worth a look
page.on('console', (m) => { if (m.type() === 'warning' && /\[(cutscene|passage|picture)\]/.test(m.text()) && !/figures/.test(m.text())) say(`  ${m.text().slice(0, 200)}`); });
if (quality) {
  await page.evaluate((q) => { const k = 'phostora-ashes.settings'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) ?? '{}'), quality: q })); }, quality);
  await page.reload();
  await g.again();
}
/** Hands for the bot: it walks to the goal, fights what is near, talks, opens doors, picks things up. */
const hands = () => page.evaluate(() => {
  if (window.hands) return;
  window.hands = true;
  const G = window.game;
  const { input } = G;
  const old = input.sample.bind(input);
  let side = 1, was = { x: 0, y: 0 }, stuck = 0, used = 0;
  input.sample = () => {
    const i = old();
    const w = G.world;
    if (!w || !window.botOn) return i;
    Object.defineProperty(w, 'god', { get: () => true, set() {}, configurable: true });
    if (w.scene) return i;
    const h = w.hero;
    const foe = !h.unarmed ? w.foes().filter((a) => !a.untouchable && !a.shy && a.gap(h.x, h.y) < 7).sort((a, b) => a.gap(h.x, h.y) - b.gap(h.x, h.y))[0] : null;
    const to = foe ?? w.beacon ?? G.director?.target ?? window.roam ?? null;
    const d = to ? Math.hypot(to.x - h.x, to.y - h.y) : 0;
    const near = foe && h.weapon.kind === 'melee' ? 1.1 : foe ? 5 : 0.5;
    let a = to ? (w.map.wayClear?.(h, to) === false && !foe ? (w.flow?.way?.(h) ?? Math.atan2(to.y - h.y, to.x - h.x)) : Math.atan2(to.y - h.y, to.x - h.x)) : w.ticks / 90;
    if (w.ticks % 20 === 0) { stuck = Math.hypot(h.x - was.x, h.y - was.y) < 0.25 && d > near ? stuck + 1 : 0; was = { x: h.x, y: h.y }; if (stuck > 2) { side = -side; stuck = -3; } }
    if (stuck < 0) a += side * 1.3;
    const pressed = new Set(i.pressed);
    if (foe && d < (h.weapon.kind === 'melee' ? 2.3 : 9) && w.ticks % 9 === 0) pressed.add(['attack1', 'attack1', 'attack2', 'attack3', 'attack4', 'attack5'][Math.floor(w.ticks / 9) % 6]);
    if (w.ticks % 211 === 0) pressed.add('dodge');
    const held = !foe && !!w.use?.hold;
    if (!foe && w.use && !w.use.hold && w.ticks - used > 150) { used = w.ticks; pressed.add('interact'); }
    return { ...i, move: to && d <= near ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) * 0.75 }, aim: foe ? { x: foe.x - h.x, y: (foe.y - h.y) * 0.75 } : null, held, pressed };
  };
  // Talks, cards and shops: on with it
  setInterval(() => {
    if (!window.botOn) return;
    const T = G.talk;
    if (T.open && !T.held) { const a = document.querySelectorAll('.tanswer:not(.cannot)'); if (a.length) a[Math.floor(Math.random() * a.length)].click(); else T.advance(); }
    if (G.shop.open) G.shop.back();
    if (G.craft.open) G.craft.back();
    document.querySelector('.rpanel .rcard button, .theend button')?.click?.();
    G.notice?.close?.();
  }, 260);
  // How long each picture took
  window.slow = []; window.frames = 0;
  let last = performance.now();
  const f = (t) => { const d = t - last; last = t; window.frames++; if (d > 50 && G.mode === 'playing' && !G.passage.running && !document.hidden) { window.slow.push(Math.round(d)); if (d > 400) (window.why ??= []).push(`${Math.round(d)} ms at ${Math.round((t - window.begun) / 100) / 10} s: ${window.act ?? 'playing'}${G.world?.scene ? ', scene' : ''}${G.projector.now ? ', film' : ''}${G.talk.open ? ', talk' : ''}${G.curtain.isDark ? ', dark' : ''}, goal ${String(G.director?.goal).slice(0, 30)}`); } requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
/** What is really in use after the rubbish was taken out. `performance.memory` is rounded and hours old, so it is no good for this. */
const heap = async () => { await g.cdp.send('HeapProfiler.collectGarbage'); return Math.round((await g.cdp.send('Runtime.getHeapUsage')).usedSize / 1e6); };
/** Everything the test browser holds, graphics memory on the processor's side included, in MB. Only on Windows. */
const whole = () => { try { return Number(execFileSync('powershell', ['-NoProfile', '-Command', "[int]((Get-Process chrome-headless-shell -ErrorAction SilentlyContinue | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB)"]).toString().trim()); } catch { return 0; } };
// PROF=1: what the processor did in the longest pause of each place
let began = 0;
const record = async () => { await page.evaluate(() => { window.tasks = []; window.watch ??= new PerformanceObserver((l) => l.getEntries().forEach((e) => window.tasks.push([e.startTime, e.duration]))); window.watch.observe({ entryTypes: ['longtask'] }); }); await g.cdp.send('Profiler.enable'); await g.cdp.send('Profiler.setSamplingInterval', { interval: 3000 }); began = await page.evaluate(() => performance.now()); await g.cdp.send('Profiler.start'); };
const longest = async () => {
  const { profile } = await g.cdp.send('Profiler.stop');
  const [at, long] = await page.evaluate(() => window.tasks.sort((a, b) => b[1] - a[1])[0] ?? [0, 0]);
  if (long < 400) return;
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const sum = new Map();
  let t = began;
  profile.samples.forEach((id, i) => { const dt = (profile.timeDeltas[i] ?? 0) / 1000; t += dt; if (t < at - 20 || t > at + long + 20) return; const seen = new Set(); for (let k = id; k; k = up.get(k)) { const f = byId.get(k).callFrame; const n = `${f.functionName || '()'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; if (!seen.has(n)) { seen.add(n); sum.set(n, (sum.get(n) ?? 0) + dt); } } });
  say(`  longest pause ${Math.round(long)} ms: ${[...sum].filter(([k]) => !/^\((root|idle)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${Math.round(v)} ${k}`).join(' | ')}`);
};
const PLACES = process.env.ONLY?.split(',') ?? ['tripolis_jail', 'tripolis_street', 'tripolis_docks', 'the_ship', 'athanor', 'the_crossing', 'cove', 'march', 'pass', 'the_wall', 'midstad/0/day1', 'midstad/0/night1', 'midstad/1/night10', 'midstad/10/night20', 'midstad/50/night50', 'midstad/60/night60', 'open/march', 'open/cove', 'open/midstad', 'open/old_road', 'open/athanor', 'proving_ground', 'gravemaw'];
await hands();
const t0 = Date.now();
const over = () => Date.now() - t0 > Number(minutes) * 60000;
const first = await heap();
say(`title: ${first} MB in the page, ${whole()} MB in the whole browser`);
let round = 0, lost = 0;
const marks = [];
while (!over()) {
  for (const name of PLACES) {
    if (over()) break;
    const t = Date.now();
    await page.evaluate((n) => { window.botOn = true; window.slow = []; window.frames = 0; void window.game.debugMenu.host.goTo(n); }, name);
    await g.wait(700);
    const there = await page.waitForFunction(() => window.game.mode === 'playing' && !window.game.passage.running && !window.game.curtain.isDark, null, { timeout: 60000 }).then(() => true, () => false);
    if (!there) { lost++; say(`  ${name}: did not come in time (${await page.evaluate(() => `${window.game.mode}, dark ${window.game.curtain.isDark}`)})`); }
    const load = ((Date.now() - t) / 1000).toFixed(1);
    await page.evaluate(() => { window.slow = []; window.frames = 0; window.begun = performance.now(); });
    if (process.env.PROF) await record();
    // Plays for a while, looks into every menu, and goes into a house if there is one
    for (let i = 0; i < 4 && !over(); i++) {
      await g.wait(5200);
      const was = await page.evaluate(async (i) => {
        const G = window.game;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        if (G.mode !== 'playing' || !G.world || G.talk.open || G.world.scene || G.projector.now) return '';
        if (i === 0) for (const t of ['bag', 'sheet', 'talents', 'quests', 'map', 'options']) { window.act = `menu ${t}`; G.openMenu(t); await wait(180); G.resume(); window.act = `after menu ${t}`; await wait(60); }
        window.act = 'playing';
        if (i === 1 && G.households?.doors.length && !G.outside) { const d = G.households.doors[Math.floor(Math.random() * G.households.doors.length)]; G.world.hero.put(d.x, d.y + 0.5); await G.goIn(d); await wait(1500); if (G.outside) G.goOut(); await wait(800); return 'house'; }
        if (i === 2 && G.world.map.data.nodes) { const n = G.world.map.data.nodes[Math.floor(Math.random() * G.world.map.data.nodes.length)]; G.world.hero.put(n.at.x, n.at.y); return 'gather'; }
        return '';
      }, i);
      void was;
    }
    const m = await page.evaluate(() => { const s = performance.now() - window.begun; const w = window.game.world; return { fps: Math.round((window.frames * 1000) / s), slow: window.slow.length, worst: Math.max(0, ...window.slow), actors: w?.actors.length ?? 0, area: w?.map.data.id, mode: window.game.mode }; });
    if (process.env.PROF) await longest();
    for (const w of await page.evaluate(() => window.why?.splice(0) ?? [])) say(`  pause of ${w}`);
    const mb = await heap();
    marks.push(mb);
    say(`${((Date.now() - t0) / 60000).toFixed(1)} min  ${name.padEnd(20)} here in ${load.padStart(4)} s  ${String(m.fps).padStart(3)} fps  ${String(m.slow).padStart(3)} slow (worst ${m.worst} ms)  ${String(mb).padStart(4)} MB of ${String(whole()).padStart(4)}  ${m.actors} on stage${g.errors.length ? `  ERRORS ${g.errors.length}: ${g.errors.at(-1).slice(0, 160)}` : ''}`);
    if (await page.evaluate(() => !!document.querySelector('.slow, .broken'))) say(`  a card lies over the game: ${(await page.evaluate(() => document.querySelector('.slow, .broken').innerText)).replace(/\s+/g, ' ')}`);
  }
  round++;
}
const last = marks.slice(-6).reduce((a, b) => a + b, 0) / Math.min(6, marks.length);
const early = marks.slice(3, 9).reduce((a, b) => a + b, 0) / Math.max(1, marks.slice(3, 9).length);
check(`${minutes} minutes, ${marks.length} places, ${round} times round`, marks.length > Number(minutes) * 1.1 && lost === 0, `${lost} did not come`);
check('the memory stays level', last < early * 1.5 + 60, `${early.toFixed(0)} MB early, ${last.toFixed(0)} MB at the end, most ${Math.max(...marks)} MB`);
check('no errors', g.errors.length === 0, g.errors.slice(0, 3).join(' | ').slice(0, 500));
await g.browser.close();
finish();
