import { add, glowing, lerp3, mat, turnAxes, type Material, type Shape, type V3 } from './bake';
import { noise3 } from './noise';
import { skeleton, wholeBody, type Build, type Clip, type Pose } from './skeleton';

// The lady of Stillmere, and what lives in her pool. Sizes in metres; y points to where she looks, z up.
// She is a hostess of the old school: long hair under a crown of irises, a necklace, a gown with a train, perfect manners. That is what is
// wrong with her. In the last part of the fight the smile goes on past where a smile should end, and the eyes go out.

const TAU = Math.PI * 2;
export const LADY_CLIPS: Record<string, Clip> = {
  idle: { frames: 6, fps: 4, loop: true },
  walk: { frames: 6, fps: 6, loop: true },
  /** The ribbon arm goes back. */
  windup: { frames: 2, fps: 4, loop: true },
  attack: { frames: 3, fps: 11, loop: false },
  /** She sings, with open arms. */
  cast: { frames: 4, fps: 5, loop: true },
  /** Chin forward, mouth open. */
  tongue: { frames: 2, fps: 9, loop: false },
  /** Down on her long legs, before a leap. */
  crouch: { frames: 2, fps: 5, loop: true },
  leap: { frames: 2, fps: 8, loop: true },
  hurt: { frames: 1, fps: 6, loop: false },
  death: { frames: 5, fps: 4, loop: false },
};
const BUILD: Build = {
  hip: 1.22, hipWide: 0.1, thigh: 0.62, shin: 0.6, torso: 0.44, neck: 0.22, head: 0.2,
  shoulderWide: 0.19, shoulderUp: 0.05, upperArm: 0.4, foreArm: 0.4, hunch: 0,
};
function pose(clip: string, t: number, frame: number): Pose {
  const s = Math.sin(t * TAU);
  const c = Math.cos(t * TAU);
  switch (clip) {
    case 'walk': return { frame, up: 0.02 * c, lean: 0.03, twist: s * 0.05, nod: -0.02, legL: [s * 0.3, 0.14], legR: [-s * 0.3, 0.14], armL: [0.12, 0.4, 0.7 + 0.1 * s], armR: [0.12, 0.4, 0.7 - 0.1 * s] };
    case 'windup': return { frame, lean: -0.1, twist: -0.5, nod: 0.06, legL: [0.16, 0.1], legR: [-0.2, 0.16], armL: [0.9, 0.3, 0.4], armR: [-0.5, 1.15 + frame * 0.05, 0.5] };
    case 'attack': {
      const k = [0.35, 1, 0.86][frame]!;
      return { frame, lean: 0.16 * k, twist: -0.5 + 1.05 * k, legL: [0.3, 0.2], legR: [-0.3, 0.14], armL: [0.1, 0.6, 0.4], armR: [1.5 * k, 0.35, 0.1] };
    }
    case 'cast': return { frame, up: 0.015 * s, lean: -0.1, nod: -0.24 + 0.05 * s, armL: [0.9 + 0.08 * s, 0.95, 0.35], armR: [0.9 + 0.08 * c, 0.95, 0.35], legL: [0.06, 0.04], legR: [-0.06, 0.04] };
    case 'tongue': return { frame, lean: 0.34 + 0.12 * frame, nod: -0.3, legL: [0.34, 0.2], legR: [-0.3, 0.16], armL: [-0.3, 0.5, 0.5], armR: [-0.3, 0.5, 0.5] };
    case 'crouch': return { frame, up: -0.62 - 0.03 * frame, lean: 0.5, nod: -0.34, legL: [1.25, 2.2], legR: [1.2, 2.2], armL: [0.9, 0.3, 0.2], armR: [0.9, 0.3, 0.2] };
    case 'leap': return { frame, up: 0.1, lean: 0.5, nod: -0.4, legL: [-0.7, 0.2], legR: [-0.55, 0.35], armL: [2.2, 0.5, 0.2], armR: [2.2, 0.5, 0.2] };
    case 'hurt': return { frame, lean: -0.2, nod: 0.24, twist: 0.2, armL: [0.5, 0.7, 0.9], armR: [0.3, 0.6, 0.8], legL: [0.2, 0.2], legR: [-0.2, 0.2] };
    case 'death': {
      // She sinks down as if for a curtsey, and does not come up again
      const k = Math.min(1, frame / 3.4);
      return { frame, up: -0.95 * k, lean: 0.5 * k, nod: 0.5 * k, legL: [1.1 * k, 2 * k], legR: [0.5 * k, 2 * k], armL: [0.3, 0.9 - 0.3 * k, 0.5], armR: [0.3, 0.9 - 0.3 * k, 0.5] };
    }
    // One hand on the hip, the other at the ribbon: somebody who owns the place, and knows it
    default: return { frame, up: 0.012 * s, twist: 0.1 + 0.03 * s, tip: 0.05, nod: 0.02 * s, armL: [-0.1, 0.85, 0.5, -0.95], armR: [0.2, 0.3, 1.35, -0.5 + 0.03 * s], legL: [0.05, 0.03], legR: [-0.05, 0.03] };
  }
}

const skin = (dark: boolean): Material => mat(dark ? 0x86b090 : 0xa4d4a0, { shine: 0.5, soft: 0.25, pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 4) > 0.64 ? -0.24 : (noise3(u * 22, v * 22, w * 22, 7) - 0.5) * 0.1) });
/** Pond silk: fine folds from the collar down to the hem. */
const silk = (c: number, seed: number): Material => mat(c, { shine: 0.15, soft: 0.72, pattern: (u, v, w) => Math.sin((u + v) * 30 + noise3(u * 3, v * 3, w * 2, seed) * 3) * 0.07 });

/** Three petals up, three down: an iris, as big as `k`. */
function iris(at: V3, k: number, part: number, tint = 0x8a5cc8): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    s.push({ k: 'egg', c: add(at, [Math.cos(a) * 0.35 * k, Math.sin(a) * 0.35 * k, 0.3 * k]), r: [0.3 * k, 0.3 * k, 0.5 * k], m: mat(tint), part });
    const b = a + TAU / 6;
    s.push({ k: 'egg', c: add(at, [Math.cos(b) * 0.6 * k, Math.sin(b) * 0.6 * k, -0.18 * k]), r: [0.42 * k, 0.42 * k, 0.24 * k], m: mat(0xa884e0), part: part + 1 }, { k: 'dab', c: add(at, [Math.cos(b) * 0.6 * k, Math.sin(b) * 0.6 * k + 0.1 * k, 0.04 * k]), r: 0.13 * k, m: mat(0xf4d860) });
  }
  return s;
}

/** `dark`: the last part of the fight. */
export function mireLady(clip: string, t: number, frame: number, dark = false): Shape[] {
  const q = pose(clip, t, frame);
  const j = skeleton(BUILD, q);
  const s: Shape[] = [];
  const wave = Math.sin(t * TAU);
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  // Her head is a little too large for her, as in an old picture book. So the face can be read from far away
  const H = 1.5;
  const on = (p: V3): V3 => add(j.head, j.face([p[0] * H, p[1] * H, p[2] * H]));
  const big = (r: V3): V3 => [r[0] * H, r[1] * H, r[2] * H];
  const green = skin(dark);
  const face = mat(dark ? 0x94b89c : 0xb4e0ac, { shine: 0.2, soft: 0.55 });
  const gown = silk(dark ? 0xb0a878 : 0xf0e2a0, 3);
  const over = silk(dark ? 0x98946c : 0xf8f0c4, 8);
  const pink = mat(dark ? 0xa83860 : 0xe4809c, { shine: 0.5, pattern: (u, v, w) => (noise3(u * 14, v * 14, w * 14, 2) - 0.5) * 0.2 });
  const gold = mat(0xe0bc64, { shine: 1 });
  const under = silk(dark ? 0x6c3048 : 0xc8607c, 5);
  const trim = mat(dark ? 0x8c7c50 : 0xe0bc64, { shine: 0.6 });
  const low = clip === 'crouch' || clip === 'death';
  const high = clip === 'leap';

  // ---- Long legs and webbed feet. Most of the time the gown hides them
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.085, rb: 0.06, m: green, part: 10 + i }, { k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.06, rb: 0.038, m: green, part: 12 + i });
    for (const d of [-0.09, 0, 0.09]) s.push({ k: 'tube', a: add(j.foot[i], [0, 0.02, 0.02]), b: add(j.foot[i], high ? [d + side * 0.02, -0.12, -0.2] : [d + side * 0.03, 0.24, 0]), ra: 0.035, rb: 0.03, m: green, part: 14 + i });
  }
  // ---- The gown: fitted down to a sash, then a full skirt in many folds, and a train behind it that lies on the water
  const hem = Math.max(0.05, j.pelvis[2] - 1.18);
  const waist = add(j.pelvis, j.body([0, 0, 0.16]));
  s.push({ k: 'tube', a: at([0, 0, -0.05]), b: waist, ra: 0.156, rb: 0.108, m: gown, part: 20 }, { k: 'egg', c: at([0, 0.018, -0.07]), r: [0.18, 0.142, 0.128], axes: j.bodyAxes, m: gown, part: 20 });
  s.push({ k: 'tube', a: waist, b: add(j.pelvis, [0, 0, -0.06]), ra: 0.108, rb: 0.2, m: gown, part: 20 });
  s.push({ k: 'tube', a: add(waist, [0, 0, 0.03]), b: add(waist, [0, 0, -0.03]), ra: 0.12, rb: 0.126, m: pink, part: 21 }, { k: 'egg', c: add(waist, [0, 0.124, 0]), r: [0.035, 0.02, 0.035], m: gold, part: 21 });
  for (const [x, z, c] of [[-0.1, -0.02, 0], [-0.05, -0.1, 1], [0.06, -0.12, 0], [0.1, -0.05, 1], [-0.085, -0.15, 1], [0.03, -0.19, 0], [-0.03, -0.2, 1], [0.085, -0.19, 0], [-0.07, -0.235, 0], [0.055, -0.245, 1]] as const) s.push({ k: 'dab', c: at([x, 0.172 * Math.sqrt(Math.max(0, 1 - (x / 0.19) ** 2)) * (1 + z * 0.7) + 0.02, z]), r: 0.014, m: glowing(dark ? 0x8fb8d0 : c ? 0xd4e6ff : 0xfff8e4) });
  const folds = 13;
  for (let i = 0; i < folds; i++) {
    const a = (i / folds) * TAU + 0.24;
    const [c, k] = [Math.cos(a), Math.sin(a)];
    const sway = Math.sin(t * TAU + i * 0.9) * 0.02;
    const top = add(j.pelvis, [c * 0.125, k * 0.1, -0.02]);
    const mid = high ? add(j.pelvis, [c * 0.18, k * 0.14 - 0.2, -0.45]) : add(j.pelvis, [c * 0.19, k * 0.17 + (low ? 0.16 : 0), low ? -0.3 : -0.62]);
    const end: V3 = high ? add(j.pelvis, [c * 0.3, -0.5 + k * 0.18, -0.95]) : [j.pelvis[0] + c * (0.4 + sway), j.pelvis[1] + k * 0.34 + (k < 0 ? -0.12 : 0), hem];
    // In front the gown opens over a skirt in deep rose
    const m = k > 0.86 ? under : i % 2 ? gown : over;
    s.push({ k: 'tube', a: top, b: mid, ra: 0.075, rb: 0.078, m, part: 22 }, { k: 'tube', a: mid, b: end, ra: 0.078, rb: 0.11, m, part: 22 });
    if (!high) s.push({ k: 'egg', c: add(end, [0, 0, 0.03]), r: [0.115, 0.115, 0.02], m: trim, part: 24 });
  }
  if (!high) for (let i = -2; i <= 2; i++) {
    const sway = Math.sin(t * TAU + i) * 0.05;
    s.push({ k: 'tube', a: [j.pelvis[0] + i * 0.07, j.pelvis[1] - 0.3, hem + 0.1], b: [j.pelvis[0] + i * 0.12 + sway, j.pelvis[1] - 1.02 + Math.abs(i) * 0.1, 0.03], ra: 0.1, rb: 0.07, m: i % 2 ? over : gown, part: 23 });
  }
  // ---- Bare forearms in sleeves that open like a flower at the elbow, slender webbed hands, a bracelet
  for (const i of [0, 1] as const) {
    const [sh, el, ha] = [j.shoulder[i], j.elbow[i], j.hand[i]];
    s.push({ k: 'egg', c: sh, r: [0.09, 0.088, 0.085], m: over, part: 30 + i }, { k: 'tube', a: sh, b: el, ra: 0.072, rb: 0.064, m: gown, part: 30 + i });
    for (const d of [-0.045, 0, 0.045]) s.push({ k: 'tube', a: lerp3(sh, el, 0.8), b: add(lerp3(el, ha, 0.16), [d, -0.04, -0.24 + Math.abs(d) * 1.9 + 0.02 * wave]), ra: 0.055, rb: 0.022, m: over, part: 32 + i });
    s.push({ k: 'tube', a: el, b: ha, ra: 0.047, rb: 0.032, m: green, part: 34 + i }, { k: 'egg', c: lerp3(el, ha, 0.86), r: [0.038, 0.038, 0.03], m: gold, part: 35 + i });
    const v: V3 = [ha[0] - el[0], ha[1] - el[1], ha[2] - el[2]];
    const n = Math.hypot(v[0], v[1], v[2]) || 1;
    for (const d of [-0.03, 0, 0.03]) s.push({ k: 'tube', a: ha, b: add(ha, [(v[0] / n) * 0.13 + d, (v[1] / n) * 0.13, (v[2] / n) * 0.13]), ra: 0.018, rb: 0.012, m: green, part: 36 + i });
  }
  // ---- A slender neck, a necklace, a small lace collar behind it, and the ribbon that is more than a ribbon
  for (const x of [-0.14, -0.07, 0, 0.07, 0.14]) s.push({ k: 'tube', a: at([x * 0.9, -0.08, 0.06]), b: at([x * 1.7, -0.15, 0.24 - Math.abs(x) * 0.5]), ra: 0.045, rb: 0.022, m: over, part: 40 });
  s.push({ k: 'tube', a: at([0, 0, 0.02]), b: j.head, ra: 0.05, rb: 0.044, m: face, part: 41 }, { k: 'egg', c: at([0, 0.035, 0.045]), r: [0.145, 0.105, 0.075], axes: j.bodyAxes, m: face, part: 41 });
  const pearl = mat(dark ? 0x8c9898 : 0xfff6ea, { shine: 0.9, soft: 0.6 });
  for (let i = -5; i <= 5; i++) s.push({ k: 'egg', c: at([i * 0.021, 0.146 - Math.abs(i) * 0.01, 0.052 + Math.abs(i) * 0.014]), r: [0.0145, 0.0145, 0.0145], m: pearl, part: 45 });
  // A shawl of pond silk over both shoulders, held by the elbows
  const shawl = mat(dark ? 0x5c5068 : 0xc8b4e0, { soft: 0.6, pattern: (u, v, w) => Math.sin((u + v) * 26 + w * 9) * 0.1 });
  for (const i of [0, 1] as const) {
    const x = i === 0 ? 1 : -1;
    const [sh, el] = [j.shoulder[i], j.elbow[i]];
    s.push({ k: 'tube', a: at([x * 0.02, -0.13, 0.03]), b: add(sh, [x * 0.02, -0.05, 0.03]), ra: 0.07, rb: 0.075, m: shawl, part: 38 }, { k: 'tube', a: add(sh, [x * 0.02, -0.03, 0.03]), b: add(lerp3(sh, el, 0.7), [x * 0.025, 0, 0]), ra: 0.08, rb: 0.085, m: shawl, part: 38 });
    s.push({ k: 'tube', a: add(el, [x * 0.02, -0.02, 0.02]), b: add(el, [x * (0.07 + 0.02 * wave), -0.06, -0.52]), ra: 0.07, rb: 0.03, m: shawl, part: 39 });
  }
  const knot = add(waist, [0, 0.135, 0.0]);
  for (const x of [1, -1] as const) {
    s.push({ k: 'egg', c: add(knot, [x * 0.085, 0.01, 0.025]), r: [0.075, 0.035, 0.05], m: pink, part: 42 }, { k: 'egg', c: add(knot, [x * 0.13, 0, 0.035]), r: [0.035, 0.03, 0.055], m: pink, part: 42 });
    // Its ends hang down to the knees, and move although there is no wind
    const mid = add(knot, [x * (0.05 + 0.025 * wave), 0.07, -0.26]);
    s.push({ k: 'tube', a: knot, b: mid, ra: 0.022, rb: 0.03, m: pink, part: 43 }, { k: 'tube', a: mid, b: add(mid, [x * (0.07 - 0.05 * wave), 0.14, -0.4]), ra: 0.03, rb: 0.02, m: pink, part: 43 });
  }
  s.push({ k: 'egg', c: add(knot, [0, 0.025, 0.02]), r: [0.03, 0.03, 0.034], m: gold, part: 44 });
  // ---- Long hair: smooth over the head, in waves down the back, and one lock over each shoulder
  const hair = mat(dark ? 0x4c4438 : 0xe8b04c, { shine: 0.35, soft: 0.35, pattern: (u, v, w) => Math.sin((u * 1.3 + v) * 30 + Math.sin(w * 8) * 1.6) * 0.12 + Math.sin(w * 9 + u * 14) * 0.07 });
  s.push({ k: 'egg', c: on([0, -0.028, 0.085]), r: big([0.138, 0.13, 0.135]), axes: j.faceAxes, m: hair, part: 46 });
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.036;
    const long = -0.7 + Math.abs(i) * 0.045;
    const bow = Math.sin(t * TAU + i * 0.7) * 0.022;
    const turn = i % 2 ? 0.05 : -0.03;
    const way: [V3, number][] = [[on([x * 0.9, -0.09, 0.1]), 0.064], [at([x * 1.9 + bow * 0.5, -0.15, 0.04]), 0.066], [at([x * 2.2 + turn + bow, -0.18, -0.2]), 0.066], [at([x * 2.3 - turn + bow, -0.17, -0.44]), 0.06], [at([x * 2.7 + turn, -0.16, long]), 0.016]];
    for (let k = 1; k < way.length; k++) s.push({ k: 'tube', a: way[k - 1]![0], b: way[k]![0], ra: way[k - 1]![1], rb: way[k]![1], m: hair, part: 47 });
  }
  for (const x of [1, -1] as const) {
    const bow = Math.sin(t * TAU + x) * 0.014;
    // From a parting in the middle, around the face, and in large waves over the shoulders
    const way: [V3, number][] = [[on([x * 0.02, 0.07, 0.185]), 0.035], [on([x * 0.108, 0.055, 0.12]), 0.05], [on([x * 0.14, 0.03, 0.0]), 0.054], [at([x * 0.24 + bow, 0.06, 0.06]), 0.06], [at([x * 0.18 - bow, 0.11, -0.1]), 0.056], [at([x * 0.25 + bow, 0.09, -0.26]), 0.05], [at([x * 0.19, 0.11, -0.4]), 0.036], [at([x * 0.26, 0.1, -0.48]), 0.009]];
    // Swept to one side over the forehead
    const side = x > 0 ? [[-0.04, 0.03, 0.094, 0.07], [-0.02, 0.06, 0.112, 0.05]] : [[-0.05, -0.08, -0.108, 0.07]];
    for (const [a, b, c, z] of side) s.push({ k: 'tube', a: on([a!, 0.112, 0.165]), b: on([b!, 0.124, 0.122]), ra: 0.032, rb: 0.032, m: hair, part: 49 }, { k: 'tube', a: on([b!, 0.124, 0.122]), b: on([c!, 0.09, z!]), ra: 0.032, rb: 0.01, m: hair, part: 49 });
    for (let i = 1; i < way.length; i++) s.push({ k: 'tube', a: way[i - 1]![0], b: way[i]![0], ra: way[i - 1]![1], rb: way[i]![1], m: hair, part: 48 });
  }
  // ---- The face: an oval with a small chin. Large gold eyes with long lashes, a little colour on the cheeks, rose lips
  s.push({ k: 'egg', c: on([0, 0.012, 0.05]), r: big([0.116, 0.132, 0.138]), axes: j.faceAxes, m: face, part: 50 }, { k: 'egg', c: on([0, 0.048, -0.045]), r: big([0.084, 0.088, 0.084]), axes: j.faceAxes, m: face, part: 50 });
  const open = clip === 'tongue' || clip === 'cast';
  const ink = mat(0x10161a, { soft: 1 }, 3);
  const ball = (x: number, z: number, cy: number, cz: number, rx: number, ry: number, rz: number): number => cy + ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - ((z - cz) / rz) ** 2));
  /** How far forward her face is at a place, so that whatever is painted on it lies on it. */
  const front = (x: number, z: number): number => Math.max(ball(x, z, 0.012, 0.05, 0.116, 0.132, 0.138), ball(x, z, 0.048, -0.045, 0.084, 0.088, 0.084)) + 0.006;
  const paint = (x: number, z: number, r: number, m: Material, out = 0): void => void s.push({ k: 'dab', c: on([x, front(x, z) + out, z]), r: r * H, m });
  const white = mat(0xfffbe8, { soft: 0.9 });
  for (const x of [1, -1] as const) {
    for (const [dx, dz, k] of [[0.034, 0.04, 0.016], [0.05, 0.044, 0.023], [0.066, 0.042, 0.016]] as const) paint(x * dx, dz, k, dark ? ink : white);
    if (dark) paint(x * 0.05, 0.044, 0.011, glowing(0xc8f0ff), 0.006);
    else {
      paint(x * 0.049, 0.043, 0.0175, mat(0xe09a1c, { soft: 0.8 }), 0.003);
      // Her pupils lie level, and that is the first thing that is not quite right about her
      for (const d of [-0.006, 0.006]) paint(x * 0.049 + d, 0.043, 0.0078, ink, 0.006);
      paint(x * 0.049 - 0.008, 0.053, 0.007, glowing(0xffffff), 0.009);
    }
    for (const [dx, dz] of [[0.036, 0.07], [0.05, 0.076], [0.064, 0.072]] as const) paint(x * dx, dz, 0.0095, mat(dark ? 0x4c5868 : 0xa884b8, { soft: 0.8 }), 0.005);
    // One fine line of lashes, round over the eye and lifted at its end. The brows are thin and far above
    for (const [dx, dz] of [[0.024, 0.05], [0.032, 0.057], [0.041, 0.061], [0.051, 0.062], [0.061, 0.061], [0.07, 0.058], [0.079, 0.06], [0.087, 0.065], [0.094, 0.073], [0.084, 0.074]] as const) paint(x * dx, dz, 0.0055, ink, 0.007);
    for (const [dx, dz] of [[0.034, 0.092], [0.046, 0.097], [0.058, 0.097], [0.07, 0.092]] as const) paint(x * dx, dz, 0.0042, hair, 0.004);
    for (const [dx, dz] of [[0.058, 0.006], [0.07, 0.008], [0.08, 0.013]] as const) paint(x * dx, dz, 0.0165, mat(dark ? 0x7c4c64 : 0xeb9c94, { soft: 0.9 }));
    s.push({ k: 'tube', a: on([x * 0.116, 0.055, -0.01]), b: on([x * 0.118, 0.06, -0.05]), ra: 0.008, rb: 0.017, m: gold, part: 58 });
  }
  if (dark) {
    // The smile goes round to where ears would be, and there is something white in it
    for (let i = 0; i < 17; i++) {
      const x = -0.1 + (0.2 * i) / 16;
      const z = -0.052 + 0.072 * Math.abs(x / 0.1) ** 1.8;
      paint(x, z, 0.0125, ink, 0.003);
      if (i % 2 && i > 1 && i < 15) paint(x, z, 0.0075, mat(0xf4f0dc, { soft: 0.8 }), 0.009);
    }
  } else {
    const rose = mat(0xc43c5c, { soft: 0.8 });
    for (const [x, z, k] of [[-0.038, -0.031, 0.0042], [-0.026, -0.04, 0.0065], [-0.01, -0.042, 0.0085], [0.01, -0.042, 0.0085], [0.026, -0.04, 0.0065], [0.038, -0.031, 0.0042], [-0.009, -0.052, 0.0085], [0.009, -0.052, 0.0085]] as const) paint(x, z, k, rose, 0.003);
    paint(0, 0.0, 0.005, mat(0x86b888, { soft: 0.6 }), 0.004);
  }
  if (open) for (const z of [-0.048, -0.056]) paint(0, z, clip === 'tongue' ? 0.024 : 0.016, mat(0x5a1428, { soft: 0.6 }), 0.008);
  if (clip === 'tongue') s.push({ k: 'tube', a: on([0, 0.13, -0.05]), b: on([0, 0.5 + 0.25 * frame, -0.06]), ra: 0.032, rb: 0.055, m: mat(0xe0607c, { shine: 0.8 }), part: 57 });
  // ---- A slim tiara of gold, a stone in the middle, and three irises tucked in beside it
  for (let i = -5; i < 5; i++) {
    const p = (n: number): V3 => on([Math.sin(n * 0.24) * 0.135, Math.cos(n * 0.24) * 0.115, 0.168 - Math.abs(n) * 0.004]);
    s.push({ k: 'tube', a: p(i), b: p(i + 1), ra: 0.011, rb: 0.011, m: gold, part: 62 });
  }
  for (const [x, z] of [[0, 0.052], [0.045, 0.034], [-0.045, 0.034], [0.085, 0.02], [-0.085, 0.02]] as const) s.push({ k: 'tube', a: on([x, 0.1 - Math.abs(x) * 0.5, 0.168]), b: on([x, 0.1 - Math.abs(x) * 0.5, 0.172 + z]), ra: 0.012, rb: 0.004, m: gold, part: 63 });
  s.push({ k: 'dab', c: on([0, 0.135, 0.172]), r: 0.026, m: glowing(dark ? 0x9fd8ff : 0xffd0dc) });
  for (const [x, y, z, k] of [[0.122, 0.04, 0.15, 0.058], [0.138, 0.0, 0.105, 0.046], [0.102, -0.005, 0.19, 0.044]] as const) s.push(...iris(on([x, y, z]), k * H, 60, dark ? 0x3c2c58 : 0x8a5cc8));
  return wholeBody(s, q, 1.3);
}

/** A leaf as wide as a man is tall. `up` is 0 while it lies half under water, and 1 when it has risen and its flower is open. */
export const PAD_CLIPS: Record<string, Clip> = { idle: { frames: 4, fps: 2, loop: true }, up: { frames: 4, fps: 3, loop: true } };
export function lilyPad(clip: string, t: number): Shape[] {
  const up = clip === 'up';
  const wave = Math.sin(t * TAU) * 0.012;
  const s: Shape[] = [];
  const leaf = mat(up ? 0x74b860 : 0x3f6e50, { shine: 0.3, pattern: (u, v, w) => (Math.abs(Math.sin(Math.atan2(v, u) * 7)) < 0.16 ? 0.2 : (noise3(u * 5, v * 5, w, 3) - 0.5) * 0.3) });
  const rim = mat(up ? 0xa8dc84 : 0x4f8060);
  const LYING = turnAxes((p) => p);
  const R = 1.25;
  s.push({ k: 'egg', c: [0, 0, 0.05 + wave], r: [R, R, 0.06], axes: LYING, m: leaf, part: 1 });
  for (let i = 0; i < 18; i++) {
    const [a, b] = [(i / 19) * TAU + 1.75, ((i + 1) / 19) * TAU + 1.75];
    s.push({ k: 'tube', a: [Math.cos(a) * R, Math.sin(a) * R, 0.07 + wave], b: [Math.cos(b) * R, Math.sin(b) * R, 0.07 + wave], ra: up ? 0.07 : 0.045, rb: up ? 0.07 : 0.045, m: rim, part: 2 });
  }
  // The flower at the edge: shut, or open and shining
  const f: V3 = [0.82, -0.62, 0.12];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const o = up ? 0.26 : 0.05;
    s.push({ k: 'tube', a: f, b: add(f, [Math.cos(a) * o, Math.sin(a) * o, up ? 0.2 : 0.34]), ra: 0.07, rb: 0.02, m: mat(up ? 0xffd8e4 : 0xa86c84), part: 3 });
  }
  if (up) s.push({ k: 'egg', c: add(f, [0, 0, 0.1]), r: [0.08, 0.08, 0.07], m: glowing(0xffe890), part: 4 });
  return s;
}

/** One of hers. Small, round, polite, and it bites. */
export const CROAKER_CLIPS: Record<string, Clip> = { idle: { frames: 4, fps: 3, loop: true }, walk: { frames: 4, fps: 9, loop: true }, windup: { frames: 1, fps: 4, loop: true }, attack: { frames: 2, fps: 9, loop: false }, hurt: { frames: 1, fps: 6, loop: false }, death: { frames: 3, fps: 6, loop: false } };
export function croaker(clip: string, t: number, frame: number): Shape[] {
  const hop = clip === 'walk' ? Math.sin(t * Math.PI) : clip === 'attack' ? 0.9 : 0;
  const flat = clip === 'death' ? 1 - 0.28 * frame : clip === 'windup' ? 0.72 : 1;
  const m = mat(0x5c8a52, { shine: 0.5, pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 3) > 0.6 ? -0.3 : 0) });
  const belly = mat(0xd0d8a0);
  const z = (0.26 + hop * 0.3) * flat;
  const puff = clip === 'idle' ? Math.sin(t * TAU) * 0.025 : 0;
  const s: Shape[] = [{ k: 'egg', c: [0, 0, z], r: [0.29, 0.33, 0.22 * flat], m, part: 1 }, { k: 'egg', c: [0, 0.1, z - 0.06], r: [0.24 + puff, 0.26 + puff, 0.16 * flat], m: belly, part: 2 }];
  for (const e of [-1, 1]) {
    s.push({ k: 'egg', c: [e * 0.15, 0.16, z + 0.19 * flat], r: [0.085, 0.085, 0.085], m, part: 3 }, { k: 'dab', c: [e * 0.165, 0.235, z + 0.2 * flat], r: 0.05, m: mat(clip === 'death' ? 0x3a3a30 : 0xf0c040, {}, 3) }, { k: 'dab', c: [e * 0.165, 0.265, z + 0.2 * flat], r: 0.022, m: mat(0x140e10, {}, 3) });
    s.push({ k: 'tube', a: [e * 0.24, -0.12, z], b: [e * (0.42 - hop * 0.12), -0.16 - hop * 0.34, Math.max(0.05, z - 0.18 - hop * 0.1)], ra: 0.11, rb: 0.06, m, part: 4 }, { k: 'tube', a: [e * 0.18, 0.18, z - 0.06], b: [e * 0.26, 0.28, 0.04 + hop * 0.34], ra: 0.06, rb: 0.045, m, part: 4 });
    // A very small bow, like hers
    s.push({ k: 'egg', c: [e * 0.07, 0.34, z - 0.08], r: [0.06, 0.03, 0.045], m: mat(0xe4809c), part: 5 });
  }
  s.push({ k: 'tube', a: [-0.13, 0.33, z + 0.02], b: [0.13, 0.33, z + 0.02], ra: clip === 'attack' ? 0.05 : 0.012, rb: clip === 'attack' ? 0.05 : 0.012, m: mat(0x4a1424), part: 6 });
  return s;
}

/** Irises at the water's edge. */
export function irises(look: number): Shape[] {
  const s: Shape[] = [];
  const green = mat(0x4c8050, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 3, look) - 0.5) * 0.4 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + look;
    const r = 0.06 + (i % 4) * 0.07;
    const base: V3 = [Math.cos(a) * r, Math.sin(a) * r * 0.6, 0];
    const top: V3 = [base[0] * 2.4, base[1] * 2, 0.5 + ((i * 7 + look) % 5) * 0.09];
    s.push({ k: 'tube', a: base, b: top, ra: 0.035, rb: 0.012, m: green, part: 1 + (i % 3) });
    if (i % 3 === 0) s.push(...iris(add(top, [0, 0.02, 0.06]), 0.13, 5, look ? 0x9a5cd0 : 0x7c50c0));
  }
  return s;
}

/** Water that falls over mossy rock, as wide as a house. The mist and the sound come from elsewhere. */
export const FALL_CLIPS: Record<string, Clip> = { idle: { frames: 8, fps: 12, loop: true } };
export function waterfall(t: number): Shape[] {
  const s: Shape[] = [];
  const stone = mat(0x66706a, { pattern: (u, v, w) => (noise3(u * 2.4, v * 2.4, w * 2.4, 9) - 0.5) * 0.7 });
  const moss = mat(0x557c46, { pattern: (u, v, w) => (noise3(u * 4, v * 4, w * 4, 12) - 0.5) * 0.5 });
  for (const [x, z, r, h] of [[-2.9, 1.1, 1.0, 1.5], [2.9, 1.0, 1.05, 1.5], [-2.3, 2.9, 0.95, 1.0], [2.4, 2.8, 0.95, 1.05], [-1.2, 3.4, 0.9, 0.7], [1.3, 3.4, 0.9, 0.7], [0, 1.6, 2.2, 1.9], [-3.7, 0.5, 0.8, 0.8], [3.8, 0.5, 0.8, 0.8]] as const) s.push({ k: 'egg', c: [x, -0.5, z], r: [r, 0.7, h], m: stone, part: 1 });
  for (const [x, z, r] of [[-2.4, 3.8, 0.8], [2.4, 3.7, 0.85], [-3.2, 2.3, 0.5], [3.3, 2.2, 0.55], [-3.8, 1.2, 0.5], [3.9, 1.2, 0.5], [0, 4.05, 0.6]] as const) s.push({ k: 'egg', c: [x, -0.3, z], r: [r, 0.55, 0.26], m: moss, part: 2 });
  // The water comes in strands of different width and colour. Long streaks of light run down along each of them
  for (let i = 0; i < 24; i++) {
    const x = -1.5 + i * 0.13;
    const own = noise3(i * 3.1, 1.7, 0, 5);
    const m = mat([0xd8eef2, 0xa8d0da, 0xc4e2e8, 0x94c0cc][Math.floor(own * 97) % 4]!, { soft: 0.75, shine: 0.2, pattern: (_u, _v, w) => {
      const run = (w * 0.9 + t + own * 5) % 1;
      return (run < 0 ? run + 1 : run) < 0.34 ? 0.2 : (noise3(i, w * 2.2 + t * 4, 0, 3) - 0.5) * 0.16;
    } });
    const wide = 0.07 + own * 0.07;
    const out = own * 0.22;
    s.push({ k: 'tube', a: [x * 0.8, 0.12, 3.86 - Math.abs(x) * 0.16], b: [x * 0.94, 0.34 + out, 2.3], ra: wide, rb: wide + 0.01, m, part: 3 }, { k: 'tube', a: [x * 0.94, 0.34 + out, 2.3], b: [x * 1.14, 0.56 + out, 0.05], ra: wide + 0.01, rb: wide + 0.04, m, part: 3 });
  }
  // Foam where it lands
  for (let i = 0; i < 9; i++) s.push({ k: 'egg', c: [-1.8 + i * 0.45, 0.8 + 0.14 * Math.sin(i * 2 + t * TAU), 0.08 + 0.06 * Math.sin(t * TAU + i * 1.7)], r: [0.34, 0.26, 0.15], m: mat(0xf0f8fa, { soft: 0.5 }), part: 4 });
  return s;
}
