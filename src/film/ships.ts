import { Clay } from './clay';
import type { Lens, Solid } from './lens';
import { smooth, stand, times, type V3 } from './maths';
import { skin, type Skin } from './skins';

/** How long a trireme is, how wide, and how high its deck lies above the water, in metres. */
export const HULL = { long: 30, wide: 5.4, deck: 2.5 };

/** One ship: the hull with its sails, and the oars on both sides. Its bow looks to the east before it is turned. */
export interface Ship {
  hull: Solid;
  oars: [Solid, Solid];
  /** Puts it on the water: where, which way, how far it leans, and how far the oars are in their stroke. */
  put(x: number, z: number, turn: number, time: number, stroke?: number): void;
  /** A place on board, in metres from the middle: along the ship, and across it. */
  on(u: number, v: number, up?: number): V3;
}

function hull(c: Clay, o: { sail: Skin; set: boolean; hurt?: boolean }): void {
  const { long: L, wide: W, deck: D } = HULL;
  const n = 14;
  // How wide, how high and how deep the ship is at each of its ribs
  const rib = (i: number): { x: number; w: number; d: number; k: number } => {
    const k = i / n;
    const end = Math.abs(k - 0.48) * 2;
    return { x: (k - 0.5) * L, w: (W / 2) * (1 - Math.max(0, end - 0.25) ** 2.4 * 1.05), d: D + Math.max(0, k - 0.72) ** 2 * 20 + Math.max(0, 0.22 - k) ** 2 * 42, k };
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [rib(i), rib(i + 1)];
    for (const e of [1, -1]) {
      const low = (q: typeof a): V3 => [q.x, -1.2, e * Math.max(0.05, q.w * 0.55)];
      const mid = (q: typeof a): V3 => [q.x, 0.7, e * Math.max(0.08, q.w * 0.94)];
      const top = (q: typeof a): V3 => [q.x, q.d + 0.85, e * Math.max(0.1, q.w * 1.02)];
      const [p, q] = e > 0 ? [a, b] : [b, a];
      c.quad(low(p), low(q), mid(q), mid(p), skin.hull, { v: 0.4, v0: 0.6, u: 0.5, tint: 0xc8b8b0 });
      c.quad(mid(p), mid(q), top(q), top(p), skin.hull, { v: 0.72, u: 0.5 });
      // The inside of the rail
      const inn = (r: typeof a, y: number): V3 => [r.x, y, e * Math.max(0.06, r.w * 0.97)];
      c.quad(inn(q, q.d), inn(p, p.d), inn(p, p.d + 0.85), inn(q, q.d + 0.85), skin.planks, { v: 0.3, u: 0.6, tint: 0xd8c0a8 });
    }
    c.quad([a.x, a.d, a.w * 0.97], [b.x, b.d, b.w * 0.97], [b.x, b.d, -b.w * 0.97], [a.x, a.d, -a.w * 0.97], skin.deck, { u: 0.55, v: 1.3, n: [0, 1, 0] });
  }
  // The ram, the eye, and the curved end of a fish behind
  c.box(L / 2 + 0.9, -0.3, 0, 3.4, 0.7, 0.7, skin.gold, { taper: 0.5 });
  for (const e of [1, -1]) {
    const s = rib(n - 2);
    const [x, z] = [s.x + 0.4, e * (s.w + 0.07)];
    const q: [V3, V3, V3, V3] = [[x - 0.55, 1.5, z], [x + 0.55, 1.5, z * 0.86], [x + 0.55, 2.3, z * 0.86], [x - 0.55, 2.3, z]];
    if (e > 0) c.quad(q[0], q[1], q[2], q[3], skin.plain, { tint: 0xf4ecd8 });
    else c.quad(q[1], q[0], q[3], q[2], skin.plain, { tint: 0xf4ecd8 });
  }
  const s0 = rib(0);
  for (let i = 0; i < 8; i++) {
    const a = i / 7;
    c.box(s0.x - 0.3 - Math.sin(a * 2.5) * 1.2, s0.d + 0.2 + a * 2.7, 0, 0.46 - a * 0.16, 0.56, 0.7 - a * 0.42, skin.planks, { tint: i > 5 ? 0xffe0a0 : 0xd0b090 });
  }
  for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) c.box(s0.x - 0.5 + Math.abs(z) * 0.4, s0.d + 3 - Math.abs(z) * 0.5, z * 0.9, 0.12, 0.62, 0.2, skin.plain, { tint: z ? 0x2f5cba : 0xd8a848 });
  // Masts, yards and sails
  for (const [mx, high, half, drop] of [[-1.5, 14, 5.2, 8.2], [7.5, 11, 3.9, 6.4]] as const) {
    if (o.hurt && mx > 0) {
      c.drum(mx, D, 0, 0.26, 3.4, skin.planks, { n: 6, top: 0.8 });
      continue;
    }
    c.drum(mx, D, 0, 0.3, high, skin.planks, { n: 7, top: 0.6 });
    const top = D + high - 1.3;
    c.box(mx + 0.3, top, 0, 0.3, 0.3, half * 2 + 0.9, skin.planks, { tint: 0xc8a888 });
    if (!o.set) {
      for (let i = -4; i <= 4; i++) c.box(mx + 0.3, top - 0.7, (i * half) / 4.6, 0.7, 0.8, half / 4.3, skin.sail);
      continue;
    }
    // The cloth is full of wind: a grid that bulges forward
    const g = 5;
    const at = (i: number, j: number): V3 => {
      const [u, v] = [i / g, j / g];
      const belly = Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.25 + v * 0.65)) * 1.9;
      return [mx + 0.5 + belly, top - v * drop, (u - 0.5) * 2 * half * (1 - v * 0.08)];
    };
    for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) c.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), skin[o.sail], { u: 1 / g, v: 1 / g, u0: i / g, v0: j / g });
    // Ropes
    for (const [dx, dz] of [[-4, 2.3], [-4, -2.3], [4, 2.1], [4, -2.1]] as const) {
      const [a, b]: [V3, V3] = [[mx, top + 0.6, 0], [mx + dx, D + 0.8, dz]];
      c.quad([b[0] - 0.05, b[1], b[2]], [b[0] + 0.05, b[1], b[2]], [a[0] + 0.05, a[1], a[2]], [a[0] - 0.05, a[1], a[2]], skin.plain, { tint: 0x3a2c28 });
    }
  }
}
function bank(e: 1 | -1): Clay {
  const c = new Clay();
  for (let i = 0; i < 17; i++) {
    const x = (i - 8) * 1.18;
    // From the hull down into the water, with a blue blade
    const [z0, z1] = [e * 2.3, e * 6.4];
    for (const [a, b, w, t] of [[0, 0.84, 0.09, 0xc8a070], [0.84, 1, 0.24, 0x4a78d0]] as const) {
      const p = (k: number, d: number): V3 => [x - k * 0.7 + d, 1.7 - k * 2.1, z0 + (z1 - z0) * k];
      c.quad(p(a, -w), p(a, w), p(b, w), p(b, -w), skin.plain, { tint: t, n: [0, 1, 0] });
    }
  }
  return c;
}

export function trireme(lens: Lens, o: { sail?: Skin; set?: boolean; hurt?: boolean } = {}): Ship {
  const c = new Clay();
  hull(c, { sail: o.sail ?? 'crescent', set: o.set ?? true, hurt: o.hurt });
  const ship: Ship = {
    hull: lens.solid(c),
    oars: [lens.solid(bank(1)), lens.solid(bank(-1))],
    put: (x, z, turn, time, stroke = 1) => {
      const at = times(stand(x, Math.sin(time * 0.9 + x * 0.1) * 0.16, z, turn), stand(0, 0, 0, 0, Math.sin(time * 0.7 + z * 0.1) * 0.025, Math.sin(time * 0.8 + x) * 0.014));
      ship.hull.at = at;
      const q = time * 2.1;
      for (const [i, e] of [1, -1].entries()) ship.oars[i]!.at = times(at, stand(Math.cos(q) * 0.55 * stroke, 0.3 * stroke * smooth(0.5 - Math.sin(q)), 0, Math.cos(q) * 0.1 * e * stroke, e * -0.1 * stroke * Math.max(0, -Math.sin(q))));
    },
    on: (u, v, up = 0) => {
      const m = ship.hull.at;
      const k = u / HULL.long + 0.5;
      const y = HULL.deck + Math.max(0, k - 0.72) ** 2 * 20 + Math.max(0, 0.22 - k) ** 2 * 42 + up;
      return [m[0]! * u + m[4]! * y + m[8]! * v + m[12]!, m[1]! * u + m[5]! * y + m[9]! * v + m[13]!, m[2]! * u + m[6]! * y + m[10]! * v + m[14]!];
    },
  };
  return ship;
}
