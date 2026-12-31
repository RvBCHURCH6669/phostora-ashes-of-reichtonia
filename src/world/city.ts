import { Rng } from '../core/rng';
import type { Point } from '../core/settings';
import { Fort, swing, type FortPlan, type Ring } from './fort';
import { kindsOf, type HouseKind } from './guide';
import { lostAfter } from './lost';
import type { MapData, MapObject } from './map';

// Builds Midstad from its plan: walls first, then the streets, then the great buildings of each section, then houses
// wherever there is room, and in the end everything that makes a street look lived in. The same plan always gives the
// same city, so it can be built once on the page and again in every background worker.

export interface NightPlan {
  /** Share of the houses in each ring that are burnt or broken. */
  rings?: Record<string, number>;
  /** How badly each wall is hurt, from 0 to 1. */
  walls?: Record<string, number>;
  /** Gates that are broken. */
  gates?: string[];
  /** How many lie on each wall. */
  dead?: Record<string, number>;
  /** Rings in which no lamp burns any more. */
  dark?: string[];
  /** No oil, no candle, no fire: nothing shines in the dark rings any more. */
  pitch?: boolean;
  /** The river before the palace is full of stones, and the houses behind it are gone. */
  filled?: boolean;
  /** Fires in the streets. */
  fires?: number;
  /** Where the defenders keep a small fire going by day. */
  hearth?: number[];
}
export interface CityPlan extends FortPlan {
  size: number[];
  seed: number;
  river: { from: number; to: number; between: number[]; bridges: number[] };
  mile: number;
  nights: Record<string, NightPlan>;
}
/** What the ground of a square metre is made of. */
export const GROUNDS = ['grass', 'cobble', 'setts', 'flags', 'dirt', 'heather', 'water', 'lawn', 'quay', 'yard'] as const;
export type GroundKind = (typeof GROUNDS)[number];

/** Places where people work, for the story to fill. */
export interface Scene {
  kind: 'drill' | 'sentry' | 'garden' | 'forge' | 'heal' | 'camp' | 'market' | 'play' | 'pipe' | 'sweep' | 'pray' | 'tavern';
  x: number;
  y: number;
  /** Which way they face. */
  a: number;
  section: string;
}
export interface City {
  fort: Fort;
  plan: CityPlan;
  night: number;
  hurt: NightPlan;
  w: number;
  h: number;
  rows: string[];
  ground: Uint8Array;
  objects: MapObject[];
  /** Ways for people to stroll along, on the ground. */
  streets: Point[][];
  /** Ways for the guards, on top of the walls. */
  patrols: Point[][];
  scenes: Scene[];
  /** Things everybody can find their way by. */
  landmarks: { name: string; x: number; y: number }[];
  /** Is there water exactly here? The squares of the map only know it to the metre. */
  wet(x: number, y: number): boolean;
}
const RAD = Math.PI / 180;
const S = Math.PI / 2;

const enum C { Free, Street, House, Wall, Water, Kept }

const made = new Map<string, City>();
/** The city as it stands after so many nights of the siege. */
export function city(plan: CityPlan, night = 0): City {
  const key = String(night);
  let c = made.get(key);
  if (!c) made.set(key, (c = build(plan, night)));
  return c;
}

function build(plan: CityPlan, night: number): City {
  const fort = new Fort(plan);
  const [w, h] = [plan.size[0]!, plan.size[1]!];
  const hurt = plan.nights[String(night)] ?? {};
  const rng = new Rng(plan.seed);
  const cells = new Uint8Array(w * h);
  const ground = new Uint8Array(w * h);
  const objects: MapObject[] = [];
  const scenes: Scene[] = [];
  const landmarks: City['landmarks'] = [];
  const kind = (k: GroundKind): number => GROUNDS.indexOf(k);
  const outer = fort.walls[0]!;
  const byRing = (id: string): Ring => fort.rings.find((r) => r.id === id)!;
  const put = (type: string, x: number, y: number, more: Record<string, unknown> = {}): void => void objects.push({ type, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, ...more });

  // ---- Walls, water and bare ground
  const river = plan.river;
  const bridge = (r: number, a: number, wide = 2.2): boolean => river.bridges.some((b) => Math.abs(swing(b * RAD, a)) * r < (b === 90 ? plan.mile / 2 + 0.4 : wide));
  const wet = (r: number, a: number): boolean => r > river.from && r < river.to && Math.abs(swing(S, a)) < ((river.between[1]! - river.between[0]!) / 2) * RAD && !bridge(r, a) && !(hurt.filled && Math.abs(swing(S, a)) * r < 17);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const [px, py] = [x + 0.5, y + 0.5];
    const { r, a } = fort.polar(px, py);
    const gap = fort.gap(px, py);
    let c = gap < 0.35 ? C.Wall : gap < 1.4 ? C.Kept : C.Free;
    if (fort.kind(px, py) === 'stair') c = C.Kept;
    let g: GroundKind = 'grass';
    if (r < plan.mound.r + 1.2) [c, g] = [C.Kept, 'flags'];
    else if (r < 19) g = 'flags';
    else if (r < 47) g = 'flags';
    else if (r < 72) g = 'cobble';
    else if (r < 103) g = rng.chance(0.02) ? 'dirt' : 'grass';
    else g = 'heather';
    if (wet(r, a)) [c, g] = [C.Water, 'water'];
    else if (r > river.from - 0.2 && r < river.to + 0.2 && r > 30 && Math.abs(swing(S, a)) < 1.05) g = 'quay';
    cells[i] = c;
    ground[i] = kind(g);
  }
  const cell = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? C.Wall : cells[Math.floor(y) * w + Math.floor(x)]!);
  /** Lays a street of some width along a line. */
  const pave = (path: readonly Point[], wide: number, g: GroundKind, keep = true): void => {
    for (let i = 1; i < path.length; i++) {
      const [p, q] = [path[i - 1]!, path[i]!];
      const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) * 2);
      for (let k = 0; k <= n; k++) {
        const [cx, cy] = [p.x + ((q.x - p.x) * k) / n, p.y + ((q.y - p.y) * k) / n];
        for (let y = Math.floor(cy - wide / 2); y <= cy + wide / 2; y++) for (let x = Math.floor(cx - wide / 2); x <= cx + wide / 2; x++) {
          if (x < 0 || y < 0 || x >= w || y >= h || Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > wide / 2) continue;
          const j = y * w + x;
          if (cells[j] === C.Wall && fort.gap(x + 0.5, y + 0.5) < 0) continue;
          if (cells[j] === C.Water) continue;
          if (keep && cells[j] !== C.Wall) cells[j] = C.Street;
          ground[j] = kind(g);
        }
      }
    }
  };
  const arc = (r: number, from: number, to: number, step = 3): Point[] => Array.from({ length: Math.max(2, Math.ceil(((to - from) * RAD * r) / step) + 1) }, (_, i, l = Math.max(2, Math.ceil(((to - from) * RAD * r) / step) + 1)) => fort.at(r, (from + ((to - from) * i) / (l - 1)) * RAD));

  // ---- Streets: a road around each ring, lanes under the walls, a street to every gate, and the King's Mile
  const [ro, rm, ri] = [byRing('outer'), byRing('old'), byRing('inner')];
  const streets: Point[][] = [];
  const road = (path: Point[], wide: number, g: GroundKind): void => {
    pave(path, wide, g);
    streets.push(path);
  };
  road(arc(ro.road, 0, 360), 4.4, 'dirt');
  road(arc(rm.road, 0, 360), 4.2, 'cobble');
  road(arc(ri.road, 0, 360), 3.4, 'flags');
  // Two quays, one on each side of the water
  const QUAY = 30.8;
  road(arc(QUAY, 32, 148), 2.8, 'quay');
  road(arc(river.to + 1.9, 32, 148), 3, 'quay');
  pave(arc(ro.to - 2.6, 0, 360), 2.4, 'dirt');
  for (const wall of fort.walls.slice(1)) for (const g of wall.gates) if (g !== 90) {
    const inner = wall.id === 'inner' ? plan.mound.r + 1.5 : wall.id === 'divider' ? ri.road : rm.road;
    const out = wall.id === 'middle' ? ro.road : wall.id === 'divider' ? rm.road : ri.road;
    road([fort.at(inner, g * RAD), fort.at(out, g * RAD)], 4.4, wall.id === 'middle' ? 'cobble' : 'flags');
  }
  for (const b of river.bridges) if (b !== 90) road([fort.at(QUAY, b * RAD), fort.at(ri.road, b * RAD)], 3.4, 'quay');
  // The way in: from the country, through five gates, up to the castle
  const mile = [{ x: fort.cx, y: h - 1 }, fort.at(140, S), fort.at(outer.to, S), fort.at(75, S), fort.at(49, S), fort.at(22, S), fort.at(plan.mound.r - 2, S)];
  const inCome = [{ x: w - 1, y: h - 27 }, { x: w - 34, y: h - 30 }, { x: fort.cx + 44, y: h - 38 }, { x: fort.cx + 14, y: h - 50 }, { x: fort.cx + 2, y: h - 64 }, fort.at(outer.to + 3, S)];
  pave(inCome, 4.6, 'dirt');
  pave(mile.slice(2), plan.mile, 'setts');
  streets.push(mile.slice(2, 6), inCome);

  // ---- Is there room for something here?
  const inside = (x: number, y: number, id: string): boolean => fort.section(x, y)?.section.id === id;
  const fits = (x: number, y: number, bw: number, bd: number, id: string, front = 1): boolean => {
    for (let yy = y - bd; yy < y + front; yy++) for (let xx = x; xx < x + bw; xx++) {
      const c = cell(xx + 0.01, yy + 0.01);
      if (c !== C.Free && !(yy >= y && c === C.Street)) return false;
    }
    return inside(x + 0.2, y - 0.2, id) && inside(x + bw - 0.2, y - 0.2, id) && inside(x + 0.2, y - bd + 0.2, id) && inside(x + bw - 0.2, y - bd + 0.2, id);
  };
  const claim = (x: number, y: number, bw: number, bd: number, c: C, g?: GroundKind): void => {
    for (let yy = Math.floor(y - bd); yy < y; yy++) for (let xx = Math.floor(x); xx < x + bw; xx++) {
      const j = yy * w + xx;
      if (yy < 0 || xx < 0 || xx >= w || yy >= h || cells[j] === C.Wall || cells[j] === C.Water) continue;
      if (c !== C.House && cells[j] === C.Street) continue;
      cells[j] = c;
      if (g) ground[j] = kind(g);
    }
  };
  /** Rings the demons hold by now. */
  const lost = new Set(lostAfter(night));
  const share = (x: number, y: number): number => hurt.rings?.[fort.section(x, y)?.ring.id ?? ''] ?? 0;
  let built = 0;
  /** Houses that were hurt in the siege: the same ones every night, and more of them each time. */
  const burnt = (x: number, y: number): number => {
    const luck = new Rng(Math.floor(x * 31 + y * 17) + 5).next();
    const s = share(x, y);
    const black = hurt.pitch && hurt.dark?.includes(fort.section(x, y)?.ring.id ?? '');
    if (black) return luck > s ? 4 : 2;
    if (luck > s) return 0;
    return luck > s * 0.82 ? 1 : luck > s * 0.62 ? 3 : 2;
  };
  const house = (style: string, x: number, y: number, bw: number, bd: number, bh: number, look: number, burn = burnt(x, y)): void => {
    // What stood before the gate of the palace was pulled down for the barricades
    if (hurt.filled && y > fort.cy + 22 && y < fort.cy + 34 && Math.abs(x + bw / 2 - fort.cx) < 21) return;
    claim(x, y, bw, bd, C.House);
    objects.push({ type: 'building', style, x, y, w: bw, d: bd, h: bh, look, burn });
    built++;
  };
  /** Finds the nearest free place for a great building. */
  const seat = (id: string, a: number, r: number, bw: number, bd: number, front = 2): Point | null => {
    const at = fort.at(r, a);
    let best: Point | null = null;
    let near = 1e9;
    for (let dy = -13; dy <= 13; dy++) for (let dx = -15; dx <= 15; dx++) {
      const x = Math.round(at.x - bw / 2) + dx;
      const y = Math.round(at.y + bd / 2) + dy;
      const d = Math.hypot(dx, dy * 1.2);
      if (d < near && fits(x, y, bw, bd, id, front)) {
        near = d;
        best = { x, y };
      }
    }
    return best;
  };
  const great = (id: string, style: string, a: number, r: number, bw: number, bd: number, bh: number, look: number, name = '', front = 2): Point | null => {
    const p = seat(id, a, r, bw, bd, front);
    if (!p) return null;
    house(style, p.x, p.y, bw, bd, bh, look);
    if (name) landmarks.push({ name, x: p.x + bw / 2, y: p.y + 1 });
    return p;
  };
  /** An open place. Nothing is built on it. */
  const square = (x: number, y: number, r: number, g: GroundKind, stretch = 1): void => {
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r * stretch); xx <= x + r * stretch; xx++) {
      if (Math.hypot((xx + 0.5 - x) / stretch, yy + 0.5 - y) > r || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = yy * w + xx;
      if (cells[j] !== C.Free && cells[j] !== C.Street) continue;
      if (cells[j] === C.Free) cells[j] = C.Kept;
      if (cells[j] !== C.Street || g === 'flags') ground[j] = kind(g);
    }
  };
  const loose = (type: string, x: number, y: number, more: Record<string, unknown> = {}): boolean => {
    const c = cell(x, y);
    if (c === C.Wall || c === C.House || c === C.Water) return false;
    if (type === 'campfire' && hurt.pitch && hurt.dark?.includes(fort.section(x, y)?.ring.id ?? '')) return false;
    put(type, x, y, more);
    return true;
  };
  const bearing = (ring: Ring, id: string): number => fort.bearing(ring, ring.sections.findIndex((q) => q.id === id));

  // ---- The palace on its rock
  objects.push({ type: 'building', style: 'castle', x: fort.cx - 12, y: fort.cy + 3.4, w: 24, d: 14, h: 6.6, look: 0, burn: share(fort.cx, fort.cy) > 0.3 ? 3 : 0 });
  claim(fort.cx - 12, fort.cy + 3.4, 24, 15, C.House);
  landmarks.push({ name: 'palace', x: fort.cx, y: fort.cy + 5 });
  for (const [dx, dy] of [[-6.4, 6.6], [6.4, 6.6], [-3.6, 13.4], [3.6, 13.4]] as const) put('basket', fort.cx + dx, fort.cy + dy);
  put('well', fort.cx - 8.6, fort.cy + 8.6);
  put('statue', fort.cx + 8.6, fort.cy + 9.4);
  scenes.push({ kind: 'sentry', x: fort.cx, y: fort.cy + 4.3, a: S, section: 'rock' });

  // Behind the first row of houses on the quays there is only the wall, so nothing taller hides the water
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const { r, a } = fort.polar(x + 0.5, y + 0.5);
    if (r > river.to && r < ri.to && Math.abs(swing(S, a)) < 1.02 && cells[y * w + x] === C.Free) cells[y * w + x] = C.Kept;
  }

  // ---- The outer ring: the Highlands
  {
    const g = bearing(ro, 'gatewatch');
    // The yard behind the gate, wide enough for a thousand feet
    square(fort.cx, fort.cy + 95, 9, 'yard', 1.5);
    for (const [a, r, bw] of [[g - 0.3, 82, 13], [g + 0.3, 82, 13], [g - 0.36, 97, 12], [g + 0.36, 97, 12]] as const) great('gatewatch', 'barracks', a, r, bw, 5, 3.4, Math.round(r + a * 10), r < 90 && a < g ? 'barracks' : '');
    great('gatewatch', 'towerhouse', g - 0.13, 81, 5, 5, 7, 0, 'watch');
    great('gatewatch', 'towerhouse', g + 0.13, 81, 5, 5, 6.4, 2);
    for (const e of [-1, 1]) {
      scenes.push({ kind: 'drill', x: fort.cx + e * 9.5, y: fort.cy + 94, a: e < 0 ? 0 : Math.PI, section: 'gatewatch' });
      for (let i = 0; i < 4; i++) loose('dummy', fort.cx + e * (6.5 + i * 2.1), fort.cy + 100.4);
      loose('rack', fort.cx + e * 14.6, fort.cy + 91);
      loose('basket', fort.cx + e * 4.4, fort.cy + 101);
      loose('flag', fort.cx + e * 5, fort.cy + 87.4, { flag: lost.has('outer') ? 'demon' : 'brandaria' });
    }
  }
  {
    const g = bearing(ro, 'hammerfold');
    for (let i = 0; i < 9; i++) {
      const p = great('hammerfold', 'smithy', g + ((i % 5) - 2) * 0.15, i < 5 ? 83.5 : 97, 6.5, 5, 2.9, i, i === 2 ? 'smithies' : '');
      if (!p) continue;
      scenes.push({ kind: 'forge', x: p.x + 2.2, y: p.y + 1.2, a: -0.4, section: 'hammerfold' });
      loose('anvil', p.x + 2.9, p.y + 0.95);
      loose(i % 2 ? 'woodpile' : 'barrel', p.x + 6, p.y + 0.8);
    }
    great('hammerfold', 'store', g - 0.36, 90, 9, 5, 3, 1);
    great('hammerfold', 'broch', g + 0.38, 84, 7, 7, 7.4, 1, 'broch');
  }
  {
    // A ring of stones that was there before the walls
    const g = bearing(ro, 'stones');
    const c = fort.at(92.5, g);
    square(c.x, c.y, 8.4, 'heather', 1.25);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      put(`menhir_${[0, 1, 0, 2][i % 4]!}`, c.x + Math.cos(a) * 7.2, c.y + Math.sin(a) * 5.6);
    }
    put('menhir_2', c.x, c.y);
    put('cairn', c.x + 2.6, c.y + 1.6);
    landmarks.push({ name: 'stones', x: c.x, y: c.y + 1 });
    scenes.push({ kind: 'pray', x: c.x - 1.4, y: c.y + 1.4, a: 0, section: 'stones' });
    great('stones', 'kirk', g + 0.3, 81.5, 5, 8, 3.2, 0, 'oldkirk');
    great('stones', 'broch', g - 0.34, 82, 7, 7, 7.8, 3);
    great('stones', 'towerhouse', g - 0.17, 81, 5, 5, 7, 4);
  }
  {
    const g = bearing(ro, 'barleymow');
    for (let i = 0; i < 6; i++) great('barleymow', 'granary', g + (i - 2.5) * 0.13, i % 2 ? 82.4 : 97, 6, 6, 5.2, i, i === 2 ? 'granaries' : '');
    for (let i = 0; i < 3; i++) great('barleymow', 'store', g + (i - 1) * 0.24, 96, 9, 5, 3, i);
    great('barleymow', 'kirk', g + 0.4, 84, 5, 8, 3.2, 2);
    for (let i = 0; i < 16; i++) {
      const p = fort.at(rng.range(78, 100), g + rng.range(-0.44, 0.44));
      if (cell(p.x, p.y) === C.Free) loose(rng.pick(['hay', 'hay', 'sacks', 'cart']), p.x, p.y);
    }
  }
  {
    const g = bearing(ro, 'drovers');
    const c = fort.at(93, g);
    square(c.x, c.y, 8, 'yard', 1.4);
    landmarks.push({ name: 'market', x: c.x, y: c.y + 1 });
    for (let i = 0; i < 8; i++) loose('stall', c.x + ((i % 4) - 1.5) * 5, c.y + (i < 4 ? -3.4 : 3));
    scenes.push({ kind: 'market', x: c.x, y: c.y, a: S, section: 'drovers' });
    loose('well', c.x, c.y + 6.2);
    great('drovers', 'store', g + 0.33, 82, 9, 5, 3, 2);
    great('drovers', 'towerhouse', g - 0.24, 81, 5, 5, 6.4, 5);
  }
  {
    // Tents, soup, and a long house full of beds
    const g = bearing(ro, 'wayfarers');
    const c = fort.at(94, g);
    square(c.x, c.y, 8, 'dirt', 1.35);
    great('wayfarers', 'barracks', g, 81.6, 13, 5, 3.2, 5, 'beds');
    for (let i = 0; i < 9; i++) loose('tent', c.x + ((i % 5) - 2) * 4.2 + (i > 4 ? 2 : 0), c.y + (i > 4 ? 3.4 : -2.4));
    for (const dx of [-5, 4.4]) loose('campfire', c.x + dx, c.y + 0.6);
    scenes.push({ kind: 'camp', x: c.x, y: c.y + 0.6, a: S, section: 'wayfarers' }, { kind: 'heal', x: c.x + 9, y: c.y - 2, a: S, section: 'wayfarers' }, { kind: 'play', x: c.x - 8, y: c.y + 1, a: 0, section: 'wayfarers' });
    great('wayfarers', 'kirk', g - 0.36, 84, 5, 8, 3.2, 4);
  }

  // ---- The old town
  {
    const g = bearing(rm, 'mercat');
    const c = fort.at(60.5, g);
    great('mercat', 'tolbooth', g + 0.24, 54.4, 10, 4, 4.4, 0, 'tolbooth', 1);
    square(c.x, c.y, 5.6, 'setts', 2.1);
    put('mercat_cross', c.x - 7.4, c.y + 0.4);
    claim(c.x - 9, c.y + 2, 3.4, 3.4, C.Kept);
    landmarks.push({ name: 'mercat', x: c.x - 7.4, y: c.y + 2 });
    for (let i = 0; i < 6; i++) loose('stall', c.x + 5 + (i % 3) * 3.6, c.y + (i < 3 ? -3.6 : 3.8));
    loose('well', c.x + 7.8, c.y + 0.2);
    scenes.push({ kind: 'market', x: c.x + 8, y: c.y, a: S, section: 'mercat' }, { kind: 'pipe', x: c.x - 9.6, y: c.y + 3.4, a: 0, section: 'mercat' });
  }
  {
    const g = bearing(rm, 'kirkwynd');
    great('kirkwynd', 'kirk', g - 0.34, 54.6, 6, 8, 4, 0, 'kirk');
    great('kirkwynd', 'kirk', g + 0.36, 66, 5, 7, 3.4, 5);
    const p = great('kirkwynd', 'barracks', g + 0.12, 54.4, 11, 5, 3.8, 7, 'healers');
    if (p) scenes.push({ kind: 'heal', x: p.x + 5.4, y: p.y + 2.2, a: S, section: 'kirkwynd' });
    scenes.push({ kind: 'pray', x: fort.at(60.5, g - 0.3).x, y: fort.at(60.5, g - 0.3).y, a: S, section: 'kirkwynd' });
  }
  {
    const p = great('lanterns', 'tenement', bearing(rm, 'lanterns'), 55, 7, 6, 7, 2, 'tavern');
    if (p) scenes.push({ kind: 'tavern', x: p.x + 3, y: p.y + 1.8, a: S, section: 'lanterns' });
    const q = fort.at(67, bearing(rm, 'chandlers'));
    square(q.x, q.y, 4.6, 'setts', 1);
    for (let i = 0; i < 4; i++) loose('stall', q.x + ((i % 2) - 0.5) * 4, q.y + (i < 2 ? -2.4 : 2));
    scenes.push({ kind: 'market', x: q.x, y: q.y, a: S, section: 'chandlers' });
  }

  // ---- The inner ring
  {
    const g = bearing(ri, 'minster');
    const c = fort.at(35, g);
    square(c.x, c.y + 3, 11.5, 'lawn', 1.25);
    // The cathedral stands on its own green, so the green makes room for it
    for (let yy = -16; yy < 9; yy++) for (let xx = -12; xx < 12; xx++) {
      const j = Math.floor(c.y + yy) * w + Math.floor(c.x + xx);
      if (cells[j] === C.Kept) cells[j] = C.Free;
    }
    const p = great('minster', 'cathedral', g, 33, 14, 11, 6.6, 0, 'cathedral', 2);
    great('minster', 'roundtower', g + 0.66, 31, 4, 4, 11, 0, 'roundtower');
    if (p) {
      for (const dx of [-2.6, 17.4]) loose('high_cross', p.x + dx, p.y + 2.4);
      for (let i = 0; i < 7; i++) loose('menhir_1', p.x - 4.4 + (i % 2) * 1.6, p.y - 2 - i * 1.3);
      scenes.push({ kind: 'pray', x: p.x + 7.4, y: p.y + 2.6, a: -S, section: 'minster' }, { kind: 'play', x: p.x + 12, y: p.y + 5, a: 0, section: 'minster' });
    }
  }
  {
    const g = bearing(ri, 'fairdoor');
    const c = fort.at(34.6, g);
    square(c.x, c.y, 6.2, 'lawn', 1.35);
    put('spring', c.x, c.y);
    claim(c.x - 2, c.y + 2, 4, 4, C.Kept);
    landmarks.push({ name: 'square', x: c.x, y: c.y + 2.4 });
    for (const [dx, dy] of [[-6, -2.6], [6, -2.6], [-6, 3], [6, 3], [0, -4.4], [0, 4.6]] as const) loose('tree', c.x + dx, c.y + dy, { kind: 'green', look: Math.abs(Math.round(dx + dy)) % 3 });
    for (const dx of [-3.4, 3.4]) loose('high_cross', c.x + dx, c.y + 3.2);
    great('fairdoor', 'roundtower', g - 0.6, 30.6, 4, 4, 11.6, 2, 'eastertower');
    scenes.push({ kind: 'play', x: c.x + 3, y: c.y - 1.6, a: 0, section: 'fairdoor' });
  }
  {
    // A square by the river, and somebody in bronze who looks at the water
    const c = fort.at(41, bearing(ri, 'quays') - 0.3);
    square(c.x, c.y, 3, 'flags', 1.4);
    put('statue', c.x, c.y);
    landmarks.push({ name: 'quays', x: c.x, y: c.y + 1 });
    for (const b of river.bridges) for (const e of [-1, 1]) for (const r of [river.from - 0.5, river.to + 0.5]) {
      const off = (b === 90 ? plan.mile / 2 + 0.7 : 2.4) / r;
      put('lamp', fort.at(r, b * RAD + e * off).x, fort.at(r, b * RAD + e * off).y);
    }
  }

  // ---- Houses, row after row, wherever there is room
  // Which kinds there are, how wide, how high and how often: the table in docs/buildings.md
  const STYLE: Record<string, { list: HouseKind[]; gap: number[]; lane: number; skip: number }> = {
    outer: { gap: [1, 3], lane: 2, skip: 0.16, list: kindsOf('outer') },
    old: { gap: [0, 0, 0, 0, 1], lane: 1, skip: 0, list: kindsOf('old') },
    inner: { gap: [0, 0, 1], lane: 1, skip: 0, list: kindsOf('inner') },
  };
  for (const ring of [ro, rm, ri]) {
    const st = STYLE[ring.id]!;
    const total = st.list.reduce((n, k) => n + k.odds, 0);
    const smallest = Math.min(...st.list.flatMap((k) => k.w));
    for (let y = Math.floor(fort.cy - ring.to); y < fort.cy + ring.to; y++) for (let x = Math.floor(fort.cx - ring.to); x < fort.cx + ring.to; x++) {
      const here = fort.section(x + 0.5, y - 0.5);
      if (here?.ring !== ring || cell(x + 0.5, y - 0.5) !== C.Free || !fits(x, y, smallest, st.list[0]!.d, here.section.id, st.lane)) continue;
      if (rng.chance(st.skip)) {
        x += 2;
        continue;
      }
      let pick = rng.next() * total;
      const first = st.list.find((q) => (pick -= q.odds) < 0) ?? st.list[0]!;
      // If the one that was drawn is too wide for the gap, another one may still fit
      let [k, wide] = [first, 0];
      for (const q of [first, ...st.list.filter((x2) => x2 !== first)]) if ((wide = [...q.w].sort(() => rng.next() - 0.5).find((n) => fits(x, y, n, q.d, here.section.id, st.lane)) ?? 0)) {
        k = q;
        break;
      }
      if (!wide) continue;
      const look = rng.int(0, 7);
      // The farther south in its ring, the more it would hide: those houses stay lower
      const south = Math.sin(fort.polar(x, y).a) > 0.2 && fort.polar(x, y).r > ring.road;
      const tall = k.h[south ? 0 : rng.int(0, k.h.length - 1)]!;
      house(k.id, x, y, wide, k.d, south && ring.id === 'old' ? tall - 0.8 : tall, look);
      claim(x, y + st.lane, wide, st.lane, C.Kept);
      x += wide - 1 + rng.pick(st.gap);
    }
  }

  // ---- Lamps, and what stands about
  const lampRow = (path: Point[], every: number, off: number, type = 'lamp'): void => {
    let run = every / 2;
    let side = 1;
    for (let i = 1; i < path.length; i++) {
      const [p, q] = [path[i - 1]!, path[i]!];
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      for (; run < l; run += every) {
        const k = run / l;
        const [nx, ny] = [-(q.y - p.y) / l, (q.x - p.x) / l];
        side = -side;
        const at = { x: p.x + (q.x - p.x) * k + nx * off * side, y: p.y + (q.y - p.y) * k + ny * off * side };
        if (fort.gap(at.x, at.y) > 0.6 && cell(at.x, at.y) !== C.House && cell(at.x, at.y) !== C.Water) put(type, at.x, at.y);
      }
      run -= l;
    }
  };
  lampRow(arc(ro.road, 0, 360), 15, 2.5);
  lampRow(arc(rm.road, 0, 360), 10, 2.3);
  lampRow(arc(ri.road, 0, 360), 9, 2);
  lampRow(arc(QUAY, 32, 148), 12, 1.6);
  lampRow(arc(river.to + 1.9, 32, 148), 12, 1.7);
  lampRow([fort.at(100, S), fort.at(50, S)], 8, plan.mile / 2 + 0.3);
  // Every gate has two fires and two flags, and a sign for strangers
  for (const wall of fort.walls) for (const g of wall.gates) for (const e of [-1, 1]) {
    const inR = wall.from - 1.3;
    const off = plan.gate / 2 + 1.5;
    const p = fort.at(inR, g * RAD + (e * off) / inR);
    if (cell(p.x, p.y) !== C.House) put('basket', p.x, p.y);
    const q = fort.at(wall.to + 1.6, g * RAD + (e * off) / wall.to);
    if (cell(q.x, q.y) !== C.House) put('basket', q.x, q.y);
  }
  const trim: Record<string, string[]> = {
    outer: ['barrel', 'barrel', 'peat', 'woodpile', 'hay', 'cart', 'laundry_0', 'laundry_1', 'sacks', 'crate', 'well', 'cairn'],
    old: ['barrel', 'crate', 'sacks', 'cargo', 'barrel', 'pots', 'laundry_0', 'laundry_1', 'cart'],
    inner: ['barrel', 'pots', 'crate', 'sacks'],
  };
  const taken: Point[] = [];
  const far = (x: number, y: number, d: number): boolean => taken.every((q) => Math.hypot(q.x - x, q.y - y) > d);
  for (const ring of [ro, rm, ri]) {
    const n = { outer: 210, old: 120, inner: 44 }[ring.id]!;
    for (let i = 0, k = 0; i < n * 14 && k < n; i++) {
      const p = fort.at(rng.range(ring.from + 1.6, ring.to - 1.6), rng.range(0, Math.PI * 2));
      const type = rng.pick(trim[ring.id]!);
      const wide = type.startsWith('laundry') || type === 'cart' ? 2.2 : 0.8;
      if ([-wide, 0, wide].some((dx) => ![C.Free, C.Kept].includes(cell(p.x + dx, p.y))) || cell(p.x, p.y + 0.8) === C.Street || fort.gap(p.x, p.y) < 1 || !far(p.x, p.y, 2.4)) continue;
      taken.push(p);
      put(type, p.x, p.y);
      k++;
    }
    // Something green, in every corner nobody uses
    const m = { outer: 520, old: 60, inner: 90 }[ring.id]!;
    for (let i = 0; i < m; i++) {
      const p = fort.at(rng.range(ring.from + 1, ring.to - 1), rng.range(0, Math.PI * 2));
      const c = cell(p.x, p.y);
      if ((c !== C.Free && c !== C.Kept) || fort.gap(p.x, p.y) < 0.6) continue;
      const g = GROUNDS[ground[Math.floor(p.y) * w + Math.floor(p.x)]!]!;
      if (g !== 'grass' && g !== 'heather' && g !== 'lawn') continue;
      put('tuft', p.x, p.y, { kind: ring.id === 'outer' ? rng.pick(['heather', 'heather', 'green', 'gold', 'green']) : 'green', look: rng.int(0, 3) });
    }
  }
  for (let i = 0, k = 0; i < 900 && k < 46; i++) {
    const p = fort.at(rng.range(77, 101), rng.range(0, Math.PI * 2));
    if (cell(p.x, p.y) !== C.Free || cell(p.x, p.y + 1) === C.Street || !far(p.x, p.y, 3)) continue;
    taken.push(p);
    k++;
    put('tree', p.x, p.y, { kind: rng.pick(['green', 'pine', 'amber']), look: rng.int(0, 2) });
  }
  // ---- Outside: moor, stones, and a few who have not reached the gate yet
  for (let i = 0; i < 620; i++) {
    const p = { x: rng.range(1, w - 1), y: rng.range(1, h - 1) };
    const { r } = fort.polar(p.x, p.y);
    if (r < outer.to + 3 || cell(p.x, p.y) !== C.Free) continue;
    const k = rng.next();
    if (k < 0.74) put('tuft', p.x, p.y, { kind: rng.pick(['heather', 'heather', 'heather', 'gold', 'green']), look: rng.int(0, 3) });
    else if (k < 0.88) put('rock', p.x, p.y, { look: rng.int(0, 2) });
    else if (k < 0.97) put('tree', p.x, p.y, { kind: 'pine', look: rng.int(0, 2) });
    else put(`menhir_${rng.int(0, 2)}`, p.x, p.y);
  }
  if (hurt.hearth) put('campfire', hurt.hearth[0]!, hurt.hearth[1]!);
  for (const [x, y, t] of [[fort.cx + 11, outer.to + fort.cy + 7, 'signpost'], [fort.cx - 9, fort.cy + 118, 'tent'], [fort.cx - 14, fort.cy + 121, 'tent'], [fort.cx - 11, fort.cy + 122.6, 'campfire'], [fort.cx + 24, fort.cy + 122, 'cart'], [fort.cx + 32, fort.cy + 134, 'high_cross'], [fort.cx - 22, fort.cy + 126, 'menhir_2']] as const) put(t, x, y);
  put('signpost', fort.cx + 4.4, fort.cy + 86.4);
  put('signpost', fort.cx + 4.6, fort.cy + 56.4);
  put('signpost', fort.cx + 4.4, fort.cy + 39.6);
  put('signpost', fort.at(ro.road, 150 * RAD).x, fort.at(ro.road, 150 * RAD).y + 2.8);
  put('signpost', fort.at(ro.road, 30 * RAD).x, fort.at(ro.road, 30 * RAD).y + 2.8);
  put('signpost', fort.at(ro.road, 270 * RAD).x + 3.4, fort.at(ro.road, 270 * RAD).y + 2.8);

  // ---- What the siege has done to it
  const wreckage = new Rng(plan.seed + 77);
  if (night) {
    for (const [id, n] of Object.entries(hurt.dead ?? {})) {
      const wall = fort.walls.find((q) => q.id === id)!;
      for (let i = 0; i < n; i++) {
        // The first ones fell above the gate
        const a = S + (wreckage.next() - 0.5) * Math.PI * (0.35 + (i / n) * 1.65);
        const p = fort.at((wall.from + wall.to) / 2 + wreckage.range(-0.9, 0.9), a);
        put(`fallen_${wreckage.int(0, 2)}`, p.x, p.y, { high: wall.high });
      }
    }
    for (let i = 0; i < (hurt.fires ?? 0); i++) {
      const rings = Object.entries(hurt.rings ?? {}).filter(([id]) => id !== 'palace');
      const id = rings[i % Math.max(1, rings.length)]?.[0];
      const ring = fort.rings.find((q) => q.id === id);
      if (!ring || (hurt.pitch && hurt.dark?.includes(ring.id))) continue;
      for (let t = 0; t < 12; t++) {
        const p = fort.at(wreckage.range(ring.from + 2, ring.to - 2), S + (wreckage.next() - 0.5) * Math.PI * 1.9);
        if (cell(p.x, p.y) === C.House || fort.gap(p.x, p.y) < 1) continue;
        put('blaze', p.x, p.y, { size: wreckage.pick(['medium', 'large']) });
        put('rubble', p.x + 0.9, p.y + 0.4);
        break;
      }
    }
    for (const ring of fort.rings) {
      const s = hurt.rings?.[ring.id] ?? 0;
      for (let i = 0; i < s * 60; i++) {
        const p = fort.at(wreckage.range(ring.from + 1.5, ring.to - 1.5), wreckage.range(0, Math.PI * 2));
        const c = cell(p.x, p.y);
        if (c === C.House || c === C.Water || fort.gap(p.x, p.y) < 1) continue;
        put(c === C.Street ? `fallen_${wreckage.int(0, 2)}` : wreckage.pick(['rubble', 'wreck', 'charred_1', 'barricade']), p.x, p.y);
      }
    }
    // Their banners stand along the roads of every ring they hold, and before each gate that is still held against them
    for (const ring of fort.rings) if (lost.has(ring.id)) {
      const n = Math.round((Math.PI * 2 * ring.road) / 26);
      for (let i = 0; i < n; i++) {
        const a = S + ((i + 0.5) / n) * Math.PI * 2;
        const p = fort.at(ring.road + (i % 2 ? 2.7 : -2.7), a);
        if (cell(p.x, p.y) !== C.House && cell(p.x, p.y) !== C.Water && fort.gap(p.x, p.y) > 0.8) put('flag', p.x, p.y, { flag: 'demon' });
      }
      const wall = fort.walls.find((q) => q.to === ring.from);
      for (const g of wall?.gates ?? []) for (const [dr, da, what] of [[2.2, -2.2, 'barricade'], [2.4, 1.9, 'barricade'], [3.6, 0, 'rubble'], [4.2, -3.2, 'blaze'], [4, 3.4, 'blaze']] as const) {
        const p = fort.at(ring.from + dr, g * RAD + da / ring.from);
        if (hurt.pitch && what === 'blaze') continue;
        if (g === 90 && what === 'rubble') continue;
        put(what, p.x, p.y, what === 'blaze' ? { size: 'medium' } : {});
      }
    }
    // Lamps go out where nobody is left to fill them
    for (let i = objects.length - 1; i >= 0; i--) {
      const o = objects[i]!;
      if ((o.type === 'lamp' || o.type === 'basket') && hurt.dark?.includes(fort.section(o.x, o.y)?.ring.id ?? '')) objects.splice(i, 1);
      else if ((o.type === 'laundry_0' || o.type === 'laundry_1' || o.type === 'stall' || o.type === 'tent') && share(o.x, o.y) > wreckage.next()) objects.splice(i, 1);
    }
  }

  // ---- Towers: two beside every gate, and the rest at even steps along the walls
  const held = new Set(fort.walls.filter((wall) => !fort.rings.some((q) => q.to === wall.from && lost.has(q.id))).map((wall) => wall.id));
  fort.walls.forEach((wall, n) => {
    const luck = (a: number): number => ((hurt.walls?.[wall.id] ?? 0) * (0.3 + 0.7 * ((1 + Math.cos(swing(S, a))) / 2)) > new Rng(Math.round(a * 97) + n + 900).next() * 1.5 ? 1 : 0);
    const tower = (style: string, a: number, r: number, wide: number, high: number, look: number, burn = luck(a)): void => {
      const p = fort.at(r, a);
      objects.push({ type: 'tower', style, x: Math.round((p.x - wide / 2) * 16) / 16, y: Math.round((p.y + wide * 0.31) * 12) / 12, w: wide, d: wide, h: high, look, burn, ...(held.has(wall.id) ? {} : { flag: 'demon' }) });
    };
    const big = [5.4, 4.6, 3.2, 4.4][n]!;
    const gates = wall.gates.map((g) => g * RAD);
    for (const g of gates) for (const e of [-1, 1]) tower('gatetower', g + (e * (plan.gate / 2 + big / 2 + 0.1)) / wall.to, Math.sin(g) > 0 ? wall.to - 0.4 : wall.from + 0.4, big, wall.high + [3.2, 2.8, 1.6, 2.6][n]!, n);
    if (!wall.towers) return;
    const count = Math.round((Math.PI * 2 * wall.to) / wall.towers);
    for (let i = 0; i < count; i++) {
      const a = S + ((i + 0.5) / count) * Math.PI * 2;
      if (gates.some((g) => Math.abs(swing(g, a)) * wall.to < 13)) continue;
      tower('bastion', a, wall.to + 0.5, [5, 4.2, 3, 4][n]!, wall.high + [1.9, 1.7, 1, 1.6][n]!, n + (i % 2 ? 8 : 0));
    }
  });

  // ---- Where the guards walk
  const patrols: Point[][] = [];
  for (const wall of fort.walls) {
    const r = (wall.from + wall.to) / 2;
    const n = { outer: 12, middle: 8, divider: 5, inner: 4 }[wall.id] ?? 4;
    for (let i = 0; i < n; i++) patrols.push(arc(r, (360 / n) * i, (360 / n) * (i + 1), 2.4));
  }
  for (const s of fort.spurs) patrols.push([fort.at(s.from - 1, s.a), fort.at(s.gate.at, s.a), fort.at(s.to + 1.4, s.a)]);

  const LETTER: Record<GroundKind, string> = { grass: 'g', cobble: 'o', setts: 'p', flags: 'p', dirt: 'r', heather: 'g', water: 'w', lawn: 'g', quay: 'p', yard: 'r' };
  const rows = Array.from({ length: h }, (_, y) => {
    let row = '';
    for (let x = 0; x < w; x++) row += fort.gap(x + 0.5, y + 0.5) < 0 ? 'W' : cells[y * w + x] === C.Water ? 'w' : LETTER[GROUNDS[ground[y * w + x]!]!];
    return row;
  });
  void built;
  const isWet = (x: number, y: number): boolean => {
    const { r, a } = fort.polar(x, y);
    return wet(r, a);
  };
  return { fort, plan, night, hurt, w, h, rows, ground, objects, streets, patrols, scenes, landmarks, wet: isWet };
}

/** The city as a map the game can walk on. */
export function cityMap(plan: CityPlan, night = 0): MapData {
  const c = city(plan, night);
  return { id: 'midstad', theme: 'midstad', outdoors: true, peaceful: true, rows: c.rows, start: { x: c.fort.cx, y: c.fort.cy + 100 }, objects: c.objects, city: c } as MapData;
}

export interface Area {
  /** The ring it lies in, or '' for the land outside. */
  ring: string;
  cells: number;
  /** Somewhere in the middle of it. */
  x: number;
  y: number;
}
/**
 * Pours water into the city with every gate shut, and looks how many pools there are. This does not believe the plan:
 * it counts what the walls really cut off from each other. `label` holds the number of the pool for every square.
 */
export function survey(c: City): { label: Uint8Array; areas: Area[] } {
  const { fort, w, h } = c;
  const label = new Uint8Array(w * h);
  const areas: Area[] = [];
  const open = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && !label[y * w + x] && fort.gap(x + 0.5, y + 0.5, true, true) > 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!open(x, y)) continue;
    const n = areas.length + 1;
    const queue: number[] = [y * w + x];
    label[y * w + x] = n;
    for (let i = 0; i < queue.length; i++) {
      const [cx, cy] = [queue[i]! % w, (queue[i]! / w) | 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (open(cx + dx, cy + dy)) {
        label[(cy + dy) * w + cx + dx] = n;
        queue.push((cy + dy) * w + cx + dx);
      }
    }
    // A nook between two stones is not a part of a city
    if (queue.length < 40) {
      for (const q of queue) label[q] = 255;
      areas.push({ ring: '', cells: 0, x, y });
      continue;
    }
    // The square nearest to the middle of all of them
    const [sx, sy] = [queue.reduce((s, q) => s + (q % w), 0) / queue.length, queue.reduce((s, q) => s + ((q / w) | 0), 0) / queue.length];
    const mid = queue.reduce((a, b) => (Math.hypot((a % w) - sx, ((a / w) | 0) - sy) < Math.hypot((b % w) - sx, ((b / w) | 0) - sy) ? a : b));
    const [mx, my] = [mid % w, (mid / w) | 0];
    const { r } = fort.polar(mx + 0.5, my + 0.5);
    areas.push({ ring: fort.rings.find((q) => r >= q.from && r < q.to)?.id ?? '', cells: queue.length, x: mx, y: my });
  }
  for (let i = 0; i < label.length; i++) if (label[i] === 255) label[i] = 0;
  return { label, areas };
}
/** How many parts each ring really has. */
export function census(c: City): Record<string, number> {
  const { areas } = survey(c);
  return Object.fromEntries(c.fort.rings.map((r) => [r.id, areas.filter((a) => a.ring === r.id).length]));
}
