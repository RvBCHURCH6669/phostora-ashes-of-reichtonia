import { settings } from '../core/settings';
import type { Clay } from './clay';
import { Clay as ClayShape } from './clay';
import { Crowd, Puffs } from './crowd';
import { IDENTITY, invert, lookAt, mix3, perspective, rgb3, times, unit3, type M4, type V3 } from './maths';
import * as P from './shaders';
import type { Sheet } from './sheet';

/** The light, the air and the colours of one moment. */
export interface Mood {
  /** Where the sun is, or the moon, and how strong it is. */
  sun: V3;
  sunlight: V3;
  /** Light from above and light from below. */
  sky: V3;
  earth: V3;
  fog: V3;
  /** The colour of the fog where it stands before the sun. */
  haze: V3;
  thick: number;
  /** How quickly the fog thins out with height. */
  low: number;
  top: V3;
  mid: V3;
  rim: V3;
  /** 0: the sky is full of clouds, 1: there are none. */
  cover: number;
  lit: V3;
  dull: V3;
  disc: number;
  stars: number;
  glow: number;
  /** A wound in the sky, as over Tripolis. */
  tear: V3;
  bloom: number;
  blur: number;
  edge: number;
  rays: number;
  rim2: number;
  tint: V3;
  lift: V3;
  contrast: number;
  colour: number;
  /** Shadows of clouds that move over the land. */
  shade: number;
  /** How dark the shadows of people are, and how long. */
  shadow: number;
  long: number;
  heat: number;
}
export const PLAIN_MOOD: Mood = {
  sun: [0.4, 0.6, 0.5], sunlight: [1, 0.94, 0.8], sky: [0.5, 0.56, 0.7], earth: [0.3, 0.26, 0.24], fog: rgb3(0x8a9ab4), haze: rgb3(0xffd8a0), thick: 0.002, low: 0.01,
  top: rgb3(0x35549a), mid: rgb3(0x7ea4d0), rim: rgb3(0xc8d0d8), cover: 0.55, lit: [1, 0.98, 0.94], dull: rgb3(0x7a86a0), disc: 0, stars: 0, glow: 0.6, tear: [0, 0, 0],
  bloom: 0.5, blur: 0.7, edge: 0.5, rays: 0, rim2: 0.5, tint: [1, 1, 1], lift: [0, 0, 0], contrast: 1.05, colour: 1.08, shade: 0, shadow: 0.35, long: 1, heat: 0,
};
/** From one mood to another. */
export function between(a: Mood, b: Mood, k: number): Mood {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const o: Record<string, number | V3> = {};
  for (const [name, x] of Object.entries(a) as [keyof Mood, number | V3][]) {
    const y = b[name];
    o[name] = typeof x === 'number' ? x + ((y as number) - x) * k : mix3(x, y as V3, k);
  }
  o.sun = unit3(o.sun as V3);
  return o as unknown as Mood;
}

export interface Eye {
  eye: V3;
  aim: V3;
  /** How wide it looks, in degrees from top to bottom. */
  fov: number;
  roll: number;
}
/** What lies over the finished picture. */
export interface Veil {
  fade: number;
  flash: number;
  flashColour: V3;
}
export interface Solid {
  vao: WebGLVertexArrayObject;
  buffers: WebGLBuffer[];
  n: number;
  at: M4;
  visible: boolean;
  /** Is it worth showing in the water? */
  mirrored: boolean;
}
export interface Field {
  /** Its corner in the north-west, and how large it is. */
  x: number;
  z: number;
  w: number;
  d: number;
  /** Height at a place. */
  high(x: number, z: number): number;
  /** The colours of the land, painted from above. */
  paint: HTMLCanvasElement;
  /** How finely it is cut, and how rough it looks from close by. */
  cells?: number;
  grain?: number;
  /** How far the edges of the painting are torn, in metres, and how much rock shows on steep ground. */
  tear?: number;
  rock?: number;
}
interface Target {
  frame: WebGLFramebuffer;
  tex: WebGLTexture;
  depth: WebGLRenderbuffer | null;
  w: number;
  h: number;
}
type Program = { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> };

/** How many lines a picture has. More is finer, and slower. */
const LINES = { low: 230, medium: 310, high: 400 } as const;

/**
 * The camera of the great films. The game itself looks straight down on a flat world. For a film the same people, houses and
 * banners stand in a world with a horizon: the camera can fly, rise and turn, near things pass faster than far ones, the air
 * between them has a colour, and the sun throws shadows. It draws on a sheet of its own that lies over the game.
 */
export class Lens {
  readonly el = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly made = new Map<string, Program>();
  private readonly full: WebGLVertexArrayObject;
  private readonly noise: WebGLTexture;
  private skins: WebGLTexture | null = null;
  private colour: WebGLTexture | null = null;
  private shine: WebGLTexture | null = null;
  private texel: [number, number] = [1 / 2048, 1 / 2048];
  private targets: { main: Target; mirror: Target; soft: Target; soft2: Target; ray: Target } | null = null;
  private size = '';
  private land: { vao: WebGLVertexArrayObject; n: number; paint: WebGLTexture; high: WebGLTexture; cells: number; at: Field; buffers: WebGLBuffer[] } | null = null;
  private sea: { vao: WebGLVertexArrayObject; n: number; at: [number, number, number, number]; buffers: WebGLBuffer[] } | null = null;
  readonly solids: Solid[] = [];
  readonly crowds: Crowd[] = [];
  readonly puffs: Puffs[] = [];
  private readonly corner: WebGLBuffer;
  /** Materials with a lower number than this have holes in them. In all others a thin place shines. */
  cut = 8;
  mood: Mood = PLAIN_MOOD;
  readonly veil: Veil = { fade: 1, flash: 0, flashColour: [1, 1, 1] };
  /** Lights close by: where, how far they reach, and their colour. */
  readonly lamps: { at: V3; r: number; c: V3 }[] = [];
  /** How far pictures lean back, so that people do not vanish when one looks down on them. */
  lean = 0.3;
  /** Whoever comes nearer to the camera than this is not drawn, so that nobody fills the picture. */
  near = 0;
  wind: V3 = [1, 0, 0.2];
  water = { deep: rgb3(0x12304a), shallow: rgb3(0x2f7a8a), glass: 0.6, glint: [0.6, 0.5, 0.35] as V3 };
  /** Can this device show such a film at all? */
  static able(): boolean {
    return typeof WebGL2RenderingContext !== 'undefined';
  }

  constructor() {
    this.el.className = 'filmstage';
    const gl = this.el.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('This device cannot show the great films.');
    this.gl = gl;
    addEventListener('resize', () => (this.turned = true));
    this.full = gl.createVertexArray()!;
    this.corner = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    this.noise = this.texture(256, 256, gl.R8, gl.RED, gl.UNSIGNED_BYTE, clouds(), { repeat: true, soft: true, small: true });
  }

  // ---- What a film brings along ----

  private buffer(data: ArrayBufferView | number, live = false, kind: number = this.gl.ARRAY_BUFFER): WebGLBuffer {
    const { gl } = this;
    const b = gl.createBuffer()!;
    gl.bindBuffer(kind, b);
    if (typeof data === 'number') gl.bufferData(kind, data, gl.DYNAMIC_DRAW);
    else gl.bufferData(kind, data, live ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    return b;
  }
  private texture(w: number, h: number, inside: number, format: number, type: number, data: ArrayBufferView | null, o: { repeat?: boolean; soft?: boolean; small?: boolean } = {}): WebGLTexture {
    const { gl } = this;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, data);
    const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.soft ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.small ? (o.soft ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST) : o.soft ? gl.LINEAR : gl.NEAREST);
    if (o.small) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  /** The sheet with everybody on it. */
  pictures(sheet: Sheet): void {
    const { gl } = this;
    const { w, h, colour, shine } = sheet.finish(Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number));
    this.colour = this.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, colour, { small: true });
    // Smaller copies than an eighth would mix neighbours
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    this.shine = this.texture(w, h, gl.R8, gl.RED, gl.UNSIGNED_BYTE, shine, { small: true });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    this.texel = [1 / w, 1 / h];
  }
  /** The materials: square pictures of one size, that can be repeated. */
  materials(list: readonly Uint8ClampedArray[], size: number): void {
    const { gl } = this;
    this.skins = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.skins);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, list.length);
    for (const [i, px] of list.entries()) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px.buffer, px.byteOffset, px.length));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
  solid(clay: Clay, at: M4 = IDENTITY, mirrored = true): Solid {
    const { gl } = this;
    const { corners, index } = clay.finish();
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const a = this.buffer(corners);
    const S = ClayShape.STRIDE;
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.vertexAttribPointer(1, 2, gl.SHORT, false, S, 12);
    gl.vertexAttribPointer(2, 4, gl.BYTE, true, S, 16);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, S, 20);
    const b = this.buffer(index, false, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    const s: Solid = { vao, buffers: [a, b], n: index.length, at, visible: true, mirrored };
    this.solids.push(s);
    return s;
  }
  ground(f: Field): void {
    const { gl } = this;
    const n = f.cells ?? 160;
    const N = n + 1;
    const highs = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) highs[j * N + i] = f.high(f.x + (f.w * i) / n, f.z + (f.d * j) / n);
    const data = new Float32Array(N * N * 6);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const at = (j * N + i) * 6;
      const [x0, x1] = [Math.max(0, i - 1), Math.min(n, i + 1)];
      const [z0, z1] = [Math.max(0, j - 1), Math.min(n, j + 1)];
      const nx = (highs[j * N + x0]! - highs[j * N + x1]!) / (((x1 - x0) * f.w) / n);
      const nz = (highs[z0 * N + i]! - highs[z1 * N + i]!) / (((z1 - z0) * f.d) / n);
      const l = Math.hypot(nx, 1, nz);
      data.set([f.x + (f.w * i) / n, highs[j * N + i]!, f.z + (f.d * j) / n, nx / l, 1 / l, nz / l], at);
    }
    const index = new Uint32Array(n * n * 6);
    let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * N + i;
      index.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], k);
      k += 6;
    }
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const a = this.buffer(data);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const b = this.buffer(index, false, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    const high = this.texture(N, N, gl.R32F, gl.RED, gl.FLOAT, highs);
    const g = f.paint.getContext('2d')!.getImageData(0, 0, f.paint.width, f.paint.height);
    const paint = this.texture(g.width, g.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(g.data.buffer), { soft: true, small: true });
    this.land = { vao, n: index.length, paint, high, cells: N, at: f, buffers: [a, b] };
  }
  /** Water at height 0, from one corner to the other. */
  waters(x: number, z: number, w: number, d: number): void {
    const { gl } = this;
    const n = 24;
    const at: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]] as const) at.push((i + a) / n, (j + b) / n);
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const b = this.buffer(new Float32Array(at));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
    this.sea = { vao, n: at.length / 2, at: [x, z, w, d], buffers: [b] };
  }
  crowd(c: Crowd): Crowd {
    const { gl } = this;
    c.vao = gl.createVertexArray()!;
    gl.bindVertexArray(c.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    c.vbo = this.buffer(c.data.byteLength, true);
    for (const [i, at] of [0, 16, 32, 48, 64, 68].entries()) {
      gl.enableVertexAttribArray(i + 1);
      if (i === 4) gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, Crowd.STRIDE, at);
      else gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, Crowd.STRIDE, at);
      gl.vertexAttribDivisor(i + 1, 1);
    }
    gl.bindVertexArray(null);
    this.crowds.push(c);
    return c;
  }
  smoke(p: Puffs): Puffs {
    const { gl } = this;
    p.vao = gl.createVertexArray()!;
    gl.bindVertexArray(p.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    p.vbo = this.buffer(p.data.byteLength, true);
    for (const [i, at] of [0, 16, 32, 48, 64, 80, 84, 88].entries()) {
      gl.enableVertexAttribArray(i + 1);
      if (i === 5 || i === 6) gl.vertexAttribPointer(i + 1, 4, gl.UNSIGNED_BYTE, true, Puffs.STRIDE, at);
      else gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, Puffs.STRIDE, at);
      gl.vertexAttribDivisor(i + 1, 1);
    }
    gl.bindVertexArray(null);
    this.puffs.push(p);
    return p;
  }
  /** Height of the land, for whoever has to know it outside the graphics card. */
  high(x: number, z: number): number {
    return this.land?.at.high(x, z) ?? 0;
  }

  // ---- Drawing ----

  private program(name: string, code: { v: string; f: string }): Program {
    let q = this.made.get(name);
    if (q) return q;
    const { gl } = this;
    const p = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, code.v], [gl.FRAGMENT_SHADER, code.f]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`The film program "${name}" is broken: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`The film program "${name}" does not fit together: ${gl.getProgramInfoLog(p)}`);
    this.made.set(name, (q = { p, u: new Map() }));
    return q;
  }
  /** Everything is compiled before the film begins, so that no picture has to wait for it. */
  warm(): void {
    for (const [name, code] of [['solid', P.SOLID], ['land', P.LAND], ['water', P.WATER], ['crowd', P.CROWD], ['shadow', P.SHADOW], ['puff', P.PUFF], ['sky', P.SKY], ['shrink', P.SHRINK], ['blur', P.BLUR], ['rays', P.RAYS], ['print', P.PRINT]] as const) this.program(name, code);
  }
  private now: Program = null!;
  private use(name: string, code: { v: string; f: string }): void {
    this.now = this.program(name, code);
    this.gl.useProgram(this.now.p);
  }
  private at(name: string): WebGLUniformLocation | null {
    let l = this.now.u.get(name);
    if (l === undefined) this.now.u.set(name, (l = this.gl.getUniformLocation(this.now.p, name)));
    return l;
  }
  private f(name: string, ...v: number[]): void {
    const { gl } = this;
    const l = this.at(name);
    if (!l) return;
    if (v.length === 1) gl.uniform1f(l, v[0]!);
    else if (v.length === 2) gl.uniform2f(l, v[0]!, v[1]!);
    else if (v.length === 3) gl.uniform3f(l, v[0]!, v[1]!, v[2]!);
    else gl.uniform4f(l, v[0]!, v[1]!, v[2]!, v[3]!);
  }
  private m(name: string, v: M4): void {
    const l = this.at(name);
    if (l) this.gl.uniformMatrix4fv(l, false, v);
  }
  private tex(name: string, unit: number, t: WebGLTexture | null, kind: number = this.gl.TEXTURE_2D): void {
    const l = this.at(name);
    if (!l) return;
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(kind, t);
    this.gl.uniform1i(l, unit);
  }
  private target(w: number, h: number, depth: boolean, soft: boolean): Target {
    const { gl } = this;
    const tex = this.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, { soft });
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let d: WebGLRenderbuffer | null = null;
    if (depth) {
      d = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, d);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    }
    return { frame, tex, depth: d, w, h };
  }
  /** The picture has the size of the window, also after somebody has unfolded the phone. */
  private fit(): void {
    // Asking the page how large it is costs more than a thousand soldiers, so it is only asked when it may have changed
    if (!this.turned && this.fitted === settings.quality) return;
    this.turned = false;
    this.fitted = settings.quality;
    const dpr = Math.min(4, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.round(innerWidth * dpr));
    const h = Math.max(200, Math.round(innerHeight * dpr));
    const key = `${w}x${h}/${settings.quality}`;
    if (key === this.size) return;
    this.size = key;
    this.el.width = w;
    this.el.height = h;
    // On a tall screen the lines are counted across
    const k = Math.max(1, Math.round(Math.min(h, w * 0.62) / LINES[settings.quality]));
    const [W, H] = [Math.ceil(w / k), Math.ceil(h / k)];
    for (const t of Object.values(this.targets ?? {})) this.drop(t);
    const [qw, qh] = [Math.ceil(W / 4), Math.ceil(H / 4)];
    this.targets = { main: this.target(W, H, true, false), mirror: this.target(Math.ceil(W / 2), Math.ceil(H / 2), true, true), soft: this.target(qw, qh, false, true), soft2: this.target(qw, qh, false, true), ray: this.target(qw, qh, false, true) };
  }
  private turned = true;
  private fitted = '';
  private drop(t: Target): void {
    this.gl.deleteFramebuffer(t.frame);
    this.gl.deleteTexture(t.tex);
    if (t.depth) this.gl.deleteRenderbuffer(t.depth);
  }

  /** The same light and air for everything that is drawn. */
  private light(eye: V3, time: number): void {
    const m = this.mood;
    this.f('uEye', ...eye);
    this.f('uTime', time);
    this.f('uTime2', time);
    this.f('uSun', ...m.sun);
    this.f('uSunC', ...m.sunlight);
    this.f('uSky', ...m.sky);
    this.f('uEarth', ...m.earth);
    this.f('uFog', ...m.fog);
    this.f('uFogSun', ...m.haze);
    this.f('uThick', m.thick);
    this.f('uLow', m.low);
    this.f('uShade', m.shade);
    const l = this.at('uLamp[0]');
    if (l) {
      const [a, b] = [new Float32Array(24), new Float32Array(18)];
      for (const [i, q] of this.lamps.slice(0, 6).entries()) {
        a.set([...q.at, q.r], i * 4);
        b.set(q.c, i * 3);
      }
      this.gl.uniform4fv(l, a);
      this.gl.uniform3fv(this.at('uLampC[0]'), b);
    }
    const f = this.land?.at;
    this.f('uField', f?.x ?? 0, f?.z ?? 0, f?.w ?? 1, f?.d ?? 1);
    this.f('uHighN', this.land?.cells ?? 0);
  }

  /** For the tests: how many figures were drawn last. */
  drawn = 0;

  draw(e: Eye, time: number): void {
    const { gl } = this;
    if (gl.isContextLost()) return;
    this.fit();
    const T = this.targets!;
    const wide = this.el.width / this.el.height;
    const far = 6000;
    const lens = perspective((e.fov * Math.PI) / 180, wide, 0.25, far);
    const cam = lookAt(e.eye, e.aim, e.roll);
    // ---- Send what has changed
    for (const c of this.crowds) if (c.fresh && c.count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, c.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, c.data, 0, c.count * 24);
      c.fresh = false;
    }
    for (const p of this.puffs) if (p.high > p.low) {
      gl.bindBuffer(gl.ARRAY_BUFFER, p.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, p.low * Puffs.STRIDE, p.data, p.low * 32, (p.high - p.low) * 32);
      p.low = p.high = 0;
    }
    // ---- What the water shows
    const mirrors = this.sea && settings.quality !== 'low';
    if (mirrors) this.world(T.mirror, times(times(lens, cam.view), new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), e, cam, time, true);
    this.world(T.main, times(lens, cam.view), e, cam, time, false);

    // ---- Glow, soft edges and rays, from a small copy
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.full);
    this.pass(T.soft, 'shrink', P.SHRINK, T.main.tex, () => this.f('uPx', 1 / T.main.w, 1 / T.main.h));
    this.pass(T.soft2, 'blur', P.BLUR, T.soft.tex, () => this.f('uPx', 1 / T.soft.w, 0));
    this.pass(T.soft, 'blur', P.BLUR, T.soft2.tex, () => this.f('uPx', 0, 1 / T.soft.h));
    // Where the sun stands in the picture
    const back = times(lens, cam.view);
    const s = this.mood.sun;
    const [sx, sy, sw] = [back[0]! * s[0] + back[4]! * s[1] + back[8]! * s[2], back[1]! * s[0] + back[5]! * s[1] + back[9]! * s[2], back[3]! * s[0] + back[7]! * s[1] + back[11]! * s[2]];
    const seen = sw > 0 ? Math.max(0, 1 - Math.max(0, Math.hypot(sx / sw, sy / sw) - 1) * 0.8) : 0;
    this.pass(T.ray, 'rays', P.RAYS, T.soft.tex, () => {
      this.f('uFrom', sw > 0 ? (sx / sw) * 0.5 + 0.5 : 0.5, sw > 0 ? (sy / sw) * 0.5 + 0.5 : 2);
      this.f('uK', this.mood.rays * seen);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.el.width, this.el.height);
    this.use('print', P.PRINT);
    this.tex('uTex', 0, T.main.tex);
    this.tex('uSoft', 1, T.soft.tex);
    this.tex('uRay', 2, T.ray.tex);
    const m = this.mood;
    this.f('uBloom', settings.quality === 'low' ? m.bloom * 0.6 : m.bloom);
    this.f('uBlur', m.blur);
    this.f('uVig', m.edge);
    this.f('uTint', ...m.tint);
    this.f('uLift', ...m.lift);
    this.f('uContrast', m.contrast);
    this.f('uColour', m.colour);
    this.f('uFlashC', ...this.veil.flashColour);
    this.f('uFlash', this.veil.flash);
    this.f('uFade', this.veil.fade);
    this.f('uTime', time % 10);
    this.f('uHeat', m.heat, 0.45);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
  private pass(to: Target, name: string, code: { v: string; f: string }, from: WebGLTexture, more: () => void): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, to.w, to.h);
    this.use(name, code);
    this.tex('uTex', 0, from);
    more();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private world(to: Target, vp: M4, e: Eye, cam: ReturnType<typeof lookAt>, time: number, mirror: boolean): void {
    const { gl } = this;
    const m = this.mood;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, to.w, to.h);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clearColor(m.rim[0], m.rim[1], m.rim[2], 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const clip = mirror ? 1 : 0;
    // ---- The sky
    gl.depthMask(false);
    gl.bindVertexArray(this.full);
    this.use('sky', P.SKY);
    const still = new Float32Array(cam.view);
    still[12] = still[13] = still[14] = 0;
    const wide = this.el.width / this.el.height;
    this.m('uBack', invert(times(perspective((e.fov * Math.PI) / 180, wide, 0.25, 6000), still)));
    this.f('uTop', ...m.top);
    this.f('uMid', ...m.mid);
    this.f('uRim', ...m.rim);
    this.f('uSun', ...m.sun);
    this.f('uSunC', ...m.sunlight);
    this.f('uDisc', m.disc);
    this.f('uStars', m.stars);
    this.f('uCover', m.cover);
    this.f('uLit', ...m.lit);
    this.f('uDull', ...m.dull);
    this.f('uGlow', m.glow);
    this.f('uTear', ...m.tear);
    this.f('uTime', time);
    this.f('uFlip', clip);
    this.tex('uNoise', 0, this.noise);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    // ---- Land and walls. In the mirror everything is turned over, so its other side is the front
    gl.enable(gl.CULL_FACE);
    gl.cullFace(mirror ? gl.FRONT : gl.BACK);
    if (this.land) {
      this.use('land', P.LAND);
      this.light(e.eye, time);
      this.m('uVP', vp);
      this.f('uClip', clip);
      this.f('uGrain', this.land.at.grain ?? 1);
      this.f('uTear', this.land.at.tear ?? 7);
      this.f('uRock', this.land.at.rock ?? 0.8);
      this.tex('uPaint', 0, this.land.paint);
      this.tex('uNoise', 1, this.noise);
      gl.bindVertexArray(this.land.vao);
      gl.drawElements(gl.TRIANGLES, this.land.n, gl.UNSIGNED_INT, 0);
    }
    if (this.solids.length) {
      this.use('solid', P.SOLID);
      this.light(e.eye, time);
      this.m('uVP', vp);
      this.f('uClip', clip);
      this.f('uCut', this.cut - 0.5);
      this.tex('uSkin', 0, this.skins, gl.TEXTURE_2D_ARRAY);
      this.tex('uNoise', 1, this.noise);
      // Sails and columns are seen from both sides
      gl.disable(gl.CULL_FACE);
      for (const s of this.solids) {
        if (!s.visible || (mirror && !s.mirrored)) continue;
        this.m('uModel', s.at);
        gl.bindVertexArray(s.vao);
        gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_INT, 0);
      }
    }
    gl.disable(gl.CULL_FACE);
    // ---- Water, with what it shows
    if (this.sea && !mirror) {
      this.use('water', P.WATER);
      this.light(e.eye, time);
      this.m('uVP', vp);
      this.f('uSea', ...this.sea.at);
      this.f('uSize', to.w, to.h);
      this.f('uDeep', ...this.water.deep);
      this.f('uShallow', ...this.water.shallow);
      this.f('uGlass', settings.quality === 'low' ? 0 : this.water.glass);
      this.f('uGlint', ...this.water.glint);
      this.tex('uNoise', 0, this.noise);
      this.tex('uMirror', 1, this.targets!.mirror.tex);
      this.tex('uHigh', 2, this.land?.high ?? this.noise);
      gl.bindVertexArray(this.sea.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.sea.n);
    }
    // ---- People, houses, trees and flags
    this.drawn = 0;
    if (!mirror && m.shadow > 0 && settings.quality !== 'low') {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      this.use('shadow', P.SHADOW);
      this.light(e.eye, time);
      this.crowdLight(vp, cam);
      this.f('uLong', m.long);
      this.f('uDark', m.shadow);
      for (const c of this.crowds) if (c.visible && c.count && !c.flat) {
        this.f('uEdge', c.edges?.[0] ?? -1e6, c.edges?.[1] ?? 1e6, c.edges || c.flood !== null ? 1 : 0, c.flood ?? 1e6);
        this.f('uShift', c.shift[0], c.shift[1]);
        gl.bindVertexArray(c.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.count);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    if (this.crowds.length) {
      this.use('crowd', P.CROWD);
      this.light(e.eye, time);
      this.crowdLight(vp, cam);
      this.f('uClip', clip);
      this.f('uRimK', m.rim2);
      this.f('uTexel', ...this.texel);
      this.f('uNear', this.near);
      this.tex('uShine', 1, this.shine);
      for (const c of this.crowds) if (c.visible && c.count) {
        this.f('uEdge', c.edges?.[0] ?? -1e6, c.edges?.[1] ?? 1e6, c.edges || c.flood !== null ? 1 : 0, c.flood ?? 1e6);
        this.f('uShift', c.shift[0], c.shift[1]);
        gl.bindVertexArray(c.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.count);
        this.drawn += c.count;
      }
    }
    // ---- Fire and smoke
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (this.puffs.length) {
      this.use('puff', P.PUFF);
      this.light(e.eye, time);
      this.crowdLight(vp, cam);
      this.f('uClip', clip);
      this.f('uWind', ...this.wind);
      for (const p of this.puffs) if (p.visible && p.count) {
        gl.bindVertexArray(p.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.count);
      }
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
  private crowdLight(vp: M4, cam: ReturnType<typeof lookAt>): void {
    this.m('uVP', vp);
    this.f('uRight', ...cam.right);
    this.f('uUp', ...cam.up);
    this.f('uLean', this.lean);
    this.f('uOnLand', this.land ? 1 : 0);
    this.tex('uSheet', 0, this.colour);
    this.tex('uHigh', 2, this.land?.high ?? this.noise);
  }

  /** The film is over: everything it brought along goes. The camera itself stays for the next one. */
  clear(): void {
    const { gl } = this;
    for (const s of this.solids) {
      gl.deleteVertexArray(s.vao);
      for (const b of s.buffers) gl.deleteBuffer(b);
    }
    for (const c of [...this.crowds, ...this.puffs]) {
      gl.deleteVertexArray(c.vao);
      gl.deleteBuffer(c.vbo);
      c.vao = c.vbo = null;
    }
    this.solids.length = this.crowds.length = this.puffs.length = this.lamps.length = 0;
    for (const t of [this.skins, this.colour, this.shine, this.land?.paint, this.land?.high]) if (t) gl.deleteTexture(t);
    for (const q of [this.land, this.sea]) if (q) {
      gl.deleteVertexArray(q.vao);
      for (const b of q.buffers) gl.deleteBuffer(b);
    }
    this.skins = this.colour = this.shine = null;
    this.land = this.sea = null;
    for (const t of Object.values(this.targets ?? {})) this.drop(t);
    this.targets = null;
    this.size = '';
    this.turned = true;
    Object.assign(this.veil, { fade: 1, flash: 0 });
    this.mood = PLAIN_MOOD;
    this.lean = 0.3;
    this.near = 0;
    this.el.width = this.el.height = 4;
  }
}

/** Soft clouds on a square that can be laid side by side without a seam. */
function clouds(): Uint8Array {
  const n = 256;
  const o = new Uint8Array(n * n);
  const seed = new Float32Array(64 * 64).map(() => Math.random());
  let s = 12345;
  for (let i = 0; i < seed.length; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    seed[i] = ((s >>> 8) & 0xffff) / 65535;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let [v, a, all] = [0, 0.5, 0];
    for (let k = 0; k < 4; k++) {
      const f = 8 << k;
      const [u, w] = [(x / n) * f, (y / n) * f];
      const [i, j] = [Math.floor(u), Math.floor(w)];
      const [p, q] = [u - i, w - j];
      const [e, g] = [p * p * (3 - 2 * p), q * q * (3 - 2 * q)];
      const at = (a1: number, b1: number): number => seed[(((b1 % f) + k * 13) % 64) * 64 + (((a1 % f) + k * 29) % 64)]!;
      v += ((at(i, j) * (1 - e) + at(i + 1, j) * e) * (1 - g) + (at(i, j + 1) * (1 - e) + at(i + 1, j + 1) * e) * g) * a;
      all += a;
      a *= 0.5;
    }
    o[y * n + x] = Math.max(0, Math.min(255, (v / all) * 255));
  }
  return o;
}
