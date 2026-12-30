import type { Container, Sprite } from 'pixi.js';

/** Size of one square of the net, in pixels. */
const NET = 384;

interface Kept {
  s: Sprite;
  layer: Container;
  on: boolean;
}

/**
 * Keeps only what is near the camera on the stage. A large city has thousands of things standing about. All of them
 * wait in a net of squares, and only the squares the camera can see are really there, so the phone draws a street and
 * not a town.
 */
export class Cull {
  private readonly net = new Map<number, Kept[]>();
  private near = new Set<number>();
  private last = '';
  count = 0;

  /** `reach` is how far the picture sticks out from its place. Large pictures belong to several squares. */
  add(s: Sprite, layer: Container, x0: number, y0: number, x1: number, y1: number): void {
    const k: Kept = { s, layer, on: false };
    this.count++;
    for (let y = Math.floor(y0 / NET); y <= Math.floor(y1 / NET); y++) for (let x = Math.floor(x0 / NET); x <= Math.floor(x1 / NET); x++) {
      const key = y * 4096 + x;
      const list = this.net.get(key);
      if (list) list.push(k);
      else this.net.set(key, [k]);
    }
  }

  /** The part of the map the camera sees, in pixels. */
  look(x0: number, y0: number, x1: number, y1: number): void {
    const [a, b, c, d] = [x0, y0, x1, y1].map((v) => Math.floor(v / NET)) as [number, number, number, number];
    const now = `${a},${b},${c},${d}`;
    if (now === this.last) return;
    this.last = now;
    const seen = new Set<number>();
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (this.net.has(y * 4096 + x)) seen.add(y * 4096 + x);
    const stay = new Set<Kept>();
    for (const key of seen) for (const k of this.net.get(key)!) stay.add(k);
    for (const key of this.near) for (const k of this.net.get(key)!) if (k.on && !stay.has(k)) {
      k.on = false;
      k.layer.removeChild(k.s);
    }
    for (const k of stay) if (!k.on) {
      k.on = true;
      k.layer.addChild(k.s);
    }
    this.near = seen;
  }

  /** Throws away what is not on the stage right now. The stage clears the rest. */
  clear(): void {
    for (const list of this.net.values()) for (const k of list) if (!k.on && !k.s.destroyed) k.s.destroy();
    this.net.clear();
    this.near.clear();
    this.last = '';
  }
}
