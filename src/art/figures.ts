import { Assets, Rectangle, Texture } from 'pixi.js';
import overrides from '../../data/art.json';
import type { Character } from '../core/character';
import { settings } from '../core/settings';
import { unfold } from './atlas';
import { DOWN, figureDef, FIGURES, heroDef, SIDE, thinned, UP, type FigureDef, type Side } from './defs';
import { studio } from './studio';

export { DOWN, FIGURES, heroDef, SIDE, UP, type FigureDef, type Side };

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

  /** Gives the memory of its pictures back. Should somebody ask for one again after all, it still works. */
  release(): void {
    const sources = new Set([...this.frames.values()].flatMap((l) => l.flatMap((f) => (f.glow ? [f.body.source, f.glow.source] : [f.body.source]))));
    for (const s of sources) s.unload();
  }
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

/** Sculpts every frame of a figure in the background. If data/art.json names an image file for it, that is used instead. */
export async function makeFigure(who: string | Character): Promise<Figure> {
  const full = typeof who === 'string' ? figureDef(who) : heroDef(who);
  const thin = settings.quality === 'low';
  const def = thin ? { ...full, clips: Object.fromEntries(Object.entries(full.clips).map(([k, c]) => [k, thinned(c)])) } : full;
  const custom = (overrides as Record<string, string>)[def.id];
  if (custom) return fromImage(full, custom);
  const sheet = await studio.figure(who, thin);
  const textures = unfold(sheet);
  const frames = new Map<string, Frame[]>();
  for (const { name, steps } of sheet.moves) frames.set(name, steps.map(([body, glow]) => ({ body: textures[body]!, glow: glow < 0 ? null : textures[glow]! })));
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
