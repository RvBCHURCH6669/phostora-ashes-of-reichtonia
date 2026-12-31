import type { Texture } from 'pixi.js';
import { settings } from '../core/settings';
import { deck, PPM, SQUASH } from '../core/space';
import type { Batch } from './batch';
import { QUALITY } from './stage';

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Pulled down (positive) or floating up (negative). */
  fall: number;
  drag: number;
  left: number;
  life: number;
  size: number;
  grow: number;
  tint: number;
  /** Colour it turns into as it dies. */
  tint2: number;
  picture: Texture;
  glow: boolean;
  alpha: number;
  turn: number;
  /** How high the ground is where it began. */
  base: number;
}

const blend = (a: number, b: number, k: number): number => {
  const f = (s: number): number => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s;
  return f(16) | f(8) | f(0);
};

/** Sparks, embers, dust, blood and smoke. Only for show, so ordinary randomness is fine here. */
export class Particles {
  private readonly list: Particle[] = [];

  constructor(private readonly dot: Texture) {}

  add(p: Partial<Particle> & { x: number; y: number }): void {
    if (Math.random() > QUALITY[settings.quality].particles || this.list.length > 700) return;
    const life = p.life ?? 0.6;
    this.list.push({ z: 0, vx: 0, vy: 0, vz: 0, fall: 0, drag: 0, size: 1, grow: 0, tint: 0xffffff, tint2: p.tint ?? 0xffffff, picture: this.dot, glow: false, alpha: 1, turn: 0, base: deck.lift?.(p.x, p.y) ?? 0, ...p, life, left: life });
  }

  /** Throws a handful outward in all directions, or in a cone around an angle. */
  burst(n: number, x: number, y: number, z: number, speed: number, make: Partial<Particle>, angle = 0, spread = Math.PI * 2): void {
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.add({ ...make, x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (make.vz ?? 0) * (0.5 + Math.random() * 0.8), life: (make.life ?? 0.6) * (0.6 + Math.random() * 0.6) });
    }
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]!;
      p.left -= dt;
      if (p.left <= 0) {
        this.list[i] = this.list[this.list.length - 1]!;
        this.list.pop();
        continue;
      }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.vz -= p.fall * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z < 0 && p.fall > 0) {
        p.z = 0;
        p.vz *= -0.3;
        p.vx *= 0.5;
        p.vy *= 0.5;
      }
      p.size += p.grow * dt;
    }
  }

  draw(solid: Batch, glow: Batch): void {
    for (const p of this.list) {
      const k = p.left / p.life;
      const x = Math.round(p.x * PPM);
      const y = Math.round(p.y * PPM * SQUASH - (p.z + p.base) * PPM);
      const o = { sx: p.size, tint: blend(p.tint2, p.tint, k), alpha: p.alpha * Math.min(1, k * 2.4), turn: p.turn, z: 1e5 };
      (p.glow ? glow : solid).draw(p.picture, x, y, o);
    }
  }

  clear(): void {
    this.list.length = 0;
  }
}
