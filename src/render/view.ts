import { Graphics, type Texture } from 'pixi.js';
import { FLAME_SIZE, type EffectArt } from '../art/effects';
import { DOWN, SIDE, UP, type Figure, type Side } from '../art/figures';
import { speech, words, type Tone } from '../art/font';
import { hash2 } from '../core/rng';
import { settings, type Point } from '../core/settings';
import { clamp, pictureAngle, PPM, SQUASH, TAU, toPicture } from '../core/space';
import type { Warning } from '../combat/hazards';
import type { World, WorldEvent } from '../combat/world';
import type { Actor } from '../entities/actor';
import type { Hero } from '../entities/hero';
import { debug } from '../ui/debug';
import { Batch } from './batch';
import { Particles } from './particles';
import type { Light, Scenery } from './scenery';
import type { Stage } from './stage';

export interface WeaponArt {
  picture: Texture;
  glow: Texture | null;
  ax: number;
  ay: number;
}

interface FloatingWord {
  text: string;
  tone: Tone;
  x: number;
  y: number;
  z: number;
  vx: number;
  size: number;
  age: number;
  life: number;
}

/** Glows on the floor lie under every body. Glows in the air lie over everything. */
const FLOOR_GLOW = -1e4;
const AIR_GLOW = 1e5;

const EMBERS = { tint: 0xffd98a, tint2: 0xd8321a, glow: true, fall: -1.2, drag: 1.4, vz: 1.8, life: 1 };
const DUST = { tint: 0xb9a9cc, tint2: 0x5a4c70, drag: 4, vz: 0.7, life: 0.55, alpha: 0.55, grow: -0.6, size: 1.6 };

/** Draws the living world: characters, warnings, fire, numbers and the camera. */
export class View {
  readonly particles: Particles;
  private readonly shadows: Batch;
  private readonly floor: Batch;
  private readonly sorted: Batch;
  private readonly above: Batch;
  private readonly glow: Batch;
  private readonly shades: Batch;
  private readonly lights: Batch;
  private readonly labels: Batch;
  private readonly floorPaint = new Graphics();
  private readonly floorLight = new Graphics();
  private readonly boxes = new Graphics();
  private readonly floating: FloatingWord[] = [];
  private readonly stains: { x: number; y: number; picture: Texture; size: number; age: number; life: number; alpha: number }[] = [];
  private readonly slashes: { actor: Actor; angle: number; dir: number; reach: number; age: number; heavy: boolean }[] = [];
  private readonly flashes: (Light & { left: number; life: number })[] = [];
  private readonly rings: { x: number; y: number; r: number; age: number; life: number; tint: number }[] = [];
  private readonly cam = { x: 0, y: 0, ready: false };
  private shake = 0;
  private painted = false;
  private big: { x: number; y: number; z: number; w: number; h: number }[] = [];
  private time = 0;
  private step = 0;

  constructor(
    private readonly stage: Stage,
    private readonly scenery: Scenery,
    private readonly art: EffectArt,
    private readonly figures: Record<string, Figure>,
    private readonly weapons: Record<string, WeaponArt>,
  ) {
    this.particles = new Particles(art.dot);
    this.shadows = new Batch(stage.shadows);
    this.floor = new Batch(stage.decals);
    this.sorted = new Batch(stage.sorted);
    this.above = new Batch(stage.above);
    this.glow = new Batch(stage.glow, 'add');
    this.shades = new Batch(stage.glow);
    this.lights = new Batch(stage.lights, 'add');
    this.labels = new Batch(stage.labels);
    this.floorLight.blendMode = 'add';
    stage.warnings.addChild(this.floorPaint);
    stage.lights.addChild(this.floorLight);
    stage.labels.addChild(this.boxes);
  }

  /** Reacts to what happened in the last game update. */
  react(e: WorldEvent): void {
    const P = this.particles;
    switch (e.type) {
      case 'hit': {
        const isHero = e.target.team === 'hero';
        const tone: Tone = isHero ? 'red' : e.crit ? 'crit' : e.amount >= 20 ? 'gold' : 'white';
        const high = e.target.boss ? 2.6 : e.target.r * 2 + 1.1;
        if (e.amount > 0) this.say(`${e.amount}${e.crit ? '!' : ''}`, tone, e.x + (Math.random() - 0.5) * 0.7, e.y, high + Math.random() * 0.4, e.crit ? 2 : isHero || e.amount >= 20 ? 1.5 : 1);
        if (e.quiet) return;
        const demon = !isHero;
        P.burst(demon ? 7 : 8, e.x, e.y, 0.8, 4.2, demon ? { tint: 0xffb45a, tint2: 0x8a1a1a, glow: true, fall: 9, vz: 2.4, life: 0.4 } : { tint: 0xd02040, tint2: 0x5a0a20, fall: 11, vz: 2.6, life: 0.5, size: 1 }, e.angle, 1.7);
        P.add({ x: e.x, y: e.y, z: 0.9, picture: this.art.spark, glow: true, tint: 0xffffff, life: 0.09, size: e.crit ? 2 : 1.3, turn: Math.random() });
        if (!e.target.boss && Math.random() < 0.6) this.stain(this.art.blood[Math.floor(Math.random() * 4)]!, e.x + Math.cos(e.angle) * 0.5, e.y + Math.sin(e.angle) * 0.4, 0.8 + Math.random() * 0.4, 14, 0.75);
        return;
      }
      case 'swing':
        if (e.actor.team === 'hero') this.slashes.push({ actor: e.actor, angle: e.angle, dir: e.dir, reach: e.reach * (e.heavy ? 1.18 : 1), age: 0, heavy: e.heavy });
        return;
      case 'shoot':
        this.flashes.push({ x: e.x, y: e.y, z: 0.7, r: e.kind === 'bolt' ? 3 : 1.4, colour: e.kind === 'bolt' ? 0x7fd0ff : 0xfff0d0, power: 0.7, flicker: 0, left: 0.1, life: 0.1 });
        return;
      case 'shotEnd':
        P.burst(e.kind === 'bolt' ? 9 : 4, e.x, e.y, 0.7, 3, e.kind === 'bolt' ? { tint: 0xe8f8ff, tint2: 0x3a7ae0, glow: true, life: 0.35, drag: 3 } : { tint: 0xe8e0f4, tint2: 0x7a6a90, fall: 6, vz: 1.4, life: 0.35 }, e.angle + Math.PI, 2.6);
        return;
      case 'death':
        if (e.actor.team === 'hero') return;
        P.burst(e.actor.boss ? 90 : 12, e.actor.x, e.actor.y, 0.6, e.actor.boss ? 6 : 2.4, { ...EMBERS, life: e.actor.boss ? 2 : 0.9 });
        this.stain(this.art.scorch[e.actor.id % 3]!, e.actor.x, e.actor.y, e.actor.boss ? 3.4 : 0.8, 20, 0.6);
        return;
      case 'roll':
        P.burst(7, e.actor.x, e.actor.y, 0.1, 1.8, DUST);
        return;
      case 'block':
        P.burst(8, e.actor.x + Math.cos(e.actor.angle) * 0.5, e.actor.y + Math.sin(e.actor.angle) * 0.5, 0.8, 4, { tint: 0xfff4c0, tint2: 0xe08a2a, glow: true, fall: 8, vz: 2, life: 0.3 }, e.actor.angle, 1.8);
        return;
      case 'heal':
        this.say(`+${e.amount}`, 'green', e.actor.x, e.actor.y, 2.2, 1.5);
        P.burst(14, e.actor.x, e.actor.y, 0.3, 1.1, { tint: 0xc8ffb0, tint2: 0x2a9a5a, glow: true, vz: 1.8, fall: -0.6, drag: 1.5, life: 0.9 });
        return;
      case 'shake':
        this.shake = Math.min(9, Math.max(this.shake, e.power));
        return;
      case 'stomp':
        this.rings.push({ x: e.x, y: e.y, r: e.r * 1.25, age: 0, life: 0.45, tint: 0xf4dcc0 });
        P.burst(Math.round(8 + e.r * 7), e.x, e.y, 0.1, 2.2 + e.r * 1.6, { ...DUST, life: 0.7 });
        if (e.r > 2) this.stain(this.art.crack, e.x, e.y, e.r / 2.4, 5, 0.9);
        return;
      case 'burst':
        this.flashes.push({ x: e.x, y: e.y, z: 0.4, r: 5, colour: 0xff8a3a, power: 1, flicker: 0, left: 0.35, life: 0.35 });
        this.rings.push({ x: e.x, y: e.y, r: e.r * 1.2, age: 0, life: 0.3, tint: 0xffb060 });
        P.burst(18, e.x, e.y, 0.2, 3.4, { ...EMBERS, vz: 3, life: 0.8 });
        this.stain(this.art.scorch[Math.floor(Math.random() * 3)]!, e.x, e.y, e.r * 0.85, 9, 0.8);
        return;
      case 'flames': {
        const v = 9 + Math.random() * 4;
        P.add({ x: e.x, y: e.y, z: 1.1, vx: Math.cos(e.angle) * v, vy: Math.sin(e.angle) * v, vz: -0.6, drag: 1.1, life: 0.75, size: 2.4, grow: 3.2, tint: 0xffe28a, tint2: 0xb0241a, glow: true, alpha: 0.75, picture: this.art.smoke[Math.floor(Math.random() * 3)]!, turn: Math.random() * TAU });
        return;
      }
      case 'words':
        this.say(e.text, e.tone, e.x, e.y, 3.6, 1.6, 1.6);
        return;
      case 'roar':
        this.shake = Math.max(this.shake, 3);
        this.rings.push({ x: e.actor.x, y: e.actor.y, r: 7, age: 0, life: 0.8, tint: 0xff7a5a });
        return;
      default:
        return;
    }
  }

  private say(text: string, tone: Tone, x: number, y: number, z: number, size: number, life = 0.8): void {
    this.floating.push({ text, tone, x, y, z, vx: (Math.random() - 0.5) * 0.9, size, age: 0, life });
    if (this.floating.length > 60) this.floating.shift();
  }

  private stain(picture: Texture, x: number, y: number, size: number, life: number, alpha: number): void {
    this.stains.push({ x, y, picture, size, age: 0, life, alpha });
    if (this.stains.length > 60) this.stains.shift();
  }

  /** `alpha` is how far we are between two game updates. */
  draw(world: World, alpha: number, dt: number): void {
    this.time += dt;
    this.particles.update(dt);
    for (const b of [this.shadows, this.floor, this.sorted, this.above, this.glow, this.shades, this.lights, this.labels]) b.begin();
    this.camera(world, alpha, dt);
    this.scenery.draw(this.time, this.sorted, this.glow, this.lights, world.hero);
    this.drawFloor(world, dt);
    this.drawHazards(world);
    this.big = world.actors.filter((a) => a.alive && a.r > 0.7).map((a) => {
      const p = toPicture(a.x, a.y);
      return { x: p.x, y: p.y, z: p.y, w: (a.r + a.length / 2) * PPM, h: a.r * PPM * 3 };
    });
    for (const a of world.actors) this.drawActor(a, a === world.hero ? world.hero : null, alpha);
    this.drawShots(world, alpha);
    this.drawSlashes(dt, alpha);
    this.particles.draw(this.above, this.glow);
    this.ambientEmbers();
    this.drawWords(dt);
    this.drawBoxes(world);
    for (const b of [this.shadows, this.floor, this.sorted, this.above, this.glow, this.shades, this.lights, this.labels]) b.end();
  }

  private camera(world: World, alpha: number, dt: number): void {
    const h = world.hero;
    const boss = world.boss();
    let x = h.px + (h.x - h.px) * alpha + Math.cos(h.angle) * 0.9;
    let y = h.py + (h.y - h.py) * alpha + Math.sin(h.angle) * 0.9;
    if (boss) {
      // Lean toward the boss, so both stay in view.
      const dx = boss.x - x;
      const dy = boss.y - y;
      const k = Math.min(0.32, 4.5 / Math.max(1, Math.hypot(dx, dy)));
      x += dx * k;
      y += dy * k;
    }
    const p = toPicture(x, y, 0.8);
    const halfW = this.stage.viewW / 2;
    const halfH = this.stage.viewH / 2;
    const w = world.map.w * PPM;
    const hh = world.map.h * PPM * SQUASH;
    const top = -this.scenery.theme.wallHeight;
    // Outdoors the picture ends at the last tree. Indoors a little darkness shows past the wall.
    const past = world.map.data.grow ? 0 : 24;
    p.x = w > halfW * 2 ? clamp(p.x, halfW - past, w - halfW + past) : w / 2;
    p.y = hh - top > halfH * 2 ? clamp(p.y, top + halfH - Math.min(past, 8), hh - halfH - Math.min(past, 4)) : (hh + top) / 2;
    const k = this.cam.ready ? 1 - Math.exp(-dt * 7) : 1;
    this.cam.x += (p.x - this.cam.x) * k;
    this.cam.y += (p.y - this.cam.y) * k;
    this.cam.ready = true;
    this.stage.cam.x = this.cam.x;
    this.stage.cam.y = this.cam.y;
    this.shake = Math.max(0, this.shake - dt * (6 + this.shake * 3));
    const s = settings.shake ? this.shake : 0;
    this.stage.shake.x = Math.sin(this.time * 71) * s;
    this.stage.shake.y = Math.cos(this.time * 83) * s * 0.8;
  }

  private drawFloor(world: World, dt: number): void {
    for (let i = this.stains.length - 1; i >= 0; i--) {
      const s = this.stains[i]!;
      s.age += dt;
      if (s.age > s.life) {
        this.stains.splice(i, 1);
        continue;
      }
      const p = toPicture(s.x, s.y);
      this.floor.draw(s.picture, Math.round(p.x), Math.round(p.y), { sx: s.size, alpha: s.alpha * Math.min(1, (s.life - s.age) / 1.5) });
      if (s.picture === this.art.crack) this.glow.draw(s.picture, Math.round(p.x), Math.round(p.y), { sx: s.size, alpha: 0.6 * Math.max(0, 1 - s.age / 2.5), z: FLOOR_GLOW });
    }
    const g = this.floorPaint;
    const l = this.floorLight;
    // Redrawing shapes costs time even when there are none, so skip it on a clean floor.
    const busy = world.warnings.length + this.rings.length > 0;
    if (busy || this.painted) {
      g.clear();
      l.clear();
    }
    this.painted = busy;
    for (const w of world.warnings) this.drawWarning(w, g, l);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.age += dt;
      const k = r.age / r.life;
      if (k >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = toPicture(r.x, r.y);
      const size = r.r * Math.sqrt(k) * PPM;
      g.ellipse(p.x, p.y, size, size * SQUASH).stroke({ width: 3 * (1 - k) + 0.6, color: r.tint, alpha: (1 - k) * 0.85 });
      l.ellipse(p.x, p.y, size, size * SQUASH).stroke({ width: 5, color: 0xffffff, alpha: 1 - k });
    }
  }

  /** Crimson fill, pale edge, and a brighter part that grows until the blow lands. */
  private drawWarning(w: Warning, g: Graphics, l: Graphics): void {
    const k = clamp(w.time / w.windup, 0, 1);
    const landed = w.time >= w.windup;
    const seen = clamp(w.time / 0.18, 0, 1) * (landed ? Math.max(0, 1 - (w.time - w.windup) / Math.max(0.01, w.linger)) : 1);
    const pulse = 0.5 + 0.5 * Math.sin(w.time * 16);
    const fill = { color: 0xd6103c, alpha: (0.42 + 0.14 * pulse) * seen };
    const hot = { color: landed ? 0xff6a6a : 0xff2850, alpha: 0.72 * seen };
    const edge = { width: 1.6, color: 0xffd2d8, alpha: 0.95 * seen };
    const lit = { color: 0xffc0c8, alpha: 0.62 * seen };
    const p = toPicture(w.x, w.y);
    if (w.shape === 'circle') {
      const r = w.r * PPM;
      g.ellipse(p.x, p.y, r, r * SQUASH).fill(fill);
      g.ellipse(p.x, p.y, r * k, r * k * SQUASH).fill(hot);
      g.ellipse(p.x, p.y, r, r * SQUASH).stroke(edge);
      l.ellipse(p.x, p.y, r + 3, (r + 3) * SQUASH).fill(lit);
      this.glow.draw(this.art.light, p.x, p.y, { sx: (r * 3.2) / 96, sy: (r * 3.2 * SQUASH) / 96, tint: 0xff1038, alpha: (0.4 + 0.15 * pulse) * seen, z: FLOOR_GLOW });
      return;
    }
    const at = (along: number, across: number): Point => {
      const c = Math.cos(w.angle);
      const s = Math.sin(w.angle);
      return toPicture(w.x + c * along - s * across, w.y + s * along + c * across);
    };
    if (w.shape === 'lane') {
      const box = (from: number, to: number, half: number): number[] => [at(from, -half), at(to, -half), at(to, half), at(from, half)].flatMap((q) => [q.x, q.y]);
      const half = w.width / 2;
      g.poly(box(0, w.length, half)).fill(fill);
      g.poly(box(0, w.length * k, half)).fill(hot);
      l.poly(box(-0.2, w.length + 0.2, half + 0.2)).fill(lit);
      for (const side of [-half, half]) {
        const a = at(0, side);
        const b = at(w.length, side);
        g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 2, color: 0xffd2d8, alpha: 0.95 * seen });
      }
      // Pale arrows sliding along the lane
      const rows = w.width > 2.4 ? [-0.24, 0.24] : [0];
      const gap = w.width > 2.4 ? 2 : 2.6;
      const wing = w.width > 2.4 ? w.width * 0.13 : w.width * 0.25;
      for (const row of rows) {
        for (let d = (w.time * 8) % gap; d < w.length - 0.5; d += gap) {
          const c = row * w.width;
          const a = at(d, c - wing);
          const b = at(d + wing * 1.1, c);
          const e = at(d, c + wing);
          g.moveTo(a.x, a.y).lineTo(b.x, b.y).lineTo(e.x, e.y).stroke({ width: 2, color: 0xffe4e8, alpha: 0.85 * seen * Math.min(1, (w.length - d) / 2) });
        }
      }
      for (let d = half; d < w.length; d += w.width * 1.2) {
        const q = at(d, 0);
        this.glow.draw(this.art.light, q.x, q.y, { sx: (w.width * PPM * 2) / 96, sy: (w.width * PPM * 1.6) / 96, tint: 0xff1038, alpha: 0.3 * seen, z: FLOOR_GLOW });
      }
      return;
    }
    const fan = (r: number): number[] => {
      const out = [p.x, p.y];
      const n = 18;
      for (let i = 0; i <= n; i++) {
        const a = w.angle - w.spread / 2 + (w.spread * i) / n;
        const q = toPicture(w.x + Math.cos(a) * r, w.y + Math.sin(a) * r);
        out.push(q.x, q.y);
      }
      return out;
    };
    g.poly(fan(w.length)).fill(fill);
    if (k > 0.03) g.poly(fan(w.length * k)).fill(hot);
    g.poly(fan(w.length)).stroke(edge);
    l.poly(fan(w.length + 0.3)).fill(lit);
  }

  /** A single small flame standing on the ground, with its own light. */
  private flameAt(x: number, y: number, size: keyof typeof FLAME_SIZE, seed: number, scale = 1): void {
    const p = toPicture(x, y);
    if (!this.stage.sees(p.x, p.y, 30)) return;
    const set = this.art.flames[size];
    const t = set[Math.floor(this.time * 12 + seed) % set.length]!;
    const X = Math.round(p.x);
    const Y = Math.round(p.y) + 2;
    this.sorted.draw(t, X, Y, { ay: 1, z: p.y + 1, sx: scale });
    this.glow.draw(t, X, Y, { ay: 1, alpha: 0.85, sx: scale, z: p.y + 1 });
  }

  private drawHazards(world: World): void {
    for (const h of world.hazards) {
      if (h.kind === 'patch') {
        const fade = Math.min(1, h.left);
        for (let i = 0; i < 4; i++) {
          const a = hash2(i, h.seed) * TAU;
          const d = Math.sqrt(hash2(i, h.seed, 2)) * h.r * 0.85;
          this.flameAt(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 'small', i * 3 + h.seed, 0.7 + 0.5 * fade * hash2(i, h.seed, 5));
        }
        this.scenery.drawLight({ x: h.x, y: h.y, z: 0.3, r: 3.2, colour: 0xff7a34, power: 0.8 * fade, flicker: 1 }, this.time, this.lights);
        if (Math.random() < 0.05) this.particles.add({ ...EMBERS, x: h.x + (Math.random() - 0.5) * h.r, y: h.y, z: 0.4 });
        continue;
      }
      // Rings and walls are made of many small separate flames.
      const spots: Point[] = [];
      if (h.kind === 'ring') {
        const n = Math.ceil((TAU * h.r) / 0.62);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          spots.push({ x: h.x + Math.cos(a) * h.r, y: h.y + Math.sin(a) * h.r });
        }
      } else {
        const n = Math.ceil(h.length / 0.5);
        for (let i = 0; i <= n; i++) {
          const d = (i / n - 0.5) * h.length;
          spots.push({ x: h.x - Math.sin(h.angle) * d, y: h.y + Math.cos(h.angle) * d });
        }
      }
      spots.forEach((s, i) => {
        if (world.map.stopsShots(s.x, s.y)) return;
        this.flameAt(s.x, s.y, 'small', i * 5 + h.seed, 0.85 + 0.45 * hash2(i, h.seed));
        if (i % 5 === 0) this.scenery.drawLight({ x: s.x, y: s.y, z: 0.3, r: 2.8, colour: 0xff8a3a, power: 0.55, flicker: 0.6 }, this.time, this.lights);
      });
    }
  }

  private drawActor(a: Actor, hero: Hero | null, alpha: number): void {
    const f = this.figures[a.figure];
    if (!f) throw new Error(`There is no picture for "${a.figure}".`);
    const x = a.px + (a.x - a.px) * alpha;
    const y = a.py + (a.y - a.py) * alpha;
    const p = toPicture(x, y, a.z);
    if (!this.stage.sees(p.x, p.y, f.def.w)) return;
    const c = Math.cos(a.angle);
    const s = Math.sin(a.angle) * SQUASH;
    const side: Side = Math.abs(c) > Math.abs(s) * 0.95 ? SIDE : s > 0 ? DOWN : UP;
    const flip = side === SIDE && c < 0 ? -1 : 1;
    const seconds = a.clipT < 0 ? 1000 + a.clipT : a.clipT;
    const frame = f.at(a.clip, side, seconds);
    const X = Math.round(p.x);
    const Y = Math.round(p.y);
    const fade = a.dead > 4.5 ? Math.max(0, 1 - (a.dead - 4.5) / 1.4) : 1;
    const z = toPicture(x, y).y + (a.alive ? 0 : -6);
    const o = { ax: f.def.ox / f.def.w, ay: f.def.oy / f.def.h, sx: flip, sy: 1, alpha: fade };
    const wide = a.length > 0 && side === SIDE ? a.r + a.length * 0.42 : a.r * 1.15;
    this.shadows.draw(this.art.shadow, X, Y, { sx: (wide * 2 * PPM) / 32, sy: (a.r * 2.2 * PPM * SQUASH) / 24, alpha: fade });
    this.sorted.draw(frame.body, X, Y, { ...o, z });
    // A dark shape hides the glow of whatever stands behind this body.
    // Only big ones need it: on small ones nobody sees the difference, and a crowd of them is slow.
    if (a.r > 0.7) this.shades.draw(frame.body, X, Y, { ...o, tint: 0, z });
    if (frame.glow) this.glow.draw(frame.glow, X, Y, { ...o, alpha: fade * (a.alive ? 0.85 : 0.4), z: z + 0.1 });
    if (a.flash > 0) {
      this.glow.draw(frame.body, X, Y, { ...o, tint: 0xffb6c4, alpha: 1, z: z + 0.1 });
      this.glow.draw(frame.body, X, Y, { ...o, tint: 0xff90a0, alpha: 0.9, z: z + 0.1 });
    } else if (a.flush > 0) this.glow.draw(frame.body, X, Y, { ...o, tint: 0xff1a3a, alpha: a.flush * (0.75 + 0.25 * Math.sin(this.time * 30)), z: z + 0.1 });
    if (a.data && a.alive && (a.boss || settings.quality !== 'low')) this.scenery.drawLight({ x, y, z: 0.6, r: a.boss ? 7 : 2, colour: 0xff7040, power: a.boss ? 0.62 : 0.3, flicker: 0.5 }, this.time, this.lights);
    if (hero && a.alive) {
      // When something huge stands in front of you, your outline still shows through.
      const hidden = this.big.some((b) => b.z > z && Math.abs(b.x - X) < b.w && Y - 12 > b.y - b.h && Y - 12 < b.y);
      if (hidden) this.above.draw(frame.body, X, Y, { ...o, tint: 0x4fe0c8, alpha: 0.55 });
      this.scenery.drawLight({ x, y, z: 0.6, r: 4.6, colour: 0xb8c4ff, power: 0.42, flicker: 0 }, this.time, this.lights);
      if (!hero.isRolling) this.drawWeapon(hero, X, Y, z);
      if (a.clip === 'walk' && this.time - this.step > 0.26) {
        this.step = this.time;
        this.particles.burst(2, x, y, 0.05, 0.6, { ...DUST, life: 0.4, alpha: 0.35 });
      }
    }
    // A small health bar appears once a demon is hurt
    if (a.team === 'demon' && a.alive && !a.boss && a.hp < a.maxHp) {
      const w = 16;
      const top = Y - Math.round(a.data!.length > 0 ? 24 : a.r * 62 + 12);
      this.labels.draw(this.art.dot, X, top, { sx: (w + 2) / 2, sy: 2, tint: 0x12081c });
      this.labels.draw(this.art.dot, X - w / 2, top, { ax: 0, sx: (w * a.hp) / a.maxHp / 2, sy: 1, tint: 0xf0314f });
    }
    if (a.bark) this.labels.draw(speech(a.bark.text), X, Y - Math.round(a.r * 60 + 20), { ay: 1, alpha: Math.min(1, a.bark.left * 4) });
  }

  private drawWeapon(h: Hero, X: number, Y: number, z: number): void {
    const art = this.weapons[h.weapon.picture];
    if (!art) return;
    let a = pictureAngle(h.angle);
    const up = Math.sin(a) < -0.45;
    let out = 5;
    if (h.weapon.kind === 'melee') {
      // The blade rests to one side, then sweeps across in front.
      const k = 1 - h.swing;
      const sweep = h.swing > 0 ? 1 - (1 - k) ** 3 : 1;
      a += h.blocking ? 1.2 : h.swingDir * (-1.35 + 2.4 * sweep) * (h.swing > 0 ? 1 : 0.62);
      out = h.swing > 0 ? 8 : 5;
    } else if (h.swing > 0) out = 5 - Math.round(h.swing * 3);
    const flip = Math.cos(a) < 0 ? -1 : 1;
    const wx = X + Math.round(Math.cos(a) * out);
    const wy = Y - 13 + Math.round(Math.sin(a) * out * 0.8);
    const o = { ax: art.ax, ay: art.ay, sx: 1, sy: flip, turn: a, z: z + (up ? -0.5 : 0.5) };
    this.sorted.draw(art.picture, wx, wy, o);
    if (art.glow) this.glow.draw(art.glow, wx, wy, o);
  }

  private drawSlashes(dt: number, alpha: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i]!;
      s.age += dt;
      const f = Math.floor(s.age / 0.045);
      if (f > 3) {
        this.slashes.splice(i, 1);
        continue;
      }
      const a = s.actor;
      const p = toPicture(a.px + (a.x - a.px) * alpha, a.py + (a.y - a.py) * alpha, 0.75);
      const size = (s.reach * PPM * 1.12) / 30;
      const o = { turn: pictureAngle(s.angle), sx: size, sy: size * s.dir * 0.9, tint: s.heavy ? 0xffe2a0 : 0xe6ecff };
      this.above.draw(this.art.slash[f]!, Math.round(p.x), Math.round(p.y), { ...o, alpha: 0.75 });
      this.glow.draw(this.art.slash[f]!, Math.round(p.x), Math.round(p.y), { ...o, alpha: 0.6, z: AIR_GLOW });
    }
  }

  private drawShots(world: World, alpha: number): void {
    for (const s of world.shots) {
      const x = s.px + (s.x - s.px) * alpha;
      const y = s.py + (s.y - s.py) * alpha;
      const p = toPicture(x, y, 0.75);
      const turn = pictureAngle(Math.atan2(s.vy, s.vx));
      if (s.kind === 'bolt') {
        this.glow.draw(this.art.bolt, p.x, p.y, { turn, tint: 0x7fd4ff, z: AIR_GLOW });
        this.glow.draw(this.art.bolt, p.x, p.y, { turn, sx: 0.6, z: AIR_GLOW });
        this.scenery.drawLight({ x, y, z: 0.7, r: 3.4, colour: 0x5ab4ff, power: 0.7, flicker: 0 }, this.time, this.lights);
        this.particles.add({ x, y, z: 0.75, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8, tint: 0xd0f0ff, tint2: 0x2a5ad0, glow: true, life: 0.3 });
      } else {
        this.above.draw(this.art.arrow, p.x, p.y, { turn });
        this.glow.draw(this.art.arrow, p.x, p.y, { turn, alpha: 0.35, z: AIR_GLOW });
        this.particles.add({ x: x - s.vx * 0.02, y: y - s.vy * 0.02, z: 0.75, tint: 0xffffff, tint2: 0xb8a8d8, alpha: 0.5, glow: true, life: 0.12 });
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]!;
      f.left -= 1 / 60;
      if (f.left <= 0) this.flashes.splice(i, 1);
      else this.scenery.drawLight({ ...f, power: (f.power * f.left) / f.life }, this.time, this.lights);
    }
  }

  /** Embers drift up from the lava and fires all the time. */
  private ambientEmbers(): void {
    const leaves = this.scenery.theme.leaves;
    if (leaves && Math.random() < 0.3) {
      // Leaves and petals let go of the trees and drift across the view
      const k = 1 / (PPM * SQUASH);
      this.particles.add({
        x: (this.cam.x + (Math.random() - 0.4) * this.stage.viewW) / PPM, y: (this.cam.y + (Math.random() - 0.2) * this.stage.viewH) * k, z: 3 + Math.random() * 2, vx: -0.7 - Math.random() * 0.8, vz: -0.5, drag: 0, life: 5.5, size: 1, tint: leaves[Math.floor(Math.random() * leaves.length)]!,
      });
    }
    for (const l of this.scenery.lights) {
      if (Math.random() > 0.012) continue;
      const p = toPicture(l.x, l.y);
      if (!this.stage.sees(p.x, p.y, 30)) continue;
      this.particles.add({ ...EMBERS, x: l.x + (Math.random() - 0.5) * 1.6, y: l.y + (Math.random() - 0.5), z: l.z, vx: (Math.random() - 0.5) * 0.8, vz: 0.9 + Math.random(), life: 2.2 });
    }
  }

  private drawWords(dt: number): void {
    for (let i = this.floating.length - 1; i >= 0; i--) {
      const f = this.floating[i]!;
      f.age += dt;
      if (f.age > f.life) {
        this.floating.splice(i, 1);
        continue;
      }
      const k = f.age / f.life;
      const pop = f.age < 0.08 ? 1.35 - (f.age / 0.08) * 0.35 : 1;
      const p = toPicture(f.x + f.vx * f.age, f.y, f.z + 1.1 * (1 - (1 - k) ** 2));
      const step = 1 / this.stage.scale;
      this.labels.draw(words(f.text, f.tone), Math.round(p.x / step) * step, Math.round(p.y / step) * step, { sx: f.size * pop, alpha: k > 0.7 ? (1 - k) / 0.3 : 1 });
    }
  }

  private drawBoxes(world: World): void {
    const g = this.boxes;
    if (g.visible) g.clear();
    g.visible = debug.hitboxes;
    if (!debug.hitboxes) return;
    for (const a of world.actors) {
      if (!a.alive) continue;
      const c = a.team === 'hero' ? 0x5fff8a : 0xff5f5f;
      const half = a.length / 2;
      for (const k of a.length > 0 ? [-half, 0, half] : [0]) {
        const p = toPicture(a.x + Math.cos(a.angle) * k, a.y + Math.sin(a.angle) * k);
        g.ellipse(p.x, p.y, a.r * PPM, a.r * PPM * SQUASH).stroke({ width: 1, color: c });
      }
    }
    const h = world.hero;
    const p = toPicture(h.x, h.y);
    const q = toPicture(h.x + Math.cos(h.angle) * h.weapon.reach, h.y + Math.sin(h.angle) * h.weapon.reach);
    g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 1, color: 0xffff66 });
  }
}
