import { paint4 } from './maths';
import type { Reel } from './sheet';

/** Numbers for one figure on the graphics card. */
const SIZE = 24;

export interface Put {
  /** Turned round, left for right. */
  flip?: boolean;
  /** Larger or smaller than life. */
  size?: number;
  fps?: number;
  /** Which picture it begins with. */
  phase?: number;
  tint?: number;
  alpha?: number;
  glow?: number;
  /** How far the picture leans back towards the camera, on top of what the film says. */
  lean?: number;
  shadow?: number;
  /** Metres a second it moves by itself, and after how many metres it begins again. */
  vx?: number;
  vz?: number;
  wrap?: number;
}

/**
 * Figures, houses, trees and flags: flat pictures that stand in the world and turn with the camera. Two thousand of them
 * or twenty thousand, they all go to the graphics card in one parcel and are drawn in one go. What moves by itself, such as a
 * horde far away, costs nothing at all once it is there.
 */
export class Crowd {
  readonly data: Float32Array;
  readonly bytes: Uint32Array;
  count = 0;
  /** Something has changed since it was last sent. */
  fresh = true;
  /** Draws no shadows. */
  flat = false;
  /** Two front lines that close in, in metres from west to east: whoever stands beyond them has fallen. */
  edges: readonly [number, number] | null = null;
  /** How far south a flood has come: nobody is there yet beyond it. */
  flood: number | null = null;
  /** All of them together, moved to the east and to the south by so many metres. */
  shift: readonly [number, number] = [0, 0];
  visible = true;
  vao: WebGLVertexArrayObject | null = null;
  vbo: WebGLBuffer | null = null;
  constructor(readonly most: number, readonly live = false) {
    this.data = new Float32Array(most * SIZE);
    this.bytes = new Uint32Array(this.data.buffer);
  }
  static readonly STRIDE = SIZE * 4;

  clear(): void {
    this.count = 0;
    this.fresh = true;
  }
  put(r: Reel, x: number, y: number, z: number, o: Put = {}): number {
    if (this.count >= this.most) return -1;
    const i = this.count++ * SIZE;
    const d = this.data;
    const k = o.size ?? 1;
    d[i] = x;
    d[i + 1] = y;
    d[i + 2] = z;
    d[i + 3] = r.h * k;
    d[i + 4] = r.u;
    d[i + 5] = r.v;
    d[i + 6] = r.du;
    d[i + 7] = r.dv;
    d[i + 8] = r.n;
    d[i + 9] = o.fps ?? 0;
    d[i + 10] = o.phase ?? 0;
    d[i + 11] = r.w * k * (o.flip ? -1 : 1);
    d[i + 12] = o.vx ?? 0;
    d[i + 13] = o.vz ?? 0;
    d[i + 14] = o.wrap ?? 0;
    d[i + 15] = r.foot * k;
    this.bytes[i + 16] = paint4(o.tint ?? 0xffffff, o.alpha ?? 1);
    d[i + 17] = o.glow ?? 0;
    d[i + 18] = o.lean ?? 0;
    d[i + 19] = o.shadow ?? 1;
    this.fresh = true;
    return i;
  }
}

export interface Smoke {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  /** How quickly it falls, or rises, in metres a second each second. */
  fall?: number;
  life: number;
  /** When it begins. For things that go on for ever this only shifts them. */
  birth?: number;
  /** 0: once. 1: again and again. 2: always there, such as a flame. */
  loop?: 0 | 1 | 2;
  spin?: number;
  from: number;
  to: number;
  /** Width for each metre of height. */
  wide?: number;
  add?: boolean;
  c0: number;
  a0: number;
  c1?: number;
  a1?: number;
  /** How quickly it slows down, and how much of the wind it takes. */
  drag?: number;
  wind?: number;
  /** Only to be seen between these two moments. */
  since?: number;
  until?: number;
}
const PUFF = 32;

/** Smoke, dust, sparks, snow, rain and fire. They move on the graphics card; the game only says where each of them began. */
export class Puffs {
  readonly data: Float32Array;
  readonly bytes: Uint32Array;
  count = 0;
  private next = 0;
  /** The part that has to be sent again. */
  low = 0;
  high = 0;
  visible = true;
  vao: WebGLVertexArrayObject | null = null;
  vbo: WebGLBuffer | null = null;
  static readonly STRIDE = PUFF * 4;
  /** `ring`: when it is full, the oldest one makes room. */
  constructor(readonly most: number, readonly ring = false) {
    this.data = new Float32Array(most * PUFF);
    this.bytes = new Uint32Array(this.data.buffer);
  }
  put(r: Reel, o: Smoke): void {
    if (!this.ring && this.count >= this.most) return;
    const at = this.next;
    this.next = (this.next + 1) % this.most;
    this.count = Math.min(this.most, Math.max(this.count, at + 1));
    const i = at * PUFF;
    this.data.set([o.x, o.y, o.z, o.life, o.vx ?? 0, o.vy ?? 0, o.vz ?? 0, o.fall ?? 0, o.birth ?? 0, o.loop ?? 0, o.spin ?? 0, r.n, o.from, o.to, o.wide ?? r.w / r.h, o.add ? 1 : 0, r.u, r.v, r.du, r.dv], i);
    this.bytes[i + 20] = paint4(o.c0, o.a0);
    this.bytes[i + 21] = paint4(o.c1 ?? o.c0, o.a1 ?? o.a0);
    this.data.set([o.drag ?? 0, o.wind ?? 0, o.since ?? -1e6, o.until ?? 1e6], i + 22);
    this.low = this.high ? Math.min(this.low, at) : at;
    this.high = Math.max(this.high, at + 1);
  }
}
