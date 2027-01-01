import data from '../../data/films.json';
import type { Score } from '../audio/score';
import type { Character } from '../core/character';
import { handheld, settings } from '../core/settings';
import { t } from '../core/strings';
import type { Eye, Lens, Mood } from './lens';
import { between } from './lens';
import { add3, clamp, cross, lerp, mix3, mul3, smooth, sub3, unit3, type V3 } from './maths';

/** What a film can ask of the game around it. */
export interface Booth {
  music(id: string): void;
  /** Hooves and wheels in a hurry: 0 is silence, 1 runs for its life. */
  wheels(k: number): void;
  /** Somebody plays the pipes for one who is not there any more. */
  pipes(): void;
  /** Words below the picture, or nothing. */
  caption(words: string | null): void;
  /** The name of a place, in large letters. */
  news(title: string, line: string): void;
  /** The player's hero, as they are dressed now. */
  readonly hero: Character | null;
  /** Shakes the controller or the phone. */
  buzz(power: number, ms: number): void;
  readonly sound: Score;
}
type Units = Record<string, Record<string, Record<'low' | 'phone' | 'medium' | 'high', number>>>;
/** How many of something a film shows on this device. The numbers are in data/films.json. */
export function many(film: string, what: string): number {
  const n = (data.units as Units)[film]?.[what];
  if (!n) throw new Error(`data/films.json does not say how many "${what}" there are in "${film}".`);
  return settings.quality === 'low' ? n.low : handheld() ? Math.min(n.phone, n[settings.quality]) : n[settings.quality];
}

/** Where the camera is and what it looks at, at one moment of a shot. */
export interface Key {
  eye: V3;
  aim: V3;
  fov?: number;
  roll?: number;
  /** The second of the shot at which the camera is here. Either every key of a shot has one, or none. */
  at?: number;
}
export interface Shot {
  /** How many seconds it lasts. */
  long: number;
  keys: readonly Key[];
  /** 'drift' moves evenly, 'soft' starts and ends slowly, 'rush' gets faster, 'settle' gets slower. */
  ease?: 'drift' | 'soft' | 'rush' | 'settle';
  /** How much the camera breathes. */
  sway?: number;
  /** How far pictures lean back in this shot. */
  lean?: number;
  /** Nobody is drawn nearer to the camera than this. */
  near?: number;
}
/** Something that happens at a moment. */
export type Cue = readonly [number, () => void];
/** A number that changes over time: moment, value, moment, value. In between it goes evenly. */
export type Track = readonly (readonly [number, number])[];
export function along(track: Track, time: number): number {
  let last = track[0]!;
  if (time <= last[0]) return last[1];
  for (const q of track) {
    if (time < q[0]) return lerp(last[1], q[1], (time - last[0]) / (q[0] - last[0]));
    last = q;
  }
  return last[1];
}

const EASE = {
  drift: (k: number): number => k,
  soft: smooth,
  rush: (k: number): number => k * k,
  settle: (k: number): number => 1 - (1 - k) ** 2.2,
};

/**
 * One great film: shots for the camera, moods for light and air, cues for everything that happens, and a time that can run
 * slower or faster. What is to be seen, every film builds for itself.
 */
export abstract class Film {
  /** Seconds of the film, not of the clock: slow motion makes them longer. */
  time = 0;
  protected abstract readonly shots: readonly Shot[];
  protected abstract readonly moods: readonly (readonly [number, Mood])[];
  protected readonly cues: Cue[] = [];
  /** Black over the picture: 1 is black. */
  protected fades: Track = [[0, 1], [0.8, 0]];
  /** How fast time runs. */
  protected pace: Track = [[0, 1]];
  private cue = 0;
  private quake = 0;
  private blink = 0;
  private blinkFor = 1;
  /** Where the camera is now, for everything that turns towards it. */
  protected now: Eye & { right: V3; ahead: V3 } = { eye: [0, 0, 0], aim: [0, 0, -1], fov: 40, roll: 0, right: [1, 0, 0], ahead: [0, 0, -1] };
  /** For the tests: how many there are of each side. */
  readonly count: Record<string, number> = {};
  constructor(protected readonly lens: Lens, protected readonly booth: Booth) {}

  /** Everything the film needs. It takes a moment and happens while the screen is still black. */
  abstract build(moved: () => void): Promise<void>;
  protected step(_dt: number): void {}

  get seconds(): number {
    return this.shots.reduce((n, s) => n + s.long, 0);
  }
  get done(): boolean {
    return this.time >= this.seconds;
  }

  protected shake(power: number, buzz = power > 5): void {
    this.quake = Math.max(this.quake, power * settings.shake);
    if (buzz) this.booth.buzz(clamp(power / 12), 120 + power * 30);
  }
  protected flash(k: number, seconds: number, colour: V3 = [1, 0.94, 0.82]): void {
    this.blink = k;
    this.blinkFor = seconds;
    this.lens.veil.flashColour = colour;
  }
  /** Words from data/strings.json, for so many seconds. */
  protected say(at: number, key: string, seconds: number): void {
    this.cues.push([at, () => this.booth.caption(t(key))], [at + seconds, () => this.booth.caption(null)]);
  }

  private look(): Eye {
    let [from, i] = [0, 0];
    while (i < this.shots.length - 1 && this.time >= from + this.shots[i]!.long) from += this.shots[i++]!.long;
    const s = this.shots[i]!;
    const n = s.keys.length - 1;
    if (s.keys[0]!.at !== undefined) return this.glide(s, this.time - from);
    const e = EASE[s.ease ?? 'soft'](clamp((this.time - from) / s.long)) * n;
    const j = Math.min(Math.max(0, n - 1), Math.floor(e));
    const k = n ? e - j : 0;
    const key = (q: number): Key => s.keys[clamp(q, 0, n)]!;
    const [a, b, c, d] = [key(j - 1), key(j), key(j + 1), key(j + 2)];
    // A curve through all the places, so that the camera never turns a corner
    const curve = (w: V3, x: V3, y: V3, z: V3): V3 => [0, 1, 2].map((q) => 0.5 * (2 * x[q]! + (y[q]! - w[q]!) * k + (2 * w[q]! - 5 * x[q]! + 4 * y[q]! - z[q]!) * k * k + (3 * x[q]! - w[q]! - 3 * y[q]! + z[q]!) * k * k * k)) as unknown as V3;
    let eye = curve(a.eye, b.eye, c.eye, d.eye);
    let aim = curve(a.aim, b.aim, c.aim, d.aim);
    const far = Math.hypot(...sub3(aim, eye));
    const right = unit3(cross(sub3(aim, eye), [0, 1, 0]));
    // It is always a little alive
    const w = (s.sway ?? 1) * far * 0.0032;
    const u = this.time;
    eye = add3(eye, add3(mul3(right, (Math.sin(u * 0.43) + Math.sin(u * 0.71 + 1) * 0.6) * w), [0, (Math.sin(u * 0.37 + 2) + Math.sin(u * 0.83) * 0.5) * w * 0.7, 0]));
    if (this.quake > 0.02) {
      const q = this.quake * far * 0.0011;
      aim = add3(aim, add3(mul3(right, (Math.sin(u * 61) + Math.sin(u * 37 + 1)) * q), [0, (Math.cos(u * 53) + Math.sin(u * 71)) * q, 0]));
    }
    this.lens.lean = s.lean ?? 0.3;
    this.lens.near = s.near ?? 0;
    return { eye, aim, fov: lerp(b.fov ?? 40, c.fov ?? b.fov ?? 40, k), roll: lerp(b.roll ?? 0, c.roll ?? 0, k) };
  }
  /** One long move without a stop: through every key at its moment, never changing speed or direction at once. */
  private glide(s: Shot, time: number): Eye {
    const K = s.keys;
    let j = 0;
    while (j < K.length - 2 && time >= K[j + 1]!.at!) j++;
    const [b, c] = [K[j]!, K[j + 1]!];
    const long = c.at! - b.at!;
    const k = clamp((time - b.at!) / long);
    const [k2, k3] = [k * k, k * k * k];
    // How fast a number changes at a key: from the one before to the one after
    const speed = (q: number, of: (x: Key) => number): number => {
      const [x, y] = [K[Math.max(0, q - 1)]!, K[Math.min(K.length - 1, q + 1)]!];
      // It starts from rest
      return q === 0 ? 0 : ((of(y) - of(x)) / (y.at! - x.at!)) * long;
    };
    const go = (of: (x: Key) => number): number => (2 * k3 - 3 * k2 + 1) * of(b) + (k3 - 2 * k2 + k) * speed(j, of) + (3 * k2 - 2 * k3) * of(c) + (k3 - k2) * speed(j + 1, of);
    const point = (of: (x: Key) => V3): V3 => [0, 1, 2].map((q) => go((x) => of(x)[q]!)) as unknown as V3;
    let eye = point((x) => x.eye);
    let aim = point((x) => x.aim);
    const far = Math.hypot(...sub3(aim, eye));
    const right = unit3(cross(sub3(aim, eye), [0, 1, 0]));
    const w = (s.sway ?? 1) * Math.min(far, 60) * 0.0032;
    const u = this.time;
    eye = add3(eye, add3(mul3(right, (Math.sin(u * 0.43) + Math.sin(u * 0.71 + 1) * 0.6) * w), [0, (Math.sin(u * 0.37 + 2) + Math.sin(u * 0.83) * 0.5) * w * 0.7, 0]));
    if (this.quake > 0.02) {
      const q = this.quake * far * 0.0011;
      aim = add3(aim, add3(mul3(right, (Math.sin(u * 61) + Math.sin(u * 37 + 1)) * q), [0, (Math.cos(u * 53) + Math.sin(u * 71)) * q, 0]));
    }
    this.lens.lean = s.lean ?? 0.3;
    this.lens.near = s.near ?? 0;
    return { eye, aim, fov: go((x) => x.fov ?? 40), roll: go((x) => x.roll ?? 0) };
  }
  private mood(): Mood {
    let last = this.moods[0]!;
    for (const m of this.moods) {
      if (this.time < m[0]) return between(last[1], m[1], smooth((this.time - last[0]) / (m[0] - last[0])));
      last = m;
    }
    return last[1];
  }

  /** Moves the film on by so many seconds of the clock, and shows it. */
  draw(clock: number): void {
    const dt = clock * along(this.pace, this.time);
    this.time += dt;
    if (!this.cue) this.cues.sort((a, b) => a[0] - b[0]);
    while (this.cues[this.cue] && this.time >= this.cues[this.cue]![0]) this.cues[this.cue++]![1]();
    const e = this.look();
    const ahead = unit3(sub3(e.aim, e.eye));
    this.now = { ...e, ahead, right: unit3(cross(ahead, [0, 1, 0])) };
    this.quake = Math.max(0, this.quake - clock * (4 + this.quake * 1.6));
    this.blink = Math.max(0, this.blink - clock / this.blinkFor);
    this.lens.mood = this.mood();
    this.lens.veil.fade = along(this.fades, this.time);
    this.lens.veil.flash = this.blink;
    this.step(dt);
    this.lens.draw(e, this.time);
  }
}
export { mix3 };
