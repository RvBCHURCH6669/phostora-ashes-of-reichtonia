import { Container, Sprite, type Texture } from 'pixi.js';
import { pack, single } from '../art/atlas';
import { CITY_H, CITY_W, farCity, midCity, nearWall, statue, STREET, WALK, type CityLayer } from '../art/city';
import { BURNS, burning, FLAME_ROOM, flying, hanging, lump, LUMPS } from '../art/flags';
import { fiend, flag, FLAG_FRAMES, pane, WING_FRAMES } from '../art/cityLife';
import { SIDE, DOWN, type Figure } from '../art/figures';
import { story } from '../core/storyData';
import { mix } from '../art/colour';
import type { EffectArt } from '../art/effects';
import { hash2 } from '../core/rng';
import { settings } from '../core/settings';
import { Batch } from './batch';
import { Rift, riftLine } from './rift';
import { QUALITY, type Stage } from './stage';

type Burning = { body: Texture; glow: Texture }[];
interface CityArt {
  layers: { data: CityLayer; picture: Texture }[];
  statues: Texture[];
  /** Every flag burns: first how far it has gone, then the frame. The fire has its own pictures. */
  flags: Burning[];
  banners: Burning[];
  /** The great flags on the towers of the wall. */
  standards: Burning[];
  lumps: { body: Texture; glow: Texture }[][];
  fiends: Texture[];
  pane: Texture;
}
let art: CityArt | null = null;

/** Painted once, then kept, so coming back to the menu is instant. */
function paint(): CityArt {
  const all: { w: number; h: number; px: Uint8ClampedArray }[] = [];
  const keep = (p: { w: number; h: number; px: Uint8ClampedArray; glow?: Uint8ClampedArray | null }): number => {
    all.push({ w: p.w, h: p.h, px: p.px });
    if (p.glow) all.push({ w: p.w, h: p.h, px: p.glow });
    return all.length - (p.glow ? 2 : 1);
  };
  const burn = (make: (f: number) => ReturnType<typeof flag>, free: 'right' | 'down', pole: number): number[][] => BURNS.map((share, n) => Array.from({ length: FLAG_FRAMES }, (_, f) => keep(burning(make(f), share, f, n * 5 + pole, free, pole))));
  const flags = burn(flag, 'right', 5);
  const banners = burn((f) => hanging(f / FLAG_FRAMES), 'down', 5);
  const standards = burn((f) => flying(f / FLAG_FRAMES), 'right', 5);
  const lumps = Array.from({ length: LUMPS }, (_, k) => [0, 1, 2].map((f) => keep(lump(k, f))));
  const fiends = Array.from({ length: WING_FRAMES }, (_, f) => keep(fiend(f)));
  const statues = [keep(statue(false)), keep(statue(true))];
  const light = keep(pane());
  const t = pack(all);
  const pair = (i: number): { body: Texture; glow: Texture } => ({ body: t[i]!, glow: t[i + 1]! });
  return {
    layers: [farCity(), midCity(), nearWall()].map((data) => ({ data, picture: single(data.picture) })),
    flags: flags.map((l) => l.map(pair)), banners: banners.map((l) => l.map(pair)), standards: standards.map((l) => l.map(pair)), lumps: lumps.map((l) => l.map(pair)), fiends: fiends.map((i) => t[i]!), statues: statues.map((i) => t[i]!), pane: t[light]!,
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
  /** Which lump it is, and how fast it tumbles. */
  kind: number;
  spin: number;
}
type Fear = 'flail' | 'duck' | 'cover' | 'point' | 'freeze' | 'stumble' | 'death';
/** One man on the wall. Everybody is afraid in a way of their own. */
interface Man {
  x: number;
  who: string;
  does: Fear;
  since: number;
  left: number;
  way: 1 | -1;
  speed: number;
  /** Some mostly run, some mostly cannot move at all. */
  nerve: number;
  seed: number;
}
/** What was in the fire. */
interface Born {
  depth: Depth;
  x: number;
  y: number;
  kind: string;
  age: number;
  life: number;
  way: 1 | -1;
  speed: number;
  next: number;
  strike: number;
  size: number;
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
  private readonly men: Man[] = [];
  private born: Born[] = [];

  constructor(
    private readonly stage: Stage,
    private readonly effects: EffectArt,
    /** Soldiers and demons, as soon as they are drawn. */
    private readonly figures: Record<string, Figure>,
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
    const n = story.menu.soldiers[settings.quality];
    for (let i = 0; i < n; i++) this.men.push(this.man((CITY_W / n) * (i + Math.random() * 0.8)));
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
    this.meteors.push({ depth, x: from, y, vx: (goal - from) / seconds, vy: (ground - y) / seconds - 20 * seconds, size: depth === 0 ? rand(0.3, 0.55) : depth === 1 ? rand(0.55, 1.1) : rand(1.1, 1.9), ground, puff: 0, kind: Math.floor(Math.random() * LUMPS), spin: rand(-5, 5) });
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
    this.bear(m);
  }

  // ---- What the fire brings ----

  /** The fire gets up. In the streets far away it is only a small dark shape, on the wall it is as large as a man. */
  private bear(m: Meteor): void {
    if (this.born.length >= story.menu.demons[settings.quality] || (m.depth === 0 && Math.random() < 0.5)) return;
    const [a, b] = story.menu.demonLife as [number, number];
    this.born.push({ depth: m.depth, x: m.x, y: m.depth === 2 ? WALK + 1 : m.y + 4, kind: Math.random() < 0.6 ? 'imp' : 'hell_thrall', age: 0, life: rand(a, b), way: m.vx < 0 ? -1 : 1, speed: rand(20, 34), next: rand(0.4, 1), strike: 0, size: [0.32, 0.55, 1][m.depth]! });
  }
  private man(x: number): Man {
    return { x, who: ['menu_a', 'menu_a', 'menu_b', 'menu_c'][Math.floor(Math.random() * 4)]!, does: 'freeze', since: 0, left: rand(0, 1.5), way: Math.random() < 0.5 ? 1 : -1, speed: rand(26, 44), nerve: Math.random(), seed: Math.random() * 9 };
  }
  /** What somebody does next, by what they are like and by how close the claws are. */
  private panic(m: Man, danger: Born | null): void {
    const roll = Math.random();
    m.since = 0;
    if (danger) {
      m.way = danger.x > m.x ? -1 : 1;
      m.does = roll < 0.62 ? 'flail' : roll < 0.78 ? 'cover' : roll < 0.9 ? 'stumble' : 'freeze';
    } else if (m.nerve < 0.22) m.does = roll < 0.6 ? 'freeze' : roll < 0.85 ? 'duck' : 'point';
    else m.does = roll < 0.4 ? 'flail' : roll < 0.55 ? 'duck' : roll < 0.7 ? 'cover' : roll < 0.84 ? 'point' : roll < 0.94 ? 'stumble' : 'freeze';
    if (Math.random() < 0.35 && !danger) m.way = m.way === 1 ? -1 : 1;
    m.left = m.does === 'stumble' ? 1.1 : m.does === 'flail' ? rand(0.9, 3.4) : rand(0.7, 2.4);
  }
  private live(dt: number): void {
    for (const m of this.men) {
      m.since += dt;
      m.left -= dt;
      if (m.does === 'death') {
        // Somebody else runs up from the side
        if (m.left < 0) Object.assign(m, this.man(Math.random() < 0.5 ? -30 : CITY_W + 30), { does: 'flail', left: 3, way: m.x > CITY_W / 2 ? 1 : -1 });
        if (m.x < 0) m.way = 1;
        if (m.x > CITY_W) m.way = -1;
        continue;
      }
      const near = this.born.find((b) => b.depth === 2 && b.age > 0.7 && Math.abs(b.x - m.x) < 62) ?? null;
      if (m.left < 0 || (near && m.does !== 'flail' && m.does !== 'stumble' && Math.random() < dt * 5)) this.panic(m, near);
      if (m.does === 'flail') m.x += m.way * m.speed * (near ? 1.35 : 1) * dt;
      if (m.does === 'stumble' && m.since < 0.35) m.x += m.way * m.speed * 0.8 * dt;
      if (m.x < 6) m.way = 1;
      if (m.x > CITY_W - 6) m.way = -1;
    }
    this.born = this.born.filter((b) => {
      b.age += dt;
      b.strike = Math.max(0, b.strike - dt);
      if (b.age > b.life) {
        // Gone in smoke and sparks
        for (let i = 0; i < 5; i++) this.spark(b.depth, b.x, b.y - 12 * b.size, 40 * b.size + 10, 1.6);
        this.smoke(b.depth, b.x, b.y - 8 * b.size, 0.5 * b.size, 0x5a2030);
        return false;
      }
      if (b.age < 0.75) return true;
      const prey = b.depth === 2 ? this.men.reduce<Man | null>((best, m) => (m.does !== 'death' && (!best || Math.abs(m.x - b.x) < Math.abs(best.x - b.x)) ? m : best), null) : null;
      if (prey) {
        const far = prey.x - b.x;
        b.way = far < 0 ? -1 : 1;
        if (Math.abs(far) > 15) b.x += b.way * b.speed * 1.25 * dt;
        else if ((b.next -= dt) < 0) {
          b.next = rand(0.7, 1.3);
          b.strike = 0.3;
          for (let i = 0; i < 4; i++) this.spark(2, prey.x, WALK - 16, 34, 1.4);
          if (Math.random() < 0.55) Object.assign(prey, { does: 'death', since: 0, left: rand(3, 6), way: b.way });
          else this.panic(prey, b);
        }
      } else {
        b.x += b.way * b.speed * b.size * dt;
        if ((b.next -= dt) < 0) {
          b.next = rand(0.6, 2);
          if (Math.random() < 0.4) b.way = b.way === 1 ? -1 : 1;
          else b.strike = 0.3;
        }
      }
      return true;
    });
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
    this.live(dt);
    // Bits of burning cloth drift off the flags
    if (Math.random() < dt * 9) {
      const d = (Math.random() < 0.6 ? 2 : 1) as Depth;
      const { flags, banners } = this.art.layers[d]!.data;
      const f = [...flags, ...banners][Math.floor(Math.random() * (flags.length + banners.length))];
      if (f) this.add({ depth: d, x: f.x + rand(4, 34), y: f.y + rand(-34, 26), vx: rand(8, 26), vy: -rand(8, 26), fall: -4, left: 1.8, life: 1.8, size: 0.7, grow: -0.2, from: 0xffd070, to: 0x8a1c1c, smoke: 0 });
    }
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
      // Most flags burn. Every one of them has gone a different way
      const cloth = (batch: Batch, set: Burning[], f: { x: number; y: number }, i: number, ay: number, wide: number, speed: number): void => {
        if (!sees(f.x, 30)) return;
        const pics = set[(i * 7 + d) % set.length]!;
        const pic = pics[Math.floor(t * speed + i * 3) % FLAG_FRAMES]!;
        const o = { ax: wide ? 3.5 / wide : 0.5, ay };
        const y = f.y + (ay ? 4 : -FLAME_ROOM);
        batch.draw(pic.body, f.x, y, o);
        this.glow.draw(pic.glow, f.x + X, y, { ...o, alpha: 0.85, z: batch === slice.back ? z - 1.5 : z });
        const light = { x: f.x + (wide ? wide * 0.4 : 0), y: f.y + (ay ? -24 : 26) };
        this.glow.draw(fx.light, light.x + X, light.y, { sx: 0.5 + Math.sin(t * 8 + i * 2) * 0.05, tint: 0xa03414, alpha: 0.4, z: batch === slice.back ? z - 1.5 : z });
      };
      data.flags.forEach((f, i) => cloth(slice.back, d === 2 ? a.standards : a.flags, f, i, 1, d === 2 ? 51 : 34, 9));
      data.banners.forEach((f, i) => cloth(slice.solid, a.banners, f, i + 1, 0, 0, 6));

      if (d === 2) this.wall(slice.solid, z);
      this.demons(slice.solid, d, X, z, sees);
      for (const m of this.meteors) {
        if (m.depth !== d || !sees(m.x, 40)) continue;
        const pic = a.lumps[m.kind]![Math.floor(t * 14 + m.kind) % 3]!;
        const o = { turn: t * m.spin + m.kind, sx: m.size, z };
        // It falls behind the roofs of its own slice only at the very end
        slice.solid.draw(pic.body, m.x, m.y, o);
        this.glow.draw(pic.glow, m.x + X, m.y, { ...o, alpha: 0.95 });
        // Torn flames that trail behind it
        const back = Math.atan2(m.vy, m.vx) + Math.PI;
        for (let k = 0; k < 3; k++) {
          const flick = fx.flames.medium[Math.floor(t * 15 + k * 4 + m.kind) % fx.flames.medium.length]!;
          const q = { ay: 0.9, turn: back + Math.PI / 2 + (k - 1) * 0.34, sx: m.size * 0.62, sy: m.size * (1 - Math.abs(k - 1) * 0.3), z };
          slice.solid.draw(flick, m.x + Math.cos(back) * 5 * m.size, m.y + Math.sin(back) * 5 * m.size, q);
          this.glow.draw(flick, m.x + X + Math.cos(back) * 5 * m.size, m.y + Math.sin(back) * 5 * m.size, { ...q, alpha: 0.7 });
        }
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

  /** The men on the wall. No two of them do the same thing at the same time. */
  private wall(solid: Batch, z: number): void {
    for (const m of this.men) {
      const f = this.figures[m.who];
      if (!f || Math.abs(m.x - this.stage.cam.x) > this.stage.viewW / 2 + 24) continue;
      // Those who stare, stare at us or at the sky
      const front = m.does === 'freeze' || (m.does === 'point' && m.seed > 4.5) || (m.does === 'duck' && m.seed > 6);
      const quick = m.does === 'flail' ? m.speed / 36 : 0.75 + m.seed * 0.06;
      const frame = f.at(m.does, front ? DOWN : SIDE, m.since * quick + (m.does === 'stumble' || m.does === 'death' ? 0 : m.seed));
      const shiver = m.does === 'freeze' || m.does === 'duck' ? Math.round(Math.sin(this.time * 38 + m.seed * 7) * 0.6) : 0;
      solid.draw(frame.body, Math.round(m.x) + shiver, WALK + 2, { ax: f.def.ox / f.def.w, ay: f.def.oy / f.def.h, sx: m.way * 1.02, sy: 1.02, tint: 0xd89a94, alpha: m.does === 'death' ? Math.min(1, m.left * 1.5) : 1 });
      if (m.seed > 7.4 && m.does !== 'death') {
        // A few still have a torch in the hand
        const pic = this.effects.flames.small[Math.floor(this.time * 12 + m.seed * 3) % this.effects.flames.small.length]!;
        const x = Math.round(m.x) + m.way * 7;
        solid.draw(pic, x, WALK - 22, { ay: 1, sx: 0.8 });
        this.glow.draw(pic, x, WALK - 22, { ay: 1, sx: 0.8, alpha: 0.7, z });
        this.glow.draw(this.effects.light, x, WALK - 27, { sx: 0.42, tint: 0xb04a1c, alpha: 0.6, z });
        this.lights.draw(this.effects.light, x, WALK - 16, { sx: 0.9, tint: 0xffb070, alpha: 0.6 });
      }
    }
  }

  /** Out of the fire, onto two feet, and straight at the nearest throat. */
  private demons(solid: Batch, d: Depth, X: number, z: number, sees: (x: number, r?: number) => boolean): void {
    for (const b of this.born) {
      const f = this.figures[b.kind];
      if (b.depth !== d || !f || !sees(b.x, 20)) continue;
      const rise = Math.min(1, b.age / 0.75);
      const frame = b.strike > 0 ? f.at('attack', SIDE, 0.3 - b.strike) : rise < 1 ? f.at('hurt', SIDE, 0) : f.at('walk', SIDE, b.age * (b.speed / 22));
      const o = { ax: f.def.ox / f.def.w, ay: f.def.oy / f.def.h, sx: b.way * b.size * (1.3 - rise * 0.3), sy: b.size * (0.25 + rise * 0.75) };
      solid.draw(frame.body, b.x, b.y, { ...o, tint: d === 2 ? 0xe8a8a0 : 0x9a5a62 });
      if (frame.glow) this.glow.draw(frame.glow, b.x + X, b.y, { ...o, alpha: 0.9, z });
      // While it takes shape it is still made of fire
      if (rise < 1) {
        this.glow.draw(frame.body, b.x + X, b.y, { ...o, tint: 0xff8a2a, alpha: 1 - rise, z });
        this.glow.draw(this.effects.light, b.x + X, b.y - 10 * b.size, { sx: 1.1 * b.size, tint: 0xff7a2a, alpha: 0.8 * (1 - rise), z });
      }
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
