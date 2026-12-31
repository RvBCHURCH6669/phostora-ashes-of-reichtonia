/** Places in a film are in metres: x to the east, y up, z to the south, the same way round as on the maps. */
export type V3 = readonly [number, number, number];
export type M4 = Float32Array;

export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit3 = (a: V3): V3 => mul3(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
export const mix3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const clamp = (v: number, low = 0, high = 1): number => (v < low ? low : v > high ? high : v);
/** Slow at both ends. */
export const smooth = (k: number): number => {
  const c = clamp(k);
  return c * c * (3 - 2 * c);
};
/** 0 before `from`, 1 after `to`, and soft in between. */
export const ramp = (t: number, from: number, to: number): number => smooth((t - from) / (to - from));

export const IDENTITY: M4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
/** a after b. */
export function times(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!;
  return o;
}
export function perspective(fov: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
/** Where the camera is, and which way right, up and back are for it. */
export function lookAt(eye: V3, aim: V3, roll = 0): { view: M4; right: V3; up: V3; back: V3 } {
  const back = unit3(sub3(eye, aim));
  let right = unit3(cross([0, 1, 0], back));
  let up = cross(back, right);
  if (roll) {
    const [c, s] = [Math.cos(roll), Math.sin(roll)];
    [right, up] = [add3(mul3(right, c), mul3(up, s)), add3(mul3(up, c), mul3(right, -s))];
  }
  return { right, up, back, view: new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot3(right, eye), -dot3(up, eye), -dot3(back, eye), 1]) };
}
/** Turns a thing around the upright axis, tips it, and puts it somewhere. */
export function stand(x: number, y: number, z: number, turn = 0, tip = 0, lean = 0, size = 1): M4 {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [ct, st] = [Math.cos(tip), Math.sin(tip)];
  const [cl, sl] = [Math.cos(lean), Math.sin(lean)];
  const yaw = new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  const pitch = new Float32Array([1, 0, 0, 0, 0, ct, st, 0, 0, -st, ct, 0, 0, 0, 0, 1]);
  const roll = new Float32Array([cl, sl, 0, 0, -sl, cl, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const m = times(times(yaw, pitch), roll);
  for (let i = 0; i < 12; i++) m[i]! *= size;
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}
export const apply = (m: M4, p: V3): V3 => [m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!, m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!, m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!];
/** The other way round. Good for any camera. */
export function invert(m: M4): M4 {
  const o = new Float32Array(16);
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m as unknown as number[];
  const [b0, b1, b2, b3, b4, b5] = [a! * f! - b! * e!, a! * g! - c! * e!, a! * h! - d! * e!, b! * g! - c! * f!, b! * h! - d! * f!, c! * h! - d! * g!];
  const [b6, b7, b8, b9, b10, b11] = [i! * p! - j! * n!, i! * q! - k! * n!, i! * r! - l! * n!, j! * q! - k! * p!, j! * r! - l! * p!, k! * r! - l! * q!];
  const det = 1 / (b0 * b11 - b1 * b10 + b2 * b9 + b3 * b8 - b4 * b7 + b5 * b6);
  o.set([(f! * b11 - g! * b10 + h! * b9) * det, (c! * b10 - b! * b11 - d! * b9) * det, (p! * b5 - q! * b4 + r! * b3) * det, (k! * b4 - j! * b5 - l! * b3) * det, (g! * b8 - e! * b11 - h! * b7) * det, (a! * b11 - c! * b8 + d! * b7) * det, (q! * b2 - n! * b5 - r! * b1) * det, (i! * b5 - k! * b2 + l! * b1) * det, (e! * b10 - f! * b8 + h! * b6) * det, (b! * b8 - a! * b10 - d! * b6) * det, (n! * b4 - p! * b2 + r! * b0) * det, (j! * b2 - i! * b4 - l! * b0) * det, (f! * b7 - e! * b9 - g! * b6) * det, (a! * b9 - b! * b7 + c! * b6) * det, (p! * b1 - n! * b3 - q! * b0) * det, (i! * b3 - j! * b1 + k! * b0) * det]);
  return o;
}
/** A colour such as 0xff8800 as three shares from 0 to 1. */
export const rgb3 = (c: number): V3 => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
/** A colour and how much of it one sees, packed into one number for the graphics card. */
export const paint4 = (c: number, a = 1): number => (((c >> 16) & 255) | (((c >> 8) & 255) << 8) | ((c & 255) << 16) | (Math.round(clamp(a) * 255) << 24)) >>> 0;
