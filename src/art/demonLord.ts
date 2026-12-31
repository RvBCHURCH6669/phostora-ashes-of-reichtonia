import { add, GLOW, glowing, lerp3, mat, type Material, type Shape, type V3 } from './bake';
import { bone, IRON, skull, teeth } from './flesh';
import { noise3 } from './noise';
import { skeleton, wholeBody, type Build, type Clip, type Pose } from './skeleton';

/** The one who comes for the gate. Four times as tall as a man, and it has all the time in the world. */
export const LORD_CLIPS: Record<string, Clip> = {
  idle: { frames: 4, fps: 3, loop: true },
  walk: { frames: 6, fps: 5, loop: true },
  windup: { frames: 2, fps: 4, loop: true },
  attack: { frames: 3, fps: 9, loop: false },
  cast: { frames: 3, fps: 8, loop: true },
  hurt: { frames: 1, fps: 6, loop: false },
  death: { frames: 5, fps: 4, loop: false },
};
const BUILD: Build = {
  hip: 0.92, hipWide: 0.17, thigh: 0.46, shin: 0.45, torso: 0.5, neck: 0.17, head: 0.2,
  shoulderWide: 0.43, shoulderUp: 0.1, upperArm: 0.42, foreArm: 0.42, hunch: 0.14,
};
const HORN = mat(0x241820, { shine: 0.55, pattern: (u) => (Math.sin(u * 70) > 0.6 ? -0.18 : 0) });
/** Armour grown over an oven. */
const slag = (colour: number, seed: number, hot = 0.05): Material => mat(colour, {
  shine: 0.7, glowColour: 0xff6420,
  pattern: (u, v, w) => {
    const n = noise3(u * 7, v * 7, w * 7, seed);
    return Math.abs(n - 0.5) < hot * 0.34 ? GLOW + 0.9 : (n - 0.5) * 0.4;
  },
});

function pose(clip: string, t: number, frame: number): Pose {
  const s = Math.sin(t * Math.PI * 2);
  const c = Math.cos(t * Math.PI * 2);
  switch (clip) {
    case 'walk':
      return { frame, up: Math.abs(c) * 0.04, twist: s * 0.14, legL: [s * 0.46, c > 0 ? 0.5 * c : 0.08], legR: [-s * 0.46, c < 0 ? -0.5 * c : 0.08], armL: [-s * 0.3 + 0.2, 0.36, 0.5], armR: [s * 0.18 + 0.3, 0.3, 0.45] };
    case 'windup':
      return { frame, up: 0.03, lean: -0.3, nod: 0.1, legL: [0.3, 0.2], legR: [-0.32, 0.25], armL: [1.0, 0.7, 0.6], armR: [2.7 + frame * 0.07, 0.22, 0.45] };
    case 'attack': {
      const k = [0.5, 1, 0.94][frame]!;
      return { frame, up: -0.12 * k, lean: 0.42 * k, twist: -0.3 * k, legL: [0.5, 0.42], legR: [-0.42, 0.3], armL: [0.2, 0.8, 0.5], armR: [2.6 - 1.9 * k, 0.1, 0.2] };
    }
    case 'cast':
      return { frame, up: 0.02 * s, lean: 0.24, nod: -0.24, legL: [0.34, 0.24], legR: [-0.3, 0.24], armL: [0.7, 0.9, 0.7 + s * 0.06], armR: [0.5, 0.8, 0.5] };
    case 'hurt':
      return { frame, lean: -0.24, nod: 0.3, legL: [0.24, 0.24], legR: [-0.24, 0.24], armL: [0.5, 0.8, 0.8], armR: [0.3, 0.7, 0.5] };
    case 'death': {
      const k = Math.min(1, frame / 3.6);
      return { frame, up: -0.3 * k, lean: 0.5 * k, nod: 0.3 * k, legL: [0.9 * k, 1.5 * k], legR: [0.2 * k, 1.5 * k], armL: [0.6, 0.5, 0.6], armR: [0.6, 0.4, 0.4] };
    }
    default:
      return { frame, up: 0.014 * s, lean: 0.02 * s, armL: [0.22, 0.42 + 0.02 * s, 0.6], armR: [0.35, 0.32, 0.45], legL: [0.14, 0.12], legR: [-0.14, 0.12] };
  }
}

/** Wings that have been on fire for a thousand years: long black bones and the rags of what was between them. */
function wing(root: V3, side: 1 | -1, open: number, sway: number): Shape[] {
  const s: Shape[] = [];
  const spar = mat(0x2a1c22, { shine: 0.4 });
  const web = mat(0x5a1a24, { glowColour: 0xff5a1e, pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 6) > 0.72 ? GLOW + 0.5 : (noise3(u * 13, v * 13, w * 13, 3) - 0.5) * 0.6) });
  const elbow = add(root, [side * (0.3 + 0.18 * open), -0.2, 0.5 + 0.12 * open]);
  const wrist = add(elbow, [side * (0.34 + 0.34 * open), -0.1, 0.36 + 0.1 * open + sway * 0.05]);
  s.push({ k: 'tube', a: root, b: elbow, ra: 0.1, rb: 0.075, m: spar, part: 40 }, { k: 'tube', a: elbow, b: wrist, ra: 0.075, rb: 0.05, m: spar, part: 40 }, { k: 'tube', a: wrist, b: add(wrist, [side * 0.06, 0, 0.26]), ra: 0.05, rb: 0.008, m: HORN, part: 40 });
  const tips: V3[] = [[0.86, -0.12, 0.06], [0.74, -0.16, -0.62], [0.42, -0.2, -1.08], [0.04, -0.2, -1.2]].map(([x, y, z], i) => add(wrist, [side * x! * (0.62 + 0.42 * open), y!, z! + sway * 0.06 * (i + 1)]));
  tips.forEach((tip, i) => {
    const from = i < 3 ? wrist : elbow;
    s.push({ k: 'tube', a: from, b: tip, ra: 0.042, rb: 0.012, m: spar, part: 41 + i });
    const next = tips[i + 1] ?? add(root, [side * 0.1, -0.24, -0.5]);
    // Rags, hung in rows, with holes between them
    for (let k = 1; k < 6; k++) {
      const a = lerp3(from, tip, k / 6);
      const b = lerp3(i < 2 ? wrist : elbow, next, (k / 6) * (0.86 + 0.1 * Math.sin(i * 3 + k)));
      if ((i * 3 + k) % 7 === 3) continue;
      s.push({ k: 'tube', a, b, ra: 0.055 + k * 0.007, rb: 0.05 + k * 0.007, m: web, part: 46 + i });
    }
  });
  return s;
}

export function demonLord(clip: string, t: number, frame: number): Shape[] {
  const q = pose(clip, t, frame);
  const j = skeleton(BUILD, { ...q, nod: (q.nod ?? 0) - 0.16 });
  const plate = slag(0x261c26, 9);
  const dark = slag(0x18111a, 4, 0.034);
  const pale = bone(7, 0.2, 5);
  const black = mat(0x0a0508);
  // Bone that has been in the fire for so long that it is coal
  const coal = mat(0x4a3834, { shine: 0.3, pattern: (u, v, w) => (noise3(u * 22, v * 22, w * 22, 5) - 0.5) * 0.4 });
  const hot = glowing(0xff7a26);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  const sway = Math.sin(frame * 1.3);
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.19, rb: 0.13, m: dark, part: 10 + i });
    s.push({ k: 'egg', c: add(j.knee[i], [0, 0.05, 0]), r: [0.15, 0.16, 0.14], m: plate, part: 12 + i }, { k: 'tube', a: add(j.knee[i], [0, 0.12, 0.05]), b: add(j.knee[i], [0, 0.32, 0.2]), ra: 0.06, rb: 0.008, m: HORN, part: 12 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.14, rb: 0.12, m: plate, part: 14 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.1, 0]), r: [0.15, 0.22, 0.09], m: dark, part: 16 + i });
    for (const x of [-0.09, 0, 0.09]) s.push({ k: 'tube', a: add(j.foot[i], [x, 0.26, -0.01]), b: add(j.foot[i], [x * 1.2, 0.38, -0.05]), ra: 0.045, rb: 0.008, m: HORN, part: 16 + i });
    // Shoulders like the gables of a burning house, with the skulls of kings on them
    s.push({ k: 'egg', c: add(j.shoulder[i], [side * 0.06, 0, 0.07]), r: [0.29, 0.26, 0.22], m: plate, part: 20 + i });
    for (const [x, y, l] of [[0.05, 0.04, 0.42], [0.2, 0, 0.34], [0.28, -0.06, 0.2]] as const) s.push({ k: 'tube', a: add(j.shoulder[i], [side * x, y, 0.2]), b: add(j.shoulder[i], [side * (x + l * 0.62), y - 0.05, 0.2 + l]), ra: 0.07, rb: 0.008, m: HORN, part: 22 + i });
    s.push(...skull(add(j.shoulder[i], [side * 0.12, 0.23, 0.02]), 0.1, (p) => p, 24 + i));
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.14, rb: 0.12, m: dark, part: 26 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.17, rb: 0.12, m: plate, part: 28 + i });
    s.push({ k: 'tube', a: add(j.elbow[i], [0, -0.05, 0]), b: add(j.elbow[i], [side * 0.08, -0.26, 0.12]), ra: 0.055, rb: 0.008, m: HORN, part: 28 + i });
    s.push({ k: 'egg', c: j.hand[i], r: [0.12, 0.12, 0.12], m: dark, part: 30 + i });
    // Horns: two that sweep out and up, two more behind them
    const h1 = on([side * 0.15, -0.02, 0.12]);
    const h2 = on([side * 0.42, -0.08, 0.2]);
    const h3 = on([side * 0.5, 0.02, 0.5]);
    s.push({ k: 'tube', a: h1, b: h2, ra: 0.085, rb: 0.066, m: HORN, part: 54 }, { k: 'tube', a: h2, b: h3, ra: 0.066, rb: 0.036, m: HORN, part: 54 }, { k: 'tube', a: h3, b: on([side * 0.42, 0.1, 0.74]), ra: 0.036, rb: 0.006, m: HORN, part: 54 });
    s.push({ k: 'tube', a: on([side * 0.1, -0.1, 0.16]), b: on([side * 0.2, -0.24, 0.48]), ra: 0.05, rb: 0.006, m: HORN, part: 55 });
  }
  // Claws on the empty hand
  for (const x of [-0.09, -0.03, 0.03, 0.09]) s.push({ k: 'tube', a: add(j.hand[0], [x, 0.08, -0.05]), b: add(j.hand[0], [x * 1.3, 0.2, -0.2]), ra: 0.036, rb: 0.007, m: pale, part: 32 });
  // Hips: chains, and what hangs on them
  s.push({ k: 'egg', c: j.pelvis, r: [0.28, 0.21, 0.2], m: dark, part: 15 });
  for (const x of [-0.2, -0.07, 0.07, 0.2]) s.push({ k: 'tube', a: add(j.pelvis, [x, 0.17, 0]), b: add(j.pelvis, [x * 1.25 + sway * 0.015, 0.24, -0.5 + Math.abs(x) * 0.4]), ra: 0.085, rb: 0.05, m: plate, part: 17 });
  for (const [x, z] of [[-0.24, -0.34], [0.26, -0.42], [0.02, -0.6]] as const) s.push({ k: 'tube', a: add(j.pelvis, [x * 0.8, 0.22, 0.02]), b: add(j.pelvis, [x + sway * 0.03, 0.3, z]), ra: 0.022, rb: 0.022, m: IRON, part: 18 }, ...skull(add(j.pelvis, [x + sway * 0.03, 0.31, z - 0.08]), 0.08, (p) => p, 19));
  // The chest is an oven with its door open, and somebody is still in there
  s.push({ k: 'egg', c: at([0, 0, -0.24]), r: [0.29, 0.23, 0.26], axes: j.bodyAxes, m: dark, part: 34 });
  s.push({ k: 'egg', c: at([0, 0, 0.02]), r: [0.41, 0.28, 0.32], axes: j.bodyAxes, m: plate, part: 35 });
  s.push({ k: 'egg', c: at([0, 0.22, -0.04]), r: [0.17, 0.08, 0.21], axes: j.bodyAxes, m: hot, part: 36 });
  for (const x of [-0.12, -0.04, 0.04, 0.12]) s.push({ k: 'tube', a: at([x * 1.15, 0.27, 0.14]), b: at([x, 0.29, -0.22]), ra: 0.026, rb: 0.02, m: pale, part: 37 });
  s.push(...skull(at([0.02, 0.24, 0.0]), 0.085, (p) => p, 38, mat(0x1c0e10)));
  s.push({ k: 'egg', c: at([0, 0.05, 0.28]), r: [0.3, 0.2, 0.09], axes: j.bodyAxes, m: slag(0x5a3a2a, 12, 0.03), part: 39 });
  const open = clip === 'cast' || clip === 'windup' ? 1 : clip === 'death' || clip === 'hurt' ? 0.1 : 0.55;
  for (const side of [1, -1] as const) s.push(...wing(at([side * 0.2, -0.24, 0.14]), side, open, clip === 'walk' || clip === 'idle' ? Math.sin(t * Math.PI * 2) : 0));
  // The face: a long black skull under a brow of iron, with the oven behind the eyes and between the teeth
  const gape = clip === 'cast' ? 0.13 : clip === 'attack' ? 0.09 : 0.035;
  s.push({ k: 'egg', c: on([0, -0.02, 0.06]), r: [0.2, 0.21, 0.21], axes: j.faceAxes, m: plate, part: 50 });
  s.push({ k: 'egg', c: on([0, 0.1, 0.02]), r: [0.15, 0.13, 0.14], axes: j.faceAxes, m: coal, part: 51 });
  s.push({ k: 'egg', c: on([0, 0.17, -0.09]), r: [0.095, 0.1, 0.075], axes: j.faceAxes, m: coal, part: 51 });
  s.push({ k: 'box', c: on([0, 0.19, -0.165 - gape * 0.4]), r: [0.08, 0.05, 0.02 + gape * 0.5], axes: j.faceAxes, m: hot, part: 52 });
  s.push({ k: 'egg', c: on([0, 0.15, -0.22 - gape]), r: [0.1, 0.12, 0.05], axes: j.faceAxes, m: coal, part: 53 });
  s.push(...teeth(on([-0.08, 0.25, -0.14]), on([0.08, 0.25, -0.14]), 6, j.face([0, 0.02, -0.075]), 0.022, 56), ...teeth(on([-0.075, 0.24, -0.2 - gape]), on([0.075, 0.24, -0.2 - gape]), 5, j.face([0, 0.02, 0.07]), 0.022, 57));
  for (const x of [-1, 1]) {
    s.push({ k: 'egg', c: on([x * 0.07, 0.2, 0.03]), r: [0.05, 0.035, 0.036], axes: j.faceAxes, m: black, part: 58 }, { k: 'dab', c: on([x * 0.066, 0.25, 0.028]), r: 0.036, m: glowing(0xffc02a) });
    // Brows like the edge of an axe
    s.push({ k: 'tube', a: on([x * 0.015, 0.25, 0.055]), b: on([x * 0.17, 0.19, 0.14]), ra: 0.036, rb: 0.03, m: plate, part: 59 });
    s.push({ k: 'dab', c: on([x * 0.02, 0.27, -0.06]), r: 0.014, m: black });
    // Tusks
    s.push({ k: 'tube', a: on([x * 0.1, 0.2, -0.2 - gape]), b: on([x * 0.15, 0.27, -0.06]), ra: 0.028, rb: 0.006, m: pale, part: 59 });
  }
  // A crown of small flames
  for (const x of [-0.12, -0.04, 0.04, 0.12]) s.push({ k: 'flame', c: on([x, -0.04, 0.2 - Math.abs(x) * 0.4]), size: 0.3 - Math.abs(x), frame: frame + x * 20, part: 60 });
  // A blade as long as a cart, with a river of fire down its middle
  const hand = j.hand[1];
  const dir: V3 = clip === 'windup' ? [-0.25, -0.2, 0.95] : clip === 'attack' ? [0.1, 0.92, -0.36 + frame * 0.05] : clip === 'cast' ? [-0.6, 0.1, -0.8] : clip === 'death' ? [-0.4, 0.8, -0.4] : [-0.34, 0.3, -0.72];
  const long = 1.42;
  const tip = add(hand, [dir[0] * long, dir[1] * long, Math.max(dir[2] * long, -hand[2] + 0.02)]);
  const steel = mat(0x4c4654, { shine: 0.9 });
  s.push({ k: 'tube', a: add(hand, [-dir[0] * 0.24, -dir[1] * 0.24, -dir[2] * 0.24]), b: hand, ra: 0.04, rb: 0.04, m: IRON, part: 61 });
  s.push({ k: 'tube', a: add(hand, [-0.2, 0, 0.02]), b: add(hand, [0.2, 0, 0.02]), ra: 0.05, rb: 0.03, m: HORN, part: 62 });
  for (const w of [-0.05, 0, 0.05]) s.push({ k: 'tube', a: add(hand, [w, 0, 0]), b: add(tip, [w * 0.3, 0, 0]), ra: 0.07, rb: 0.026, m: steel, part: 63 });
  s.push({ k: 'tube', a: lerp3(hand, tip, 0.1), b: lerp3(hand, tip, 0.94), ra: 0.034, rb: 0.016, m: hot, part: 64 });
  for (const k of [0.25, 0.45, 0.65, 0.82]) s.push({ k: 'tube', a: lerp3(hand, tip, k), b: add(lerp3(hand, tip, k + 0.05), [k * 10 % 2 < 1 ? 0.16 : -0.16, 0.02, 0.02]), ra: 0.045, rb: 0.006, m: steel, part: 65 });
  return wholeBody(s, q, 1.1);
}
