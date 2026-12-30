import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { single } from '../art/atlas';
import { mix } from '../art/colour';
import { building, type BuildingPlan } from '../art/buildings';
import type { EffectArt } from '../art/effects';
import { DOWN, SIDE, UP, type Figure, type Side } from '../art/figures';
import { hash2, Rng } from '../core/rng';
import { settings } from '../core/settings';
import { story } from '../core/storyData';
import { country, LAND, puff, ringWall, WALL_DOT, type Country, type Ring } from '../art/land';
import { Batch } from './batch';
import type { Stage } from './stage';

const W = 2100;
const H = 1330;
const MID = { x: W / 2, y: 600 };
const CITY = { x: MID.x, y: MID.y, rx: 960, ry: 590 };
const O = story.outro;

interface Crawler {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: string;
  seed: number;
  size: number;
}
interface Flier {
  x: number;
  y: number;
  a: number;
  v: number;
  /** Seconds until it leaves the roof, and how high it is after that. */
  wait: number;
  z: number;
  seed: number;
}

/** Red from the fire below at first, then only dark. */
const mixSmoke = (age: number): number => mix(0x8a4a3a, 0x2c2430, Math.min(1, age * 3));

type House = { t: Texture; ax: number; ay: number; w: number; h: number; fires: { x: number; y: number }[] };
interface OutroArt {
  land: Country;
  ring: Ring;
  country: Texture;
  wall: Texture;
  puff: Texture;
  kinds: House[];
  temple: House;
  jail: House;
  gate: House;
}
let ready: OutroArt | null = null;
/** Paints everything large. It takes a moment, so it is done while the ship is being loaded and not when the music plays. */
export function prepareOutro(): OutroArt {
  if (ready) return ready;
  const make = (style: BuildingPlan['style'], w: number, d: number, h: number, look: number, burn: number): House => {
    const p = building({ style, w, d, h, look, burn });
    return { t: single(p, 'linear'), ax: p.ox / p.w, ay: p.oy / p.h, w: p.w, h: p.h, fires: p.fires };
  };
  const kinds = [
    make('timber', 5, 4, 3.2, 0, 1), make('timber', 5, 4, 3.2, 1, 2), make('timber', 6, 4, 3.4, 2, 1), make('timber', 4.6, 4, 3.2, 3, 0), make('row', 7, 4, 3, 1, 1), make('row', 7, 4, 3, 2, 2),
    make('insula', 8, 4, 5, 0, 1), make('insula', 8, 4, 4.6, 1, 2), make('insula', 8, 4, 5, 2, 0), make('timber', 5.4, 4, 3.4, 5, 1),
  ];
  const temple = make('temple', 12, 6, 4.6, 3, 1);
  const jail = make('jail', 16, 5, 4, 1, 0);
  const gate = make('gate', 13, 3, 5, 1, 2);
  const land = country(CITY, H - 120);
  const ring = ringWall(CITY);
  return (ready = { land, ring, country: single(land.picture), wall: single(ring.picture), puff: single(puff(), 'linear'), kinds, temple, jail, gate });
}

/** The camera pulls back over Tripolis until the whole city lies below, black with demons, and they begin to spread. */
export class Outro {
  private time = 0;
  private readonly art = prepareOutro();
  private readonly root = new Container();
  private readonly hot = new Container();
  private readonly crowd: Batch;
  private readonly fire: Batch;
  private readonly glow: Batch;
  private readonly sky: Batch;
  private readonly near: Batch;
  private readonly haze: Batch;
  private readonly crawlers: Crawler[] = [];
  private readonly fliers: Flier[] = [];
  private readonly fires: { x: number; y: number; s: number; seed: number }[] = [];
  private readonly smokes: { x: number; y: number; s: number; seed: number }[] = [];
  private readonly gaps: number[] = [];
  private wall!: Sprite;
  /** Wings right in front of the camera: when, from where, and how large. */
  private readonly passes = [[1.5, -1, 0.3], [3.3, 1, 0.1], [4.6, -1, -0.25], [6.2, 1, 0.35], [7.4, -1, 0.05]] as const;

  constructor(
    private readonly stage: Stage,
    private readonly fx: EffectArt,
    private readonly figures: Record<string, Figure>,
  ) {
    stage.cam.x = stage.cam.y = 0;
    stage.ambient = [0.72, 0.56, 0.64];
    stage.ground.addChild(this.root);
    stage.glow.addChild(this.hot);
    this.ground();
    this.city();
    this.root.addChild(this.wall);
    const roofs = new Container();
    this.root.addChild(roofs);
    this.fire = new Batch(roofs);
    const people = new Container();
    this.root.addChild(people);
    this.crowd = new Batch(people);
    const smoke = new Container();
    this.root.addChild(smoke);
    this.haze = new Batch(smoke);
    const air = new Container();
    this.root.addChild(air);
    this.sky = new Batch(air);
    this.glow = new Batch(this.hot, 'add');
    this.near = new Batch(stage.labels);
    this.fill();
  }

  /** The country around the city, the streets inside it, and the wall between the two. */
  private ground(): void {
    const { land, ring } = this.art;
    const all = new Sprite(this.art.country);
    all.position.set(LAND.x, LAND.y);
    all.scale.set(LAND.dot);
    this.root.addChild(all);
    const g = new Graphics();
    g.ellipse(MID.x, MID.y, 950, 580).fill(0x4a343c);
    // Streets, wide ones and narrow ones
    const inside = (dx: number): number => 575 * Math.sqrt(Math.max(0, 1 - (dx / 950) ** 2));
    for (let i = -4; i <= 4; i++) g.rect(MID.x + i * 212 - 11, MID.y - inside(i * 212), 22, inside(i * 212) * 2).fill({ color: 0x7a626a, alpha: 0.85 });
    for (let i = -5; i <= 5; i++) {
      const half = 940 * Math.sqrt(Math.max(0, 1 - ((i * 98) / 580) ** 2));
      g.rect(MID.x - half, MID.y + i * 98 - 5, half * 2, 14).fill({ color: 0x7a626a, alpha: 0.7 });
    }
    // The quay
    g.rect(MID.x - 620, H - 138, 1240, 30).fill(0x6a4a3a).rect(MID.x - 620, H - 112, 1240, 6).fill(0x2a1c1c);
    this.root.addChild(g);
    this.wall = new Sprite(this.art.wall);
    this.wall.position.set(ring.x, ring.y);
    this.wall.scale.set(WALL_DOT);
    this.gaps.push(...ring.gaps);
    for (const f of [...land.fires, ...ring.fires]) this.fires.push({ ...f, seed: this.fires.length * 3 });
    for (const [n, f] of [...land.smoke, ...ring.fires].entries()) this.smokes.push({ ...f, seed: hash2(n, 3) });
  }

  private city(): void {
    const { kinds, temple, jail, gate } = this.art;
    const list: { k: (typeof kinds)[number]; x: number; y: number }[] = [];
    const inside = (x: number, y: number, m = 0): boolean => ((x - MID.x) / (940 - m)) ** 2 + ((y - MID.y) / (570 - m)) ** 2 < 1;
    for (let row = 0; row < 12; row++) {
      const y = MID.y - 520 + row * 98 + (row % 2) * 4;
      for (let x = 90; x < W - 120; ) {
        const k = kinds[Math.floor(hash2(x, row, 7) * kinds.length)]!;
        const wide = k.w - 14;
        // Leave the square before the temple and the avenues open
        const open = Math.abs(x + wide / 2 - MID.x) < 190 && y > MID.y - 60 && y < MID.y + 150;
        if (!open && inside(x, y - 20, 24) && inside(x + wide, y - 20, 24)) list.push({ k, x, y });
        x += wide + 5 + (hash2(x, row, 9) > 0.8 ? 16 : 0);
      }
    }
    list.push({ k: temple, x: MID.x - 96, y: MID.y - 34 }, { k: jail, x: MID.x - 560, y: MID.y + 60 }, { k: gate, x: MID.x - 104, y: MID.y + 586 });
    list.sort((a, b) => a.y - b.y);
    for (const { k, x, y } of list) {
      const s = new Sprite(k.t);
      s.anchor.set(k.ax, k.ay);
      s.position.set(x, y);
      this.root.addChild(s);
      for (const f of k.fires.slice(0, hash2(x, y, 3) > 0.45 ? 1 : 0)) this.fires.push({ x: x + f.x, y: y - f.y, s: 1, seed: this.fires.length * 3 });
    }
  }

  private fill(): void {
    const n = O.demons[settings.quality];
    const rng = new Rng(11);
    const kinds = ['imp', 'imp', 'hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'burning_legion', 'burning_legion', 'hellhound'].filter((k) => this.figures[k]);
    for (let i = 0; i < n; i++) {
      // Most in the city, thick around the square where the camera starts
      const close = i < n * 0.22;
      const a = rng.range(0, Math.PI * 2);
      const d = Math.sqrt(rng.next());
      const x = MID.x + Math.cos(a) * d * (close ? 250 : 940);
      const y = MID.y + 40 + Math.sin(a) * d * (close ? 170 : 560);
      // They climb up the houses as easily as they run
      const climb = rng.chance(0.45);
      const way = climb ? -Math.PI / 2 + rng.range(-0.3, 0.3) : rng.range(0, Math.PI * 2);
      const v = rng.range(9, 26) * (climb ? 0.7 : 1);
      this.crawlers.push({ x, y, vx: Math.cos(way) * v, vy: Math.sin(way) * v * 0.75, kind: rng.pick(kinds), seed: rng.range(0, 9), size: rng.range(0.9, 1.15) });
    }
    // Through the holes in the wall, and out over the country
    for (let i = 0; i < n * O.beyond; i++) {
      const a = rng.chance(0.6) ? rng.pick(this.gaps) + rng.range(-0.1, 0.1) : rng.range(0, Math.PI * 2);
      const d = 1.02 + rng.next() ** 1.6 * 0.95;
      const y = MID.y + Math.sin(a) * d * 590;
      if (y > H - 150) continue;
      const v = rng.range(26, 60);
      this.crawlers.push({ x: MID.x + Math.cos(a) * d * 960, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, kind: rng.pick(kinds), seed: rng.range(0, 9), size: rng.range(1.3, 1.8) });
    }
    if (this.figures.pit_brute) for (let i = 0; i < n / 60; i++) this.crawlers.push({ x: MID.x + rng.range(-700, 700), y: MID.y + rng.range(-300, 380), vx: rng.range(-8, 8), vy: rng.range(-5, 5), kind: 'pit_brute', seed: rng.range(0, 9), size: 1 });
    const fields = this.fires.filter((f) => f.y < H - 160 && Math.hypot((f.x - MID.x) / 960, (f.y - MID.y) / 590) > 1.1);
    for (let i = 0; i < O.wings[settings.quality]; i++) {
      if (i % 5 < 2 && fields.length) {
        // Some take off from the burning fields
        const f = rng.pick(fields);
        this.fliers.push({ x: f.x, y: f.y, a: rng.range(0, Math.PI * 2), v: rng.range(90, 170), wait: rng.range(O.seconds * 0.3, O.seconds * 0.85), z: 0, seed: rng.range(0, 9) });
        continue;
      }
      const a = rng.range(0, Math.PI * 2);
      const d = Math.sqrt(rng.next());
      this.fliers.push({ x: MID.x + Math.cos(a) * d * 700, y: MID.y + Math.sin(a) * d * 420, a: a + rng.range(-0.5, 0.5), v: rng.range(70, 150), wait: rng.range(0, O.seconds * 0.75), z: 0, seed: rng.range(0, 9) });
    }
  }

  /** Slow at first, then further and further. */
  private zoom(): number {
    // The whole city is in sight a while before the picture goes black
    const k = Math.min(1, this.time / (O.seconds * 0.8));
    const e = 1 - (1 - k) ** 2.2 * (1 + k * 1.2);
    // At the end the whole city is in the picture, and the country on both sides of it
    const far = Math.max(this.stage.viewW / O.wide, this.stage.viewH / O.tall);
    return Math.exp(Math.log(O.near) + (Math.log(far) - Math.log(O.near)) * e);
  }

  draw(dt: number): void {
    this.time += dt;
    const { time: t, stage: s, fx } = this;
    const z = this.zoom();
    const k = Math.min(1, t / O.seconds);
    const cx = MID.x;
    const cy = MID.y + 40 - k * 70;
    const roll = Math.sin(k * Math.PI * 0.5) * -0.035;
    for (const c of [this.root, this.hot]) {
      c.pivot.set(cx, cy);
      c.position.set(0, 0);
      c.scale.set(z);
      c.rotation = roll;
    }
    const halfW = s.viewW / 2 / z + 60;
    const halfH = s.viewH / 2 / z + 80;
    const sees = (x: number, y: number): boolean => Math.abs(x - cx) < halfW && Math.abs(y - cy) < halfH;

    this.fire.begin();
    this.glow.begin();
    for (const [i, f] of this.fires.entries()) {
      if (!sees(f.x, f.y)) continue;
      const set = fx.flames.large;
      const pic = set[Math.floor(t * 11 + f.seed) % set.length]!;
      const o = { ay: 1, sx: f.s * (i % 2 ? -1 : 1), sy: f.s * (1 + Math.sin(t * 5 + i) * 0.1) };
      this.fire.draw(pic, f.x, f.y, o);
      this.glow.draw(pic, f.x, f.y, { ...o, alpha: 0.5 });
      this.glow.draw(fx.light, f.x, f.y - 10, { sx: 1.5 * f.s, tint: 0xb83a14, alpha: 0.22 });
    }
    this.fire.end();
    this.haze.begin();
    for (const m of this.smokes) {
      if (!sees(m.x, m.y)) continue;
      for (let i = 0; i < 6; i++) {
        // It rises, spreads, and drifts away to the east
        const age = (t * 0.06 + i / 6 + m.seed) % 1;
        const x = m.x + age * 230 + Math.sin(age * 5 + m.seed * 9) * 16;
        const y = m.y - 40 - age * 340;
        const size = (0.55 + age * 2.3) * Math.sqrt(m.s);
        const alpha = Math.min(1, age * 7) * (1 - age) ** 0.7;
        this.haze.draw(this.art.puff, x, y, { sx: size * 2.1, sy: size * 1.7, tint: mixSmoke(age), alpha: alpha * 0.6, turn: m.seed * 6 + i });
        // Lumps in it, so that it does not look like fog
        this.haze.draw(this.art.puff, x + Math.sin(i * 4 + m.seed * 20) * 34, y - 12, { sx: size, tint: 0x241c24, alpha: alpha * 0.5, turn: i + age });
      }
    }
    this.haze.end();

    this.crowd.begin();
    for (const c of this.crawlers) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      // Nobody walks on the water
      if (c.y > H - 150) c.vy = -Math.abs(c.vy);
      // Whoever reaches a ridge turns and goes on somewhere else
      if (Math.sin(t * 0.7 + c.seed * 5) > 0.985) [c.vx, c.vy] = [c.vy * 1.3, -c.vx * 0.75];
      if (!sees(c.x, c.y)) continue;
      const f = this.figures[c.kind]!;
      const side: Side = Math.abs(c.vx) > Math.abs(c.vy) * 1.2 ? SIDE : c.vy > 0 ? DOWN : UP;
      const frame = f.at('walk', side, t * 0.9 + c.seed);
      const o = { ax: f.def.ox / f.def.w, ay: f.def.oy / f.def.h, sx: (side === SIDE && c.vx < 0 ? -1 : 1) * c.size, sy: c.size };
      this.crowd.draw(frame.body, c.x, c.y, { ...o, tint: 0xb48a92 });
      if (frame.glow) this.glow.draw(frame.glow, c.x, c.y, { ...o, alpha: 0.9 });
    }
    this.crowd.end();

    // They take off from the roofs and go out over the wall in every direction
    this.sky.begin();
    const wings = this.figures.winged_fiend;
    if (wings) for (const f of this.fliers) {
      if ((f.wait -= dt) > 0) continue;
      f.z += dt;
      const v = f.v * Math.min(1.6, 0.3 + f.z * 0.5);
      f.x += Math.cos(f.a) * v * dt;
      f.y += Math.sin(f.a) * v * 0.7 * dt - dt * 12;
      if (!sees(f.x, f.y)) continue;
      const side: Side = Math.abs(Math.cos(f.a)) > 0.55 ? SIDE : Math.sin(f.a) > 0 ? DOWN : UP;
      const frame = wings.at('walk', side, t * 1.2 + f.seed);
      const size = 1 + Math.min(1.8, f.z * 0.42);
      const o = { ax: 0.5, ay: 0.6, sx: size * (side === SIDE && Math.cos(f.a) < 0 ? -1 : 1), sy: size };
      this.sky.draw(frame.body, f.x, f.y - f.z * 16, { ...o, tint: 0xc8a0a8 });
    }
    this.sky.end();
    this.glow.end();

    // Black wings that cut across the picture
    this.near.begin();
    if (wings) for (const [at, dir, high] of this.passes) {
      const q = (t - at) / 0.85;
      if (q < 0 || q > 1) continue;
      const beat = wings.at('walk', SIDE, t * 1.6 + at);
      const x = dir * (q - 0.5) * (s.viewW + 520);
      const y = high * s.viewH + Math.sin(q * Math.PI) * -40;
      this.near.draw(beat.body, x, y, { sx: 4.4 * dir, sy: 4.4, tint: 0x0c0610, alpha: 0.94, turn: dir * 0.16 });
      this.near.draw(fx.light, x - dir * 130, y, { sx: 5, sy: 0.35, tint: 0xffb090, alpha: 0.12 });
    }
    this.near.end();
  }
  get done(): boolean {
    return this.time >= O.seconds;
  }
}
