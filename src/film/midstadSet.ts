import { planKey, planOf } from '../art/bakery';
import type { BuildingPicture } from '../art/buildings';
import { flying, type FlagKind } from '../art/flags';
import { clouds } from '../art/noise';
import { studio } from '../art/studio';
import { tree } from '../art/wilds';
import { midstad } from '../core/midstadData';
import { hash2, Rng } from '../core/rng';
import { settings } from '../core/settings';
import { city, type City, type CityPlan } from '../world/city';
import { swing, type RingWall } from '../world/fort';
import { Clay } from './clay';
import { Crowd, Puffs } from './crowd';
import type { Lens } from './lens';
import { smooth, type V3 } from './maths';
import { bitsOf, chimney, fire, halve } from './shapes';
import type { Sheet } from './sheet';
import { skin } from './skins';

const RAD = Math.PI / 180;
/** Everything upright is larger in a film than on the map: walls that nobody gets over, and houses that crowd behind them. */
const TALL = 2.7;
const HOUSE = 1.2;
const ROCK = 12;

/** How the hill under the city rises, ring by ring, up to the palace. */
export function hill(r: number): number {
  return 3.2 * smooth((106 - r) / 8) + 5 * smooth((76 - r) / 7) + 3.6 * smooth((50 - r) / 6) + 3.4 * smooth((23 - r) / 5);
}

/** Midstad as it stands after so many nights, taken from the same plan as the city one walks through. The palace is at 0, 0. */
export class MidstadSet {
  readonly c: City;
  private readonly houses = new Map<string, BuildingPicture>();
  private readonly flag: FlagKind;
  /** Gates that open: how far, from 0 to 1. */
  readonly doors: { a: number; r: number; leaf: [{ at: Float32Array }, { at: Float32Array }]; set(k: number): void }[] = [];
  constructor(readonly night: number, private readonly o: { flag?: FlagKind; burning?: boolean; people?: boolean } = {}) {
    this.c = city(midstad as unknown as CityPlan, night);
    this.flag = o.flag ?? 'brandaria';
  }
  high(id: string): number {
    return this.c.fort.walls.find((w) => w.id === id)!.high * TALL;
  }
  /** The top of a wall at an angle, for people who stand on it. */
  top(id: string, a: number, shift = 0): V3 {
    const w = this.c.fort.walls.find((q) => q.id === id)!;
    const r = (w.from + w.to) / 2 + shift;
    return [Math.cos(a) * r, w.high * TALL, Math.sin(a) * r];
  }

  /** Has the houses drawn, half as large as in the game: they are never seen from close by. */
  async draw(sheet: Sheet, moved: () => void): Promise<void> {
    const plans = new Map(this.c.objects.filter((o) => o.type === 'building' && o.style !== 'castle').map((o) => [planKey(planOf(o)), planOf(o)]));
    await Promise.all([...plans].map(async ([key, plan]) => {
      const p = await studio.house(plan);
      this.houses.set(key, p);
      const half = halve(p);
      sheet.still(`house/${key}`, half, 8, half.w / 2, p.oy / 2);
      moved();
    }));
    for (const kind of ['green', 'autumn', 'pine']) for (const look of [0, 1]) {
      const t = tree(kind, look);
      sheet.still(`tree/${kind}/${look}`, t, 15, t.ox, t.oy);
    }
    sheet.frames('flag', Array.from({ length: 6 }, (_, i) => flying(i / 6, this.flag)), 13, 4);
  }

  /** Builds it, once the sheet is finished. */
  build(lens: Lens, sheet: Sheet, puffs: Puffs): void {
    const { c } = this;
    const { fort } = c;
    const bits = bitsOf(sheet);
    const clay = new Clay();
    const hurt = c.hurt;
    for (const w of fort.walls) this.wall(clay, lens, w, hurt.walls?.[w.id] ?? 0);
    this.spurs(clay);
    this.palace(clay);
    lens.solid(clay);
    // ---- Houses, trees and flags
    const stand = lens.crowd(new Crowd(1400));
    const put = (x: number, y: number): { x: number; z: number; r: number } => ({ x: x - fort.cx, z: y - fort.cy, r: Math.hypot(x - fort.cx, y - fort.cy) });
    for (const o of c.objects) {
      if (o.type === 'building' && o.style !== 'castle') {
        const plan = planOf(o);
        const key = planKey(plan);
        const p = this.houses.get(key)!;
        const reel = sheet.get(`house/${key}`);
        // The left end of the front is at `ox`: the picture stands on the middle of its front
        const q = put(o.x + plan.w / 2 + (p.w / 2 - p.ox) / 16 - plan.w / 2, o.y);
        const at = put(o.x + plan.w / 2, o.y);
        stand.put(reel, q.x, 0, q.z, { size: HOUSE, tint: at.r > 75 ? 0xffffff : 0xf4eef0, shadow: 0.8 });
        for (const [i, s] of p.smoke.entries()) if (i < 2 && !this.o.burning && hash2(o.x, o.y + i, 3) > 0.35) chimney(puffs, bits, q.x + (s.x - (p.w / 2 - p.ox)) / 16 * HOUSE, hill(at.r) + (s.y / 16) * HOUSE, q.z, 1.1);
        if (this.o.burning && plan.burn === 1) fire(puffs, bits, q.x, hill(at.r) + 3.5, q.z + 0.4, 1.7, { smoke: 1.4, high: 11 });
      } else if (o.type === 'tree') {
        const q = put(o.x, o.y);
        // Outside the walls they have burnt every one of them
        if (this.o.burning && q.r > 100) continue;
        const kind = String(o.kind ?? 'green');
        stand.put(sheet.get(`tree/${['green', 'autumn', 'pine'].includes(kind) ? kind : 'green'}/${Number(o.look ?? 0) % 2}`), q.x, 0, q.z, { size: 1.2 });
      }
    }
    for (const w of fort.walls) {
      if (!w.towers) continue;
      const r = (w.from + w.to) / 2;
      for (let i = 0; i < w.towers; i++) {
        const a = ((i + 0.5) / w.towers) * Math.PI * 2;
        if ((hurt.walls?.[w.id] ?? 0) > 0.6 && hash2(i, w.towers, 7) > 0.35) continue;
        if (i % 2 === 0) stand.put(sheet.get('flag'), Math.cos(a) * r, w.high * TALL * 1.45 + (w.id === 'inner' ? 5 : 4.2), Math.sin(a) * r, { fps: 7, phase: i * 1.7, size: 1.25, shadow: 0 });
      }
    }
    for (const [x, y, z, s] of [[0, ROCK + 44, -3, 2.4], [-9, ROCK + 27, 4, 1.8], [9, ROCK + 27, 4, 1.8], [-10, ROCK + 25, -8, 1.8], [10, ROCK + 25, -8, 1.8]] as const) stand.put(sheet.get('flag'), x, y, z, { fps: 6, phase: x, size: s, shadow: 0 });
  }

  /** One ring: two faces, the walk, merlons, towers, and a gatehouse at every gate. Where the siege has hurt it, pieces are missing. */
  private wall(clay: Clay, lens: Lens, w: RingWall, hurt: number): void {
    const { fort } = this.c;
    const H = w.high * TALL;
    const mid = (w.from + w.to) / 2;
    const base = hill(mid);
    const n = Math.round((mid * Math.PI * 2) / 4);
    const [r0, r1] = [w.from, w.to];
    const at = (r: number, a: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    const gate = fort.plan.gate / 2 + 0.6;
    const outer = w.id === 'outer' ? 0xf2ece8 : w.id === 'inner' ? 0xfff4e6 : 0xf6eee6;
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const a = (a0 + a1) / 2;
      if (w.gates.some((g) => Math.abs(swing(g * RAD, a)) * mid < gate)) continue;
      const luck = clouds(i * 0.21, w.from, 17, 2);
      const gone = hurt > 0.25 && luck > 1.02 - hurt * 0.5;
      const top = base + (gone ? H * (0.28 + hash2(i, 5, 2) * 0.3) : H);
      const low = base - 5;
      const [u, v] = [1, (top - low) / 4];
      const o = { u, v, tint: outer, low: 0x8a7f88 };
      clay.quad(at(r1, a1, low), at(r1, a0, low), at(r1, a0, top), at(r1, a1, top), skin.ashlar, { ...o, u0: i });
      clay.quad(at(r0, a0, low), at(r0, a1, low), at(r0, a1, top), at(r0, a0, top), skin.ashlar, { ...o, u0: i });
      clay.quad(at(r1, a1, top), at(r1, a0, top), at(r0, a0, top), at(r0, a1, top), skin.cobble, { v: (r1 - r0) / 4, tint: 0xffffff, n: [0, 1, 0] });
      if (gone) {
        clay.quad(at(r1 - 0.2, a1, top), at(r1 - 0.2, a0, top), at(r1 - 0.2, a0, top + 3.4), at(r1 - 0.2, a1, top + 3.4), skin.ragged, { tint: outer });
        continue;
      }
      clay.teeth(at(r1 - 0.25, a0, top), at(r1 - 0.25, a1, top), skin.ashlar, { tint: outer, high: 1.1, wide: 1.1, deep: 0.5 });
      if (r1 - r0 > 2.4) clay.quad(at(r0 + 0.2, a0, top), at(r0 + 0.2, a1, top), at(r0 + 0.2, a1, top + 0.7), at(r0 + 0.2, a0, top + 0.7), skin.ashlar, { v: 0.2, tint: outer });
    }
    // Towers
    for (let i = 0; i < w.towers; i++) {
      const a = ((i + 0.5) / w.towers) * Math.PI * 2;
      if (w.gates.some((g) => Math.abs(swing(g * RAD, a)) * mid < 9)) continue;
      const broken = hurt > 0.6 && hash2(i, w.towers, 7) > 0.35;
      const r = w.id === 'outer' ? 3.7 : 3;
      const h = H * (broken ? 0.7 + hash2(i, 3, 9) * 0.3 : 1.45) + 5;
      const [x, z] = [Math.cos(a) * mid, Math.sin(a) * mid];
      clay.drum(x, base - 5, z, r, h, skin.ashlar, { tint: outer, low: 0x8a7f88, cap: skin.cobble });
      if (broken) continue;
      if (i % 3 !== 1) clay.drum(x, base - 5 + h, z, r * 1.12, 0.9, skin.ashlar, { tint: outer, roof: 5.4, roofSkin: skin.slate, roofTint: 0xd8e2ff });
      else for (let k = 0; k < 8; k++) clay.box(x + Math.cos((k / 8) * 6.283) * r * 0.92, base - 5 + h, z + Math.sin((k / 8) * 6.283) * r * 0.92, 1, 1.1, 0.6, skin.ashlar, { turn: -(k / 8) * 6.283 + Math.PI / 2, tint: outer });
    }
    // Gatehouses: two drums, a stone arch between them, and two leaves of oak
    for (const g of w.gates) {
      const a = g * RAD;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const big = g === 90 ? 1.25 : 0.9;
      const half = gate + 1.7 * big;
      for (const e of [-1, 1]) {
        const x = c * (mid + 1) - s * e * half;
        const z = s * (mid + 1) + c * e * half;
        clay.drum(x, base - 5, z, 2.9 * big, H * 1.4 + 5, skin.ashlar, { tint: outer, low: 0x8a7f88 });
        clay.drum(x, base + H * 1.4, z, 3.25 * big, 1.1, skin.ashlar, { tint: outer, roof: 6.5 * big, roofSkin: skin.slate, roofTint: 0xd8e2ff });
      }
      const y = base + 4.6 * big;
      clay.box(c * mid, y, s * mid, gate * 2 + 1.4, base + H * 1.18 - y, r1 - r0 + 1, skin.ashlar, { turn: Math.PI / 2 - a, tint: outer, top: skin.cobble });
      clay.teeth([c * (r1 + 0.3) - s * gate, base + H * 1.18, s * (r1 + 0.3) + c * gate], [c * (r1 + 0.3) + s * gate, base + H * 1.18, s * (r1 + 0.3) - c * gate], skin.ashlar, { tint: outer });
      // The leaves turn around their hinges
      const leaf = [-1, 1].map((e) => {
        const l = new Clay();
        l.box(-e * gate * 0.5, 0, 0, gate, 4.7 * big, 0.34, skin.gate, { m: 4 });
        return lens.solid(l);
      }) as unknown as [{ at: Float32Array }, { at: Float32Array }];
      const door = { a, r: r1 - 0.5, leaf, set: (k: number): void => {
        for (const [i, e] of [-1, 1].entries()) {
          const [hx, hz] = [c * door.r - s * e * gate, s * door.r + c * e * gate];
          const turn = Math.PI / 2 - a + e * k * 1.45 * -1;
          const [ct, st] = [Math.cos(turn), Math.sin(turn)];
          leaf[i]!.at = new Float32Array([ct, 0, -st, 0, 0, 1, 0, 0, st, 0, ct, 0, hx, base, hz, 1]);
        }
      } };
      door.set(this.night === 0 || hurt < 0.2 ? 1 : 0);
      this.doors.push(door);
    }
  }
  private spurs(clay: Clay): void {
    for (const s of this.c.fort.spurs) {
      const H = s.low * TALL * 0.9;
      const at = (r: number, t: number, y: number): V3 => [Math.cos(s.a) * r - Math.sin(s.a) * t, y, Math.sin(s.a) * r + Math.cos(s.a) * t];
      const n = Math.round((s.to - s.from) / 3);
      for (let i = 0; i < n; i++) {
        const [r0, r1] = [s.from + ((s.to - s.from) * i) / n, s.from + ((s.to - s.from) * (i + 1)) / n];
        const m = (r0 + r1) / 2;
        const arch = Math.abs(m - s.gate.at) < s.gate.half;
        const [y0, y1] = [hill(r0), hill(r1)];
        const low = arch ? 5 : -4;
        for (const e of [-1, 1]) {
          const t = e * s.half;
          const [a, b] = e < 0 ? [r0, r1] : [r1, r0];
          const [ya, yb] = e < 0 ? [y0, y1] : [y1, y0];
          clay.quad(at(b, t, yb + low), at(a, t, ya + low), at(a, t, ya + H), at(b, t, yb + H), skin.ashlar, { v: (H - low) / 4, u: 0.8, tint: 0xeee6e2, low: 0x988c92 });
        }
        clay.quad(at(r1, -s.half, y1 + H), at(r0, -s.half, y0 + H), at(r0, s.half, y0 + H), at(r1, s.half, y1 + H), skin.cobble, { tint: 0xd0c8c4, n: [0, 1, 0] });
        clay.teeth(at(r0, s.half - 0.2, y0 + H), at(r1, s.half - 0.2, y1 + H), skin.ashlar, { tint: 0xeee6e2, high: 0.9, wide: 0.9 });
      }
    }
  }
  /** The castle on its rock: a keep, four corner towers, a great hall, and one spire above all of it. */
  private palace(clay: Clay): void {
    const b = hill(0);
    const rng = new Rng(5);
    // Raw rock, wider at its foot, in two steps
    const N = 18;
    const ring = (i: number, r: number, y: number): V3 => {
      const a = (i / N) * Math.PI * 2;
      const k = r * (0.92 + hash2(i % N, 3, 7) * 0.2);
      return [Math.cos(a) * k, y, Math.sin(a) * k];
    };
    for (const [r0, y0, r1, y1] of [[18, b - 3, 15.4, b + 5.5], [15.4, b + 5.5, 14.4, b + ROCK]] as const) for (let i = 0; i < N; i++) clay.quad(ring(i + 1, r0, y0), ring(i, r0, y0), ring(i, r1, y1), ring(i + 1, r1, y1), skin.rock, { u: 1.4, v: 1.6, u0: i, tint: 0xf0e8e6, low: 0xa89ca4 });
    for (let i = 0; i < N; i++) clay.tri(ring(i + 1, 14.4, b + ROCK), ring(i, 14.4, b + ROCK), [0, b + ROCK, 0], skin.cobble, { n: [0, 1, 0], tint: 0xd8d0c8 });
    const y = b + ROCK;
    const stone = 0xfff2e2;
    const o = { tint: stone, low: 0xb8aab0 };
    // A wall around the edge of the rock
    for (let i = 0; i < N; i++) {
      const [p, q] = [ring(i + 1, 13.4, y - 1), ring(i, 13.4, y - 1)];
      const [p1, q1] = [ring(i + 1, 12.6, y - 1), ring(i, 12.6, y - 1)];
      clay.quad(p, q, [q[0], y + 3.4, q[2]], [p[0], y + 3.4, p[2]], skin.ashlar, { v: 1.1, ...o });
      clay.quad(q1, p1, [p1[0], y + 3.4, p1[2]], [q1[0], y + 3.4, q1[2]], skin.ashlar, { v: 1.1, ...o });
      clay.quad([p[0], y + 3.4, p[2]], [q[0], y + 3.4, q[2]], [q1[0], y + 3.4, q1[2]], [p1[0], y + 3.4, p1[2]], skin.cobble, { v: 0.2, tint: stone, n: [0, 1, 0] });
      clay.teeth([p[0], y + 3.4, p[2]], [q[0], y + 3.4, q[2]], skin.ashlar, { tint: stone, wide: 0.9 });
    }
    clay.box(0, y, -3, 13, 17, 10.5, skin.castle, o);
    clay.gabled(0, y + 17, -3, 13, 10.5, 1.2, 6.4, skin.castle, skin.ashlar, skin.slate, { tint: stone, roofTint: 0xc8d6ff });
    clay.gabled(-1, y, 5.4, 11, 6.4, 8, 5, skin.castle, skin.castle, skin.slate, { tint: stone, roofTint: 0xc8d6ff, across: false });
    clay.box(8.6, y, -1.4, 5, 10, 8, skin.castle, { ...o, top: skin.cobble });
    clay.box(-8.8, y, -1.4, 5, 8.4, 8, skin.castle, { ...o, top: skin.cobble });
    for (const [x, z, h] of [[-9, 4, 18], [9, 4, 18], [-10, -8, 16], [10, -8, 16]] as const) {
      clay.drum(x, y - 2, z, 2.5, h + 2, skin.castle, { ...o, n: 12 });
      clay.drum(x, y + h, z, 2.9, 1.2, skin.ashlar, { tint: stone, n: 12, roof: 7.6, roofSkin: skin.slate, roofTint: 0xc8d6ff });
    }
    // The spire
    clay.drum(0, y + 14, -3, 3, 16, skin.castle, { ...o, n: 12 });
    clay.drum(0, y + 30, -3, 3.5, 1.4, skin.ashlar, { tint: stone, n: 12 });
    clay.drum(0, y + 31.4, -3, 2.3, 4, skin.castle, { ...o, n: 10, roof: 11, roofSkin: skin.slate, roofTint: 0xc8d6ff, over: 1.3 });
    for (let i = 0; i < 9; i++) clay.box(rng.range(-9, 9), b - 1, rng.range(13, 18), rng.range(1.5, 3.4), rng.range(1.5, 4), rng.range(1.4, 3), skin.rock, { turn: rng.range(0, 3), taper: 0.6, tint: 0xe8e0de });
  }

  /** The ground from above: rings, roads, the river, and the country around it. `size` metres each way from the middle. */
  paint(size: number, o: { war?: boolean; more?: (g: CanvasRenderingContext2D, k: number) => void } = {}): HTMLCanvasElement {
    const n = settings.quality === 'high' ? 2048 : 1024;
    const el = document.createElement('canvas');
    el.width = el.height = n;
    const g = el.getContext('2d', { willReadFrequently: true })!;
    const k = n / (size * 2);
    g.setTransform(k, 0, 0, k, n / 2, n / 2);
    const war = o.war ?? false;
    g.fillStyle = war ? '#4a4636' : '#5c7a3c';
    g.fillRect(-size, -size, size * 2, size * 2);
    const rng = new Rng(8);
    // Meadows, heather and bare earth in large spots
    for (let i = 0; i < 700; i++) {
      const [x, y, r] = [rng.range(-size, size), rng.range(-size, size), rng.range(6, 40)];
      g.fillStyle = rng.pick(war ? ['#3e3a2e', '#544a38', '#2c2624', '#5a5038', '#46502f'] : ['#6a8a42', '#4e6c36', '#7a8c46', '#7c6484', '#8a7a4c', '#587a40']);
      g.globalAlpha = rng.range(0.12, 0.4);
      g.beginPath();
      g.ellipse(x, y, r, r * rng.range(0.3, 0.8), rng.range(0, 3), 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    // Fields with hedges, outside the walls
    if (!war) for (let i = 0; i < 90; i++) {
      const a = rng.range(0, 6.28);
      const r = rng.range(135, size * 0.8);
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      if (Math.abs(x) < 16 && y > 0) continue;
      g.save();
      g.translate(x, y);
      g.rotate(a + rng.range(-0.3, 0.3));
      const [w, h] = [rng.range(14, 34), rng.range(12, 26)];
      g.fillStyle = rng.pick(['#c8a850', '#a8b04c', '#8a9a40', '#7a5c3c', '#d0b868']);
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(40,30,20,.16)';
      for (let q = -h / 2; q < h / 2; q += 2) g.fillRect(-w / 2, q, w, 0.8);
      g.strokeStyle = '#3a5228';
      g.lineWidth = 1.3;
      g.strokeRect(-w / 2, -h / 2, w, h);
      g.restore();
    }
    const disc = (r: number, c: string): void => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.fill();
    };
    disc(112, war ? '#3a342c' : '#6a6a48');
    disc(103, war ? '#4a4438' : '#64783e');
    disc(75, war ? '#4c4644' : '#7a7470');
    disc(47, war ? '#565050' : '#8c867e');
    disc(20, war ? '#4a4648' : '#8a8478');
    const line = (path: readonly (readonly [number, number])[], wide: number, c: string): void => {
      g.strokeStyle = c;
      g.lineWidth = wide;
      g.lineJoin = g.lineCap = 'round';
      g.beginPath();
      for (const [i, [x, y]] of path.entries()) i ? g.lineTo(x, y) : g.moveTo(x, y);
      g.stroke();
    };
    const ring = (r: number, wide: number, c: string, from = 0, to = 7): void => {
      g.strokeStyle = c;
      g.lineWidth = wide;
      g.beginPath();
      g.arc(0, 0, r, from, to);
      g.stroke();
    };
    const [dirt, stone] = war ? ['#5a4c3c', '#5e585a'] : ['#a08058', '#a8a098'];
    ring(89, 5, dirt);
    ring(60.5, 5, stone);
    ring(43.8, 4, stone);
    const { river } = this.c.plan;
    ring((river.from + river.to) / 2, 7.4, war ? '#4e4a4e' : '#9a948c', river.between[0]! * RAD, river.between[1]! * RAD);
    ring((river.from + river.to) / 2, 4.6, war ? '#22303e' : '#3f7fa8', river.between[0]! * RAD, river.between[1]! * RAD);
    const { fort } = this.c;
    for (const s of this.c.streets) line(s.map((p) => [p.x - fort.cx, p.y - fort.cy] as const), 3.6, Math.hypot(s[0]!.x - fort.cx, s[0]!.y - fort.cy) > 76 ? dirt : stone);
    for (const b of river.bridges) line([[Math.cos(b * RAD) * 30, Math.sin(b * RAD) * 30], [Math.cos(b * RAD) * 40, Math.sin(b * RAD) * 40]], 4.4, war ? '#6a6264' : '#b8b0a8');
    line([[0, 14], [0, 108]], 6.4, war ? '#6a6062' : '#b4aca4');
    // The road to the gate, and out into the country
    line([[0, 106], [2, 118], [14, 134], [44, 150], [90, 158], [150, 154], [size, 170]], 7, dirt);
    line([[4, 120], [-10, 170], [-6, 260], [-40, size]], 6, dirt);
    o.more?.(g, k);
    g.setTransform(1, 0, 0, 1, 0, 0);
    return el;
  }
}
