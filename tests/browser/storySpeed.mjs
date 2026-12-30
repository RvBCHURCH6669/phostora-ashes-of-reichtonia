// Frames per second in the busiest moments of the story, on a slowed-down processor. node tests/browser/storySpeed.mjs phone medium 4
import { check, finish, open } from './driver.mjs';
const [size = 'phone', quality = 'medium', slow = '4'] = process.argv.slice(2);
const g = await open(size);
const { page } = g;
const HOME = { stirred: true, stood: true, side: 'brandaria', ewan: true };
for (const [area, place, flags, seconds, name] of [['tripolis_street', 'plaza', {}, 13, 'the square'], ['tripolis_docks', 'start', { stirred: true, stood: true }, Number(process.argv[5] ?? 40), 'the last gate'], ['athanor', 'houses', HOME, 8, 'the city'], ['march', 'start', HOME, 24, 'the march'], ['pass', 'start', { ...HOME, survivors: 30, erlen: 1, kornau: 1, konrad: 1, stein: 1, hoch: 1 }, 48, 'the pass'], ['the_wall', 'start', HOME, 14, 'the old wall']].filter((x) => !process.argv[6] || x[4].includes(process.argv[6]))) {
  await page.evaluate(async ([area, place, flags, quality]) => {
    const { plainCharacter } = await import('/src/core/character.ts');
    const { settings } = await import('/src/core/settings.ts');
    settings.quality = quality;
    const d = window.game.fresh(plainCharacter('fighter'), area);
    d.checkpoint = place;
    d.flags = flags;
    window.game.go(d);
  }, [area, place, flags, quality]);
  await page.waitForFunction((a) => window.game.world?.map.data.id === a && window.game.mode === 'playing', area, { timeout: 40000 });
  await page.evaluate(() => { const h = window.game.world.hero; h.maxHp = h.hp = 1e7; });
  // Rush to the busy part without drawing every moment of it, and skip whatever is said
  await page.evaluate((seconds) => { const G = window.game; for (let i = 0; i < seconds * 60 + 600; i++) { if (G.talk.open) { G.talk.close(); G.director.talking = false; G.world.scene = false; } G.tick(); } }, seconds);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
  await g.wait(1200);
  if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
  const r = await page.evaluate(() => new Promise((done) => { const t = []; let last = performance.now(); const end = last + 4000; const f = (n) => { t.push(n - last); last = n; if (n < end) requestAnimationFrame(f); else { t.sort((a, b) => a - b); done({ fps: Math.round((1000 * t.length) / t.reduce((a, b) => a + b, 0)), bad: Math.round(t[Math.floor(t.length * 0.95)]), alive: window.game.world.actors.filter((a) => a.alive).length }); } }; requestAnimationFrame(f); }));
  if (process.env.PROFILE) {
    const { profile } = await cdp.send('Profiler.stop');
    const own = new Map();
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    for (const id of profile.samples) { const n = byId.get(id).callFrame; const k = `${n.functionName || '(anon)'} ${n.url.split('/').pop().split('?')[0]}:${n.lineNumber + 1}`; own.set(k, (own.get(k) ?? 0) + 1); }
    for (const [k, v] of [...own].sort((a, b) => b[1] - a[1]).slice(0, 24)) console.log(`${((v / profile.samples.length) * 100).toFixed(1)}%  ${k}`);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await g.shot(`speed-${area}`);
  check(`${name} at ${slow}x slowdown, ${quality}`, r.fps >= 24, `${r.fps} fps, slow frame ${r.bad} ms, ${r.alive} alive`);
}
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
