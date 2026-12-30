import { Graphics, Rectangle, Sprite, Texture, TilingSprite } from 'pixi.js';
import { single } from '../art/atlas';
import type { EffectArt } from '../art/effects';
import type { Figure } from '../art/figures';
import { paintFloor, paintLava, paintRune, paintWalls, THEMES, TH, TW, type Theme } from '../art/tiles';
import { hash2 } from '../core/rng';
import { settings } from '../core/settings';
import { toPicture } from '../core/space';
import type { GameMap, MapObject } from '../world/map';
import { glowOf, pack } from '../art/atlas';
import { bush, mushroom, paintMeadow, paintMist, rock, tree, tuft, type Plant } from '../art/wilds';
import type { Batch } from './batch';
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
}

const FIRELIGHT = 0xffa466;
const LAVALIGHT = 0xff4a2a;

/** Builds everything that does not move: floor, walls, lava, braziers, statues and their lights. */
export class Scenery {
  readonly theme: Theme;
  readonly lights: Light[] = [];
  private readonly fires: { x: number; y: number; z: number; size: 'small' | 'medium' | 'large'; seed: number }[] = [];
  private readonly standing: { s: Sprite; x: number; y: number; w: number; h: number; tall: boolean }[] = [];
  private mist: TilingSprite | null = null;
  private readonly lava: { base: TilingSprite; glow: TilingSprite }[] = [];

  constructor(
    private readonly stage: Stage,
    readonly map: GameMap,
    private readonly art: EffectArt,
    props: Record<string, Figure>,
    seed: number,
  ) {
    this.theme = THEMES[map.data.theme] ?? THEMES.dungeon!;
    stage.ambient = this.theme.ambient;
    if (map.data.grow) this.meadow();
    else {
      this.floor(seed);
      this.pools();
      this.walls(seed);
    }
    this.objects(props);
  }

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
    this.spread(single(paintMeadow(this.map)));
    const make: Record<string, (kind: string, look: number) => Plant> = { tree, bush, tuft, rock: (_, l) => rock(l), mushroom: (_, l) => mushroom(l) };
    const plants = this.map.data.objects.filter((o) => make[o.type]);
    const id = (o: MapObject): string => `${o.type}|${o.kind ?? ''}|${o.look}`;
    const pictures = new Map<string, Plant>();
    for (const o of plants) if (!pictures.has(id(o))) pictures.set(id(o), make[o.type]!(String(o.kind ?? ''), Number(o.look)));
    const textures = pack([...pictures.values()]);
    const sheet = new Map([...pictures.keys()].map((k, i) => [k, textures[i]!]));
    for (const o of plants) {
      const pic = pictures.get(id(o))!;
      const p = toPicture(o.x, o.y);
      const s = new Sprite(sheet.get(id(o))!);
      // Every second one is mirrored, so the woods do not repeat
      const flip = hash2(Math.floor(o.x * 9), Math.floor(o.y * 9), 4) > 0.5 && o.type !== 'rock' ? -1 : 1;
      s.anchor.set(pic.ox / pic.w, pic.oy / pic.h);
      s.scale.x = flip;
      s.position.set(Math.round(p.x), Math.round(p.y));
      s.zIndex = p.y;
      this.stage.sorted.addChild(s);
      this.standing.push({ s, x: p.x, y: p.y, w: pic.w / 2, h: pic.h, tall: o.type === 'tree' });
    }
    if (settings.quality !== 'low') {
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
    const { map } = this;
    const picture = paintLava();
    const base = single(picture);
    const hot = single(glowOf(picture)!);
    const done = new Set<number>();
    for (let y = 0; y < map.h; y++) {
      for (let x = 0; x < map.w; x++) {
        if (map.cell(x, y) !== 'lava' || done.has(y * map.w + x)) continue;
        let w = 1;
        while (map.cell(x + w, y) === 'lava' && !done.has(y * map.w + x + w)) w++;
        let h = 1;
        const full = (yy: number): boolean => Array.from({ length: w }, (_, i) => map.cell(x + i, yy) === 'lava').every(Boolean);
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
        this.lava.push({ base: a, glow: b });
        // A dark lip along the top edge gives the channel depth
        const lip = new Graphics().rect(x * TW, y * TH, w * TW, 5).fill({ color: 0x1a0812, alpha: 0.75 }).rect(x * TW, y * TH + 5, w * TW, 2).fill({ color: 0x4a1018, alpha: 0.6 });
        this.stage.ground.addChild(lip);
        for (let j = 1; j < h; j += 3) this.lights.push({ x: x + w / 2, y: y + j, z: 0, r: 5.2, colour: LAVALIGHT, power: 0.72, flicker: 0.25 });
      }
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

  private objects(props: Record<string, Figure>): void {
    const H = this.theme.wallHeight;
    for (const o of this.map.data.objects) {
      const p = toPicture(o.x, o.y);
      const put = (id: string): void => {
        const f = props[id]!;
        const frame = f.at('idle', 0, 0);
        const s = new Sprite(frame.body);
        s.anchor.set(f.def.ox / f.def.w, f.def.oy / f.def.h);
        s.position.set(Math.round(p.x), Math.round(p.y));
        s.zIndex = p.y + 3;
        this.stage.sorted.addChild(s);
        if (frame.glow) {
          const g = new Sprite(frame.glow);
          g.anchor.copyFrom(s.anchor);
          g.position.copyFrom(s.position);
          g.blendMode = 'add';
          g.zIndex = p.y + 3;
          this.stage.glow.addChild(g);
        }
        const shade = new Sprite(this.art.shadow);
        shade.anchor.set(0.5);
        shade.position.set(Math.round(p.x), Math.round(p.y));
        shade.scale.set({ brazier: 0.8, lamp: 0.6, tent: 2, cart: 2, waystone: 0.8, campfire: 1, board: 1.6, hay: 1.1, pots: 0.9 }[id] ?? 1.5);
        this.stage.shadows.addChild(shade);
      };
      if (o.type === 'brazier') {
        put('brazier');
        this.fires.push({ x: o.x, y: o.y, z: 0.86, size: 'medium', seed: this.fires.length * 3 });
        this.lights.push({ x: o.x, y: o.y, z: 0.6, r: 6.2, colour: FIRELIGHT, power: 1, flicker: 1 });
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
      } else if (['log', 'statue', 'board', 'hay', 'pots'].includes(o.type)) put(o.type);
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
      else if (o.type === 'banner') this.banner(p.x, p.y - H + 7);
      else if (o.type === 'chains') this.chains(p.x, p.y - H + 6);
      else if (o.type === 'bones') this.bones(p.x, p.y, o.x);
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

  /** The new banner of Reichtonia: a gold phoenix on purple. */
  private banner(x: number, y: number): void {
    const g = new Graphics();
    const X = Math.round(x) - 10;
    const Y = Math.round(y);
    g.rect(X - 2, Y - 1, 24, 2).fill(0xd9a94a);
    for (let i = 0; i < 20; i++) {
      const tail = 27 - Math.round(Math.abs(i - 9.5) * -0.55 + 4);
      g.rect(X + i, Y + 1, 1, tail).fill(i % 7 < 2 ? 0x4c2380 : i % 7 < 5 ? 0x6a34ad : 0x5a2a96);
    }
    g.rect(X, Y + 1, 1, 24).fill(0xe0b04c).rect(X + 19, Y + 1, 1, 24).fill(0xe0b04c);
    const bird = ['....yy....', '...yyyy...', 'y...yy...y', 'yy.yyyy.yy', '.yyyyyyyy.', '..yyyyyy..', '...yyyy...', '..y.yy.y..', '.y..yy..y.', '....yy....'];
    bird.forEach((row, j) => [...row].forEach((c, i) => c === 'y' && g.rect(X + 5 + i, Y + 6 + j, 1, 1).fill(j < 4 ? 0xffdf8a : 0xe8a83c)));
    g.zIndex = y + 60;
    this.stage.sorted.addChild(g);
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

  /** Moves the lava, the fires and the lights. */
  draw(time: number, fire: Batch, glow: Batch, lights: Batch, hero: { x: number; y: number }): void {
    const h = toPicture(hero.x, hero.y);
    for (const t of this.standing) {
      const seen = this.stage.sees(t.x, t.y - t.h / 2, 46);
      if (t.s.visible !== seen) t.s.visible = seen;
      if (!seen || !t.tall) continue;
      // A crown that would hide the hero turns glassy
      const covers = t.y > h.y && Math.abs(t.x - h.x) < t.w * 0.8 && h.y - 12 > t.y - t.h;
      const want = covers ? 0.38 : 1;
      if (t.s.alpha !== want) t.s.alpha = Math.abs(t.s.alpha - want) < 0.05 ? want : t.s.alpha + (want - t.s.alpha) * 0.16;
    }
    this.mist?.tilePosition.set(time * 5, Math.sin(time * 0.2) * 12);
    for (const l of this.lava) {
      const x = Math.floor(time * 2.2);
      const y = Math.floor(time * 5);
      l.base.tilePosition.set(x, y);
      l.glow.tilePosition.set(x, y);
      l.glow.alpha = 0.34 + Math.sin(time * 1.3 + l.base.x) * 0.08;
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

  /** Outdoors, fires and lamps reach further once it is dark. 0 by day, 1 at night. */
  dark = 0;

  drawLight(l: Light, time: number, lights: Batch): void {
    const p = toPicture(l.x, l.y, l.z);
    const reach = l.r * TW * (1 + this.dark * 0.3);
    if (!this.stage.sees(p.x, p.y, reach)) return;
    const seed = l.x * 3.1 + l.y * 7.7;
    const f = l.flicker * (settings.quality === 'low' ? 0.5 : 1);
    const wave = 1 - f * 0.1 + f * 0.1 * (Math.sin(time * 9.1 + seed) * 0.6 + Math.sin(time * 23.7 + seed * 2) * 0.4);
    const size = (reach * 2 * wave) / 96;
    lights.draw(this.art.light, p.x, p.y, { sx: size, sy: size * 0.82, tint: l.colour, alpha: Math.min(1, l.power * wave * (1 + this.dark * 0.5)) });
  }
}
