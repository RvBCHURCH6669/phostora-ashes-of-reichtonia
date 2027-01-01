import { Filter, GlProgram } from 'pixi.js';
import data from '../../data/moods.json';

/** The colours of a place, as numbers that can be mixed. */
export interface Mood {
  tint: number[];
  shadow: number[];
  haze: number[];
  /** deep, thick, sat, warm */
  power: number[];
  /** contrast, and how dark the corners get */
  frame: number[];
}
interface Written {
  tint: number[];
  shadow: string;
  deep: number;
  haze: string;
  thick: number;
  sat: number;
  warm: number;
  hard: number;
  edge: number;
}
const colour = (s: string): number[] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const read = (m: Written): Mood => ({ tint: m.tint, shadow: colour(m.shadow), haze: colour(m.haze), power: [m.deep, m.thick, m.sat, m.warm], frame: [m.hard, m.edge] });
const MOODS = Object.fromEntries(Object.entries(data.moods as Record<string, Written>).map(([k, m]) => [k, read(m)]));
export const plain: Mood = MOODS.plain!;
const between = (a: Mood, b: Mood, k: number): Mood => {
  const go = (x: number[], y: number[]): number[] => x.map((v, i) => v + (y[i]! - v) * k);
  return { tint: go(a.tint, b.tint), shadow: go(a.shadow, b.shadow), haze: go(a.haze, b.haze), power: go(a.power, b.power), frame: go(a.frame, b.frame) };
};

/** The mood of a place at an hour. `dark` is 0 by day and 1 in the night; `day` is null where no sun moves. */
export function moodOf(area: string, open: boolean, dark: number, day: number | null): Mood {
  const names = (open ? ((data.open as Record<string, string[]>)[area] ?? data.open.default) : (data.areas as Record<string, string[]>)[area]) ?? ['plain'];
  const own = MOODS[names[0]!] ?? plain;
  let m = names[1] ? between(own, MOODS[names[1]] ?? own, dark) : own;
  const [from, full, until] = data.hours.dawn as [number, number, number];
  if (day !== null && names[1] && day > from && day < until) m = between(m, MOODS.dawn!, (day < full ? (day - from) / (full - from) : (until - day) / (until - full)) * 0.8);
  return m;
}

/** How hard it rains here, from 0 to 1. */
export const rainOf = (area: string, open: boolean): number => (open ? 0 : Number((data.rain as Record<string, string | number>)[area] ?? 0));

const vertex = `
in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vSpot;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main(void) {
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0;
  p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vSpot = aPosition;
}`;
const fragment = `
in vec2 vTextureCoord;
in vec2 vSpot;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputClamp;
uniform vec3 uTint;
uniform vec3 uShadow;
uniform vec3 uHaze;
uniform vec4 uPower;
uniform vec2 uFrame;
uniform vec2 uSpan;
void main(void) {
  vec3 c = texture(uTexture, vTextureCoord).rgb;
  float light = dot(c, vec3(0.3, 0.59, 0.11));
  // Fire, blood and skin keep their colour. Everything else gives most of it up
  float warm = smoothstep(0.1, 0.42, c.r - max(c.g * 0.96, c.b));
  vec3 g = mix(vec3(light), c, mix(uPower.z, uPower.w, warm)) * uTint;
  g += uShadow * uPower.x * (1.0 - smoothstep(0.0, 0.42, light));
  g = mix(g, uHaze, uPower.y * (1.0 - warm * 0.7) * (1.0 - smoothstep(0.35, 0.9, light) * 0.6));
  g = (g - 0.42) * uFrame.x + 0.42;
  // The corners sink into the dark
  vec2 q = (vSpot / uSpan - 0.5) * vec2(1.16, 1.05);
  g *= 1.0 - uFrame.y * smoothstep(0.3, 0.86, length(q));
  finalColor = vec4(max(g, 0.0), 1.0);
}`;

/** Gives the finished picture the colours of its place. It works on the small picture, before it is blown up, so it costs next to nothing. */
export class Grade {
  readonly filter: Filter;
  private now: Mood = plain;
  private fresh = true;
  constructor() {
    this.filter = new Filter({
      glProgram: GlProgram.from({ vertex, fragment, name: 'grade' }),
      resources: {
        mood: {
          uTint: { value: new Float32Array(plain.tint), type: 'vec3<f32>' },
          uShadow: { value: new Float32Array(plain.shadow), type: 'vec3<f32>' },
          uHaze: { value: new Float32Array(plain.haze), type: 'vec3<f32>' },
          uPower: { value: new Float32Array(plain.power), type: 'vec4<f32>' },
          uFrame: { value: new Float32Array(plain.frame), type: 'vec2<f32>' },
          uSpan: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
        },
      },
    });
  }
  get mood(): Mood {
    return this.now;
  }
  /** At once, for a new place. */
  reset(): void {
    this.fresh = true;
  }
  aim(m: Mood, dt: number): void {
    this.now = this.fresh ? m : between(this.now, m, 1 - Math.exp(-dt / (data.seconds / 3)));
    this.fresh = false;
  }
  /** `span`: how much of the texture the picture fills. */
  apply(span: [number, number]): void {
    const u = (this.filter.resources as { mood: { uniforms: Record<string, Float32Array> } }).mood.uniforms;
    u.uTint!.set(this.now.tint);
    u.uShadow!.set(this.now.shadow);
    u.uHaze!.set(this.now.haze);
    u.uPower!.set(this.now.power);
    u.uFrame!.set(this.now.frame);
    u.uSpan!.set(span);
  }
}
