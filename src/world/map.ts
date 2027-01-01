import type { GatherNode } from './sow';
import type { Point } from '../core/settings';
import { lay, outer, PIER, type Council } from './council';
import type { City } from './city';
import type { Fort } from './fort';
import type { GrowPlan } from './grow';

/** One thing standing in the map. Extra fields depend on the kind of object. */
export interface MapObject {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/** A map file from data/maps. Each letter in `rows` is one square metre. */
/** Something that is laid out on the ground. `x`, `y` is the upper left corner, or the middle if it is round. */
export interface Decor {
  kind: 'runner' | 'rosette' | 'pool' | 'parterre' | 'bed' | 'steps' | 'gravel';
  x: number;
  y: number;
  w?: number;
  h?: number;
  r?: number;
  look?: number;
  way?: number[][];
}
export interface MapData {
  id: string;
  theme: string;
  /** Nobody fights here: weapons stay sheathed until a demon shows up. */
  peaceful?: boolean;
  rows: string[];
  start: Point;
  objects: MapObject[];
  /** What can be gathered here, and where. */
  nodes?: readonly GatherNode[];
  /** By the sea: one can walk into the water as far south as this. */
  wade?: number;
  /** The inside of a house: one or two small rooms, and the camera holds still. */
  home?: boolean;
  /** Under the open sky, even though it is not grown from a plan. */
  outdoors?: boolean;
  /** How many real minutes a day lasts here, when it is not the usual number. */
  dayMinutes?: number;
  /** The open world: the war is over here. */
  open?: boolean;
  /** Villages that are built from the kit in village.ts, by their names in data/villages.json. */
  villages?: string[];
  /** What the place is called by the map's painter when it is the land of another people. */
  land?: string;
  /** The ground of this place is painted, with pictures laid into it: mosaics, pools, flower beds. */
  decor?: Decor[];
  /** Midstad is built from a plan as well. */
  city?: City;
  /** Places with a name. They are written on the map once the hero has been there. */
  places?: { id: string; name: string; kind: string; x: number; y: number; r?: number }[];
  /** Countryside is grown from a plan instead of being drawn letter by letter. */
  grow?: GrowPlan;
}

export type Cell =
  | 'void' | 'floor' | 'brick' | 'wall' | 'lava' | 'grass' | 'road' | 'water' | 'thicket'
  | 'straw' | 'carpet' | 'bars' | 'gate' | 'paving' | 'cobble' | 'planks' | 'fence' | 'sea' | 'building'
  | 'sand' | 'snow' | 'field' | 'rock' | 'abyss' | 'rampart' | 'shallow';
const LEGEND: Record<string, Cell> = { ' ': 'void', '.': 'floor', b: 'brick', '#': 'wall', '~': 'lava', g: 'grass', r: 'road', w: 'water', T: 'thicket', s: 'straw', c: 'carpet', B: 'bars', G: 'gate', p: 'paving', o: 'cobble', q: 'planks', f: 'fence', S: 'sea', H: 'building', d: 'sand', n: 'snow', y: 'field', k: 'rock', a: 'abyss', W: 'rampart', v: 'shallow' };
const NO_WALK = new Set<Cell>(['void', 'wall', 'lava', 'water', 'thicket', 'bars', 'gate', 'fence', 'sea', 'building', 'abyss', 'rampart']);
const NO_SHOTS = new Set<Cell>(['void', 'wall', 'thicket', 'building', 'rampart']);

const STALL = [[-0.7, 0, 0.5], [0, 0, 0.5], [0.7, 0, 0.5]] as const;
const ROW = [[-0.8, 0, 0.22], [-0.27, 0, 0.22], [0.27, 0, 0.22], [0.8, 0, 0.22]] as const;
const COLUMN = [[0, -0.8, 0.22], [0, -0.27, 0.22], [0, 0.27, 0.22], [0, 0.8, 0.22]] as const;
/** What stands in rows. */
const FENCES = new Set(['drywall', 'drywall_v', 'parapet', 'parapet_v', 'railing', 'railing_v', 'railside', 'wattle', 'vines_0', 'vines_1', 'vines_2']);
/** Objects nobody can walk through, and how wide they are (radius in metres). */
const SOLID_OBJECTS: Record<string, number | readonly (readonly [number, number, number])[]> = {
  ...Object.fromEntries([0, 1, 2].map((i) => [`home_bed_${i}`, [[0, -0.7, 0.5], [0, 0, 0.5], [0, 0.7, 0.46]] as const])), ...Object.fromEntries([0, 1, 2, 3].map((i) => [`home_table_${i}`, [[-0.4, 0, 0.45], [0.4, 0, 0.45]] as const])),
  gn_wood: 0.3, gn_wood_0: 0.3, gn_stone: 0.5, gn_iron: 0.5, gn_silver: 0.5, gn_berry: 0.34, moss_log: [[-0.9, 0, 0.24], [-0.3, 0, 0.26], [0.3, 0, 0.26], [0.85, 0, 0.22]], moss_rock_0: 0.5, moss_rock_1: 0.4, old_wall_0: [[-0.9, 0, 0.3], [-0.3, 0, 0.3], [0.3, 0, 0.3], [0.9, 0, 0.3]], old_wall_1: [[-0.9, 0, 0.3], [-0.3, 0, 0.3], [0.3, 0, 0.3], [0.9, 0, 0.3]],
  driftwood_0: [[-0.5, 0, 0.16], [0.2, 0, 0.16]], driftwood_1: [[-0.5, 0, 0.16], [0.2, 0, 0.16]], ship_ribs: [[-1.8, 0, 0.3], [-1, -0.1, 0.4], [-0.2, -0.1, 0.4], [0.6, -0.1, 0.4], [1.4, 0, 0.3]], crab_pot: 0.28, fish_rack: [[-0.95, 0, 0.14], [-0.3, 0, 0.1], [0.3, 0, 0.1], [0.95, 0, 0.14]], pier_post: 0.12,
  log_pile: [[-0.9, 0, 0.45], [-0.3, 0, 0.5], [0.3, 0, 0.5], [0.9, 0, 0.45]], saw_horse: [[-0.7, 0, 0.3], [0, 0, 0.26], [0.7, 0, 0.3]], mine_mouth: [[-2.1, 0, 0.6], [-1.3, -0.3, 0.5], [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [1.3, -0.3, 0.5], [2.1, 0, 0.6]], ore_cart: 0.5,
  craft_bench: [[-0.7, 0, 0.3], [0, 0, 0.32], [0.7, 0, 0.3]], craft_forge: [[-0.5, -0.2, 0.44], [0.2, -0.2, 0.46], [0.62, 0.5, 0.26]], craft_alchemy: [[-0.55, 0, 0.3], [0, 0, 0.3], [0.55, 0, 0.3]], cook_pot: 0.5,
  palisade: ROW, palisade_v: COLUMN,
  home_cradle: 0.34, home_hearth: [[-0.7, -0.1, 0.42], [0, -0.1, 0.42], [0.7, -0.1, 0.42]], home_chair: 0.2, home_dresser: [[-0.36, 0, 0.32], [0.36, 0, 0.32]], home_cupboard: [[-0.24, 0, 0.32], [0.24, 0, 0.32]], home_loom: [[-0.4, 0, 0.26], [0.4, 0, 0.26]], home_wheel: 0.36, home_counter: [[-0.64, 0, 0.36], [0, 0, 0.36], [0.64, 0, 0.36]], home_oven: 0.6, home_candle: 0.14, home_tub: 0.42, home_game_0: 0.24, home_game_1: 0.24,
  menhir_0: 0.34, menhir_1: 0.34, menhir_2: 0.34, cairn: 0.55, high_cross: 0.45, mercat_cross: 1.45, dummy: 0.26, anvil: 0.3, peat: [[-0.4, 0, 0.3], [0.4, 0, 0.3]], laundry_0: [[-1.5, 0, 0.1], [1.5, 0, 0.1]], laundry_1: [[-1.5, 0, 0.1], [1.5, 0, 0.1]], woodpile: [[-0.45, 0, 0.32], [0.45, 0, 0.32]], sacks: 0.45, signpost: 0.12, basket: 0.3,
  bench: [[-0.45, 0, 0.24], [0.45, 0, 0.24]], trough: [[-0.5, 0, 0.32], [0, 0, 0.32], [0.5, 0, 0.32]], beehive: [[-0.4, 0, 0.3], [0.4, 0, 0.3]], handcart: [[-0.35, 0, 0.42], [0.35, 0, 0.42]], drywall: ROW, drywall_v: COLUMN, railing_v: COLUMN, railside: COLUMN, railside_broken: [[0, -0.6, 0.2], [0, 0, 0.2]], wattle: ROW, vines_0: ROW, vines_1: ROW, vines_2: ROW,
  sheaves: 0.4, haystack: 0.9, milestone: 0.22, waysign: 0.14, grave_0: 0.24, grave_1: 0.2, memorial: [[-0.5, 0, 0.55], [0.5, 0, 0.55]], flowers_0: 0.26, flowers_1: 0.26, flowers_2: 0.26, parapet: [[-0.55, 0, 0.26], [0, 0, 0.26], [0.55, 0, 0.26]], parapet_v: [[0, -0.55, 0.26], [0, 0, 0.26], [0, 0.55, 0.26]], coop: 0.55, streetlight: 0.14, chest: 0.42, chest_open: 0.42, hides: ROW, millwheel: [[-1, 0, 0.5], [0, 0, 0.5], [1, 0, 0.5]],
  round_table: 2.42, wreck: 0.8, spring: 1.9, throne: 0.4, railing: [[-0.8, 0, 0.22], [-0.27, 0, 0.22], [0.27, 0, 0.22], [0.8, 0, 0.22]], railing_broken: [[-0.8, 0, 0.22], [-0.2, 0, 0.22]], well: 0.66, shrine: 0.42, scarecrow: 0.2, nets: [[-0.9, 0, 0.12], [-0.3, 0, 0.16], [0.3, 0, 0.16], [0.9, 0, 0.12]], charred_0: 0.24, charred_1: 0.24, charred_2: 0.24, boulder: 1.1,
  bunk: [[-0.6, 0, 0.4], [0, 0, 0.4], [0.6, 0, 0.4]], cot: [[-0.5, 0, 0.34], [0, 0, 0.34], [0.5, 0, 0.34]], bucket: 0.2, cards: [[-0.95, 0, 0.55], [-0.3, 0, 0.55], [0.35, 0, 0.55], [0.95, 0, 0.55]], stool: 0.18,
  desk: [[-0.65, 0, 0.45], [0, 0, 0.45], [0.65, 0, 0.45]], shelf: [[-0.5, 0, 0.32], [0, 0, 0.32], [0.5, 0, 0.32]], rack: [[-0.5, 0, 0.25], [0, 0, 0.25], [0.5, 0, 0.25]], crate: 0.45, barrel: 0.34,
  rubble: [[-0.6, 0.1, 0.5], [0.1, 0, 0.6], [0.7, 0.1, 0.5]], barricade: [[-1.1, 0.1, 0.4], [-0.4, 0.1, 0.4], [0.4, 0.1, 0.4], [1.1, 0.1, 0.4]], column: 0.42, stump: [[0, 0, 0.42], [0.9, 0.3, 0.35]], fountain: 1.8,
  long_table: [[-1.5, 0, 0.8], [-0.75, 0, 0.8], [0, 0, 0.8], [0.75, 0, 0.8], [1.5, 0, 0.8]], long_table_bare: [[-1.5, 0, 0.8], [-0.75, 0, 0.8], [0, 0, 0.8], [0.75, 0, 0.8], [1.5, 0, 0.8]], high_seat: 0.55, pallet: [[-0.6, 0, 0.32], [0, 0, 0.32], [0.6, 0, 0.32]],
  stall: STALL, stall_1: STALL, stall_2: STALL, stall_3: STALL, bollard: 0.25, cargo: [[-0.6, 0, 0.45], [0.2, 0, 0.45], [1.1, 0.1, 0.4]], brazier: 0.4, pillar: 0.75, statue: 0.95, tree: 0.32, rock: 0.5, tent: 1.05, cart: 0.95, lamp: 0.2, waystone: 0.38, campfire: 0.5, board: 0.75, hay: 0.5, pots: 0.4, trader: 0.4 };

export interface Obstacle extends Point {
  r: number;
}

export class GameMap {
  readonly w: number;
  readonly h: number;
  readonly obstacles: Obstacle[] = [];
  /** Obstacles sorted by square, so a crowd in a forest only checks the trees beside it. */
  private readonly near: (Obstacle[] | undefined)[] = [];
  private readonly cells: Cell[];

  /** A round chamber with steps, if there is one here. */
  readonly council: Council | null;
  /** Walls with walks on them, and a hill with a castle, if this is Midstad. */
  readonly fort: Fort | null;
  /** True where the ground is not flat everywhere. */
  readonly uneven: boolean;
  /** How high the ground is here. Everywhere but on steps it is flat. `z` is how high somebody stands now: under a gate and on top of it are two places. */
  rise(x: number, y: number, z = 0): number {
    return this.council ? lay(this.council, x, y).h : this.fort ? this.fort.rise(x, y, z) : 0;
  }
  /** Keeps a body inside the round wall and away from the walls with the gates. */
  private ringed(c: Council, p: Point, r: number): boolean {
    const [x, y] = [p.x, p.y];
    const R = outer(c) - r;
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    if (dy <= c.south) {
      const far = Math.hypot(dx, dy);
      if (Math.abs(dx) > R - PIER.wide + 1.2 && dy > c.south - PIER.deep - r) {
        // Beside the end walls: back into the ring, or out in front of them
        if (dy > c.south - PIER.deep / 2) p.y = c.y + c.south + r;
        else p.y = c.y + c.south - PIER.deep - r;
      } else if (far > R) {
        p.x = c.x + (dx / far) * R;
        p.y = c.y + (dy / far) * R;
      }
    } else {
      p.x = Math.max(c.x - R - 0.6, Math.min(c.x + R + 0.6, p.x));
      p.y = Math.min(this.h - 0.8 - r, p.y);
      if (Math.abs(dx) > R - PIER.wide + 1.2) p.y = Math.max(p.y, c.y + c.south + r);
    }
    return p.x !== x || p.y !== y;
  }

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
    const room = data.objects.find((o) => o.type === 'council');
    this.council = room ? (room as unknown as Council) : null;
    this.fort = data.city?.fort ?? null;
    this.uneven = !!this.council || !!this.fort;
    for (const o of data.objects) {
      const r = SOLID_OBJECTS[o.type];
      if (typeof r === 'number') this.obstacles.push({ x: o.x, y: o.y, r });
      else for (const [dx, dy, k] of r ?? []) {
        this.obstacles.push({ x: o.x + dx, y: o.y + dy, r: k });
        if (FENCES.has(o.type)) this.rail(o.x + dx, o.y + dy, k);
      }
      if (o.type === 'tower') this.obstacles.push({ x: o.x + Number(o.w) / 2, y: o.y - Number(o.w) * 0.31, r: Number(o.w) * 0.44 });
      // A building fills its ground. `x` is its left edge and `y` its front.
      if (o.type === 'building') for (let y = Math.round(o.y - Number(o.d)); y < o.y; y++) for (let x = Math.round(o.x); x < o.x + Number(o.w); x++) {
        // Under the arch of a gate the road goes on
        const u = (x + 0.5 - o.x) / Number(o.w);
        if ((o.style !== 'gate' && o.style !== 'arch') || u < 0.28 || u > 0.72) this.setCell(x, y, 'building');
      }
    }
    for (const o of this.obstacles) this.remember(o);
  }

  private remember(o: Obstacle): void {
    const REACH = 1.6;
    for (let y = Math.floor(o.y - o.r - REACH); y <= o.y + o.r + REACH; y++) {
      for (let x = Math.floor(o.x - o.r - REACH); x <= o.x + o.r + REACH; x++) {
        if (x >= 0 && y >= 0 && x < this.w && y < this.h) (this.near[y * this.w + x] ??= []).push(o);
      }
    }
  }

  cell(x: number, y: number): Cell {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 'void';
    return this.cells[Math.floor(y) * this.w + Math.floor(x)]!;
  }

  /** Changes one square, for gates that open and roofs that fall. */
  setCell(x: number, y: number, c: Cell): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y * this.w + x] = c;
  }
  /** Opens the whole gate that includes this square. Returns the squares, or nothing if it was open already. */
  openGate(x: number, y: number): Point[] {
    const out: Point[] = [];
    const look = (cx: number, cy: number): void => {
      if (this.cell(cx, cy) !== 'gate') return;
      this.setCell(cx, cy, 'floor');
      out.push({ x: cx, y: cy });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) look(cx + dx, cy + dy);
    };
    look(Math.floor(x), Math.floor(y));
    return out;
  }
  /** Something heavy falls or is set down here, and is in the way from now on. */
  addObstacle(o: Obstacle): void {
    this.obstacles.push(o);
    this.remember(o);
  }

  /** Walls, lava and the outside stop anyone who walks. */
  blocks(x: number, y: number): boolean {
    const c = this.cell(x, y);
    return NO_WALK.has(c) && !(c === 'sea' && y < (this.data.wade ?? 0));
  }

  /** Water that only slows down whoever walks in it. */
  wades(x: number, y: number): boolean {
    const c = this.cell(x, y);
    return c === 'shallow' || (c === 'sea' && y < (this.data.wade ?? 0));
  }
  /** Walls stop arrows and spells. Lava does not. */
  stopsShots(x: number, y: number): boolean {
    return NO_SHOTS.has(this.cell(x, y));
  }

  /** Pushes a round body out of walls and obstacles. Returns true if it touched something. `over`: only walls count. */
  collide(p: Point, r: number, over = false): boolean {
    let hit = this.council ? this.ringed(this.council, p, r) : this.fort ? this.fort.collide(p, r) : false;
    // Up on a wall nothing that stands in the street is in the way
    if (this.fort && ((p as { z?: number }).z ?? 0) > 1.9) return hit;
    for (let pass = 0; pass < 2; pass++) {
      for (let cy = Math.floor(p.y - r); cy <= Math.floor(p.y + r); cy++) {
        for (let cx = Math.floor(p.x - r); cx <= Math.floor(p.x + r); cx++) {
          if (over ? !this.stopsShots(cx, cy) : !this.blocks(cx, cy)) continue;
          // The walls of a city are round. They push by themselves
          if (this.fort && this.cell(cx, cy) === 'rampart') continue;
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
      if (over) continue;
      for (const o of this.near[Math.floor(p.y) * this.w + Math.floor(p.x)] ?? []) {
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

  /** Squares with a fence, a low wall or the side of a bridge in them. One can look over it, but not walk through it. */
  private readonly fenced = new Set<number>();
  private rail(x: number, y: number, r: number): void {
    for (let cy = Math.floor(y - 1); cy <= y + 1; cy++) for (let cx = Math.floor(x - 1); cx <= x + 1; cx++) if (Math.hypot(cx + 0.5 - x, cy + 0.5 - y) < r + 0.36) this.fenced.add(cy * this.w + cx);
  }
  /** Nobody on foot gets through this square. */
  shut(x: number, y: number): boolean {
    return this.blocks(x, y) || this.fenced.has(Math.floor(y) * this.w + Math.floor(x));
  }
  /** True when somebody on foot can go straight from one place to the other: no water, no fence. */
  wayClear(a: Point & { z?: number }, b: Point & { z?: number }): boolean {
    if (!this.clearPath(a, b)) return false;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.ceil(d * 2);
    for (let i = 1; i < steps; i++) if (this.shut(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) return false;
    return true;
  }
  /** True when nothing tall stands between two places. */
  clearPath(a: Point & { z?: number }, b: Point & { z?: number }): boolean {
    if (this.fort) {
      // Those on a wall see each other, and nobody below reaches them
      const [up, too] = [(a.z ?? 0) > 1.9, (b.z ?? 0) > 1.9];
      if (up && (too || b.z === undefined)) return true;
      if (up !== too && b.z !== undefined && a.z !== undefined) return false;
    }
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.ceil(d * 3);
    for (let i = 1; i < steps; i++) {
      const k = i / steps;
      if (this.stopsShots(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k)) return false;
    }
    return true;
  }
}
