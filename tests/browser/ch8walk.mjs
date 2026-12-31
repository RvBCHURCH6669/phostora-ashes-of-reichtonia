// Midstad on foot: a sign, somebody to talk to, up on the wall and over the gate, and the King's Mile to the castle.
// node tests/browser/ch8walk.mjs phone
process.argv.splice(3, 1, 'midstad', 'city');
const { check, finish, g, page, S, said, shot, talk, fast, route, size, wish } = await import('./story.mjs');
await page.waitForFunction(() => !window.game.world.scene && window.game.world.uses.some((u) => u.label === "use.read"), null, { timeout: 20000 });
await fast(3);
const use = async () => {
  await page.waitForFunction(() => /Read|Talk/.test(document.querySelector('.prompt')?.textContent ?? '') || document.querySelector('.tbtn[data-id=interact]')?.classList.contains('hot'), null, { timeout: 4000 }).catch(() => {});
  await (size === 'desktop' ? page.keyboard.press('KeyF') : g.press(page.locator('.tbtn[data-id=interact]')));
};
const sign = await S('(G, w) => { const u = w.uses.filter((u) => u.label === "use.read").sort((a, b) => Math.hypot(a.x - w.hero.x, a.y - w.hero.y) - Math.hypot(b.x - w.hero.x, b.y - w.hero.y))[0]; return { x: u.x, y: u.y + 0.8 }; }');
await route([sign]);
await use();
await talk(0);
check('a sign shows the way', said.some((x) => /GATEWATCH/.test(x)), said.join('|'));
const man = await S('(G, w) => { const s = w.actors.find((a) => a.kind === "mid_sergeant" && w.uses.some((u) => Math.hypot(u.x - a.x, u.y - a.y) < 1.5)); return s && { x: s.x, y: s.y + 1.1 }; }');
check('there is somebody to talk to', !!man || (await S('(G, w) => w.actors.filter((a) => a.kind.startsWith("mid_")).length')) > 10);
// Up the stairs beside the great gate, and over it
const way = await S('(G, w) => { const f = w.map.fort; const s = f.stairs.find((s) => s.wall.id === "outer" && s.dir === 1); const at = (r, q) => f.at(r, s.a + (q * s.dir) / s.wall.from); return [at(98, s.long + 2), at(s.wall.from - 0.9, s.long + 0.8), at(s.wall.from - 0.9, 0.7), at(s.wall.from + 1.6, 0.6), f.at(s.wall.from + 2, Math.PI / 2)].map((p) => ({ x: p.x, y: p.y })); }');
await fast(2);
await route(way, 12);
const high = await S('(G, w, h) => h.z');
check('the hero stands on the wall over the gate', high > 3.5, `height ${high}`);
await fast(1);
await g.wait(500);
await shot('wall');
await S('(G, w, h) => { h.put(120, 208); h.z = 0; }');
await fast(4);
await route([{ x: 120, y: 196 }, { x: 120, y: 172 }, { x: 120, y: 150 }, { x: 120, y: 138 }, { x: 120, y: 127.4 }], 30);
await fast(1);
await talk(0, 'door');
await wish(null);
check('Lucian waits at the castle', said.some((x) => /You took your time/.test(x)), said.at(-1));
await page.waitForFunction(() => window.game.world?.map.data.id === 'midstad_hall' && window.game.mode === 'playing', null, { timeout: 40000 }).then(() => check('the door leads into the great hall', true), () => check('the door leads into the great hall', false));
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
