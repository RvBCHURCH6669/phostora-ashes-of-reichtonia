import { Container, Graphics, Particle, ParticleContainer, Sprite, type Texture } from 'pixi.js';
import { pack, single } from '../art/atlas';
import { beyondPicture, FIELD, hillPicture, hillTop, PLAIN, plainPicture, ridgePicture, ridgeTop } from '../art/field';
import type { EffectArt } from '../art/effects';
import { TINIES, tinyFrames, TINY_H, TINY_W, type Tiny } from '../art/tiny';
import { tuning } from '../core/data';
import { Rng } from '../core/rng';
import { settings } from '../core/settings';
import { Batch } from './batch';
import type { Stage } from './stage';

const A = tuning.armies;
/** The seconds in which something happens. */
const T = { horn: 6.4, crest: 8.4, charge: 13, hitLeft: 17.6, ridge: 20.4, pour: 21.6, hitRight: 25.4, wide: 28, end: A.seconds } as const;
/** Where the camera is: when, the middle of the picture, and how wide it looks. */
const SHOTS: readonly (readonly [number, number, number, number])[] = [
  [0, 1330, 400, 620], [5.6, 1000, 250, 1320], [6.8, 1000, 246, 1330], [8.6, 330, 130, 560], [13, 330, 140, 640], [16.8, 560, 260, 640], [19.4, 700, 310, 660],
  [20.6, 1690, 40, 590], [22.8, 1650, 70, 660], [25.8, 1400, 290, 680], [27.2, 1380, 300, 720], [29.4, 1000, 260, 1360], [A.seconds + 1, 1000, 236, 1480],
];

interface Soldier {
  p: Particle;
  kind: Tiny;
  /** Where they come over the edge, and when. */
  sx: number;
  sy: number;
  at: number;
  /** Their row on the plain, and how many steps behind the first ones. */
  row: number;
  rank: number;
  v: number;
  seed: number;
  size: number;
  left: boolean;
  behind: boolean;
}
interface Demon {
  p: Particle;
  kind: Tiny;
  /** Their place in the horde, from 0 at the hill to 1 at the mountain. */
  u: number;
  row: number;
  fate: number;
  seed: number;
  size: number;
  /** Seconds since they fell, or below zero. */
  dead: number;
  x: number;
  y: number;
  vy: number;
}
const smooth = (k: number): number => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};

/** What the film tells the game to do: a horn, music, a roar, hooves, and the words below the picture. */
export interface PincerCues {
  horn(): void;
  music(): void;
  roar(): void;
  boom(): void;
  hooves(k: number): void;
  caption(key: string | null): void;
}

let ready: { plain: Texture; beyond: Texture; hill: Texture; ridge: Texture; tiny: Record<Tiny, Texture[]> } | null = null;
/** Paints the land and the soldiers. It takes a moment, so it is done while the city is being loaded. */
export function preparePincer(): NonNullable<typeof ready> {
  if (ready) return ready;
  const all = pack(TINIES.flatMap((k) => tinyFrames(k)));
  return (ready = { plain: single(plainPicture()), beyond: single(beyondPicture()), hill: single(hillPicture()), ridge: single(ridgePicture()), tiny: Object.fromEntries(TINIES.map((k, i) => [k, all.slice(i * 4, i * 4 + 4)])) as Record<Tiny, Texture[]> });
}

/** The last morning of the war: a horde without an end, an army that comes over a hill, and another one that comes down a mountain. */
export class Pincer {
  private time = 0;
  private readonly root = new Container();
  private readonly hot = new Container();
  private readonly art = preparePincer();
  /** The part of the horde that is too far away to be more than a colour. */
  private readonly beyond: Sprite;
  private readonly back: ParticleContainer;
  private readonly field: ParticleContainer;
  private readonly dust: Batch;
  private readonly glow: Batch;
  private readonly soldiers: Soldier[] = [];
  private readonly demons: Demon[] = [];
  private readonly puffs: { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; tint: number }[] = [];
  private readonly rocks: { x: number; y: number; vx: number; vy: number; size: number; turn: number }[] = [];
  private readonly fires: { x: number; y: number; seed: number; s: number }[] = [];
  private readonly rng = new Rng(77);
  private cue = 0;
  /** For the tests: how many there are of each side. */
  readonly count = { demons: 0, reichtonia: 0, allies: 0 };

  constructor(private readonly stage: Stage, private readonly fx: EffectArt, private readonly cues: PincerCues) {
    stage.cam.x = stage.cam.y = 0;
    stage.ground.addChild(this.root);
    stage.glow.addChild(this.hot);
    const far = new Graphics();
    far.rect(-900, -1200, 3800, 1000).fill(0x1a1c38).rect(-900, 600, 3800, 900).fill(0x40402c);
    this.root.addChild(far);
    const put = (t: Texture): Sprite => {
      const s = new Sprite(t);
      s.position.set(FIELD.x, FIELD.y);
      s.scale.set(FIELD.dot);
      this.root.addChild(s);
      return s;
    };
    put(this.art.plain);
    this.beyond = put(this.art.beyond);
    const live = { position: true, vertex: true, rotation: true, uvs: true, color: true };
    // Whoever has not come over the edge yet is hidden by the hill and by the mountain
    this.back = new ParticleContainer({ dynamicProperties: live });
    this.root.addChild(this.back);
    put(this.art.hill);
    put(this.art.ridge);
    this.field = new ParticleContainer({ dynamicProperties: live });
    this.root.addChild(this.field);
    const air = new Container();
    this.root.addChild(air);
    this.dust = new Batch(air);
    this.glow = new Batch(this.hot, 'add');
    this.muster();
  }

  private muster(): void {
    const { rng } = this;
    const n = (m: Record<'low' | 'medium' | 'high', number>): number => m[settings.quality];
    const make = (kind: Tiny, size: number): Particle => new Particle({ texture: this.art.tiny[kind][0]!, anchorX: 0.5, anchorY: 29 / TINY_H, scaleX: size, scaleY: size });
    const size = (row: number): number => 0.72 + row * 0.62;
    const all: { p: Particle; row: number }[] = [];
    // ---- The horde
    const kinds: Tiny[] = ['thrall', 'thrall_b', 'thrall', 'imp', 'imp', 'armour', 'armour', 'thrall_b', 'hexer', 'brute'];
    for (let i = 0; i < n(A.demons); i++) {
      const row = rng.next();
      const kind = i % 43 === 0 ? 'brute' : i % 19 === 0 ? 'hexer' : rng.pick(kinds.slice(0, 8));
      const s = size(row);
      const d: Demon = { p: make(kind, s), kind, u: rng.next(), row, fate: rng.next(), seed: rng.range(0, 9), size: s, dead: -1, x: 0, y: 0, vy: 0 };
      this.demons.push(d);
      all.push({ p: d.p, row });
    }
    // ---- Over the hill: Reichtonia
    const army = (left: boolean, many: number, pick: (i: number) => Tiny): void => {
      for (let i = 0; i < many; i++) {
        const kind = pick(i);
        const horse = kind === 'rider' || kind === 'rider_b';
        const row = rng.next();
        const s = size(row);
        const sx = left ? rng.range(16, 415) : rng.range(1575, 1980);
        const wave = Math.floor((i / many) * 9);
        const first = left ? T.crest : T.pour - 0.9;
        const banner = kind === 'eagle' || kind === 'crescent' || kind === 'hammer';
        const o: Soldier = { p: make(kind, s), kind, sx, sy: left ? hillTop(sx) : ridgeTop(sx), at: first + (banner && wave < 3 ? 0 : 0.5) + (left ? Math.min(3.6, wave * 0.5) + Math.max(0, wave - 6) * 1.6 : wave * 0.42) + rng.range(0, 0.7), row, rank: (horse ? 0 : 1 + wave) * 13 + rng.range(0, 14), v: horse ? rng.range(150, 185) : left ? rng.range(96, 122) : rng.range(105, 135), seed: rng.range(0, 9), size: s, left, behind: true };
        this.soldiers.push(o);
      }
    };
    const reich = n(A.reichtonia);
    army(true, reich, (i) => (i % 17 === 0 ? 'eagle' : i < reich * 0.26 ? (i % 3 ? 'rider' : 'rider_b') : i % 2 ? 'legion' : 'legion_b'));
    const allies = n(A.aeriador);
    army(false, allies, (i) => (i === 0 ? 'nolan' : i % 19 === 0 ? 'crescent' : i % 19 === 9 ? 'hammer' : i % 5 < 3 ? (i % 2 ? 'dwarf' : 'dwarf_b') : i % 2 ? 'azure' : 'azure_b'));
    const nolan = this.soldiers.find((q) => q.kind === 'nolan')!;
    Object.assign(nolan, { sx: 1660, sy: ridgeTop(1660), at: T.pour - 1.1, row: 0.55, rank: 0, v: 122, size: size(0.55) * 1.35 });
    this.count.demons = this.demons.length;
    this.count.reichtonia = reich;
    this.count.allies = allies;
    // Those farther away are drawn first
    all.push(...this.soldiers.map((q) => ({ p: q.p, row: q.row })));
    all.sort((a, b) => a.row - b.row);
    this.order = new Map(all.map((q, i) => [q.p, i]));
    this.field.addParticle(...this.demons.map((d) => d.p).sort((a, b) => this.order.get(a)! - this.order.get(b)!));
    for (const q of [...this.soldiers].sort((a, b) => a.sy - b.sy)) this.back.addParticle(q.p);
    for (let i = 0; i < 26; i++) this.fires.push({ x: rng.range(PLAIN.left, PLAIN.right), y: this.rowY(rng.next()), seed: rng.range(0, 9), s: rng.range(0.5, 1) });
    for (const [x, y] of [[900, 150], [1090, 160], [960, 118], [1050, 128], [870, 178], [1140, 182]] as const) this.fires.push({ x, y, seed: x, s: 0.7 });
  }
  private order = new Map<Particle, number>();
  /** Nobody stands in a straight line: the edges of a crowd are ragged, and those in front stand wider apart. */
  private readonly spread = (x: number, row: number): number => 1000 + (x - 1000) * (0.9 + row * 0.26);
  private readonly ragged = (row: number, left: boolean): number => (Math.sin(row * 23 + (left ? 0 : 2)) + Math.sin(row * 61 + 1) * 0.6 + Math.sin(row * 131) * 0.4) * 17;
  private readonly rowY = (row: number): number => PLAIN.far + 6 + row ** 1.15 * (PLAIN.near - PLAIN.far);

  /** How far each army has come. */
  private front(left: boolean): number {
    const t = this.time - (left ? T.hitLeft : T.hitRight);
    const go = left ? PLAIN.left : PLAIN.right;
    if (t < 0) return go;
    const mid = 1000 + (left ? -34 : 34);
    // They start fast, get stuck in the mass, and push through to the end
    const k = left ? 0.42 * smooth(t / 4) + 0.58 * smooth((t - 7) / 9) : 0.3 * smooth(t / 2.6) + 0.7 * smooth((t - 1.5) / 6.6);
    return go + (mid - go) * k;
  }

  private puff(x: number, y: number, size: number, tint: number, vx = 0, vy = -6, life = 1.3): void {
    if (this.puffs.length < (settings.quality === 'low' ? 90 : 220)) this.puffs.push({ x, y, vx, vy, age: 0, life, size, tint });
  }

  private cueUp(): void {
    const list: [number, () => void][] = [
      [0.4, () => this.cues.caption('caption.horde')], [4.6, () => this.cues.caption(null)], [T.horn, () => this.cues.horn()], [T.crest, () => this.cues.music()], [T.crest + 1.6, () => this.cues.caption('caption.riders')],
      [T.charge - 0.4, () => this.cues.hooves(0.8)], [T.charge, () => { this.cues.caption(null); this.cues.roar(); }], [T.hitLeft, () => { this.cues.boom(); this.shake(9); }], [T.ridge, () => { this.cues.hooves(0); this.shake(4); }],
      [T.pour, () => { this.cues.boom(); this.cues.caption('caption.dwarves'); this.shake(8); }], [T.pour + 1.2, () => this.cues.boom()], [T.hitRight - 0.3, () => this.cues.caption(null)], [T.hitRight, () => { this.cues.boom(); this.cues.roar(); this.shake(9); }],
      [T.wide + 1.4, () => this.cues.caption('caption.pincer')], [T.end - 1.6, () => this.cues.caption(null)],
    ];
    while (list[this.cue] && this.time >= list[this.cue]![0]) list[this.cue++]![1]();
  }
  private jolt = 0;
  private shake(k: number): void {
    this.jolt = Math.max(this.jolt, settings.shake ? k : 0);
  }

  draw(dt: number): void {
    this.time += dt;
    const { time: t, rng, stage: s, fx } = this;
    this.cueUp();
    // ---- The camera
    let i = 0;
    while (i < SHOTS.length - 2 && SHOTS[i + 1]![0] < t) i++;
    const [a, b] = [SHOTS[i]!, SHOTS[i + 1]!];
    const e = smooth((t - a[0]) / (b[0] - a[0]));
    const wide = a[3] * (b[3] / a[3]) ** e;
    this.jolt = Math.max(0, this.jolt - dt * 9);
    const cx = a[1] + (b[1] - a[1]) * e + Math.sin(t * 61) * this.jolt * 0.5;
    const cy = a[2] + (b[2] - a[2]) * e + Math.cos(t * 73) * this.jolt * 0.5;
    const z = s.viewW / wide;
    for (const c of [this.root, this.hot]) {
      c.pivot.set(cx, cy);
      c.position.set(0, 0);
      c.scale.set(z);
    }
    const [halfW, halfH] = [s.viewW / 2 / z + 24, s.viewH / 2 / z + 30];
    const sees = (x: number, y: number): boolean => Math.abs(x - cx) < halfW && Math.abs(y - cy) < halfH;
    // From the last of the night to the first of the sun
    const day = smooth((t - T.horn) / 22);
    s.ambient = [0.5 + day * 0.56, 0.42 + day * 0.53, 0.56 + day * 0.28];

    // ---- The horde
    const [L, R] = [this.front(true), this.front(false)];
    const tight = (R - L) / (PLAIN.right - PLAIN.left);
    const scared = t > T.horn;
    for (const d of this.demons) {
      const { p } = d;
      const frames = this.art.tiny[d.kind];
      if (d.dead >= 0) {
        d.dead += dt;
        if (d.vy !== 0) {
          d.vy += 260 * dt;
          d.y += d.vy * dt;
          d.x += (d.u < 0.5 ? 60 : -60) * dt;
          p.rotation += dt * 9;
          if (d.y >= this.rowY(d.row)) {
            d.y = this.rowY(d.row);
            d.vy = 0;
            p.rotation = (d.u < 0.5 ? 1 : -1) * 1.5;
          }
          p.x = d.x;
          p.y = d.y;
        }
        continue;
      }
      const u = this.spread(L + this.ragged(d.row, true) + (R - L + this.ragged(d.row, false) - this.ragged(d.row, true)) * d.u, d.row);
      const sway = Math.sin(t * 1.3 + d.seed * 4) * 5;
      d.x = u + sway * tight;
      d.y = this.rowY(d.row) + Math.sin(t * 2 + d.seed) * 0.8;
      // The outer ones die first, and in the end nearly all of them
      const edge = Math.min(d.u, 1 - d.u);
      if (tight < 0.985 - edge * 1.35 - d.fate * 0.24 && t > (d.u < 0.5 ? T.hitLeft : T.hitRight) - 0.1) {
        d.dead = 0;
        d.vy = d.fate > 0.55 ? -rng.range(60, 170) : -20;
        p.tint = 0x8a6a6a;
        if (sees(d.x, d.y)) this.puff(d.x, d.y - 6, 0.5, d.fate > 0.7 ? 0xa03028 : 0x8a7460);
        continue;
      }
      const speed = scared ? (tight < 1 ? 9 : 0) : 5;
      const f = speed ? Math.floor(t * speed + d.seed * 3) % 3 : 0;
      p.texture = frames[tight < 1 && edge < 0.12 && Math.floor(t * 6 + d.seed * 5) % 3 === 0 ? 3 : f]!;
      p.x = d.x;
      p.y = d.y;
      // Before the horn they all look at the city. After it they do not know where to look
      const look = !scared ? (u < 1000 ? 1 : -1) : (d.u < 0.5 ? -1 : 1);
      p.scaleX = d.size * look;
    }

    this.beyond.alpha = 1 - smooth((t - T.wide - 1) / 4);
    // ---- The two armies
    for (const q of this.soldiers) {
      const age = t - q.at;
      const { p } = q;
      if (age < 0) {
        p.y = -9999;
        continue;
      }
      const frames = this.art.tiny[q.kind];
      const dir = q.left ? 1 : -1;
      const climb = 0.75;
      if (q.behind) {
        // Up from behind: first the banner, then the helmet, then all of them
        const k = Math.min(1, age / climb);
        p.x = q.sx;
        p.y = q.sy + 34 * q.size * (1 - k) + 1;
        p.scaleX = q.size * dir;
        p.texture = frames[k < 1 ? Math.floor(t * 8 + q.seed) % 3 : 0]!;
        if (k < 1) continue;
        q.behind = false;
        this.back.removeParticle(p);
        this.insert(p);
      }
      const start = q.left ? Math.max(T.charge, q.at + climb) : q.at + climb;
      const run = Math.max(0, t - start) * q.v;
      const front = this.front(q.left);
      const goal = this.spread(front + this.ragged(q.row, q.left), q.row) - dir * q.rank;
      const x0 = q.sx + dir * run;
      // Whoever has reached the enemy stays behind the first line and pushes
      const there = q.left ? x0 >= goal : x0 <= goal;
      const x = there ? (q.left ? Math.max(goal, q.sx) : Math.min(goal, q.sx)) : x0;
      const foot = q.left ? 640 : 1430;
      const k = smooth(Math.abs(x - q.sx) / Math.max(40, Math.abs(foot - q.sx)));
      const y = q.sy + (this.rowY(q.row) - q.sy) * k;
      p.x = x;
      p.y = y - (run > 0 && !there ? Math.abs(Math.sin(t * 11 + q.seed)) * 1.6 : 0);
      p.scaleX = q.size * dir;
      const fight = there && q.rank < 40 && t < T.end - 2;
      p.texture = frames[run <= 0 ? 0 : fight ? (Math.floor(t * 7 + q.seed * 3) % 2 ? 3 : 1) : Math.floor(t * (q.kind.startsWith('rider') ? 12 : 9) + q.seed) % 3]!;
      if (run > 0 && !there && rng.chance(dt * 1.6) && sees(x, y)) this.puff(x - dir * 6, y, 0.7, q.left ? 0xb09a74 : 0xc0bcc4, -dir * 14, -5, 1.6);
    }
    // Where the lines meet there is always something in the air
    for (const [left, x, at] of [[true, L, T.hitLeft], [false, R, T.hitRight]] as const) if (t > at && t < T.end - 1) for (let n = 0; n < 3; n++) if (rng.chance(dt * 22)) {
      const y = this.rowY(rng.next());
      if (sees(x, y)) this.puff(x + rng.range(-12, 12), y - 8, rng.range(0.5, 1.2), rng.pick([0x9a8460, 0x6a5a4a, 0xa03a2a]), left ? 20 : -20, -14, 1.1);
    }

    // ---- Stones and powder on the mountain
    if (t > T.ridge - 0.4 && t < T.hitRight && rng.chance(dt * 26)) {
      const x = rng.range(1500, 1960);
      this.rocks.push({ x, y: ridgeTop(x) + 6, vx: -rng.range(30, 90), vy: rng.range(0, 40), size: rng.range(1.5, 5), turn: rng.range(0, 6) });
    }
    if (t > T.pour && t < T.hitRight + 1 && rng.chance(dt * 3.4)) {
      const x = rng.range(1480, 1800);
      const y = ridgeTop(x) + rng.range(60, 220);
      for (let n = 0; n < 9; n++) this.puff(x + rng.range(-10, 10), y + rng.range(-8, 8), rng.range(0.8, 1.8), n < 4 ? 0xffb050 : 0x6a6470, rng.range(-40, 10), -rng.range(10, 40), 1.4);
      this.shake(3);
    }
    this.dust.begin();
    for (let n = this.rocks.length - 1; n >= 0; n--) {
      const r = this.rocks[n]!;
      r.vy += 170 * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.turn += dt * 7;
      const ground = 214 + smooth((r.x - 1430) / 560) * 300;
      if (r.y > ridgeTop(r.x) + 40 && r.vy > 60 && rng.chance(0.2)) r.vy *= -0.4;
      if (r.y > ground) {
        this.puff(r.x, ground, r.size * 0.3, 0xb8b4bc);
        this.rocks.splice(n, 1);
        continue;
      }
      this.dust.draw(fx.dot, r.x, r.y, { sx: r.size, sy: r.size * 0.8, turn: r.turn, tint: 0x6a6472 });
    }
    for (let n = this.puffs.length - 1; n >= 0; n--) {
      const q = this.puffs[n]!;
      if ((q.age += dt) > q.life) {
        this.puffs.splice(n, 1);
        continue;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const k = q.age / q.life;
      this.dust.draw(fx.smoke[n % fx.smoke.length]!, q.x, q.y, { sx: q.size * (0.6 + k * 1.5), tint: q.tint, alpha: 0.6 * (1 - k) });
    }
    this.dust.end();

    // ---- Light: fires in the horde and in the city, and then the sun
    this.glow.begin();
    for (const f of this.fires) {
      if (!sees(f.x, f.y)) continue;
      const pic = fx.flames.medium[Math.floor(t * 11 + f.seed) % fx.flames.medium.length]!;
      const on = f.y < 200 ? 1 : Math.max(0, 1 - Math.max(0, t - T.wide) / 4);
      this.glow.draw(pic, f.x, f.y, { ay: 1, sx: f.s, alpha: 0.9 * on });
      this.glow.draw(fx.light, f.x, f.y - 6, { sx: 0.7 * f.s, sy: 0.4 * f.s, tint: 0xd85020, alpha: 0.4 * on });
    }
    const up = smooth((t - T.crest) / 16);
    if (up > 0) {
      this.glow.draw(fx.light, 300, 128 - up * 60, { sx: 5 + up * 4, sy: 3 + up * 3, tint: 0xffb060, alpha: 0.5 * up });
      this.glow.draw(fx.light, 300, 128 - up * 60, { sx: 1.1, sy: 1.1, tint: 0xfff0c8, alpha: 0.95 * up });
      for (let n = 0; n < 7; n++) this.glow.draw(fx.dot, 300, 128 - up * 60, { ax: 0, ay: 0.5, sx: 1500, sy: 14 + n * 6, turn: -0.12 + n * 0.12 + Math.sin(t * 0.1 + n) * 0.02, tint: 0xffc070, alpha: 0.05 * up });
    }
    const hero = this.soldiers.find((q) => q.kind === 'nolan')!;
    if (t > hero.at && sees(hero.p.x, hero.p.y)) this.glow.draw(fx.light, hero.p.x - 8, hero.p.y - 26, { sx: 0.4, tint: 0x4aa0ff, alpha: 0.7 });
    this.glow.end();
  }
  /** Puts somebody among the others on the plain, at the right depth. */
  private insert(p: Particle): void {
    const list = this.field.particleChildren as Particle[];
    const want = this.order.get(p)!;
    let [low, high] = [0, list.length];
    while (low < high) {
      const m = (low + high) >> 1;
      if (this.order.get(list[m]!)! < want) low = m + 1;
      else high = m;
    }
    this.field.addParticleAt(p, low);
  }
  get done(): boolean {
    return this.time >= T.end;
  }
  /** For the tests. */
  get seconds(): number {
    return this.time;
  }
}
void TINY_W;
