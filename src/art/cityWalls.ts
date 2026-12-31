import { hash2 } from '../core/rng';
import type { City } from '../world/city';
import { swing, type RingWall, type Spur } from '../world/fort';
import { dim, mix } from './colour';
import { ashlar, drystone, mossy, rubble, type Paint } from './masonry';
import { clouds, cracks } from './noise';

// The walls of Midstad, painted from their plan. Every place in the city has a height, and the painter goes over it
// column by column, from the back to the front, so whatever stands nearer covers what is behind it.

/** A piece of wall, 32 pixels wide. */
export interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
  px: Uint8ClampedArray;
  /** What it stands in front of. */
  z: number;
  /** The battlements at the near edge, which stand in front of whoever walks behind them. */
  rail: boolean;
  /** The last row of ground the wall stands on. Together with `z` it says whose passage this is. */
  end?: number;
}
const TW = 16;
const TH = 12;
export const STRIP = 32;
const RAD = Math.PI / 180;
const S = Math.PI / 2;
/** Battlements: how high they stand above the walk, in pixels. */
const TEETH = 11;

interface Look {
  face: Paint;
  walk: Paint;
  cap: number;
  teeth: Paint;
}
const looks = new Map<string, Look>();
function lookOf(id: string): Look {
  let l = looks.get(id);
  if (l) return l;
  const flag = (colour: number, seed: number, moss: number): Paint => (x, y) => {
    const row = Math.floor(y / 9);
    const X = x + hash2(row, 2, seed) * 30;
    const wide = 13 + hash2(row, 4, seed) * 7;
    if ((((X % wide) + wide) % wide) < 1 || (((y % 9) + 9) % 9) < 1) return hash2(x >> 1, y >> 1, 8) > 1 - moss ? 0x5a6a3a : dim(colour, 0.5);
    return dim(colour, 0.84 + hash2(Math.floor(X / wide), row, seed) * 0.26 + hash2(x | 0, y | 0, 4) * 0.08);
  };
  if (id === 'outer') l = { face: ((): Paint => {
    const [low, high] = [mossy(drystone(0x86848e, 3), 67, 5, 1.1), mossy(rubble(0x8c8a96, 7, 14, 9), 67, 9, 0.7)];
    return (x, y) => (y < 24 + (clouds(x * 0.03, 2, 15, 2) - 0.5) * 12 ? low(x, y) : high(x, y));
  })(), walk: flag(0x9a96a0, 6, 0.4), cap: 0xb4aca0, teeth: rubble(0x8c8a96, 13, 11, 7) };
  else if (id === 'middle') l = { face: ashlar(0x968c84, 5, 14, 8, 0.6), walk: flag(0x8e8688, 7, 0.2), cap: 0xb0a490, teeth: ashlar(0x968c84, 6, 9, 6, 0.4) };
  else if (id === 'divider') l = { face: ashlar(0xb0a698, 8, 12, 7, 0.36), walk: flag(0xb0a89c, 8, 0.1), cap: 0xd0c6b4, teeth: ashlar(0xb0a698, 9, 8, 5, 0.2) };
  else if (id === 'inner') l = { face: ashlar(0xa8a098, 11, 15, 9, 0.3), walk: flag(0xa8a4a4, 9, 0.1), cap: 0xd0c8b8, teeth: ashlar(0xa8a098, 12, 9, 6, 0.2) };
  else l = { face: rubble(0x8c8890, 17, 11, 7), walk: flag(0x94909a, 10, 0.3), cap: 0xb0a89c, teeth: rubble(0x8c8890, 18, 9, 6) };
  looks.set(id, l);
  return l;
}

/** Where a line straight down the picture crosses the walls: from, to, in metres from the top. */
function crossings(c: City, x: number): [number, number][] {
  const { fort } = c;
  const dx = x - fort.cx;
  const out: [number, number][] = [];
  for (const w of fort.walls) {
    if (Math.abs(dx) >= w.to) continue;
    const o = Math.sqrt(w.to ** 2 - dx * dx);
    if (Math.abs(dx) >= w.from) out.push([fort.cy - o, fort.cy + o]);
    else {
      const i = Math.sqrt(w.from ** 2 - dx * dx);
      out.push([fort.cy - o, fort.cy - i], [fort.cy + i, fort.cy + o]);
    }
  }
  for (const s of fort.spurs) for (const [a, b] of s.open ? [[s.from - 0.3, s.gate.at - s.gate.half], [s.gate.at + s.gate.half, s.to + 0.3]] : [[s.from - 0.3, s.to + 0.3]]) {
    const [cos, sin] = [Math.cos(s.a), Math.sin(s.a)];
    const p = ([[a!, -s.half], [b!, -s.half], [b!, s.half], [a!, s.half]] as const).map(([r, t]) => [r * cos - t * sin, r * sin + t * cos] as const);
    let [y0, y1] = [Infinity, -Infinity];
    for (let i = 0; i < 4; i++) {
      const [q, n] = [p[i]!, p[(i + 1) % 4]!];
      if ((q[0] - dx) * (n[0] - dx) > 0 || q[0] === n[0]) continue;
      const y = q[1] + ((n[1] - q[1]) * (dx - q[0])) / (n[0] - q[0]);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    if (y1 > y0) out.push([fort.cy + y0, fort.cy + y1]);
  }
  out.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const q of out) {
    const last = merged.at(-1);
    if (last && q[0] <= last[1] + 0.02) last[1] = Math.max(last[1], q[1]);
    else merged.push([...q]);
  }
  return merged;
}
type Owner = { wall: RingWall; spur?: undefined } | { wall?: undefined; spur: Spur };
function owner(c: City, r: number, a: number): Owner | null {
  for (const wall of c.fort.walls) if (r >= wall.from - 0.02 && r <= wall.to + 0.02) return { wall };
  let best: Spur | null = null;
  let near = 9;
  for (const s of c.fort.spurs) {
    if (r < s.from - 1 || r > s.to + 1) continue;
    const t = Math.abs(swing(s.a, a)) * r;
    if (t < near) {
      near = t;
      best = s;
    }
  }
  return best && near < best.half + 0.2 ? { spur: best } : null;
}
/** How badly the wall is hurt here. The south, where they come from, is always the worst. */
function hurtAt(c: City, o: Owner, a: number): number {
  const id = o.wall?.id ?? { outer: 'outer', old: 'middle', inner: 'divider' }[o.spur!.ring] ?? 'outer';
  const all = c.hurt.walls?.[id] ?? 0;
  return all * (0.42 + 0.58 * ((1 + Math.cos(swing(S, a))) / 2) ** 1.4);
}

/** Long stretches that run up the picture are cut into lengths of four metres, so that houses can stand between them. */
const BAND = 48;
class Sheet {
  top = Infinity;
  low = -Infinity;
  z: number;
  end = -Infinity;
  private readonly rows = new Map<number, Uint8ClampedArray>();
  constructor(readonly rail: boolean) {
    this.z = rail ? -Infinity : Infinity;
  }
  put(i: number, Y: number, v: number): void {
    let row = this.rows.get(Y);
    if (!row) {
      this.rows.set(Y, (row = new Uint8ClampedArray(STRIP * 4)));
      if (Y < this.top) this.top = Y;
      if (Y > this.low) this.low = Y;
    }
    row[i * 4] = v >> 16;
    row[i * 4 + 1] = (v >> 8) & 255;
    row[i * 4 + 2] = v & 255;
    row[i * 4 + 3] = 255;
  }
  piece(x: number): Piece | null {
    if (!this.rows.size) return null;
    const h = this.low - this.top + 1;
    const px = new Uint8ClampedArray(STRIP * h * 4);
    for (const [y, row] of this.rows) px.set(row, (y - this.top) * STRIP * 4);
    return { x, y: this.top, w: STRIP, h, px, z: this.rail ? this.z - 2 : this.z + 2, rail: this.rail, end: this.end };
  }
}

/** Everything of the walls that stands in one strip of the picture. */
export function wallStrip(c: City, strip: number): Piece[] {
  const { fort } = c;
  const x0 = strip * STRIP;
  const sheets = new Map<string, Sheet>();
  const sheet = (rail: boolean, band: number): Sheet => {
    const key = `${rail}${band}`;
    let s = sheets.get(key);
    if (!s) sheets.set(key, (s = new Sheet(rail)));
    return s;
  };
  for (let i = 0; i < STRIP; i++) {
    const X = x0 + i;
    const mx = (X + 0.5) / TW;
    for (const [ya, yb] of crossings(c, mx)) {
      const [Y0, Y1] = [Math.round(ya * TH), Math.round(yb * TH)];
      // Short runs stay in one piece
      const short = Y1 - Y0 < BAND * 1.6;
      let body = sheet(false, Math.floor(Y0 / BAND));
      body.z = Math.min(body.z, Y0);
      let lastH = -1;
      for (let Y = Y0; Y < Y1; Y++) {
        if (!short && Y > Y0 + BAND / 2 && Y % BAND === 0) {
          body = sheet(false, Y / BAND);
          body.z = Math.min(body.z, Y);
        }
        body.end = Math.max(body.end, Y);
        const my = (Y + 0.5) / TH;
        const { r, a } = fort.polar(mx, my);
        const o = owner(c, r, a);
        if (!o) continue;
        const l = lookOf(o.wall?.id ?? 'spur');
        const gap = -fort.gap(mx, my, true);
        const high = Math.max(0, fort.walk(Math.max(0, r), a));
        const hurt = hurtAt(c, o, a);
        // Where stones have been thrown at it the edge is gone, and in some places half the wall
        let H = Math.round((high > 0 ? high : (o.wall?.high ?? o.spur!.low)) * TW);
        const u = o.wall ? a * ((o.wall.from + o.wall.to) / 2) * TW : r * TW;
        const v = o.wall ? (r - o.wall.from) * TW : swing(o.spur!.a, a) * r * TW + 40;
        if (hurt > 0.3) {
          const bite = clouds(u * 0.011, 3, 61, 2);
          if (bite > 0.72 - hurt * 0.1) H = Math.round(H * (1 - Math.min(0.62, (bite - (0.72 - hurt * 0.1)) * 7 * hurt)) + (hash2(X >> 2, Y >> 2, 5) - 0.5) * 5);
        }
        if (lastH > H + 1) for (let q = H; q < lastH; q++) body.put(i, Y - q, dim(l.face(X + Y * 0.5, q), 0.6));
        lastH = H;
        // The walk
        let col = dim(l.walk(u, v), Math.min(1, 0.62 + gap * 0.42));
        if (hurt > 0.05 && clouds(u * 0.03, v * 0.05, 23, 2) > 0.86 - hurt * 0.3) col = mix(col, 0x1c1614, 0.55);
        body.put(i, Y - H, col);
        if (gap >= 0.5) continue;
        // Battlements along every edge, but not where two walls meet
        const along = Math.abs(u) + 900 + (o.wall ? 0 : v * 0.3);
        const n = Math.floor(along / 22);
        const tooth = along - n * 22 < 13;
        const gone = hurt > 0.12 && hash2(n, Math.round(high * 9), 31) < hurt * 0.75;
        const low = o.wall?.id === 'divider' || o.spur ? 6 : TEETH;
        const t = gone ? 1 + hash2(X >> 1, n, 7) * 4 : tooth ? low : low * 0.38;
        // Is this the edge toward us? Then it stands in front of whoever is up there
        const near = fort.gap(mx, my + 0.62, true) > 0 && fort.gap(mx, my + 0.3, true) > -0.5;
        const light = near ? 1.04 : 0.74;
        const front = near ? sheet(true, Math.floor(Y / BAND)) : null;
        if (front) front.z = Math.max(front.z, Y);
        for (let q = 1; q <= t; q++) {
          const cc = q > t - 1.6 && !gone ? dim(l.cap, near ? 1.06 : 0.84) : dim(l.teeth(u, q + 300), light);
          front?.put(i, Y - H - q, cc);
          body.put(i, Y - H - q, cc);
        }
      }
      face(c, body, i, X, yb, Y1, lastH);
    }
  }
  return [...sheets.values()].map((s) => s.piece(x0)).filter((p): p is Piece => !!p);
}

/** The side of the wall that looks at us, with the gate in it if there is one here. */
function face(c: City, body: Sheet, i: number, X: number, yb: number, Y1: number, lastH: number): void {
  const { fort } = c;
  const mx = (X + 0.5) / TW;
  const my = yb - 0.03;
  const { r, a } = fort.polar(mx, my);
  const o = owner(c, r, a);
  if (!o || lastH <= 0) return;
  const l = lookOf(o.wall?.id ?? 'spur');
  // Which way the stone looks: straight at us it is bright, turned to the right it lies in shade
  const out = o.wall ? (Math.sin(a) > 0 ? 1 : -1) : 0;
  const lean = o.wall ? 0 : Math.sign(Math.cos(o.spur!.a) || 1);
  const n = o.wall ? [Math.cos(a) * out, Math.sin(a) * out] : [-Math.sin(o.spur!.a) * lean, Math.abs(Math.cos(o.spur!.a))];
  const light = 0.58 + 0.56 * Math.max(0, n[0]! * -0.5 + n[1]! * 0.86);
  const hurt = hurtAt(c, o, a);
  const u = o.wall ? a * r * TW + 9000 : X + my * 6 + 9000;
  // How far this column is from the middle of the gate
  let off = 99;
  let half = 0;
  if (o.wall) {
    for (const q of o.wall.gates) {
      const d = swing(q * RAD, a) * r;
      if (Math.abs(d) < Math.abs(off)) off = d;
    }
    half = fort.plan.gate / 2;
  } else if (!o.spur!.open) {
    off = r - o.spur!.gate.at;
    half = o.spur!.gate.half;
  }
  const tallest = Math.min(lastH - 13, o.wall && o.wall.id !== 'divider' ? 47 : 27);
  const arch = Math.abs(off) < half ? tallest - 14 + 14 * Math.sqrt(Math.max(0, 1 - (off / half) ** 2)) : 0;
  const broken = o.wall && c.hurt.gates?.includes(o.wall.id);
  for (let q = 0; q < lastH; q++) {
    const Y = Y1 - 1 - q;
    if (q < arch) {
      // The way through: nothing here but a little of the dark under the vault
      if (q > arch - 4) body.put(i, Y, 0x1c1822);
      continue;
    }
    let v = dim(l.face(u, q), light * (0.74 + (0.32 * q) / lastH));
    if (Math.abs(off) < half + 0.7 && q < arch + 9 && (arch > 0 || q < tallest)) v = dim(l.cap, (Math.floor((Math.atan2(q - tallest * 0.6, off * 16) + 4) * 6) & 1 ? 0.84 : 1.04) * light);
    // A ledge under the battlements, on corbels
    if (o.wall && o.wall.id !== 'divider') {
      if (q > lastH - 4) v = dim(l.cap, light * 1.02);
      else if (q > lastH - 10 && (((X % 9) + 9) % 9) < 4) v = dim(l.cap, light * 0.8);
      else if (q > lastH - 11) v = dim(v, 0.72);
    } else if (q > lastH - 3) v = dim(l.cap, light);
    if (q < 4) v = dim(v, 0.72);
    // Grass and heather at the foot of the outer wall
    if (o.wall?.id === 'outer' && q < 5 + hash2(X >> 1, 3, 9) * 5 && hash2(X, 5, 9) > 0.35) v = hash2(X, q, 11) > 0.86 ? 0xa868b0 : hash2(X, 6, 9) > 0.5 ? 0x4e6034 : 0x62743c;
    if (hurt > 0.08) {
      const crack = cracks(u * 0.017, q * 0.026 + 2, 41);
      if (crack < 0.022 + hurt * 0.045 && clouds(u * 0.012, 7, 43, 2) > 0.72 - hurt * 0.42) v = crack < 0.012 + hurt * 0.02 ? 0x120e14 : dim(v, 0.52);
      if (clouds(u * 0.02, q * 0.03, 47, 2) > 0.88 - hurt * 0.3) v = mix(v, 0x1a1416, 0.6);
      if (broken && Math.abs(off) < half + 1.6 && hash2(X >> 2, q >> 2, 51) > 0.74) v = 0x1a1418;
    }
    body.put(i, Y, v);
  }
}

/** The stairs up to the walks, each as one piece. */
export function stairPieces(c: City): Piece[] {
  const { fort } = c;
  const out: Piece[] = [];
  for (const s of fort.stairs) {
    const l = lookOf(s.wall.id);
    const mid = s.a + ((s.dir * s.long) / 2) / s.wall.from;
    const m = fort.at(s.wall.from - s.wide / 2, mid);
    const R = s.long / 2 + 1.6;
    const [X0, X1] = [Math.floor((m.x - R) * TW), Math.ceil((m.x + R) * TW)];
    const [Y0, Y1] = [Math.floor((m.y - R) * TH), Math.ceil((m.y + R) * TH)];
    const up = Math.ceil(s.wall.high * TW) + 4;
    const w = X1 - X0;
    const h = Y1 - Y0 + up;
    const px = new Uint8ClampedArray(w * h * 4);
    let far = Infinity;
    for (let i = 0; i < w; i++) {
      let end = -1;
      let last = 0;
      for (let Y = Y0; Y < Y1; Y++) {
        const [mx, my] = [(X0 + i + 0.5) / TW, (Y + 0.5) / TH];
        const { r, a } = fort.polar(mx, my);
        const st = r < s.wall.from ? fort.stairAt(r, a) : null;
        const put = (row: number, v: number): void => {
          const y = row - Y0 + up;
          if (y < 0 || y >= h) return;
          px.set([v >> 16, (v >> 8) & 255, v & 255, 255], (y * w + i) * 4);
        };
        if (!st) {
          // The side of the stair, seen from the front
          if (end >= 0) for (let q = 0; q < last; q++) put(end - q, dim(l.face(X0 + i + 900, q), 0.86));
          end = -1;
          continue;
        }
        far = Math.min(far, my);
        const steps = Math.round((s.wall.high * TW) / 5);
        const H = Math.round((Math.round((st.h / s.wall.high) * steps) / steps) * s.wall.high * TW);
        const edge = Math.abs(((st.h / s.wall.high) * steps) % 1) < 0.2;
        if (end >= 0 && last > H) for (let q = H; q < last; q++) put(Y - q, dim(l.cap, 0.56));
        // The broad landing at the top is laid with the same slabs as the walk beside it
        const flat = st.h > s.wall.high - 0.06;
        const slab = l.walk(X0 + i, Y * 1.3);
        put(Y - H, flat ? dim(slab, 0.98) : edge ? dim(l.cap, 1.02) : mix(dim(l.cap, 0.84 + hash2(X0 + i, Y, 3) * 0.08), slab, 0.4));
        end = Y;
        last = H;
      }
    }
    if (far < Infinity) out.push({ x: X0, y: Y0 - up, w, h, px, z: far * TH + 1, rail: false });
  }
  return out;
}

/** How a gate is shut: with its own doors, or with whatever the demons have piled up in it. */
export type Shut = 'oak' | 'taken';
/** One gate when it is shut: oak, iron bands, and a grille in front. It fills the arch to the last pixel, whichever way the wall runs here, so nothing behind it can be seen. */
export function gateLeaf(c: City, wall: RingWall, gate: number, how: Shut = 'oak'): Piece | null {
  const { fort } = c;
  const half = fort.plan.gate / 2;
  const mid = fort.at(wall.to, gate * RAD);
  const inner = fort.at(wall.from, gate * RAD);
  const x0 = Math.floor((Math.min(mid.x, inner.x) - half - 0.6) * TW);
  const x1 = Math.ceil((Math.max(mid.x, inner.x) + half + 0.6) * TW);
  const [yLow, yHigh] = [Math.min(mid.y, inner.y) - half - 1, Math.max(mid.y, inner.y) + half + 1];
  const list: [number, number, number][] = [];
  let [top, low, back] = [Infinity, -Infinity, Infinity];
  for (let X = x0; X < x1; X++) {
    const mx = (X + 0.5) / TW;
    for (const [ya, yb] of crossings(c, mx)) {
      if (yb < yLow || yb > yHigh) continue;
      const { r, a } = fort.polar(mx, yb - 0.03);
      if (owner(c, r, a)?.wall !== wall) continue;
      const off = swing(gate * RAD, a) * r;
      if (Math.abs(off) >= half) continue;
      const [Y0, Y1] = [Math.round(ya * TH), Math.round(yb * TH)];
      const high = Math.round(Math.max(0, fort.walk(Math.max(0, fort.polar(mx, (Y1 - 0.5) / TH).r), fort.polar(mx, (Y1 - 0.5) / TH).a)) * TW) || Math.round(wall.high * TW);
      const tallest = Math.min(high - 13, wall.id !== 'divider' ? 47 : 27);
      const arch = Math.ceil(tallest - 14 + 14 * Math.sqrt(Math.max(0, 1 - (off / half) ** 2)));
      for (let q = 0; q < arch; q++) {
        const u = off * TW + 400;
        const plank = Math.floor(u / 9);
        const m = ((u % 9) + 9) % 9;
        let v = m < 1 ? 0x24180f : dim(mix(0x6a4a30, 0x4c3424, hash2(plank, 3, 5)), 0.78 + clouds(u * 0.3, q * 0.05, 6, 2) * 0.5);
        if (Math.abs((q % 15) - 7) < 2) v = m >= 4 && m < 5 && q % 15 === 7 ? 0xc8ccd8 : 0x50505e;
        const g = ((u % 14) + 14) % 14;
        if (g >= 6 && g < 8) v = g < 7 ? 0x868a9a : 0x3a3a48;
        if (Math.abs(off * TW) < 1) v = 0x0e0a12;
        v = dim(v, 0.72 + (0.24 * q) / 47);
        if (how === 'taken') {
          // Burnt planks and beams thrown across, the bars bent, and red claw marks through all of it
          v = mix(v, 0x120c0e, 0.45 + clouds(u * 0.1, q * 0.1, 21, 2) * 0.35);
          const beam = (n: number): boolean => Math.abs(q - (8 + n * 13) - (off * TW) * (n % 2 ? 0.34 : -0.3)) < 2.6;
          if (beam(0) || beam(1) || beam(2)) v = dim(0x6a4834, 0.6 + hash2(X, q >> 1, 4) * 0.35);
          const claw = ((u + q * 0.7) % 23 + 23) % 23;
          if (claw < 1.4 && q > 9 && q < arch - 8) v = 0xb01c1c;
          if (q < 8 && hash2(X >> 1, q >> 1, 9) > 0.35) v = dim(0x4a4046, 0.6 + hash2(X, q, 2) * 0.7);
        }
        list.push([X, Y1 - 1 - q, v]);
      }
      top = Math.min(top, Y1 - arch);
      low = Math.max(low, Y1 - 1);
      back = Math.min(back, Y0);
    }
  }
  if (!list.length) return null;
  const [w, h] = [x1 - x0, low - top + 1];
  const px = new Uint8ClampedArray(w * h * 4);
  for (const [X, Y, v] of list) px.set([v >> 16, (v >> 8) & 255, v & 255, 255], ((Y - top) * w + X - x0) * 4);
  // Just before the wall itself, so that whoever stands in the passage is behind it
  return { x: x0, y: top, w, h, px, z: back + 3, rail: false };
}

/** The rock the palace stands on: flagstones above, bare crag around it, and broad steps in front. */
export function rockPieces(c: City): Piece[] {
  const { fort } = c;
  const M = fort.plan.mound;
  const R = M.r + 0.4;
  const [X0, X1] = [Math.floor((fort.cx - R) * TW), Math.ceil((fort.cx + R) * TW)];
  const up = Math.ceil(M.high * TW) + 2;
  const Y0 = Math.floor((fort.cy - R) * TH);
  const w = X1 - X0;
  const h = Math.ceil((M.r * 2 + M.long + 1.4) * TH) + up;
  const px = new Uint8ClampedArray(w * h * 4);
  const flags = lookOf('inner').walk;
  const crag = rubble(0x7a7680, 23, 17, 15, 0.6);
  for (let i = 0; i < w; i++) {
    const mx = (X0 + i + 0.5) / TW;
    const dx = mx - fort.cx;
    if (Math.abs(dx) >= M.r) continue;
    const ramp = Math.abs(dx) < M.ramp / 2;
    const reach = Math.sqrt(M.r ** 2 - dx * dx);
    const [a, b] = [Math.round((fort.cy - reach) * TH), Math.round((fort.cy + reach) * TH)];
    const put = (row: number, v: number): void => {
      const y = row - Y0 + up;
      if (y >= 0 && y < h) px.set([v >> 16, (v >> 8) & 255, v & 255, 255], (y * w + i) * 4);
    };
    const H = Math.round(M.high * TW);
    for (let Y = a; Y < b; Y++) {
      const rim = Math.min(Y - a, b - Y);
      put(Y - H, rim < 3 ? dim(0xc8c0b0, 0.9) : dim(flags(X0 + i, Y), 0.94 + clouds((X0 + i) * 0.02, Y * 0.03, 3, 2) * 0.14));
    }
    const light = 0.62 + 0.44 * Math.max(0, (-dx / M.r) * 0.5 + 0.7);
    if (ramp) {
      // Broad steps, worn hollow in the middle
      const n = 9;
      const long = Math.round(M.long * TH);
      for (let q = 0; q < long; q++) {
        const k = q / long;
        const step = Math.ceil((1 - k) * n) / n;
        const hh = Math.round(step * H);
        const front = Math.floor((1 - k) * n * 4) % 4 === 0;
        put(b + q - hh, dim(0xc8c0b0, front ? 0.6 : Math.abs(dx) > M.ramp / 2 - 0.4 ? 1.12 : 0.92 + hash2(i, q, 3) * 0.08));
        if (front) for (let z = 1; z < 4; z++) put(b + q - hh + z, dim(0xa8a090, 0.62));
      }
    } else for (let q = 0; q < H; q++) {
      let v = dim(crag((X0 + i) * 1.1 + 400, q * 1.2 + clouds((X0 + i) * 0.05, 3, 8, 2) * 14), light * (0.66 + (0.42 * q) / H));
      if (q > H - 5 && clouds((X0 + i) * 0.1, q * 0.2, 6, 2) > 0.44) v = dim(0x5a7038, light * 1.1);
      if (q < 3) v = dim(v, 0.7);
      put(b - 1 - q, v);
    }
  }
  return [{ x: X0, y: Y0 - up, w, h, px, z: (fort.cy - M.r) * TH, rail: false }];
}

/** The bridges over the river: low stone walls on both sides, and the dark of an arch on the water below. */
export function bridgePieces(c: City): Piece[] {
  const { fort, plan } = c;
  const out: Piece[] = [];
  const stone = ashlar(0xb4aa9a, 15, 9, 5, 0.2);
  for (const b of plan.river.bridges) for (const e of [-1, 1]) {
    if (c.hurt.filled && b === 90) continue;
    const a = b * RAD;
    const half = (b === 90 ? plan.mile / 2 + 0.4 : 2.2) - 0.2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const at = (r: number): readonly [number, number] => [fort.cx + r * cos - e * half * sin, fort.cy + r * sin + e * half * cos];
    const [p, q] = [at(plan.river.from - 0.7), at(plan.river.to + 0.7)];
    const X0 = Math.floor((Math.min(p[0], q[0]) - 0.4) * TW);
    const X1 = Math.ceil((Math.max(p[0], q[0]) + 0.4) * TW);
    const Y0 = Math.floor((Math.min(p[1], q[1]) - 0.4) * TH) - 12;
    const Y1 = Math.ceil((Math.max(p[1], q[1]) + 0.4) * TH);
    const [w, h] = [X1 - X0, Y1 - Y0];
    const px = new Uint8ClampedArray(w * h * 4);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let y = 12; y < h; y++) for (let x = 0; x < w; x++) {
      const [mx, my] = [(X0 + x + 0.5) / TW, (Y0 + y + 0.5) / TH];
      const t = ((mx - p[0]) * (q[0] - p[0]) + (my - p[1]) * (q[1] - p[1])) / (len * len);
      const d = Math.abs((mx - p[0]) * (q[1] - p[1]) - (my - p[1]) * (q[0] - p[0])) / len;
      if (t < 0 || t > 1 || d > 0.24) continue;
      // Highest in the middle, as bridges are
      const H = 7 + Math.round(Math.sin(t * Math.PI) * 4);
      for (let k = 0; k <= H; k++) {
        const v = k > H - 2 ? dim(0xd4cabc, 1) : dim(stone(X0 + x + my * 5, k + 40), 0.84);
        px.set([v >> 16, (v >> 8) & 255, v & 255, 255], ((y - k) * w + x) * 4);
      }
    }
    out.push({ x: X0, y: Y0, w, h, px, z: Math.max(p[1], q[1]) * TH - 4, rail: true });
  }
  return out;
}
