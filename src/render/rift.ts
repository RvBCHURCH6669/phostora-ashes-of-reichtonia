import { Container, Mesh, MeshGeometry, Shader } from 'pixi.js';
import type { Stage } from './stage';

const saw = (x: number): number => Math.abs(x - Math.floor(x) - 0.5) * 4 - 1;
/** How far the middle of the tear lies above or below its height at one place. The shader has the same sum. */
export const riftLine = (x: number, t: number): number =>
  4.5 * Math.sin(x * 0.015 + t * 0.17) + 2.5 * Math.sin(x * 0.043 - t * 0.23 + 1.3) + 2.5 * saw(x * 0.0231 + 0.2) + 1.6 * saw(x * 0.057 + 0.7);

const vertex = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((m * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

const fragment = `
precision highp float;
in vec2 vUV;
out vec4 finalColor;
uniform float uTime;
uniform vec2 uSize;
uniform vec2 uFrom;
uniform float uRift;
uniform float uHorizon;
uniform float uFlash;
uniform float uFine;
uniform float uOnly;

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1130));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 57.0);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float smoke(vec2 p) {
  float v = noise(p) * 0.52 + noise(p * 2.03 + 7.1) * 0.27;
  if (uFine > 0.5) v += noise(p * 4.1 + 3.7) * 0.14 + noise(p * 8.3 + 1.9) * 0.07;
  else v = v / 0.79;
  return v;
}
// Distance to the nearest line between broken plates of sky
float shatter(vec2 p) {
  vec2 c = floor(p);
  float a = 9.0;
  float b = 9.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 q = c + vec2(float(i), float(j));
      float d = length(q + vec2(hash(q), hash(q + 41.7)) - p);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
  }
  return b - a;
}
float saw(float x) { return abs(fract(x) - 0.5) * 4.0 - 1.0; }
float grain(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  float a = mod(q.x + q.y * 2.0, 4.0) * 4.0 + mod(q.y + floor(q.x * 0.5) * 2.0, 4.0);
  return (a + 0.5) / 16.0 - 0.5;
}

void main() {
  vec2 s = floor(vUV * uSize);
  vec2 p = s + uFrom;
  float t = uTime;
  float g = grain(p);

  // The tear across the whole sky, never still
  float mid = uRift + 4.5 * sin(p.x * 0.015 + t * 0.17) + 2.5 * sin(p.x * 0.043 - t * 0.23 + 1.3) + 2.5 * saw(p.x * 0.0231 + 0.2) + 1.6 * saw(p.x * 0.057 + 0.7);
  float beat = pow(0.5 + 0.5 * sin(p.x * 0.013 - t * 1.6), 6.0);
  float off = s.y - mid;
  // Torn edges: big teeth and small splinters, different above and below
  float rim = off > 0.0 ? 11.0 : 47.0;
  float wide = max(3.2, 8.4 + 2.8 * sin(p.x * 0.027 + t * 0.4) + 1.8 * sin(p.x * 0.071 - t * 0.7)) * (1.0 + beat * 0.3 + uFlash * 0.35);
  wide += (abs(fract(p.x * 0.043 + noise(vec2(p.x * 0.03, rim))) - 0.5) - 0.25) * 11.0 + (noise(vec2(p.x * 0.3, rim)) - 0.5) * 4.0;
  wide = max(wide, 1.6);
  float away = abs(off) - wide;

  // Fire boiling inside it
  float boil = noise(vec2(p.x * 0.055 + t * 0.5, off * 0.15 - t * 1.5)) * 0.6 + noise(vec2(p.x * 0.13 - t * 0.7, off * 0.3 - t * 2.4)) * 0.4;
  float heat = (1.0 - abs(off) / wide) * 0.62 + (boil - 0.4) * 1.25 + beat * 0.12 + g * 0.1;

  // Thin cracks running out from it, with fire creeping along them
  float reach = 1.0 - away / (20.0 + 34.0 * noise(vec2(p.x * 0.03, 4.0)));
  float creep = 0.5 + 0.5 * sin(away * 0.24 - t * 3.0 + p.x * 0.05);
  float crack = 0.0;
  if (away > 0.0 && reach > 0.0) crack = step(shatter(vec2(p.x * 0.036, s.y * 0.05)), 0.085 * reach + 0.012) * (0.35 + creep * 0.65);

  vec3 hell = heat > 0.86 ? vec3(1.0, 0.95, 0.72) : heat > 0.64 ? vec3(1.0, 0.72, 0.27) : heat > 0.42 ? vec3(0.98, 0.42, 0.13) : heat > 0.2 ? vec3(0.78, 0.15, 0.12) : vec3(0.4, 0.04, 0.13);
  float halo = exp(-max(away, 0.0) / (off > 0.0 ? 30.0 : 16.0));
  float rays = off > 0.0 ? smoothstep(0.42, 0.8, noise(vec2((p.x - off * 0.35) * 0.05, t * 0.22))) * exp(-off / 85.0) : 0.0;
  float light = (halo * 0.85 + rays * 0.5) * (0.82 + 0.18 * sin(t * 2.1 + p.x * 0.01) + beat * 0.3 + uFlash * 0.6);

  if (uOnly > 0.5) {
    vec3 c = away < 0.0 ? hell * hell * 0.5 : vec3(1.0, 0.36, 0.16) * crack * 0.5 + vec3(0.42, 0.06, 0.11) * light * 0.5;
    finalColor = vec4(c, 1.0);
    return;
  }

  // Smoke rolling under it, lit from above by the tear and from below by the city
  vec2 q = vec2(p.x * 0.011 + t * 0.055, s.y * 0.026 - t * 0.012);
  float curl = noise(q * 1.7 + vec2(t * 0.04, 2.0));
  float cloud = smoke(q + curl * 0.7);
  float v = clamp(s.y / uHorizon + (cloud - 0.5) * 0.4 + g * 0.05, 0.0, 1.0);
  vec3 a = vec3(0.05, 0.02, 0.09);
  vec3 b = vec3(0.165, 0.05, 0.17);
  vec3 c = vec3(0.38, 0.085, 0.19);
  vec3 d = vec3(0.72, 0.22, 0.12);
  vec3 e = vec3(0.95, 0.55, 0.2);
  vec3 sky = v < 0.4 ? mix(a, b, floor(v / 0.4 * 5.0) / 5.0) : v < 0.65 ? mix(b, c, floor((v - 0.4) / 0.25 * 5.0) / 5.0) : v < 0.86 ? mix(c, d, floor((v - 0.65) / 0.21 * 5.0) / 5.0) : mix(d, e, floor((v - 0.86) / 0.14 * 4.0) / 4.0);
  float thick = clamp((cloud - 0.53) * 5.5, 0.0, 0.8);
  sky = mix(sky, vec3(0.075, 0.03, 0.09), floor(thick * 6.0 + g + 0.5) / 6.0);
  float lit = floor(clamp(light * (0.75 + (cloud - 0.45) * 1.5), 0.0, 1.0) * 7.0 + g + 0.5) / 7.0;
  sky = mix(sky, mix(vec3(0.75, 0.09, 0.27), vec3(1.0, 0.4, 0.2), lit), lit * 0.8);

  // The sky is charred where it has split
  if (away >= 0.0 && away < 2.6 + 2.0 * noise(vec2(p.x * 0.2, rim))) sky = mix(vec3(0.07, 0.015, 0.06), vec3(0.62, 0.06, 0.18), step(0.5, away) * 0.45);
  if (crack > 0.0) sky = mix(sky, creep > 0.7 ? vec3(1.0, 0.66, 0.3) : vec3(0.92, 0.22, 0.2), 0.55 + crack * 0.45);
  finalColor = vec4(away < 0.0 ? hell : sky, 1.0);
}`;

interface Numbers {
  uTime: number;
  uSize: Float32Array;
  uFrom: Float32Array;
  uRift: number;
  uHorizon: number;
  uFlash: number;
  uFine: number;
}
const make = (only: number): Shader =>
  Shader.from({
    gl: { vertex, fragment },
    resources: {
      rift: {
        uTime: { value: 0, type: 'f32' },
        uSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
        uFrom: { value: new Float32Array(2), type: 'vec2<f32>' },
        uRift: { value: 0, type: 'f32' },
        uHorizon: { value: 1, type: 'f32' },
        uFlash: { value: 0, type: 'f32' },
        uFine: { value: 1, type: 'f32' },
        uOnly: { value: only, type: 'f32' },
      },
    },
  });

let kit: { shape: MeshGeometry; shaders: [Shader, Shader] } | null = null;

/** The whole sky, drawn by the graphics chip: rolling smoke and a burning tear from one side to the other. */
export class Rift {
  /** Height of the tear below the top of the screen, in art pixels. */
  y = 0;
  /** What the left edge of the screen is called in the tear's own measure. */
  from = 0;
  flash = 0;
  private readonly meshes: Mesh<MeshGeometry, Shader>[] = [];

  constructor(private readonly stage: Stage, behind: Container) {
    kit ??= {
      shape: new MeshGeometry({ positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) }),
      shaders: [make(0), make(1)],
    };
    [behind, stage.glow].forEach((layer, i) => {
      const m = new Mesh({ geometry: kit!.shape, shader: kit!.shaders[i]! });
      m.zIndex = 0;
      layer.addChild(m);
      this.meshes.push(m);
    });
  }

  draw(time: number, horizon: number, fine: boolean): void {
    const { cam, viewW, viewH } = this.stage;
    this.y = viewH < 300 ? 17 : viewH * 0.105;
    this.from = cam.x * 0.4;
    for (const m of this.meshes) {
      m.position.set(Math.floor(cam.x - viewW / 2) - 1, Math.floor(cam.y - viewH / 2) - 1);
      m.scale.set(viewW + 2, viewH + 2);
      const u = m.shader!.resources.rift.uniforms as Numbers;
      u.uTime = time;
      u.uSize[0] = viewW + 2;
      u.uSize[1] = viewH + 2;
      u.uFrom[0] = Math.round(this.from);
      u.uRift = this.y;
      u.uHorizon = horizon;
      u.uFlash = this.flash;
      u.uFine = fine ? 1 : 0;
    }
  }
}
