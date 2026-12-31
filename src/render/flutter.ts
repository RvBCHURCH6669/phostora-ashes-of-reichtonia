import type { Texture } from 'pixi.js';
import { pack } from '../art/atlas';
import { blank, dot } from '../art/tiles';
import { settings } from '../core/settings';
import { PPM, SQUASH } from '../core/space';
import type { GameMap } from '../world/map';
import type { Batch } from './batch';
import type { Scenery } from './scenery';
import type { Stage } from './stage';
import { wind } from './wind';

type Kind = 'butterfly' | 'dragonfly' | 'bat' | 'firefly' | 'moth';
interface Flyer {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  /** Where it wants to go next, and for how long. */
  to: { x: number; y: number };
  left: number;
  life: number;
  seed: number;
  tint: number;
}

/** Wings, open and closed. Nobody can hit any of these: they are only there to be seen. */
function wings(): Record<'butterfly' | 'dragonfly' | 'bat' | 'glow', Texture[]> {
  const draw = (rows: string[], colours: Record<string, number>): ReturnType<typeof blank> => {
    const p = blank(rows[0]!.length, rows.length);
    rows.forEach((r, y) => [...r].forEach((c, x) => c !== '.' && dot(p, x, y, colours[c]!)));
    return p;
  };
  const light = blank(9, 9);
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    const k = Math.max(0, 1 - Math.hypot(x - 4, y - 4) / 4.4) ** 1.8;
    const c = Math.round(255 * k);
    if (c > 4) dot(light, x, y, (c << 16) | (c << 8) | c);
  }
  const B = { w: 0xffffff, d: 0x3a3040, s: 0xc8c0d0 };
  const D = { b: 0x2c8a9a, h: 0x1c5a70, g: 0xe8f8ff, s: 0xa8d8e8 };
  const N = { b: 0x1a1428, w: 0x2c2240, r: 0x3e3056 };
  const t = pack([
    draw(['ww.ww', 'wwdww', '.sds.'], B), draw(['.w.w.', '.wdw.', '..d..'], B),
    draw(['.gg.gg...', '..gsg....', 'hbbbbbbb.', '..gsg....', '.gg.gg...'], D), draw(['..g.g....', '...s.....', 'hbbbbbbb.', '...s.....', '..g.g....'], D),
    draw(['w...b.b...w', 'ww.wbbbw.ww', 'wwwwbbbwwww', '.w.wrbrw.w.', '.....b.....'], N), draw(['....b.b....', '...wbbbw...', '..wwbbbww..', '.ww.rbr.ww.', '.w...b...w.'], N),
    light,
  ]);
  return { butterfly: [t[0]!, t[1]!], dragonfly: [t[2]!, t[3]!], bat: [t[4]!, t[5]!], glow: [t[6]!] };
}
const COLOURS = [0xffffff, 0xffe070, 0x9ac8ff, 0xffa860, 0xf4b0d8];

/** Butterflies by day, dragonflies over the water, and at night bats, moths and fireflies. */
export class Flutter {
  private readonly list: Flyer[] = [];
  private readonly art = wings();
  constructor(private readonly stage: Stage, private readonly scenery: Scenery, private readonly map: GameMap) {}

  /** How many there may be at once. */
  private get room(): number {
    return { low: 4, medium: 12, high: 22 }[settings.quality] * (settings.wildlife === 'off' ? 0 : settings.wildlife === 'low' ? 0.5 : 1);
  }
  private choose(x: number, y: number): Kind | null {
    const { map } = this;
    const dark = this.scenery.dark;
    const cell = map.cell(x, y);
    let water = false;
    for (let j = -3; j <= 3 && !water; j++) for (let i = -3; i <= 3; i++) if (/water|shallow/.test(map.cell(x + i, y + j))) water = true;
    const green = cell === 'grass' || cell === 'field' || cell === 'water' || cell === 'shallow';
    if (dark > 0.55) return Math.random() < 0.12 ? 'bat' : green ? (water || Math.random() < 0.6 ? 'firefly' : null) : Math.random() < 0.2 ? 'moth' : null;
    if (!green) return null;
    return water ? (Math.random() < 0.8 ? 'dragonfly' : 'butterfly') : cell === 'water' ? null : 'butterfly';
  }

  draw(time: number, dt: number, solid: Batch, glow: Batch): void {
    const { cam, viewW, viewH } = this.stage;
    const [cx, cy, w, h] = [cam.x / PPM, cam.y / (PPM * SQUASH), viewW / PPM, viewH / (PPM * SQUASH)];
    if (this.list.length < this.room && Math.random() < dt * 9) {
      const [x, y] = [cx + (Math.random() - 0.5) * w * 1.2, cy + (Math.random() - 0.5) * h * 1.2];
      const kind = this.choose(x, y);
      if (kind) this.list.push({ kind, x, y, z: kind === 'bat' ? 3 + Math.random() * 2 : 0.7 + Math.random() * 0.8, to: { x, y }, left: 0, life: 12 + Math.random() * 14, seed: Math.random() * 9, tint: COLOURS[Math.floor(Math.random() * COLOURS.length)]! });
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]!;
      f.life -= dt;
      f.left -= dt;
      const night = f.kind === 'bat' || f.kind === 'firefly' || f.kind === 'moth';
      if (f.life < 0 || Math.abs(f.x - cx) > w * 0.75 || Math.abs(f.y - cy) > h * 0.8 || (night ? this.scenery.dark < 0.3 : this.scenery.dark > 0.75)) {
        this.list[i] = this.list.at(-1)!;
        this.list.pop();
        continue;
      }
      if (f.left < 0) {
        const far = { butterfly: 2.2, dragonfly: 4, bat: 9, firefly: 1.6, moth: 1.4 }[f.kind];
        const a = Math.random() * 6.283;
        f.to = { x: f.x + Math.cos(a) * far, y: f.y + Math.sin(a) * far };
        // A dragonfly shoots away and then stands still in the air
        f.left = { butterfly: 0.9, dragonfly: 1.6, bat: 0.8, firefly: 2.4, moth: 0.7 }[f.kind] * (0.6 + Math.random());
      }
      const pull = { butterfly: 0.9, dragonfly: 5, bat: 1.1, firefly: 0.4, moth: 1.2 }[f.kind];
      const [dx, dy] = [(f.to.x - f.x) * Math.min(1, pull * dt), (f.to.y - f.y) * Math.min(1, pull * dt)];
      f.x += dx + (f.kind === 'butterfly' ? wind.way * wind.power * 0.4 * dt : 0);
      f.y += dy;
      const bob = f.kind === 'butterfly' ? Math.sin(time * 6 + f.seed) * 0.16 : f.kind === 'bat' ? Math.sin(time * 4 + f.seed) * 0.5 : Math.sin(time * 2 + f.seed) * 0.12;
      const [x, y] = [Math.round(f.x * PPM), Math.round(f.y * PPM * SQUASH - (f.z + bob) * PPM)];
      const fade = Math.min(1, f.life);
      if (f.kind === 'firefly') {
        const k = Math.max(0, Math.sin(time * 1.6 + f.seed * 3)) ** 1.5 * fade;
        glow.draw(this.art.glow[0]!, x, y, { tint: 0xc8f070, alpha: k * 0.8, sx: 1.3, z: 9e4 });
        glow.draw(this.art.glow[0]!, x, y, { tint: 0xf8ffd0, alpha: k, sx: 0.4, z: 9e4 });
        continue;
      }
      const beat = { butterfly: 9, dragonfly: 30, bat: 11, moth: 14 }[f.kind];
      const open = Math.floor(time * beat + f.seed) % 2;
      const set = f.kind === 'moth' ? this.art.butterfly : this.art[f.kind];
      const flip = f.to.x < f.x ? 1 : -1;
      solid.draw(set[open]!, x, y, { sx: f.kind === 'dragonfly' ? flip : 1, sy: 1, tint: f.kind === 'butterfly' ? f.tint : f.kind === 'moth' ? 0xb8a890 : 0xffffff, alpha: fade, z: 1e5 });
    }
  }
}
