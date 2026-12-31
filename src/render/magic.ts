import type { EffectArt } from '../art/effects';
import { STATUSES, type Element } from '../core/data';
import { hash2 } from '../core/rng';
import { settings } from '../core/settings';
import { PPM, SQUASH, TAU, toFloor } from '../core/space';
import type { World, WorldEvent } from '../combat/world';
import type { Actor } from '../entities/actor';
import type { Hero } from '../entities/hero';
import { bloodColours } from '../entities/powers';
import type { Batch, DrawOptions } from './batch';
import type { Particles } from './particles';
import type { Light } from './scenery';
import type { Stage } from './stage';

/** Each element from its brightest to its darkest colour. */
export const ELEMENTS: Record<Element, readonly [number, number, number]> = {
  blow: [0xffffff, 0xe8e0f4, 0x8a7ab0],
  fire: [0xffe28a, 0xff9a3a, 0xb0241a],
  cold: [0xffffff, 0x8fdcff, 0x2f6fe0],
  poison: [0xe8ffb0, 0x86dc3e, 0x2a7a2a],
  acid: [0xf4ffb0, 0xc4f03a, 0x5a8a1a],
  lightning: [0xffffff, 0x9fc8ff, 0x3a5aff],
  magic: [0xffffff, 0xb494ff, 0x5a36e0],
  holy: [0xffffff, 0xffe08a, 0xf09a2a],
  shadow: [0xe0b8ff, 0x8a44e0, 0x2c1050],
  wild: [0xffffff, 0xff6fd0, 0xffe04a],
};

interface Arc { x: number; y: number; tx: number; ty: number; element: Element; straight: boolean; wide: number; age: number; seed: number }
interface Layers { floor: Batch; sorted: Batch; above: Batch; glow: Batch; labels: Batch }
const AIR = 1e5;
const FLOOR = -1e4;

/** Everything that shines, crackles, creeps or hums because somebody used a power. */
export class Magic {
  private readonly arcs: Arc[] = [];
  private readonly rootsList: { x: number; y: number; r: number; age: number }[] = [];
  private time = 0;

  constructor(
    private readonly stage: Stage,
    private readonly art: EffectArt,
    private readonly particles: Particles,
    private readonly on: Layers,
    private readonly host: { light(l: Light): void; flash(x: number, y: number, r: number, colour: number, life: number): void; ring(x: number, y: number, r: number, life: number, tint: number, broken: boolean): void },
  ) {}

  /** Returns true when the event was one of these. */
  react(e: WorldEvent): boolean {
    const P = this.particles;
    switch (e.type) {
      case 'arc':
        this.arcs.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, element: e.element, straight: e.straight, wide: e.wide ?? 0.2, age: 0, seed: Math.random() * 1000 });
        return true;
      case 'roots': {
        this.rootsList.push({ x: e.x, y: e.y, r: e.r, age: 0 });
        this.host.ring(e.x, e.y, e.r * 1.1, 0.4, 0x9fe07a, false);
        P.burst(26, e.x, e.y, 0.1, 2.6, { tint: 0x8a6a4a, tint2: 0x3a2a24, fall: 10, vz: 4, life: 0.7, size: 1.4 });
        return true;
      }
      case 'spell':
        this.burst(e.x, e.y, e.r, e.element, e.big);
        return true;
      case 'power':
        this.power(e.id, e.actor);
        return true;
      case 'soak':
        P.burst(9, e.actor.x, e.actor.y, 1, 3.4, { tint: 0xe8f8ff, tint2: 0x4a9ae0, glow: true, vz: 1.6, fall: 4, life: 0.35 });
        return true;
      case 'rest':
        return true;
      default:
        return false;
    }
  }

  /** A burst in the colours of an element. */
  private burst(x: number, y: number, r: number, element: Element, big: boolean): void {
    const P = this.particles;
    const [hot, mid, deep] = ELEMENTS[element];
    this.host.flash(x, y, r * 2.4 + 1.6, mid, big ? 0.5 : 0.24);
    this.host.ring(x, y, r * 1.2, big ? 0.55 : 0.32, mid, element !== 'holy');
    if (big) this.host.ring(x, y, r * 0.8, 0.4, hot, false);
    const n = Math.round(5 + r * (big ? 5 : 4));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = r * (1.2 + Math.random() * 1.9);
      P.add({ x, y, z: 0.4 + Math.random() * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0.6 + Math.random(), drag: 4.5, life: 0.3 + Math.random() * 0.3, size: 0.5 + r * 0.26, grow: 1, tint: i % 3 ? mid : hot, tint2: deep, glow: true, alpha: 0.5, picture: this.art.smoke[i % 3]!, turn: Math.random() * TAU });
    }
    P.burst(Math.round(8 + r * 7), x, y, 0.4, 2.4 + r * 1.6, { tint: hot, tint2: deep, glow: true, vz: element === 'holy' ? 4.4 : 2.6, fall: element === 'cold' ? 8 : element === 'holy' ? 1 : 4, life: big ? 1 : 0.55, drag: 1.4 });
    P.add({ x, y, z: 0.6, picture: this.art.spark, glow: true, tint: hot, life: 0.14, size: 1.3 + r * 0.8, turn: 0.4 });
    // Holy light also falls from above
    if (element === 'holy' && big) for (let i = 0; i < 26; i++) P.add({ x: x + (Math.random() - 0.5) * r * 1.8, y: y + (Math.random() - 0.5) * r * 1.8, z: 4 + Math.random() * 3, vz: -7, tint: 0xffffff, tint2: 0xffc04a, glow: true, life: 0.7, size: 1 });
  }

  private power(id: string, a: Actor): void {
    const P = this.particles;
    const { x, y } = a;
    const rise = (tint: number, tint2: number, n = 26): void => P.burst(n, x, y, 0.2, 1.6, { tint, tint2, glow: true, vz: 3, fall: -0.7, drag: 1.4, life: 1.1 });
    switch (id) {
      case 'second_wind':
        this.host.ring(x, y, 2, 0.6, 0xc8f0ff, false);
        for (let i = 0; i < 22; i++) {
          // Air drawn in from all sides
          const q = Math.random() * TAU;
          P.add({ x: x + Math.cos(q) * 2.4, y: y + Math.sin(q) * 2.4, z: 0.9, vx: -Math.cos(q) * 4, vy: -Math.sin(q) * 4, tint: 0xffffff, tint2: 0xff8a9a, glow: true, life: 0.55 });
        }
        return;
      case 'action_surge':
        this.host.flash(x, y, 6, 0xffb04a, 0.5);
        this.host.ring(x, y, 3, 0.45, 0xffc85a, true);
        return rise(0xffe8a0, 0xe0561e);
      case 'rage':
        this.host.flash(x, y, 7, 0xff3040, 0.6);
        this.host.ring(x, y, 3.6, 0.5, 0xff4a4a, true);
        return rise(0xff9a7a, 0x9a0c1c, 34);
      case 'reckless_attack':
        this.host.flash(x, y, 6, 0xff8a2a, 0.5);
        return rise(0xffe08a, 0xd8321a, 34);
      case 'holy_smite':
      case 'lay_on_hands':
        this.host.flash(x, y, 4, 0xffe08a, 0.4);
        return rise(0xffffff, 0xf0a83a, 18);
      case 'cutthroat':
        P.add({ x, y, z: 1, picture: this.art.spark, glow: true, tint: 0xffffff, life: 0.25, size: 2.4, turn: 0.3 });
        return;
      case 'vanish':
        for (let i = 0; i < 16; i++) P.add({ x: x + (Math.random() - 0.5) * 0.7, y: y + (Math.random() - 0.5) * 0.5, z: 0.2 + Math.random() * 1.3, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 1.4, vz: 0.5, drag: 2, picture: this.art.smoke[i % 3]!, tint: 0x8a6ac8, tint2: 0x1c1030, life: 0.8, size: 0.9, grow: 0.8, alpha: 0.8 });
        return;
      case 'wildsight':
        this.host.ring(x, y, 14, 1.1, 0x8fe86a, false);
        return rise(0xe8ffb0, 0x3a9a3a, 18);
      case 'arcane_recovery':
      case 'metamagic':
        this.host.flash(x, y, 4, 0x9a7aff, 0.4);
        return rise(0xe8dcff, 0x5a36e0);
      case 'ward':
        this.host.ring(x, y, 1.6, 0.4, 0x9fdcff, false);
        return rise(0xffffff, 0x3a8ae0, 16);
      case 'innate_sorcery': {
        const [one = 0xb07aff] = bloodColours((a as Hero).who.path);
        this.host.flash(x, y, 7, one, 0.7);
        this.host.ring(x, y, 3.4, 0.6, one, true);
        return rise(0xffffff, one, 40);
      }
      default:
    }
  }

  /** Glow and signs around one person. `X` and `Y` are the feet, `up` the top of the head, in art pixels. */
  around(world: World, a: Actor, X: number, Y: number, up: number, z: number): void {
    if (a.on.size) this.signs(a, X, Y, up, z);
    if (a.on.has('burning') && Math.random() < 0.3) this.particles.add({ x: a.x + (Math.random() - 0.5) * a.r * 2, y: a.y, z: 0.3 + Math.random(), vz: 1.6, tint: 0xffd98a, tint2: 0xd8321a, glow: true, life: 0.5 });
    if (a.on.has('burning')) {
      const f = this.art.flames.small[Math.floor(this.time * 12 + a.id * 3) % 8]!;
      const o: DrawOptions = { ay: 0.9, z: z + 0.6, sx: 0.8, sy: 0.9 };
      this.on.sorted.draw(f, X + 3, Y - up * 0.35, o);
      this.on.glow.draw(f, X + 3, Y - up * 0.35, { ...o, alpha: 0.8 });
    }
    if (a.on.has('rooted')) this.on.sorted.draw(this.art.root, X, Y + 2, { ay: 0.86, z: z + 0.7 });
    if (a.shell > 0) {
      const beat = 0.5 + 0.12 * Math.sin(this.time * 5);
      this.on.glow.draw(this.art.bubble, X, Y - 13, { sx: 1 + 0.02 * Math.sin(this.time * 7), tint: 0x9fdcff, alpha: beat, z: z + 0.8 });
    }
    if (a === world.hero) this.auras(world, world.hero, X, Y, up, z);
    else if (a.inspired > 0 && a.team === 'hero' && Math.random() < 0.03) this.note(a);
  }

  private note(a: Actor): void {
    const q = Math.random() * TAU;
    this.particles.add({ x: a.x + Math.cos(q) * 0.6, y: a.y + Math.sin(q) * 0.4, z: 1.3, vx: Math.cos(q) * 0.7, vz: 1.2, picture: this.art.note, tint: [0xffe08a, 0x9fdcff, 0xffa0d0][Math.floor(Math.random() * 3)]!, glow: true, life: 1.3 });
  }

  /** Small pictures in a row over the head. */
  private signs(a: Actor, X: number, Y: number, up: number, z: number): void {
    const list = STATUSES.filter((s) => a.on.has(s));
    const top = Y - up - (a.boss ? 14 : 10);
    list.forEach((s, i) => {
      const left = a.on.get(s)!.left;
      if (left < 0.8 && Math.floor(this.time * 8) % 2) return;
      this.on.labels.draw(this.art.signs[s]!, Math.round(X + (i - (list.length - 1) / 2) * 10), Math.round(top), {});
    });
    void z;
  }

  private auras(world: World, h: Hero, X: number, Y: number, up: number, z: number): void {
    if (h.drawback > 0) {
      // The heavy blow gathers in the hand
      const k = h.drawback;
      this.on.glow.draw(this.art.light, X - Math.cos(h.angle) * 9, Y - up * 0.7, { sx: 0.16 + 0.26 * k, tint: 0xffd890, alpha: 0.4 + 0.5 * k, z: z + 1 });
    }
    if (h.powers.on('lantern_choir')) for (let i = 0; i < 5; i++) {
      // Five small lights that go round
      const q = this.time * 2.2 + (i / 5) * TAU;
      const [lx, ly] = [X + Math.cos(q) * 34, Y - 13 + Math.sin(q) * 21];
      const front = Math.sin(q) > 0 ? 1 : -1;
      this.on.glow.draw(this.art.light, lx, ly, { sx: 0.24, tint: 0xffe0a0, alpha: 0.9, z: z + front });
      this.on.sorted.draw(this.art.dot, lx, ly, { sx: 1.6, sy: 1.6, tint: 0xfff8e0, z: z + front });
      if (Math.random() < 0.2) this.particles.add({ x: h.x + (Math.cos(q) * 34) / 16, y: h.y + (Math.sin(q) * 21) / 12, z: 0.8, vz: -0.4, tint: 0xfff0c0, tint2: 0xe0a040, glow: true, life: 0.5, size: 0.8 });
    }
    const P = h.powers;
    const { x, y } = h;
    const t = this.time;
    const spark = (tint: number, tint2: number, chance: number, vz = 1.8): void => {
      if (Math.random() < chance) this.particles.add({ x: x + (Math.random() - 0.5) * 0.9, y: y + (Math.random() - 0.5) * 0.5, z: 0.1 + Math.random() * 0.8, vz, tint, tint2, glow: true, life: 0.7 });
    };
    if (P.on('rage')) {
      spark(0xff8a6a, 0x8a0c1c, 0.5);
      this.host.light({ x, y, z: 0.8, r: 4.5, colour: 0xff3a3a, power: 0.6, flicker: 0.7 });
    }
    if (P.on('reckless_attack')) spark(0xffe28a, 0xd8321a, 0.8, 2.6);
    if (P.on('action_surge')) spark(0xffe8a0, 0xe0801e, 0.6);
    if (P.on('holy_smite') || P.on('cutthroat')) {
      // The weapon is ready: a light that wanders along it
      const holy = P.on('holy_smite');
      const a = Math.atan2(Math.sin(h.angle) * SQUASH, Math.cos(h.angle));
      const d = 8 + ((t * 26) % 14);
      this.on.glow.draw(this.art.spark, X + Math.cos(a) * d, Y - 13 + Math.sin(a) * d, { sx: holy ? 1.3 : 0.9, tint: holy ? 0xffe08a : 0xff8a9a, z: z + 0.9 });
      if (holy) {
        spark(0xffffff, 0xf0a83a, 0.35);
        this.host.light({ x, y, z: 0.9, r: 4, colour: 0xffd880, power: 0.6, flicker: 0.2 });
      }
    }
    if (P.on('innate_sorcery') || P.bent) {
      const colours = bloodColours(h.who.path);
      const c = colours[Math.floor(t * 5) % colours.length] ?? 0xb07aff;
      for (let i = 0; i < (P.on('innate_sorcery') ? 6 : 3); i++) {
        const q = t * 2.6 + (i / (P.on('innate_sorcery') ? 6 : 3)) * TAU;
        const tint = colours[i % colours.length] ?? 0xb07aff;
        this.on.glow.draw(this.art.spark, X + Math.cos(q) * 13, Y - 12 + Math.sin(q) * 5 + Math.sin(t * 3 + i) * 3, { sx: 0.9, tint, z: z + (Math.sin(q) > 0 ? 1 : -1) });
      }
      if (P.on('innate_sorcery')) {
        spark(0xffffff, c, 0.5);
        this.host.light({ x, y, z: 0.9, r: 5, colour: c, power: 0.8, flicker: 0.3 });
      }
    }
    if (P.on('inspiring_song')) {
      // The song reaches this far
      const r = 8 * PPM;
      for (let i = 0; i < 26; i++) {
        const q = (i / 26) * TAU + t * 0.35;
        const beat = Math.sin(t * 6 + i * 1.7);
        this.on.glow.draw(this.art.note, X + Math.cos(q) * r, Y + Math.sin(q) * r * SQUASH - 3 - beat * 2, { tint: i % 2 ? 0xffe08a : 0x9fdcff, alpha: 0.55 + 0.3 * beat, z: FLOOR + 1 });
      }
      if (Math.random() < 0.16) this.note(h);
      this.host.light({ x, y, z: 1, r: 6, colour: 0xffd8a0, power: 0.6, flicker: 0.2 });
    }
    if (P.stacks >= 4) spark(0xe8ffd0, 0x3aa04a, 0.3);
    void up;
    void world;
  }

  /** Lightning, rays, roots and clouds. */
  draw(world: World, dt: number): void {
    this.time += dt;
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i]!;
      a.age += dt;
      const life = a.straight ? 0.17 : 0.32;
      if (a.age > life) this.arcs.splice(i, 1);
      else if (a.straight) this.ray(a, 1 - a.age / life);
      else this.bolt(a, 1 - a.age / life);
    }
    for (let i = this.rootsList.length - 1; i >= 0; i--) {
      const r = this.rootsList[i]!;
      r.age += dt;
      if (r.age > 3) {
        this.rootsList.splice(i, 1);
        continue;
      }
      const grow = Math.min(1, r.age * 6) * Math.min(1, (3 - r.age) * 3);
      for (let k = 0; k < 11; k++) {
        const q = k * 2.4;
        const d = Math.sqrt((k + 0.4) / 11) * r.r;
        const p = toFloor(r.x + Math.cos(q) * d, r.y + Math.sin(q) * d);
        const o = { ay: 0.9, sx: k % 2 ? 1 : -1, sy: grow, z: p.y - 1 };
        this.on.sorted.draw(this.art.root, Math.round(p.x), Math.round(p.y), o);
        this.on.glow.draw(this.art.root, Math.round(p.x), Math.round(p.y), { ...o, tint: 0x6fae4a, alpha: 0.35 });
      }
    }
    for (const h of world.hazards) {
      if (h.kind !== 'cloud') continue;
      const fade = Math.min(1, h.left) * 0.62;
      const n = settings.quality === 'low' ? 9 : 16;
      for (let i = 0; i < n; i++) {
        const q = hash2(i, h.seed) * TAU + this.time * (0.3 + hash2(i, h.seed, 3) * 0.4) * (i % 2 ? 1 : -1);
        const d = Math.sqrt(hash2(i, h.seed, 2)) * h.r * 0.86;
        const p = toFloor(h.x + Math.cos(q) * d, h.y + Math.sin(q) * d, 0.35 + 0.25 * Math.sin(this.time * 1.7 + i));
        if (!this.stage.sees(p.x, p.y, 30)) continue;
        this.on.above.draw(this.art.smoke[i % 3]!, p.x, p.y, { sx: 1.7 + hash2(i, 7) * 1.3, turn: this.time * 0.4 + i, tint: i % 3 ? 0x5a9a34 : 0x9fd85a, alpha: fade });
      }
      this.host.light({ x: h.x, y: h.y, z: 0.4, r: h.r * 1.7, colour: 0x86dc3e, power: 0.6 * Math.min(1, h.left), flicker: 0.3 });
      if (Math.random() < 0.2) this.particles.add({ x: h.x + (Math.random() - 0.5) * h.r * 1.5, y: h.y + (Math.random() - 0.5) * h.r, z: 0.2, vz: 0.9, tint: 0xd8ff8a, tint2: 0x2a7a2a, glow: true, life: 0.9 });
    }
  }

  private line(x: number, y: number, tx: number, ty: number, wide: number, tint: number, alpha: number): void {
    this.on.glow.draw(this.art.dot, x, y, { ax: 0, turn: Math.atan2(ty - y, tx - x), sx: Math.hypot(tx - x, ty - y) / 2, sy: wide / 2, tint, alpha, z: AIR });
  }

  private ray(a: Arc, k: number): void {
    const [hot, mid, deep] = ELEMENTS[a.element];
    const p = toFloor(a.x, a.y, 0.85);
    const q = toFloor(a.tx, a.ty, 0.7);
    const w = Math.max(2, a.wide * PPM) * (0.85 + 0.15 * Math.sin(this.time * 60));
    for (const [s, tint, alpha] of [[1.5, deep, 0.5], [0.9, mid, 0.7], [0.35, hot, 1]] as const) this.line(p.x, p.y, q.x, q.y, w * s, tint, alpha * Math.min(1, k * 2));
    this.on.above.draw(this.art.dot, p.x, p.y, { ax: 0, turn: Math.atan2(q.y - p.y, q.x - p.x), sx: Math.hypot(q.x - p.x, q.y - p.y) / 2, sy: (w * 0.5) / 2, tint: mid, alpha: 0.5 * k });
    for (let d = 0.15; d < 1; d += 0.28) this.host.light({ x: a.x + (a.tx - a.x) * d, y: a.y + (a.ty - a.y) * d, z: 0.7, r: 3, colour: mid, power: 0.6 * k, flicker: 0.3 });
    for (let i = 0; i < 2; i++) {
      const d = Math.random();
      this.particles.add({ x: a.x + (a.tx - a.x) * d, y: a.y + (a.ty - a.y) * d, z: 0.8, vx: (Math.random() - 0.5) * 1.6, vy: (Math.random() - 0.5) * 1.6, vz: 0.6, fall: a.element === 'cold' ? 5 : 0, tint: hot, tint2: deep, glow: true, life: 0.45 });
    }
  }

  /** Forked lightning: a new crooked path every few frames. */
  private bolt(a: Arc, k: number): void {
    const [hot, mid, deep] = ELEMENTS[a.element];
    const p = toFloor(a.x, a.y, 0.9);
    const q = toFloor(a.tx, a.ty, 0.8);
    const long = Math.hypot(q.x - p.x, q.y - p.y);
    const n = Math.max(3, Math.round(long / 9));
    const step = Math.floor(a.age / 0.05) + a.seed;
    const side = [-(q.y - p.y) / (long || 1), (q.x - p.x) / (long || 1)] as const;
    for (const [w, tint, alpha] of [[5, deep, 0.45], [2.6, mid, 0.8], [1, hot, 1]] as const) {
      let [x, y] = [p.x, p.y];
      for (let i = 1; i <= n; i++) {
        const off = i === n ? 0 : (hash2(i, Math.floor(step), 5) - 0.5) * 13;
        const nx = p.x + ((q.x - p.x) * i) / n + side[0] * off;
        const ny = p.y + ((q.y - p.y) * i) / n + side[1] * off;
        this.line(x, y, nx, ny, w, tint, alpha * Math.min(1, k * 1.8));
        // A small branch here and there
        if (w < 3 && hash2(i, Math.floor(step), 8) > 0.72) this.line(nx, ny, nx + side[0] * off * 1.2 + (q.x - p.x) / n, ny + side[1] * off * 1.2 + 5, w * 0.7, tint, alpha * 0.7 * k);
        [x, y] = [nx, ny];
      }
    }
    this.host.light({ x: a.tx, y: a.ty, z: 0.8, r: 4.4, colour: mid, power: 0.9 * k, flicker: 0.5 });
  }

  /** What a hunter with the Wildsight sees: every demon, through walls and trees, and arrows toward the far ones. */
  sight(a: Actor, body: Parameters<Batch['draw']>[0], X: number, Y: number, o: DrawOptions): void {
    const beat = 0.62 + 0.18 * Math.sin(this.time * 5 + a.id);
    this.on.above.draw(body, X, Y, { ...o, tint: 0x9dff7a, alpha: beat * 0.55 });
    this.on.glow.draw(body, X, Y, { ...o, tint: 0x5ae04a, alpha: beat, z: AIR - 1 });
  }
  pointer(a: Actor): void {
    const p = toFloor(a.x, a.y, 0.8);
    const dx = p.x - this.stage.cam.x;
    const dy = p.y - this.stage.cam.y;
    const k = Math.min((this.stage.viewW / 2 - 14) / Math.abs(dx || 1), (this.stage.viewH / 2 - 14) / Math.abs(dy || 1));
    this.on.labels.draw(this.art.pointer, Math.round(this.stage.cam.x + dx * k), Math.round(this.stage.cam.y + dy * k), { turn: Math.atan2(dy, dx), tint: a.boss ? 0xffd24a : 0x9dff7a, alpha: 0.75 + 0.25 * Math.sin(this.time * 6) });
  }

  /** Flames lick in from the edges of the picture. */
  edges(): void {
    const { cam, viewW, viewH } = this.stage;
    const put = (x: number, y: number, turn: number, i: number): void => {
      const f = this.art.flames.large[Math.floor(this.time * 13 + i * 5) % 8]!;
      const s = 0.75 + 0.55 * hash2(i, 3) + 0.15 * Math.sin(this.time * 7 + i);
      this.on.above.draw(f, x, y, { ay: 0.95, turn, sx: s, alpha: 0.9 });
      this.on.glow.draw(f, x, y, { ay: 0.95, turn, sx: s, alpha: 0.8, z: AIR });
    };
    const w = viewW / 2 - 2;
    const h = viewH / 2 - 2;
    for (let i = 0, x = -w; x <= w; x += 21, i++) {
      put(cam.x + x, cam.y + h + 4, 0, i);
      if (i % 2) put(cam.x + x, cam.y - h - 4, Math.PI, i + 50);
    }
    for (let i = 0, y = -h + 14; y <= h - 14; y += 23, i++) {
      put(cam.x - w - 4, cam.y + y, Math.PI / 2, i + 100);
      put(cam.x + w + 4, cam.y + y, -Math.PI / 2, i + 150);
    }
  }
}
