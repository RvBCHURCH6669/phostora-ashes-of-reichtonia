import { Sprite } from 'pixi.js';
import { single } from '../art/atlas';
import type { EffectArt } from '../art/effects';
import { mix, dim } from '../art/colour';
import { clouds } from '../art/noise';
import { blank, dot } from '../art/tiles';
import type { Picture } from '../art/bake';
import { hash2, Rng } from '../core/rng';
import { Batch } from './batch';
import type { Stage } from './stage';

const W = 960;
const H = 420;
const HORIZON = 300;

/** The sky over Tripolis, torn open. */
function sky(): Picture {
  const p = blank(W, H);
  const bands: [number, number][] = [[0, 0x0d0618], [0.4, 0x2a0d2c], [0.65, 0x611630], [0.84, 0xb8381f], [1, 0xf08a34]];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const smoke = clouds(x * 0.012, y * 0.028, 5, 4);
      const v = Math.min(1, Math.max(0, y / HORIZON + (smoke - 0.5) * 0.34 + (hash2(x & 3, y & 3, 9) - 0.5) * 0.03));
      let i = 0;
      while (i < bands.length - 2 && v > bands[i + 1]![0]) i++;
      const [a, ca] = bands[i]!;
      const [b, cb] = bands[i + 1]!;
      let c = mix(ca, cb, Math.round(((v - a) / (b - a)) * 5) / 5);
      if (smoke > 0.56 && y < HORIZON) c = mix(c, 0x140818, Math.min(0.75, (smoke - 0.56) * 5));
      // The rift: a jagged wound with hell behind it
      const mid = W * 0.72 + Math.sin(y * 0.05) * 13 + (clouds(3, y * 0.06, 31, 3) - 0.5) * 70;
      const wide = Math.max(0, 15 * Math.sin(Math.min(1, y / 215) * Math.PI) ** 0.7) * (0.6 + clouds(8, y * 0.11, 12, 2));
      const d = Math.abs(x - mid);
      if (y < 215) {
        if (d < wide * 0.42) c = 0xfff0c0;
        else if (d < wide * 0.75) c = 0xff8a4a;
        else if (d < wide) c = 0xf0285a;
        else if (d < wide + 34) c = mix(c, 0xc01848, 0.5 * (1 - (d - wide) / 34));
      }
      dot(p, x, y, c);
    }
  }
  return p;
}

interface Fire {
  x: number;
  y: number;
}

/** Spires and broken roofs, darker the closer they stand. */
function skyline(seed: number, base: number, colour: number, rim: number, tall: number, fires: Fire[]): Picture {
  const p = blank(W, H);
  const rng = new Rng(seed);
  const fill = (x: number, top: number, w: number): void => {
    for (let i = 0; i < w; i++) {
      for (let y = top; y < H; y++) dot(p, x + i, y, i === 0 ? dim(colour, 0.7) : i >= w - 1 ? rim : colour);
      dot(p, x + i, top, rim);
    }
  };
  for (let x = -10; x < W; ) {
    const w = rng.int(16, 44);
    const top = base - rng.int(10, tall);
    fill(x, top, w);
    const kind = rng.next();
    if (kind < 0.34) {
      // A tall spire
      const h = rng.int(18, 46);
      const s = w >> 1;
      for (let y = 0; y < h; y++) {
        const half = Math.round((s * 0.8 * y) / h);
        for (let i = -half; i <= half; i++) dot(p, x + s + i, top - h + y, i === half ? rim : colour);
      }
    } else if (kind < 0.62) {
      // Battlements
      for (let i = 0; i < w; i += 6) for (let y = 1; y <= 4; y++) for (let k = 0; k < 3; k++) dot(p, x + i + k, top - y, y === 4 ? rim : colour);
    } else if (kind < 0.86) {
      // A roof with its back broken, still burning
      for (let i = 0; i < w; i++) {
        const y0 = Math.round(Math.abs(i - w * 0.3) * 0.55 + clouds(i * 0.4, x, 3, 2) * 9) - 9;
        for (let y = Math.min(0, y0); y < 1; y++) dot(p, x + i, top + y, colour);
      }
      fires.push({ x: x + rng.int(5, w - 5), y: top + 2 });
    }
    for (let wy = top + 9; wy < base + 30; wy += 11) {
      for (let wx = x + 5; wx < x + w - 5; wx += 8) {
        if (!rng.chance(0.3)) continue;
        const c = rng.pick([0xffb04a, 0xf0702a, 0xffdc8a]);
        for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) dot(p, wx + i, wy + j, c);
      }
    }
    x += w + rng.int(0, 5);
  }
  return p;
}

/** The moving picture behind the title: a burning city and drifting embers. */
export class TitleScene {
  private readonly fires: Fire[] = [];
  private readonly flames: Batch;
  private readonly glow: Batch;
  private readonly embers: { x: number; y: number; v: number; s: number; k: number }[] = [];
  private time = 0;

  constructor(
    private readonly stage: Stage,
    private readonly art: EffectArt,
  ) {
    stage.ambient = [1, 1, 1];
    const far: Fire[] = [];
    for (const p of [sky(), skyline(4, HORIZON - 4, 0x3a1230, 0x9a3a34, 74, far), skyline(11, HORIZON + 34, 0x1d0a20, 0x6a2430, 62, this.fires)]) stage.ground.addChild(new Sprite(single(p)));
    this.flames = new Batch(stage.sorted);
    this.glow = new Batch(stage.glow, 'add');
    this.fires.push(...far.map((f) => ({ x: f.x, y: f.y })));
    for (let i = 0; i < 90; i++) this.embers.push({ x: Math.random() * W, y: Math.random() * H, v: 8 + Math.random() * 26, s: Math.random() * 6, k: Math.random() });
  }

  draw(dt: number): void {
    this.time += dt;
    const s = this.stage;
    s.cam.x = W / 2 + Math.sin(this.time * 0.06) * 24;
    s.cam.y = Math.max(s.viewH / 2 + 2, Math.min(H - s.viewH / 2 - 2, HORIZON - s.viewH * 0.24));
    s.shake.x = s.shake.y = 0;
    this.flames.begin();
    this.glow.begin();
    this.fires.forEach((f, i) => {
      const set = this.art.flames[i % 3 === 0 ? 'large' : 'medium'];
      const t = set[Math.floor(this.time * 10 + i * 3) % set.length]!;
      this.flames.draw(t, f.x, f.y, { ay: 1 });
      this.glow.draw(t, f.x, f.y, { ay: 1, alpha: 0.7 });
      this.glow.draw(this.art.light, f.x, f.y - 6, { sx: 0.9 + Math.sin(this.time * 7 + i) * 0.05, tint: 0xb03a18, alpha: 0.5 });
    });
    this.glow.draw(this.art.light, W * 0.72, 120, { sx: 2.4, sy: 3.4, tint: 0x8a1238, alpha: 0.55 + Math.sin(this.time * 1.7) * 0.12 });
    for (const e of this.embers) {
      e.y -= e.v * dt;
      e.x += (Math.sin(this.time * 1.4 + e.s) * 9 + 8) * dt;
      if (e.y < 0 || e.x > W) {
        e.y = H;
        e.x = Math.random() * W;
      }
      this.glow.draw(this.art.dot, Math.round(e.x), Math.round(e.y), { sx: e.k > 0.7 ? 1 : 0.5, tint: e.k > 0.5 ? 0xffb050 : 0xf0541e, alpha: 0.5 + 0.5 * Math.sin(this.time * 6 + e.s * 9) });
    }
    this.flames.end();
    this.glow.end();
  }
}
