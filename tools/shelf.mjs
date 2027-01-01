// Only for working on the game: keeps the pictures that the background workers have drawn on the disk, so that the next start
// and every test takes them from there. Whenever a file that could change a picture changes, a new shelf begins.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzip } from 'node:zlib';

const SOURCES = ['src/art', 'src/world', 'src/core', 'data'];
/** Files that cannot change what somebody or something looks like. */
const OTHER = /font\.ts|world.home\.ts|houses\.json|goods|data\.ts|items\.ts|rng\.ts|mood|journal|strings|tips|credits|audio|dialogue|tuning|barks|moods|story\.json|siege|quests|loot|talents|attacks|abilities|spells|bosses|encounters|levels|bag\.json|rewards|companions|films|wildlife|outlaws|enemies|settings|input|gamepad|save|errors|later|mode\.ts|loop|passage|journal|sorting|presets|README/;
export function shelf() {
  const home = join(tmpdir(), 'ashes-shelf');
  let [version, checked] = ['', 0];
  const now = (root) => {
    if (Date.now() - checked < 1500) return version;
    checked = Date.now();
    const h = createHash('sha1');
    const walk = (dir) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (!OTHER.test(p.slice(root.length))) h.update(p.slice(root.length)).update(readFileSync(p));
      }
    };
    for (const s of SOURCES) walk(join(root, s));
    return (version = h.digest('hex').slice(0, 12));
  };
  return {
    name: 'shelf',
    apply: 'serve',
    configureServer(server) {
      const { root } = server.config;
      server.middlewares.use('/__shelf/', (q, r) => {
        const key = createHash('sha1').update(decodeURIComponent(q.url.slice(1))).digest('hex');
        const dir = join(home, now(root));
        const file = join(dir, key);
        if (q.method === 'PUT') {
          const parts = [];
          q.on('data', (d) => parts.push(d));
          q.on('end', () => gzip(Buffer.concat(parts), { level: 1 }, (error, out) => {
            if (!error) {
              mkdirSync(dir, { recursive: true });
              writeFileSync(file, out);
            }
            r.end();
          }));
          return;
        }
        if (!existsSync(file)) return void r.writeHead(204).end();
        r.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'gzip', 'Content-Length': statSync(file).size, 'Cache-Control': 'no-store' });
        r.end(readFileSync(file));
      });
    },
  };
}
