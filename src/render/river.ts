import { BufferImageSource, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js';

const VERTEX = `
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

// Everything is worked out for whole pixels of the picture, so the water is made of the same pixels as the rest.
const FRAGMENT = `
precision highp float;
in vec2 vUV;
uniform sampler2D uTexture;
uniform float uTime;
uniform vec2 uSize;
uniform vec2 uFrom;
uniform vec2 uFlow;
uniform float uSun;
uniform float uNight;
uniform vec3 uGleam;
uniform float uWind;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 1.7); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 px = floor(vUV * uSize) + 0.5;
  vec4 here = texture(uTexture, px / uSize);
  if (here.a < 0.12) discard;
  float depth = clamp((here.a - 0.235) / 0.765, 0.0, 1.0);
  vec2 w = px + uFrom;
  // Whatever is reflected or lies on the bottom trembles, more where it is deep
  float shake = sin(w.y * 0.42 + uTime * 2.1 + sin(w.x * 0.06 + uTime * 0.6) * 1.7) * (0.8 + depth * 2.0);
  vec4 seen = texture(uTexture, (px + vec2(floor(shake + 0.5), 0.0)) / uSize);
  vec3 c = seen.a < 0.12 ? here.rgb : seen.rgb;
  // Two layers of ripples that run with the water, and a third that the wind pushes
  vec2 run = uFlow * uTime;
  float a = noise(w * vec2(0.085, 0.16) - run * vec2(1.0, 1.5));
  float b = noise(w * vec2(0.19, 0.31) - run * vec2(1.7, 2.4) + 11.0);
  float d = noise(w * vec2(0.11, 0.42) + vec2(-uTime * uWind * 1.6, uTime * 0.2));
  float r = a * 0.5 + b * 0.32 + d * 0.18;
  float crest = smoothstep(0.55, 0.6, r) - smoothstep(0.63, 0.7, r);
  float trough = smoothstep(0.42, 0.34, r);
  c += crest * (0.07 + 0.1 * uSun) * (0.6 + depth) * vec3(0.9, 1.0, 1.05);
  c *= 1.0 - trough * 0.16 * depth;
  // The sky lies on it
  c = mix(c, uGleam, 0.1 + 0.1 * a);
  // Foam where it meets the bank and the stones
  float near = min(min(texture(uTexture, (px + vec2(3.0, 0.0)) / uSize).a, texture(uTexture, (px - vec2(3.0, 0.0)) / uSize).a), min(texture(uTexture, (px + vec2(0.0, 2.0)) / uSize).a, texture(uTexture, (px - vec2(0.0, 2.0)) / uSize).a));
  float bank = step(near, 0.12);
  float foam = bank * step(0.44, noise(w * vec2(0.34, 0.42) - run * 2.0));
  // One thin line of it comes back from the bank again and again
  float wash = fract(depth * 5.0 - uTime * 0.22 + a * 1.4);
  foam = max(foam, step(depth, 0.34) * step(0.93, wash) * step(0.5, b) * 0.7);
  c = mix(c, vec3(0.9, 0.96, 0.98), foam * 0.62);
  // Sparks of the sun, and at night the stars
  vec2 cell = floor(w / vec2(3.0, 2.0));
  float spark = step(0.988, hash(cell + floor(uTime * 2.4 + hash(cell) * 9.0) * 3.7)) * step(0.52, r);
  c += spark * (uSun * 0.75 + uNight * 0.45) * vec3(1.0, 0.98, 0.9);
  finalColor = vec4(c, 1.0);
}`;

const state = new UniformGroup({ uTime: { value: 0, type: 'f32' }, uSun: { value: 1, type: 'f32' }, uNight: { value: 0, type: 'f32' }, uGleam: { value: new Float32Array([0.6, 0.75, 0.9]), type: 'vec3<f32>' }, uWind: { value: 0.4, type: 'f32' } });
/** The clock and the light, the same for all water. */
export function flow(time: number, sun: number, night: number, gleam: readonly [number, number, number], wind: number): void {
  const u = state.uniforms;
  u.uTime = time % 3600;
  u.uSun = sun;
  u.uNight = night;
  u.uWind = wind;
  (u.uGleam as Float32Array).set(gleam);
  state.update();
}

/** A piece of running water. `wet` holds its colours, and in the fourth number how deep it is. */
export function river(wet: Uint8Array, w: number, h: number, scale: number, from: { x: number; y: number }, way: { x: number; y: number }): { mesh: Mesh<MeshGeometry, Shader>; water: BufferImageSource } {
  const source = new BufferImageSource({ resource: wet, width: w, height: h, format: 'rgba8unorm', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });
  const own = new UniformGroup({ uSize: { value: new Float32Array([w, h]), type: 'vec2<f32>' }, uFrom: { value: new Float32Array([from.x / scale, from.y / scale]), type: 'vec2<f32>' }, uFlow: { value: new Float32Array([way.x, way.y]), type: 'vec2<f32>' } });
  const shader = Shader.from({ gl: { vertex: VERTEX, fragment: FRAGMENT }, resources: { uTexture: source, uSampler: source.style, own, state } });
  const [W, H] = [w * scale, h * scale];
  const geometry = new MeshGeometry({ positions: new Float32Array([0, 0, W, 0, W, H, 0, H]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
  const mesh = new Mesh({ geometry, shader });
  mesh.position.set(from.x, from.y);
  return { mesh, water: source };
}
