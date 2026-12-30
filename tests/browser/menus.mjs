// Pictures of the title, settings, weapon choice, place name, interface and pause menu.
import { open } from './driver.mjs';

const size = process.argv[2] ?? 'phone';
const g = await open(size);
await g.wait(500);
await g.shot('m-title');
await g.click('Settings');
await g.wait(150);
await g.shot('m-settings');
await g.click('Back');
await g.press(g.page.getByRole('button', { name: "Gravemaw's Lair" }));
await g.wait(200);
await g.shot('m-weapons');
await g.press(g.page.locator('.card').first());
await g.page.waitForFunction(() => window.game.mode === 'playing', null, { timeout: 60000 });
await g.wait(1100);
await g.shot('m-banner');
await g.wait(5200);
await g.shot('m-play');
await g.press(g.page.getByLabel('Paused'));
await g.wait(200);
await g.shot('m-pause');
console.log(size, g.errors.join('|') || 'no errors');
await g.browser.close();
process.exitCode = g.errors.length ? 1 : 0;
