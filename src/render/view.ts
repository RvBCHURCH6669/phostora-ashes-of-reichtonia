import { Graphics, type Texture } from 'pixi.js';
import { single } from '../art/atlas';
import { FLAME_SIZE, type EffectArt } from '../art/effects';
import { DOWN, SIDE, UP, type Figure, type Side } from '../art/figures';
import { engraved, speech, words, type Tone } from '../art/font';
import { hash2 } from '../core/rng';
import { settings, type Point } from '../core/settings';
import { clamp, pictureAngle, PPM, SQUASH, TAU, deck, toFloor, toPicture, turnTo } from '../core/space';
import { t } from '../core/strings';
import type { Warning } from '../combat/hazards';
import type { World, WorldEvent } from '../combat/world';
import type { Actor } from '../entities/actor';
import type { Companion } from '../entities/allies';
import type { Hero } from '../entities/hero';
import type { Drop } from '../combat/loot';
import { FADES } from '../combat/loot';
import { bosses, gear, loot, type GearData, type Rarity } from '../core/data';
import { goods } from '../core/items';
import { gearPicture, goodPicture } from '../art/loot';
import { weaponPicture } from '../art/people';
import { glowOf } from '../art/atlas';
import { billow } from '../art/dust';
import { debug } from '../ui/debug';
import { Batch } from './batch';
import { ELEMENTS, Magic } from './magic';
import { Particles } from './particles';
import { moodOf, rainOf } from './grade';
import type { Light, Scenery } from './scenery';
import { Flutter } from './flutter';
import { Sky } from './sky';
import { wind } from './wind';
import type { Stage } from './stage';

export interface WeaponArt {
  picture: Texture;
  glow: Texture | null;
  ax: number;
  ay: number;
}

/** Pictures of things on the ground: spinning coins, vials, and gear by id. */
export interface LootArt {
  coin: Texture[];
  vial: Texture;
  potion: Texture;
  scroll: Texture;
  gear: Record<string, Texture>;
  /** Everything out of goods.csv, drawn the first time it lies on the ground. */
  goods: Record<string, Texture>;
}

const RARITY_TONE: Record<Rarity, Tone> = { common: 'white', fine: 'green', masterwork: 'blue', legendary: 'orange' };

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
  /** In the letters of the titles, so many art pixels high. */
  cut?: number;
}

/** Glows on the floor lie under every body. Glows in the air lie over everything. */
const FLOOR_GLOW = -1e4;
const AIR_GLOW = 1e5;

const BLOOD = { tint: 0xc8142c, tint2: 0x4e0614, fall: 11, life: 0.55, size: 1 };
const EMBERS = { tint: 0xffd98a, tint2: 0xd8321a, glow: true, fall: -1.2, drag: 1.4, vz: 1.8, life: 1 };
const DUST = { tint: 0xb9a9cc, tint2: 0x5a4c70, drag: 4, vz: 0.7, life: 0.55, alpha: 0.55, grow: -0.6, size: 1.6 };

/** A golden arrow that points to the right. */
function arrowPicture(): Texture {
  const rows = ['.......kk........', '.......kyk.......', '.......kyyk......', 'kkkkkkkkywyk.....', 'kyyyyyyyywwyk....', 'kywwwwwwwwwwyk...', 'kywwwwwwwwwwwyk..', 'kyoooooooooooyk..', 'kyyyyyyyyooyk....', 'kkkkkkkkyoyk.....', '.......kyyk......', '.......kyk.......', '.......kk........'];
  const ink: Record<string, number> = { k: 0x1c0c14, y: 0xe8a020, w: 0xffe88a, o: 0xffc440 };
  const w = rows[0]!.length;
  const px = new Uint8ClampedArray(w * rows.length * 4);
  rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && px.set([ink[c]! >> 16, (ink[c]! >> 8) & 255, ink[c]! & 255, 255], (y * w + x) * 4)));
  return single({ w, h: rows.length, px });
}

/** A picture from rows of letters. */
function rows(list: readonly string[], ink: Record<string, number>): Texture {
  const w = list[0]!.length;
  const px = new Uint8ClampedArray(w * list.length * 4);
  list.forEach((row, y) => [...row].forEach((c, x) => ink[c] !== undefined && px.set([ink[c]! >> 16, (ink[c]! >> 8) & 255, ink[c]! & 255, 255], (y * w + x) * 4)));
  return single({ w, h: list.length, px });
}
const flaskPicture = (): Texture => rows(['..kkk..', '..kbk..', '.kkkkk.', 'kgwggdk', 'kwggydk', 'kgggydk', 'kggggdk', '.kkkkk.'], { k: 0x140c18, b: 0x7a4a2a, g: 0xa8a4b4, w: 0xf4f0f8, d: 0x6a6478, y: 0xd8a848 });
/** Somebody here needs help: a hand in a golden shield. */
const pleaPicture = (): Texture => rows([
  '.kkkkkkkkkkkkk.', 'kyyyyyyyyyyyyyk', 'kyrrrrrrrrrrryk', 'kyrrrrwrrrrrryk', 'kyrrrwwrwrrrryk', 'kyrrrwwwwwrrryk', 'kyrrrwwwwwwrryk', 'kyrrwwwwwwwrryk', 'kyrrwwwwwwwrryk', 'kyrrrwwwwwrrryk', 'kyrrrrwwwrrrryk', '.kyrrrwwwrrryk.', '..kyrrrrrrryk..', '...kyyrrryyk...', '....kkyyykk....', '......kyk......', '.......k.......',
], { k: 0x140c18, y: 0xffc850, r: 0xb02a30, w: 0xfff0dc });

const askPicture = (end: boolean): Texture => rows(end ? ['.kkkkk.', 'kyyyyyk', 'kywwwyk', 'kyykywk', '.kkywyk', '..kywk.', '..kyyk.', '...kk..', '..kyyk.', '..kyyk.', '...kk..'] : ['..kkk..', '.kywyk.', '.kywyk.', '.kywyk.', '.kywyk.', '.kywyk.', '..kyk..', '...k...', '..kyk..', '.kywyk.', '..kkk..'], end ? { k: 0x0c1c10, y: 0x5fd06a, w: 0xd8ffd0 } : { k: 0x1c0c14, y: 0xf0a820, w: 0xfff0a0 });
/** Go in here and help: an open door with light in it, somebody inside, and an arrow. */
const rescuePicture = (): Texture => rows([
  '....kkkkkkkkkkkk....', '..kkyyyyyyyyyyyykk..', '.kyyggggggggggggyyk.', '.kygggkkkkkkggggggyk', 'kyggkkddddddkkggggyk', 'kygkddwwwwwwddkgggyk', 'kygkdwwwkkwwwdkgggyk', 'kygkdwwkfkkwwdkgkgyk', 'kygkdwwkffkwwdkrrkyk', 'kygkdwwwkkwkkkkrrrkk', 'kygkdwkkbbkrrrrrrrrk', 'kygkdwkbbbkrrrrrrrrk', 'kygkdwwbbbwkkkkrrrkk', 'kygkdwwbkbwwwdkrrkyk', 'kygkdwwbkbwwwdkgkgyk', '.kykdwwkwkwwwdkggyk.', '.kyykkkkkkkkkkkgyyk.', '..kkyyyyyyyyyyyykk..', '....kkkkkkkkkkkk....',
], { k: 0x140c18, y: 0xffd24a, g: 0x1f6a48, d: 0x8a5a2a, w: 0xffeeb0, f: 0xe8b48c, b: 0x3a5a9a, r: 0xff7a3a });
const haloPicture = (): Texture => {
  const n = 41;
  const px = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.abs(Math.hypot(x - 20, y - 20) - 18.5);
    if (d < 1.2) px.set([255, 210, 74, 255], (y * n + x) * 4);
  }
  return single({ w: n, h: n, px });
};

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
  private floating: FloatingWord[] = [];
  private readonly stains: { x: number; y: number; picture: Texture; size: number; age: number; life: number; alpha: number }[] = [];
  private readonly slashes: { actor: Actor; angle: number; dir: number; reach: number; age: number; heavy: boolean }[] = [];
  private readonly flashes: (Light & { left: number; life: number })[] = [];
  private readonly rings: { x: number; y: number; r: number; age: number; life: number; tint: number; broken: boolean }[] = [];
  /** Columns of golden light around someone who grew stronger. */
  private readonly pillars: { actor: Actor; age: number }[] = [];
  readonly sky: Sky;
  private readonly magic: Magic;
  private readonly flutter: Flutter | null;
  /** Called whenever a foot comes down: where, and how heavy. */
  onStep: (x: number, y: number, power: number) => void = () => undefined;
  /** The step each walker is in, so that every foot is heard once. */
  private readonly feet = new WeakMap<Actor, number>();
  /** The feet of a walk come down with its third and seventh picture. */
  private tread(a: Actor, seconds: number, f: Figure, x: number, y: number, power: number): void {
    const c = f.def.clips[a.clip];
    if (!c || !/^(walk|run|guardwalk|limp|haul)$/.test(a.clip)) return void this.feet.delete(a);
    const half = Math.floor((seconds * c.fps) / (c.frames / 2) + 0.5);
    if (this.feet.get(a) === half) return;
    this.feet.set(a, half);
    this.onStep(x, y, power);
  }
  /** How many picture pixels the weapon hand is above the ground. A minotaur holds a sword higher than a goblin does. */
  gripUp = 13;
  private readonly cam = { x: 0, y: 0, ready: false };
  private shake = 0;
  private painted = false;
  private big: { x: number; y: number; z: number; w: number; h: number }[] = [];
  private time = 0;
  private step = 0;
  private hero: Hero | null = null;

  constructor(
    private readonly stage: Stage,
    readonly scenery: Scenery,
    private readonly art: EffectArt,
    private readonly figures: Record<string, Figure>,
    private readonly weapons: Record<string, WeaponArt>,
    private readonly loot: LootArt,
  ) {
    this.particles = new Particles(art.dot);
    stage.grade.reset();
    this.sky = new Sky(stage, scenery);
    // Where there is no war, small things fly about
    this.flutter = (scenery.map.data.grow || scenery.map.data.open) && !scenery.theme.ash ? new Flutter(stage, scenery, scenery.map) : null;
    this.shadows = new Batch(stage.shadows);
    this.floor = new Batch(stage.decals);
    this.sorted = new Batch(stage.sorted);
    this.above = new Batch(stage.above);
    this.glow = new Batch(stage.glow, 'add');
    this.shades = new Batch(stage.glow);
    this.lights = new Batch(stage.lights, 'add');
    this.labels = new Batch(stage.labels);
    this.magic = new Magic(stage, art, this.particles, { floor: this.floor, sorted: this.sorted, above: this.above, glow: this.glow, labels: this.labels }, {
      light: (l) => this.scenery.drawLight(l, this.time, this.lights),
      flash: (x, y, r, colour, life) => void this.flashes.push({ x, y, z: 0.6, r, colour, power: 1, flicker: 0, left: life, life }),
      ring: (x, y, r, life, tint, broken) => void this.rings.push({ x, y, r, age: 0, life, tint, broken }),
    });
    this.floorLight.blendMode = 'add';
    stage.warnings.addChild(this.floorPaint);
    stage.lights.addChild(this.floorLight);
    stage.labels.addChild(this.boxes);
  }

  /** Reacts to what happened in the last game update. */
  react(e: WorldEvent): void {
    const P = this.particles;
    if (this.magic.react(e)) return;
    switch (e.type) {
      case 'rain':
        // Arrows on their way up, or coming down
        for (let i = 0; i < (e.up ? 2 : 7); i++) {
          const q = Math.random() * TAU;
          const r = Math.sqrt(Math.random()) * e.r;
          P.add({ x: e.x + Math.cos(q) * r, y: e.y + Math.sin(q) * r, z: e.up ? 1.2 : 6 + Math.random() * 1.5, vz: e.up ? 17 : -19, life: 0.34, picture: this.art.arrow, turn: e.up ? -Math.PI / 2 : Math.PI / 2, tint: 0xffffff, size: 1 });
        }
        if (!e.up) for (let i = 0; i < 4; i++) P.burst(2, e.x + (Math.random() - 0.5) * e.r * 1.6, e.y + (Math.random() - 0.5) * e.r * 1.3, 0.05, 1, { ...DUST, life: 0.4, alpha: 0.4 });
        return;
      case 'mote':
        P.add({ x: e.x, y: e.y, z: 0.3 + Math.random() * 2.6, vx: wind.way * 0.3 + (Math.random() - 0.5) * 0.4, vy: 0, vz: 0.16 + Math.random() * 0.3, tint: e.tint, tint2: e.tint, glow: true, life: 1.8 + Math.random() * 1.6, size: Math.random() > 0.8 ? 1.6 : 1 });
        return;
      case 'splash': {
        const k = e.power;
        P.burst(Math.round(5 + k * 5), e.x, e.y, 0.1, 1.2 + k, { tint: 0xe8f6ff, tint2: 0x7ab0cc, fall: 9, vz: 2 + k, life: 0.4, size: 1 });
        this.rings.push({ x: e.x, y: e.y, r: 0.6 + k * 0.5, age: 0, life: 0.6, tint: 0xd8f0ff, broken: false });
        return;
      }
      case 'cloud':
        if (this.clouds.length < 130) this.clouds.push({ x: e.x, y: e.y, r: e.r, vx: e.vx, vy: e.vy, age: 0, life: e.life, pic: Math.floor(Math.random() * 4), turn: Math.random() * 6 });
        return;
      case 'dust':
        // Grit trickles from the ceiling
        for (let i = 0; i < 7; i++) P.add({ x: e.x + (Math.random() - 0.5) * 1.2, y: e.y + (Math.random() - 0.5) * 0.6, z: 2.6 + Math.random(), vz: -1.4 - Math.random() * 2, fall: 4, tint: 0xb8b0c0, tint2: 0x6a6274, life: 1.1, alpha: 0.8 });
        return;
      case 'crash':
        this.crash(e.x, e.y);
        return;
      case 'fall':
        this.falling.push({ x: e.x, y: e.y, time: e.time, age: 0, stays: e.stays, turn: Math.random() * 3 });
        return;
      case 'toss':
        this.thrown.push({ ...e, age: 0 });
        return;
      case 'spurt': {
        // An artery, not a scratch
        const n = Math.round(26 * e.power);
        P.burst(n, e.x, e.y, e.z, 2.2 + e.power, { ...BLOOD, vz: 4.6 * e.power, fall: 12, life: 1.1, size: 1.5 });
        P.burst(Math.round(n * 0.7), e.x, e.y, e.z, 5.4 * e.power, { ...BLOOD, vz: 2.4, fall: 11, life: 0.9, size: 1.2 }, e.angle, 0.9);
        P.burst(Math.round(n * 0.3), e.x, e.y, e.z, 3 * e.power, { tint: 0x8c0f20, tint2: 0x3a0410, fall: 13, vz: 4, life: 1.3, size: 2.4, turn: 1 }, e.angle, 1.4);
        for (let i = 0; i < 3 * e.power; i++) this.stain(this.art.blood[Math.floor(Math.random() * 4)]!, e.x + Math.cos(e.angle) * Math.random() * 2 + (Math.random() - 0.5), e.y + Math.sin(e.angle) * Math.random() + (Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.8, 90, 0.95);
        return;
      }
      case 'weapon':
        this.lying = Number.isFinite(e.x) ? { x: e.x, y: e.y } : null;
        return;
      case 'miss':
        this.say(t('fight.miss'), 'white', e.actor.x, e.actor.y, 2, 1);
        return;
      case 'hit': {
        const isHero = e.target.team === 'hero';
        const tone: Tone = isHero ? 'red' : e.crit ? 'crit' : e.amount >= 20 ? 'gold' : 'white';
        const high = e.target.boss ? 2.6 : e.target.r * 2 + 1.1;
        // In a battle of many only the hero's own blows are worth reading, not every tick of a fire
        if (e.amount > 0 && (!this.many || (e.mine && (isHero || !e.quiet)))) this.say(`${e.amount}${e.crit ? '!' : ''}`, tone, e.x + (Math.random() - 0.5) * 0.7, e.y, high + Math.random() * 0.4, e.crit ? 2 : 1.35);
        if (e.quiet) return;
        // Far from the hero nobody can tell one drop of blood from another
        if (this.many && !e.mine && (this.lean || Math.random() < 0.7)) return;
        const demon = !isHero;
        P.burst(demon ? 11 : 8, e.x, e.y, 0.8, 4.6, { ...BLOOD, vz: 2.6, size: demon && e.amount >= 20 ? 1.6 : 1 }, e.angle, 1.5);
        if (demon) P.burst(3, e.x, e.y, 0.8, 3.4, { tint: 0xffb45a, tint2: 0x8a1a1a, glow: true, fall: 9, vz: 2.4, life: 0.35 }, e.angle, 1.7);
        P.add({ x: e.x, y: e.y, z: 0.9, picture: this.art.spark, glow: true, tint: 0xffffff, life: 0.09, size: e.crit ? 2 : 1.3, turn: Math.random() });
        if (!e.target.boss && Math.random() < 0.6) this.stain(this.art.blood[Math.floor(Math.random() * 4)]!, e.x + Math.cos(e.angle) * 0.5, e.y + Math.sin(e.angle) * 0.4, 0.45 + Math.random() * 0.35, 26, 0.85);
        return;
      }
      case 'swing':
        if (e.actor.team === 'hero' && (!this.many || e.actor === this.hero || e.actor.keeps)) this.slashes.push({ actor: e.actor, angle: e.angle, dir: e.dir, reach: e.reach * (e.heavy ? 1.18 : 1), age: 0, heavy: e.heavy });
        return;
      case 'shoot':
        this.flashes.push({ x: e.x, y: e.y, z: 0.7, r: e.kind === 'arrow' ? 1.4 : 3, colour: e.kind === 'bolt' ? ELEMENTS[e.element ?? 'magic'][1] : e.kind === 'fire' ? 0xff9a3a : 0xfff0d0, power: 0.7, flicker: 0, left: 0.1, life: 0.1 });
        if (e.kind === 'fire') P.burst(6, e.x, e.y, 0.9, 3.5, { ...EMBERS, life: 0.4, drag: 2 }, e.angle, 0.9);
        return;
      case 'shotEnd':
        P.burst(e.kind === 'bolt' ? 9 : 4, e.x, e.y, 0.7, 3, e.kind === 'bolt' ? { tint: ELEMENTS[e.element][0], tint2: ELEMENTS[e.element][2], glow: true, life: 0.35, drag: 3 } : { tint: 0xe8e0f4, tint2: 0x7a6a90, fall: 6, vz: 1.4, life: 0.35 }, e.angle + Math.PI, 2.6);
        return;
      case 'blast':
        this.blast(e.x, e.y, e.r, e.big);
        return;
      case 'ward':
        P.burst(7, e.actor.x, e.actor.y, 1.2, 4, { tint: 0xe8e4ff, tint2: 0x5a5490, glow: true, fall: 6, vz: 2, life: 0.35 });
        if (Math.random() < 0.3) this.say(t('fight.ward'), 'white', e.actor.x + (Math.random() - 0.5) * 2, e.actor.y, 3, 1);
        return;
      case 'fallen':
        P.burst(40, e.actor.x, e.actor.y, 1, 6, { ...BLOOD, vz: 5, life: 0.9, size: 2 });
        return;
      case 'level': {
        const h = this.hero;
        if (!h) return;
        this.pillars.push({ actor: h, age: 0 });
        this.rings.push({ x: h.x, y: h.y, r: 4.5, age: 0, life: 0.7, tint: 0xffe08a, broken: true });
        P.burst(46, h.x, h.y, 0.2, 2.6, { tint: 0xfff2b8, tint2: 0xe08a2a, glow: true, vz: 3.4, fall: -0.8, drag: 1.2, life: 1.4 });
        this.flashes.push({ x: h.x, y: h.y, z: 0.6, r: 8, colour: 0xffd890, power: 1, flicker: 0, left: 1.2, life: 1.2 });
        return;
      }
      case 'take': {
        const h = this.hero;
        if (!h) return;
        const tint = e.kind === 'vial' ? 0xff6a7e : e.kind === 'scroll' ? 0xb494ff : e.gear ? parseInt(loot.rarities[e.gear.rarity].colour.slice(1), 16) : 0xffe08a;
        P.burst(e.gear ? 16 : 4, h.x, h.y, 0.9, 1.6, { tint, tint2: tint, glow: true, vz: 1.6, fall: -0.5, drag: 2, life: 0.5 });
        if (e.coins) this.say(`+${e.coins}`, 'gold', h.x, h.y, 2, 1.35);
        if (e.gear) this.rings.push({ x: h.x, y: h.y, r: 1.6, age: 0, life: 0.4, tint, broken: false });
        return;
      }
      case 'death': {
        if (e.actor.team === 'hero') return;
        const { x, y, boss, r } = e.actor;
        P.burst(boss ? 60 : 5, x, y, 0.6, boss ? 6 : 2.4, { ...EMBERS, life: boss ? 2 : 0.9 });
        // They come apart: a fountain of blood, then the heavier pieces
        P.burst(boss ? 120 : 20, x, y, 0.7, boss ? 8 : 3.6, { ...BLOOD, vz: boss ? 7 : 3.8, life: 0.9, size: boss ? 2 : 1.2 });
        for (const tint of [0x9a1626, 0xb8586a, 0xd8c6a0]) P.burst(boss ? 16 : 3, x, y, 0.8, boss ? 7 : 3, { tint, tint2: tint, fall: 13, vz: boss ? 8 : 4.6, life: 1.4, size: boss ? 3 : 2, turn: 1 });
        this.stain(boss ? this.art.bloodBig : this.art.blood[e.actor.id % 4]!, x, y, boss ? 1.1 : 1.05 + r, boss ? 90 : 45, 0.95);
        for (let i = 0; i < (boss ? 14 : 3); i++) this.stain(this.art.blood[(e.actor.id + i) % 4]!, x + (Math.random() - 0.5) * (boss ? 8 : 2.2), y + (Math.random() - 0.5) * (boss ? 8 : 2.2), 0.3 + Math.random() * (boss ? 0.9 : 0.4), 45, 0.85);
        return;
      }
      case 'roll':
        P.burst(7, e.actor.x, e.actor.y, 0.1, 1.8, DUST);
        return;
      case 'block': {
        // Steel on steel: a bright star where the two met, and sparks that fly to the sides
        const k = e.parry ? 1.7 : 1;
        const [x, y] = [e.actor.x + Math.cos(e.angle) * 0.55, e.actor.y + Math.sin(e.angle) * 0.55];
        P.burst(Math.round(9 * k), x, y, 0.85, 4.4 * k, { tint: 0xfffbe0, tint2: 0xe09a3a, glow: true, fall: 9, vz: 2.2, life: 0.26 + 0.12 * k }, e.angle, 2.2);
        this.glints.push({ x, y, z: 0.9, age: 0, life: e.parry ? 0.26 : 0.16, size: e.parry ? 15 : 9, tint: 0xfff2c0 });
        this.flashes.push({ x, y, z: 0.8, r: 2.2 + k, colour: 0xffe6a8, power: 0.9, flicker: 0, left: 0.12 * k, life: 0.12 * k });
        if (e.parry) this.rings.push({ x, y, r: 1.5, age: 0, life: 0.22, tint: 0xfff0c8, broken: true });
        // Two who only practise do it for themselves
        if (e.actor.kind !== 'hero') return;
        this.shake = Math.max(this.shake, e.parry ? 1.8 : 0.9);
        if (this.film) return;
        // The newest one takes the place of the last, so that a rain of blows stays readable
        this.floating = this.floating.filter((f) => !f.cut);
        this.floating.push({ text: t(e.parry ? 'fight.parry' : 'fight.block'), tone: e.parry ? 'gold' : 'white', x: e.actor.x, y: e.actor.y, z: 2.2, vx: 0, size: 1, age: 0, life: e.parry ? 0.95 : 0.6, cut: e.parry ? 11 : 7.5 });
        return;
      }
      case 'glint':
        if (e.kind === 'fish') {
          P.burst(3, e.x, e.y, 0.05, 0.9, { tint: 0xe8f4f8, tint2: 0x9ac0d0, fall: 7, vz: 1.8, life: 0.4, size: 0.9 });
          this.rings.push({ x: e.x, y: e.y, r: 0.7, age: 0, life: 0.9, tint: 0xd8ecf4, broken: true });
        } else this.glints.push({ x: e.x, y: e.y, z: e.kind === 'wood' ? 0.9 : 0.5, age: 0, life: 0.7, size: 7, tint: e.kind === 'moonwort' || e.kind === 'silver' ? 0xc8d4ff : 0xffeec0 });
        return;
      case 'work': {
        // Chips, splinters, leaves or drops, from where the stroke fell
        const [tint, tint2] = ({ wood: [0xd8b080, 0x8a5c38], stone: [0xc0bcb4, 0x7a7870], iron: [0xe0a070, 0x8a6a5a], silver: [0xf4f8ff, 0x9aa0b0], fish: [0xe8f4f8, 0x9ac0d0] } as Record<string, [number, number]>)[e.kind] ?? [0x8ac060, 0x4a7a3a];
        const hard = e.sound === 'chop' || e.sound === 'mine';
        P.burst(hard ? 10 : 6, e.x, e.y + 0.1, hard ? 0.5 : 0.3, hard ? 2.6 : 1.3, { tint, tint2, fall: 9, vz: hard ? 2.6 : 1.6, life: 0.5, size: 1.1, turn: 1 });
        if (e.sound === 'mine') P.burst(4, e.x, e.y + 0.1, 0.5, 3, { tint: 0xfff0b0, tint2: 0xe08a2a, glow: true, fall: 8, vz: 2, life: 0.25 });
        if (hard) this.shake = Math.max(this.shake, 0.6);
        return;
      }
      case 'danger':
        // The red star means: no shield stops this one
        if (this.film || this.glints.some((g) => g.on === e.actor)) return;
        this.glints.push({ x: 0, y: 0, z: 0, age: 0, life: 0.62, size: e.actor.boss ? 34 : 19, tint: 0xff2038, on: e.actor });
        this.flashes.push({ x: e.actor.x, y: e.actor.y, z: 1, r: 3 + e.actor.r * 2, colour: 0xff2a3a, power: 1, flicker: 0, left: 0.34, life: 0.34 });
        return;
      case 'heal':
        this.say(`+${e.amount}`, 'green', e.actor.x, e.actor.y, 2.2, 1.5);
        P.burst(14, e.actor.x, e.actor.y, 0.3, 1.1, { tint: 0xc8ffb0, tint2: 0x2a9a5a, glow: true, vz: 1.8, fall: -0.6, drag: 1.5, life: 0.9 });
        return;
      case 'shake':
        this.shake = Math.min(9, Math.max(this.shake, e.power));
        return;
      case 'stomp':
        this.rings.push({ x: e.x, y: e.y, r: e.r * 1.25, age: 0, life: 0.45, tint: 0xf4dcc0, broken: false });
        P.burst(Math.round(8 + e.r * 7), e.x, e.y, 0.1, 2.2 + e.r * 1.6, { ...DUST, life: 0.7 });
        if (e.r > 2) this.stain(this.art.crack, e.x, e.y, e.r / 2.4, 5, 0.9);
        return;
      case 'burst':
        this.flashes.push({ x: e.x, y: e.y, z: 0.4, r: 5, colour: 0xff8a3a, power: 1, flicker: 0, left: 0.35, life: 0.35 });
        this.rings.push({ x: e.x, y: e.y, r: e.r * 1.2, age: 0, life: 0.3, tint: 0xffb060, broken: false });
        P.burst(18, e.x, e.y, 0.2, 3.4, { ...EMBERS, vz: 3, life: 0.8 });
        this.stain(this.art.scorch[Math.floor(Math.random() * 3)]!, e.x, e.y, e.r * 0.85, 9, 0.8);
        return;
      case 'flames': {
        const v = 9 + Math.random() * 4;
        P.add({ x: e.x, y: e.y, z: 1.1, vx: Math.cos(e.angle) * v, vy: Math.sin(e.angle) * v, vz: -0.6, drag: 1.1, life: 0.75, size: 2.4, grow: 3.2, tint: 0xffe28a, tint2: 0xb0241a, glow: true, alpha: 0.75, picture: this.art.smoke[Math.floor(Math.random() * 3)]!, turn: Math.random() * TAU });
        return;
      }
      case 'words':
        this.say(e.text, e.tone, e.x, e.y + 2.2, 0.4, 2, 1.8);
        return;
      case 'roar':
        this.shake = Math.max(this.shake, 3);
        this.rings.push({ x: e.actor.x, y: e.actor.y, r: 7, age: 0, life: 0.8, tint: 0xff7a5a, broken: false });
        return;
      default:
        return;
    }
  }

  /** So many people that small lights and other people's numbers are left out. */
  private many = false;
  /** The device is struggling: leave out whatever nobody will miss. */
  private lean = false;
  /** Hellfire from one side of the place to the other. */
  private drawFront(world: World): void {
    const f = world.front;
    if (!f) return;
    const from = Math.floor((this.cam.x - this.stage.viewW / 2) / PPM) - 1;
    const to = from + Math.ceil(this.stage.viewW / PPM) + 2;
    const large = this.art.flames.large;
    for (let i = Math.max(1, from); i < Math.min(world.map.w - 1, to); i++) {
      for (const [dx, dy, s] of this.lean ? ([[0.4, 0, 1.05]] as const) : ([[0.2, 0, 0.8], [0.7, -0.45, 0.62]] as const)) {
        const y = f.y + dy + Math.sin(i * 1.7 + this.time * 1.4) * 0.16;
        const p = toFloor(i + dx, y);
        const t = large[Math.floor(this.time * 12 + i * 5 + dy * 7) % large.length]!;
        const o = { ay: 1, sx: s * (i % 2 ? -1 : 1), sy: s * (0.9 + 0.2 * Math.sin(this.time * 5 + i)), z: p.y + 2 };
        this.sorted.draw(t, Math.round(p.x), Math.round(p.y), o);
        this.glow.draw(t, Math.round(p.x), Math.round(p.y), { ...o, alpha: 0.7 });
      }
      if (i % 4 === 0) this.scenery.drawLight({ x: i, y: f.y + 0.8, z: 0.5, r: 6, colour: 0xff5a2a, power: 0.8, flicker: 0.8 }, this.time, this.lights);
    }
  }
  /** Points to where the hero has to go: over the place, or from the edge of the screen toward it. */
  private drawBeacon(world: World): void {
    const b = world.beacon;
    if (!b || this.film) return;
    const p = toFloor(b.x, b.y);
    const { cam, viewW, viewH } = this.stage;
    const dx = p.x - cam.x;
    const dy = p.y - cam.y;
    const w = viewW / 2 - 34;
    const h = viewH / 2 - 34;
    const out = Math.max(Math.abs(dx) / w, Math.abs(dy) / h);
    const hop = Math.abs(Math.sin(this.time * 4)) * 6;
    const at = out > 1 ? { x: cam.x + dx / out, y: cam.y + dy / out, turn: Math.atan2(dy, dx) } : { x: p.x, y: p.y - 30 - hop, turn: Math.PI / 2 };
    this.labels.draw((this.arrow ??= arrowPicture()), Math.round(at.x), Math.round(at.y), { turn: at.turn, sx: 1.25, sy: 1.25 });
  }
  private arrow: Texture | null = null;
  /** Whom the companions were sent after, and where they were told to stand. */
  private drawOrders(world: World): void {
    if (this.film) return;
    for (const a of world.crew()) {
      const o = (a.brain as unknown as Companion).told;
      if (!o) continue;
      const at = o.kind === 'attack' ? o.target : o.at;
      const p = toFloor(at.x, at.y);
      if (o.kind === 'attack') this.labels.draw((this.arrow ??= arrowPicture()), Math.round(p.x), Math.round(p.y - (o.target.r > 0.7 ? 88 : 46) - Math.abs(Math.sin(this.time * 5)) * 4), { turn: Math.PI / 2, sx: 0.8, sy: 0.8, tint: 0xff9a80 });
      else this.floor.draw(this.art.dot, p.x, p.y, { sx: 5, sy: 3.6, tint: 0x8fd0ff, alpha: 0.35 + 0.15 * Math.sin(this.time * 4) });
    }
  }

  /** During a film nobody wants to see numbers and bars. */
  film = false;
  /** Burning beams on their way down, and what is left of them. */
  private readonly falling: { x: number; y: number; time: number; age: number; stays: boolean; turn: number }[] = [];
  private readonly wrecks: Point[] = [];

  /** Small things in the air, and the picture of the one that matters. */
  private readonly thrown: { x: number; y: number; z: number; tx: number; ty: number; tz: number; time: number; age: number; what?: string }[] = [];
  private flask: Texture | null = null;
  private drawThrown(dt: number): void {
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const f = this.thrown[i]!;
      f.age += dt;
      const k = Math.min(1, f.age / f.time);
      if (f.age > f.time) {
        this.thrown.splice(i, 1);
        if (f.what === 'stone') this.particles.burst(5, f.tx, f.ty, 0.2, 2.6, { tint: 0xb8b0b0, tint2: 0x6a6470, fall: 9, vz: 3, life: 0.6, size: 1.8, turn: 1 });
        continue;
      }
      const p = toPicture(f.x + (f.tx - f.x) * k, f.y + (f.ty - f.y) * k, f.z + (f.tz - f.z) * k + Math.sin(k * Math.PI) * 1.8);
      if (f.what === 'arrow' || f.what === 'fire') {
        const turn = pictureAngle(Math.atan2(f.ty - f.y, f.tx - f.x)) + (k - 0.5) * 1.1;
        if (f.what === 'arrow') this.above.draw(this.art.arrow, p.x, p.y, { turn });
        else {
          this.glow.draw(this.art.dot, p.x, p.y, { sx: 5, sy: 5, tint: 0xff8a2a, alpha: 0.95, z: AIR_GLOW });
          this.glow.draw(this.art.dot, p.x, p.y, { sx: 2.6, sy: 2.6, tint: 0xfff0b0, alpha: 1, z: AIR_GLOW });
          this.scenery.drawLight({ x: f.x + (f.tx - f.x) * k, y: f.y + (f.ty - f.y) * k, z: 1, r: 6, colour: 0xff7a34, power: 0.9, flicker: 0.8 }, this.time, this.lights);
          for (let i = 0; i < 2; i++) this.particles.add({ ...EMBERS, x: p.x / PPM, y: p.y / PPM / SQUASH, z: 0, vx: (Math.random() - 0.5) * 2, vz: Math.random() * 2, life: 0.7 });
        }
        continue;
      }
      if (f.what === 'stone') {
        const size = 2.6 + ((i * 7) % 5) * 0.9;
        this.above.draw(this.art.dot, p.x, p.y, { sx: size + 1, sy: size * 0.8 + 1, turn: f.age * 9, tint: 0x1c1820 });
        this.above.draw(this.art.dot, p.x, p.y, { sx: size, sy: size * 0.8, turn: f.age * 9, tint: 0x9a92a0 });
        continue;
      }
      const own = f.what ? this.figures[f.what] : null;
      if (own) {
        // It turns over as it falls, and bleeds
        this.sorted.draw(own.at('idle', 0, f.age).body, p.x, p.y, { ax: own.def.ox / own.def.w, ay: own.def.oy / own.def.h, turn: k * 7, z: toPicture(f.x, f.y).y + 3 });
        if (Math.random() < 0.8) this.particles.add({ x: f.x + (f.tx - f.x) * k, y: f.y + (f.ty - f.y) * k, z: Math.max(0.1, f.z + (f.tz - f.z) * k + Math.sin(k * Math.PI) * 1.8), vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: 1, ...{ tint: 0xc8142c, tint2: 0x4e0614, fall: 11, life: 0.6 }, size: 1.4 });
        continue;
      }
      this.flask ??= flaskPicture();
      this.above.draw(this.flask, p.x, p.y, { turn: k * 9 });
      this.glow.draw(this.art.spark, p.x, p.y, { sx: 0.7, turn: k * 4, tint: 0xffe0a0, alpha: 0.7, z: AIR_GLOW });
    }
  }
  /** Signs above places worth a visit. */
  /** Ground that shines, and the enemy the hero has locked eyes with. */
  private drawZones(world: World): void {
    for (const z of world.zones) {
      const p = toFloor(z.x, z.y);
      const k = Math.min(1, z.left * 2) * Math.min(1, (z.life - z.left) * 5);
      const beat = 0.5 + 0.5 * Math.sin(this.time * 5);
      const wide = (z.r * 2 * PPM) / this.art.ring.width;
      this.glow.draw(this.art.ring, p.x, p.y, { sx: wide, sy: wide * SQUASH, tint: z.colour, alpha: k * (0.55 + 0.25 * beat), z: FLOOR_GLOW });
      this.glow.draw(this.art.light, p.x, p.y, { sx: (z.r * 2.3 * PPM) / this.art.light.width, sy: (z.r * 2.3 * PPM * SQUASH) / this.art.light.width, tint: z.colour, alpha: k * (z.kind === 'holy' ? 0.34 : 0.2), z: FLOOR_GLOW });
      this.scenery.drawLight({ x: z.x, y: z.y, z: 0.4, r: z.r * 1.5, colour: z.colour, power: 0.6 * k, flicker: 0.1 }, this.time, this.lights);
      if (z.kind === 'holy' && Math.random() < 0.6) {
        const q = Math.random() * TAU;
        const r = Math.sqrt(Math.random()) * z.r;
        this.particles.add({ x: z.x + Math.cos(q) * r, y: z.y + Math.sin(q) * r, z: 0.05, vz: 1 + Math.random(), tint: 0xfff4d0, tint2: z.colour, glow: true, life: 0.9, size: 1 });
      }
    }
    const a = world.hero.lock;
    if (!a?.alive || this.film) return;
    const p = toFloor(a.x, a.y);
    const wide = ((a.r + a.length * 0.4 + 0.35) * 2 * PPM) / this.art.ring.width;
    this.glow.draw(this.art.ring, p.x, p.y, { sx: wide, sy: wide * SQUASH, tint: 0xffe08a, alpha: 0.85, z: FLOOR_GLOW });
    const y = Math.round(p.y - (a.boss ? (a.length ? 92 : (this.figures[a.figure]?.def.oy ?? 115) * 0.8) : a.length > 0 ? 34 : a.r * 62 + 22) - Math.abs(Math.sin(this.time * 4)) * 3);
    this.labels.draw((this.eye ??= rows(['k.......k', 'kyk...kyk', '.kyk.kyk.', '..kykyk..', '...kyk...', '....k....'], { k: 0x1c0c14, y: 0xffd24a })), Math.round(p.x), y, { sx: 1.2, sy: 1.2 });
  }
  private eye: Texture | null = null;
  /** Warm light on the sill of every door that opens, so that one can see which houses are more than a wall. */
  private drawDoors(world: World): void {
    const h = world.hero;
    for (const d of world.doors) {
      const far = Math.hypot(d.x - h.x, d.y - h.y);
      if (far > 13) continue;
      const k = Math.min(1, (13 - far) / 4);
      const p = toFloor(d.x, d.y - 0.3);
      if (!this.stage.sees(p.x, p.y, 40)) continue;
      const near = far < d.r + 0.6 ? 1 : 0;
      const beat = 0.5 + 0.5 * Math.sin(this.time * 2.6 + d.x);
      this.scenery.drawLight({ x: d.x, y: d.y + 0.1, z: 0.7, r: 2.1 + near * 0.5, colour: 0xffb468, power: k * (0.62 + near * 0.3), flicker: 0.15 }, this.time, this.lights);
      this.glow.draw(this.art.dot, p.x, p.y + 2, { sx: 7 + near * 2, sy: 1.6, tint: 0xffb468, alpha: k * (0.16 + 0.1 * beat + near * 0.2), z: FLOOR_GLOW });
    }
  }
  private drawMarks(world: World): void {
    this.drawZones(world);
    if (this.film) return;
    this.drawDoors(world);
    for (const m of world.marks) {
      if (m.kind === 'rescue') this.drawRescue(m);
      if (m.kind === 'task' || (m.kind === 'questHere' && !m.r)) this.drawTask(m);
      if (m.kind === 'quest' || m.kind === 'questEnd') this.drawAsk(m, m.kind === 'questEnd');
      if (m.kind !== 'village') continue;
      const p = toFloor(m.x, m.y);
      const y = p.y - 78 - Math.abs(Math.sin(this.time * 2.4)) * 4;
      if (!this.stage.sees(p.x, y, 30)) continue;
      this.labels.draw((this.plea ??= pleaPicture()), Math.round(p.x), Math.round(y), {});
    }
  }
  private plea: Texture | null = null;
  /** Something to do for the others: a golden arrow over the place, and a ring on the ground. */
  private drawTask(m: Point): void {
    const p = toFloor(m.x, m.y);
    if (!this.stage.sees(p.x, p.y, 90)) return;
    const beat = 0.5 + 0.5 * Math.sin(this.time * 4);
    this.scenery.drawLight({ x: m.x, y: m.y, z: 0.5, r: 3 + beat, colour: 0xffc85a, power: 0.8, flicker: 0 }, this.time, this.lights);
    this.glow.draw(this.art.dot, p.x, p.y, { sx: 7 + beat * 2, sy: 4 + beat, tint: 0xffc85a, alpha: 0.2 + 0.12 * beat, z: FLOOR_GLOW });
    this.labels.draw((this.arrow ??= arrowPicture()), Math.round(p.x), Math.round(p.y - 50 - beat * 5), { turn: Math.PI / 2, sx: 1.1, sy: 1.1 });
  }
  /** The door to open: light on the ground in front of it, rings that spread, and a sign with an open door over it. */
  private drawRescue(m: Point): void {
    const p = toFloor(m.x, m.y);
    if (!this.stage.sees(p.x, p.y, 90)) return;
    const beat = 0.5 + 0.5 * Math.sin(this.time * 4);
    this.scenery.drawLight({ x: m.x, y: m.y + 0.5, z: 0.5, r: 4.4 + beat, colour: 0xffc85a, power: 0.95, flicker: 0 }, this.time, this.lights);
    this.glow.draw(this.art.dot, p.x, p.y + 6, { sx: 9 + beat * 2, sy: 5 + beat, tint: 0xffc85a, alpha: 0.22 + 0.12 * beat, z: FLOOR_GLOW });
    const y = Math.round(p.y - 74 - beat * 5);
    // Rings that run outward from the sign, like a call
    for (let i = 0; i < 2; i++) {
      const k = (this.time * 0.8 + i / 2) % 1;
      this.labels.draw((this.halo ??= haloPicture()), p.x, y, { sx: 0.7 + k * 1.1, sy: 0.7 + k * 1.1, alpha: (1 - k) * 0.8 });
    }
    const s = 1.9 + 0.14 * beat;
    this.labels.draw((this.enter ??= rescuePicture()), Math.round(p.x), y, { sx: s, sy: s });
  }
  /** Somebody has something to say: a golden mark for a new task, a green one for the end of it. */
  private drawAsk(m: Point, end: boolean): void {
    const p = toFloor(m.x, m.y);
    if (!this.stage.sees(p.x, p.y, 90)) return;
    const y = Math.round(p.y - 46 - Math.abs(Math.sin(this.time * 2.6)) * 4);
    this.labels.draw((this.asks ??= [askPicture(false), askPicture(true)])[end ? 1 : 0]!, Math.round(p.x), y, { sx: 1.25, sy: 1.25 });
  }
  private asks: Texture[] | null = null;
  private enter: Texture | null = null;
  private halo: Texture | null = null;

  private drawFalling(dt: number): void {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i]!;
      f.age += dt;
      const k = f.age / f.time;
      if (k >= 1) {
        this.falling.splice(i, 1);
        this.blast(f.x, f.y, 1.7, true);
        this.particles.burst(16, f.x, f.y, 0.4, 3, { tint: 0x8a7a80, tint2: 0x3a3038, picture: this.art.smoke[1]!, vz: 1.4, drag: 2, life: 1.3, size: 1, grow: 1.6, alpha: 0.6 });
        if (f.stays) {
          this.wrecks.push({ x: f.x, y: f.y });
          this.scenery.burn(f.x, f.y + 0.1, 0.35, 'medium');
        }
        continue;
      }
      // It drops faster and faster, turning slowly
      const z = 13 * (1 - k * k);
      const p = toFloor(f.x + (1 - k) * 1.6, f.y, z);
      const turn = f.turn + k * 1.4;
      for (const [w, t, tint] of [[17, 3.2, 0x140c14], [15, 2.2, 0x4a2a22]] as const) this.above.draw(this.art.dot, p.x, p.y, { sx: w, sy: t, turn, tint });
      this.above.draw(this.art.dot, p.x + 4, p.y + 3, { sx: 9, sy: 2.4, turn: turn + 1.1, tint: 0x3a2020 });
      this.glow.draw(this.art.dot, p.x, p.y, { sx: 13, sy: 1.6, turn, tint: 0xff7a2a, alpha: 0.9, z: AIR_GLOW });
      this.particles.add({ ...EMBERS, x: f.x + (1 - k) * 1.6 + (Math.random() - 0.5), y: f.y, z: z + 0.4, vz: 0.5, life: 0.6 });
    }
    const pile = this.figures.rubble;
    if (pile) for (const w of this.wrecks) {
      const p = toFloor(w.x, w.y);
      this.sorted.draw(pile.at('idle', DOWN, 0).body, Math.round(p.x), Math.round(p.y), { ax: pile.def.ox / pile.def.w, ay: pile.def.oy / pile.def.h, z: p.y });
    }
    // Foam along everything that sails
    for (const m of this.scenery.movers.values()) {
      if (m.speed < 0.05) continue;
      const at = m.parts[0]!;
      for (let i = 0; i < (m.long > 10 ? 3 : 1); i++) {
        const u = Math.random() * m.long;
        this.particles.add({ x: at.x / PPM + m.dx + u, y: (at.y / PPM / SQUASH) + m.dy + 0.1 + Math.random() * 0.3, z: 0, vx: -0.4, vz: 0.1, life: 1.2, size: 1.2, tint: 0xc8dcf4, tint2: 0x4a6a9a, alpha: 0.6 });
      }
    }
  }

  /** A weapon on the floor, waiting for the hero. */
  private lying: Point | null = null;
  /** Places where the sky looks in through a broken roof. */
  private readonly holes: Point[] = [];

  /** The ceiling gives way: stones, dust, and red light from above. */
  private crash(x: number, y: number): void {
    const P = this.particles;
    this.holes.push({ x, y });
    this.flashes.push({ x, y, z: 1, r: 9, colour: 0xff5a3a, power: 1, flicker: 0, left: 0.9, life: 0.9 });
    this.rings.push({ x, y, r: 3.4, age: 0, life: 0.5, tint: 0xf4dcc0, broken: true });
    P.burst(60, x, y, 2.4, 4.6, { tint: 0x9a92a8, tint2: 0x4a4258, fall: 13, vz: 1.5, life: 1.3, size: 2, turn: 1 });
    P.burst(26, x, y, 0.4, 3, { tint: 0xb8b0c0, tint2: 0x5a5268, picture: this.art.smoke[1]!, vz: 1, drag: 2, life: 1.4, size: 1, grow: 1.6, alpha: 0.6 });
    P.burst(30, x, y, 2, 2.6, { ...EMBERS, vz: 1 });
    this.stain(this.art.craterBig, x, y, 0.5, 9999, 0.9);
  }

  private drawStage(world: World): void {
    for (const h of this.holes) {
      // A shaft of burning sky
      const p = toFloor(h.x, h.y);
      const beat = 0.8 + 0.2 * Math.sin(this.time * 2.3);
      for (const [w, a] of [[1, 0.16], [0.6, 0.2], [0.3, 0.2]] as const) this.glow.draw(this.art.dot, p.x + 14, p.y + 4, { ay: 1, sx: 16 * w, sy: 90, turn: 0.16, tint: 0xff5a34, alpha: a * beat, z: AIR_GLOW });
      this.scenery.drawLight({ x: h.x, y: h.y, z: 0.4, r: 6.5, colour: 0xff6a44, power: 0.95 * beat, flicker: 0.2 }, this.time, this.lights);
      if (Math.random() < 0.25) this.particles.add({ ...EMBERS, x: h.x + (Math.random() - 0.5) * 1.6, y: h.y + (Math.random() - 0.5), z: 3 + Math.random() * 2, vz: -0.9, fall: 0, life: 2.4 });
    }
    // A glint on everything that waits to be picked up
    for (const it of world.items) {
      const p = toFloor(it.x, it.y, 0.5);
      const beat = 0.5 + 0.5 * Math.sin(this.time * 4 + it.x);
      this.glow.draw(this.art.spark, p.x, p.y, { sx: 0.9 + beat * 0.8, sy: 0.9 + beat * 0.8, turn: this.time * 0.8, tint: 0xffe08a, alpha: 0.5 + beat * 0.5, z: p.y + 20 });
      for (let i = 0; i < 4; i++) {
        const k = (this.time * 0.6 + i / 4) % 1;
        this.glow.draw(this.art.dot, p.x + Math.sin(i * 2.3 + this.time) * 6, p.y + 6 - k * 20, { sx: 0.6, tint: 0xffd070, alpha: 0.8 * (1 - k), z: p.y + 20 });
      }
      this.scenery.drawLight({ x: it.x, y: it.y, z: 0.4, r: 2.4, colour: 0xffd070, power: 0.7, flicker: 0.1 }, this.time, this.lights);
    }
    const l = this.lying;
    if (!l) return;
    const h = world.hero;
    const art = this.weapons[h.weapon.picture];
    const p = toFloor(l.x, l.y);
    if (!art) return;
    const o = { ax: 0.42, ay: 0.5, turn: 0.5, z: p.y };
    this.sorted.draw(art.picture, p.x, p.y, o);
    this.glow.draw(art.picture, p.x, p.y, { ...o, tint: 0xffd070, alpha: 0.5 + 0.35 * Math.sin(this.time * 6), z: p.y + 1 });
    for (let i = 0; i < 26; i += 2) this.glow.draw(this.art.dot, p.x + Math.sin(i * 2.4) * 5, p.y - ((i + this.time * 10) % 26), { sx: 0.6, tint: 0xffd070, alpha: 0.7 * (1 - ((i + this.time * 10) % 26) / 26), z: p.y + 1 });
    this.scenery.drawLight({ x: l.x, y: l.y, z: 0.3, r: 3.2, colour: 0xffd070, power: 0.9, flicker: 0.1 }, this.time, this.lights);
  }

  private say(...a: Parameters<View['write']>): void {
    if (!this.film) this.write(...a);
  }
  private write(text: string, tone: Tone, x: number, y: number, z: number, size: number, life = 0.8): void {
    this.floating.push({ text, tone, x, y, z, vx: (Math.random() - 0.5) * 0.9, size, age: 0, life });
    if (this.floating.length > 60) this.floating.shift();
  }

  /** Fire bursts: a white heart, tumbling flame, a broken ring, and a hole in the ground. */
  private blast(x: number, y: number, r: number, big: boolean): void {
    const P = this.particles;
    this.flashes.push({ x, y, z: 0.5, r: r * 3.2 + 1.5, colour: 0xff9a48, power: 1, flicker: 0, left: big ? 0.4 : 0.22, life: big ? 0.4 : 0.22 });
    this.rings.push({ x, y, r: r * 1.25, age: 0, life: big ? 0.5 : 0.34, tint: 0xffe2b0, broken: true });
    if (big) this.rings.push({ x, y, r: r * 0.85, age: 0, life: 0.36, tint: 0xffb060, broken: true });
    const n = Math.round(5 + r * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = r * (1.4 + Math.random() * 1.8);
      P.add({ x: x + Math.cos(a) * r * 0.25, y: y + Math.sin(a) * r * 0.25, z: 0.4 + Math.random() * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0.8 + Math.random(), drag: 5, life: 0.28 + Math.random() * 0.25, size: 0.6 + r * 0.3, grow: 1.2, tint: i % 3 ? 0xffa63e : 0xffe08a, tint2: 0xa8201a, glow: true, alpha: 0.55, picture: this.art.smoke[i % 3]!, turn: Math.random() * TAU });
    }
    P.add({ x, y, z: 0.6, picture: this.art.spark, glow: true, tint: 0xffffff, life: 0.12, size: 1.6 + r, turn: 0.4 });
    P.burst(Math.round(10 + r * 6), x, y, 0.4, 2.6 + r * 1.5, { ...EMBERS, vz: 3.4, fall: 5, life: 0.7 });
    if (big || r > 1.4) P.burst(Math.round(r * 4), x, y, 0.2, 2 + r, { tint: 0x8a6a78, tint2: 0x3a2434, fall: 11, vz: 4, life: 0.7, size: 1.6 });
    if (r > 3) this.stain(this.art.craterBig, x, y, (r * PPM) / 80, 40, 0.95);
    else if (big) this.stain(this.art.crater[Math.floor(x) % 3]!, x, y, 1, 9, 0.85);
    else if (Math.random() < 0.5) this.stain(this.art.scorch[Math.floor(x) % 3]!, x, y, 0.7, 5, 0.5);
  }

  private stain(picture: Texture, x: number, y: number, size: number, life: number, alpha: number): void {
    // The same hole twice in one spot only makes the first one last longer
    const same = this.stains.find((s) => s.picture === picture && Math.hypot(s.x - x, s.y - y) < (size * picture.width) / PPM / 3);
    if (same) {
      same.age = Math.min(same.age, life * 0.2);
      return;
    }
    this.stains.push({ x, y, picture, size, age: 0, life, alpha });
    if (this.stains.length > (this.lean ? 30 : settings.quality === 'low' || this.many ? 60 : 150)) this.stains.shift();
  }

  /** `alpha` is how far we are between two game updates. */
  draw(world: World, alpha: number, dt: number): void {
    this.time += dt;
    wind.update(dt);
    if (world.wallTop !== !!deck.lift) {
      const { map } = world;
      deck.lift = world.wallTop ? (x, y) => Math.max(0, map.rise(x, y, 9)) : null;
      this.scenery.wallTop(world.wallTop);
    }
    this.hero = world.hero;
    this.many = world.actors.length > 45;
    this.lean = this.many && (world.load < 0.85 || settings.quality === 'low');
    this.particles.update(dt);
    this.sky.draw(this.time, dt, world.fury);
    this.stage.grade.aim(moodOf(world.map.data.id, world.map.data.open === true, this.scenery.dark, this.sky.hour), dt);
    for (const b of [this.shadows, this.floor, this.sorted, this.above, this.glow, this.shades, this.lights, this.labels]) b.begin();
    this.camera(world, alpha, dt);
    this.scenery.draw(this.time, this.sorted, this.glow, this.lights, world.hero);
    this.drawHorde(world);
    this.drawClouds(dt);
    this.drawPads(world);
    this.drawFloor(world, dt);
    this.drawHazards(world);
    this.big = world.actors.filter((a) => a.alive && a.r > 0.7).map((a) => {
      const p = toPicture(a.x, a.y);
      return { x: p.x, y: p.y, z: p.y, w: (a.r + a.length / 2) * PPM, h: a.r * PPM * 3 };
    });
    for (const a of world.actors) this.drawActor(world, a, a === world.hero ? world.hero : null, alpha);
    this.drawFolk(world);
    this.drawDrops(world, alpha);
    this.drawShots(world, alpha);
    this.drawStage(world);
    this.drawFalling(dt);
    this.drawThrown(dt);
    this.drawMarks(world);
    this.drawFront(world);
    for (const l of world.lamps) this.scenery.drawLight({ ...l, flicker: 0.7 }, this.time, this.lights);
    this.drawBeacon(world);
    this.drawOrders(world);
    this.magic.draw(world, dt);
    if (world.hero.powers.on('reckless_attack')) this.magic.edges();
    this.drawPillars(dt);
    this.drawSlashes(dt, alpha);
    this.particles.draw(this.above, this.glow);
    this.flutter?.draw(this.time, dt, this.above, this.glow);
    this.ambientEmbers();
    this.drawRain(world, dt);
    this.drawWoods(world, dt);
    this.drawGlints(dt);
    this.drawWords(dt);
    this.drawBoxes(world);
    for (const b of [this.shadows, this.floor, this.sorted, this.above, this.glow, this.shades, this.lights, this.labels]) b.end();
  }

  private rise: { from: number; to: number; time: number; age: number } | null = null;
  /** The camera rises until it sees `far` times as much, or comes down again. */
  zoom(asked: number, seconds: number): void {
    // Never so high that the end of the map comes into the picture
    const { map } = this.scenery;
    const now = this.stage.height;
    const most = Math.min((map.w * PPM) / ((this.stage.viewW - 4) / now), (map.h * PPM * SQUASH) / ((this.stage.viewH - 4) / now));
    const far = asked > 1 ? Math.max(1, Math.min(asked, most * 0.98)) : asked;
    if (seconds <= 0) {
      this.rise = null;
      if (this.stage.height !== far) this.stage.zoom(far);
      return;
    }
    this.rise = { from: this.stage.height, to: far, time: seconds, age: 0 };
    // Room for the highest point at once, so that nothing has to be made on the way
    if (far > this.stage.height) {
      this.stage.zoom(far);
      this.stage.zoom(now > 1 ? now : far > 1 ? 1.0001 : now);
    }
  }
  private climb(dt: number): void {
    const r = this.rise;
    if (!r) return;
    r.age += dt;
    const k = Math.min(1, r.age / r.time);
    const e = k * k * (3 - 2 * k);
    // Equal steps look equal when they are factors, not sums
    const at = r.from * (r.to / r.from) ** e;
    this.stage.zoom(k >= 1 ? r.to : at === 1 ? 1.0001 : at);
    if (k >= 1) this.rise = null;
  }
  private readonly lead = { x: 0, y: 0 };
  private camera(world: World, alpha: number, dt: number): void {
    this.climb(dt);
    const h = world.hero;
    const boss = world.boss();
    const at = world.lookAt;
    // A little ahead: mostly where the feet go, and a bit where the eyes look
    const pace = Math.hypot(h.wx, h.wy);
    const ahead = pace > 0.5 ? Math.min(1, pace / 5) * 1.5 : 0;
    const slow = 1 - Math.exp(-dt * 2.2);
    this.lead.x += ((pace ? h.wx / pace : 0) * ahead + Math.cos(h.angle) * 0.5 - this.lead.x) * slow;
    this.lead.y += ((pace ? h.wy / pace : 0) * ahead + Math.sin(h.angle) * 0.5 - this.lead.y) * slow;
    let x = at ? at.x : h.px + (h.x - h.px) * alpha + this.lead.x;
    let y = at ? at.y : h.py + (h.y - h.py) * alpha + this.lead.y;
    if (boss && !at) {
      // Lean toward the boss, so both stay in view.
      const dx = boss.x - x;
      const dy = boss.y - y;
      const k = Math.min(0.44, 6.5 / Math.max(1, Math.hypot(dx, dy)));
      x += dx * k;
      y += dy * k;
      // Somebody tall has a head as well. It may be seen as long as the hero stays in the picture
      if (!boss.length) y = Math.min(y, Math.max(y - clamp(-dy / 6, 0, 1) * 3, h.y - (this.stage.viewH / 2 / (PPM * SQUASH) - 2)));
    }
    if (world.wallTop) y += 2;
    const p = toPicture(x, y, 0.8 + (!at && (h.riding || world.wallTop) ? h.z : at && world.wallTop ? Math.max(0, world.map.rise(at.x, at.y, 9)) : 0));
    const halfW = this.stage.viewW / 2;
    const halfH = this.stage.viewH / 2;
    const w = world.map.w * PPM;
    const hh = world.map.h * PPM * SQUASH;
    const top = -this.scenery.theme.wallHeight;
    // Outdoors the picture ends at the last tree. Indoors a little darkness shows past the wall.
    const past = world.map.data.grow || this.scenery.theme.open ? 0 : 24;
    p.x = w > halfW * 2 ? clamp(p.x, halfW - past, w - halfW + past) : w / 2;
    p.y = hh - top > halfH * 2 ? clamp(p.y, top + halfH - Math.min(past, 8), hh - halfH - Math.min(past, 4)) : (hh + top) / 2;
    if (world.map.data.home) {
      p.x += Math.sin(this.time * 0.23) * 3.2;
      p.y += Math.sin(this.time * 0.31 + 1) * 1.6 - 6;
    }
    const k = this.cam.ready ? 1 - Math.exp(-dt * (at ? 2.4 : 7)) : 1;
    this.cam.x += (p.x - this.cam.x) * k;
    this.cam.y += (p.y - this.cam.y) * k;
    this.cam.ready = true;
    this.stage.cam.x = this.cam.x;
    this.stage.cam.y = this.cam.y;
    this.shake = Math.max(0, this.shake - dt * (6 + this.shake * 3));
    const s = this.shake * settings.shake;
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
      const p = toFloor(s.x, s.y);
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
    this.veil = world.veil;
    if (world.ring && !this.film) {
      const q = world.ring;
      const p = toFloor(q.x, q.y);
      const beat = 0.5 + 0.5 * Math.sin(this.time * 2.4);
      g.ellipse(p.x, p.y, q.rx * PPM, q.ry * PPM * SQUASH).stroke({ width: 5, color: 0x120a10, alpha: 0.35 });
      g.ellipse(p.x, p.y, q.rx * PPM, q.ry * PPM * SQUASH).stroke({ width: 1.8, color: q.tint, alpha: 0.45 + 0.25 * beat });
      l.ellipse(p.x, p.y, q.rx * PPM, q.ry * PPM * SQUASH).stroke({ width: 6, color: q.tint, alpha: 0.35 });
    }
    if (!this.film) for (const w of world.warnings) {
      this.drawWarning(w, g, l);
      if (w.owner && bosses[w.owner.kind]?.loud) this.drawLoud(w, g, l);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.age += dt;
      const k = r.age / r.life;
      if (k >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = toFloor(r.x, r.y);
      const size = r.r * Math.sqrt(k) * PPM;
      if (r.broken) {
        // Pieces of a circle that fly apart
        for (let i = 0; i < 5; i++) {
          const from = i * 1.257 + r.x * 3 + k * 0.7;
          const to = from + 0.5 + 0.55 * hash2(i, Math.floor(r.x * 7));
          for (let j = 0; j <= 7; j++) {
            const a = from + ((to - from) * j) / 7;
            const X = p.x + Math.cos(a) * size;
            const Y = p.y + Math.sin(a) * size * SQUASH;
            if (j) g.lineTo(X, Y);
            else g.moveTo(X, Y);
          }
        }
        g.stroke({ width: 3.4 * (1 - k) + 0.8, color: r.tint, alpha: 1 - k * k });
      } else g.ellipse(p.x, p.y, size, size * SQUASH).stroke({ width: 3 * (1 - k) + 0.6, color: r.tint, alpha: (1 - k) * 0.85 });
      l.ellipse(p.x, p.y, size, size * SQUASH).stroke({ width: 5, color: 0xffffff, alpha: 1 - k });
    }
  }

  /** Crimson fill, pale edge, and a brighter part that grows until the blow lands. */
  /**
   * The greatest enemy warns the loudest: a broad black and white rim around the red, which closes in as the blow comes
   * nearer. It can be read in the dark, in the snow, and in the middle of a crowd.
   */
  private drawLoud(w: Warning, g: Graphics, l: Graphics): void {
    if (w.time >= w.windup) return;
    const k = clamp(w.time / w.windup, 0, 1);
    const seen = clamp(w.time / 0.12, 0, 1);
    const blink = k > 0.7 ? 0.5 + 0.5 * Math.sin(w.time * 34) : 1;
    const p = toFloor(w.x, w.y);
    const dark = { width: 7, color: 0x1a0208, alpha: 0.85 * seen };
    const line = { width: 3, color: k > 0.7 ? 0xffffff : 0xff5a6a, alpha: seen * blink };
    if (w.shape === 'circle') {
      const r = w.r * PPM;
      g.ellipse(p.x, p.y, r + 2, (r + 2) * SQUASH).stroke(dark);
      g.ellipse(p.x, p.y, r + 2, (r + 2) * SQUASH).stroke(line);
      const out = r * (1 + (1 - k) * 0.5);
      g.ellipse(p.x, p.y, out, out * SQUASH).stroke({ width: 2, color: 0xffb0b8, alpha: 0.7 * seen });
      l.ellipse(p.x, p.y, r + 8, (r + 8) * SQUASH).fill({ color: 0xffd0d4, alpha: 0.5 * seen });
      return;
    }
    const at = (along: number, across: number): Point => {
      const [c, s] = [Math.cos(w.angle), Math.sin(w.angle)];
      return toFloor(w.x + c * along - s * across, w.y + s * along + c * across);
    };
    const rim: Point[] = [];
    if (w.shape === 'lane') rim.push(at(0, -w.width / 2), at(w.length, -w.width / 2), at(w.length, w.width / 2), at(0, w.width / 2));
    else {
      rim.push(p);
      for (let i = 0; i <= 14; i++) {
        const a = -w.spread / 2 + (w.spread * i) / 14;
        rim.push(at(Math.cos(a) * w.length, Math.sin(a) * w.length));
      }
    }
    const flat = rim.flatMap((q) => [q.x, q.y]);
    g.poly(flat).stroke(dark);
    g.poly(flat).stroke(line);
    l.poly(flat).fill({ color: 0xffd0d4, alpha: 0.5 * seen });
  }
  /** The leaves of the pool. They lie in the water until something makes them rise. */
  private drawPads(world: World): void {
    const f = this.figures.lily_pad;
    if (!f) return void (world.pads.length && this.missing('lily_pad'));
    for (const d of world.pads) {
      const p = toPicture(d.x, d.y, d.up * 0.16);
      if (!this.stage.sees(p.x, p.y, 40)) continue;
      const o = { ax: f.def.ox / f.def.w, ay: f.def.oy / f.def.h, sx: (d.r / 1.25) * (0.9 + 0.1 * d.up), sy: (d.r / 1.25) * (0.9 + 0.1 * d.up) };
      const [x, y] = [Math.round(p.x), Math.round(p.y)];
      const now = f.at(d.up > 0.5 ? 'up' : 'idle', DOWN, this.time + d.x);
      this.floor.draw(now.body, x, y, { ...o, alpha: 0.72 + 0.28 * d.up });
      if (d.up > 0.1) {
        this.glow.draw(this.art.light, x, y, { sx: 0.95 * d.r, sy: 0.6 * d.r, tint: 0xd8ffb0, alpha: 0.42 * d.up * (0.8 + 0.2 * Math.sin(this.time * 5)), z: FLOOR_GLOW });
        this.scenery.drawLight({ x: d.x, y: d.y, z: 0.4, r: 3.4, colour: 0xd0f0a0, power: 0.7 * d.up, flicker: 0 }, this.time, this.lights);
      }
    }
  }
  private drawWarning(w: Warning, g: Graphics, l: Graphics): void {
    const k = clamp(w.time / w.windup, 0, 1);
    const landed = w.time >= w.windup;
    // Behind a curtain of rain the ground says only half of it, and says it more clearly toward the end
    const veil = w.shape === 'pool' ? 1 : 1 - this.veil * (landed ? 0 : 0.72 - 0.34 * k);
    const seen = veil * clamp(w.time / 0.18, 0, 1) * (landed ? Math.max(0, 1 - (w.time - w.windup) / Math.max(0.01, w.linger)) : 1);
    const pulse = 0.5 + 0.5 * Math.sin(w.time * 16);
    const fill = { color: 0xd6103c, alpha: (0.42 + 0.14 * pulse) * seen };
    const hot = { color: landed ? 0xff6a6a : 0xff2850, alpha: 0.72 * seen };
    const edge = { width: 1.6, color: 0xffd2d8, alpha: 0.95 * seen };
    const lit = { color: 0xffc0c8, alpha: 0.62 * seen };
    const p = toFloor(w.x, w.y);
    if (w.shape === 'pool') {
      // All of the water, but for the leaves that have come up
      const [rx, ry] = [w.r * PPM, w.width * PPM * SQUASH];
      g.ellipse(p.x, p.y, rx, ry).fill({ ...fill, alpha: fill.alpha * 0.8 });
      g.ellipse(p.x, p.y, rx * k, ry * k).fill({ ...hot, alpha: hot.alpha * 0.55 });
      g.ellipse(p.x, p.y, rx, ry).stroke({ ...edge, width: 2.4 });
      l.ellipse(p.x, p.y, rx, ry).fill({ ...lit, alpha: 0.4 * seen });
      if (!landed) for (const q of w.safe ?? []) {
        const o = toFloor(q.x, q.y);
        const r = (q.r + 0.16) * PPM;
        g.ellipse(o.x, o.y, r, r * SQUASH).fill({ color: 0x4f9a5a, alpha: 0.9 });
        g.ellipse(o.x, o.y, r + 1.5, (r + 1.5) * SQUASH).stroke({ width: 2.6, color: 0xfff0a0, alpha: 0.6 + 0.4 * pulse });
        l.ellipse(o.x, o.y, r + 4, (r + 4) * SQUASH).fill({ color: 0xf4ffc8, alpha: 0.9 });
      }
      return;
    }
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
      return toFloor(w.x + c * along - s * across, w.y + s * along + c * across);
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
        const q = toFloor(w.x + Math.cos(a) * r, w.y + Math.sin(a) * r);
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
    const p = toFloor(x, y);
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
      if (h.kind === 'beam') {
        this.drawBeam(h);
        continue;
      }
      if (h.kind === 'cloud') continue;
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
      const look = h.kind === 'ring' ? h.look : undefined;
      spots.forEach((s, i) => {
        if (world.map.stopsShots(s.x, s.y)) return;
        if (look) {
          // Foam, or music
          const p = toPicture(s.x, s.y, 0.25 + 0.2 * Math.sin(this.time * 9 + i * 1.3));
          const song = look === 'song';
          const tint = song ? (i % 2 ? 0xffb0c8 : 0xffeeb0) : 0xdcf2ff;
          if (song && i % 3 === 0) this.above.draw(this.art.note, Math.round(p.x), Math.round(p.y - 4), { sx: 1.3, tint });
          this.glow.draw(this.art.light, p.x, p.y, { sx: song ? 0.2 : 0.16, tint, alpha: song ? 0.8 : 0.65, z: AIR_GLOW });
          if (!song && i % 2) this.particles.add({ x: s.x, y: s.y, z: 0.2, vz: 1.8 + Math.random(), fall: 9, tint: 0xf0faff, tint2: 0x8ab8cc, life: 0.3, size: 1 });
          if (i % 6 === 0) this.scenery.drawLight({ x: s.x, y: s.y, z: 0.3, r: 2.6, colour: tint, power: 0.45, flicker: 0 }, this.time, this.lights);
          return;
        }
        this.flameAt(s.x, s.y, 'small', i * 5 + h.seed, 0.85 + 0.45 * hash2(i, h.seed));
        if (i % 5 === 0) this.scenery.drawLight({ x: s.x, y: s.y, z: 0.3, r: 2.8, colour: 0xff8a3a, power: 0.55, flicker: 0.6 }, this.time, this.lights);
      });
    }
  }

  /** A lance of hellfire along the ground, white in the middle. */
  private drawBeam(h: { x: number; y: number; angle: number; length: number; width: number; left: number }): void {
    const a = toFloor(h.x, h.y, 0.9);
    const b = toFloor(h.x + Math.cos(h.angle) * h.length, h.y + Math.sin(h.angle) * h.length, 0.6);
    const turn = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const thin = Math.min(1, h.left * 5) * (0.88 + 0.12 * Math.sin(this.time * 50));
    const wide = h.width * PPM * 0.8 * thin;
    for (const [w, tint, alpha] of [[1.35, 0xb01030, 0.5], [0.85, 0xff4a2a, 0.75], [0.5, 0xffb04a, 0.9], [0.22, 0xffffff, 1]] as const) {
      this.glow.draw(this.art.dot, a.x, a.y, { ax: 0, turn, sx: len / 2, sy: (wide * w) / 2, tint, alpha, z: AIR_GLOW });
    }
    this.above.draw(this.art.dot, a.x, a.y, { ax: 0, turn, sx: len / 2, sy: (wide * 0.6) / 2, tint: 0xffd08a, alpha: 0.6 });
    for (let d = 0; d < h.length; d += 2.6) this.scenery.drawLight({ x: h.x + Math.cos(h.angle) * d, y: h.y + Math.sin(h.angle) * d, z: 0.4, r: 4, colour: 0xff5a3a, power: 0.7, flicker: 0.4 }, this.time, this.lights);
    for (let i = 0; i < 4; i++) {
      const d = Math.random() * h.length;
      this.particles.add({ ...EMBERS, x: h.x + Math.cos(h.angle) * d, y: h.y + Math.sin(h.angle) * d, z: 0.8, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, vz: 1 + Math.random() * 2, life: 0.6 });
    }
  }

  private drawFolk(world: World): void {
    for (const f of world.folk) {
      const figure = this.figures[f.kind];
      if (!figure) {
        this.missing(f.kind);
        continue;
      }
      const p = toFloor(f.x, f.y);
      if (!this.stage.sees(p.x, p.y, 60)) continue;
      const c = Math.cos(f.angle);
      const s = Math.sin(f.angle) * SQUASH;
      const side: Side = Math.abs(c) > Math.abs(s) * 1.4 ? SIDE : s > 0 ? DOWN : UP;
      const frame = figure.at('idle', side, this.time);
      const o = { ax: figure.def.ox / figure.def.w, ay: figure.def.oy / figure.def.h, sx: side === SIDE && c < 0 ? -1 : 1, sy: 1, z: p.y };
      const X = Math.round(p.x);
      const Y = Math.round(p.y);
      this.shadows.draw(this.art.shadow, X, Y, { sx: 0.8, sy: 0.6 });
      this.sorted.draw(frame.body, X, Y, o);
      if (frame.glow) this.glow.draw(frame.glow, X, Y, { ...o, alpha: 0.85, z: p.y + 0.1 });
      this.scenery.drawLight({ x: f.x, y: f.y, z: 0.9, r: 4.4, colour: 0xffc070, power: 0.75, flicker: 0.3 }, this.time, this.lights);
      if (f.bark) this.labels.draw(speech(f.bark.text), X, Y - 46, { ay: 1, alpha: Math.min(1, f.bark.left * 4) });
    }
  }

  private drawDrops(world: World, alpha: number): void {
    for (const d of world.drops) {
      const x = d.px + (d.x - d.px) * alpha;
      const y = d.py + (d.y - d.py) * alpha;
      const z = d.pz + (d.z - d.pz) * alpha;
      const floor = toFloor(x, y);
      if (!this.stage.sees(floor.x, floor.y, 70)) continue;
      const small = d.kind === 'coin' || d.kind === 'vial';
      // Nearly gone: it blinks
      if (small && d.age > FADES - 5 && Math.floor(this.time * 8) % 2) continue;
      const bob = d.z <= 0 && d.kind !== 'coin' ? 1.5 + Math.sin(this.time * 3 + x) : 0;
      const X = Math.round(floor.x);
      const Y = Math.round(floor.y - z * PPM - bob);
      const picture = this.pictureOf(d);
      this.shadows.draw(this.art.shadow, X, Math.round(floor.y) + 1, { sx: d.kind === 'gear' ? 0.55 : 0.26, sy: d.kind === 'gear' ? 0.4 : 0.22 });
      this.sorted.draw(picture, X, Y, { ay: 0.8, z: floor.y });
      if (!d.gear) {
        if (d.kind === 'coin') {
          if (hash2(Math.floor(this.time * 3), Math.floor(d.px * 50)) > 0.93) this.glow.draw(this.art.spark, X + 1, Y - 4, { sx: 0.7, tint: 0xfff0b0, z: floor.y + 1 });
        } else if (d.kind === 'scroll' && d.z <= 0) {
          // Letters drift up from it
          this.glow.draw(this.art.dot, X, Math.round(floor.y), { ay: 1, sx: 3.5, sy: 22, tint: 0xb494ff, alpha: 0.3, z: floor.y + 1 });
          this.glow.draw(picture, X, Y, { ay: 0.8, alpha: 0.4, z: floor.y + 1 });
          if (Math.random() < 0.12) this.particles.add({ x: x + (Math.random() - 0.5) * 0.5, y, z: 0.4, vz: 1.4, tint: 0xf0e4ff, tint2: 0x7a4ae0, glow: true, life: 0.9 });
          this.scenery.drawLight({ x, y, z: 0.3, r: 2.4, colour: 0xb494ff, power: 0.7, flicker: 0.1 }, this.time, this.lights);
        } else this.glow.draw(picture, X, Y, { ay: 0.8, alpha: 0.35 + 0.15 * Math.sin(this.time * 5 + x), z: floor.y + 1 });
        continue;
      }
      if (d.z > 0) continue;
      // Gear stands in a column of drifting sparks, in the colour of its rarity
      const tint = parseInt(loot.rarities[d.gear.rarity].colour.slice(1), 16);
      const tall = { common: 20, fine: 34, masterwork: 48, legendary: 74 }[d.gear.rarity];
      this.glow.draw(picture, X, Y, { ay: 0.8, alpha: 0.3, z: floor.y + 1 });
      this.glow.draw(this.art.dot, X, Math.round(floor.y), { ay: 1, sx: 3.5, sy: tall / 2, tint, alpha: 0.26, z: floor.y + 1 });
      this.glow.draw(this.art.dot, X, Math.round(floor.y), { ay: 1, sx: 1, sy: tall * 0.55, tint, alpha: 0.35, z: floor.y + 1 });
      for (let i = 0; i < tall; i += 2) {
        const up = (i + this.time * 9) % tall;
        const k = 1 - up / tall;
        if (hash2(i, 3) > 0.35 + k * 0.6) continue;
        for (const side of [-3, 0, 3]) if (hash2(i, side + 9) < 0.3 + k * 0.5) this.glow.draw(this.art.dot, X + side, Math.round(floor.y - up), { sx: 0.5, tint, alpha: 0.35 + 0.65 * k, z: floor.y + 1 });
      }
      this.scenery.drawLight({ x, y, z: 0.3, r: 2.6, colour: tint, power: 0.7, flicker: 0.1 }, this.time, this.lights);
      this.labels.draw(words(d.gear.name, RARITY_TONE[d.gear.rarity]), X, Math.round(floor.y) - 26, {});
    }
  }

  private pictureOf(d: Drop): Texture {
    if (d.kind === 'coin') return this.loot.coin[Math.floor(this.time * 8 + d.vx * 3 + 40) % this.loot.coin.length]!;
    if (d.gear) return (this.loot.gear[d.gear.id] ??= single(gearPicture(d.gear)));
    if (d.good) return (this.loot.goods[d.good] ??= single(goodPicture(goods.get(d.good)!)));
    if (d.kind === 'scroll') return this.loot.scroll;
    return d.kind === 'vial' ? this.loot.vial : this.loot.potion;
  }

  private drawPillars(dt: number): void {
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const q = this.pillars[i]!;
      q.age += dt;
      const k = q.age / 1.6;
      if (k >= 1) {
        this.pillars.splice(i, 1);
        continue;
      }
      const p = toFloor(q.actor.x, q.actor.y);
      const wide = 15 * (1 - k) ** 0.6 * Math.min(1, q.age * 9);
      for (const [w, tint, alpha] of [[1, 0xe88a2a, 0.28], [0.62, 0xffd070, 0.42], [0.26, 0xffffff, 0.75]] as const) this.glow.draw(this.art.dot, p.x, p.y + 2, { ay: 1, sx: wide * w, sy: 110, tint, alpha: alpha * (1 - k), z: AIR_GLOW });
      if (Math.random() < 0.7) this.particles.add({ x: q.actor.x + (Math.random() - 0.5) * 1.6, y: q.actor.y + (Math.random() - 0.5), z: 0.1, vz: 4 + Math.random() * 3, tint: 0xfff2b8, tint2: 0xffa83a, glow: true, life: 0.8 });
    }
  }

  private readonly clouds: { x: number; y: number; r: number; vx: number; vy: number; age: number; life: number; pic: number; turn: number }[] = [];
  private billow: Texture[] | null = null;
  private get billows(): Texture[] {
    return (this.billow ??= [1, 2, 3, 4].map((n) => single(billow(n))));
  }
  /** Great clouds of dust: they roll, grow, and take their time to settle. */
  private drawClouds(dt: number): void {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]!;
      if ((c.age += dt) > c.life) {
        this.clouds.splice(i, 1);
        continue;
      }
      const k = c.age / c.life;
      c.x += c.vx * dt * (1 - k * 0.6);
      c.y += c.vy * dt * (1 - k * 0.6);
      const p = toPicture(c.x, c.y, c.r * (0.4 + k * 0.5));
      if (!this.stage.sees(p.x, p.y, c.r * PPM * 2)) continue;
      const size = ((c.r * PPM) / 38) * (0.6 + k * 0.75);
      const alpha = Math.min(1, c.age * 6) * Math.min(1, (1 - k) * 1.7);
      this.above.draw(this.billows[c.pic % this.billows.length]!, p.x, p.y, { sx: c.turn > 3 ? size : -size, sy: size * 0.86, turn: Math.sin(c.turn) * 0.3 + k * 0.25, tint: c.pic % 2 ? 0xcfc6c4 : 0xb4aaa8, alpha: alpha * 0.92 });
    }
  }
  /** Those who stand around and wait: hundreds of them, without a thought of their own. */
  private readonly crowd: { x: number; y: number; kind: string; seed: number; flip: number }[] = [];
  private drawHorde(world: World): void {
    const q = world.horde;
    if (!q) return void (this.crowd.length = 0);
    if (this.crowd.length !== q.n) {
      this.crowd.length = 0;
      const kinds = ['hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'imp', 'burning_legion', 'burning_legion', 'imp', 'pit_brute'].filter((k) => this.figures[k]);
      for (let i = 0; this.crowd.length < q.n && i < q.n * 12; i++) {
        const a = q.south ? Math.random() * Math.PI * 1.24 - Math.PI * 0.12 : Math.random() * Math.PI * 2;
        const far = q.from + (q.to - q.from) * Math.random() ** 0.8;
        const [x, y] = [q.x + Math.cos(a) * far * 1.25, q.y + Math.sin(a) * far];
        if (world.map.blocks(x, y)) continue;
        const near = far < q.from + 1.6;
        this.crowd.push({ x, y, kind: near && i % 9 ? kinds[i % 5]! : kinds[i % kinds.length]!, seed: Math.random() * 9, flip: x > q.x ? -1 : 1 });
      }
      while (this.crowd.length < q.n) this.crowd.push({ x: -99, y: -99, kind: 'imp', seed: 0, flip: 1 });
    }
    for (const c of this.crowd) {
      const p = toPicture(c.x, c.y);
      if (!this.stage.sees(p.x, p.y, 40)) continue;
      const f = this.figures[c.kind];
      if (!f) continue;
      const wide = Math.abs(c.x - q.x) > Math.abs(c.y - q.y) * 1.1;
      // Every now and then one of them shakes its weapon
      const rage = Math.sin(this.time * 0.8 + c.seed * 7) > 0.93;
      const frame = f.at(rage ? 'attack' : 'idle', wide ? SIDE : UP, this.time * (rage ? 0.7 : 0.9) + c.seed);
      const o = { ax: f.def.ox / f.def.w, ay: f.def.oy / f.def.h, sx: wide ? c.flip : 1, sy: 1 };
      const y = p.y + Math.sin(this.time * 3 + c.seed * 5) * 0.7;
      this.sorted.draw(frame.body, Math.round(p.x), Math.round(y), { ...o, z: p.y, tint: 0xb0a0a8 });
      if (frame.glow && settings.quality !== 'low') this.glow.draw(frame.glow, Math.round(p.x), Math.round(y), { ...o, alpha: 0.7, z: p.y + 0.1 });
    }
  }
  /** Somebody has no picture yet. They are seen as soon as it is there; nobody has to stop for that. */
  missing: (id: string) => void = () => undefined;
  /** How much the hero is lost behind a wall, from 0 to 1. */
  private lost = 0;
  private drawActor(world: World, a: Actor, hero: Hero | null, alpha: number): void {
    // Companions put their weapons away as well
    const f = (world.peace && this.figures[`${a.figure}_calm`]) || this.figures[a.figure];
    if (!f) return this.missing(a.figure);
    const x = a.px + (a.x - a.px) * alpha;
    const y = a.py + (a.y - a.py) * alpha;
    const p = toPicture(x, y, a.z);
    const seen = a.team === 'demon' && a.alive && this.hero!.powers.on('wildsight');
    if (!this.stage.sees(p.x, p.y, f.def.w)) {
      if (seen) this.magic.pointer(a);
      return;
    }
    const facing = a.angle + (hero?.spin ?? 0);
    const c = Math.cos(facing);
    const s = Math.sin(facing) * SQUASH;
    const side: Side = Math.abs(c) > Math.abs(s) * 0.95 ? SIDE : s > 0 ? DOWN : UP;
    const flip = side === SIDE && c < 0 ? -1 : 1;
    const seconds = a.clipT < 0 ? 1000 + a.clipT : a.clipT;
    const frame = f.at(a.clip, side, seconds);
    const X = Math.round(p.x);
    const Y = Math.round(p.y);
    const fade = a.hidden ? 0.45 + 0.08 * Math.sin(this.time * 6) : (a.team === 'demon' || a.team === 'wild') && a.dead > 4.5 ? Math.max(0, 1 - (a.dead - 4.5) / 1.4) : 1;
    const z = (a.riding || a.aloft ? toPicture(x, y).y : this.scenery.depth(x, y, a.z)) + (a.alive ? 0 : -6);
    // The body leans into its way, and gives way under a blow. This costs nothing: it is the same picture, a little bent
    const lean = a.alive && !a.riding && !a.boss ? Math.max(-0.085, Math.min(0.085, a.wx * 0.016 + a.kx * 0.02)) : 0;
    a.sway += (lean - a.sway) * 0.16;
    const hit = a.flash > 0 && a.alive && !a.boss ? a.flash / 0.14 : 0;
    const o = { ax: f.def.ox / f.def.w, ay: f.def.oy / f.def.h, sx: flip * (1 + hit * 0.07), sy: 1 - hit * 0.07, skew: Math.abs(a.sway) > 0.006 ? -a.sway * flip : 0, alpha: fade };
    const ground = Math.round(toPicture(x, y, world.map.uneven && !a.riding ? world.map.rise(x, y, a.z) : 0).y);
    const wide = a.length > 0 && side === SIDE ? a.r + a.length * 0.42 : a.r * 1.15;
    // In a great battle small lights and shadows are only drawn close to the hero
    const close = !this.many || !!hero || a.keeps || a.r > 0.7 || Math.hypot(a.x - this.hero!.x, a.y - this.hero!.y) < (this.lean ? 2.5 : 5.5);
    if (close) this.shadows.draw(this.art.shadow, X, ground, { sx: (wide * 2 * PPM) / 32, sy: (a.r * 2.2 * PPM * SQUASH) / 24, alpha: fade });
    // Outdoors the sun throws a long one as well
    // In a big crowd nobody misses the small lights and long shadows, and the phone breathes easier
    const crowd = settings.quality !== 'high' && world.actors.length > 32 && a.team === 'demon' && !a.boss;
    const long = settings.quality === 'low' || crowd ? 0 : this.sky.shadow * fade;
    if (long > 0.05) this.shadows.draw(this.art.shadow, X + a.r * 30, ground + a.r * 7, { sx: a.r * 3.4 + a.length * 0.5, sy: a.r * 0.85, turn: 0.22, alpha: long });
    const tint = a.hidden ? 0xb8a0ff : a.on.has('chilled') ? 0x9fd0ff : a.on.has('poisoned') ? 0xb4ee9a : a.on.has('feared') ? 0xd8c0ff : a.eyes ? 0x050308 : 0xffffff;
    this.sorted.draw(frame.body, X, Y, { ...o, z: a.aloft ? AIR_GLOW - 10 : z, tint });
    if (seen) this.magic.sight(a, frame.body, X, Y, o);
    // You can always find yourself, even when nobody else can
    if (a.hidden) this.glow.draw(frame.body, X, Y, { ...o, tint: 0x9a7aff, alpha: 0.75, z: AIR_GLOW });
    // A dark shape hides the glow of whatever stands behind this body.
    // Only big ones need it: on small ones nobody sees the difference, and a crowd of them is slow.
    if (a.r > 0.7) this.shades.draw(frame.body, X, Y, { ...o, tint: 0, z });
    if (frame.glow && close && !a.eyes) this.glow.draw(frame.glow, X, Y, { ...o, alpha: fade * (a.alive ? 0.85 : 0.4), z: z + 0.1 });
    if (a.eyes) {
      // They blink, but never all at once
      const shut = (this.time * 0.37 + a.id * 0.31) % 1 > 0.94;
      const lean = Math.cos(a.angle) * 1.6;
      if (!shut) for (const d of [-2.1, 2.1]) {
        this.glow.draw(this.art.dot, X + d + lean, Y - 27, { sx: 1.5, sy: 1.1, tint: 0xff5a1e, alpha: 0.5, z: 9e4 });
        this.glow.draw(this.art.dot, X + d + lean, Y - 27, { sx: 0.62, sy: 0.55, tint: 0xffe27a, alpha: 1, z: 9e4 });
      }
    }
    if (a.flash > 0 && a.boss && a.r > 1.46) this.glow.draw(frame.body, X, Y, { ...o, tint: 0xff90a0, alpha: 0.3, z: z + 0.1 });
    else if (a.flash > 0 && !(this.film && a.team !== 'demon')) {
      const pale = a.team === 'hero' ? [0xffb6c4, 0xff90a0] as const : [0xffffff, 0xfff0e4] as const;
      this.glow.draw(frame.body, X, Y, { ...o, tint: pale[0], alpha: 1, z: z + 0.1 });
      this.glow.draw(frame.body, X, Y, { ...o, tint: pale[1], alpha: 0.9, z: z + 0.1 });
    } else if (a.flush > 0) this.glow.draw(frame.body, X, Y, { ...o, tint: 0xff1a3a, alpha: a.flush * (0.75 + 0.25 * Math.sin(this.time * 30)), z: z + 0.1 });
    if (a.ward) {
      // Nothing gets through: a cold shell around the body
      this.glow.draw(frame.body, X, Y, { ...o, tint: 0x9a94d8, alpha: 0.4 + 0.15 * Math.sin(this.time * 4), z: z + 0.1 });
      for (let i = 0; i < 14; i++) {
        const q = (i / 14) * TAU + this.time * 0.9;
        const s2 = toPicture(x + Math.cos(q) * (a.r + a.length * 0.62), y + Math.sin(q) * (a.r + a.length * 0.62), 0.15 + 0.12 * Math.sin(this.time * 3 + i * 2));
        this.glow.draw(this.art.spark, s2.x, s2.y, { sx: i % 2 ? 0.8 : 1.3, tint: 0xc8c2ff, alpha: 0.85, z: s2.y });
      }
    }
    if (a.stunned > 0) {
      for (let i = 0; i < 4; i++) {
        const q = (i / 4) * TAU + this.time * 5;
        this.above.draw(this.art.spark, X + Math.cos(q) * (a.boss ? 24 : 9), Y - (a.boss ? 88 : 36) + Math.sin(q) * (a.boss ? 8 : 3), { sx: a.boss ? 1.4 : 0.9, tint: 0xffe08a });
      }
    }
    // Up on a wall, or on somebody's shoulders, the light goes along
    const up = a.riding ? 0 : a.z;
    if (a.data && a.alive && !crowd && !world.torch && (a.boss || settings.quality !== 'low')) this.scenery.drawLight({ x, y, z: 0.6 + up, r: a.boss ? 7 : 2, colour: 0xff7040, power: a.boss ? 0.62 : 0.3, flicker: 0.5 }, this.time, this.lights);
    // Friends carry a little light, so they are never lost among the demons
    if (!hero && a.team !== 'demon' && a.team !== 'wild' && a.alive && (a.keeps || !this.many)) this.scenery.drawLight({ x, y, z: 0.6 + up, r: 3.2, colour: 0xd8e4ff, power: 0.62, flicker: 0 }, this.time, this.lights);
    if (a.alive && !a.riding && (hero || (a.r > 0.7 && !this.many) || (a.keeps && !this.many))) this.tread(a, seconds, f, x, y, hero ? 1 : a.r > 0.7 ? 1.3 : 0.4);
    if (hero && a.alive) {
      if (hero.load === 'arrows') for (const d of [-3, 0, 3]) this.above.draw(this.art.arrow, X + d, Y - 26 - Math.abs(d), { turn: -1.25 + d * 0.06 });
      // When something huge stands in front of you, your outline still shows through.
      const hidden = this.big.some((b) => b.z > z && Math.abs(b.x - X) < b.w && Y - 12 > b.y - b.h && Y - 12 < b.y);
      if (hidden) this.above.draw(frame.body, X, Y, { ...o, tint: 0x4fe0c8, alpha: 0.55 });
      // Behind a wall nobody can be seen. A small arrow says where to look
      this.lost += ((!this.film && this.scenery.walled(x, y, a.z) ? 1 : 0) - this.lost) * 0.12;
      if (this.lost > 0.04) {
        const bob = Math.sin(this.time * 4) * 2;
        for (const [d, k] of [[-4.6, 1], [4.6, -1]] as const) for (const [grow, tint] of [[1.5, 0x0c1a20], [1, 0x4fe0c8]] as const) this.above.draw(this.art.dot, X + d, Y - 50 + bob, { sx: 2.6 * grow, sy: 0.75 * grow, turn: k * 0.78, tint, alpha: this.lost * 0.95 });
      }
      if (world.lanternLeft > 0) {
        // A small sun that goes round the shoulder
        const k = Math.min(1, world.lanternLeft / 3);
        const [lx, ly] = [X + Math.cos(this.time * 1.7) * 15, Y - 34 + Math.sin(this.time * 2.3) * 3];
        this.glow.draw(this.art.light, lx, ly, { sx: 0.3, tint: 0xffe0a0, alpha: k, z: AIR_GLOW });
        this.glow.draw(this.art.dot, lx, ly, { sx: 2.2, tint: 0xfff4d0, alpha: k, z: AIR_GLOW });
        this.scenery.drawLight({ x, y, z: 1.6 + up, r: 11, colour: 0xffd890, power: k, flicker: 0.1 }, this.time, this.lights);
      }
      this.scenery.drawLight(world.torch ? { x, y, z: 1.1 + up, r: world.torch.r, colour: 0xffb060, power: 1, flicker: 1 } : { x, y, z: 0.6 + up, r: 4.6, colour: 0xb8c4ff, power: 0.42, flicker: 0 }, this.time, this.lights);
      if (!hero.isRolling && !hero.hidden && !hero.unarmed && a.clip !== 'song' && a.clip !== 'death') this.drawWeapon(hero, X, Y, z);
      if ((a.clip === 'walk' || a.clip === 'run' || a.clip === 'guardwalk') && this.time - this.step > 0.26) {
        this.step = this.time;
        this.particles.burst(2, x, y, 0.05, 0.6, { ...DUST, life: 0.4, alpha: 0.35 });
      }
    }
    const tall = a.data?.length || a.length > 0 ? (a.boss ? 88 : 24) : (this.gripUp / 13) * (hero ? 32 : 0) || a.r * 62 + 6;
    if (a.alive && (hero || a.on.size || a.shell || a.inspired)) this.magic.around(world, a, X, Y, tall, z);
    // A small health bar appears once someone is hurt
    if (!hero && a.alive && !a.boss && !a.aloft && !this.film && a.team !== 'folk' && (a.team !== 'wild' || a.hp > 0) && a.hp < a.maxHp && (!this.many || a.keeps || (a.team === 'demon' && Math.hypot(a.x - this.hero!.x, a.y - this.hero!.y) < 5))) {
      const w = 16;
      const top = Y - Math.round(a.length > 0 ? 24 : a.r * 62 + 12);
      this.labels.draw(this.art.dot, X, top, { sx: (w + 2) / 2, sy: 2, tint: 0x12081c });
      this.labels.draw(this.art.dot, X - w / 2, top, { ax: 0, sx: (w * a.hp) / a.maxHp / 2, sy: 1, tint: a.team === 'demon' ? 0xf0314f : 0x6fe07a });
    }
    if (a.bark) {
      // A boss at the top of the screen still speaks below her own health bar
      const words = speech(a.bark.text);
      const top = this.stage.cam.y - this.stage.viewH / 2 + Math.max(30, this.stage.viewH * 0.14) + words.height;
      this.labels.draw(words, X, Math.round(Math.max(a.boss || world.torch ? top : top - 24, Y - (a.boss && !a.length ? f.def.oy * 0.8 : a.r * 60) - 20)), { ay: 1, alpha: Math.min(1, a.bark.left * 4) });
    }
  }

  /** The weapon in the hero's hand, in the colours of what they wear. Drawn once, the first time it is needed. */
  private inHand(h: Hero): WeaponArt {
    const id = h.worn.weapon ? `${h.worn.weapon}/${h.weapon.picture}` : h.weapon.picture;
    let art = this.weapons[id];
    if (!art) {
      const p = weaponPicture(h.weapon.picture, 17, h.worn.weapon ? (gear.get(h.worn.weapon) as GearData).colour : undefined);
      const glow = glowOf(p);
      this.weapons[id] = art = { picture: single(p), glow: glow ? single(glow) : null, ax: p.ox / p.w, ay: p.oy / p.h };
    }
    return art;
  }
  /** Small weapons hang at the belt, long ones across the back. On the way there they follow a short arc. */
  private drawSheathed(h: Hero, art: WeaponArt, X: number, Y: number, z: number): void {
    const up0 = this.gripUp;
    const c = Math.cos(h.angle);
    const n = Math.sin(h.angle) * SQUASH;
    const side = Math.abs(c) > Math.abs(n) * 0.95;
    const way = c < 0 ? -1 : 1;
    const up = !side && n < 0;
    const id = h.weapon.id;
    const long = ['greatsword', 'axe', 'staff', 'bow', 'spear'].includes(id) || h.weapon.kind !== 'melee';
    // Where it rests: the place of the grip, the way it points, and whether the body hides it
    const rest = long
      ? id === 'bow'
        ? { x: side ? -4 * way : 0, y: -up0 - 1, a: side ? (way > 0 ? Math.PI : 0) : up ? -0.6 : Math.PI + 0.6, back: !up }
        : h.weapon.family === 'staff'
          ? { x: side ? -4 * way : up ? -2 : 2, y: -up0 + 2, a: -Math.PI / 2 - (side ? way * 0.22 : up ? 0.42 : -0.42), back: !up }
          : { x: side ? -3 * way : up ? -6 : 6, y: -up0 - 8, a: side ? Math.PI / 2 + way * 0.3 : Math.PI / 2 + (up ? -0.6 : 0.6), back: !up }
      : { x: side ? -way : up ? -5 : 5, y: -up0 + 6, a: Math.PI / 2 + (side ? way * 0.75 : up ? 0.35 : -0.35), back: up };
    const k = h.sheath * h.sheath * (3 - 2 * h.sheath);
    const from = pictureAngle(h.angle) - way * 0.84;
    const arc = Math.sin(k * Math.PI);
    const turn = from + turnTo(from, rest.a) * k;
    const x = X + Math.round(Math.cos(from) * 5 * (1 - k) + rest.x * k);
    const y = Y + Math.round((-up0 + Math.sin(from) * 4) * (1 - k) + rest.y * k - arc * 7);
    const o = { ax: art.ax, ay: art.ay, sx: 1, sy: Math.cos(turn) < 0 ? -1 : 1, turn, z: z + (k > 0.55 && rest.back ? -0.5 : 0.5) };
    this.sorted.draw(art.picture, x, y, o);
    if (id === 'twin' || id === 'daggers') this.sorted.draw(art.picture, x - (side ? 3 * way : rest.x * 2 * k), y, { ...o, turn: side ? turn : Math.PI - turn, sy: -o.sy });
    if (h.sheath < 1 && h.sheath > 0.4 && Math.random() < 0.25) this.glow.draw(this.art.spark, x, y, { sx: 0.7, tint: 0xe6ecff, z: z + 1 });
  }

  private drawWeapon(h: Hero, X: number, Y: number, z: number): void {
    // A better weapon keeps the shape the hero fights with, in new colours
    const art = this.inHand(h);
    if (h.sheath > 0) return this.drawSheathed(h, art, X, Y, z);
    const up0 = this.gripUp;
    let a = pictureAngle(h.angle);
    const up = Math.sin(a) < -0.45;
    let out = 5;
    if (h.weapon.kind === 'melee') {
      // The blade rests to one side, then sweeps across in front.
      const k = 1 - h.swing;
      const sweep = h.swing > 0 ? 1 - (1 - k) ** 3 : 1;
      a += h.blocking ? 1.2 : h.swingDir * (-1.35 + 2.4 * sweep) * (h.swing > 0 ? 1 : 0.62);
      out = h.swing > 0 ? 8 : 5;
    } else if (h.weapon.kind === 'fire') {
      // The staff stands upright in the hand, then dips toward whoever is about to burn
      const lean = Math.cos(a) < 0 ? -1 : 1;
      const point = h.steady > 0;
      const rest = -Math.PI / 2 + lean * 0.32;
      a = point ? rest + turnTo(rest, a) * 0.72 : h.swing > 0 ? rest + turnTo(rest, a) * 0.72 * Math.sin(Math.min(1, h.swing * 1.4) * Math.PI * 0.5) : rest + Math.sin(this.time * 2) * 0.03;
      const X2 = X + lean * 7;
      this.sorted.draw(art.picture, X2, Y - up0 + 1, { ax: art.ax, ay: art.ay, sx: 1, sy: lean, turn: a, z: z + (up ? -0.5 : 0.5) });
      const tip = h.weapon.id === 'wand' ? 8.5 : 15.5;
      const fx = X2 + Math.cos(a) * tip;
      const fy = Y - up0 + 1 + Math.sin(a) * tip;
      if (art.glow) this.glow.draw(art.glow, X2, Y - up0 + 1, { ax: art.ax, ay: art.ay, sx: 1, sy: lean, turn: a, z: z + 0.6 });
      const own = h.spell;
      if (own && own.element !== 'fire') {
        // Anything but fire: a bead of light in the colours of the spell
        const [hot, mid] = ELEMENTS[own.element === 'wild' ? (['fire', 'cold', 'magic', 'holy'] as const)[Math.floor(this.time * 6) % 4]! : own.element];
        const s = (h.swing > 0 || h.steady > 0 ? 1.7 : 1) * (1 + 0.12 * Math.sin(this.time * 9));
        this.sorted.draw(this.art.spark, fx, fy, { sx: s, tint: mid, z: z + (up ? -0.4 : 0.6) });
        this.glow.draw(this.art.light, fx, fy, { sx: 0.2 * s, tint: mid, alpha: 0.8, z: z + 0.7 });
        this.glow.draw(this.art.spark, fx, fy, { sx: s, tint: hot, z: z + 0.8 });
        this.scenery.drawLight({ x: h.x + lean * 0.4, y: h.y, z: 1.6, r: 6, colour: mid, power: 0.75, flicker: 0.3 }, this.time, this.lights);
        if (Math.random() < 0.12) this.particles.add({ x: fx / PPM, y: h.y, z: (h.y * PPM * SQUASH - fy) / PPM, vx: (Math.random() - 0.5) * 0.7, vz: 0.7, tint: hot, tint2: mid, glow: true, life: 0.7 });
        return;
      }
      const size = h.swing > 0 ? 'medium' : 'small';
      const flame = this.art.flames[size][Math.floor(this.time * 12) % 8]!;
      const f = { ay: 0.86, z: z + (up ? -0.4 : 0.6), sx: size === 'small' ? 1.15 : 0.85, sy: size === 'small' ? 1.35 : 0.85 };
      this.sorted.draw(flame, Math.round(fx), Math.round(fy), f);
      this.glow.draw(flame, Math.round(fx), Math.round(fy), { ...f, alpha: 0.85 });
      this.scenery.drawLight({ x: h.x + lean * 0.4, y: h.y, z: 1.6, r: 6.5, colour: 0xff9a4a, power: 0.8, flicker: 0.8 }, this.time, this.lights);
      if (Math.random() < 0.16) this.particles.add({ ...EMBERS, x: fx / PPM, y: h.y, z: (h.y * PPM * SQUASH - fy) / PPM, vx: (Math.random() - 0.5) * 0.8, vz: 1.2, life: 0.8 });
      return;
    } else if (h.swing > 0) out = 5 - Math.round(h.swing * 3);
    const flip = Math.cos(a) < 0 ? -1 : 1;
    const wx = X + Math.round(Math.cos(a) * out);
    const wy = Y - up0 + Math.round(Math.sin(a) * out * 0.8);
    const o = { ax: art.ax, ay: art.ay, sx: 1, sy: flip, turn: a, z: z + (up ? -0.5 : 0.5) };
    this.sorted.draw(art.picture, wx, wy, o);
    if (art.glow) this.glow.draw(art.glow, wx, wy, o);
    if (h.weapon.id === 'twin' || h.weapon.id === 'daggers') {
      // The other hand answers a moment later
      const b = pictureAngle(h.angle) + (h.swing > 0 ? -h.swingDir * (1.15 - 1.9 * Math.min(1, (1 - h.swing) * 1.3)) : -h.swingDir * 0.95);
      const d = Math.cos(b) < 0 ? -1 : 1;
      this.sorted.draw(art.picture, X + Math.round(Math.cos(b) * out), Y - up0 + 1 + Math.round(Math.sin(b) * out * 0.8), { ...o, sy: d, turn: b });
    }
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
      const p = toFloor(a.px + (a.x - a.px) * alpha, a.py + (a.y - a.py) * alpha, 0.75);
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
      const p = toFloor(x, y, 0.75);
      const turn = pictureAngle(Math.atan2(s.vy, s.vx));
      if (s.kind === 'fire') {
        const ball = this.art.fireball[Math.floor(this.time * 16 + s.x) % 4]!;
        const size = s.big ? 1.7 : 1;
        this.above.draw(ball, p.x, p.y, { ax: 0.73, turn, sx: size });
        this.glow.draw(ball, p.x, p.y, { ax: 0.73, turn, sx: size, z: AIR_GLOW });
        this.glow.draw(this.art.light, p.x, p.y, { sx: 0.42 * size, tint: 0xff7a24, alpha: 0.5, z: AIR_GLOW });
        this.scenery.drawLight({ x, y, z: 0.7, r: s.big ? 6 : 4.2, colour: 0xff8a3a, power: 0.95, flicker: 0.6 }, this.time, this.lights);
        for (let i = 0; i < (s.big ? 3 : 1); i++) this.particles.add({ ...EMBERS, x: x - s.vx * 0.03, y: y - s.vy * 0.03, z: 0.75, vx: s.vx * 0.12 + (Math.random() - 0.5) * 1.6, vy: s.vy * 0.12 + (Math.random() - 0.5) * 1.6, vz: 0.6 + Math.random(), life: 0.5 });
      } else if (s.kind === 'feather') {
        // Black, with one cold edge, so that it can be seen in the dark as well
        this.above.draw(this.art.arrow, p.x, p.y, { turn, sx: 1.15, sy: 1.9, tint: 0x2a2638 });
        this.glow.draw(this.art.arrow, p.x, p.y - 1, { turn, sx: 1.1, tint: 0xb49cff, alpha: 0.8, z: AIR_GLOW });
        this.glow.draw(this.art.light, p.x, p.y, { sx: 0.16, tint: 0x9a6cff, alpha: 0.5, z: AIR_GLOW });
      } else if (s.kind === 'note') {
        const tint = Math.round(s.x + s.y) % 2 ? 0xffb8cc : 0xffeeb4;
        const q = toFloor(x, y, 0.75 + 0.12 * Math.sin(this.time * 8 + s.vx));
        this.above.draw(this.art.note, Math.round(q.x), Math.round(q.y), { sx: 1.7, tint });
        this.glow.draw(this.art.light, q.x, q.y, { sx: 0.26, tint, alpha: 0.75, z: AIR_GLOW });
        this.scenery.drawLight({ x, y, z: 0.6, r: 2.2, colour: tint, power: 0.5, flicker: 0 }, this.time, this.lights);
      } else if (s.kind === 'bolt') {
        const [hot, mid, deep] = ELEMENTS[s.element];
        const size = s.big ? 1.7 : 1.15;
        this.above.draw(this.art.bolt, p.x, p.y, { turn, sx: size, tint: mid, alpha: 0.8 });
        this.glow.draw(this.art.bolt, p.x, p.y, { turn, sx: size, tint: mid, z: AIR_GLOW });
        this.glow.draw(this.art.bolt, p.x, p.y, { turn, sx: size * 0.6, tint: hot, z: AIR_GLOW });
        this.glow.draw(this.art.light, p.x, p.y, { sx: 0.3 * size, tint: mid, alpha: 0.5, z: AIR_GLOW });
        this.scenery.drawLight({ x, y, z: 0.7, r: 3.4 * size, colour: mid, power: 0.75, flicker: 0 }, this.time, this.lights);
        this.particles.add({ x, y, z: 0.75, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8, tint: hot, tint2: deep, glow: true, life: s.big ? 0.5 : 0.35 });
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
    const trail = Math.random() < 0.3 ? this.scenery.someTrail() : null;
    if (trail) this.particles.add({ x: trail.x + (Math.random() - 0.5) * 0.5, y: trail.y, z: trail.z, picture: this.art.smoke[Math.floor(Math.random() * this.art.smoke.length)]!, tint: 0x9a94a4, tint2: 0xc8c8d8, vx: wind.way * wind.power * 1.3, vz: 1.2, life: 4, size: 0.6, grow: 0.8, alpha: 0.45 });
    if (this.scenery.theme.ash) {
      const k = 1 / (PPM * SQUASH);
      const spot = (): { x: number; y: number } => ({ x: (this.cam.x + (Math.random() - 0.5) * this.stage.viewW * 1.1) / PPM, y: (this.cam.y + (Math.random() - 0.5) * this.stage.viewH) * k });
      if (settings.quality !== 'low' && !this.lean) for (let i = 0; i < 3; i++) {
        const f = this.scenery.someFire();
        if (f) this.particles.add({ x: f.x + (Math.random() - 0.5), y: f.y, z: f.z + 1.6, picture: this.art.smoke[Math.floor(Math.random() * this.art.smoke.length)]!, tint: 0x54464e, tint2: 0x2a2228, vx: wind.way * wind.power * (1 + Math.random() * 1.2), vz: 1.3 + Math.random(), life: 3.4, size: 1.1, grow: 1.1, alpha: 0.4 });
      }
      if (Math.random() < 0.34) this.particles.add({ ...spot(), z: 3 + Math.random() * 3, vx: wind.way * wind.power * (1 + Math.random()), vz: -0.55, life: 6, tint: Math.random() < 0.5 ? 0xb8acb0 : 0x786c74, tint2: 0x5a5058, alpha: 0.7 });
      if (Math.random() < 0.3) this.particles.add({ ...EMBERS, ...spot(), z: 0.4 + Math.random() * 2, vx: wind.way * wind.power * (1 + Math.random() * 1.6), vz: 0.7 + Math.random(), life: 3 });
    }
    if (this.sky.shadow > 0.35 && !this.scenery.theme.ash && settings.quality !== 'low' && Math.random() < 0.3 * this.sky.shadow) {
      // Pollen and dust in the shafts of light
      const k = 1 / (PPM * SQUASH);
      this.particles.add({ x: (this.cam.x + (Math.random() - 0.5) * this.stage.viewW) / PPM, y: (this.cam.y + (Math.random() - 0.5) * this.stage.viewH) * k, z: 0.4 + Math.random() * 2.4, vx: wind.way * wind.power * 0.5 + (Math.random() - 0.5) * 0.2, vy: (Math.random() - 0.5) * 0.15, vz: (Math.random() - 0.4) * 0.16, life: 5, tint: 0xfff0c0, tint2: 0xe8c878, glow: true, alpha: 0.55, size: Math.random() < 0.3 ? 1 : 0.6 });
    }
    const leaves = this.scenery.theme.leaves;
    if (leaves && Math.random() < 0.3) {
      // Leaves and petals let go of the trees and drift across the view
      const k = 1 / (PPM * SQUASH);
      this.particles.add({
        x: (this.cam.x + (Math.random() - 0.4) * this.stage.viewW) / PPM, y: (this.cam.y + (Math.random() - 0.2) * this.stage.viewH) * k, z: 3 + Math.random() * 2, vx: wind.way * (0.3 + wind.power * (1.4 + Math.random())), vz: -0.5, drag: 0, life: 5.5, size: 1, tint: leaves[Math.floor(Math.random() * leaves.length)]!,
      });
    }
    for (const l of this.scenery.lights) {
      if (Math.random() > 0.012) continue;
      const p = toPicture(l.x, l.y);
      if (!this.stage.sees(p.x, p.y, 30)) continue;
      this.particles.add({ ...EMBERS, x: l.x + (Math.random() - 0.5) * 1.6, y: l.y + (Math.random() - 0.5), z: l.z, vx: (Math.random() - 0.5) * 0.8, vz: 0.9 + Math.random(), life: 2.2 });
    }
  }

  private veil = 0;
  /** How hard it rains right now, also for the ears. */
  rain = 0;
  private readonly rainfall = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), v: 0.8 + Math.random() * 0.5, near: Math.random() > 0.7 }));
  /** Thin slanted lines that fall past the camera, and small rings where they land. */
  private drawRain(world: World, dt: number): void {
    this.rain = Math.max(world.veil * 1.3, rainOf(world.map.data.id, world.map.data.open === true));
    if (!this.rain || settings.quality === 'low') return;
    const { cam, viewW, viewH } = this.stage;
    const [w, h] = [viewW + 60, viewH + 40];
    const slant = 0.16 + wind.way * wind.power * 0.2;
    const n = Math.min(this.rainfall.length, Math.round(this.rainfall.length * this.rain * (this.lean ? 0.4 : 1)));
    for (let i = 0; i < n; i++) {
      const d = this.rainfall[i]!;
      d.y += dt * d.v * 2.5;
      d.x += dt * d.v * slant * 1.6;
      if (d.y > 1) {
        d.y -= 1;
        // Every other one hits something the camera can see
        if (i % 2) this.particles.add({ x: (cam.x + (Math.random() - 0.5) * viewW) / PPM, y: (cam.y + (Math.random() - 0.5) * viewH) / PPM / SQUASH, z: 0, vz: 0.9, fall: 9, tint: 0xb8c8cc, tint2: 0x7c8c92, life: 0.16, size: 0.6, alpha: 0.5 });
      }
      // It belongs to the place, not to the glass: walking goes through it
      const px = ((((d.x * w - cam.x) % w) + w) % w) + cam.x - w / 2;
      const py = ((((d.y * h - cam.y) % h) + h) % h) + cam.y - h / 2;
      this.above.draw(this.art.dot, Math.round(px), Math.round(py), { sx: 0.5, sy: d.near ? 6.5 : 4, turn: -slant, tint: 0xa9bcc2, alpha: d.near ? 0.34 : 0.2 });
    }
  }
  /** Small bright stars: a blow on a shield, or the red one that warns of something no shield can stop. */
  private readonly glints: { x: number; y: number; z: number; age: number; life: number; size: number; tint: number; on?: Actor }[] = [];
  private drawGlints(dt: number): void {
    for (let i = this.glints.length - 1; i >= 0; i--) {
      const g = this.glints[i]!;
      g.age += dt;
      if (g.age > g.life || (g.on && !g.on.alive)) {
        this.glints.splice(i, 1);
        continue;
      }
      const k = g.age / g.life;
      const long = g.size * Math.sin(Math.min(1, k * 1.25 + 0.12) * Math.PI);
      const p = g.on ? toPicture(g.on.x, g.on.y, g.on.z + (g.on.boss ? 3.4 : g.on.r > 0.7 ? 2.5 : 1.9)) : toPicture(g.x, g.y, g.z);
      const [x, y] = [Math.round(p.x), Math.round(p.y)];
      for (const [sx, sy, tint, alpha] of [[long, 1.2, g.tint, 0.9], [1.2, long * 0.8, g.tint, 0.9], [long * 0.5, 0.55, 0xffffff, 1], [0.55, long * 0.42, 0xffffff, 1], [long * 0.22, long * 0.22, g.tint, 0.55]] as const) this.glow.draw(this.art.dot, x, y, { sx: sx / 2, sy: sy / 2, tint, alpha, z: 9.2e4 });
    }
  }
  /** Under old trees something is always in the air: dust in the sun, and at night small lights that come and go. */
  private drawWoods(world: World, dt: number): void {
    const h = world.hero;
    const k = this.scenery.wooded(h.x, h.y);
    if (k <= 0 || this.film) return;
    const night = this.scenery.dark > 0.5;
    const many = (settings.quality === 'low' ? 1.5 : this.lean ? 3 : 7) * k * (night ? 0.8 : 1);
    if (Math.random() > many * dt) return;
    const { cam, viewW, viewH } = this.stage;
    const [x, y] = [(cam.x + (Math.random() - 0.5) * viewW) / PPM, (cam.y + (Math.random() - 0.5) * viewH) / PPM / SQUASH];
    if (night) this.particles.add({ x, y, z: 0.5 + Math.random() * 1.2, vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.5, vz: 0.1, fall: 0, drag: 0.2, tint: 0xd8ff8a, tint2: 0x6ab83a, glow: true, life: 2.6 + Math.random() * 1.6, size: 1 });
    else this.particles.add({ x, y, z: 1 + Math.random() * 2, vx: wind.way * 0.25, vy: 0.05, vz: -0.12, fall: 0, drag: 0.1, tint: 0xfff0b8, tint2: 0xe0d090, glow: true, life: 3.4, size: 0.6, alpha: 0.5 });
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
      const p = toFloor(f.x + f.vx * f.age, f.y, f.z + 1.1 * (1 - (1 - k) ** 2));
      const step = 1 / this.stage.scale;
      const size = Math.max(1, Math.round(f.size * pop * this.stage.scale)) * step;
      if (f.cut) {
        const t = engraved(f.text, f.tone, Math.round(f.cut * this.stage.scale));
        this.labels.draw(t, Math.round(p.x / step) * step, Math.round(p.y / step) * step, { sx: step * pop, alpha: k > 0.7 ? (1 - k) / 0.3 : 1 });
        continue;
      }
      this.labels.draw(words(f.text, f.tone), Math.round(p.x / step) * step, Math.round(p.y / step) * step, { sx: size, alpha: k > 0.7 ? (1 - k) / 0.3 : 1 });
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
        const p = toFloor(a.x + Math.cos(a.angle) * k, a.y + Math.sin(a.angle) * k);
        g.ellipse(p.x, p.y, a.r * PPM, a.r * PPM * SQUASH).stroke({ width: 1, color: c });
      }
    }
    const h = world.hero;
    const p = toFloor(h.x, h.y);
    const q = toFloor(h.x + Math.cos(h.angle) * h.weapon.reach, h.y + Math.sin(h.angle) * h.weapon.reach);
    g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 1, color: 0xffff66 });
  }
}
