import { cast, inCast } from '../core/cast';
import { dressOf, type Character } from '../core/character';
import { bake, type Shape } from './bake';
import { figureDef, heroDef, type FigureDef } from './defs';
import { hero, measure } from './hero';
import { EXTRA_CLIPS, PERSON_CLIPS, personPose } from './skeleton';

/** One move of one figure, for the great films: any size, from any side, and from any height. */
export interface ReelJob {
  who: string | Character;
  clip: string;
  /** Which way it looks: 0 towards us, a quarter turn to the right. */
  facing: number;
  /** How far the camera looks down, in radians. The game itself uses 0.42. */
  camera: number;
  /** Pixels for a metre. */
  ppm: number;
  /** 2 takes every second picture. */
  step: number;
  outline?: boolean;
  /** The tall figure with a painted face, as in the portraits: for whoever is seen from very near. */
  fine?: boolean;
}
export interface ReelPicture {
  w: number;
  h: number;
  n: number;
  px: Uint8ClampedArray;
  glow: Uint8ClampedArray | null;
  ox: number;
  oy: number;
  ppm: number;
  fps: number;
  loop: boolean;
}

/** Somebody from the cast as the portraits show them, but whole, and in any pose. */
function near(job: ReelJob): Pick<FigureDef, 'w' | 'h' | 'ox' | 'oy' | 'ppm' | 'clips' | 'shapes'> {
  if (typeof job.who === 'string' && !inCast(job.who)) return figureDef(job.who);
  const c = typeof job.who === 'string' ? cast(job.who) : job.who;
  const tall = measure(c).top;
  const half = Math.ceil(tall * 0.95 * 20);
  const { armed = false } = dressOf(c);
  return { w: half * 2, h: Math.ceil(tall * 1.62 * 20), ox: half, oy: Math.ceil(tall * 1.32 * 20), ppm: 20, clips: { ...PERSON_CLIPS, ...EXTRA_CLIPS }, shapes: (clip, t, f): Shape[] => hero(c, personPose(clip, t, f), { fine: true, armed }) };
}

export function reel(job: ReelJob): ReelPicture {
  const def = job.fine ? near(job) : typeof job.who === 'string' ? figureDef(job.who) : heroDef(job.who);
  const k = job.ppm / def.ppm;
  const [w, h, ox, oy] = [Math.ceil(def.w * k), Math.ceil(def.h * k), Math.round(def.ox * k), Math.round(def.oy * k)];
  // People can do more than their chapter needs: sit down, cheer, pray
  const clip = def.clips[job.clip] ?? (typeof job.who === 'string' && !inCast(job.who) ? undefined : (PERSON_CLIPS[job.clip] ?? EXTRA_CLIPS[job.clip])) ?? def.clips.idle!;
  const name = clip === def.clips.idle ? 'idle' : job.clip;
  const list = [];
  for (let f = 0; f < clip.frames; f += job.step) list.push(bake(def.shapes(name, f / clip.frames, f), { w, h, ox, oy, ppm: job.ppm, facing: job.facing, camera: job.camera, outline: job.outline === false ? null : undefined }));
  // Everything that is empty in all of the pictures is cut away. The feet stay in the middle, so that it can be turned round
  let [x0, x1, y0, y1] = [w, -1, h, -1];
  for (const p of list) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p.px[(y * w + x) * 4 + 3]) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0) [x0, x1, y0, y1] = [ox, ox, oy, oy];
  const half = Math.max(ox - x0, x1 - ox) + 1;
  const [W, H, n] = [half * 2, y1 - y0 + 1, list.length];
  const px = new Uint8ClampedArray(W * n * H * 4);
  const shines = list.some((p) => p.glow);
  const glow = shines ? new Uint8ClampedArray(W * n * H * 4) : null;
  for (const [i, p] of list.entries()) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = ox - half + x;
    if (sx < 0 || sx >= w) continue;
    const a = ((y0 + y) * w + sx) * 4;
    const b = (y * W * n + i * W + x) * 4;
    for (let c = 0; c < 4; c++) px[b + c] = p.px[a + c]!;
    if (glow && p.glow) for (let c = 0; c < 4; c++) glow[b + c] = p.glow[a + c]!;
  }
  return { w: W, h: H, n, px, glow, ox: half, oy: oy - y0, ppm: job.ppm, fps: clip.fps / job.step, loop: clip.loop };
}
