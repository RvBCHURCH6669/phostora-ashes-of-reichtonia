import { Container, Sprite, type Texture } from 'pixi.js';
import { pack, single } from '../art/atlas';
import { CITY_H, CITY_W, farCity, midCity, nearWall, statue, STREET, WALK, type CityLayer } from '../art/city';
import { flying, hanging } from '../art/flags';
import { fiend, flag, FLAG_FRAMES, legionary, MARCH_FRAMES, pane, WING_FRAMES } from '../art/cityLife';
import { mix } from '../art/colour';
import type { EffectArt } from '../art/effects';
import { hash2 } from '../core/rng';
import { settings } from '../core/settings';
import { Batch } from './batch';
import { Rift, riftLine } from './rift';
import { QUALITY, type Stage } from './stage';

interface CityArt {
  layers: { data: CityLayer; picture: Texture }[];
  statues: Texture[];
  flags: Texture[];
  banners: Texture[];
  /** The great flags on the towers of the wall. */
  standards: Texture[];
  soldiers: Texture[];
  bearers: Texture[];
  fiends: Texture[];
  pane: Texture;
}
let art: CityArt | null = null;

/** Painted once, then kept, so coming back to the menu is instant. */
function paint(): CityArt {
  const frames = (n: number, make: (f: number) => ReturnType<typeof flag>): ReturnType<typeof flag>[] => Array.from({ length: n }, (_, f) => make(f));
  const t = pack([...frames(FLAG_FRAMES, flag), ...frames(FLAG_FRAMES, (f) => hanging(f / FLAG_FRAMES)), ...frames(FLAG_FRAMES, (f) => flying(f / FLAG_FRAMES)), ...frames(MARCH_FRAMES, (f) => legionary(f, false)), ...frames(MARCH_FRAMES, (f) => legionary(f, true)), ...frames(WING_FRAMES, fiend), statue(false), statue(true), pane()]);
  const cut = (n: number): Texture[] => t.splice(0, n);
  return {
    layers: [farCity(), midCity(), nearWall()].map((data) => ({ data, picture: single(data.picture) })),
    flags: cut(FLAG_FRAMES), banners: cut(FLAG_FRAMES), standards: cut(FLAG_FRAMES), soldiers: cut(MARCH_FRAMES), bearers: cut(MARCH_FRAMES), fiends: cut(WING_FRAMES), statues: cut(2), pane: t[0]!,
  };
}

/** Which slice of the city something belongs to: 0 far, 1 middle, 2 near. */
type Depth = 0 | 1 | 2;
/** How much each slice follows the camera. Far things follow more, so they seem to move less. */
const FOLLOW = [0.62, 0.3, 0] as const;

interface Meteor {
  depth: Depth;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  ground: number;
  puff: number;
}
interface Puff {
  depth: Depth;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fall: number;
  left: number;
  life: number;
  size: number;
  grow: number;
  from: number;
  to: number;
  smoke: number;
}
interface Blaze {
  depth: Depth;
  x: number;
  y: number;
  left: number;
  size: number;
  seed: number;
}
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** The living picture behind the menus: a torn sky raining fire on a city of marble and timber. */
export class TitleScene {
  private time = rand(0, 60);
  private readonly art: CityArt;
  private readonly rift: Rift;
  private readonly slices: { root: Container; mask: Container; back: Batch; solid: Batch }[] = [];
  private readonly glow: Batch;
  private readonly lights: Batch;
  private meteors: Meteor[] = [];
  private puffs: Puff[] = [];
  private blazes: Blaze[] = [];
  private flashes: { depth: Depth; x: number; y: number; r: number; left: number; life: number }[] = [];
  private readonly wait = [0, 0.4, 2.5];
  private readonly embers = Array.from({ length: 80 }, () => ({ x: Math.random() * CITY_W, y: Math.random() * CITY_H, v: rand(8, 34), s: Math.random() * 6, k: Math.random() }));
  private readonly fiends = Array.from({ length: 9 }, (_, i) => ({ a: i * 1.7, r: rand(40, 150), h: rand(-30, 34), v: rand(0.16, 0.34) * (i % 2 ? 1 : -1), s: i < 3 ? 1 : 0.6 }));
  private rumble = 0;

  constructor(
    private readonly stage: Stage,
    private readonly effects: EffectArt,
  ) {
    this.art = art ??= paint();
    const sky = new Container();
    stage.ground.addChild(sky);
    this.rift = new Rift(stage, sky);
    this.art.layers.forEach((layer, i) => {
      const root = new Container();
      // The same shapes in black on the glow layer, so fire behind a building stays behind it
      const mask = new Container();
      mask.zIndex = i * 2 + 2;
      const front = new Container();
      const add = (t: Texture, x: number, y: number): void => {
        for (const [home, tint] of [[root, 0xffffff], [mask, 0]] as const) {
          const s = new Sprite(t);
          s.position.set(x, y);
          s.tint = tint;
          home.addChild(s);
        }
      };
      const behind = new Container();
      root.addChild(behind);
      add(layer.picture, 0, 0);
      if (i === 2) {
        add(this.art.statues[0]!, 226 - 36, WALK - 116);
        add(this.art.statues[1]!, 734 - 36, WALK - 116);
      }
      root.addChild(front);
      stage.ground.addChild(root);
      stage.glow.addChild(mask);
      this.slices.push({ root, mask, back: new Batch(behind), solid: new Batch(front) });
    });
    this.glow = new Batch(stage.glow, 'add');
    this.lights = new Batch(stage.lights, 'add');
    // Let the sky fall for a while first, so the scene never starts empty
    this.look();
    for (let i = 0; i < 120; i++) this.step(1 / 30);
  }

  private look(): void {
    const s = this.stage;
    s.cam.x = CITY_W / 2 + Math.sin(this.time * 0.1) * 38;
    s.cam.y = Math.max(s.viewH / 2 + 2, Math.min(CITY_H - s.viewH / 2 - 2, STREET - s.viewH * 0.24)) + Math.sin(this.time * 0.23) * 1.6;
  }
  private shift(d: Depth): number {
    return (this.stage.cam.x - CITY_W / 2) * FOLLOW[d];
  }

  /** Something burning breaks loose from the tear and heads for a place in the city. */
  private hurl(depth: Depth): void {
    const { cam, viewW, viewH } = this.stage;
    const side = Math.random() < 0.5 ? -1 : 1;
    // Mostly to the left and right, where no menu covers it
    const goal = cam.x - this.shift(depth) + side * viewW * (Math.random() < 0.75 ? rand(0.26, 0.5) : rand(0, 0.26));
    const from = goal - side * rand(-60, 130) + rand(-40, 40);
    const y = cam.y - viewH / 2 + this.rift.y + riftLine(from + this.shift(depth) - (cam.x - viewW / 2) + this.rift.from, this.time);
    const ground = depth === 0 ? STREET - rand(8, 40) : depth === 1 ? STREET + rand(-24, 16) : WALK + rand(4, 26);
    const seconds = depth === 0 ? rand(1.8, 2.8) : depth === 1 ? rand(1.3, 2) : rand(0.95, 1.3);
    this.meteors.push({ depth, x: from, y, vx: (goal - from) / seconds, vy: (ground - y) / seconds - 20 * seconds, size: depth === 0 ? rand(0.4, 0.65) : depth === 1 ? rand(0.85, 1.35) : rand(1.9, 2.6), ground, puff: 0 });
    this.rift.flash = Math.max(this.rift.flash, depth * 0.35);
    for (let i = 0; i < 3 + depth * 5; i++) this.spark(depth, from, y, 40 + depth * 20, 1);
  }

  private add(p: Puff): void {
    if (this.puffs.length < 420 && Math.random() < 0.3 + QUALITY[settings.quality].particles * 0.7) this.puffs.push(p);
  }
  private spark(depth: Depth, x: number, y: number, speed: number, up: number): void {
    const a = rand(0, Math.PI * 2);
    const v = speed * rand(0.3, 1);
    const life = rand(0.4, 1.1);
    this.add({ depth, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - speed * 0.6 * (up - 1), fall: 130, left: life, life, size: depth ? 0.5 + depth * 0.15 : 0.4, grow: 0, from: 0xffe08a, to: 0xd0301a, smoke: 0 });
  }
  private smoke(depth: Depth, x: number, y: number, size: number, colour: number): void {
    const life = rand(2.2, 4.2);
    this.add({ depth, x, y, vx: rand(3, 11), vy: -rand(9, 20), fall: -1, left: life, life, size, grow: size * 0.42, from: colour, to: 0x1c0a22, smoke: 1 + Math.floor(Math.random() * 90) });
  }

  private strike(m: Meteor): void {
    const big = m.depth === 2;
    this.flashes.push({ depth: m.depth, x: m.x, y: m.y, r: [34, 74, 150][m.depth]!, left: 0.7, life: 0.7 });
    for (let i = 0; i < [5, 20, 46][m.depth]!; i++) this.spark(m.depth, m.x, m.y, [34, 95, 150][m.depth]!, 1.9);
    for (let i = 0; i < [1, 4, 8][m.depth]!; i++) this.smoke(m.depth, m.x + rand(-7, 7), m.y - rand(0, 9), [0.3, 0.75, 1.3][m.depth]!, 0x7a2c2a);
    this.blazes.push({ depth: m.depth, x: m.x, y: m.y + 3, left: rand(4, 8), size: [0.4, 0.8, 1.1][m.depth]!, seed: Math.floor(Math.random() * 99) });
    if (big && settings.shake) this.rumble = 1;
  }

  private step(dt: number): void {
    this.time += dt;
    this.rift.flash *= Math.exp(-dt * 2.6);
    this.rumble *= Math.exp(-dt * 6);
    for (const d of [0, 1, 2] as const) {
      if ((this.wait[d]! -= dt) > 0) continue;
      this.wait[d] = [rand(0.15, 0.5), rand(0.45, 1.2), rand(3, 6)][d]!;
      this.hurl(d);
    }
    this.meteors = this.meteors.filter((m) => {
      m.vy += 40 * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.puff -= dt;
      if (m.puff <= 0) {
        m.puff = 0.03;
        const life = rand(0.4, 1);
        this.add({ depth: m.depth, x: m.x + rand(-2, 2) * m.size, y: m.y + rand(-2, 2) * m.size, vx: m.vx * 0.12, vy: m.vy * 0.12, fall: 0, left: life, life, size: m.size * 0.75, grow: -m.size * 0.6, from: 0xffb04a, to: 0xa01c1c, smoke: 0 });
        if (m.depth && Math.random() < 0.5) this.smoke(m.depth, m.x, m.y, m.size * 0.34, 0x5a2030);
      }
      if (m.y < m.ground) return true;
      this.strike(m);
      return false;
    });
    this.puffs = this.puffs.filter((p) => {
      p.vy += p.fall * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size = Math.max(0.15, p.size + p.grow * dt);
      return (p.left -= dt) > 0;
    });
    this.blazes = this.blazes.filter((b) => (b.left -= dt) > 0);
    this.flashes = this.flashes.filter((f) => (f.left -= dt) > 0);
    // Every steady fire breathes smoke
    this.art.layers.forEach(({ data }, d) => {
      if (d === 2 || !data.fires.length || Math.random() > dt * data.fires.length * 0.9) return;
      const f = data.fires[Math.floor(Math.random() * data.fires.length)]!;
      this.smoke(d as Depth, f.x + rand(-3, 3), f.y - 16, rand(0.4, 0.7), 0x5c2230);
    });
    for (const e of this.embers) {
      e.y -= e.v * dt;
      e.x += (Math.sin(this.time * 1.4 + e.s) * 9 + 9) * dt;
      if (e.y < 0 || e.x > CITY_W) {
        e.y = CITY_H * rand(0.6, 1);
        e.x = Math.random() * CITY_W;
      }
    }
  }

  draw(dt: number): void {
    this.step(Math.min(dt, 0.1));
    this.look();
    const { stage: s, effects: fx, time: t, art: a } = this;
    const fine = settings.quality !== 'low';
    const cx = s.cam.x;
    const half = s.viewW / 2 + 50;
    s.shake.x = Math.sin(t * 61) * this.rumble * 1.6;
    s.shake.y = Math.cos(t * 53) * this.rumble * 1.6;
    this.rift.draw(t, STREET - (s.cam.y - s.viewH / 2), fine);
    const pulse = Math.sin(t * 2.1) * 0.03 + this.rift.flash * 0.12;
    s.ambient = [0.84 + pulse, 0.72 + pulse * 0.5, 0.82 + pulse * 0.6];

    this.glow.begin();
    this.lights.begin();
    for (const d of [0, 1, 2] as const) {
      const slice = this.slices[d]!;
      const { data } = a.layers[d]!;
      const X = Math.round(this.shift(d));
      slice.root.x = slice.mask.x = X;
      slice.back.begin();
      slice.solid.begin();
      const z = d * 2 + 3;
      const sees = (x: number, r = 0): boolean => Math.abs(x + X - cx) < half + r;
      const flame = (x: number, y: number, size: number, i: number, alpha = 1): void => {
        if (!sees(x)) return;
        const set = fx.flames[i % 3 === 0 && size > 0.6 ? 'large' : 'medium'];
        const pic = set[Math.floor(t * 11 + i * 3) % set.length]!;
        const o = { ay: 1, sx: size * (i % 2 ? -1 : 1), sy: size * (1 + Math.sin(t * 5 + i) * 0.07), alpha };
        slice.solid.draw(pic, x, y, o);
        this.glow.draw(pic, x + X, y, { ...o, alpha: alpha * 0.7, z });
        this.glow.draw(fx.light, x + X, y - 7 * size, { sx: size * (0.85 + Math.sin(t * 7 + i) * 0.06), tint: 0xa03414, alpha: alpha * 0.32, z });
        this.lights.draw(fx.light, x + X, y - 4, { sx: size * 1.4, tint: 0xffa060, alpha: alpha * 0.32 });
      };
      data.fires.forEach((f, i) => flame(f.x, f.y + (d === 2 ? 1 : 3), d === 0 ? 0.5 : d === 1 ? 0.85 : 0.55, i + d * 5));
      for (const b of this.blazes) if (b.depth === d) flame(b.x, b.y, b.size * Math.min(1, b.left * 0.8), b.seed, Math.min(1, b.left));
      data.windows.forEach((w, i) => {
        if (!sees(w.x) || (!fine && i % 2)) return;
        const beat = 0.45 + 0.55 * Math.sin(t * (1.1 + hash2(i, 1) * 3.4) + i * 2.4);
        this.glow.draw(a.pane, w.x + X, w.y, { sx: 1.1, tint: w.c, alpha: 0.16 + 0.5 * beat * beat, z });
      });
      data.flags.forEach((f, i) => sees(f.x) && slice.back.draw((d === 2 ? a.standards : a.flags)[Math.floor(t * 9 + i * 3) % FLAG_FRAMES]!, f.x, f.y + 4, { ax: 3.5 / (d === 2 ? 51 : 34), ay: 1 }));
      data.banners.forEach((f, i) => sees(f.x) && slice.solid.draw(a.banners[Math.floor(t * 6 + i * 3) % FLAG_FRAMES]!, f.x, f.y, { ay: 0 }));

      if (d === 2) this.march(slice.solid, z);
      for (const m of this.meteors) {
        if (m.depth !== d || !sees(m.x, 40)) continue;
        const pic = fx.fireball[Math.floor(t * 16) % fx.fireball.length]!;
        const o = { ax: 0.72, turn: Math.atan2(m.vy, m.vx), sx: m.size, z };
        // It falls behind the roofs of its own slice only at the very end
        slice.solid.draw(pic, m.x, m.y, o);
        this.glow.draw(pic, m.x + X, m.y, { ...o, alpha: 0.9 });
        this.glow.draw(fx.light, m.x + X, m.y, { sx: m.size * 1.15, tint: 0xd8501c, alpha: 0.62, z });
        this.lights.draw(fx.light, m.x + X, m.y, { sx: 1.4 + m.size * 1.6, tint: 0xffb070, alpha: 0.7 });
      }
      for (const p of this.puffs) {
        if (p.depth !== d || !sees(p.x, 20)) continue;
        const k = p.left / p.life;
        if (p.smoke) slice.solid.draw(fx.smoke[p.smoke % fx.smoke.length]!, p.x, p.y, { sx: p.size, tint: mix(p.to, p.from, k * k), alpha: 0.62 * Math.min(1, k * 1.6, (1 - k) * 6), turn: p.smoke });
        else this.glow.draw(fx.dot, Math.round(p.x + X), Math.round(p.y), { sx: p.size, tint: mix(p.to, p.from, k), alpha: Math.min(1, k * 2), z });
      }
      for (const f of this.flashes) {
        if (f.depth !== d) continue;
        const k = f.left / f.life;
        this.glow.draw(fx.light, f.x + X, f.y, { sx: (f.r / 48) * (1.3 - k * 0.3), tint: 0xff8a3a, alpha: k * k, z });
        this.lights.draw(fx.light, f.x + X, f.y, { sx: f.r / 26, tint: 0xffc890, alpha: k });
      }
      if (d === 0) this.fly(slice.back, X);
      slice.back.end();
      slice.solid.end();
    }
    for (const e of this.embers) this.glow.draw(fx.dot, Math.round(e.x), Math.round(e.y), { sx: e.k > 0.7 ? 1 : 0.5, tint: e.k > 0.5 ? 0xffb050 : 0xf0541e, alpha: 0.5 + 0.5 * Math.sin(t * 6 + e.s * 9), z: 9 });
    this.glow.end();
    this.lights.end();
  }

  /** The legion marches along the wall without end. */
  private march(solid: Batch, z: number): void {
    const gap = 21;
    const line = 14;
    const lap = CITY_W + 80;
    for (let i = 0; i < line * 2; i++) {
      const group = Math.floor(i / line);
      const x = ((((this.time * 11 - i * gap - group * 190) % lap) + lap) % lap) - 40;
      if (Math.abs(x - this.stage.cam.x) > this.stage.viewW / 2 + 20) continue;
      const bearer = i % line === 0 || i % line === 7;
      const f = Math.floor(this.time * 7 + i * 0.35) % MARCH_FRAMES;
      solid.draw((bearer ? this.art.bearers : this.art.soldiers)[f]!, Math.round(x), WALK + 1, { ay: 1 });
      if (i % 4 !== 2) continue;
      // Every few soldiers one holds a torch
      const pic = this.effects.flames.small[Math.floor(this.time * 12 + i) % this.effects.flames.small.length]!;
      const spot = [Math.round(x) + 4, WALK - 26] as const;
      solid.draw(pic, ...spot, { ay: 1, sx: 0.8 });
      this.glow.draw(pic, ...spot, { ay: 1, sx: 0.8, alpha: 0.7, z });
      this.glow.draw(this.effects.light, spot[0], spot[1] - 5, { sx: 0.42, tint: 0xb04a1c, alpha: 0.6, z });
      this.lights.draw(this.effects.light, spot[0], spot[1] + 6, { sx: 0.9, tint: 0xffb070, alpha: 0.6 });
    }
  }

  /** Fiends circle under the tear. */
  private fly(back: Batch, X: number): void {
    const { cam, viewW, viewH } = this.stage;
    const top = cam.y - viewH / 2;
    this.fiends.forEach((f, i) => {
      const a = f.a + this.time * f.v;
      const side = i % 2 ? 0.3 : -0.3;
      const x = cam.x - X + side * viewW + Math.cos(a) * f.r;
      const y = top + viewH * 0.36 + f.h + Math.sin(a * 2) * 16;
      back.draw(this.art.fiends[Math.floor(this.time * 8 * (1.3 - f.s * 0.3) + i * 2) % WING_FRAMES]!, Math.round(x), Math.round(y), { sx: f.s * (Math.sin(a) * f.v > 0 ? -1 : 1), sy: f.s });
    });
  }
}
