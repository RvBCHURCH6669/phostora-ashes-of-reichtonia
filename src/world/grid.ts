import type { Point } from '../core/settings';
import type { GameMap } from './map';

/** Where somebody on foot fits through: walls, water, rocks, crates and boats are all in the way. Finds a way between any two places. */
export class Grid {
  private readonly shut: Uint8Array;
  private readonly from: Int32Array;
  private readonly seen: Uint32Array;
  private turn = 0;

  constructor(private readonly map: GameMap, r = 0.32) {
    const { w, h } = map;
    this.shut = new Uint8Array(w * h);
    this.from = new Int32Array(w * h);
    this.seen = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map.blocks(x, y)) this.shut[y * w + x] = 1;
    for (const o of map.obstacles) {
      const far = o.r + r;
      for (let y = Math.max(0, Math.floor(o.y - far)); y <= Math.min(h - 1, o.y + far); y++) for (let x = Math.max(0, Math.floor(o.x - far)); x <= Math.min(w - 1, o.x + far); x++) {
        // A square counts as shut when the rock reaches its middle, or nearly so
        if (Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y) < far + 0.12) this.shut[y * w + x] = 1;
      }
    }
  }

  open(x: number, y: number): boolean {
    const { w, h } = this.map;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    return cx >= 0 && cy >= 0 && cx < w && cy < h && !this.shut[cy * w + cx];
  }
  /** True when a body can walk straight from one place to the other. */
  straight(a: Point, b: Point): boolean {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 0.01) return true;
    const nx = (-(b.y - a.y) / d) * 0.3;
    const ny = ((b.x - a.x) / d) * 0.3;
    for (let s = 0.4; s < d; s += 0.35) {
      const x = a.x + ((b.x - a.x) * s) / d;
      const y = a.y + ((b.y - a.y) * s) / d;
      if (!this.open(x + nx, y + ny) || !this.open(x - nx, y - ny)) return false;
    }
    return true;
  }
  /** The nearest square where somebody can stand. */
  free(p: Point): Point {
    if (this.open(p.x, p.y)) return p;
    for (let r = 1; r < 12; r++) {
      let best: Point | null = null;
      let near = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const q = { x: Math.floor(p.x) + dx + 0.5, y: Math.floor(p.y) + dy + 0.5 };
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < near && this.open(q.x, q.y)) {
          near = d;
          best = q;
        }
      }
      if (best) return best;
    }
    return p;
  }
  /** The corners to walk to, one after the other. Empty when there is no way at all. */
  path(start: Point, goal: Point): Point[] {
    const { w, h } = this.map;
    const a = this.free(start);
    const b = this.free(goal);
    if (this.straight(a, b)) return [b];
    const at = (p: Point): number => Math.floor(p.y) * w + Math.floor(p.x);
    const from = at(b);
    const to = at(a);
    const turn = ++this.turn;
    const queue = [from];
    this.seen[from] = turn;
    this.from[from] = -1;
    let found = false;
    // From the goal outward, so that the way back is already in the right order
    for (let head = 0; head < queue.length && !found; head++) {
      const i = queue[head]!;
      const x = i % w;
      const y = (i / w) | 0;
      for (const [dx, dy] of NEXT) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (this.shut[j] || this.seen[j] === turn) continue;
        if (dx && dy && (this.shut[y * w + nx] || this.shut[ny * w + x])) continue;
        this.seen[j] = turn;
        this.from[j] = i;
        if (j === to) {
          found = true;
          break;
        }
        queue.push(j);
      }
    }
    if (!found) return [];
    const cells: Point[] = [a];
    for (let i = this.from[to]!; i >= 0; i = this.from[i]!) cells.push({ x: (i % w) + 0.5, y: ((i / w) | 0) + 0.5 });
    cells[cells.length - 1] = b;
    // Pull the string tight: only the corners are left
    const out: Point[] = [];
    let here = 0;
    while (here < cells.length - 1) {
      let far = Math.min(cells.length - 1, here + 40);
      while (far > here + 1 && !this.straight(cells[here]!, cells[far]!)) far--;
      out.push(cells[far]!);
      here = far;
    }
    return out;
  }
}
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const;
