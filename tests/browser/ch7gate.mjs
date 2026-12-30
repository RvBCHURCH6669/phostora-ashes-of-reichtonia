// The road to Midstad, and the gate that opens. node tests/browser/ch7gate.mjs phone [people] [job] [body]
process.argv.splice(3, 0, 'midstad_gate', 'start');
const { check, finish, g, page, said, shot, talk, fast } = await import('./story.mjs');
await g.wait(3000);
await shot('road');
await talk(0);
await g.wait(5600);
await shot('midstad');
await talk(0);
await g.wait(1900);
await shot('opens');
await fast(2);
await page.waitForFunction(() => /being written/.test(document.querySelector('.dark')?.textContent ?? ''), null, { timeout: 20000 }).then(() => check('here the story rests for now', true), () => check('here the story rests for now', false));
check('Fergus is not forgotten', said.some((x) => /cup for Fergus Mac Doran/.test(x)));
check('no errors', !g.errors.length, g.errors.join(' | ').slice(0, 300));
await g.browser.close();
finish();
