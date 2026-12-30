import { board, campfire, cart, hay, lamp, log, pots, tent, trader, waystone } from './camp';
import { Assets, Rectangle, Texture } from 'pixi.js';
import overrides from '../../data/art.json';
import { glowOf, pack, type Bytes } from './atlas';
import { bake, type Shape } from './bake';
import { brazier, hellThrall, HOUND_CLIPS, hound, imp, knightStatue } from './demons';
import { person, type PersonLook } from './people';
import { PERSON_CLIPS, personPose, type Clip } from './skeleton';

/** Every moving thing is drawn from three sides. Facing left is the right side, flipped. */
export type Side = 0 | 1 | 2;
export const DOWN: Side = 0;
export const SIDE: Side = 1;
export const UP: Side = 2;
const FACING = [0, Math.PI / 2, Math.PI] as const;

export interface FigureDef {
  id: string;
  w: number;
  h: number;
  ox: number;
  oy: number;
  ppm: number;
  clips: Record<string, Clip>;
  shapes(clip: string, t: number, frame: number): Shape[];
  sides?: readonly Side[];
}

export interface Frame {
  body: Texture;
  glow: Texture | null;
}

/** A finished set of pictures for one kind of character. */
export class Figure {
  constructor(
    readonly def: Pick<FigureDef, 'id' | 'w' | 'h' | 'ox' | 'oy' | 'clips'>,
    private readonly frames: Map<string, Frame[]>,
  ) {}

  has(clip: string): boolean {
    return clip in this.def.clips;
  }

  /** The picture for a move, a number of seconds after it started. */
  at(clip: string, side: Side, seconds: number): Frame {
    const name = this.has(clip) ? clip : 'idle';
    const c = this.def.clips[name]!;
    const n = Math.floor(seconds * c.fps);
    const i = c.loop ? n % c.frames : Math.min(n, c.frames - 1);
    const list = this.frames.get(`${name}/${side}`) ?? this.frames.get(`${name}/0`)!;
    return list[i]!;
  }
}

let breath = 0;
/** Lets the page breathe during long work, so the loading bar moves and the phone does not freeze. */
export async function rest(): Promise<void> {
  if (performance.now() - breath < 14) return;
  await new Promise((r) => setTimeout(r));
  breath = performance.now();
}

/** Sculpts every frame of a figure. If data/art.json names an image file for it, that is used instead. */
export async function makeFigure(def: FigureDef): Promise<Figure> {
  const custom = (overrides as Record<string, string>)[def.id];
  if (custom) return fromImage(def, custom);
  const names: string[] = [];
  const pictures: Bytes[] = [];
  const glowAt: (number | null)[] = [];
  for (const [clip, c] of Object.entries(def.clips)) {
    for (const side of def.sides ?? ([DOWN, SIDE, UP] as const)) {
      for (let f = 0; f < c.frames; f++) {
        const p = bake(def.shapes(clip, f / c.frames, f), { ...def, facing: FACING[side] });
        names.push(`${clip}/${side}`);
        const glow = glowOf(p);
        pictures.push(p);
        if (glow) {
          glowAt.push(pictures.length);
          pictures.push(glow);
          names.push('');
        } else glowAt.push(null);
        await rest();
      }
    }
  }
  const textures = pack(pictures);
  const frames = new Map<string, Frame[]>();
  let k = 0;
  names.forEach((name, i) => {
    if (!name) return;
    const g = glowAt[k++]!;
    const list = frames.get(name) ?? [];
    list.push({ body: textures[i]!, glow: g === null ? null : textures[g]! });
    frames.set(name, list);
  });
  return new Figure(def, frames);
}

/**
 * Loads hand-made art. The image is a grid: one row for each move and side, in the order they are listed in the
 * game (down, side, up), and one column for each frame.
 */
async function fromImage(def: FigureDef, file: string): Promise<Figure> {
  const sheet = await Assets.load<Texture>({ src: `${import.meta.env.BASE_URL}art/${file}`, data: { scaleMode: 'nearest' } });
  const frames = new Map<string, Frame[]>();
  let row = 0;
  for (const [clip, c] of Object.entries(def.clips)) {
    for (const side of def.sides ?? ([DOWN, SIDE, UP] as const)) {
      const list: Frame[] = [];
      for (let f = 0; f < c.frames; f++) list.push({ body: new Texture({ source: sheet.source, frame: new Rectangle(f * def.w, row * def.h, def.w, def.h) }), glow: null });
      frames.set(`${clip}/${side}`, list);
      row++;
    }
  }
  return new Figure(def, frames);
}

const STILL: Record<string, Clip> = { idle: { frames: 1, fps: 1, loop: true } };

export function personDef(id: string, look: PersonLook): FigureDef {
  return { id, w: 52, h: 52, ox: 26, oy: 43, ppm: 17.5, clips: PERSON_CLIPS, shapes: (c, t, f) => person(look, personPose(c, t, f)) };
}

/** Everything that is not a person. */
export const FIGURES: Record<string, FigureDef> = {
  imp: { id: 'imp', w: 58, h: 56, ox: 29, oy: 43, ppm: 22.5, clips: PERSON_CLIPS, shapes: (c, t, f) => imp(personPose(c, t, f)) },
  hell_thrall: { id: 'hell_thrall', w: 68, h: 66, ox: 34, oy: 54, ppm: 21, clips: PERSON_CLIPS, shapes: (c, t, f) => hellThrall(personPose(c, t, f), 0) },
  hell_thrall_2: { id: 'hell_thrall_2', w: 68, h: 66, ox: 34, oy: 54, ppm: 20, clips: PERSON_CLIPS, shapes: (c, t, f) => hellThrall(personPose(c, t, f), 1) },
  hell_thrall_3: { id: 'hell_thrall_3', w: 68, h: 66, ox: 34, oy: 54, ppm: 22, clips: PERSON_CLIPS, shapes: (c, t, f) => hellThrall(personPose(c, t, f), 2) },
  hellhound: { id: 'hellhound', w: 90, h: 80, ox: 45, oy: 58, ppm: 20, clips: HOUND_CLIPS, shapes: (c, t, f) => hound(c, t, f, false) },
  gravemaw: { id: 'gravemaw', w: 210, h: 200, ox: 105, oy: 150, ppm: 52, clips: HOUND_CLIPS, shapes: (c, t, f) => hound(c, t, f, true) },
  statue: { id: 'statue', w: 52, h: 76, ox: 26, oy: 64, ppm: 16, clips: STILL, sides: [DOWN], shapes: () => knightStatue() },
  tent: { id: 'tent', w: 60, h: 48, ox: 30, oy: 32, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => tent() },
  cart: { id: 'cart', w: 52, h: 56, ox: 26, oy: 44, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => cart() },
  lamp: { id: 'lamp', w: 24, h: 40, ox: 10, oy: 34, ppm: 18, clips: STILL, sides: [DOWN], shapes: () => lamp() },
  waystone: { id: 'waystone', w: 24, h: 44, ox: 12, oy: 36, ppm: 18, clips: STILL, sides: [DOWN], shapes: () => waystone() },
  campfire: { id: 'campfire', w: 28, h: 24, ox: 14, oy: 14, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => campfire() },
  board: { id: 'board', w: 48, h: 52, ox: 24, oy: 40, ppm: 19, clips: STILL, sides: [DOWN], shapes: () => board() },
  hay: { id: 'hay', w: 36, h: 28, ox: 18, oy: 20, ppm: 19, clips: STILL, sides: [DOWN], shapes: () => hay() },
  pots: { id: 'pots', w: 32, h: 30, ox: 16, oy: 20, ppm: 18, clips: STILL, sides: [DOWN], shapes: () => pots() },
  trader: { id: 'trader', w: 58, h: 60, ox: 29, oy: 48, ppm: 17, clips: { idle: { frames: 4, fps: 4, loop: true } }, shapes: (_, t, f) => trader(t, f) },
  log: { id: 'log', w: 36, h: 18, ox: 18, oy: 12, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => log() },
  brazier: { id: 'brazier', w: 32, h: 32, ox: 16, oy: 26, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => brazier() },
};
