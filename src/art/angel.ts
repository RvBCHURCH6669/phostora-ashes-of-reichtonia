import { add, glowing, lerp3, mat, place, yaw, type Material, type Shape, type V3 } from './bake';
import { GORE } from './flesh';
import { noise3 } from './noise';
import { skeleton, wholeBody, type Build, type Clip, type Pose } from './skeleton';

/** A fallen angel: tall, black feathered wings, dark armour, a long sword. It was beautiful once, and it still is. That is the worst of it. */
export const ANGEL_CLIPS: Record<string, Clip> = {
  /** Hangs in the air with slow, heavy beats. */
  idle: { frames: 6, fps: 7, loop: true },
  walk: { frames: 6, fps: 10, loop: true },
  /** Wings folded, sword ahead. */
  dive: { frames: 2, fps: 10, loop: true },
  /** One blow from right to left. */
  strike: { frames: 4, fps: 13, loop: false },
  /** On the ground, wings spread. */
  stand: { frames: 4, fps: 3, loop: true },
  /** Bends down, and comes up with something in its hand. */
  stoop: { frames: 3, fps: 4, loop: false },
  /** A head in the left hand, the sword raised in the right. */
  raise: { frames: 4, fps: 4, loop: true },
};
/** The same one as an enemy, under the names that every boss uses. */
export const ANGEL_BOSS_CLIPS: Record<string, Clip> = {
  idle: ANGEL_CLIPS.idle!, walk: ANGEL_CLIPS.walk!, run: ANGEL_CLIPS.dive!, stand: ANGEL_CLIPS.stand!,
  windup: { frames: 2, fps: 4, loop: true },
  attack: { frames: 4, fps: 16, loop: false },
  /** Arms and wings wide open. */
  cast: { frames: 4, fps: 6, loop: true },
  hurt: { frames: 2, fps: 5, loop: true },
  death: { frames: 5, fps: 4, loop: false },
};
export const angelBoss = (clip: string, t: number, frame: number): Shape[] => fallenAngel({ run: 'dive', attack: 'strike' }[clip] ?? clip, t, frame);
const BUILD: Build = {
  hip: 0.98, hipWide: 0.1, thigh: 0.47, shin: 0.47, torso: 0.42, neck: 0.17, head: 0.16,
  shoulderWide: 0.25, shoulderUp: 0.08, upperArm: 0.35, foreArm: 0.34, hunch: 0,
};

/** An old man's head, bald on top, with a grey beard. `at` is where the hair would be held. */
export function severed(at: V3, scale = 1): Shape[] {
  const skin = mat(0xc89a80);
  const beard = mat(0xc4c0bc, { pattern: (u, v, w) => (noise3(u * 40, v * 40, w * 12, 5) - 0.5) * 0.5 });
  const p = (x: number, y: number, z: number): V3 => add(at, [x * scale, y * scale, (z - 0.19) * scale]);
  const s: Shape[] = [
    { k: 'egg', c: p(0, 0, 0.02), r: [0.15 * scale, 0.16 * scale, 0.18 * scale], m: skin, part: 90 },
    { k: 'egg', c: p(0, 0.09, -0.12), r: [0.125 * scale, 0.1 * scale, 0.15 * scale], m: beard, part: 91 },
    { k: 'egg', c: p(0, 0.16, 0.0), r: [0.03 * scale, 0.035 * scale, 0.045 * scale], m: skin, part: 92 },
    { k: 'tube', a: p(0, 0, -0.14), b: p(0, 0, -0.24), ra: 0.075 * scale, rb: 0.066 * scale, m: GORE, part: 93 },
  ];
  for (const x of [-0.055, 0.055]) {
    s.push({ k: 'dab', c: p(x, 0.16, 0.045), r: 0.022 * scale, m: mat(0x1a0c10) });
    s.push({ k: 'tube', a: p(x * 1.5, 0.15, 0.085), b: p(x * 0.5, 0.165, 0.08), ra: 0.016 * scale, rb: 0.012 * scale, m: beard, part: 94 });
    s.push({ k: 'egg', c: p(x * 2.7, -0.01, 0.0), r: [0.02 * scale, 0.03 * scale, 0.04 * scale], m: skin, part: 95 });
  }
  // What still runs out of it
  for (const [x, l] of [[-0.04, 0.17], [0.01, 0.26], [0.045, 0.13]] as const) s.push({ k: 'tube', a: p(x, 0.02, -0.23), b: p(x, 0.02, -0.23 - l), ra: 0.02 * scale, rb: 0.008 * scale, m: GORE, part: 96 });
  return s;
}

/** Long feathers in three rows, black with a cold blue edge. `beat` lifts them, `shut` folds them. */
function wing(root: V3, side: 1 | -1, beat: number, shut: number, sway: number): Shape[] {
  const s: Shape[] = [];
  const shaft = mat(0x141018, { shine: 0.4 });
  const plume = (k: number, row: number): Material => mat(row === 0 ? 0x2c2a3a : k % 2 ? 0x1c1a28 : 0x242232, { shine: 0.5, pattern: (u, v, w) => (Math.sin((u + w) * 60) > 0.75 ? -0.14 : (noise3(u * 18, v * 18, w * 18, 4) - 0.5) * 0.3) });
  const open = 1 - shut;
  // The arm of the wing: up and out, then forward to the wrist
  const elbow = add(root, [side * (0.2 + 0.24 * open), -0.16 - shut * 0.12, 0.34 + beat * 0.24 - shut * 0.06]);
  const wrist = add(elbow, [side * (0.12 + 0.5 * open), -0.04 - shut * 0.2, 0.22 + beat * 0.34 - shut * 0.1]);
  s.push({ k: 'tube', a: root, b: elbow, ra: 0.075, rb: 0.06, m: shaft, part: 40 });
  s.push({ k: 'tube', a: elbow, b: wrist, ra: 0.06, rb: 0.042, m: shaft, part: 40 });
  const along = (k: number): V3 => (k < 0.45 ? lerp3(root, elbow, k / 0.45) : lerp3(elbow, wrist, (k - 0.45) / 0.55));
  for (const [row, n, long, wide, back] of [[2, 11, 1.02, 0.062, -0.1], [1, 10, 0.62, 0.07, -0.05], [0, 9, 0.3, 0.066, 0]] as const) {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const from = add(along(0.06 + k * 0.94), [0, back, 0]);
      // Near the body the feathers hang down, at the tip they fan out
      const turn = (-1.72 + k * (0.5 + 1.15 * open)) + beat * 0.24 * k + Math.sin(sway + k * 4) * 0.05;
      const l = long * (0.62 + 0.52 * Math.sin((0.2 + k * 0.72) * Math.PI)) * (1 + 0.12 * k);
      const mid = add(from, [side * Math.cos(turn) * l * 0.55, back * 0.4 - 0.02, Math.sin(turn) * l * 0.55]);
      const tip = add(from, [side * Math.cos(turn - 0.1) * l, back * 0.7 - 0.03, Math.sin(turn - 0.1) * l]);
      const m = plume(i, row);
      s.push({ k: 'tube', a: from, b: mid, ra: wide * 0.8, rb: wide, m, part: 42 + row * 12 + i });
      s.push({ k: 'tube', a: mid, b: tip, ra: wide, rb: 0.012, m, part: 42 + row * 12 + i });
    }
  }
  return s;
}

export function fallenAngel(clip: string, t: number, frame: number): Shape[] {
  const TAU = Math.PI * 2;
  const wave = Math.sin(t * TAU);
  const air = clip === 'idle' || clip === 'walk' || clip === 'dive';
  const q: Pose =
    clip === 'dive' ? { frame, lean: 1.05, nod: -0.75, legL: [-0.55, 0.25], legR: [-0.4, 0.35], armL: [0.3, 0.7, 0.4], armR: [2.3, 0.1, 0.1] }
    : clip === 'strike' ? { frame, lean: 0.1 + 0.12 * frame, twist: 0.95 - frame * 0.62, legL: [0.45, 0.2], legR: [-0.5, 0.25], armL: [0.4, 0.7, 0.6], armR: [1.55, 1.15 - frame * 0.62, 0.15] }
    : clip === 'stoop' ? { frame, up: -0.2 * [0.7, 1, 0.45][frame]!, lean: [0.6, 1.05, 0.35][frame]!, nod: 0.2, legL: [0.7, 0.9], legR: [-0.15, 0.7], armL: [1.25, 0.05, 0.12], armR: [0.1, 0.4, 0.3] }
    : clip === 'raise' ? { frame, up: 0.012 * wave, lean: -0.1, nod: -0.22, legL: [0.16, 0.05], legR: [-0.14, 0.05], armL: [1.75 + 0.03 * wave, 0.42, 0.12], armR: [2.75 + 0.03 * wave, 0.28, 0.12] }
    : clip === 'windup' ? { frame, lean: 0.1, twist: 1.05 + 0.04 * frame, legL: [0.45, 0.2], legR: [-0.5, 0.25], armL: [0.4, 0.7, 0.6], armR: [1.6, 1.3, 0.2] }
    : clip === 'cast' ? { frame, up: 0.02 * wave, lean: -0.16, nod: -0.3, legL: [0.16, 0.05], legR: [-0.14, 0.05], armL: [1.1, 1.05 + 0.05 * wave, 0.2], armR: [1.1, 1.05 - 0.05 * wave, 0.2] }
    : clip === 'hurt' ? { frame, up: -0.42, lean: 0.5, nod: 0.3, twist: 0.12 * wave, legL: [0.9, 1.5], legR: [-0.1, 1.2], armL: [0.9, 0.2, 0.3], armR: [0.5, 0.3, 0.2] }
    : clip === 'death' ? { frame, up: -0.5 * Math.min(1, frame / 3), lean: 0.3 + 0.24 * frame, nod: 0.1 * frame, legL: [0.3 * frame, 0.5 * frame], legR: [0.05 * frame, 0.42 * frame], armL: [0.3, 0.6, 0.4], armR: [0.4, 0.5, 0.3] }
    : clip === 'stand' ? { frame, up: 0.012 * wave, legL: [0.12, 0.04], legR: [-0.1, 0.04], armL: [0.15, 0.3, 0.3], armR: [0.3, 0.35, 0.35] }
    : { frame, up: -wave * 0.07, lean: clip === 'walk' ? 0.35 : 0.1, nod: 0.05, legL: [-0.12, 0.35 + 0.06 * wave], legR: [0.1, 0.55 - 0.06 * wave], armL: [0.3, 0.45, 0.5], armR: [0.55, 0.4, 0.45] };
  const j = skeleton(BUILD, q);
  const plate = mat(0x2a2834, { shine: 0.95, pattern: (u, v, w) => (noise3(u * 7, v * 7, w * 7, 9) > 0.66 ? -0.2 : 0) });
  const dark = mat(0x18161f, { shine: 0.6 });
  const edge = mat(0x8a7a58, { shine: 0.9 });
  const skin = mat(0xd8d2dc, { soft: 0.2 });
  const hair = mat(0xe8e4ee, { pattern: (u, v, w) => (noise3(u * 40, v * 40, w * 9, 3) - 0.5) * 0.5 });
  const cloth = mat(0x3a1420, { pattern: (u, v, w) => (noise3(u * 12, v * 12, w * 8, 2) - 0.5) * 0.4 });
  const s: Shape[] = [];
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  const on = (p: V3): V3 => add(j.head, j.face(p));
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.1, rb: 0.075, m: dark, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.078, rb: 0.06, m: plate, part: 12 + i });
    s.push({ k: 'egg', c: add(j.knee[i], [0, 0.03, 0]), r: [0.08, 0.08, 0.1], m: edge, part: 14 + i });
    // In the air the toes point down
    s.push({ k: 'egg', c: add(j.foot[i], air ? [0, 0.04, -0.06] : [0, 0.07, 0]), r: air ? [0.06, 0.07, 0.13] : [0.065, 0.14, 0.055], m: plate, part: 16 + i });
    s.push({ k: 'egg', c: add(j.shoulder[i], [side * 0.03, 0, 0.04]), r: [0.14, 0.13, 0.11], m: plate, part: 20 + i });
    s.push({ k: 'tube', a: add(j.shoulder[i], [side * 0.08, -0.02, 0.1]), b: add(j.shoulder[i], [side * 0.26, -0.08, 0.26]), ra: 0.035, rb: 0.005, m: edge, part: 22 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.068, rb: 0.055, m: dark, part: 24 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.066, rb: 0.05, m: plate, part: 26 + i });
    s.push({ k: 'egg', c: j.hand[i], r: [0.05, 0.05, 0.055], m: dark, part: 28 + i });
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.155, 0.12, 0.12], m: dark, part: 15 });
  // Long strips of dark red over the legs
  for (const x of [-0.14, -0.05, 0.05, 0.14]) {
    const low = add(j.pelvis, [x * 1.5, (Math.abs(x) > 0.1 ? 0.02 : 0.13) - (air ? 0.16 : 0), -0.62 - (Math.abs(x) < 0.1 ? 0.06 : 0)]);
    s.push({ k: 'tube', a: add(j.pelvis, [x, 0.09, 0]), b: low, ra: 0.05, rb: 0.035, m: cloth, part: 17 });
  }
  s.push({ k: 'tube', a: j.pelvis, b: at([0, 0, -0.14]), ra: 0.13, rb: 0.15, m: dark, part: 18 });
  s.push({ k: 'egg', c: at([0, 0.01, 0]), r: [0.21, 0.15, 0.21], axes: j.bodyAxes, m: plate, part: 19 });
  // A sun on the breastplate, scratched out
  s.push({ k: 'tube', a: at([-0.09, 0.15, 0.1]), b: at([0.09, 0.155, -0.08]), ra: 0.012, rb: 0.012, m: edge, part: 21 });
  s.push({ k: 'tube', a: at([0.09, 0.15, 0.1]), b: at([-0.09, 0.155, -0.08]), ra: 0.012, rb: 0.012, m: edge, part: 21 });
  s.push({ k: 'tube', a: j.neck, b: j.head, ra: 0.058, rb: 0.06, m: skin, part: 29 });
  s.push({ k: 'egg', c: on([0, 0.01, 0.03]), r: [0.115, 0.13, 0.155], axes: j.faceAxes, m: skin, part: 30 });
  s.push({ k: 'egg', c: on([0, 0.045, -0.075]), r: [0.075, 0.085, 0.07], axes: j.faceAxes, m: skin, part: 30 });
  // Eyes like coals under a cold brow, and long white hair
  for (const x of [-1, 1]) {
    s.push({ k: 'dab', c: on([x * 0.045, 0.135, 0.03]), r: 0.022, m: glowing(0xff4a2a) });
    s.push({ k: 'tube', a: on([x * 0.085, 0.115, 0.068]), b: on([x * 0.02, 0.14, 0.05]), ra: 0.012, rb: 0.01, m: mat(0x6a6474), part: 31 });
    for (const [y, l, w] of [[-0.02, 0.44, 0.045], [-0.09, 0.56, 0.055], [0.05, 0.3, 0.032]] as const) s.push({ k: 'tube', a: on([x * 0.1, y, 0.09]), b: add(on([x * 0.13, y - 0.05, 0]), [x * 0.02 + wave * 0.02, -0.08, -l]), ra: w, rb: 0.012, m: hair, part: 32 });
  }
  s.push({ k: 'egg', c: on([0, -0.035, 0.085]), r: [0.125, 0.125, 0.125], axes: j.faceAxes, m: hair, part: 33 });
  // What is left of the halo: a ring of dull gold with a piece missing
  for (let i = 0; i < 11; i++) {
    const a = 0.5 + (i / 12) * TAU;
    const b = 0.5 + ((i + 1) / 12) * TAU;
    const r = 0.2;
    const p = (q2: number): V3 => on([Math.cos(q2) * r, -0.06 + Math.sin(q2) * r * 0.45, 0.31 + Math.sin(q2) * 0.05]);
    s.push({ k: 'tube', a: p(a), b: p(b), ra: 0.014, rb: 0.014, m: i % 4 ? edge : glowing(0xffb45a), part: 34 });
  }
  const beat = clip === 'dive' ? 0.35 : clip === 'raise' ? 0.95 + 0.06 * wave : clip === 'stoop' ? 0.2 : clip === 'strike' ? 0.6 - frame * 0.2 : clip === 'stand' ? 0.35 + 0.06 * wave : clip === 'cast' ? 1.05 + 0.1 * wave : clip === 'windup' ? 0.7 : clip === 'hurt' ? 0.1 + 0.1 * wave : clip === 'death' ? 0.5 - frame * 0.16 : wave * 0.9;
  const shut = clip === 'dive' ? 0.72 : clip === 'stoop' ? 0.4 : clip === 'stand' ? 0.22 : clip === 'hurt' ? 0.3 : clip === 'death' ? 0.12 * frame : 0;
  for (const side of [1, -1] as const) s.push(...wing(at([side * 0.08, -0.13, 0.1]), side, beat, shut, t * TAU));
  // The sword: as long as a man
  const hand = j.hand[1];
  const dir: V3 = clip === 'dive' ? [-0.05, 0.75, -0.66] : clip === 'strike' ? ([[-0.85, 0.35, 0.4], [-0.5, 0.85, 0.12], [0.45, 0.88, 0.0], [0.95, 0.3, -0.1]] as const)[frame]! : clip === 'raise' ? [-0.1, 0.05, 1] : clip === 'windup' ? [-0.9, 0.2, 0.4] : clip === 'cast' ? [-0.7, 0.2, 0.7] : clip === 'stoop' ? [-0.5, -0.4, -0.55] : [-0.34, 0.42, -0.62];
  const n = Math.hypot(dir[0], dir[1], dir[2]);
  const d: V3 = [dir[0] / n, dir[1] / n, dir[2] / n];
  const go = (k: number): V3 => add(hand, [d[0] * k, d[1] * k, d[2] * k]);
  const steel = mat(0x9aa0b4, { shine: 1 });
  s.push({ k: 'tube', a: go(-0.16), b: go(0.04), ra: 0.022, rb: 0.022, m: mat(0x4a2a24), part: 36 });
  s.push({ k: 'egg', c: go(-0.18), r: [0.032, 0.032, 0.032], m: edge, part: 37 });
  const cross: V3 = Math.abs(d[2]) > 0.8 ? [1, 0, 0] : [d[1], -d[0], 0];
  s.push({ k: 'tube', a: add(go(0.05), [cross[0] * 0.13, cross[1] * 0.13, 0]), b: add(go(0.05), [-cross[0] * 0.13, -cross[1] * 0.13, 0]), ra: 0.022, rb: 0.022, m: edge, part: 37 });
  s.push({ k: 'tube', a: go(0.06), b: go(1.05), ra: 0.034, rb: 0.02, m: steel, part: 38 });
  s.push({ k: 'tube', a: go(1.05), b: go(1.16), ra: 0.02, rb: 0.004, m: steel, part: 38 });
  if (clip === 'raise' || clip === 'stoop' || (clip === 'strike' && frame > 1)) s.push({ k: 'tube', a: go(0.35), b: go(1.1), ra: 0.028, rb: 0.012, m: GORE, part: 39 });
  if (clip === 'raise' || (clip === 'stoop' && frame === 2)) s.push(...severed(add(j.hand[0], [0, 0.02, -0.02]), 1.12));
  return wholeBody(s, q, 1.1);
}

/** The head on its own, turning in the air. */
export const headAlone = (t: number): Shape[] => place(severed([0, 0, 0.2]), (p) => yaw(p, t * Math.PI * 2));
