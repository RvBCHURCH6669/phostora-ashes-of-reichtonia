import { Graphics, Rectangle, Sprite, Texture, TilingSprite, type Container } from 'pixi.js';
import { glowOf, packAll as packAllNew, single as singleNew } from '../art/atlas';
import { planKey, planOf, type Baked } from '../art/bakery';
import { gateLeaf, STRIP, type Shut } from '../art/cityWalls';
import { truss } from '../art/greatHall';
import { Cull } from './cull';
import type { EffectArt } from '../art/effects';
import type { Figure } from '../art/figures';
import { blueFire, burning, FLAME_ROOM, hanging, narrow, type FlagKind } from '../art/flags';
import { council } from '../art/council';
import { rampart, type RampartPlan } from '../art/rampart';
import { building, type BuildingPicture, type BuildingPlan } from '../art/buildings';
import { farCity } from '../art/city';
import { flying } from '../art/flags';
import { coastland } from '../art/land';
import { BOAT, boatArt, hurtMasts, paintSea, SHIP, shipArt, STROKES, type ShipPicture } from '../art/ship';
import { paintBars, paintFloor, paintLava, paintRune, paintShore, paintSlit, paintWalls, THEMES, TH, TW, type Theme } from '../art/tiles';
import { mix } from '../art/colour';
import { FIGURES } from '../art/defs';
import { hash2 } from '../core/rng';
import { settings } from '../core/settings';
import type { Picture } from '../art/bake';
import { toPicture } from '../core/space';
import { deepAt } from '../world/grow';
import { enterable, type Door } from '../world/home';
import type { GameMap, MapObject } from '../world/map';
import { casement, rug } from '../art/home';
import { bush, crown, mushroom, paintMist, rock, tree, tuft, type Plant } from '../art/wilds';
import { GLOWS } from '../art/rural';
import type { Batch } from './batch';
import { flow, river } from './river';
import { wind } from './wind';
import type { Stage } from './stage';

/** A lamp in the world. `r` is how far it reaches, in metres. */
export interface Light {
  x: number;
  y: number;
  z: number;
  r: number;
  colour: number;
  power: number;
  /** 0 is steady, 1 flickers like a torch. */
  flicker: number;
  /** Somebody lights it in the evening and puts it out in the morning. */
  night?: boolean;
}

const INK = 0x140c18;
const FIRELIGHT = 0xffa466;
const LAVALIGHT = 0xff4a2a;

/** Every picture that was made for the place that is loaded now. They go when it goes: a phone has little room. */
let made: Texture[] = [];
const single: typeof singleNew = (...a) => {
  const t = singleNew(...a);
  made.push(t);
  return t;
};
const packAll: typeof packAllNew = (...a) => {
  const t = packAllNew(...a);
  made.push(...t);
  return t;
};
const pack = packAll;

/** Builds everything that does not move: floor, walls, lava, braziers, statues and their lights. */
interface Oars {
  s: Sprite;
  strokes: Texture[];
  /** Which picture of the stroke, and how hard they pull: 0 is resting. */
  at: number;
  pull: number;
}

export class Scenery {
  readonly theme: Theme;
  readonly lights: Light[] = [];
  private readonly fires: { x: number; y: number; z: number; size: 'small' | 'medium' | 'large'; seed: number }[] = [];
  private readonly standing: { s: Sprite; x: number; y: number; w: number; h: number; tall: boolean; /** The lowest pixel, when that is not where it stands. */ low?: number; /** Taken off the stage by the net, not by hand. */ netted?: boolean }[] = [];
  /** In a large city only what is near the camera is on the stage. */
  private readonly net: Cull | null;
  /** Puts something that never moves on the stage, or into the net. */
  private place(s: Sprite, layer: Container): void {
    if (!this.net) return void layer.addChild(s);
    const [w, h] = [s.texture.orig.width * Math.abs(s.scale.x), s.texture.orig.height * Math.abs(s.scale.y)];
    const [x, y] = [s.position.x - s.anchor.x * w, s.position.y - s.anchor.y * h];
    this.net.add(s, layer, x, y, x + w, y + h);
  }
  dispose(): void {
    this.net?.clear();
    // Only the copy in the graphics memory goes at once. The rest goes when nobody asks for it any more
    for (const source of new Set([...this.mine.map((t) => t.source), ...this.waters])) source.unload();
    this.mine.length = 0;
  }
  private readonly mine: Texture[] = (made = []);
  private readonly waters: { unload(): void }[] = [];
  private mist: TilingSprite | null = null;
  private readonly flags = new Map<FlagKind, Texture>();
  private fleet: ReturnType<typeof shipArt> | null = null;
  private strokes: Texture[] | null = null;
  /** The oars of every ship under way. At the quay they rest in the water. */
  private row(dt: number): void {
    for (const m of this.movers.values()) {
      const o = m.oars;
      if (!o) continue;
      o.pull += ((m.speed > 0.012 ? 1 : 0) - o.pull) * Math.min(1, dt * 1.5);
      const near = Math.round(o.at / STROKES) * STROKES;
      if (o.pull > 0.08) o.at += dt * 5.2 * (0.35 + 0.65 * o.pull);
      else if (Math.abs(near - o.at) > 0.1) o.at += Math.sign(near - o.at) * dt * 4;
      o.s.texture = o.strokes[((Math.floor(o.at) % STROKES) + STROKES) % STROKES]!;
    }
  }
  /** Large things the story can move, such as a ship. */
  readonly movers = new Map<string, { parts: { s: Sprite; x: number; y: number; z: number }[]; sails: [Sprite, Sprite] | null; lights: { l: Light; x: number; y: number }[]; long: number; dx: number; dy: number; speed: number; oars: Oars | null }>();
  move(id: string, dx: number, dy: number): void {
    const m = this.movers.get(id);
    if (!m) return;
    m.speed = Math.hypot(dx - m.dx, dy - m.dy) * 60;
    m.dx = dx;
    m.dy = dy;
    for (const p of m.parts) {
      p.s.position.set(Math.round(p.x + dx * TW), Math.round(p.y + dy * TH));
      p.s.zIndex = p.z + dy * TH;
    }
    for (const q of m.lights) {
      q.l.x = q.x + dx;
      q.l.y = q.y + dy;
    }
  }
  /** Lets the sails down, or rolls them up. */
  sails(id: string, set: boolean): void {
    const m = this.movers.get(id);
    m?.sails?.forEach((mast, k) => {
      const at = m.parts.findIndex((q) => q.s === mast);
      for (const q of m.parts.slice(at, at + 3)) q.s.visible = (k === 1) === set;
    });
  }
  /** A ship or a boat. `x` and `y` are the left end of its waterline. */
  private afloat(o: MapObject): void {
    const big = o.type === 'ship';
    const size = big ? SHIP : BOAT;
    const parts: { s: Sprite; x: number; y: number; z: number }[] = [];
    const [x, y] = [o.x * TW, o.y * TH];
    const put = (p: ShipPicture, z: number): Sprite => {
      const t = single(p);
      const s = new Sprite(t);
      const dark = new Sprite(t);
      dark.tint = 0;
      const hot = new Sprite(single({ w: p.w, h: p.h, px: p.glow! }));
      hot.blendMode = 'add';
      for (const [k, q] of [s, dark, hot].entries()) {
        q.anchor.set(p.ox / p.w, p.oy / p.h);
        parts.push({ s: q, x, y, z: z + (k === 2 ? 0.5 : 0) });
        (k ? this.stage.glow : this.stage.sorted).addChild(q);
      }
      return s;
    };
    const lights: Light[] = [];
    let sails: [Sprite, Sprite] | null = null;
    let row: Oars | null = null;
    if (big) {
      const a = (this.fleet ??= shipArt());
      put(a.body, y - size.wide * TH - 6);
      put(a.rail, y + 1);
      const strokes = (this.strokes ??= a.oars.map((p) => single(p)));
      const s = new Sprite(strokes[0]!);
      s.anchor.set(a.oars[0]!.ox / a.oars[0]!.w, a.oars[0]!.oy / a.oars[0]!.h);
      this.stage.sorted.addChild(s);
      parts.push({ s, x, y, z: y + 1.5 });
      row = { s, strokes, at: 0, pull: 0 };
      const mid = y - (size.wide * TH) / 2;
      sails = [put(a.furled, mid), put(o.hurt ? hurtMasts() : a.set, mid)];
      const set = !!o.set;
      for (const [k, mast] of sails.entries()) {
        // Each mast has its shadow on the glow layer, which has to come and go with it
        const at = parts.findIndex((q) => q.s === mast);
        for (const q of parts.slice(at, at + 3)) q.s.visible = (k === 1) === set;
      }
      lights.push({ x: o.x + 0.3, y: o.y - 1.6, z: 4.4, r: 5, colour: 0xffc070, power: 0.95, flicker: 0.3 }, { x: o.x + 6, y: o.y - 1.4, z: 2, r: 7, colour: 0xd8c0c8, power: 0.55, flicker: 0 }, { x: o.x + 13, y: o.y - 1.4, z: 2, r: 7, colour: 0xd8c0c8, power: 0.55, flicker: 0 }, { x: o.x + 19, y: o.y - 1.4, z: 2, r: 6, colour: 0xd8c0c8, power: 0.5, flicker: 0 });
    } else {
      const a = boatArt();
      put(a.body, y - size.wide * TH - 4);
      put(a.rail, y + 1);
      lights.push({ x: o.x + 2.5, y: o.y - 0.6, z: 0.8, r: 4, colour: 0xffc890, power: 0.7, flicker: 0.2 });
    }
    this.lights.push(...lights);
    this.movers.set(String(o.id), { parts, sails, lights: lights.map((l) => ({ l, x: l.x, y: l.y })), long: size.length, dx: 0, dy: 0, speed: 0, oars: row });
    this.move(String(o.id), 0, 0);
  }
  private readonly trails: { x: number; y: number; z: number }[] = [];
  /** A place that only smokes. */
  someTrail(): { x: number; y: number; z: number } | null {
    // In a large city most chimneys are far away: look for one that can be seen
    for (let n = 0; n < (this.net ? 40 : 1); n++) {
      const t = this.trails[Math.floor(Math.random() * this.trails.length)];
      if (!t) return null;
      const p = toPicture(t.x, t.y, t.z);
      if (!this.net || this.stage.sees(p.x, p.y, 20)) return t;
    }
    return null;
  }
  /** How close the nearest water and the nearest great fire are to a place, from 0 (far) to 1 (right here). For the ears. */
  around(x: number, y: number): { water: number; fire: number } {
    const { map } = this;
    let wet = 15;
    for (let r = 1; r < 15 && wet === 15; r += 1) for (let a = 0; a < 14; a++) {
      const c = map.cell(x + Math.cos(a * 0.449) * r, y + Math.sin(a * 0.449) * r);
      if (c === 'water' || c === 'shallow' || c === 'sea') {
        wet = r;
        break;
      }
    }
    let hot = 14;
    for (const f of this.fires) if (f.size !== 'small') hot = Math.min(hot, Math.hypot(f.x - x, f.y - y));
    return { water: 1 - wet / 15, fire: 1 - hot / 14 };
  }
  /** Some fire that can be seen right now, for the smoke. */
  someFire(): { x: number; y: number; z: number } | null {
    const f = this.fires[Math.floor(Math.random() * this.fires.length)];
    if (!f || f.size === 'small') return null;
    const p = toPicture(f.x, f.y, f.z);
    return this.stage.sees(p.x, p.y, 60) ? f : null;
  }
  /** Sets something on fire for good. */
  burn(x: number, y: number, z: number, size: 'small' | 'medium' | 'large'): void {
    this.fires.push({ x, y, z, size, seed: this.fires.length * 3 });
    this.lights.push({ x, y: y + 0.4, z: z + 0.4, r: size === 'large' ? 6 : 4, colour: 0xff7a3c, power: 0.8, flicker: 0.8 });
  }
  /** Iron bars and gates, by the number of their square. */
  private readonly bars = new Map<number, Sprite>();
  private barArt: Record<'bars' | 'left' | 'right' | 'open' | 'slit' | 'fence', Texture> | null = null;
  private readonly slits: { s: Sprite; light: Light }[] = [];
  /** What the windows show: 0 is a quiet night, 1 is a sky on fire. */
  torn = 0;
  private readonly lava: { base: TilingSprite; glow: TilingSprite; slow: boolean }[] = [];

  constructor(
    private readonly stage: Stage,
    readonly map: GameMap,
    private readonly art: EffectArt,
    props: Record<string, Figure>,
    seed: number,
    /** Pictures that were drawn before the place opened. */
    private readonly baked: Baked | null = null,
  ) {
    this.net = map.data.city || map.data.decor || map.data.grow ? new Cull() : null;
    this.theme = THEMES[map.data.theme] ?? THEMES.dungeon!;
    stage.ambient = this.theme.ambient;
    if (baked) this.unpack(baked);
    if (map.data.grow) this.meadow();
    else if (map.data.city) this.city2();
    else if (baked && map.data.decor) {
      this.pools();
      this.paving();
      this.water();
    }
    else {
      this.floor(seed);
      this.pools();
      this.walls(seed);
    }
    this.iron();
    this.objects(props);
    if (map.data.city?.hurt.pitch) for (const list of [this.lights, this.fires]) list.splice(0, list.length, ...(list as Light[]).filter((l) => !this.black(l.x, l.y)));
    if (!map.data.grow) this.plants();
  }
  /** A ring where nothing shines any more: no lantern, no fire, no window. Only the gate at its end does. */
  private black(x: number, y: number): boolean {
    const { fort, data } = this.map;
    const hurt = data.city?.hurt;
    return !!(hurt?.pitch && fort && hurt.dark?.includes(fort.section(x, y)?.ring.id ?? '') && Math.hypot(x - fort.cx, y - fort.cy - fort.rings[0]!.from) > 8);
  }
  private readonly ready = new Map<string, { p: BuildingPicture; body: Texture; hot: Texture }>();
  private unpack(b: Baked): void {
    const list = [...b.houses];
    const t = packAll(list.flatMap(([, p]) => [p, { w: p.w, h: p.h, px: p.glow! }]));
    list.forEach(([key, p], i) => this.ready.set(key, { p, body: t[i * 2]!, hot: t[i * 2 + 1]! }));
  }
  /** A picture of a house: drawn before, or now if nobody asked for it earlier. */
  private picture(plan: BuildingPlan): { p: BuildingPicture; body: Texture; hot: Texture } {
    const key = planKey(plan);
    let r = this.ready.get(key);
    if (!r) {
      const p = building(plan);
      this.ready.set(key, (r = { p, body: single(p), hot: single({ w: p.w, h: p.h, px: p.glow! }) }));
    }
    return r;
  }
  /** The ground and the walls of Midstad. */
  /** The walls without their battlements, and where they belong in the picture. */
  private readonly bodies: { s: Sprite; z: number }[] = [];
  /** While a fight goes on up there, the walls are the ground: everything stands on them, and nothing behind them. */
  wallTop(on: boolean): void {
    for (const b of this.bodies) b.s.zIndex = on ? b.z - 1e5 : b.z;
    for (const q of this.loose) q.s.visible = !on || !this.behind(q.x, q.y);
    this.stage.raise(on);
  }
  private readonly loose: { s: Sprite; x: number; y: number }[] = [];
  /** Whether a high wall further down the picture stands in front of this spot. */
  private behind(x: number, y: number): boolean {
    if (this.map.rise(x, y, 9) > 0) return false;
    for (let k = 0.5; k < 6; k += 0.5) if (this.map.rise(x, y + k, 9) * TW > k * TH) return true;
    return false;
  }
  private paving(): void {
    const { baked, stage } = this;
    for (const g of baked?.ground ?? []) {
      const s = new Sprite(single({ w: g.w, h: g.h, px: g.px }));
      s.position.set(g.x, g.y);
      s.scale.set(baked!.coarse);
      s.zIndex = 1;
      this.place(s, stage.ground);
    }
  }
  private city2(): void {
    const { baked, stage } = this;
    if (!baked) return;
    this.paving();
    const t = packAll(baked.walls);
    baked.walls.forEach((p, i) => {
      const put = (layer: Container, tint: number): Sprite => {
        const s = new Sprite(t[i]!);
        s.position.set(p.x, p.y);
        s.zIndex = p.z;
        s.tint = tint;
        this.place(s, layer);
        return s;
      };
      const s = put(stage.sorted, 0xffffff);
      if (!p.rail) {
        put(stage.glow, 0);
        this.bodies.push({ s, z: p.z });
        // Remembered by the strip of the picture it stands in, for whoever walks through a gate
        const strip = Math.floor(p.x / STRIP);
        if (p.end !== undefined && p.w === STRIP) this.strips.set(strip, [...(this.strips.get(strip) ?? []), { z: p.z, end: p.end }]);
      }
      // Stone is stone: a wall never turns to glass, whoever stands behind it
    });
    this.water();
  }
  private readonly strips = new Map<number, { z: number; end: number }[]>();
  /** Great walls of other places, with the ground their gate runs through. */
  private readonly passages: { x0: number; x1: number; back: number; front: number }[] = [];
  /**
   * How far back in the picture somebody is. In the passage of a gate the whole wall stands in front of them, and only
   * the open arch shows them. `up` is how high they stand: whoever is on top of the wall is not under it.
   */
  depth(x: number, y: number, up: number): number {
    const own = y * TH;
    if (up > 1) return own;
    for (const g of this.passages) if (x > g.x0 && x < g.x1 && own > g.back && own < g.front) return g.back - 0.5;
    const { fort } = this.map;
    if (!fort || !this.strips.size || fort.gap(x, y, true) > 0.05) return own;
    let z = own;
    for (const e of [-8, 8]) for (const b of this.strips.get(Math.floor((x * TW + e) / STRIP)) ?? []) if (b.z <= own + 2 && b.end >= own - 2) z = Math.min(z, b.z - 0.5);
    return z;
  }
  /** Is the hero hidden by a wall that stands further down the picture? Through an open gate they can be seen. */
  walled(x: number, y: number, up: number): boolean {
    const { fort } = this.map;
    if (!fort || up > 1) return false;
    for (let k = 0.4; k < 6.5; k += 0.4) {
      const high = this.map.rise(x, y + k, 9);
      if (high > 0 && high * TW > k * TH + 24) return fort.gap(x, y + k) < 0.4;
    }
    return false;
  }
  /** Shuts a gate of the city, or opens it. The doors are made when somebody first asks for them. */
  private leaves(id: string, how: Shut): void {
    const c = this.map.data.city;
    const [wall, gate] = id.split(':');
    const w = c?.fort.walls.find((q) => q.id === wall);
    if (!c || !w) return;
    const list: Sprite[] = [];
    for (const g of gate ? [Number(gate)] : w.gates) {
      const p = gateLeaf(c, w, g, how);
      if (!p) continue;
      const wood = single(p);
      for (const layer of [this.stage.sorted, this.stage.glow]) {
        const s = new Sprite(wood);
        s.position.set(p.x, p.y);
        s.zIndex = p.z;
        s.tint = layer === this.stage.glow ? 0 : 0xffffff;
        s.visible = false;
        layer.addChild(s);
        list.push(s);
      }
    }
    this.gates.set(`${id}/${how}`, list);
  }
  /** Light that runs along the river. */
  private readonly glints: { s: Sprite; x: number; y: number; seed: number }[] = [];
  private water(): void {
    const { map } = this;
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      if (map.data.rows[y]![x] !== 'w' || hash2(x, y, 3) > 0.42) continue;
      const s = new Sprite(this.art.dot);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = 0x9ac0f0;
      s.scale.set(1.6, 0.4);
      const at = { x: (x + hash2(x, y, 4)) * TW, y: (y + hash2(x, y, 5)) * TH };
      s.position.set(at.x, at.y);
      this.place(s, this.stage.ground);
      this.glints.push({ s, x: at.x, y: at.y, seed: hash2(x, y, 6) * 9 });
    }
  }
  /** Flags on poles, moving in the wind. */
  private readonly poles: { x: number; y: number; kind: FlagKind; seed: number; /** What they stand in front of. */ z: number }[] = [];
  private pole(x: number, y: number, z: number, kind: FlagKind, seed: number): void {
    if (!this.waving.has(kind)) this.waving.set(kind, pack(Array.from({ length: 6 }, (_, f) => flying(f / 6, kind))));
    this.poles.push({ x, y, z, kind, seed });
  }
  private readonly waving = new Map<FlagKind, Texture[]>();

  private floor(seed: number): void {
    this.spread(single(paintFloor(this.map, this.theme, seed)));
  }

  /** Lays one big picture on the ground. */
  private spread(big: Texture): void {
    // Cut into squares, so parts that are off screen cost nothing.
    const n = 512;
    for (let y = 0; y < big.height; y += n) {
      for (let x = 0; x < big.width; x += n) {
        const s = new Sprite(new Texture({ source: big.source, frame: new Rectangle(x, y, Math.min(n, big.width - x), Math.min(n, big.height - y)) }));
        s.position.set(x, y);
        s.cullable = true;
        this.stage.ground.addChild(s);
      }
    }
  }

  /** Countryside: painted ground, then every tree, bush and tuft as its own standing picture. */
  private meadow(): void {
    this.paving();
    this.rivers();
    this.plants();
    this.gloom();
    if (settings.quality !== 'low') this.haze();
  }
  /** Every piece of water on this map runs by itself. On a weak phone it lies still, and only glitters. */
  private rivers(): void {
    const { baked, stage, map } = this;
    const plan = map.data.grow!;
    const lines = (plan.rivers ?? []).flatMap((r) => r.points.slice(1).map((p, i) => ({ a: r.points[i]!, b: p })));
    for (const g of baked?.ground ?? []) {
      if (!g.wet) continue;
      const k = baked!.coarse;
      // Which way the river goes in this piece. A pond only trembles
      const [mx, my] = [(g.x + (g.w * k) / 2) / TW, (g.y + (g.h * k) / 2) / TH];
      let way = { x: 0.12, y: 0.05 };
      let near = 26;
      for (const l of lines) {
        const d = Math.hypot((l.a[0] + l.b[0]) / 2 - mx, (l.a[1] + l.b[1]) / 2 - my);
        if (d >= near) continue;
        near = d;
        const n = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) || 1;
        way = { x: (l.b[0] - l.a[0]) / n, y: (l.b[1] - l.a[1]) / n };
      }
      const [W, H] = [g.w * k, g.h * k];
      if (settings.quality === 'low') {
        const px = new Uint8ClampedArray(g.wet);
        for (let i = 3; i < px.length; i += 4) px[i] = px[i] ? 255 : 0;
        const s = new Sprite(single({ w: g.w, h: g.h, px }));
        s.position.set(g.x, g.y);
        s.scale.set(k);
        this.net!.add(s, stage.decals, g.x, g.y, g.x + W, g.y + H);
        this.calm(g.x, g.y, W, H);
        continue;
      }
      const flowing = river(g.wet, g.w, g.h, k, g, way);
      this.waters.push(flowing.water);
      this.net!.add(flowing.mesh, stage.decals, g.x, g.y, g.x + W, g.y + H);
      this.running = true;
    }
  }
  private running = false;
  /** Lights on water that does not move. */
  private calm(x0: number, y0: number, w: number, h: number): void {
    const { map } = this;
    for (let y = Math.floor(y0 / TH); y < (y0 + h) / TH; y++) for (let x = Math.floor(x0 / TW); x < (x0 + w) / TW; x++) {
      const c = map.cell(x, y);
      if ((c !== 'water' && c !== 'shallow') || hash2(x, y, 3) > 0.3) continue;
      const s = new Sprite(this.art.dot);
      s.anchor.set(0.5);
      s.tint = 0xc8e4f0;
      s.scale.set(1.8, 0.4);
      const at = { x: (x + hash2(x, y, 4)) * TW, y: (y + hash2(x, y, 5)) * TH };
      s.position.set(at.x, at.y);
      this.net!.add(s, this.stage.shadows, at.x - 6, at.y - 2, at.x + 6, at.y + 2);
      this.glints.push({ s, x: at.x, y: at.y, seed: hash2(x, y, 6) * 9 });
    }
  }
  /** Whatever the wind can bend: how far, where, and when it answers. */
  private readonly bending: { s: Sprite; x: number; y: number; soft: number; seed: number }[] = [];
  /** Leaves over the way. They thin out where the hero is. */
  private readonly crowns: { s: Sprite; x: number; y: number }[] = [];
  /** Sun that falls through them. */
  private readonly shafts: { s: Sprite; seed: number }[] = [];
  private shaftArt: Texture | null = null;
  private shaft(x: number, y: number, look: number): void {
    if (!this.shaftArt) {
      const c = document.createElement('canvas');
      [c.width, c.height] = [72, 110];
      const g = c.getContext('2d')!;
      for (let i = 0; i < 46; i++) {
        // Slanted, soft at the sides, gone before it reaches the ground
        const k = Math.sin(((i + 0.5) / 46) * Math.PI) ** 1.5;
        for (let j = 0; j < 110; j++) {
          g.fillStyle = `rgba(255,255,255,${(k * 0.5 * Math.min(1, j / 16) * (1 - (j / 110) ** 2.2)).toFixed(3)})`;
          g.fillRect(Math.round(i + (110 - j) * 0.24), j, 1, 1);
        }
      }
      this.shaftArt = Texture.from(c);
    }
    const s = new Sprite(this.shaftArt);
    s.anchor.set(0.3, 1);
    s.position.set(Math.round(x), Math.round(y + 8));
    s.scale.set([0.7, 1, 0.5][look % 3]!, [0.9, 1.05, 0.8][look % 3]!);
    s.blendMode = 'add';
    s.tint = 0xffcc70;
    s.alpha = 0;
    this.stage.glow.addChild(s);
    this.shafts.push({ s, seed: x * 0.7 + y });
  }
  /** What can be gathered: the picture of it, and the picture of what is left. */
  private readonly nodes = new Map<number, { parts: Sprite[]; full: Texture; empty: Texture | null }>();
  node(id: number, full: boolean): void {
    const n = this.nodes.get(id);
    if (!n) return;
    for (const s of n.parts) s.texture = full ? n.full : (n.empty ?? n.full);
    for (const s of n.parts) s.alpha = full || n.empty ? 1 : 0.3;
  }
  /** Trees, bushes and flowers that the map file or the countryside put here. */
  private plants(): void {
    const make: Record<string, (kind: string, look: number) => Plant> = { canopy: crown, tree, bush, tuft, rock: (_, l) => rock(l), mushroom: (_, l) => mushroom(l) };
    const plants = this.map.data.objects.filter((o) => make[o.type]);
    const id = (o: MapObject): string => `${o.type}|${o.kind ?? ''}|${o.look}`;
    const pictures = new Map<string, Plant>();
    for (const o of plants) if (!pictures.has(id(o))) pictures.set(id(o), make[o.type]!(String(o.kind ?? ''), Number(o.look)));
    const textures = pack([...pictures.values()]);
    const sheet = new Map([...pictures.keys()].map((k, i) => [k, textures[i]!]));
    for (const o of plants) {
      const pic = pictures.get(id(o))!;
      const p = toPicture(o.x, o.y);
      if (o.type === 'canopy') {
        // Nobody misses every second one on a weak phone
        if (settings.quality === 'low' && hash2(Math.floor(o.x * 7), Math.floor(o.y * 7), 6) > 0.45) continue;
        const s = new Sprite(sheet.get(id(o))!);
        const high = 46 + hash2(Math.floor(o.x * 5), Math.floor(o.y * 5), 3) * 14;
        s.anchor.set(0.5, 0.5);
        s.scale.x = hash2(Math.floor(o.x * 9), Math.floor(o.y * 9), 4) > 0.5 ? -1 : 1;
        s.position.set(Math.round(p.x), Math.round(p.y - high));
        // Over everybody who stands under it, and over the trunks as well
        s.zIndex = p.y + 26;
        s.tint = 0xb4c4b0;
        this.stage.sorted.addChild(s);
        this.crowns.push({ s, x: p.x, y: p.y - high });
        this.bending.push({ s, x: o.x, y: o.y, soft: 0.03, seed: hash2(Math.floor(o.x * 5), Math.floor(o.y * 5), 8) * 7 });
        continue;
      }
      const s = new Sprite(sheet.get(id(o))!);
      // Every second one is mirrored, so the woods do not repeat
      const flip = hash2(Math.floor(o.x * 9), Math.floor(o.y * 9), 4) > 0.5 && o.type !== 'rock' ? -1 : 1;
      s.anchor.set(pic.ox / pic.w, pic.oy / pic.h);
      s.scale.x = flip;
      s.position.set(Math.round(p.x), Math.round(p.y));
      s.zIndex = p.y;
      this.place(s, this.stage.sorted);
      const soft = o.type === 'tuft' ? (o.kind === 'wheat' || o.kind === 'reed' ? 0.34 : 0.26) : o.type === 'bush' ? 0.07 : o.type === 'tree' ? (o.kind === 'charred' ? 0.008 : o.kind === 'cypress' ? 0.05 : 0.032) : 0;
      const seed = hash2(Math.floor(o.x * 5), Math.floor(o.y * 5), 8) * 7;
      // On a weak phone only every fourth plant moves
      if (soft && (settings.quality !== 'low' || (o.type !== 'tuft' && seed < 3.5) || seed < 1)) this.bending.push({ s, x: o.x, y: o.y, soft, seed });
      if (this.net && o.type !== 'tree') continue;
      this.standing.push({ s, x: p.x, y: p.y, w: pic.w / 2, h: pic.h, tall: o.type === 'tree', netted: !!this.net });
    }
  }
  /** Little light comes down to the floor of an old forest. */
  private gloom(): void {
    const plan = this.map.data.grow;
    if (!plan?.deep) return;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(48, 48, 8, 48, 48, 48);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.72, 'rgba(255,255,255,.8)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 96, 96);
    const t = Texture.from(c);
    for (const q of plan.deep) {
      const s = new Sprite(t);
      s.anchor.set(0.5);
      s.position.set(q.x * TW, q.y * TH);
      s.width = q.rx * TW * 2.1;
      s.height = q.ry * TH * 2.1;
      s.tint = 0x0a1c14;
      s.alpha = q.dark;
      this.stage.shadows.addChild(s);
    }
  }
  /** How deep in the old forest the hero is, from 0 to 1. */
  wooded(x: number, y: number): number {
    const plan = this.map.data.grow;
    return plan?.deep ? Math.min(1, deepAt(plan, x, y) * 3) : 0;
  }
  private haze(): void {
    {
      const mist = new TilingSprite({ texture: single(paintMist(), 'linear'), width: this.map.w * TW, height: this.map.h * TH });
      mist.tileScale.set(1.6, 1.2);
      mist.alpha = 0.62;
      this.stage.above.addChild(mist);
      this.mist = mist;
    }
  }

  /** Thicker mist at dawn, thinner at noon. */
  setMist(amount: number, tint: number): void {
    if (!this.mist) return;
    this.mist.alpha = 0.62 * amount;
    this.mist.tint = tint;
  }

  private pools(): void {
    this.pool('lava');
    this.pool('sea');
    if (this.map.data.wade) this.beach();
  }
  private pool(kind: 'lava' | 'sea'): void {
    const { map } = this;
    if (!map.data.rows.some((r) => r.includes(kind === 'lava' ? '~' : 'S'))) return;
    const picture = kind === 'lava' ? paintLava() : paintSea(this.theme.pale);
    const base = single(picture);
    const hot = single(glowOf(picture)!);
    const done = new Set<number>();
    for (let y = 0; y < map.h; y++) {
      for (let x = 0; x < map.w; x++) {
        if (map.cell(x, y) !== kind || done.has(y * map.w + x)) continue;
        let w = 1;
        while (map.cell(x + w, y) === kind && !done.has(y * map.w + x + w)) w++;
        let h = 1;
        const full = (yy: number): boolean => Array.from({ length: w }, (_, i) => map.cell(x + i, yy) === kind).every(Boolean);
        while (full(y + h)) h++;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) done.add((y + j) * map.w + x + i);
        const make = (t: Texture): TilingSprite => {
          const s = new TilingSprite({ texture: t, width: w * TW, height: h * TH });
          s.position.set(x * TW, y * TH);
          return s;
        };
        const a = make(base);
        const b = make(hot);
        b.blendMode = 'add';
        b.zIndex = -1e5;
        this.stage.ground.addChild(a);
        this.stage.glow.addChild(b);
        this.lava.push({ base: a, glow: b, slow: kind === 'sea' });
        if (kind === 'sea') {
          b.alpha = this.theme.pale ? 0.3 : 0.5;
          if (this.theme.wild) {
            // A beach: wet sand and foam over the first metres of water
            if (map.cell(x, y - 1) !== 'sea' && !this.foam.some((f) => this.foamAt(f) === y * TH - 8) && map.cell(x, y - 1) !== 'planks') {
              const foam = new Sprite(this.shoreArt());
              foam.position.set(0, y * TH - 8);
              this.foam.push(foam);
              this.stage.ground.addChild(foam);
            }
            for (let j = 3; j < h; j += 6) for (let i = 4; i < w; i += 9) this.lights.push({ x: x + i, y: y + j, z: 0, r: 9, colour: 0x7a88c0, power: 0.36, flicker: 0 });
            continue;
          }
          // The quay drops down to the water: planks on dark posts
          const edge = new Graphics();
          for (let i = 0; i < w; i++) {
            if (map.cell(x + i, y - 1) === 'sea') continue;
            const X = (x + i) * TW;
            const Y = y * TH;
            edge.rect(X, Y, TW, 3).fill(0x8a6248).rect(X, Y + 3, TW, 9).fill(0x3c2828).rect(X, Y + 12, TW, 5).fill({ color: 0x0c1024, alpha: 0.7 });
            if (i % 2 === 0) edge.rect(X + 3, Y + 1, 6, 17).fill(0x5a3e32).rect(X + 3, Y + 1, 2, 16).fill(0x7a5642).rect(X + 2, Y + 17, 8, 2).fill({ color: 0x6a8ab8, alpha: 0.6 });
          }
          this.stage.ground.addChild(edge);
          if (!this.theme.pale) for (let j = 2; j < h; j += 6) for (let i = 4; i < w; i += 9) this.lights.push({ x: x + i, y: y + j, z: 0, r: 9, colour: 0x7a80b8, power: 0.4, flicker: 0 });
          continue;
        }
        // A dark lip along the top edge gives the channel depth
        const lip = new Graphics().rect(x * TW, y * TH, w * TW, 5).fill({ color: 0x1a0812, alpha: 0.75 }).rect(x * TW, y * TH + 5, w * TW, 2).fill({ color: 0x4a1018, alpha: 0.6 });
        this.stage.ground.addChild(lip);
        for (let j = 1; j < h; j += 3) this.lights.push({ x: x + w / 2, y: y + j, z: 0, r: 5.2, colour: LAVALIGHT, power: 0.72, flicker: 0.25 });
      }
    }
  }

  /** The sea gets darker the farther out it is, and piers lie over it. */
  private beach(): void {
    const { map } = this;
    const top = map.data.rows.findIndex((r) => r.startsWith('S'));
    const deep = new Graphics();
    for (let i = 0; i < 12; i++) deep.rect(0, (top + 2 + i) * TH, map.w * TW, map.h * TH).fill({ color: 0x041c30, alpha: 0.075 });
    // Over sand the water is green and clear
    for (let i = 0; i < 4; i++) deep.rect(0, top * TH, map.w * TW, (3.4 - i * 0.7) * TH).fill({ color: 0x6ae0c4, alpha: 0.12 });
    this.stage.ground.addChild(deep);
    const g = new Graphics();
    for (let y = top - 1; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      if (map.cell(x + 0.5, y + 0.5) !== 'planks') continue;
      const [X, Y] = [x * TW, y * TH];
      const open = map.cell(x + 0.5, y + 1.5) !== 'planks';
      g.rect(X, Y, TW, TH).fill(0x6a4e38);
      for (let k = 0; k < 2; k++) g.rect(X, Y + k * (TH / 2), TW, TH / 2 - 1).fill(hash2(x, y * 2 + k, 5) > 0.5 ? 0x8a6a4c : 0x7c5e44).rect(X, Y + k * (TH / 2), TW, 1).fill(0xa48460);
      if (open) g.rect(X, Y + TH, TW, 7).fill(0x2e2420).rect(X, Y + TH, TW, 2).fill(0x54402e);
    }
    this.stage.ground.addChild(g);
  }
  /** The line of foam comes and goes. */
  private readonly foam: Sprite[] = [];
  private shore: Texture | null = null;
  private shoreArt(): Texture {
    return (this.shore ??= single(paintShore(this.map.w, 5)));
  }

  // ---- Great walls ----

  private readonly gates = new Map<string, Sprite[]>();
  /** Opens or shuts the gate of a great wall. In Midstad `id` is a wall, or a wall and the bearing of one gate: "middle:236". */
  doors(id: string, shut: boolean, how: Shut = 'oak'): void {
    if (this.map.fort) {
      if (shut && !this.gates.has(`${id}/${how}`)) this.leaves(id, how);
      for (const [k, list] of this.gates) if (k.startsWith(`${id}/`)) for (const s of list) s.visible = shut && k === `${id}/${how}`;
      return;
    }
    for (const s of this.gates.get(id) ?? []) s.visible = shut;
  }

  /** A wall with a walk on top. `x` is its left end and `y` its front. */
  private great(o: MapObject): void {
    const plan: RampartPlan = { w: Number(o.w), h: Number(o.h), d: Number(o.d), gate: Number(o.gate), stone: parseInt(String(o.stone ?? '8a8898'), 16), snow: !!o.snow, flag: String(o.flag ?? 'brandaria') as FlagKind };
    const a = rampart(plan);
    const [x, y] = [Math.round(o.x * TW), Math.round(o.y * TH)];
    // `top`: people walk on the wall itself, and what lies in front of it is far below them
    const low = o.top ? plan.h * 16 : 0;
    const back = y - plan.d * TH - 6 - low;
    const put = (t: Texture, z: number, layer = this.stage.sorted, tint = 0xffffff): Sprite => {
      const s = new Sprite(t);
      s.anchor.set(0, a.oy / a.body.h);
      s.position.set(x, y);
      s.zIndex = z;
      s.tint = tint;
      layer.addChild(s);
      return s;
    };
    const [body, rail, doors] = [single(a.body), single(a.rail), single(a.doors)];
    const dark = put(body, back, this.stage.glow, 0);
    dark.alpha = 1;
    put(body, back);
    put(rail, y + 1 - low);
    put(rail, y + 1 - low, this.stage.glow, 0);
    const hot = put(single({ w: a.body.w, h: a.body.h, px: a.body.glow! }), back + 0.5, this.stage.glow);
    hot.blendMode = 'add';
    if (!o.top) this.passages.push({ x0: o.x, x1: o.x + plan.w, back, front: y });
    const gate = [put(doors, back + 1), put(doors, back + 1, this.stage.glow, 0)];
    this.gates.set(String(o.id ?? 'gate'), gate);
    this.doors(String(o.id ?? 'gate'), !!o.shut);
    for (const f of a.fires) {
      this.fires.push({ x: (x + f.x) / TW, y: o.y + 0.02, z: f.y / TW, size: 'small', seed: this.fires.length * 3 });
      this.lights.push({ x: (x + f.x) / TW, y: o.y + 0.7, z: 2, r: 6, colour: 0xffa860, power: 0.9, flicker: 1 });
    }
    for (let i = 3; i < plan.w; i += 6) this.lights.push({ x: o.x + i, y: o.y, z: plan.h * 0.8, r: 6, colour: 0xb8c0dc, power: 0.4, flicker: 0 });
  }
  /** The round room of the council of Aeriador, with its flags, pillars and lamps. */
  private chamber(o: MapObject): void {
    const c = this.map.council!;
    const room = council(c, this.map.w, this.map.h);
    this.spread(single(room));
    const kinds = (list: unknown): FlagKind[] => (Array.isArray(list) ? list : []) as FlagKind[];
    const hang = (at: { x: number; y: number; z: number }[], list: FlagKind[]): void => at.forEach((f, i) => list[i] && this.banner(f.x * TW, f.y * TH - f.z * 16, list[i]!, true, f.y * TH + 2));
    hang(room.panels, kinds(o.panels));
    hang(room.pillars, kinds(o.pennons));
    for (const l of room.lamps) {
      this.fires.push({ x: l.x, y: l.y, z: l.z, size: 'small', seed: this.fires.length * 3 });
      this.lights.push({ x: l.x, y: l.y + 0.6, z: l.z, r: 6.5, colour: 0xffc080, power: 0.8, flicker: 0.8 });
    }
  }
  private walls(seed: number): void {
    const pieces = paintWalls(this.map, this.theme, seed);
    const textures = pack(pieces);
    pieces.forEach((p, i) => {
      const s = new Sprite(textures[i]!);
      s.position.set(p.x, p.y);
      s.zIndex = p.base;
      s.cullable = true;
      this.stage.sorted.addChild(s);
      const dark = new Sprite(textures[i]!);
      dark.position.copyFrom(s.position);
      dark.tint = 0;
      dark.zIndex = p.base;
      dark.cullable = true;
      this.stage.glow.addChild(dark);
    });
  }

  /** Bars and closed gates stand across the floor. People behind them stay visible. */
  private iron(): void {
    const { map } = this;
    for (let y = 0; y < map.h; y++) {
      for (let x = 0; x < map.w; x++) {
        const c = map.cell(x, y);
        if (c !== 'bars' && c !== 'gate' && c !== 'fence') continue;
        const art = this.ironArt();
        const s = new Sprite(c === 'fence' ? art.fence : c === 'bars' ? art.bars : map.cell(x - 1, y) === 'gate' ? art.right : art.left);
        s.anchor.set(0, 1);
        s.position.set(x * TW, Math.round((y + 0.72) * TH));
        s.zIndex = (y + 0.7) * TH;
        this.stage.sorted.addChild(s);
        this.bars.set(y * map.w + x, s);
      }
    }
  }
  private ironArt(): NonNullable<Scenery['barArt']> {
    if (!this.barArt) {
      const [fence, bars, left, right, open, slit] = pack([paintBars('fence'), paintBars('bars'), paintBars('gate', true), paintBars('gate', false, true), paintBars('open'), paintSlit()]);
      this.barArt = { fence: fence!, bars: bars!, left: left!, right: right!, open: open!, slit: slit! };
    }
    return this.barArt;
  }
  /** Takes away the bars of a gate that was opened, and leaves its wings standing at the sides. */
  openGate(squares: readonly { x: number; y: number }[]): void {
    const xs = squares.map((q) => q.x);
    for (const q of squares) {
      const i = q.y * this.map.w + q.x;
      const s = this.bars.get(i);
      if (!s) continue;
      this.bars.delete(i);
      const first = q.x === Math.min(...xs);
      const last = q.x === Math.max(...xs);
      if (first || last) {
        s.texture = this.ironArt().open;
        s.position.x = first ? q.x * TW - 4 : (q.x + 1) * TW - 5;
        s.zIndex += 5;
      } else s.destroy();
    }
  }

  /** A slit in the wall, with the sky behind it. */
  private slit(x: number, y: number, wx: number, wy: number): void {
    const s = new Sprite(this.ironArt().slit);
    s.anchor.set(0.5, 0);
    s.position.set(Math.round(x), Math.round(y));
    s.zIndex = y + 60;
    this.stage.sorted.addChild(s);
    const g = new Sprite(this.art.dot);
    g.anchor.set(0.5, 0);
    g.scale.set(4, 9);
    g.position.set(Math.round(x), Math.round(y) + 3);
    g.blendMode = 'add';
    g.zIndex = y + 61;
    this.stage.glow.addChild(g);
    const light: Light = { x: wx, y: wy + 0.8, z: 0.6, r: 3.6, colour: 0x7a9ae8, power: 0.5, flicker: 0 };
    this.lights.push(light);
    this.slits.push({ s: g, light });
  }

  /** Houses stand like people do: whoever is behind one is hidden by it, and it turns glassy when that is the hero. */
  private readonly named = new Map<string, { o: MapObject; parts: Sprite[] }>();
  /** Knocks a building down that has a name in the map file, or sets it on fire (`burn` 1). */
  wreck(id: string, burn = 2): void {
    const n = this.named.get(id);
    if (!n) return;
    const p = building({ style: n.o.style as BuildingPlan['style'], w: Number(n.o.w), d: Number(n.o.d), h: Number(n.o.h), look: Number(n.o.look ?? 0), burn });
    const body = single(p);
    const [a, dark, hot] = n.parts as [Sprite, Sprite, Sprite];
    a.texture = dark.texture = body;
    hot.texture = single({ w: p.w, h: p.h, px: p.glow! });
    for (const s of n.parts) s.anchor.set(p.ox / p.w, p.oy / p.h);
    for (const f of p.fires) this.burn(n.o.x + f.x / TW, n.o.y + 0.02, f.y / TW, f.size);
  }
  /** Every door of a house one can go into, in metres. */
  readonly entries: Door[] = [];
  private house(o: MapObject): void {
    const { p, body, hot: fire } = this.picture(planOf(o));
    const kind = enterable(o);
    if (kind) for (const [i, d] of p.doors.entries()) {
      const dx = (Math.round(o.x * TW) + d) / TW;
      const dy = [0.55, 0.85, 1.15].map((q) => o.y + q).find((y) => !this.map.blocks(dx, y));
      // Something may stand in front of it
      if (dy) this.entries.push({ name: o.id ? String(o.id) : '', id: `${this.map.data.id}/${Math.round(o.x * 2)}.${Math.round(o.y * 2)}${i ? `.${i}` : ''}`, x: dx, y: dy, land: kind.land, size: kind.size, burning: Number(o.burn ?? 0) === 1 });
    }
    // On the darkest nights nothing burns any more: whatever could burn has burnt
    const flames = this.map.data.city?.hurt.pitch && Number(o.burn ?? 0) > 1 ? [] : p.fires;
    const [x, y] = [Math.round(o.x * TW), Math.round(o.y * TH)];
    // The castle stands on its rock
    const up = Math.round(this.map.rise(o.x + Number(o.w) / 2, o.y) * TW) * (o.type === 'building' ? 1 : 0);
    const put = (t: Texture, tint = 0xffffff): Sprite => {
      const s = new Sprite(t);
      s.anchor.set(p.ox / p.w, p.oy / p.h);
      s.position.set(x, y - up);
      s.zIndex = y;
      s.tint = tint;
      return s;
    };
    const s = put(body);
    this.place(s, this.stage.sorted);
    const dark = put(body, 0);
    this.place(dark, this.stage.glow);
    const hot = put(fire);
    hot.blendMode = 'add';
    hot.zIndex = y + 0.5;
    this.place(hot, this.stage.glow);
    // In the villages people light their lamps when it gets dark
    if (GLOWS.has(String(o.style)) && !Number(o.burn ?? 0)) {
      this.windows.push(hot);
      this.lights.push({ x: o.x + Number(o.w) / 2, y: o.y + 0.9, z: 0.5, r: Math.min(5.6, Number(o.w) * 0.8), colour: 0xff9c48, power: 0.6, flicker: 0.12, night: true });
    }
    if (o.id) this.named.set(String(o.id), { o, parts: [s, dark, hot] });
    if (!(o.type === 'tower' && this.map.fort)) this.standing.push({ s, x: x + p.w / 2 - p.ox, y: y - up, w: p.w / 2, h: p.h, tall: true, netted: !!this.net });
    for (const m of o.burn ? [] : p.smoke) this.trails.push({ x: (x + m.x) / TW, y: o.y, z: (m.y + up) / TW });
    // Flags on the roofs stand in front of the roof, and as high as it is
    for (const f of p.flags) this.pole(x + f.x, y - up - f.y, y + 1, f.kind as FlagKind, o.x * 1.7 + f.x);
    if (o.type === 'tower') {
      for (const f of flames) this.fires.push({ x: (x + f.x) / TW, y: o.y + 0.02, z: f.y / TW, size: f.size, seed: this.fires.length * 3 });
      return;
    }
    if (o.style === 'gate') {
      // Under the arch it is dark, and behind it the city glows
      const g = new Graphics();
      const [w, d] = [Number(o.w), Number(o.d)];
      for (let k = 0; k < 6; k++) g.rect(x + w * 4.4, y - d * TH + (d * TH * k) / 6, w * 7.2, (d * TH) / 6).fill({ color: 0x0c0714, alpha: 0.72 - k * 0.09 });
      this.stage.decals.addChild(g);
      this.lights.push({ x: o.x + w / 2, y: o.y - d - 2, z: 0.4, r: 5, colour: 0xff5a2a, power: 0.9, flicker: 0.5 });
    }
    const burning = Number(o.burn ?? 0) === 1;
    for (const f of flames) this.fires.push({ x: (x + f.x) / TW, y: o.y + 0.02, z: f.y / TW, size: f.size, seed: this.fires.length * 3 });
    if (burning) for (let i = 1; i <= Math.ceil(Number(o.w) / 5); i++) this.lights.push({ x: o.x + (Number(o.w) * i) / (Math.ceil(Number(o.w) / 5) + 1), y: o.y + 1.4, z: 0.4, r: 8.5, colour: 0xff6a34, power: 0.72, flicker: 0.8 }, { x: o.x + Number(o.w) / 2, y: o.y, z: Number(o.h) + 1.6, r: 9, colour: 0xff5a30, power: 0.6, flicker: 0.6 });
    else if (!this.map.data.city?.hurt.pitch) this.lights.push({ x: o.x + Number(o.w) / 2, y: o.y, z: Number(o.h) * 0.7, r: Math.min(9, Number(o.w) * 0.8), colour: 0xc8a0b0, power: 0.35, flicker: 0 });
  }

  /** The light behind windows. It comes and goes with the night. */
  private readonly windows: Sprite[] = [];
  /** Things that move by themselves, such as water. */
  private readonly lively: { s: Sprite; f: Figure; seed: number }[] = [];
  /** The thing that was put down last. */
  private newest: Sprite | null = null;
  private objects(props: Record<string, Figure>): void {
    const H = this.theme.wallHeight;
    for (const o of this.map.data.objects) {
      const p = toPicture(o.x, o.y, this.map.rise(o.x, o.y));
      const put = (id: string): void => {
        const f = props[id]!;
        const frame = f.at('idle', 0, 0);
        const s = new Sprite(frame.body);
        s.anchor.set(f.def.ox / f.def.w, f.def.oy / f.def.h);
        s.position.set(Math.round(p.x), Math.round(p.y));
        s.zIndex = p.y + 3;
        // What lies on a wall is sorted by the wall, not by how high it is drawn
        if (this.map.fort) {
          s.zIndex = o.y * TH + 3;
          this.loose.push({ s, x: o.x, y: o.y });
        }
        this.place(s, this.stage.sorted);
        this.newest = s;
        if (f.def.clips.idle!.frames > 1) this.lively.push({ s, f, seed: o.x });
        if (frame.glow && !this.black(o.x, o.y)) {
          const g = new Sprite(frame.glow);
          g.anchor.copyFrom(s.anchor);
          g.position.copyFrom(s.position);
          g.blendMode = 'add';
          g.zIndex = p.y + 3;
          this.place(g, this.stage.glow);
        }
        const shade = new Sprite(this.art.shadow);
        shade.anchor.set(0.5);
        shade.position.set(Math.round(p.x), Math.round(p.y));
        shade.scale.set({ gn_wood: 0.8, gn_wood_0: 0.7, gn_stone: 1, gn_stone_0: 0.7, gn_iron: 1, gn_silver: 1, gn_yarrow: 0.45, gn_heartleaf: 0.45, gn_moonwort: 0.45, gn_flax: 0.55, gn_mushroom: 0.5, gn_berry: 0.95, fern_0: 0.7, fern_1: 0.7, moss_rock_0: 1.1, moss_rock_1: 0.9, driftwood_0: 0.8, driftwood_1: 0.9, ship_ribs: 2.2, crab_pot: 0.6, fish_rack: 1.1, pier_post: 0, palisade: 0.9, palisade_v: 0.5, log_pile: 1.8, saw_horse: 1.2, mine_mouth: 2.8, ore_cart: 1, craft_forge: 1.7, cook_pot: 1, home_chair: 0.65, home_candle: 0.4, home_tub: 0.8, home_cradle: 0.8, home_wheel: 0.9, home_game_0: 0.5, home_game_1: 0.5, brazier: 0.8, lamp: 0.6, tent: 2, cart: 2, waystone: 0.8, campfire: 1, board: 1.6, hay: 1.1, pots: 0.9, stool: 0.6, bucket: 0.6, barrel: 0.8, crate: 1, torch: 0, bunk: 2, cards: 2.6, desk: 2, shelf: 1.6, rack: 1.6, column: 1, bollard: 0.7, chained: 1, fountain: 3.6, spring: 3.6, stall: 2, rubble: 2.2, railside: 0.3, railside_broken: 0.3, streetlight: 0.5, waysign: 0.5, milestone: 0.6, grave_0: 0.6, grave_1: 0.6, flowers_0: 0.6, flowers_1: 0.6, flowers_2: 0.6, handrail: 0.2, parapet: 0.6, parapet_v: 0.5, bench: 1.3, sheaves: 1.1, haystack: 2.2, memorial: 2.2, millwheel: 0.4, rowboat: 0.2, drywall_v: 0.7, coop: 1.4, chest: 1.1, chest_open: 1.1 }[id] ?? 1.5);
        this.place(shade, this.stage.shadows);
      };
      if (o.type === 'council') {
        this.chamber(o);
        continue;
      }
      if (o.type === 'truss') {
        // It hangs over everybody's head. On weak phones there is one less in every two
        const pic = truss(Math.round(Number(o.w) * TW), o.y);
        const s = new Sprite(single(pic));
        s.anchor.set(0, 1);
        s.position.set(Math.round(o.x * TW), Math.round(o.y * TH) - pic.up);
        this.stage.above.addChild(s);
        continue;
      }
      if (o.type === 'rampart') {
        this.great(o);
        continue;
      }
      if (o.type === 'ship' || o.type === 'boat') {
        this.afloat(o);
        continue;
      }
      if (o.type === 'flag') {
        this.pole(p.x, p.y, toPicture(o.x, o.y).y, String(o.flag ?? 'aeriador') as FlagKind, o.x * 1.7);
        continue;
      }
      if (o.type === 'blaze') {
        // Something here still burns
        this.burn(o.x, o.y, Number(o.z ?? 0), String(o.size ?? 'medium') as 'medium');
        continue;
      }
      if (o.type === 'rug') {
        const s = new Sprite(single(rug(Number(o.w), Number(o.h), o.colours as number[], Number(o.look ?? 1))));
        s.anchor.set(0.5);
        s.position.set(Math.round(p.x), Math.round(p.y));
        this.stage.ground.addChild(s);
        continue;
      }
      if (o.type === 'casement') {
        // A window in the back wall, and its light on the floor
        const kind = String(o.light) as 'day' | 'night' | 'fire';
        const pic = casement(Number(o.curtain), kind);
        for (const [layer, px] of [[this.stage.sorted, pic.px], [this.stage.glow, pic.glow!]] as const) {
          const s = new Sprite(single({ w: pic.w, h: pic.h, px }));
          s.anchor.set(0.5, 1);
          s.position.set(Math.round(p.x), Math.round(p.y) - 20);
          s.zIndex = p.y + 0.4;
          if (layer === this.stage.glow) s.blendMode = 'add';
          layer.addChild(s);
        }
        this.lights.push({ x: o.x, y: o.y + 1.1, z: 0.3, r: 2.8, colour: { day: 0xc8d4d4, night: 0x5a7cae, fire: 0xff7a34 }[kind], power: kind === 'night' ? 0.5 : 0.7, flicker: kind === 'fire' ? 0.9 : 0 });
        continue;
      }
      if (o.type === 'glimmer') {
        this.lights.push({ x: o.x, y: o.y, z: Number(o.z ?? 0.5), r: Number(o.r ?? 3), colour: Number(o.colour), power: Number(o.power ?? 0.6), flicker: 0.05 });
        continue;
      }
      if (o.type === 'tidepool' || o.type === 'pebbles') {
        const g = new Graphics();
        const [X, Y] = [Math.round(p.x), Math.round(p.y)];
        const r = Number(o.r ?? 1) * TW;
        const roll = (i: number): number => hash2(Math.round(o.x * 9) + i, Math.round(o.y * 9), 21);
        if (o.type === 'tidepool') {
          g.ellipse(X, Y, r + 3, (r + 3) * 0.62).fill(0x8a7a5e).ellipse(X, Y, r, r * 0.6).fill(0x1f5a66).ellipse(X, Y + 1, r * 0.82, r * 0.44).fill(0x2f7f86).ellipse(X - r * 0.2, Y - r * 0.12, r * 0.4, r * 0.14).fill({ color: 0xbfeee8, alpha: 0.5 });
          // Something lives in there
          for (let i = 0; i < 4; i++) g.rect(X + Math.round((roll(i) - 0.5) * r * 1.1), Y + Math.round((roll(i + 9) - 0.4) * r * 0.5), 2, 2).fill([0xe86a4a, 0xf0d060, 0xd86ab0, 0x6ad0a0][i]!);
        }
        const n = o.type === 'tidepool' ? 11 : Math.round(26 * Number(o.r ?? 1));
        for (let i = 0; i < n; i++) {
          const a = o.type === 'tidepool' ? (i / n) * 6.283 : roll(i + 40) * 6.283;
          const d = o.type === 'tidepool' ? r + 2 : Math.sqrt(roll(i + 80)) * r * 1.8;
          const [x, y] = [X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.62];
          const k = 1.2 + roll(i + 120) * (o.type === 'tidepool' ? 2.6 : 1.4);
          g.ellipse(x, y + 1, k * 1.25, k * 0.9).fill({ color: 0x4a4234, alpha: 0.5 }).ellipse(x, y, k * 1.2, k * 0.85).fill([0x9a948a, 0x7c7a76, 0xb4a890, 0x86705c][i % 4]!).ellipse(x - k * 0.3, y - k * 0.3, k * 0.45, k * 0.3).fill({ color: 0xe8e4d8, alpha: 0.5 });
        }
        this.stage.ground.addChild(g);
        continue;
      }
      if (o.type === 'shaft') {
        if (settings.quality !== 'low') this.shaft(p.x, p.y, Number(o.look ?? 0));
        continue;
      }
      if (o.type === 'embers') {
        // The fire in a hearth: small flames, and light as far as the table
        this.fires.push({ x: o.x - 0.16, y: o.y, z: Number(o.z ?? 0), size: 'small', seed: 3 }, { x: o.x + 0.2, y: o.y, z: Number(o.z ?? 0), size: 'small', seed: 8 });
        this.lights.push({ x: o.x, y: o.y + 0.7, z: 0.5, r: 6.6, colour: 0xff9a4c, power: 1, flicker: 0.9 });
        continue;
      }
      if (o.type === 'smoke') {
        // A thin trail from something that has nearly stopped burning
        this.trails.push({ x: o.x, y: o.y, z: Number(o.z ?? 0) });
        continue;
      }
      if (o.type === 'skyline') {
        // A city on fire, far away over the water
        const city = farCity();
        const far = single(city.picture);
        // Small and side by side, every second one mirrored, so it looks like one long coast
        const k = 0.34;
        // The night above it, red from below
        const sky = new Graphics();
        const high = Math.round(p.y);
        for (let y = 0; y < high; y += 3) {
          const u = (y / high) ** 2.6;
          sky.rect(0, y, this.map.w * TW, 3).fill(mix(mix(0x0e0a20, 0x4a1430, Math.min(1, u * 2)), 0xe0582c, Math.max(0, u - 0.45) * 1.1));
        }
        for (let i = 0; i < 60; i++) sky.rect(Math.floor(hash2(i, 1) * this.map.w * TW), Math.floor(hash2(i, 2) * high * 0.6), 1, 1).fill({ color: 0xd8d4f0, alpha: 0.6 });
        this.stage.ground.addChild(sky);
        // On both sides of the city the country burns: hills, woods and fields
        const wide = this.map.w * TW;
        const land = coastland(wide, [Math.round(p.x - 480 * k + 8), Math.round(p.x + 480 * k - 8)]);
        const hot = new Sprite(single({ w: land.w, h: land.h, px: land.glow! }));
        for (const [q, layer] of [[new Sprite(single(land)), this.stage.ground], [hot, this.stage.lights]] as const) {
          q.position.set(0, Math.round(p.y) - land.h + 2);
          layer.addChild(q);
        }
        hot.blendMode = 'add';
        for (const x of land.smoke) this.trails.push({ x: x / TW, y: o.y - 0.2, z: 0.6 });
        for (const n of [0]) {
          const s = new Sprite(far);
          const flip = n % 2 ? -1 : 1;
          s.anchor.set(0.5, 268 / 440);
          s.position.set(Math.round(p.x + n * 960 * k), Math.round(p.y));
          s.scale.set(k * flip, k);
          s.tint = 0xe0a0a0;
          this.stage.ground.addChild(s);
          for (const f of city.fires) this.fires.push({ x: (p.x + (n * 960 + flip * (f.x - 480)) * k) / TW, y: o.y - 0.3, z: Math.max(0, ((268 - f.y) * k) / TW), size: 'small', seed: this.fires.length * 3 });
        }
        // Whatever of it would lie on the water is water again
        const wet = new TilingSprite({ texture: single(paintSea()), width: this.map.w * TW, height: 60 });
        wet.position.set(0, p.y);
        this.stage.ground.addChild(wet);
        for (let k = -5; k <= 5; k++) this.lights.push({ x: o.x + k * 6, y: o.y - 1, z: 2, r: 11, colour: 0xff5a28, power: 0.9, flicker: 0.3 });
        continue;
      }
      if (o.type === 'plank') {
        // A gangway from the quay up to the deck
        const g = new Graphics();
        const [X, Y] = [Math.round(o.x * TW), Math.round(o.y * TH)];
        for (let k = 0; k < 6; k++) g.rect(X - 13, Y - k * 5, 26, 4).fill(k % 2 ? 0x8a6248 : 0x9c7252).rect(X - 13, Y - k * 5 + 4, 26, 1).fill(0x3a2826);
        g.rect(X - 14, Y - 25, 1, 30).fill(INK).rect(X + 13, Y - 25, 1, 30).fill(INK);
        g.zIndex = Y - 20;
        this.stage.sorted.addChild(g);
        continue;
      }
      if (o.type === 'building' || o.type === 'tower') {
        this.house(o);
        continue;
      }
      if (o.type === 'streetlight') {
        put('streetlight');
        this.lights.push({ x: o.x + 0.4, y: o.y + 0.3, z: 1.4, r: 4.8, colour: 0xffa850, power: 0.85, flicker: 0.25, night: true });
      } else if (o.type === 'memorial') {
        put('memorial');
        this.lights.push({ x: o.x, y: o.y + 0.8, z: 0.4, r: 3.6, colour: 0xffc080, power: 0.75, flicker: 0.5 });
      } else if (o.type === 'brazier') {
        put('brazier');
        this.fires.push({ x: o.x, y: o.y, z: 0.86, size: 'medium', seed: this.fires.length * 3 });
        this.lights.push({ x: o.x, y: o.y, z: 0.6, r: 6.2, colour: FIRELIGHT, power: 1, flicker: 1 });
      } else if (o.type === 'basket') {
        put('basket');
        this.fires.push({ x: o.x, y: o.y + 0.02, z: 1.02, size: 'medium', seed: this.fires.length * 3 });
        this.lights.push({ x: o.x, y: o.y + 0.4, z: 0.9, r: 6.4, colour: FIRELIGHT, power: 1, flicker: 1 });
      } else if (o.type === 'campfire') {
        put('campfire');
        this.fires.push({ x: o.x, y: o.y, z: 0.16, size: 'medium', seed: this.fires.length * 3 });
        this.lights.push({ x: o.x, y: o.y, z: 0.4, r: 9, colour: 0xffb070, power: 1, flicker: 1 });
      } else if (o.type === 'lamp') {
        put('lamp');
        this.lights.push({ x: o.x + 0.3, y: o.y, z: 1.1, r: 4.2, colour: 0xffc070, power: 0.9, flicker: 0.35 });
      } else if (o.type === 'tent' || o.type === 'cart') {
        put(o.type);
        this.lights.push({ x: o.x + (o.type === 'cart' ? 1 : 0), y: o.y + 0.6, z: 0.5, r: 3, colour: 0xffb060, power: 0.7, flicker: 0.4 });
      } else if (o.type === 'waystone') {
        put('waystone');
        this.lights.push({ x: o.x, y: o.y, z: 0.9, r: 2.6, colour: 0xb48cff, power: 0.6, flicker: 0.1 });
      } else if (o.type === 'torch') {
        put('torch');
        this.fires.push({ x: o.x, y: o.y + 0.18, z: 1.26, size: 'small', seed: this.fires.length * 3 });
        this.lights.push({ x: o.x, y: o.y + 0.8, z: 0.8, r: 5.4, colour: 0xffa460, power: 0.95, flicker: 1 });
      } else if (o.type === 'round_table') {
        put('round_table');
        for (const [dx, dy] of [[1, 1.2], [1.3, -1], [-1.2, -1], [-1.3, 0.9]] as const) this.lights.push({ x: o.x + dx, y: o.y + dy, z: 1, r: 5, colour: 0xffc880, power: 0.8, flicker: 0.6 });
      } else if (o.type === 'shrine') {
        put('shrine');
        this.lights.push({ x: o.x + 0.2, y: o.y + 0.5, z: 0.4, r: 3, colour: 0xffb060, power: 0.7, flicker: 0.6 });
      } else if (o.type === 'cook_pot') {
        put('cook_pot');
        this.fires.push({ x: o.x, y: o.y + 0.02, z: 0.08, size: 'small', seed: this.fires.length * 3 });
        this.lights.push({ x: o.x, y: o.y + 0.2, z: 0.4, r: 5.4, colour: 0xffa050, power: 0.9, flicker: 0.9 });
        this.trails.push({ x: o.x, y: o.y, z: 1.5 });
      } else if (o.type === 'craft_forge') {
        put('craft_forge');
        this.lights.push({ x: o.x, y: o.y + 0.5, z: 0.8, r: 4.6, colour: 0xff7a34, power: 0.95, flicker: 0.6 });
        this.trails.push({ x: o.x, y: o.y - 0.4, z: 2.5 });
      } else if (o.type === 'craft_alchemy') {
        put('craft_alchemy');
        this.lights.push({ x: o.x, y: o.y + 0.3, z: 1, r: 3.2, colour: 0x9ae0b0, power: 0.7, flicker: 0.3 });
      } else if (o.type === 'mine_mouth') {
        put('mine_mouth');
        this.lights.push({ x: o.x + 0.8, y: o.y + 0.6, z: 1.3, r: 4.4, colour: 0xffb060, power: 0.95, flicker: 0.6 });
      } else if (o.node !== undefined && props[o.type]) {
        put(o.type);
        const s = this.newest!;
        const empty = props[`${o.type}_0`];
        this.nodes.set(Number(o.node), { parts: [s], full: s.texture, empty: empty ? empty.at('idle', 0, 0).body : null });
      } else if (o.type === 'home_candle') {
        put('home_candle');
        this.lights.push({ x: o.x, y: o.y + 0.3, z: 1.2, r: 3.6, colour: 0xffbe70, power: 0.85, flicker: 0.5 });
      } else if (o.type === 'home_oven') {
        put('home_oven');
        this.lights.push({ x: o.x, y: o.y + 0.9, z: 0.5, r: 3, colour: 0xff8a40, power: 0.8, flicker: 0.6 });
      } else if (o.type === 'cards' || o.type === 'desk') {
        put(o.type);
        this.lights.push({ x: o.x + (o.type === 'desk' ? 0.7 : -1.1), y: o.y, z: 0.9, r: 3.4, colour: 0xffb868, power: 0.85, flicker: 0.5 });
      } else if (o.type === 'window') this.slit(p.x, p.y - H + 8, o.x, o.y);
      else if (o.type === 'rune') {
        const t = single(paintRune(Number(o.r)));
        const s = new Sprite(t);
        s.anchor.set(0.5);
        s.position.set(Math.round(p.x), Math.round(p.y));
        this.stage.decals.addChild(s);
        const g = new Sprite(t);
        g.anchor.set(0.5);
        g.position.copyFrom(s.position);
        g.blendMode = 'add';
        g.alpha = 0.32;
        g.tint = 0xff3a66;
        this.stage.lights.addChild(g);
      } else if (o.type === 'pillar') this.pillar(p.x, p.y);
      else if (o.type === 'pennon') this.banner(p.x, p.y - 74, String(o.flag ?? 'empire') as FlagKind, true, p.y + 5, o.then as FlagKind | undefined);
      else if (o.type === 'banner') this.banner(p.x, p.y - H + 7, String(o.flag ?? 'empire') as FlagKind);
      else if (o.type === 'chains') this.chains(p.x, p.y - H + 6);
      else if (o.type === 'bones') this.bones(p.x, p.y, o.x);
      else if (props[o.type] && FIGURES[o.type]) put(o.type);
    }
  }

  private pillar(x: number, y: number): void {
    const g = new Graphics();
    const cols = [0x2c2342, 0x4a3f66, 0x6b5f8c, 0x877bab, 0x7a6e9d, 0x5d517c, 0x3f3459, 0x2a2140];
    const X = Math.round(x) - 12;
    const Y = Math.round(y) + 6;
    g.rect(X - 2, Y - 7, 28, 9).fill(0x0c0616).rect(X - 1, Y - 6, 26, 7).fill(0x54486f).rect(X - 1, Y - 6, 26, 2).fill(0x9a8fbd);
    g.rect(X, Y - 52, 24, 46).fill(0x0c0616);
    cols.forEach((c, i) => g.rect(X + 1 + Math.floor(i * 2.75), Y - 51, 3, 45).fill(c));
    for (let i = 0; i < 3; i++) g.rect(X + 1, Y - 18 - i * 13, 22, 1).fill({ color: 0x1a1128, alpha: 0.65 });
    g.rect(X - 2, Y - 60, 28, 10).fill(0x0c0616).rect(X - 1, Y - 59, 26, 8).fill(0x6b5f8c).rect(X - 1, Y - 59, 26, 3).fill(0xb0a5d0).rect(X - 1, Y - 53, 26, 2).fill(0x3f3459);
    g.zIndex = y + 6;
    this.stage.sorted.addChild(g);
  }

  private cloth(kind: FlagKind, slim: boolean): Texture {
    const flags = slim ? this.slims : this.flags;
    if (!flags.has(kind)) flags.set(kind, single(slim ? narrow(0.1, kind) : hanging(0.1, kind)));
    return flags.get(kind)!;
  }
  private readonly slims = new Map<FlagKind, Texture>();
  /** A flag on the wall, or a narrow one on a pillar. `z` is what it hangs in front of. */
  private banner(x: number, y: number, kind: FlagKind, slim = false, z = y + 60, then: FlagKind | undefined = kind === 'crimson' ? 'empire' : undefined): void {
    const s = new Sprite(this.cloth(kind, slim));
    s.anchor.set(0.5, 0);
    s.position.set(Math.round(x), Math.round(y));
    s.zIndex = z;
    this.stage.sorted.addChild(s);
    if (then) this.old.push({ s, kind, then, x: Math.round(x), y: Math.round(y), slim, glow: null, state: 'hangs', time: 0, wait: hash2(this.old.length, 3) * 0.75 });
  }

  // ---- The hour when a people changes its flag ----

  private readonly old: { s: Sprite; kind: FlagKind; then: FlagKind; x: number; y: number; slim: boolean; glow: Sprite | null; state: 'hangs' | 'burns' | 'gone' | 'falls' | 'new'; time: number; wait: number }[] = [];
  private readonly blaze = new Map<string, { body: Texture; glow: Texture }[]>();
  private static readonly STEPS = 14;
  /** The fire, painted once: from the first spark to the last thread. Nolan's is blue. */
  private blazeArt(kind: FlagKind, slim: boolean): { body: Texture; glow: Texture }[] {
    const key = `${kind}/${slim}`;
    let art = this.blaze.get(key);
    if (!art) {
      const cloth = slim ? narrow(0.1, kind) : hanging(0.1, kind);
      const tint = kind === 'crimson' ? blueFire : (p: Picture): Picture => p;
      const list = Array.from({ length: Scenery.STEPS }, (_, i) => tint(burning(cloth, 0.05 + (i / (Scenery.STEPS - 1)) * 0.98, i, 3, 'down', 4)));
      const t = pack([...list, ...list.map((p) => ({ w: p.w, h: p.h, px: p.glow! }))]);
      this.blaze.set(key, (art = list.map((_, i) => ({ body: t[i]!, glow: t[list.length + i]! }))));
    }
    return art;
  }
  /** Without `kind`, every old flag in the place. */
  banners(state: 'burn' | 'new', kind?: string): void {
    for (const f of this.old) {
      if (kind && f.kind !== kind) continue;
      if (state === 'burn') this.blazeArt(f.kind, f.slim);
      f.state = state === 'burn' ? 'burns' : 'falls';
      f.time = 0;
    }
  }
  private cloths(dt: number, time: number, lights: Batch): void {
    for (const f of this.old) {
      if (f.state === 'hangs' || f.state === 'new' || f.state === 'gone') continue;
      f.time += dt;
      const t = f.time - f.wait;
      if (t < 0) continue;
      if (f.state === 'burns') {
        const k = t / 2.1;
        const set = this.blazeArt(f.kind, f.slim);
        if (k >= 1) {
          f.state = 'gone';
          f.s.visible = false;
          f.glow?.destroy();
          f.glow = null;
          continue;
        }
        const a = set[Math.min(set.length - 1, Math.floor(k * set.length))]!;
        f.s.texture = a.body;
        f.s.position.y = f.y - FLAME_ROOM;
        if (!f.glow) {
          f.glow = new Sprite(a.glow);
          f.glow.anchor.set(0.5, 0);
          f.glow.position.set(f.x, f.y - FLAME_ROOM);
          f.glow.blendMode = 'add';
          f.glow.zIndex = f.s.zIndex + 1;
          this.stage.glow.addChild(f.glow);
        }
        f.glow.texture = a.glow;
        this.drawLight({ x: f.x / TW, y: (f.y + this.theme.wallHeight) / TH + 1, z: 1.4, r: 7, colour: f.kind === 'crimson' ? 0x5aa8ff : 0xff9a40, power: 0.9 * Math.sin(Math.min(1, k * 1.3) * Math.PI) + 0.2, flicker: 1 }, time, lights);
        continue;
      }
      // The new cloth drops from the pole, and swings out
      const k = Math.min(1, t / 0.55);
      const drop = k < 1 ? 1 - (1 - k) ** 2 : 1 + Math.sin((t - 0.55) * 11) * 0.05 * Math.exp(-(t - 0.55) * 3);
      f.glow?.destroy();
      f.glow = null;
      f.s.visible = true;
      f.s.texture = this.cloth(f.then, f.slim);
      f.s.position.y = f.y;
      f.s.scale.y = Math.max(0.05, drop);
      if (t > 2.4) {
        f.s.scale.y = 1;
        f.state = 'new';
      }
    }
  }

  private chains(x: number, y: number): void {
    const g = new Graphics();
    [0, 9, 17].forEach((dx, c) => {
      const n = [5, 8, 4][c]!;
      for (let i = 0; i < n; i++) {
        const X = Math.round(x) + dx - 8;
        const Y = Math.round(y) + i * 4;
        g.rect(X, Y, i % 2 ? 1 : 3, 4).fill(0x120a1c).rect(X + (i % 2 ? 0 : 1), Y + 1, 1, 2).fill(i % 2 ? 0xb8accf : 0x6b5f8c);
      }
      g.rect(Math.round(x) + dx - 9, Math.round(y) + n * 4, 5, 3).fill(0x8a7fae);
    });
    g.zIndex = y + 60;
    this.stage.sorted.addChild(g);
  }

  private bones(x: number, y: number, seed: number): void {
    const g = new Graphics();
    const s = hash2(Math.floor(seed), 3) > 0.5 ? 1 : -1;
    const rows = ['...kkkkk.....', '..kwwwwwk....', '.kwwwwwwwk...', '.kwkkwkkwk...', '.kwkkwkkwk...', '.kgwwkwwgk.kk', '..kgwwwgkkwwk', '...kgkgkkwwk.', '..kk.k.kwwk..', '.kwwkkkwwk...', '.kkwwwwkk....', '...kkkkk.....'];
    const ink: Record<string, number> = { k: 0x1c1028, w: 0xd6c9b4, g: 0x9c8a8a };
    rows.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && g.rect(Math.round(x) + (s > 0 ? i - 6 : 6 - i), Math.round(y) - 9 + j, 1, 1).fill(ink[c]!)));
    this.stage.decals.addChild(g);
  }

  private readonly foamY = new Map<Sprite, number>();
  private foamAt(s: Sprite): number {
    let y = this.foamY.get(s);
    if (y === undefined) this.foamY.set(s, (y = s.position.y));
    return y;
  }
  /** Moves the lava, the fires and the lights. */
  private last = 0;
  draw(time: number, fire: Batch, glow: Batch, lights: Batch, hero: { x: number; y: number }): void {
    const dt = Math.max(0, Math.min(0.1, time - this.last));
    this.row(dt);
    this.cloths(dt, time, lights);
    for (const f of this.foam) {
      f.position.y = Math.round(this.foamAt(f) + Math.sin(time * 0.9) * 2.4);
      f.alpha = 0.94 + Math.sin(time * 0.9 + 1) * 0.06;
    }
    this.last = time;
    for (const w of this.slits) {
      const beat = 0.8 + 0.2 * Math.sin(time * 3.1 + w.light.x) * this.torn;
      const c = mix(0x5a78c8, 0xff4a2a, this.torn);
      w.s.tint = c;
      w.s.alpha = (0.45 + 0.5 * this.torn) * beat;
      w.light.colour = mix(0x7a9ae8, 0xff5a34, this.torn);
      w.light.power = (0.5 + 0.5 * this.torn) * beat;
      w.light.r = 3.6 + 2.4 * this.torn;
    }
    if (this.net) {
      const { cam, viewW, viewH } = this.stage;
      this.net.look(cam.x - viewW / 2 - 24, cam.y - viewH / 2 - 24, cam.x + viewW / 2 + 24, cam.y + viewH / 2 + 24);
      for (const g of this.glints) if (g.s.parent) {
        const k = Math.sin(time * 1.3 + g.seed);
        g.s.alpha = Math.max(0, k) * 0.55;
        g.s.position.x = g.x + Math.sin(time * 0.4 + g.seed) * 5;
      }
    }
    wind.extra = this.theme.ash ? 0.28 : 0;
    const beat = Math.floor(time * (settings.quality === 'high' ? 60 : settings.quality === 'medium' ? 20 : 10));
    if (beat !== this.blown) {
      this.blown = beat;
      for (const b of this.bending) if (b.s.parent && b.s.visible) b.s.skew.x = -wind.at(b.x, b.y, b.seed) * b.soft * (b.s.scale.x < 0 ? -1 : 1);
    }
    const lit = 0.1 + 0.9 * Math.min(1, this.dark * 1.3);
    if (Math.abs(lit - this.glowing) > 0.01) {
      this.glowing = lit;
      for (const s of this.windows) s.alpha = lit;
    }
    if (this.running) flow(time, this.sun, this.dark, this.gleam, wind.power * wind.way);
    const h = toPicture(hero.x, hero.y);
    for (const c of this.crowns) {
      const seen = this.stage.sees(c.x, c.y, 60);
      if (c.s.visible !== seen) c.s.visible = seen;
      if (!seen) continue;
      // One always sees oneself, and a little of the way around
      const near = Math.hypot((c.x - h.x) / 1.5, c.y + 6 - (h.y - 14));
      const want = near < 38 ? 0.12 : near < 62 ? 0.12 + ((near - 38) / 24) * 0.84 : 0.96;
      c.s.alpha += (want - c.s.alpha) * 0.12;
    }
    const noon = Math.max(0, 1 - this.dark * 2.4);
    for (const q of this.shafts) q.s.alpha = noon * (0.25 + 0.1 * Math.sin(time * 0.5 + q.seed));
    for (const l of this.lively) {
      if (!l.s.parent) continue;
      const next = l.f.at('idle', 0, time + l.seed).body;
      if (l.s.texture !== next) l.s.texture = next;
    }
    for (const t of this.standing) {
      if (t.netted) {
        if (!t.s.parent) continue;
      } else {
        const seen = this.stage.sees(t.x, t.y - t.h / 2, Math.max(t.w, t.h / 2) + 8);
        if (t.s.visible !== seen) t.s.visible = seen;
        if (!seen || !t.tall) continue;
      }
      // A crown that would hide the hero turns glassy
      const covers = t.y > h.y && Math.abs(t.x - h.x) < t.w * 0.8 && h.y - 12 > t.y - t.h && (t.low === undefined || h.y - 26 < t.low);
      const want = covers ? 0.38 : 1;
      if (t.s.alpha !== want) t.s.alpha = Math.abs(t.s.alpha - want) < 0.05 ? want : t.s.alpha + (want - t.s.alpha) * 0.16;
    }
    this.mist?.tilePosition.set(time * 5, Math.sin(time * 0.2) * 12);
    for (const l of this.lava) {
      if (l.slow) {
        const x = Math.floor(time * 3);
        const y = Math.floor(Math.sin(time * 0.5) * 5 + time * 1.6);
        // Every part of the sea shows its own piece of the same waves
        const [ox, oy] = [l.base.position.x, l.base.position.y];
        l.base.tilePosition.set(x - ox, y - oy);
        l.glow.tilePosition.set(x - ox, y - oy);
        l.glow.alpha = this.theme.pale ? 0.35 : 0.5;
        continue;
      }
      const x = Math.floor(time * 2.2);
      const y = Math.floor(time * 5);
      l.base.tilePosition.set(x, y);
      l.glow.tilePosition.set(x, y);
      l.glow.alpha = 0.34 + Math.sin(time * 1.3 + l.base.x) * 0.08;
    }
    for (const f of this.poles) {
      if (!this.stage.sees(f.x, f.y - 40, 60)) continue;
      const set = this.waving.get(f.kind)!;
      const t = set[Math.floor(time * 8 + f.seed) % set.length]!;
      fire.draw(t, Math.round(f.x), Math.round(f.y), { ax: 3.5 / t.width, ay: 1, z: f.z });
    }
    for (const f of this.fires) {
      const p = toPicture(f.x, f.y, f.z);
      if (!this.stage.sees(p.x, p.y, 40)) continue;
      const set = this.art.flames[f.size];
      const t = set[Math.floor(time * 11 + f.seed) % set.length]!;
      fire.draw(t, Math.round(p.x), Math.round(p.y) + 2, { ay: 1, z: toPicture(f.x, f.y).y + 4 });
      glow.draw(t, Math.round(p.x), Math.round(p.y) + 2, { ay: 1, alpha: 0.75, z: toPicture(f.x, f.y).y + 4 });
    }
    for (const l of this.lights) this.drawLight(l, time, lights);
  }

  private blown = -1;
  private glowing = -1;
  /** How much sun there is on the water, and the colour of the sky in it. */
  sun = 1;
  gleam: [number, number, number] = [0.6, 0.75, 0.9];
  /** Outdoors, fires and lamps reach further once it is dark. 0 by day, 1 at night. */
  dark = 0;

  drawLight(l: Light, time: number, lights: Batch): void {
    if (l.night && this.dark < 0.12) return;
    const p = toPicture(l.x, l.y, l.z);
    const reach = l.r * TW * (1 + this.dark * 0.3);
    if (!this.stage.sees(p.x, p.y, reach)) return;
    const seed = l.x * 3.1 + l.y * 7.7;
    const f = l.flicker * (settings.quality === 'low' ? 0.5 : 1);
    const wave = 1 - f * 0.1 + f * 0.1 * (Math.sin(time * 9.1 + seed) * 0.6 + Math.sin(time * 23.7 + seed * 2) * 0.4);
    const size = (reach * 2 * wave) / 96;
    lights.draw(this.art.light, p.x, p.y, { sx: size, sy: size * 0.82, tint: l.colour, alpha: Math.min(1, l.power * wave * (l.night ? Math.min(1, this.dark * 1.4) : 1) * (1 + this.dark * 0.5) * (this.theme.snow ? 0.5 : 1)) });
  }
}
