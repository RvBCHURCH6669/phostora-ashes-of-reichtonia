import { studio } from '../art/studio';
import type { Character } from '../core/character';
import { settings } from '../core/settings';
import type { Crowd, Put } from './crowd';
import type { V3 } from './maths';
import type { Reel, Sheet } from './sheet';

/** Seen from the front, from the side (looking right), and from behind. */
export type Way = 'd' | 's' | 'u';
const FACING = { d: 0, s: Math.PI / 2, u: Math.PI } as const;
/** One move, from up to three sides. */
export interface Move {
  d: Reel;
  s: Reel;
  u: Reel;
  fps: number;
  n: number;
  loop: boolean;
}
export type Kind = Record<string, Move>;

/** Has everybody drawn who appears in a film, in the background, and finds them again on the sheet. */
export class Troupe {
  private readonly jobs: Promise<void>[] = [];
  private readonly list: { name: string; clip: string; ways: Way[]; fps: number; n: number; loop: boolean }[] = [];
  private readonly kinds = new Map<string, Kind>();
  constructor(private readonly sheet: Sheet, private readonly moved: () => void = () => undefined) {}

  /** `clips`: which moves, and from which sides, such as { walk: 'dsu', attack: 's' }. `ppm` is how fine they are drawn. */
  add(name: string, who: string | Character, clips: Record<string, string>, o: { ppm?: number; camera?: number; step?: number; turn?: number; outline?: boolean; fine?: boolean } = {}): this {
    const weak = settings.quality === 'low';
    const ppm = (o.ppm ?? 17) * (weak ? 0.7 : 1);
    for (const [clip, ways] of Object.entries(clips)) {
      const entry = { name, clip, ways: [...ways] as Way[], fps: 0, n: 1, loop: true };
      this.list.push(entry);
      for (const way of entry.ways) this.jobs.push(studio.reel({ who, clip, facing: FACING[way] + (o.turn ?? 0), camera: o.camera ?? 0.24, ppm, step: o.step ?? (weak ? 2 : 1), outline: o.outline, fine: o.fine }).then((r) => {
        if (!r) return;
        this.sheet.add(`${name}/${clip}/${way}`, r);
        Object.assign(entry, { fps: r.fps, n: r.n, loop: r.loop });
        this.moved();
      }));
    }
    return this;
  }
  async ready(): Promise<void> {
    await Promise.all(this.jobs);
  }
  /** After the sheet is finished. */
  kind(name: string): Kind {
    let k = this.kinds.get(name);
    if (k) return k;
    k = {};
    for (const e of this.list) if (e.name === name) {
      const at = (w: Way): Reel => this.sheet.get(`${name}/${e.clip}/${e.ways.includes(w) ? w : e.ways[0]!}`);
      k[e.clip] = { d: at('d'), s: at('s'), u: at('u'), fps: e.fps, n: e.n, loop: e.loop };
    }
    if (!Object.keys(k).length) throw new Error(`Nobody called "${name}" plays in this film.`);
    this.kinds.set(name, k);
    return k;
  }
}

/** Somebody in a film. `a` is where they look, as on the maps: 0 is east, a quarter turn is south. */
export interface Unit {
  k: Kind;
  m: Move;
  x: number;
  y: number;
  z: number;
  a: number;
  /** When this move began, and how fast it goes. */
  since: number;
  rate: number;
  size: number;
  tint: number;
  alpha: number;
  glow: number;
}
export function unit(k: Kind, clip: string, x: number, z: number, a: number, o: Partial<Unit> = {}): Unit {
  return { k, m: k[clip] ?? Object.values(k)[0]!, x, y: 0, z, a, since: 0, rate: 1, size: 1, tint: 0xffffff, alpha: 1, glow: 0, ...o };
}
/** Begins another move, unless it is already going on. */
export function play(u: Unit, clip: string, time: number, rate = 1, again = false): void {
  const m = u.k[clip];
  if (!m || (u.m === m && !again)) return void (u.rate = rate);
  u.m = m;
  u.since = time;
  u.rate = rate;
}
/** Which side of somebody one sees, and whether the picture has to be turned round. */
export function side(a: number, right: V3, ahead: V3): { way: Way; flip: boolean } {
  const x = Math.cos(a);
  const z = Math.sin(a);
  const across = x * right[0] + z * right[2];
  const away = (x * ahead[0] + z * ahead[2]) / (Math.sqrt(ahead[0] * ahead[0] + ahead[2] * ahead[2]) || 1);
  if (Math.abs(across) > Math.abs(away) * 0.8) return { way: 's', flip: across < 0 };
  return { way: away > 0 ? 'u' : 'd', flip: false };
}
const put: Put = {};
/** Puts somebody among the others, as they look at this moment. */
export function show(c: Crowd, u: Unit, time: number, right: V3, ahead: V3): void {
  const { m } = u;
  const { way, flip } = side(u.a, right, ahead);
  const f = Math.floor((time - u.since) * m.fps * u.rate);
  put.phase = m.loop ? ((f % m.n) + m.n) % m.n : Math.min(m.n - 1, Math.max(0, f));
  put.flip = flip;
  put.size = u.size;
  put.tint = u.tint;
  put.alpha = u.alpha;
  put.glow = u.glow;
  c.put(m[way], u.x, u.y, u.z, put);
}
