import type { Point } from '../core/settings';

/** One thing standing in the map. Extra fields depend on the kind of object. */
export interface MapObject {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/** A map file from data/maps. Each letter in `rows` is one square metre. */
export interface MapData {
  id: string;
  theme: string;
  rows: string[];
  start: Point;
  objects: MapObject[];
}

export type Cell = 'void' | 'floor' | 'brick' | 'wall' | 'lava';
const LEGEND: Record<string, Cell> = { ' ': 'void', '.': 'floor', b: 'brick', '#': 'wall', '~': 'lava' };

/** Objects nobody can walk through, and how wide they are (radius in metres). */
const SOLID_OBJECTS: Record<string, number> = { brazier: 0.4, pillar: 0.75, statue: 0.95 };

export interface Obstacle extends Point {
  r: number;
}

export class GameMap {
  readonly w: number;
  readonly h: number;
  readonly obstacles: Obstacle[] = [];
  private readonly cells: Cell[];

  constructor(readonly data: MapData) {
    this.h = data.rows.length;
    this.w = Math.max(...data.rows.map((r) => r.length));
    this.cells = [];
    for (const [y, row] of data.rows.entries()) {
      for (let x = 0; x < this.w; x++) {
        const letter = row[x] ?? ' ';
        const cell = LEGEND[letter];
        if (!cell) throw new Error(`data/maps/${data.id}.json: row ${y + 1} has an unknown letter "${letter}"`);
        this.cells.push(cell);
      }
    }
    for (const o of data.objects) {
      const r = SOLID_OBJECTS[o.type];
      if (r) this.obstacles.push({ x: o.x, y: o.y, r });
    }
  }

  cell(x: number, y: number): Cell {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 'void';
    return this.cells[Math.floor(y) * this.w + Math.floor(x)]!;
  }

  /** Walls, lava and the outside stop anyone who walks. */
  blocks(x: number, y: number): boolean {
    const c = this.cell(x, y);
    return c === 'wall' || c === 'lava' || c === 'void';
  }

  /** Walls stop arrows and spells. Lava does not. */
  stopsShots(x: number, y: number): boolean {
    const c = this.cell(x, y);
    return c === 'wall' || c === 'void';
  }

  /** Pushes a round body out of walls and obstacles. Returns true if it touched something. */
  collide(p: Point, r: number): boolean {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      for (let cy = Math.floor(p.y - r); cy <= Math.floor(p.y + r); cy++) {
        for (let cx = Math.floor(p.x - r); cx <= Math.floor(p.x + r); cx++) {
          if (!this.blocks(cx, cy)) continue;
          const nx = Math.min(Math.max(p.x, cx), cx + 1);
          const ny = Math.min(Math.max(p.y, cy), cy + 1);
          let dx = p.x - nx;
          let dy = p.y - ny;
          const d = Math.hypot(dx, dy);
          if (d >= r) continue;
          hit = true;
          if (d < 1e-6) {
            // The centre is inside the wall: leave by the nearest open side.
            const sides: [number, number, number][] = [
              [p.x - cx, -1, 0],
              [cx + 1 - p.x, 1, 0],
              [p.y - cy, 0, -1],
              [cy + 1 - p.y, 0, 1],
            ];
            const open = sides.filter(([, sx, sy]) => !this.blocks(cx + sx, cy + sy)).sort((a, b) => a[0] - b[0])[0] ?? sides[0]!;
            p.x += open[1] * (open[0] + r);
            p.y += open[2] * (open[0] + r);
            continue;
          }
          dx /= d;
          dy /= d;
          p.x = nx + dx * r;
          p.y = ny + dy * r;
        }
      }
      for (const o of this.obstacles) {
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        if (d < r + o.r) {
          hit = true;
          p.x = o.x + (dx / d) * (r + o.r);
          p.y = o.y + (dy / d) * (r + o.r);
        }
      }
    }
    return hit;
  }

  /** True when nothing tall stands between two places. */
  clearPath(a: Point, b: Point): boolean {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.ceil(d * 3);
    for (let i = 1; i < steps; i++) {
      const k = i / steps;
      if (this.stopsShots(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k)) return false;
    }
    return true;
  }
}

const files = import.meta.glob<MapData>('/data/maps/*.json', { eager: true, import: 'default' });

export function mapData(id: string): MapData {
  const found = Object.values(files).find((m) => m.id === id);
  if (!found) throw new Error(`There is no map called "${id}" in data/maps.`);
  return found;
}
