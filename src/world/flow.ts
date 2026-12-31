import type { Point } from '../core/settings';
import type { GameMap } from './map';

const FAR = 65535;
const REACH = 40;

/** Knows the way round walls to the hero from every nearby square, so nobody gets stuck on a corner. */
export class Flow {
  private readonly steps: Uint16Array;
  private readonly queue: Int32Array;
  private when = -1;

  constructor(private readonly map: GameMap, private readonly reach = REACH) {
    this.steps = new Uint16Array(map.w * map.h).fill(FAR);
    this.queue = new Int32Array(map.w * map.h);
  }

  /** Works the way out again a few times each second. */
  aim(target: Point, time: number): void {
    if (this.when >= 0 && time - this.when < 0.3) return;
    this.when = time;
    const { map, steps, queue } = this;
    steps.fill(FAR);
    const start = Math.floor(target.y) * map.w + Math.floor(target.x);
    if (start < 0 || start >= steps.length) return;
    let head = 0;
    let tail = 0;
    steps[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
      const i = queue[head++]!;
      const n = steps[i]! + 1;
      if (n > this.reach) continue;
      const x = i % map.w;
      const y = (i / map.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (map.shut(nx, ny)) continue;
        const j = ny * map.w + nx;
        if (steps[j]! <= n) continue;
        steps[j] = n;
        queue[tail++] = j;
      }
    }
  }

  /** Where somebody who walks this way will be a few steps from now, or null if there is no way. */
  ahead(p: Point, steps: number): Point | null {
    let at: Point | null = null;
    for (let i = 0; i < steps; i++) {
      const next = this.step(at ?? p);
      if (!next) break;
      at = next;
    }
    return at;
  }
  /** The direction to walk from here, or null if there is no way. */
  way(p: Point): number | null {
    const to = this.step(p);
    return to ? Math.atan2(to.y - p.y, to.x - p.x) : null;
  }
  private step(p: Point): Point | null {
    const { map, steps } = this;
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    let best = steps[y * map.w + x] ?? FAR;
    let to: Point | null = null;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx && dy && (map.shut(x + dx, y) || map.shut(x, y + dy))) continue;
        if ((dx || dy) && map.shut(x + dx, y + dy)) continue;
        const s = steps[(y + dy) * map.w + x + dx] ?? FAR;
        if (s < best) {
          best = s;
          to = { x: x + dx + 0.5, y: y + dy + 0.5 };
        }
      }
    }
    return to;
  }
}
