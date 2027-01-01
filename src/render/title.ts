import { Container, Sprite, type Texture } from 'pixi.js';
import { pack, single } from '../art/atlas';
import { bank, CLOAK_FRAMES, CLOTH_FRAMES, crest, DUSK_H, DUSK_W, duskSky, HEART, farRuin, hill, HORIZON, nearRuin, tornFlag, watcher, type Ruin } from '../art/dusk';
import type { EffectArt } from '../art/effects';
import { mix } from '../art/colour';
import { settings } from '../core/settings';
import { Batch } from './batch';
import { plain, type Mood } from './grade';
import { QUALITY, type Stage } from './stage';

/** The picture already has its own colours. */
const TITLE: Mood = { ...plain, power: [0, 0, 1, 1], frame: [1, 0.3], tint: [1, 1, 1] };
interface Painting {
  sky: Texture;
  far: Texture;
  near: Texture;
  hill: Texture;
  ruins: [Ruin, Ruin];
  flag: Texture[];
  cloak: Texture[];
  mist: Texture;
}
let art: Painting | null = null;
/** Painted once, then kept, so coming back to the menu is instant. */
function paint(): Painting {
  const ruins: [Ruin, Ruin] = [farRuin(), nearRuin()];
  const t = pack([...Array.from({ length: CLOTH_FRAMES }, (_, f) => tornFlag(f)), ...Array.from({ length: CLOAK_FRAMES }, (_, f) => watcher(f))]);
  return { sky: single(duskSky()), far: single(ruins[0].picture), near: single(ruins[1].picture), hill: single(hill()), ruins, flag: t.slice(0, CLOTH_FRAMES), cloak: t.slice(CLOTH_FRAMES), mist: single(bank()) };
}

/** How far each slice follows the camera. Far things follow more, so they seem to move less. */
const FOLLOW = { sky: 0.9, far: 0.72, near: 0.44, hill: 0 } as const;
/** Where they stand on the crest of the hill. */
const WATCHER = 556;
const POLE = 590;
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

interface Puff {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
  kind: number;
  near: boolean;
}
interface Flake {
  x: number;
  y: number;
  v: number;
  s: number;
  big: boolean;
}

/** The picture behind the menus: one person on a hill at dusk, a torn flag, and what is left of Tripolis. Almost nothing moves. */
export class TitleScene {
  private time = rand(0, 40);
  private readonly art: Painting;
  private readonly roots: Record<keyof typeof FOLLOW, Container>;
  private readonly behind: Batch;
  private readonly between: Batch;
  private readonly mist: Batch;
  private readonly front: Batch;
  private readonly air: Batch;
  private readonly glow: Batch;
  private readonly lights: Batch;
  /** Dark shapes on the glow layer: whatever stands in front of a fire. */
  private readonly dark: Batch;
  private puffs: Puff[] = [];
  private readonly ash: Flake[];
  private readonly embers: Flake[];
  private due = 0;

  constructor(private readonly stage: Stage, private readonly effects: EffectArt) {
    stage.grade.reset();
    const a = (this.art = art ??= paint());
    const layer = (t: Texture | null, mask: number): Container => {
      const root = new Container();
      if (t) root.addChild(new Sprite(t));
      stage.ground.addChild(root);
      if (t && mask) {
        // The same shape in black on the glow layer, so that fire behind the hill stays behind it
        const s = new Sprite(t);
        s.tint = 0;
        const shadow = new Container();
        shadow.addChild(s);
        shadow.zIndex = mask;
        stage.glow.addChild(shadow);
        (root as Container & { shadow?: Container }).shadow = shadow;
      }
      return root;
    };
    const sheet = (): Batch => {
      const c = new Container();
      stage.ground.addChild(c);
      return new Batch(c);
    };
    const sky = layer(a.sky, 0);
    const far = layer(a.far, 0);
    this.behind = sheet();
    const near = layer(a.near, 2);
    this.between = sheet();
    this.mist = sheet();
    const ground = layer(a.hill, 4);
    this.front = sheet();
    this.air = sheet();
    this.roots = { sky, far, near, hill: ground };
    this.glow = new Batch(stage.glow, 'add');
    this.dark = new Batch(stage.glow);
    this.lights = new Batch(stage.lights, 'add');
    const many = 0.4 + QUALITY[settings.quality].particles * 0.6;
    const flake = (): Flake => ({ x: Math.random() * DUSK_W, y: Math.random() * DUSK_H, v: rand(5, 13), s: Math.random() * 6.3, big: Math.random() > 0.8 });
    this.ash = Array.from({ length: Math.round(90 * many) }, flake);
    this.embers = Array.from({ length: Math.round(34 * many) }, flake);
    // The smoke has been rising for a long time already
    for (let i = 0; i < 260; i++) this.step(0.1);
  }

  private step(dt: number): void {
    this.time += dt;
    if ((this.due -= dt) < 0) {
      this.due = settings.quality === 'low' ? 0.24 : 0.1;
      const near = Math.random() < 0.5;
      const all = this.art.ruins[near ? 1 : 0].fires;
      const f = all[Math.floor(Math.random() * Math.min(all.length, near ? 4 : 5))]!;
      this.puffs.push({ x: f.x + rand(-3, 3), y: f.y - 8 * f.size, age: 0, life: near ? rand(13, 19) : rand(15, 23), size: f.size * rand(0.5, 0.8), kind: Math.floor(Math.random() * 90), near });
    }
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life);
    for (const p of this.puffs) {
      // It climbs, and the wind up there takes it along to the right
      const k = p.age / p.life;
      p.y -= (p.near ? 9 : 6.4) * (1 - k * 0.55) * dt;
      p.x += (1 + k * 9) * dt;
    }
    for (const e of this.ash) {
      e.y += e.v * dt;
      e.x += (Math.sin(this.time * 0.6 + e.s) * 5 + 4) * dt;
      if (e.y > DUSK_H || e.x > DUSK_W) [e.x, e.y] = [Math.random() * DUSK_W, rand(-20, 60)];
    }
    for (const e of this.embers) {
      e.y -= e.v * 0.9 * dt;
      e.x += (Math.sin(this.time * 0.9 + e.s) * 7 + 5) * dt;
      if (e.y < 40 || e.x > DUSK_W) [e.x, e.y] = [Math.random() * DUSK_W, rand(HORIZON + 10, DUSK_H)];
    }
  }

  draw(dt: number): void {
    this.step(Math.min(dt, 0.1));
    this.stage.grade.aim(TITLE, dt);
    const { stage: s, effects: fx, art: a, time: t } = this;
    // The camera only breathes
    s.cam.x = DUSK_W / 2 + 24 + Math.sin(t * 0.055) * 22;
    s.cam.y = Math.max(s.viewH / 2 + 2, Math.min(DUSK_H - s.viewH / 2 - 2, HORIZON + 24)) + Math.sin(t * 0.083) * 3;
    s.shake.x = s.shake.y = 0;
    const pulse = Math.sin(t * 1.3) * 0.02 + Math.sin(t * 2.9) * 0.012;
    s.ambient = [0.97 + pulse, 0.95 + pulse * 0.5, 0.95];
    const at = (k: keyof typeof FOLLOW): number => (s.cam.x - DUSK_W / 2) * FOLLOW[k];
    for (const k of Object.keys(FOLLOW) as (keyof typeof FOLLOW)[]) {
      const root = this.roots[k] as Container & { shadow?: Container };
      root.x = at(k);
      if (root.shadow) root.shadow.x = root.x;
    }
    for (const b of [this.behind, this.between, this.mist, this.front, this.air, this.glow, this.dark, this.lights]) b.begin();

    // The last light over the sea
    this.glow.draw(fx.light, HEART + at('sky'), HORIZON + 2, { sx: 6.4, sy: 1.1, tint: 0x8a3a10, alpha: 0.24 + pulse * 2, z: 0 });
    this.glow.draw(fx.light, HEART + 26 + at('sky'), HORIZON - 6, { sx: 2.4, sy: 0.9, tint: 0xb05a1c, alpha: 0.26 + pulse * 2, z: 0 });
    // Smoke: dark against the sky, and lit from below while it is still young
    for (const p of this.puffs) {
      const k = p.age / p.life;
      const x = p.x + at(p.near ? 'near' : 'far');
      const pic = fx.smoke[p.kind % fx.smoke.length]!;
      const size = p.size * (0.8 + k * (p.near ? 5.2 : 4.2));
      const colour = mix(p.near ? 0x5a341c : 0x63401f, p.near ? 0x0d1312 : 0x1a211f, Math.min(1, k * 5));
      (p.near ? this.between : this.behind).draw(pic, x, p.y, { sx: size, tint: colour, alpha: (p.near ? 0.66 : 0.5) * Math.min(1, k * 7) * (1 - k) ** 0.6, turn: p.kind + p.age * 0.04 });
    }
    const flame = (f: { x: number; y: number; size: number }, i: number, near: boolean): void => {
      const set = fx.flames[f.size > 0.55 ? 'medium' : 'small'];
      const pic = set[Math.floor(t * 8 + i * 3) % set.length]!;
      const x = f.x + at(near ? 'near' : 'far');
      const o = { ay: 1, sx: f.size * (i % 2 ? -1 : 1), sy: f.size * (0.95 + Math.sin(t * 4 + i) * 0.08) };
      const z = near ? 3 : 1;
      (near ? this.between : this.behind).draw(pic, x, f.y, { ...o, tint: 0xf0a070, alpha: near ? 0.9 : 0.75 });
      this.glow.draw(pic, x, f.y, { ...o, tint: 0xff9a50, alpha: 0.28, z });
      this.glow.draw(fx.light, x, f.y - 5 * f.size, { sx: f.size * (1.05 + Math.sin(t * 6 + i * 2) * 0.07), tint: 0x8c3410, alpha: 0.36, z });
    };
    a.ruins[0].fires.forEach((f, i) => flame(f, i, false));
    a.ruins[1].fires.forEach((f, i) => flame(f, i + 7, true));
    a.ruins[1].windows.forEach((w, i) => {
      const beat = 0.5 + 0.5 * Math.sin(t * (0.7 + (i % 5) * 0.3) + i * 2.1);
      this.glow.draw(fx.dot, w.x + at('near'), w.y, { sx: 0.8, sy: 1.1, tint: 0xc05a1c, alpha: 0.25 + beat * 0.45, z: 3 });
    });
    // Fog that lies between the city and the hill, and drifts
    for (let i = 0; i < 7; i++) {
      const x = ((i * 173 + t * (2.2 + (i % 3))) % (DUSK_W + 400)) - 200;
      this.mist.draw(a.mist, Math.round(x + at('near') * 0.6), HORIZON + 50 + (i % 4) * 13, { sx: 2, sy: 1, tint: i % 2 ? 0x4c5a51 : 0x39463f, alpha: 0.5 });
    }

    // Whoever stands there, and the flag beside them
    const cloth = a.flag[Math.floor(t * 7) % CLOTH_FRAMES]!;
    this.front.draw(cloth, POLE, crest(POLE) + 7, { ax: 0.08, ay: 1, turn: 0.07 });
    const who = a.cloak[Math.floor(t * 4.4) % CLOAK_FRAMES]!;
    this.front.draw(who, WATCHER, crest(WATCHER) + 3, { ax: 0.44, ay: 1 });
    this.dark.draw(cloth, POLE, crest(POLE) + 7, { ax: 0.08, ay: 1, turn: 0.07, tint: 0, z: 5 });
    this.dark.draw(who, WATCHER, crest(WATCHER) + 3, { ax: 0.44, ay: 1, tint: 0, z: 5 });

    for (const e of this.ash) this.air.draw(fx.dot, Math.round(e.x), Math.round(e.y), { sx: e.big ? 0.8 : 0.45, tint: e.big ? 0x9aa096 : 0x767d74, alpha: (e.big ? 0.62 : 0.5) * Math.min(1, e.y / 60) });
    for (const e of this.embers) {
      const high = Math.max(0, Math.min(1, (e.y - 40) / 190));
      this.glow.draw(fx.dot, Math.round(e.x), Math.round(e.y), { sx: e.big ? 0.8 : 0.45, tint: e.big ? 0xff9a40 : 0xd8501c, alpha: high * (0.45 + 0.45 * Math.sin(t * 3 + e.s * 5)), z: 9 });
    }
    for (const b of [this.behind, this.between, this.mist, this.front, this.air, this.glow, this.dark, this.lights]) b.end();
  }
}
