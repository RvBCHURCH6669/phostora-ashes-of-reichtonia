import { Sprite, type Texture } from 'pixi.js';
import data from '../../data/sky.json';
import { single } from '../art/atlas';
import { mix } from '../art/colour';
import { blank, dot } from '../art/tiles';
import { hash2 } from '../core/rng';
import { settings } from '../core/settings';
import { PPM, SQUASH } from '../core/space';
import type { Particles } from './particles';
import type { Scenery } from './scenery';
import type { Stage } from './stage';

const colour = (s: string): number => parseInt(s.slice(1), 16);
interface Moment {
  light: number[];
  beams: number;
  beamColour: number;
  mist: number;
  mistColour: number;
  fireflies: number;
}

/** What the sky looks like at a time of day. 0 is midnight, 0.5 is noon. */
export function skyAt(day: number): Moment {
  const list = data.times;
  let i = list.length - 1;
  while (i > 0 && list[i]!.at > day) i--;
  const a = list[i]!;
  const b = list[(i + 1) % list.length]!;
  const span = (b.at - a.at + 1) % 1 || 1;
  const raw = ((day - a.at + 1) % 1) / span;
  const k = raw * raw * (3 - 2 * raw);
  const go = (x: number, y: number): number => x + (y - x) * k;
  return {
    light: a.light.map((v, n) => go(v, b.light[n]!)),
    beams: go(a.beams, b.beams),
    beamColour: mix(colour(a.beamColour), colour(b.beamColour), k),
    mist: go(a.mist, b.mist),
    mistColour: mix(colour(a.mistColour), colour(b.mistColour), k),
    fireflies: go(a.fireflies, b.fireflies),
  };
}

/** One soft slanted shaft of light. */
function shaft(): Texture {
  const w = 48;
  const h = 128;
  const p = blank(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = Math.abs((x + 0.5) / w - 0.5) * 2;
      const streak = 0.72 + 0.28 * Math.sin(x * 0.9) * Math.sin(x * 0.37 + 1);
      const v = y / h;
      const k = Math.max(0, 1 - u * u) ** 1.5 * streak * Math.min(1, v * 4) * (1 - v) ** 0.8;
      const c = Math.round(255 * k);
      dot(p, x, y, (c << 16) | (c << 8) | c);
    }
  }
  return single(p, 'linear');
}

/** Day and night, shafts of light, fireflies, and the red rage of a boss. */
export class Sky {
  /** Time of day from 0 to 1. */
  day = data.start;
  private rage = 0;
  /** The hour the story has set, for places where the sun does not move by itself. */
  fixed: number | null = null;
  /** How much of the light is left: 0.05 is a night without a moon and without a lamp. */
  dim = 1;
  private dimmed = 1;
  /** How strongly the sun throws shadows right now, 0 to 1. */
  shadow = 0;
  private readonly shafts: Sprite[] = [];

  constructor(
    private readonly stage: Stage,
    private readonly scenery: Scenery,
    private readonly particles: Particles,
  ) {
    const picture = shaft();
    for (let i = 0; i < 9; i++) {
      const s = new Sprite(picture);
      s.anchor.set(0.5, 0);
      s.blendMode = 'add';
      s.zIndex = 9e4;
      s.visible = false;
      stage.glow.addChild(s);
      this.shafts.push(s);
    }
  }

  /** Sets the hour and the darkness at once, without a slow change. */
  set(day: number | null, dim = 1): void {
    this.fixed = day;
    if (day !== null) this.day = day;
    this.dim = this.dimmed = dim;
  }

  draw(time: number, dt: number, fury: boolean): void {
    const outside = !!this.scenery.map.data.grow || this.fixed !== null;
    if (this.fixed !== null) {
      const way = ((this.fixed - this.day + 1.5) % 1) - 0.5;
      this.day = (this.day + way * (1 - Math.exp(-dt * 0.9)) + 1) % 1;
    } else if (outside) this.day = (this.day + dt / ((this.scenery.map.data.dayMinutes ?? data.dayMinutes) * 60)) % 1;
    this.rage += ((fury ? 1 : 0) - this.rage) * (1 - Math.exp(-dt * 2.2));
    const now = outside ? skyAt(this.day) : null;
    this.shadow = now ? Math.min(0.9, now.beams * 1.9) : 0;
    this.scenery.dark = now ? Math.max(0, Math.min(1, 1.45 - (now.light[0]! + now.light[1]!) * 1.0)) : 0;
    this.dimmed += (this.dim - this.dimmed) * (1 - Math.exp(-dt * 1.4));
    // In a city of stone and lamps a clear day is never quite as bright as in the fields
    const own = this.scenery.theme.ambient;
    const base = (now ? (this.fixed !== null ? now.light.map((v, i) => Math.min(own[i]!, v)) : now.light) : own).map((v) => v * this.dimmed);
    const r = this.rage;
    this.stage.ambient = base.map((v, i) => v + (data.fury.light[i]! - v) * r) as [number, number, number];
    this.scenery.setMist(now ? now.mist : 0, mix(now?.mistColour ?? 0xffffff, 0xff4060, r));

    const strength = Math.max((now?.beams ?? 0) * (1 - r), data.fury.beams * r);
    const tint = mix(now?.beamColour ?? 0xff3a5a, colour(data.fury.beamColour), r);
    const { cam, viewW, viewH } = this.stage;
    const n = settings.quality === 'low' ? 5 : this.shafts.length;
    const wide = viewW + 260;
    this.shafts.forEach((s, i) => {
      s.visible = i < n && strength > 0.02;
      if (!s.visible) return;
      // Each shaft belongs to a place in the world, so walking moves you through them
      const spot = hash2(i, 3) * wide + i * (wide / n) - cam.x * 0.92 + time * 1.4;
      s.position.set(cam.x - wide / 2 + (((spot % wide) + wide) % wide) + 60, cam.y - viewH * 0.62);
      s.scale.set((0.8 + hash2(i, 5) * 1.5) * 1.1, (viewH * 1.35) / 128);
      s.rotation = 0.52;
      s.tint = tint;
      s.alpha = strength * (0.2 + 0.16 * hash2(i, 7)) * (0.8 + 0.2 * Math.sin(time * 0.6 + i * 2.1));
    });

    if (now && now.fireflies > 0.05 && this.dim > 0.4 && Math.random() < now.fireflies * 0.22) {
      this.particles.add({
        x: (cam.x + (Math.random() - 0.5) * viewW) / PPM, y: (cam.y + (Math.random() - 0.5) * viewH) / (PPM * SQUASH), z: 0.5 + Math.random(), vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.7, vz: (Math.random() - 0.3) * 0.3,
        life: 3.5, tint: 0xe8ff9a, tint2: 0x7ad860, glow: true, size: 1,
      });
    }
  }
}
