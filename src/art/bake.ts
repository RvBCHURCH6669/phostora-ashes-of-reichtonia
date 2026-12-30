import { dim, mix, ramp } from './colour';
import { flameColour } from './fire';

/**
 * A tiny sculptor. Figures are built from solid shapes (egg, tube, box, drum) in metres, lit from the upper
 * left, and stamped out as pixel art. x is to the figure's left when it faces us, y is forward, z is up.
 */
export type V3 = readonly [number, number, number];
/** Three directions that say which way a shape is turned. */
export type Axes = readonly [V3, V3, V3];

export interface Material {
  ramp: readonly number[];
  /** 0 to 1: how much the surface shines by itself (eyes, embers, runes). */
  glow?: number;
  /** Shiny metal gets a sharp highlight. */
  shine?: number;
  /** 0 to 1: how little light and shadow show, for faces. */
  soft?: number;
  /** A second set of colours, used where the pattern returns STAIN plus a brightness: blood on skin, sinew on muscle. */
  stain?: readonly number[];
  /** Changes the brightness by place on the surface: fur, cracks, cloth. Returning GLOW lights that pixel. */
  pattern?: (u: number, v: number, w: number) => number;
  glowColour?: number;
  /** Other colours for some places on the surface, such as an eye or face paint. Null leaves the place as it is. */
  paint?: (u: number, v: number, w: number) => readonly number[] | null;
}
export const GLOW = 99;
export const STAIN = 50;

export function mat(colour: number, extra: Omit<Material, 'ramp'> = {}, steps = 7): Material {
  return { ramp: ramp(colour, steps), ...extra };
}
/** Colours that hardly change with the light, for eyes and other small painted things. */
export const flat = (colour: number): number[] => [dim(colour, 0.78), colour, colour];
export const glowing = (colour: number): Material => ({ ramp: [dim(colour, 0.8), colour, mix(colour, 0xffffff, 0.4)], glow: 1 });

export type Shape =
  | { k: 'egg'; c: V3; r: V3; axes?: Axes; m: Material; part?: number }
  | { k: 'tube'; a: V3; b: V3; ra: number; rb: number; m: Material; part?: number }
  | { k: 'box'; c: V3; r: V3; axes?: Axes; m: Material; part?: number }
  | { k: 'drum'; c: V3; r: number; h: number; axes?: Axes; m: Material; part?: number; top?: number }
  /**
   * Any solid that a rule can describe: `f` is below zero inside it. Places are in metres from `c`, before `size`,
   * and `r` is a box around the solid. Slower than the others, but it can be a face.
   */
  | { k: 'form'; c: V3; r: V3; f: (x: number, y: number, z: number) => number; size?: number; axes?: Axes; m: Material; part?: number }
  /** A single dab of paint on the surface, such as an eye or a tattoo mark. */
  | { k: 'dab'; c: V3; r: number; m: Material; part?: number }
  /** A living flame. `size` is its height in metres and `frame` changes its shape. */
  | { k: 'flame'; c: V3; size: number; frame: number; lean?: number; part?: number };

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const lerp3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const unit = (a: V3): V3 => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];
const STRAIGHT: Axes = [X, Y, Z];

/** Turns points around the up axis. A quarter turn takes "forward" to the right of the picture. */
export const yaw = (p: V3, a: number): V3 => [p[0] * Math.cos(a) + p[1] * Math.sin(a), -p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
/** Tips points forward (positive) or backward. */
export const pitch = (p: V3, a: number): V3 => [p[0], p[1] * Math.cos(a) + p[2] * Math.sin(a), -p[1] * Math.sin(a) + p[2] * Math.cos(a)];
/** Leans points sideways. */
export const tilt = (p: V3, a: number): V3 => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
export const turnAxes = (fn: (p: V3) => V3, axes: Axes = STRAIGHT): Axes => [fn(axes[0]), fn(axes[1]), fn(axes[2])];

/** Moves a whole group of shapes: turn around `pivot`, scale, then shift. */
export function place(shapes: readonly Shape[], turn: (p: V3) => V3, shift: V3 = [0, 0, 0], pivot: V3 = [0, 0, 0], scale = 1): Shape[] {
  const go = (p: V3): V3 => add(add(turn(mul(sub(p, pivot), scale)), pivot), shift);
  return shapes.map((s) => {
    if (s.k === 'tube') return { ...s, a: go(s.a), b: go(s.b), ra: s.ra * scale, rb: s.rb * scale };
    if (s.k === 'dab') return { ...s, c: go(s.c), r: s.r * scale };
    if (s.k === 'flame') return { ...s, c: go(s.c), size: s.size * scale };
    if (s.k === 'drum') return { ...s, c: go(s.c), axes: turnAxes(turn, s.axes), r: s.r * scale, h: s.h * scale };
    if (s.k === 'form') return { ...s, c: go(s.c), axes: turnAxes(turn, s.axes), size: (s.size ?? 1) * scale };
    return { ...s, c: go(s.c), axes: turnAxes(turn, s.axes), r: mul(s.r, scale) };
  });
}

export interface Picture {
  w: number;
  h: number;
  /** Red, green, blue and alpha bytes. */
  px: Uint8ClampedArray;
  /** The parts that shine in the dark, or null when nothing does. */
  glow: Uint8ClampedArray | null;
}

export interface BakeOptions {
  w: number;
  h: number;
  /** Where the figure's feet go in the picture. */
  ox: number;
  oy: number;
  /** Pixels per metre. */
  ppm: number;
  /** Which way the figure looks: 0 toward us, a quarter turn to the right. */
  facing?: number;
  /** How far the camera looks down, in radians. */
  camera?: number;
  outline?: number | null;
  light?: V3;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
const KEY = unit([-0.5, -0.72, 0.62]);
const FILL = unit([0.75, 0.35, 0.35]);

/** Stamps the shapes out as one picture. */
export function bake(shapes: readonly Shape[], o: BakeOptions): Picture {
  const { w, h, ppm } = o;
  const cam = o.camera ?? 0.42;
  const sinC = Math.sin(cam);
  const cosC = Math.cos(cam);
  const face = o.facing ?? 0;
  const key = o.light ? unit(o.light) : KEY;
  // Figure space to picture space: x right, y down, z toward the viewer.
  const dirOf = (p: V3): V3 => {
    const q = yaw(p, face);
    return [q[0], q[1] * sinC - q[2] * cosC, q[1] * cosC + q[2] * sinC];
  };
  const placeOf = (p: V3): V3 => {
    const d = dirOf(p);
    return [o.ox + d[0] * ppm, o.oy + d[1] * ppm, d[2] * ppm];
  };
  const n = w * h;
  const depth = new Float32Array(n).fill(-1e9);
  const part = new Int16Array(n);
  const px = new Uint8ClampedArray(n * 4);
  const glow = new Uint8ClampedArray(n * 4);
  let anyGlow = false;

  const paint = (i: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, m: Material, id: number, u: number, v: number, t: number): void => {
    if (z <= depth[i]!) return;
    depth[i] = z;
    part[i] = id;
    let colours = m.ramp;
    let light = 0.3 + 0.62 * Math.max(0, nx * key[0] + ny * key[1] + nz * key[2]) + 0.14 * Math.max(0, nx * FILL[0] + ny * FILL[1] + nz * FILL[2]);
    if (m.shine) {
      const s = Math.max(0, nx * key[0] * 0.75 + ny * key[1] * 0.75 + nz * 0.8);
      light += m.shine * s ** 14;
    }
    if (m.soft) light += (0.6 - light) * m.soft;
    let shining = m.glow ?? 0;
    const other = m.paint?.(u, v, t);
    if (other) colours = other;
    else if (m.pattern) {
      const p = m.pattern(u, v, t);
      if (p >= GLOW) shining = p - GLOW || 1;
      else if (p > STAIN / 2) {
        colours = m.stain ?? colours;
        light += p - STAIN;
      } else light += p;
    }
    const steps = colours.length;
    let index = Math.floor(light * steps + BAYER[(x & 3) + ((y & 3) << 2)]! * 0.55);
    index = index < 0 ? 0 : index >= steps ? steps - 1 : index;
    let c = colours[index]!;
    if (shining && m.glowColour !== undefined) c = m.glowColour;
    const j = i * 4;
    px[j] = c >> 16;
    px[j + 1] = (c >> 8) & 255;
    px[j + 2] = c & 255;
    px[j + 3] = 255;
    if (shining) {
      anyGlow = true;
      glow[j] = c >> 16;
      glow[j + 1] = (c >> 8) & 255;
      glow[j + 2] = c & 255;
      glow[j + 3] = 255 * shining;
    } else glow[j + 3] = 0;
  };

  let count = 0;
  for (const s of shapes) {
    const id = s.part ?? ++count;
    if (s.k === 'tube') {
      const a = placeOf(s.a);
      const b = placeOf(s.b);
      const ra = s.ra * ppm;
      const rb = s.rb * ppm;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const real = len / ppm;
      const balls = Math.max(1, Math.ceil(len / Math.max(0.45, Math.min(ra, rb) * 0.28)));
      for (let q = 0; q <= balls; q++) {
        const k = q / balls;
        const cx = a[0] + (b[0] - a[0]) * k;
        const cy = a[1] + (b[1] - a[1]) * k;
        const cz = a[2] + (b[2] - a[2]) * k;
        const r = Math.max(0.5, ra + (rb - ra) * k);
        const x0 = Math.max(0, Math.ceil(cx - r - 0.5));
        const x1 = Math.min(w - 1, Math.floor(cx + r - 0.5));
        const y0 = Math.max(0, Math.ceil(cy - r - 0.5));
        const y1 = Math.min(h - 1, Math.floor(cy + r - 0.5));
        for (let y = y0; y <= y1; y++) {
          const dy = (y + 0.5 - cy) / r;
          for (let x = x0; x <= x1; x++) {
            const dx = (x + 0.5 - cx) / r;
            const d2 = dx * dx + dy * dy;
            if (d2 > 1) continue;
            const dz = Math.sqrt(1 - d2);
            const i = y * w + x;
            const z = cz + dz * r;
            if (z <= depth[i]!) continue;
            paint(i, x, y, z, dx, dy, dz, s.m, id, k * real, dx, dy);
          }
        }
      }
      continue;
    }
    if (s.k === 'flame') {
      const c = placeOf(s.c);
      const tall = s.size * ppm;
      const wide = tall * 0.42;
      for (let y = Math.max(0, Math.floor(c[1] - tall)); y <= Math.min(h - 1, c[1] + wide * 0.3); y++) {
        for (let x = Math.max(0, Math.floor(c[0] - tall)); x <= Math.min(w - 1, c[0] + tall); x++) {
          const v = (c[1] - y) / tall;
          const colour = flameColour((x + 0.5 - c[0]) / wide - (s.lean ?? 0) * v * 2.4, v, s.frame);
          if (colour < 0) continue;
          const i = y * w + x;
          if (c[2] + wide < depth[i]!) continue;
          depth[i] = c[2] + wide;
          part[i] = id;
          anyGlow = true;
          const j = i * 4;
          px[j] = glow[j] = colour >> 16;
          px[j + 1] = glow[j + 1] = (colour >> 8) & 255;
          px[j + 2] = glow[j + 2] = colour & 255;
          px[j + 3] = glow[j + 3] = 255;
        }
      }
      continue;
    }
    if (s.k === 'dab') {
      const c = placeOf(s.c);
      const r = Math.max(0.5, s.r * ppm);
      for (let y = Math.max(0, Math.round(c[1] - r)); y <= Math.min(h - 1, Math.round(c[1] + r) - 1); y++) {
        for (let x = Math.max(0, Math.round(c[0] - r)); x <= Math.min(w - 1, Math.round(c[0] + r) - 1); x++) {
          const i = y * w + x;
          // A dab only sticks if the surface under it can be seen.
          if (c[2] + Math.max(1.2, r) < depth[i]!) continue;
          const keep = Math.max(depth[i]!, c[2]);
          depth[i] = -1e9;
          paint(i, x, y, keep + 0.01, 0, 0, 1, s.m, part[i]!, 0, 0, 0);
        }
      }
      continue;
    }
    // Eggs, boxes and drums: find where a straight look into the picture first touches the shape.
    const c = placeOf(s.c);
    const axes = s.axes ?? STRAIGHT;
    const ax = [dirOf(axes[0]), dirOf(axes[1]), dirOf(axes[2])] as const;
    if (s.k === 'form') {
      const m = ppm * (s.size ?? 1);
      const [rx, ry, rz] = s.r;
      const wide = (Math.abs(ax[0][0]) * rx + Math.abs(ax[1][0]) * ry + Math.abs(ax[2][0]) * rz) * m;
      const tall = (Math.abs(ax[0][1]) * rx + Math.abs(ax[1][1]) * ry + Math.abs(ax[2][1]) * rz) * m;
      const deep = Math.abs(ax[0][2]) * rx + Math.abs(ax[1][2]) * ry + Math.abs(ax[2][2]) * rz;
      const steps = 26;
      const e = 0.004;
      for (let y = Math.max(0, Math.floor(c[1] - tall)); y <= Math.min(h - 1, Math.ceil(c[1] + tall)); y++) {
        const py = (y + 0.5 - c[1]) / m;
        for (let x = Math.max(0, Math.floor(c[0] - wide)); x <= Math.min(w - 1, Math.ceil(c[0] + wide)); x++) {
          const qx = (x + 0.5 - c[0]) / m;
          const p0 = ax[0][0] * qx + ax[0][1] * py;
          const p1 = ax[1][0] * qx + ax[1][1] * py;
          const p2 = ax[2][0] * qx + ax[2][1] * py;
          const at = (t: number): number => s.f(p0 + ax[0][2] * t, p1 + ax[1][2] * t, p2 + ax[2][2] * t);
          // Look only where the ray crosses the box around the solid
          let t1 = deep;
          let t0 = -deep;
          for (let k = 0; k < 3; k++) {
            const p = k === 0 ? p0 : k === 1 ? p1 : p2;
            const d = ax[k]![2];
            const e2 = s.r[k]!;
            if (Math.abs(d) < 1e-6) {
              if (Math.abs(p) > e2) t1 = -1e9;
              continue;
            }
            const a1 = (e2 - p) / d;
            const a2 = (-e2 - p) / d;
            t1 = Math.min(t1, Math.max(a1, a2));
            t0 = Math.max(t0, Math.min(a1, a2));
          }
          if (t1 <= t0) continue;
          // Walk in from the front until we are inside, then close in on the surface
          const count = Math.max(4, Math.ceil((steps * (t1 - t0)) / (2 * deep)));
          let near = t1;
          let far = t0;
          let hit = false;
          for (let k = 0; k <= count; k++) {
            const t = t1 - ((t1 - t0) * k) / count;
            if (at(t) < 0) {
              far = t;
              hit = true;
              break;
            }
            near = t;
          }
          if (!hit) continue;
          for (let k = 0; k < 6; k++) {
            const t = (near + far) / 2;
            if (at(t) < 0) far = t;
            else near = t;
          }
          const i = y * w + x;
          const zz = c[2] + far * m;
          if (zz <= depth[i]!) continue;
          const l0 = p0 + ax[0][2] * far;
          const l1 = p1 + ax[1][2] * far;
          const l2 = p2 + ax[2][2] * far;
          const m0 = s.f(l0 + e, l1, l2) - s.f(l0 - e, l1, l2);
          const m1 = s.f(l0, l1 + e, l2) - s.f(l0, l1 - e, l2);
          const m2 = s.f(l0, l1, l2 + e) - s.f(l0, l1, l2 - e);
          const len = Math.hypot(m0, m1, m2) || 1;
          paint(i, x, y, zz, (ax[0][0] * m0 + ax[1][0] * m1 + ax[2][0] * m2) / len, (ax[0][1] * m0 + ax[1][1] * m1 + ax[2][1] * m2) / len, (ax[0][2] * m0 + ax[1][2] * m1 + ax[2][2] * m2) / len, s.m, id, l0, l1, l2);
        }
      }
      continue;
    }
    const r: V3 = s.k === 'drum' ? [s.r * ppm, s.r * ppm, s.h * ppm] : mul(s.r, ppm);
    const ex = s.k === 'egg' ? Math.hypot(ax[0][0] * r[0], ax[1][0] * r[1], ax[2][0] * r[2]) : Math.abs(ax[0][0]) * r[0] + Math.abs(ax[1][0]) * r[1] + Math.abs(ax[2][0]) * r[2];
    const ey = s.k === 'egg' ? Math.hypot(ax[0][1] * r[0], ax[1][1] * r[1], ax[2][1] * r[2]) : Math.abs(ax[0][1]) * r[0] + Math.abs(ax[1][1]) * r[1] + Math.abs(ax[2][1]) * r[2];
    const x0 = Math.max(0, Math.floor(c[0] - ex));
    const x1 = Math.min(w - 1, Math.ceil(c[0] + ex));
    const y0 = Math.max(0, Math.floor(c[1] - ey));
    const y1 = Math.min(h - 1, Math.ceil(c[1] + ey));
    // How the viewing direction looks from inside the shape.
    const d0 = ax[0][2];
    const d1 = ax[1][2];
    const d2 = ax[2][2];
    const taper = s.k === 'drum' ? (s.top ?? 1) : 1;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5 - c[1];
      for (let x = x0; x <= x1; x++) {
        const qx = x + 0.5 - c[0];
        const p0 = ax[0][0] * qx + ax[0][1] * py;
        const p1 = ax[1][0] * qx + ax[1][1] * py;
        const p2 = ax[2][0] * qx + ax[2][1] * py;
        let z: number;
        let l0: number;
        let l1: number;
        let l2: number;
        let m0 = 0;
        let m1 = 0;
        let m2 = 0;
        if (s.k === 'egg') {
          const A = (d0 / r[0]) ** 2 + (d1 / r[1]) ** 2 + (d2 / r[2]) ** 2;
          const B = (p0 * d0) / r[0] ** 2 + (p1 * d1) / r[1] ** 2 + (p2 * d2) / r[2] ** 2;
          const C = (p0 / r[0]) ** 2 + (p1 / r[1]) ** 2 + (p2 / r[2]) ** 2 - 1;
          const D = B * B - A * C;
          if (D < 0) continue;
          z = (-B + Math.sqrt(D)) / A;
          l0 = p0 + d0 * z;
          l1 = p1 + d1 * z;
          l2 = p2 + d2 * z;
          m0 = l0 / r[0] ** 2;
          m1 = l1 / r[1] ** 2;
          m2 = l2 / r[2] ** 2;
        } else if (s.k === 'box') {
          let far = 1e9;
          let side = 0;
          let near = -1e9;
          const pd = [p0, d0, r[0], p1, d1, r[1], p2, d2, r[2]];
          for (let q = 0; q < 3; q++) {
            const p = pd[q * 3]!;
            const d = pd[q * 3 + 1]!;
            const e = pd[q * 3 + 2]!;
            if (Math.abs(d) < 1e-6) {
              if (Math.abs(p) > e) far = -1e9;
              continue;
            }
            const t1 = (e - p) / d;
            const t2 = (-e - p) / d;
            const hi = Math.max(t1, t2);
            if (hi < far) {
              far = hi;
              side = q;
            }
            near = Math.max(near, Math.min(t1, t2));
          }
          if (far < near) continue;
          z = far;
          l0 = p0 + d0 * z;
          l1 = p1 + d1 * z;
          l2 = p2 + d2 * z;
          if (side === 0) m0 = Math.sign(l0);
          else if (side === 1) m1 = Math.sign(l1);
          else m2 = Math.sign(l2);
        } else {
          // A drum stands along its third direction. `top` makes the top narrower or wider.
          const R = r[0];
          const H = r[2];
          const k = (R * (taper - 1)) / (2 * H);
          const mid = (R * (1 + taper)) / 2;
          const A = d0 * d0 + d1 * d1 - k * k * d2 * d2;
          const w0 = mid + k * p2;
          const B = p0 * d0 + p1 * d1 - k * d2 * w0;
          const C = p0 * p0 + p1 * p1 - w0 * w0;
          z = -1e9;
          l0 = l1 = l2 = 0;
          if (Math.abs(A) > 1e-9) {
            const D = B * B - A * C;
            if (D >= 0) {
              const t1 = (-B + Math.sqrt(D)) / A;
              const h1 = p2 + d2 * t1;
              if (Math.abs(h1) <= H) {
                z = t1;
                m0 = p0 + d0 * t1;
                m1 = p1 + d1 * t1;
                m2 = -k * (mid + k * h1);
              }
            }
          }
          if (Math.abs(d2) > 1e-6) {
            const cap = d2 > 0 ? H : -H;
            const t2 = (cap - p2) / d2;
            const rad = mid + k * cap;
            if (t2 > z && (p0 + d0 * t2) ** 2 + (p1 + d1 * t2) ** 2 <= rad * rad) {
              z = t2;
              m0 = m1 = 0;
              m2 = Math.sign(cap);
            }
          }
          if (z <= -1e8) continue;
          l0 = p0 + d0 * z;
          l1 = p1 + d1 * z;
          l2 = p2 + d2 * z;
        }
        const i = y * w + x;
        const zz = c[2] + z;
        if (zz <= depth[i]!) continue;
        const len = Math.hypot(m0, m1, m2) || 1;
        const nx = (ax[0][0] * m0 + ax[1][0] * m1 + ax[2][0] * m2) / len;
        const ny = (ax[0][1] * m0 + ax[1][1] * m1 + ax[2][1] * m2) / len;
        const nz = (ax[0][2] * m0 + ax[1][2] * m1 + ax[2][2] * m2) / len;
        paint(i, x, y, zz, nx, ny, nz, s.m, id, l0 / ppm, l1 / ppm, l2 / ppm);
      }
    }
  }

  finish(px, glow, depth, part, w, h, o.outline === undefined ? 0x0c0616 : o.outline, ppm);
  return { w, h, px, glow: anyGlow ? glow : null };
}

/** Dark lines around the figure, and soft lines where one part passes in front of another. */
function finish(px: Uint8ClampedArray, glow: Uint8ClampedArray, depth: Float32Array, part: Int16Array, w: number, h: number, outline: number | null, ppm: number): void {
  const gap = Math.max(1.6, ppm * 0.11);
  const dark: number[] = [];
  const edge: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const near = (j: number, ok: boolean): boolean => ok && px[j * 4 + 3]! > 0;
      if (px[i * 4 + 3] === 0) {
        if (outline !== null && (near(i - 1, x > 0) || near(i + 1, x < w - 1) || near(i - w, y > 0) || near(i + w, y < h - 1))) edge.push(i);
        continue;
      }
      if (glow[i * 4 + 3]! > 0) continue;
      const over = (j: number, ok: boolean): boolean => ok && px[j * 4 + 3]! > 0 && part[j] !== part[i] && depth[j]! - depth[i]! > gap;
      if (over(i - 1, x > 0) || over(i + 1, x < w - 1) || over(i - w, y > 0) || over(i + w, y < h - 1)) dark.push(i);
    }
  }
  for (const i of dark) {
    px[i * 4] = px[i * 4]! * 0.52;
    px[i * 4 + 1] = px[i * 4 + 1]! * 0.48;
    px[i * 4 + 2] = px[i * 4 + 2]! * 0.62;
  }
  for (const i of edge) {
    px[i * 4] = outline! >> 16;
    px[i * 4 + 1] = (outline! >> 8) & 255;
    px[i * 4 + 2] = outline! & 255;
    px[i * 4 + 3] = 255;
  }
}

/** Flips a picture left to right. */
export function mirror(p: Picture): Picture {
  const flip = (src: Uint8ClampedArray): Uint8ClampedArray => {
    const out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < p.h; y++) {
      for (let x = 0; x < p.w; x++) {
        const a = (y * p.w + x) * 4;
        const b = (y * p.w + p.w - 1 - x) * 4;
        out[b] = src[a]!;
        out[b + 1] = src[a + 1]!;
        out[b + 2] = src[a + 2]!;
        out[b + 3] = src[a + 3]!;
      }
    }
    return out;
  };
  return { w: p.w, h: p.h, px: flip(p.px), glow: p.glow ? flip(p.glow) : null };
}
