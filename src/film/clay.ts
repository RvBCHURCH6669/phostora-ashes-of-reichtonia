import { hash2 } from '../core/rng';
import { cross, sub3, unit3, type V3 } from './maths';

/** One corner of a solid thing: 24 bytes. */
const CORNER = 6;

/** Builds walls, towers, ships and mountains out of flat pieces, each with a material from skins.ts. */
export class Clay {
  private data = new Float32Array(CORNER * 4096);
  private bytes = new Uint8Array(this.data.buffer);
  private signs = new Int8Array(this.data.buffer);
  private halves = new Int16Array(this.data.buffer);
  corners = 0;
  private index = new Uint32Array(8192);
  faces = 0;
  static readonly STRIDE = CORNER * 4;

  private corner(p: V3, u: number, v: number, n: V3, skin: number, tint: number, lit: number): number {
    if ((this.corners + 1) * CORNER > this.data.length) {
      const more = new Float32Array(this.data.length * 2);
      more.set(this.data);
      this.data = more;
      this.bytes = new Uint8Array(more.buffer);
      this.signs = new Int8Array(more.buffer);
      this.halves = new Int16Array(more.buffer);
    }
    const i = this.corners * CORNER;
    this.data[i] = p[0];
    this.data[i + 1] = p[1];
    this.data[i + 2] = p[2];
    const b = i * 4;
    this.halves[i * 2 + 6] = Math.round(u * 256);
    this.halves[i * 2 + 7] = Math.round(v * 256);
    this.signs[b + 16] = n[0] * 127;
    this.signs[b + 17] = n[1] * 127;
    this.signs[b + 18] = n[2] * 127;
    this.signs[b + 19] = skin;
    this.bytes[b + 20] = (tint >> 16) & 255;
    this.bytes[b + 21] = (tint >> 8) & 255;
    this.bytes[b + 22] = tint & 255;
    this.bytes[b + 23] = lit * 255;
    return this.corners++;
  }
  private join(...at: number[]): void {
    if (this.faces + at.length > this.index.length) {
      const more = new Uint32Array(this.index.length * 2);
      more.set(this.index);
      this.index = more;
    }
    this.index.set(at, this.faces);
    this.faces += at.length;
  }
  /** Four corners, counter-clockwise from the lower left when one looks at the front. `u` and `v` say how often the material repeats. */
  quad(a: V3, b: V3, c: V3, d: V3, skin: number, o: { u?: number; v?: number; u0?: number; v0?: number; tint?: number; low?: number; lit?: number; n?: V3 } = {}): void {
    const n = o.n ?? unit3(cross(sub3(b, a), sub3(d, a)));
    const [u, v, u0, v0] = [o.u ?? 1, o.v ?? 1, o.u0 ?? 0, o.v0 ?? 0];
    const tint = o.tint ?? 0xffffff;
    // Darker at its foot, where little light comes
    const foot = o.low ?? tint;
    const lit = o.lit ?? 0;
    const i = [this.corner(a, u0, v0 + v, n, skin, foot, lit), this.corner(b, u0 + u, v0 + v, n, skin, foot, lit), this.corner(c, u0 + u, v0, n, skin, tint, lit), this.corner(d, u0, v0, n, skin, tint, lit)] as const;
    this.join(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
  tri(a: V3, b: V3, c: V3, skin: number, o: { u?: number; v?: number; tint?: number; lit?: number; n?: V3 } = {}): void {
    const n = o.n ?? unit3(cross(sub3(b, a), sub3(c, a)));
    const t = o.tint ?? 0xffffff;
    const [u, v] = [o.u ?? 1, o.v ?? 1];
    this.join(this.corner(a, 0, v, n, skin, t, o.lit ?? 0), this.corner(b, u, v, n, skin, t, o.lit ?? 0), this.corner(c, u / 2, 0, n, skin, t, o.lit ?? 0));
  }
  /** A box that stands on `y`, turned around its middle. The sides and the top may have different materials. `m` is how many metres one picture of the material covers. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, side: number, o: { turn?: number; top?: number; tint?: number; topTint?: number; m?: number; lit?: number; low?: number; taper?: number; open?: boolean } = {}): void {
    const [c, s] = [Math.cos(o.turn ?? 0), Math.sin(o.turn ?? 0)];
    const m = o.m ?? 4;
    const k = o.taper ?? 1;
    const at = (dx: number, dy: number, dz: number): V3 => {
      const q = dy ? k : 1;
      return [x + (dx * c + dz * s) * q, y + dy, z + (-dx * s + dz * c) * q];
    };
    const [W, D] = [w / 2, d / 2];
    const t = { tint: o.tint, low: o.low, lit: o.lit, v: h / m };
    this.quad(at(-W, 0, D), at(W, 0, D), at(W, h, D), at(-W, h, D), side, { ...t, u: w / m });
    this.quad(at(W, 0, -D), at(-W, 0, -D), at(-W, h, -D), at(W, h, -D), side, { ...t, u: w / m });
    this.quad(at(W, 0, D), at(W, 0, -D), at(W, h, -D), at(W, h, D), side, { ...t, u: d / m });
    this.quad(at(-W, 0, -D), at(-W, 0, D), at(-W, h, D), at(-W, h, -D), side, { ...t, u: d / m });
    if (!o.open) this.quad(at(-W, h, D), at(W, h, D), at(W, h, -D), at(-W, h, -D), o.top ?? side, { tint: o.topTint ?? o.tint, u: w / m, v: d / m });
  }
  /** A round tower or a pillar. `top` narrows it, `roof` puts a cone on it. */
  drum(x: number, y: number, z: number, r: number, h: number, side: number, o: { n?: number; top?: number; tint?: number; low?: number; m?: number; roof?: number; roofSkin?: number; roofTint?: number; over?: number; cap?: number; lit?: number; capTint?: number } = {}): void {
    const n = o.n ?? 10;
    const m = o.m ?? 4;
    const r2 = r * (o.top ?? 1);
    const ring = (i: number, rad: number, yy: number): V3 => [x + Math.cos((i / n) * Math.PI * 2) * rad, yy, z - Math.sin((i / n) * Math.PI * 2) * rad];
    const step = (2 * Math.PI * r) / n / m;
    for (let i = 0; i < n; i++) {
      this.quad(ring(i, r, y), ring(i + 1, r, y), ring(i + 1, r2, y + h), ring(i, r2, y + h), side, { u: step, u0: i * step, v: h / m, tint: o.tint, low: o.low, lit: o.lit });
      if (o.roof) this.tri(ring(i, r2 * (o.over ?? 1.16), y + h - 0.1), ring(i + 1, r2 * (o.over ?? 1.16), y + h - 0.1), [x, y + h + o.roof, z], o.roofSkin ?? side, { u: step * 1.2, v: o.roof / m, tint: o.roofTint ?? o.tint });
      else if (o.cap !== undefined) this.tri(ring(i, r2, y + h), ring(i + 1, r2, y + h), [x, y + h, z], o.cap, { tint: o.capTint ?? o.tint, n: [0, 1, 0] });
    }
  }
  /** A house with a gable at each end. `front` faces the south before it is turned. */
  gabled(x: number, y: number, z: number, w: number, d: number, h: number, rise: number, front: number, side: number, roof: number, o: { turn?: number; tint?: number; roofTint?: number; lit?: number; low?: number; m?: number; across?: boolean } = {}): void {
    const [c, s] = [Math.cos(o.turn ?? 0), Math.sin(o.turn ?? 0)];
    const at = (dx: number, dy: number, dz: number): V3 => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
    const m = o.m ?? 4;
    const [W, D] = [w / 2, d / 2];
    const t = { tint: o.tint, low: o.low, lit: o.lit, v: Math.max(1, Math.round(h / m)) };
    const nu = Math.max(1, Math.round(w / m));
    const mu = Math.max(1, Math.round(d / m));
    this.quad(at(-W, 0, D), at(W, 0, D), at(W, h, D), at(-W, h, D), front, { ...t, u: nu });
    this.quad(at(W, 0, -D), at(-W, 0, -D), at(-W, h, -D), at(W, h, -D), front, { ...t, u: nu });
    this.quad(at(W, 0, D), at(W, 0, -D), at(W, h, -D), at(W, h, D), side, { ...t, u: mu });
    this.quad(at(-W, 0, -D), at(-W, 0, D), at(-W, h, D), at(-W, h, -D), side, { ...t, u: mu });
    const [e, g] = [0.35, h - 0.2];
    const r = { tint: o.roofTint ?? 0xffffff };
    if (o.across) {
      // The ridge runs from front to back: the gable looks at the street
      this.quad(at(-W - e, g, D + e), at(0, h + rise, D + e), at(0, h + rise, -D - e), at(-W - e, g, -D - e), roof, { ...r, u: rise / m + 0.6, v: d / m });
      this.quad(at(W + e, g, -D - e), at(0, h + rise, -D - e), at(0, h + rise, D + e), at(W + e, g, D + e), roof, { ...r, u: rise / m + 0.6, v: d / m });
      this.tri(at(-W, h, D), at(W, h, D), at(0, h + rise, D), side, { tint: o.tint, u: w / m, v: rise / m });
      this.tri(at(W, h, -D), at(-W, h, -D), at(0, h + rise, -D), side, { tint: o.tint, u: w / m, v: rise / m });
    } else {
      this.quad(at(-W - e, g, D + e), at(W + e, g, D + e), at(W + e, h + rise, 0), at(-W - e, h + rise, 0), roof, { ...r, u: w / m, v: rise / m + 0.6 });
      this.quad(at(W + e, g, -D - e), at(-W - e, g, -D - e), at(-W - e, h + rise, 0), at(W + e, h + rise, 0), roof, { ...r, u: w / m, v: rise / m + 0.6 });
      this.tri(at(W, h, D), at(W, h, -D), at(W, h + rise, 0), side, { tint: o.tint, u: d / m, v: rise / m });
      this.tri(at(-W, h, -D), at(-W, h, D), at(-W, h + rise, 0), side, { tint: o.tint, u: d / m, v: rise / m });
    }
  }
  /** A row of merlons along the top of something, from one place to another. */
  teeth(a: V3, b: V3, skin: number, o: { high?: number; wide?: number; deep?: number; tint?: number; gap?: number } = {}): void {
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const wide = o.wide ?? 1;
    const n = Math.max(1, Math.floor(long / (wide + (o.gap ?? 0.9))));
    const turn = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      this.box(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, wide, o.high ?? 0.8, o.deep ?? 0.5, skin, { turn, tint: o.tint });
    }
  }
  /** A piece of bare rock with edges: wide at its foot, broken on top. */
  crag(x: number, y: number, z: number, r: number, h: number, side: number, seed: number, o: { tint?: number; low?: number; m?: number; top?: number } = {}): void {
    const n = 6;
    const at = (i: number, k: number, yy: number, q: number): V3 => {
      const a = ((i % n) / n + hash2(i % n, seed, q) * 0.09) * Math.PI * 2 + seed;
      const w = r * k * (0.74 + hash2(i % n, seed, q + 3) * 0.52);
      return [x + Math.cos(a) * w, y + yy * (0.84 + hash2(i % n, seed, q + 7) * 0.32), z - Math.sin(a) * w];
    };
    const peak: V3 = [x + (hash2(seed, 1, 2) - 0.5) * r * 0.9, y + h, z + (hash2(seed, 2, 2) - 0.5) * r * 0.9];
    const m = o.m ?? 5;
    for (let i = 0; i < n; i++) {
      const t = { tint: o.tint, u: (r * 1.05) / m };
      this.quad(at(i, 1, 0, 1), at(i + 1, 1, 0, 1), at(i + 1, 0.72, h * 0.52, 2), at(i, 0.72, h * 0.52, 2), side, { ...t, v: (h * 0.52) / m, low: o.low });
      this.tri(at(i, 0.72, h * 0.52, 2), at(i + 1, 0.72, h * 0.52, 2), peak, o.top ?? side, { ...t, v: (h * 0.5) / m });
    }
  }
  /** A mountain chain far away: one jagged strip. */
  ridge(from: V3, to: V3, high: number, seed: number, skin: number, o: { n?: number; tint?: number; low?: number; rough?: number } = {}): void {
    const n = o.n ?? 40;
    const top = (i: number): number => {
      let [h, a, f] = [0, 1, 0.09];
      for (let k = 0; k < 4; k++) {
        const x = i * f + seed * 7.3;
        const [j, q] = [Math.floor(x), x - Math.floor(x)];
        const e = q * q * (3 - 2 * q);
        h += (hash2(j, seed, k) * (1 - e) + hash2(j + 1, seed, k) * e) * a;
        a *= o.rough ?? 0.52;
        f *= 2.3;
      }
      return high * (0.35 + h * 0.42);
    };
    const at = (i: number, y: number): V3 => [from[0] + ((to[0] - from[0]) * i) / n, y, from[2] + ((to[2] - from[2]) * i) / n];
    for (let i = 0; i < n; i++) this.quad(at(i, from[1]), at(i + 1, to[1]), at(i + 1, from[1] + top(i + 1)), at(i, from[1] + top(i)), skin, { u: 3, v: 3, tint: o.tint, low: o.low });
  }
  finish(): { corners: Float32Array; index: Uint32Array } {
    return { corners: this.data.subarray(0, this.corners * CORNER), index: this.index.subarray(0, this.faces) };
  }
}
