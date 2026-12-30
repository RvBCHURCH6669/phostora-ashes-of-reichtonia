import { add, GLOW, glowing, lerp3, mat, type Material, type Shape, type V3 } from './bake';
import { bone, deadArm, deadSkin, GORE, guts, IRON, muscle, PIT, skull, teeth } from './flesh';
import { noise3 } from './noise';
import { skeleton, wholeBody, type Build, type Clip, type Pose } from './skeleton';

// The ranks of the Burning Legion: line infantry, fliers, witches and giants.

const HORN = mat(0x2a1a24, { shine: 0.4 });
/** Black iron, cracked from the heat inside. */
const cracked = (colour: number, seed: number, much = 0.055): Material => mat(colour, {
  shine: 0.75, glowColour: 0xff6a24,
  pattern: (u, v, w) => {
    const n = noise3(u * 9, v * 9, w * 9, seed);
    if (Math.abs(n - 0.5) < much * 0.32) return GLOW + 0.9;
    return (n - 0.5) * 0.36;
  },
});
const rag = (colour: number): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 14, v * 14, w * 10, 8) - 0.5) * 0.45 });

const SOLDIER: Build = {
  hip: 0.76, hipWide: 0.13, thigh: 0.37, shin: 0.36, torso: 0.38, neck: 0.15, head: 0.17,
  shoulderWide: 0.33, shoulderUp: 0.08, upperArm: 0.32, foreArm: 0.32, hunch: 0.16,
};

/** Line infantry. Nobody is left inside the armour, only what drives it. */
export function burningLegion(q: Pose): Shape[] {
  const j = skeleton(SOLDIER, { ...q, nod: (q.nod ?? 0) - 0.12, armL: [1.05, 0.1, 0.75], armR: q.armR && q.armR[0] > 1 ? q.armR : [0.4, 0.3, 0.75] });
  const plate = cracked(0x38303e, 3);
  const dark = cracked(0x261f2a, 7, 0.04);
  const brass = mat(0x9a6a34, { shine: 0.7 });
  const cape = rag(0x7a1420);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  const f = q.frame ?? 0;
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.105, rb: 0.085, m: dark, part: 10 + i });
    s.push({ k: 'egg', c: add(j.knee[i], [0, 0.03, 0]), r: [0.095, 0.1, 0.09], m: plate, part: 12 + i });
    s.push({ k: 'tube', a: add(j.knee[i], [0, 0.06, 0.02]), b: add(j.knee[i], [0, 0.22, 0.09]), ra: 0.04, rb: 0.006, m: HORN, part: 12 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.09, rb: 0.082, m: plate, part: 14 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.07, -0.005]), r: [0.09, 0.17, 0.07], m: dark, part: 16 + i });
    // Shoulders that could stop a cart, with two horns each
    s.push({ k: 'egg', c: add(j.shoulder[i], [side * 0.04, 0, 0.05]), r: [0.2, 0.18, 0.16], m: plate, part: 20 + i });
    for (const [x, z, l] of [[0.1, 0.12, 0.2], [0.16, 0.02, 0.15]] as const) s.push({ k: 'tube', a: add(j.shoulder[i], [side * x, 0, z]), b: add(j.shoulder[i], [side * (x + l * 0.7), -0.03, z + l]), ra: 0.045, rb: 0.007, m: HORN, part: 22 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.085, rb: 0.075, m: dark, part: 24 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.095, rb: 0.075, m: plate, part: 26 + i });
    s.push({ k: 'egg', c: j.hand[i], r: [0.07, 0.07, 0.07], m: dark, part: 26 + i });
    // Horns that sweep back and up
    const h1 = on([side * 0.17, -0.02, 0.1]);
    const h2 = on([side * 0.32, -0.08, 0.2]);
    s.push({ k: 'tube', a: h1, b: h2, ra: 0.06, rb: 0.045, m: HORN, part: 32 });
    s.push({ k: 'tube', a: h2, b: on([side * 0.3, -0.04, 0.42]), ra: 0.045, rb: 0.007, m: HORN, part: 32 });
    s.push({ k: 'dab', c: on([side * 0.072, 0.185, 0.02]), r: 0.036, m: glowing(0xffb03a) });
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.18, 0.14, 0.13], m: dark, part: 15 });
  // Hanging plates and a torn cape
  for (const x of [-0.11, 0, 0.11]) s.push({ k: 'tube', a: add(j.pelvis, [x, 0.12, 0]), b: add(j.pelvis, [x * 1.2, 0.17, -0.3 - (x ? 0 : 0.08)]), ra: 0.065, rb: 0.055, m: x ? plate : cape, part: 17 });
  for (const x of [-0.2, -0.07, 0.07, 0.2]) s.push({ k: 'tube', a: at([x, -0.17, 0.12]), b: [x * 1.5 + Math.sin(f * 1.4 + x * 9) * 0.05, -0.34 - (q.cloak ?? 0) * 1.2, 0.2 + Math.abs(x) * 0.6], ra: 0.095, rb: 0.06, m: cape, part: 18 });
  s.push({ k: 'egg', c: at([0, -0.02, -0.17]), r: [0.19, 0.15, 0.16], axes: j.bodyAxes, m: dark, part: 19 });
  s.push({ k: 'egg', c: at([0, 0, 0.02]), r: [0.27, 0.19, 0.24], axes: j.bodyAxes, m: plate, part: 21 });
  // A furnace door where the heart was
  for (const x of [-0.06, 0, 0.06]) s.push({ k: 'tube', a: at([x, 0.18, 0.09]), b: at([x * 0.8, 0.19, -0.08]), ra: 0.018, rb: 0.014, m: glowing(0xff7a24), part: 23 });
  s.push({ k: 'egg', c: at([0, 0.05, 0.21]), r: [0.2, 0.15, 0.06], axes: j.bodyAxes, m: brass, part: 28 });
  // The helm: a slit, and a beard of spikes
  s.push({ k: 'egg', c: on([0, 0, 0.03]), r: [0.18, 0.19, 0.2], axes: j.faceAxes, m: plate, part: 30 });
  s.push({ k: 'box', c: on([0, 0.16, 0.02]), r: [0.13, 0.045, 0.02], axes: j.faceAxes, m: PIT, part: 31 });
  s.push({ k: 'box', c: on([0, 0.18, -0.07]), r: [0.022, 0.03, 0.09], axes: j.faceAxes, m: brass, part: 33 });
  for (const x of [-0.1, -0.035, 0.035, 0.1]) s.push({ k: 'tube', a: on([x, 0.14, -0.1]), b: on([x * 1.2, 0.17, -0.27]), ra: 0.032, rb: 0.006, m: HORN, part: 34 });
  s.push({ k: 'flame', c: on([0, -0.05, 0.2]), size: 0.36, frame: f, part: 60 });
  // A tower shield of spiked iron, with something burning in the middle
  const S = add(j.hand[0], [0.03, 0.14, -0.05]);
  s.push({ k: 'box', c: S, r: [0.24, 0.035, 0.34], m: dark, part: 40 });
  s.push({ k: 'box', c: add(S, [0, 0.02, 0]), r: [0.2, 0.035, 0.3], m: plate, part: 41 });
  for (const [x, z] of [[0.2, 0.34], [-0.2, 0.34], [0, 0.38], [0.2, -0.34], [-0.2, -0.34]] as const) s.push({ k: 'tube', a: add(S, [x, 0, z * 0.9]), b: add(S, [x * 1.3, 0.05, z * 1.35]), ra: 0.035, rb: 0.006, m: HORN, part: 42 });
  s.push({ k: 'egg', c: add(S, [0, 0.055, 0.02]), r: [0.1, 0.03, 0.12], m: brass, part: 43 });
  for (const x of [-1, 1]) s.push({ k: 'tube', a: add(S, [x * 0.03, 0.09, 0.06]), b: add(S, [x * 0.07, 0.09, 0.0]), ra: 0.022, rb: 0.012, m: glowing(0xffa02a), part: 44 });
  // A blade with teeth
  const hand = j.hand[1];
  const up = q.armR && q.armR[0] > 1.6 ? 1 : 0.35;
  const dir: V3 = [-0.12, 1 - up * 0.65, 0.35 + up * 0.7];
  const tip = add(hand, [dir[0] * 0.72, dir[1] * 0.72, dir[2] * 0.72]);
  s.push({ k: 'tube', a: add(hand, [0, -0.08, -0.06]), b: hand, ra: 0.03, rb: 0.03, m: brass, part: 45 });
  s.push({ k: 'tube', a: hand, b: tip, ra: 0.055, rb: 0.03, m: mat(0x5a5464, { shine: 0.9 }), part: 46 });
  s.push({ k: 'tube', a: lerp3(hand, tip, 0.12), b: tip, ra: 0.02, rb: 0.012, m: glowing(0xff8a2a), part: 47 });
  for (const k of [0.3, 0.55, 0.8]) s.push({ k: 'tube', a: lerp3(hand, tip, k), b: add(lerp3(hand, tip, k), [0.02, dir[2] * 0.1, -dir[1] * 0.14]), ra: 0.032, rb: 0.005, m: mat(0x5a5464, { shine: 0.9 }), part: 46 });
  return wholeBody(s, q, 0.85);
}

/** Moves of something that hangs in the air. */
export const FLY_CLIPS: Record<string, Clip> = {
  idle: { frames: 6, fps: 10, loop: true },
  walk: { frames: 6, fps: 13, loop: true },
  windup: { frames: 2, fps: 6, loop: true },
  dive: { frames: 2, fps: 10, loop: true },
  attack: { frames: 3, fps: 10, loop: false },
  hurt: { frames: 1, fps: 6, loop: false },
  death: { frames: 5, fps: 8, loop: false },
};
const FIEND: Build = {
  hip: 0.62, hipWide: 0.08, thigh: 0.3, shin: 0.32, torso: 0.34, neck: 0.16, head: 0.17,
  shoulderWide: 0.2, shoulderUp: 0.06, upperArm: 0.3, foreArm: 0.34, hunch: 0.35,
};

/** A flier: all ribs and wings, with a mouth instead of a face. */
export function wingedFiend(clip: string, t: number, frame: number): Shape[] {
  const TAU = Math.PI * 2;
  const air = clip === 'idle' || clip === 'walk' || clip === 'windup' || clip === 'dive';
  const beat = clip === 'dive' ? -0.1 : clip === 'windup' ? 0.85 + frame * 0.1 : clip === 'attack' ? 0.5 - frame * 0.3 : clip === 'death' ? -0.5 : Math.sin(t * TAU);
  const q: Pose = clip === 'death'
    ? { frame, fall: Math.min(1, (frame / 3.4) ** 2), armL: [0.4, 0.8, 0.3], armR: [0.4, 0.8, 0.3], legL: [0.3, 0.3], legR: [0.1, 0.4] }
    : clip === 'dive'
      ? { frame, lean: 0.95, nod: -0.4, legL: [-0.5, 0.3], legR: [-0.4, 0.4], armL: [2.0, 0.15, 0.2], armR: [2.0, 0.15, 0.2] }
      : clip === 'attack'
        ? { frame, lean: 0.35, legL: [0.6 - frame * 0.2, 0.5], legR: [-0.2, 0.5], armL: [2.0 - frame * 0.8, 0.3, 0.4], armR: [2.3 - frame * 0.9, 0.3, 0.4] }
        : clip === 'hurt'
          ? { frame, lean: -0.3, legL: [0.4, 0.8], legR: [0.2, 0.8], armL: [0.5, 0.8, 0.6], armR: [0.5, 0.8, 0.6] }
          : { frame, up: -beat * 0.05, lean: clip === 'walk' ? 0.5 : 0.25, legL: [-0.35 + beat * 0.08, 0.7], legR: [-0.15 - beat * 0.08, 0.95], armL: [0.9 + (clip === 'windup' ? 0.7 : 0), 0.35, 0.8], armR: [0.7 + (clip === 'windup' ? 0.8 : 0), 0.35, 0.9] };
  const j = skeleton(FIEND, { ...q, nod: (q.nod ?? 0) - 0.3 });
  const skin = deadSkin(0x8a7a90, 13, 0.3, 4);
  const raw = muscle(0x8c1c34, 5, 6, 0, false);
  const spar = bone(4, 0.2, 3);
  const web = mat(0x7a2434, { stain: undefined, pattern: (u, v, w) => (noise3(u * 11, v * 11, w * 11, 3) - 0.5) * 0.5 });
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.07, rb: 0.04, m: raw, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.038, rb: 0.028, m: skin, part: 10 + i });
    for (const x of [-0.05, 0, 0.05]) s.push({ k: 'tube', a: j.foot[i], b: add(j.foot[i], [x * 1.4, 0.13, air ? -0.09 : -0.02]), ra: 0.024, rb: 0.006, m: HORN, part: 12 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.055, rb: 0.036, m: skin, part: 20 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.036, rb: 0.03, m: raw, part: 20 + i });
    for (const x of [-0.06, 0, 0.06]) s.push({ k: 'tube', a: j.hand[i], b: add(j.hand[i], [x, 0.13, -0.1]), ra: 0.024, rb: 0.005, m: HORN, part: 22 + i });
    // The wing: an arm, a wrist with a claw, three long fingers, and skin stretched between them
    const shut = clip === 'dive' ? 0.45 : clip === 'attack' ? 0.8 : 1;
    const root = at([side * 0.09, -0.12, 0.08]);
    const elbow = at([side * 0.42 * shut, -0.24, 0.24 + beat * 0.26]);
    const wrist = at([side * 0.82 * shut, -0.2 - (1 - shut) * 0.4, 0.3 + beat * 0.52]);
    const tips = [[1.3, -0.24, 0.12], [1.08, -0.42, -0.22], [0.72, -0.46, -0.42]].map(([x, y, z]) => at([side * x! * shut, y! - (1 - shut) * 0.7, z! + beat * (x! * 0.52)]));
    s.push({ k: 'tube', a: root, b: elbow, ra: 0.05, rb: 0.036, m: spar, part: 30 });
    s.push({ k: 'tube', a: elbow, b: wrist, ra: 0.036, rb: 0.028, m: spar, part: 30 });
    s.push({ k: 'tube', a: wrist, b: add(wrist, [side * 0.03, 0.06, 0.16]), ra: 0.028, rb: 0.005, m: HORN, part: 31 });
    for (const p of tips) s.push({ k: 'tube', a: wrist, b: p, ra: 0.024, rb: 0.008, m: spar, part: 30 });
    const low = at([side * 0.12, -0.2, -0.3]);
    const edge = [...tips, low];
    for (let e = 0; e < 3; e++) {
      const a = edge[e]!;
      const b = edge[e + 1]!;
      const from = e < 2 ? wrist : elbow;
      for (let n = 0; n <= 5; n++) {
        const k = n / 5;
        // The edge hangs through between the fingers, and there are holes in it
        const p = add(lerp3(a, b, k), [0, 0.02, 0.13 * Math.sin(k * Math.PI)]);
        if (e === 1 && n === 3) continue;
        s.push({ k: 'tube', a: lerp3(from, e < 2 ? from : root, e < 2 ? 0 : k * 0.8), b: p, ra: 0.034, rb: 0.05, m: web, part: 32 + e });
      }
    }
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.1, 0.09, 0.1], m: raw, part: 15 });
  s.push({ k: 'tube', a: j.pelvis, b: at([0, 0, -0.1]), ra: 0.075, rb: 0.1, m: raw, part: 16 });
  s.push({ k: 'egg', c: at([0, 0, 0]), r: [0.17, 0.12, 0.18], axes: j.bodyAxes, m: skin, part: 17 });
  for (let i = 0; i < 4; i++) s.push({ k: 'tube', a: at([-0.13, 0.08, 0.09 - i * 0.065]), b: at([0.13, 0.08, 0.09 - i * 0.065]), ra: 0.02, rb: 0.02, m: spar, part: 18 });
  // A long tail with a barb
  const tail = [j.pelvis, add(j.pelvis, [0, -0.24, -0.08]), add(j.pelvis, [Math.sin(t * TAU) * 0.1, -0.48, -0.02]), add(j.pelvis, [Math.sin(t * TAU) * 0.18, -0.68, 0.12])];
  for (let i = 0; i < 3; i++) s.push({ k: 'tube', a: tail[i]!, b: tail[i + 1]!, ra: 0.045 - i * 0.012, rb: 0.033 - i * 0.012, m: raw, part: 19 });
  // No eyes. A mouth from ear to ear, and a crest of horns
  s.push({ k: 'tube', a: j.neck, b: j.head, ra: 0.06, rb: 0.07, m: skin, part: 29 });
  s.push({ k: 'egg', c: on([0, 0.02, 0.03]), r: [0.13, 0.2, 0.13], axes: j.faceAxes, m: skin, part: 40 });
  const gape = clip === 'dive' || clip === 'attack' || clip === 'windup' ? 0.12 : 0.05;
  s.push({ k: 'egg', c: on([0, 0.15, -0.05 - gape * 0.3]), r: [0.11, 0.11, 0.03 + gape * 0.6], axes: j.faceAxes, m: PIT, part: 41 });
  s.push({ k: 'egg', c: on([0, 0.13, -0.1 - gape]), r: [0.095, 0.13, 0.04], axes: j.faceAxes, m: raw, part: 42 });
  s.push(...teeth(on([-0.09, 0.2, -0.03]), on([0.09, 0.2, -0.03]), 6, j.face([0, 0.02, -0.07]), 0.018, 43));
  s.push(...teeth(on([-0.08, 0.2, -0.08 - gape]), on([0.08, 0.2, -0.08 - gape]), 5, j.face([0, 0.02, 0.06]), 0.016, 44));
  s.push({ k: 'dab', c: on([0, 0.2, -0.06 - gape * 0.5]), r: 0.03, m: glowing(0xff5a2a) });
  for (const x of [-1, 0, 1]) s.push({ k: 'tube', a: on([x * 0.07, -0.06, 0.12]), b: on([x * 0.14, -0.26, 0.26 - Math.abs(x) * 0.05]), ra: 0.042, rb: 0.006, m: HORN, part: 45 });
  return wholeBody(s, q, 0.7);
}

const WITCH: Build = {
  hip: 0.8, hipWide: 0.08, thigh: 0.3, shin: 0.3, torso: 0.4, neck: 0.17, head: 0.17,
  shoulderWide: 0.22, shoulderUp: 0.08, upperArm: 0.34, foreArm: 0.36, hunch: 0.2,
};

/** A caster of the pit. It has no feet, no face, and no doubts. */
export function infernalHexer(q: Pose, t: number): Shape[] {
  const casting = !!q.armR && q.armR[0] > 1;
  const j = skeleton(WITCH, { ...q, armL: casting ? q.armL : [0.85, 0.3, 0.7], armR: casting ? q.armR : [0.7, 0.22, 0.8], legL: [0, 0], legR: [0, 0] });
  const f = q.frame ?? 0;
  const robe = mat(0x3e1a34, { glowColour: 0xff4a6a, pattern: (u, v, w) => (Math.abs(Math.sin(w * 26 + u * 3)) < 0.07 && noise3(u * 5, v * 5, w * 5, 4) > 0.42 ? GLOW + 0.7 : (noise3(u * 12, v * 12, w * 7, 5) - 0.5) * 0.4) });
  const under = rag(0x1e1020);
  const gold = mat(0xb07a34, { shine: 0.7 });
  const hand = bone(3, 0.3, 3);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  // A robe that ends in rags a hand above the ground
  s.push({ k: 'drum', c: lerp3(j.pelvis, [0, -0.02, 0.36], 0.5), r: 0.27, top: 0.6, h: 0.27, m: robe, part: 10 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const wave = Math.sin(t * Math.PI * 2 + i * 1.7) * 0.05;
    s.push({ k: 'tube', a: [Math.cos(a) * 0.2, Math.sin(a) * 0.17, 0.42], b: [Math.cos(a) * 0.27 + wave, Math.sin(a) * 0.23 - (q.cloak ?? 0), 0.06 + (i % 3) * 0.05], ra: 0.08, rb: 0.022, m: i % 2 ? robe : under, part: 11 + (i % 2) });
  }
  s.push({ k: 'egg', c: at([0, 0, -0.12]), r: [0.16, 0.12, 0.26], axes: j.bodyAxes, m: robe, part: 14 });
  s.push({ k: 'egg', c: at([0, 0, 0.06]), r: [0.22, 0.14, 0.15], axes: j.bodyAxes, m: robe, part: 15 });
  // A stole of gold plates with a row of small skulls
  for (const x of [-1, 1]) for (let i = 0; i < 4; i++) s.push({ k: 'box', c: at([x * 0.085, 0.14 - i * 0.004, 0.1 - i * 0.12]), r: [0.042, 0.02, 0.05], axes: j.bodyAxes, m: gold, part: 16 });
  s.push(...skull(at([0, 0.17, 0.02]), 0.075, (p) => p, 17));
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.085, rb: 0.075, m: robe, part: 20 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: lerp3(j.elbow[i], j.hand[i], 0.8), ra: 0.075, rb: 0.115, m: robe, part: 20 + i });
    s.push({ k: 'tube', a: lerp3(j.elbow[i], j.hand[i], 0.6), b: j.hand[i], ra: 0.03, rb: 0.026, m: hand, part: 22 + i });
    for (const x of [-0.05, 0, 0.05]) s.push({ k: 'tube', a: j.hand[i], b: add(j.hand[i], [x * 1.4, 0.08, i ? -0.04 : 0.09]), ra: 0.02, rb: 0.008, m: hand, part: 24 + i });
    // A crown of horns
    for (const [x, z, l] of [[0.1, 0.16, 0.26], [0.16, 0.08, 0.2]] as const) s.push({ k: 'tube', a: on([side * x, -0.03, z]), b: on([side * (x + l * 0.4), -0.05, z + l]), ra: 0.036, rb: 0.005, m: HORN, part: 33 });
  }
  // The hood, and nothing inside it but a burning sign
  s.push({ k: 'egg', c: on([0, -0.03, 0.04]), r: [0.18, 0.19, 0.21], axes: j.faceAxes, m: robe, part: 30 });
  s.push({ k: 'tube', a: on([0, -0.12, 0.1]), b: on([0, -0.3, -0.05]), ra: 0.12, rb: 0.04, m: robe, part: 30 });
  s.push({ k: 'egg', c: on([0, 0.1, 0.0]), r: [0.115, 0.09, 0.15], axes: j.faceAxes, m: PIT, part: 31 });
  s.push({ k: 'tube', a: on([0, 0.2, 0.09]), b: on([0, 0.2, -0.07]), ra: 0.017, rb: 0.012, m: glowing(0xff5a7a), part: 32 });
  for (const x of [-1, 1]) s.push({ k: 'tube', a: on([x * 0.02, 0.2, 0.03]), b: on([x * 0.07, 0.185, 0.07]), ra: 0.014, rb: 0.01, m: glowing(0xff5a7a), part: 32 });
  // Fire in one hand, a staff of somebody's spine in the other
  s.push({ k: 'flame', c: add(j.hand[0], [0, 0.05, 0.08]), size: casting ? 0.46 : 0.26, frame: f, part: 60 });
  const foot = add(j.hand[1], [0.02, 0.06, -0.72]);
  const top = add(j.hand[1], [-0.02, 0.02, 0.62]);
  for (let i = 0; i < 11; i++) {
    const p = lerp3(foot, top, i / 10);
    s.push({ k: 'egg', c: p, r: [0.036, 0.036, 0.05], m: bone(6, 0.25, 3), part: 50 });
    if (i % 2) for (const x of [-1, 1]) s.push({ k: 'tube', a: p, b: add(p, [x * 0.075, -0.02, 0.02]), ra: 0.018, rb: 0.005, m: bone(6, 0.25, 3), part: 50 });
  }
  s.push(...skull(add(top, [0, 0.02, 0.09]), 0.11, (p) => p, 52));
  s.push({ k: 'flame', c: add(top, [0, -0.02, 0.17]), size: 0.3, frame: f + 2, part: 61 });
  return wholeBody(s, q, 0.9);
}

const GIANT: Build = {
  hip: 0.74, hipWide: 0.27, thigh: 0.36, shin: 0.34, torso: 0.66, neck: 0.02, head: 0.16,
  shoulderWide: 0.66, shoulderUp: 0.1, upperArm: 0.62, foreArm: 0.68, hunch: 0.5,
};
export const BRUTE_CLIPS: Record<string, Clip> = {
  idle: { frames: 4, fps: 3, loop: true },
  walk: { frames: 6, fps: 7, loop: true },
  run: { frames: 4, fps: 9, loop: true },
  windup: { frames: 2, fps: 5, loop: true },
  attack: { frames: 3, fps: 10, loop: false },
  hurt: { frames: 1, fps: 6, loop: false },
  death: { frames: 5, fps: 6, loop: false },
};
function brutePose(clip: string, t: number, frame: number): Pose {
  const TAU = Math.PI * 2;
  const s = Math.sin(t * TAU);
  const c = Math.cos(t * TAU);
  switch (clip) {
    case 'walk':
      return { frame, up: Math.abs(c) * 0.05, twist: s * 0.22, legL: [s * 0.55, c > 0 ? 0.6 * c : 0.1], legR: [-s * 0.55, c < 0 ? -0.6 * c : 0.1], armL: [-s * 0.45 + 0.2, 0.3, 0.3], armR: [s * 0.45 + 0.2, 0.3, 0.3] };
    case 'run':
      return { frame, up: Math.abs(c) * 0.08, lean: 0.35, nod: -0.5, twist: s * 0.2, legL: [s * 0.8, 0.5], legR: [-s * 0.8, 0.5], armL: [-0.5 - s * 0.3, 0.5, 0.2], armR: [-0.5 + s * 0.3, 0.5, 0.2] };
    case 'windup':
      return { frame, up: 0.04, lean: -0.45, nod: -0.1, legL: [0.35, 0.25], legR: [-0.35, 0.3], armL: [2.75 + frame * 0.06, 0.15, 0.35], armR: [2.75 + frame * 0.06, 0.15, 0.35] };
    case 'attack': {
      const k = [0.45, 1, 0.92][frame]!;
      return { frame, up: -0.1 * k, lean: 0.35 * k, legL: [0.45, 0.4], legR: [-0.35, 0.35], armL: [2.6 - 1.75 * k, 0.12, 0.25], armR: [2.6 - 1.75 * k, 0.12, 0.25] };
    }
    case 'hurt':
      return { frame, lean: -0.2, legL: [0.2, 0.2], legR: [-0.2, 0.2], armL: [0.3, 0.7, 0.3], armR: [0.3, 0.7, 0.3] };
    case 'death': {
      const k = Math.min(1, frame / 3.6);
      return { frame, fall: k * k, legL: [0.3 * k, 0.3 * k], legR: [0.1, 0.2], armL: [0.4, 0.5 + 0.7 * k, 0.2], armR: [0.3, 0.5 + 0.6 * k, 0.2] };
    }
    default:
      return { frame, up: 0.02 * s, lean: 0.03 * s, armL: [0.2, 0.32 + 0.03 * s, 0.25], armR: [0.25, 0.32 + 0.03 * s, 0.25], legL: [0.12, 0.15], legR: [-0.12, 0.15] };
  }
}

/** A giant that was put together from several others, and fed. It opens gates by not noticing them. */
export function pitBrute(clip: string, t: number, frame: number): Shape[] {
  const q = brutePose(clip, t, frame);
  const j = skeleton(GIANT, { ...q, nod: (q.nod ?? 0) - 0.35 });
  const flesh = deadSkin(0xa2786a, 5, 0.34, 6);
  const raw = muscle(0x8c1a26, 15, 6, 0.05, true);
  const plate = cracked(0x4e4854, 9, 0.05);
  const pale = bone(9, 0.22, 4);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  const sway = Math.sin(frame * 1.5) * 0.05;
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.24, rb: 0.17, m: flesh, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.17, rb: 0.15, m: i ? plate : raw, part: 12 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.1, 0]), r: [0.19, 0.25, 0.1], m: flesh, part: 14 + i });
    for (const x of [-0.11, 0, 0.11]) s.push({ k: 'tube', a: add(j.foot[i], [x, 0.28, -0.01]), b: add(j.foot[i], [x * 1.15, 0.38, -0.04]), ra: 0.045, rb: 0.01, m: HORN, part: 14 + i });
    // Arms as thick as a man, one of them borrowed
    const arm = i ? flesh : raw;
    s.push({ k: 'egg', c: j.shoulder[i], r: [0.3, 0.28, 0.28], m: arm, part: 20 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.21, rb: 0.16, m: arm, part: 20 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.17, rb: 0.2, m: arm, part: 22 + i });
    s.push({ k: 'drum', c: lerp3(j.elbow[i], j.hand[i], 0.62), r: 0.225, h: 0.075, m: IRON, part: 24 + i });
    s.push({ k: 'egg', c: j.hand[i], r: [0.2, 0.2, 0.18], m: arm, part: 26 + i });
    for (const x of [-0.13, -0.045, 0.045, 0.13]) s.push({ k: 'tube', a: add(j.hand[i], [x, 0.12, -0.05]), b: add(j.hand[i], [x * 1.05, 0.24, -0.16]), ra: 0.06, rb: 0.04, m: arm, part: 28 + i });
    // The chain it broke
    let p = add(j.hand[i], [side * 0.08, -0.05, -0.1]);
    for (let n = 0; n < 3; n++) {
      const b = add(p, [side * 0.03 + sway, -0.05, -0.12]);
      s.push({ k: 'tube', a: p, b, ra: 0.035, rb: 0.03, m: IRON, part: 30 + i });
      p = b;
    }
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.37, 0.28, 0.24], m: rag(0x3a2028), part: 15 });
  for (const x of [-0.18, 0, 0.18]) s.push({ k: 'tube', a: add(j.pelvis, [x, 0.22, 0]), b: add(j.pelvis, [x * 1.1, 0.27, -0.42]), ra: 0.12, rb: 0.07, m: rag(0x3a2028), part: 15 });
  // A belly with a mouth of its own
  s.push({ k: 'egg', c: at([0, 0.06, -0.3]), r: [0.44, 0.36, 0.38], axes: j.bodyAxes, m: flesh, part: 16 });
  s.push({ k: 'egg', c: at([0, 0, 0.02]), r: [0.52, 0.32, 0.34], axes: j.bodyAxes, m: flesh, part: 17 });
  const gape = clip === 'windup' || clip === 'attack' ? 0.1 : 0.05;
  s.push({ k: 'egg', c: at([0, 0.38, -0.3]), r: [0.24, 0.08, 0.06 + gape], axes: j.bodyAxes, m: PIT, part: 40 });
  s.push({ k: 'egg', c: at([0, 0.38, -0.32]), r: [0.14, 0.06, 0.03 + gape * 0.5], axes: j.bodyAxes, m: glowing(0xff5a24), part: 41 });
  s.push(...teeth(at([-0.2, 0.42, -0.22 + gape * 0.5]), at([0.2, 0.42, -0.22 + gape * 0.5]), 6, j.body([0, 0.02, -0.1]), 0.034, 42));
  s.push(...teeth(at([-0.18, 0.42, -0.38 - gape * 0.6]), at([0.18, 0.42, -0.38 - gape * 0.6]), 5, j.body([0, 0.02, 0.1]), 0.034, 43));
  s.push(...guts(at([0.1, 0.4, -0.42]), 2, 0.05, sway, 44));
  // Iron bolted on, and hands that are still trying to get out of its back
  s.push({ k: 'egg', c: add(j.shoulder[0], [0.06, 0, 0.12]), r: [0.34, 0.32, 0.24], m: plate, part: 32 });
  for (const [x, y] of [[0.05, 0.12], [0.2, 0], [0.05, -0.14]] as const) s.push({ k: 'tube', a: add(j.shoulder[0], [x, y, 0.3]), b: add(j.shoulder[0], [x * 1.9, y * 1.6, 0.6]), ra: 0.07, rb: 0.01, m: HORN, part: 33 });
  s.push(...deadArm(at([-0.2, -0.26, 0.2]), [-0.5, -0.5, 0.7], 0.3, 0.8 + sway * 4, deadSkin(0xb4a494, 17, 0.32, 5), 34));
  s.push(...deadArm(at([-0.36, -0.2, -0.05]), [-0.8, -0.4, 0.4], 0.28, 0.9 - sway * 4, deadSkin(0xb4a494, 17, 0.32, 5), 36));
  for (let i = 0; i < 6; i++) s.push({ k: 'tube', a: at([0, -0.26, 0.26 - i * 0.12]), b: at([0, -0.44, 0.36 - i * 0.12]), ra: 0.06, rb: 0.012, m: pale, part: 38 });
  // The head is small, low, and mostly jaw
  s.push({ k: 'egg', c: on([0, 0.05, 0.02]), r: [0.19, 0.2, 0.17], axes: j.faceAxes, m: flesh, part: 50 });
  s.push({ k: 'egg', c: on([0, 0.13, -0.12]), r: [0.2, 0.17, 0.11], axes: j.faceAxes, m: raw, part: 51 });
  s.push({ k: 'box', c: on([0, 0.2, 0.05]), r: [0.17, 0.05, 0.06], axes: j.faceAxes, m: IRON, part: 52 });
  for (const x of [-1, 1]) {
    s.push({ k: 'dab', c: on([x * 0.075, 0.25, 0.05]), r: 0.036, m: glowing(0xffc03a) });
    s.push({ k: 'tube', a: on([x * 0.13, 0.22, -0.13]), b: on([x * 0.17, 0.3, 0.1]), ra: 0.045, rb: 0.01, m: pale, part: 53 });
    s.push({ k: 'tube', a: on([x * 0.15, 0, 0.1]), b: on([x * 0.36, 0.04, 0.16]), ra: 0.07, rb: 0.05, m: HORN, part: 54 });
    s.push({ k: 'tube', a: on([x * 0.36, 0.04, 0.16]), b: on([x * 0.4, 0.16, 0.38]), ra: 0.05, rb: 0.008, m: HORN, part: 54 });
  }
  s.push(...teeth(on([-0.11, 0.27, -0.09]), on([0.11, 0.27, -0.09]), 5, j.face([0, 0.02, -0.07]), 0.024, 55));
  s.push({ k: 'dab', c: at([0.2, 0.3, 0.1]), r: 0.08, m: GORE });
  return wholeBody(s, q, 1.1);
}
