import { add, GLOW, glowing, lerp3, mat, pitch, place, tilt, turnAxes, type Shape, type V3 } from './bake';
import { bone, deadArm, deadSkin, GORE, GUT, guts, INNER, IRON, muscle, openRibs, PIT, skull as humanSkull, teeth } from './flesh';
import { noise3 } from './noise';
import { personPose, skeleton, wholeBody, type Build, type Clip, type Pose } from './skeleton';

const HORN = mat(0x2a1a24, { shine: 0.4 });

const IMP: Build = {
  hip: 0.27, hipWide: 0.08, thigh: 0.15, shin: 0.14, torso: 0.17, neck: 0.1, head: 0.18,
  shoulderWide: 0.15, shoulderUp: 0.05, upperArm: 0.2, foreArm: 0.22, hunch: 0.5,
};

/** A flayed little thing with a skull too big for it, a grin with too many teeth, and wings of somebody's skin. */
export function imp(q: Pose): Shape[] {
  // They look up at whoever they are about to eat
  const j = skeleton(IMP, { ...q, nod: (q.nod ?? 0) - 0.5 });
  const raw = muscle(0xa81a2c, 4, 6, 0, false);
  const mask = bone(6, 0.1, 3);
  const web = deadSkin(0x8c5a58, 12, 0.34, 5);
  const eye = glowing(0xffe14a);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  const flap = 0.12 * Math.sin((q.frame ?? 0) * 1.9);
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.058, rb: 0.036, m: raw, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.034, rb: 0.028, m: bone(8 + i, 0.35), part: 12 + i });
    for (const c of [-0.04, 0.04]) s.push({ k: 'tube', a: j.foot[i], b: add(j.foot[i], [c, 0.12, -0.01]), ra: 0.028, rb: 0.012, m: HORN, part: 12 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.048, rb: 0.034, m: raw, part: 20 + i });
    // The forearms are down to the bone, with long knife fingers
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.032, rb: 0.034, m: bone(5 + i, 0.4), part: 22 + i });
    for (const c of [-0.06, 0, 0.06]) s.push({ k: 'tube', a: j.hand[i], b: add(j.hand[i], [c, 0.1, -0.1]), ra: 0.02, rb: 0.008, m: HORN, part: 24 + i });
    // Torn wings: bone spars, with skin left on only part of them
    const root = at([side * 0.05, -0.1, 0.05]);
    const wrist = at([side * 0.3, -0.24, 0.36 + flap]);
    const tip = at([side * 0.5, -0.26, 0.2 + flap * 1.4]);
    s.push({ k: 'tube', a: root, b: wrist, ra: 0.03, rb: 0.022, m: bone(2, 0.3), part: 26 });
    s.push({ k: 'tube', a: wrist, b: tip, ra: 0.022, rb: 0.008, m: bone(2, 0.3), part: 26 });
    for (const [k, long] of [[0.3, 0.16], [0.75, 0.3], [1, 0.2]] as const) {
      const p = lerp3(root, wrist, k);
      s.push({ k: 'tube', a: p, b: add(p, [side * 0.07, -0.02, -long]), ra: 0.052, rb: 0.012, m: web, part: 27 });
    }
    // Sockets with a pinprick of light far inside
    s.push({ k: 'dab', c: on([side * 0.085, 0.17, 0.02]), r: 0.062, m: PIT });
    s.push({ k: 'dab', c: on([side * 0.08, 0.2, 0.012]), r: 0.03, m: eye });
    // One good horn and one snapped stump
    s.push({ k: 'tube', a: on([side * 0.1, -0.02, 0.13]), b: on([side * (i ? 0.17 : 0.24), -0.05, i ? 0.21 : 0.34]), ra: 0.045, rb: i ? 0.03 : 0.01, m: HORN, part: 32 });
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.1, 0.085, 0.08], m: raw, part: 15 });
  s.push({ k: 'egg', c: at([0, 0, -0.02]), r: [0.13, 0.1, 0.14], axes: j.bodyAxes, m: raw, part: 16 });
  // A swollen belly, slit and leaking
  s.push({ k: 'egg', c: at([0, 0.07, -0.1]), r: [0.115, 0.1, 0.1], axes: j.bodyAxes, m: deadSkin(0xb48a74, 3, 0.3, 4), part: 17 });
  s.push({ k: 'tube', a: at([-0.05, 0.16, -0.04]), b: at([0.05, 0.165, -0.15]), ra: 0.02, rb: 0.02, m: PIT, part: 17 });
  const sway = Math.sin((q.frame ?? 0) * 1.3) * 0.08;
  s.push(...guts(at([0.03, 0.15, -0.14]), 1, 0.035, sway, 18));
  for (let i = 0; i < 4; i++) s.push({ k: 'tube', a: at([0, -0.08, -0.1 + i * 0.075]), b: at([0, -0.15, -0.07 + i * 0.075]), ra: 0.026, rb: 0.01, m: bone(1, 0.2), part: 19 });
  // A tail of bare spine
  let p = add(j.pelvis, [0, -0.06, 0]);
  for (let i = 1; i <= 5; i++) {
    const n = add(j.pelvis, [sway * i * 0.5, -0.06 - i * 0.075, i < 3 ? -0.02 * i : 0.05 * (i - 2.6)]);
    s.push({ k: 'tube', a: p, b: n, ra: 0.034 - i * 0.004, rb: 0.02 - i * 0.002, m: bone(4, 0.3), part: 28 });
    p = n;
  }
  // The skull, grinning from ear to ear
  s.push({ k: 'egg', c: on([0, 0, 0.03]), r: [0.185, 0.175, 0.165], axes: j.faceAxes, m: mask, part: 30 });
  s.push({ k: 'egg', c: on([0, 0.07, -0.09]), r: [0.135, 0.115, 0.075], axes: j.faceAxes, m: mask, part: 30 });
  s.push({ k: 'dab', c: on([0, 0.19, -0.035]), r: 0.028, m: PIT });
  const gape = q.armR && q.armR[0] > 1 ? 0.07 : 0.03;
  s.push({ k: 'egg', c: on([0, 0.1, -0.13 - gape * 0.4]), r: [0.15, 0.1, 0.035 + gape * 0.5], axes: j.faceAxes, m: PIT, part: 33 });
  s.push({ k: 'egg', c: on([0, 0.07, -0.19 - gape]), r: [0.12, 0.1, 0.045], axes: j.faceAxes, m: raw, part: 34 });
  s.push(...teeth(on([-0.12, 0.13, -0.105]), on([0.12, 0.13, -0.105]), 5, j.face([0, 0.03, -0.055]), 0.02, 35));
  s.push(...teeth(on([-0.09, 0.14, -0.175 - gape]), on([0.09, 0.14, -0.175 - gape]), 4, j.face([0, 0.02, 0.05]), 0.018, 36));
  return wholeBody(s, q, 0.36);
}

const THRALL: Build = {
  hip: 0.62, hipWide: 0.1, thigh: 0.32, shin: 0.31, torso: 0.31, neck: 0.15, head: 0.21,
  shoulderWide: 0.24, shoulderUp: 0.09, upperArm: 0.33, foreArm: 0.36, hunch: 0.52,
};

/**
 * What is left of a person after the fires. Alone it is weak. It is never alone.
 * 0: the jaw torn loose and the belly open. 1: the head split down the middle into a second mouth.
 * 2: iron spikes through skull and back, eyes sewn shut, and a face screaming out of the stomach.
 */
export function hellThrall(q: Pose, variant = 0): Shape[] {
  const j = skeleton(THRALL, { ...q, nod: (q.nod ?? 0) - 0.62 });
  const kind = variant % 3;
  const skin = deadSkin([0xb8aa94, 0xa08c94, 0x98a088][kind]!, 3 + kind * 7, [0.27, 0.3, 0.27][kind]!, 4);
  const raw = muscle(0x9a1626, 9 + kind, 6, 0, false);
  const rag = mat(0x2c1c26, { pattern: (u, v, w) => (noise3(u * 16, v * 16, w * 16, 8) - 0.5) * 0.4 });
  const ribs = bone(kind, 0.14, 4);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  const sway = Math.sin((q.frame ?? 0) * 1.4) * 0.05;
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    // One leg flayed, one arm flayed, never on the same side
    const leg = i === kind % 2 ? raw : skin;
    const arm = i === kind % 2 ? skin : raw;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.08, rb: 0.048, m: leg, part: 10 + i });
    s.push({ k: 'egg', c: j.knee[i], r: [0.055, 0.06, 0.055], m: ribs, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.046, rb: 0.036, m: leg, part: 10 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.07, 0]), r: [0.055, 0.12, 0.042], m: skin, part: 10 + i });
    s.push({ k: 'egg', c: j.shoulder[i], r: [0.09, 0.09, 0.09], m: arm, part: 20 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.06, rb: 0.042, m: arm, part: 20 + i });
    if (kind === 2 && i === 1) {
      // The right hand is gone. The bone was sharpened instead.
      s.push({ k: 'tube', a: j.elbow[i], b: add(j.hand[i], [0, 0.08, -0.14]), ra: 0.05, rb: 0.008, m: ribs, part: 22 });
      s.push({ k: 'egg', c: j.elbow[i], r: [0.07, 0.07, 0.07], m: GORE, part: 23 });
    } else {
      s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.044, rb: 0.04, m: arm, part: 20 + i });
      for (const c of [-0.07, 0, 0.06]) s.push({ k: 'tube', a: j.hand[i], b: add(j.hand[i], [c, 0.08, -0.16]), ra: 0.026, rb: 0.007, m: ribs, part: 23 + i });
      // A broken shackle, still trailing its chain
      if (i === 0) {
        s.push({ k: 'drum', c: lerp3(j.elbow[i], j.hand[i], 0.75), r: 0.066, h: 0.028, m: IRON, part: 25 });
        s.push({ k: 'tube', a: j.hand[i], b: add(j.hand[i], [side * 0.05 + sway, -0.04, -0.24]), ra: 0.018, rb: 0.016, m: IRON, part: 26 });
      }
    }
  }
  // Hips in rags, soaked black
  s.push({ k: 'egg', c: j.pelvis, r: [0.13, 0.1, 0.1], m: rag, part: 15 });
  s.push({ k: 'tube', a: add(j.pelvis, [0.04, 0.05, -0.02]), b: add(j.pelvis, [0.06, 0.08, -0.24]), ra: 0.07, rb: 0.03, m: rag, part: 15 });
  s.push({ k: 'tube', a: add(j.pelvis, [0, -0.06, -0.02]), b: add(j.pelvis, [-0.04, -0.12, -0.26]), ra: 0.085, rb: 0.04, m: rag, part: 15 });
  // A waist you could close a hand around, then the chest
  s.push({ k: 'tube', a: j.pelvis, b: at([0, 0, -0.1]), ra: 0.09, rb: 0.12, m: raw, part: 16 });
  s.push({ k: 'egg', c: at([0, -0.01, 0.02]), r: [0.2, 0.13, 0.19], axes: j.bodyAxes, m: skin, part: 17 });
  for (let i = 0; i < 5; i++) s.push({ k: 'tube', a: at([0, -0.1, -0.14 + i * 0.085]), b: at([0, -0.21, -0.1 + i * 0.085]), ra: 0.036, rb: 0.012, m: ribs, part: 18 });
  s.push({ k: 'tube', a: j.neck, b: j.head, ra: 0.055, rb: 0.055, m: raw, part: 29 });

  if (kind === 2) {
    // The face in the stomach, screaming
    s.push({ k: 'egg', c: at([0, 0.07, -0.06]), r: [0.15, 0.1, 0.17], axes: j.bodyAxes, m: deadSkin(0xb39c8a, 31, 0.25, 7), part: 40 });
    s.push({ k: 'egg', c: at([0, 0.16, -0.12]), r: [0.075, 0.04, 0.085], axes: j.bodyAxes, m: PIT, part: 41 });
    s.push({ k: 'dab', c: at([0, 0.21, -0.14]), r: 0.04, m: INNER });
    s.push(...teeth(at([-0.05, 0.19, -0.05]), at([0.05, 0.19, -0.05]), 3, j.body([0, 0, -0.045]), 0.018, 42));
    for (const x of [-1, 1]) s.push({ k: 'dab', c: at([x * 0.07, 0.17, 0.03]), r: 0.036, m: PIT });
  } else {
    s.push(...openRibs((p) => at(p), 0.19, 0.12, 0.16, 4, ribs, 40));
    s.push(...guts(at([-0.03, 0.12, -0.19]), kind === 0 ? 3 : 2, 0.05, sway, 44));
  }

  if (kind === 1) {
    // Split from crown to throat. Both halves have grown teeth.
    for (const x of [-1, 1]) {
      const half = (p: V3): V3 => on([x * (0.075 + p[0]) + x * (p[2] + 0.12) * 0.34, p[1], p[2]]);
      s.push({ k: 'egg', c: half([0.02, 0, 0.02]), r: [0.095, 0.165, 0.18], axes: j.faceAxes, m: skin, part: 30 + (x > 0 ? 1 : 0) });
      s.push({ k: 'dab', c: half([0.045, 0.15, 0.04]), r: 0.036, m: mat(0xf2ead2) });
      s.push(...teeth(half([-0.045, 0.14, 0.13]), half([-0.045, 0.14, -0.12]), 5, [-x * 0.075, 0.03, 0], 0.02, 33));
    }
    s.push({ k: 'egg', c: on([0, -0.02, -0.02]), r: [0.08, 0.13, 0.15], axes: j.faceAxes, m: GORE, part: 32 });
    s.push({ k: 'tube', a: on([0, 0.09, -0.1]), b: on([0, 0.1, 0.1]), ra: 0.035, rb: 0.03, m: INNER, part: 34 });
    // A long tongue, tasting the air
    s.push({ k: 'tube', a: on([0, 0.1, -0.08]), b: on([sway, 0.27, -0.16]), ra: 0.034, rb: 0.026, m: GUT, part: 35 });
    s.push({ k: 'tube', a: on([sway, 0.27, -0.16]), b: on([sway * 2.4, 0.32, -0.3]), ra: 0.026, rb: 0.01, m: GUT, part: 35 });
  } else {
    s.push({ k: 'egg', c: on([0, 0, 0.04]), r: [0.19, 0.19, 0.185], axes: j.faceAxes, m: skin, part: 30 });
    s.push({ k: 'egg', c: on([0, 0.09, -0.07]), r: [0.125, 0.1, 0.075], axes: j.faceAxes, m: skin, part: 30 });
    s.push({ k: 'dab', c: on([0, 0.2, -0.03]), r: 0.03, m: PIT });
    if (kind === 0) {
      for (const x of [-1, 1]) {
        s.push({ k: 'dab', c: on([x * 0.088, 0.18, 0.03]), r: 0.066, m: PIT });
        s.push({ k: 'dab', c: on([x * 0.082, 0.21, 0.02]), r: 0.03, m: glowing(0xff6a26) });
      }
      // Half the scalp is gone
      s.push({ k: 'egg', c: on([0.07, -0.01, 0.1]), r: [0.125, 0.15, 0.125], axes: j.faceAxes, m: GORE, part: 31 });
      // The jaw swings from one hinge, with the tongue hanging through
      s.push({ k: 'egg', c: on([0, 0.12, -0.15]), r: [0.12, 0.09, 0.085], axes: j.faceAxes, m: PIT, part: 32 });
      s.push(...teeth(on([-0.08, 0.15, -0.1]), on([0.08, 0.15, -0.1]), 4, j.face([0, 0.01, -0.06]), 0.02, 33));
      s.push({ k: 'tube', a: on([-0.12, 0.03, -0.12]), b: on([-0.03 + sway, 0.13, -0.31]), ra: 0.04, rb: 0.038, m: ribs, part: 34 });
      s.push({ k: 'tube', a: on([-0.03 + sway, 0.13, -0.31]), b: on([0.08 + sway, 0.1, -0.26]), ra: 0.038, rb: 0.03, m: ribs, part: 34 });
      s.push({ k: 'tube', a: on([0.02, 0.1, -0.14]), b: on([0.04 + sway, 0.14, -0.36]), ra: 0.036, rb: 0.014, m: GUT, part: 35 });
    } else {
      // Sewn eyes, weeping
      for (const x of [-1, 1]) {
        s.push({ k: 'tube', a: on([x * 0.03, 0.165, 0.03]), b: on([x * 0.12, 0.14, 0.035]), ra: 0.024, rb: 0.024, m: PIT, part: 31 });
        s.push({ k: 'tube', a: on([x * 0.07, 0.17, 0.0]), b: on([x * 0.08, 0.16, -0.12]), ra: 0.018, rb: 0.012, m: GORE, part: 32 });
      }
      s.push(...teeth(on([-0.07, 0.16, -0.09]), on([0.07, 0.16, -0.09]), 4, j.face([0, 0.01, -0.05]), 0.02, 33));
      // Iron driven in from every side
      const spikes: [V3, V3][] = [[[0.05, 0.02, 0.14], [0.1, 0.05, 0.4]], [[-0.08, -0.02, 0.12], [-0.21, -0.04, 0.34]], [[0.13, 0, 0.05], [0.34, 0.03, 0.12]], [[-0.02, -0.12, 0.08], [-0.03, -0.32, 0.22]]];
      for (const [a, b] of spikes) s.push({ k: 'tube', a: on(a), b: on(b), ra: 0.03, rb: 0.018, m: IRON, part: 36 });
      for (const [a, b] of [[[0.12, -0.05, 0.12], [0.2, -0.2, 0.36]], [[-0.14, -0.06, 0.08], [-0.26, -0.24, 0.28]]] as [V3, V3][]) s.push({ k: 'tube', a: at(a), b: at(b), ra: 0.034, rb: 0.018, m: IRON, part: 37 });
    }
  }
  return wholeBody(s, q, 0.7);
}

export const HOUND_CLIPS: Record<string, Clip> = {
  idle: { frames: 4, fps: 5, loop: true },
  walk: { frames: 6, fps: 10, loop: true },
  run: { frames: 4, fps: 12, loop: true },
  windup: { frames: 2, fps: 6, loop: true },
  attack: { frames: 3, fps: 10, loop: false },
  cast: { frames: 3, fps: 7, loop: true },
  hurt: { frames: 1, fps: 6, loop: false },
  death: { frames: 5, fps: 7, loop: false },
};

/** How anything on four legs moves. Paws are forward and up, for front-left, front-right, back-left, back-right. */
export function beastPose(clip: string, t: number, frame: number): { bodyUp: number; bodyTip: number; headUp: number; headOut: number; jaw: number; paws: [number, number][] } {
  const TAU = Math.PI * 2;
  let bodyUp = Math.sin(t * TAU) * 0.018;
  let bodyTip = 0;
  let headUp = 0;
  let headOut = 0;
  let jaw = 0.12;
  let paws: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const step = (phase: number, size: number, lift: number): [number, number] => {
    const a = (t + phase) * TAU;
    return [Math.sin(a) * size, Math.max(0, Math.cos(a)) * lift];
  };
  if (clip === 'walk') {
    paws = [step(0, 0.2, 0.13), step(0.5, 0.2, 0.13), step(0.55, 0.2, 0.12), step(0.05, 0.2, 0.12)];
    bodyUp = Math.abs(Math.sin(t * TAU)) * 0.03;
    headUp = Math.sin(t * TAU * 2) * 0.03;
  } else if (clip === 'run') {
    const g = Math.sin(t * TAU);
    paws = [[0.34 * g, 0.12 + 0.1 * g], [0.26 * g, 0.1 + 0.08 * g], [-0.34 * g, 0.1 - 0.06 * g], [-0.26 * g, 0.08 - 0.06 * g]];
    bodyUp = 0.07 + 0.05 * Math.cos(t * TAU);
    bodyTip = 0.12 * g;
    headOut = 0.1;
    headUp = -0.1;
    jaw = 0.4;
  } else if (clip === 'windup') {
    bodyUp = -0.13 + frame * 0.01;
    bodyTip = 0.16;
    headUp = -0.22;
    headOut = 0.05;
    paws = [[0.16, 0], [0.1, 0], [-0.08, 0], [-0.14, 0]];
    jaw = 0.25;
  } else if (clip === 'attack') {
    headOut = [-0.1, 0.24, 0.12][frame]!;
    headUp = [0.12, -0.12, -0.04][frame]!;
    jaw = [0.6, 0.55, 0.05][frame]!;
    paws = [[frame === 1 ? 0.22 : 0.05, frame === 0 ? 0.2 : 0], [0, 0], [-0.05, 0], [0, 0]];
    bodyTip = frame === 1 ? 0.1 : -0.06;
  } else if (clip === 'cast') {
    headUp = 0.2 + frame * 0.02;
    headOut = 0.02;
    jaw = 0.75;
    bodyTip = -0.14;
    bodyUp = 0.02;
  } else if (clip === 'hurt') {
    headUp = 0.1;
    headOut = -0.12;
    bodyTip = -0.08;
    jaw = 0.5;
  }
  return { bodyUp, bodyTip, headUp, headOut, jaw, paws };
}

/**
 * Hellhounds, from the pack beasts to Gravemaw, the mother of the pack: skinned alive and still running. Bare
 * muscle, a skull for a face, ribs with fire behind them. The mother carries her kills on her back.
 */
export function hound(clip: string, t: number, frame: number, big: boolean): Shape[] {
  const TAU = Math.PI * 2;
  const s: Shape[] = [];
  const skin = muscle(big ? 0x961a2a : 0xa01c2c, 21, big ? 7 : 5, big ? 0.07 : 0, big);
  const dark = muscle(big ? 0x561020 : 0x641626, 27, big ? 7 : 5, 0, big);
  const pale = bone(11, big ? 0.24 : 0.12, big ? 5 : 3);
  const corpse = deadSkin(0xb4a494, 17, 0.32, 5);
  const eye = glowing(big ? 0xfff07a : 0xffd24a);
  const spike = mat(0x2c1a24, { shine: 0.45 });
  const fat = big ? 1.32 : 1;
  const { bodyUp, bodyTip, headUp, headOut, jaw, paws } = beastPose(clip, t, frame);
  const mid: V3 = [0, 0, 0.7];
  const B = (p: V3): V3 => add(add(pitch(add(p, [0, 0, -0.7]), bodyTip), mid), [0, 0, bodyUp]);
  const axes = turnAxes((p) => pitch(p, bodyTip));
  // Trunk
  s.push({ k: 'egg', c: B([0, 0.36, 0.76]), r: [0.29 * fat, 0.37, 0.32 * (big ? 1.2 : 1)], axes, m: skin, part: 1 });
  s.push({ k: 'egg', c: B([0, -0.06, 0.74]), r: [0.21 * fat, 0.42, 0.235 * (big ? 1.15 : 1)], axes, m: skin, part: 1 });
  s.push({ k: 'egg', c: B([0, -0.46, 0.74]), r: [0.25 * fat, 0.29, 0.28 * (big ? 1.12 : 1)], axes, m: skin, part: 1 });
  // The hide is gone from the flanks: ribs, and the fire they hold in
  for (const x of [-1, 1]) {
    s.push({ k: 'egg', c: B([x * 0.13 * fat, 0.08, 0.75]), r: [0.12 * fat, 0.23, 0.155 * (big ? 1.12 : 1)], axes, m: PIT, part: 7 });
    s.push({ k: 'egg', c: B([x * 0.17 * fat, 0.06, 0.72]), r: [0.085 * fat, 0.13, 0.07], axes, m: INNER, part: 7 });
    const n = big ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const y = 0.27 - i * (0.42 / (n - 1));
      const side = B([x * 0.255 * fat, y, 0.76]);
      s.push({ k: 'tube', a: B([x * 0.1 * fat, y + 0.03, 0.96]), b: side, ra: big ? 0.026 : 0.032, rb: big ? 0.026 : 0.03, m: pale, part: 8 });
      s.push({ k: 'tube', a: side, b: B([x * 0.15 * fat, y - 0.02, 0.56]), ra: big ? 0.026 : 0.03, rb: 0.014, m: pale, part: 8 });
    }
    // Strips of hide still hanging on
    for (const [y, z, l] of [[0.34, 0.62, 0.22], [-0.36, 0.6, 0.26]] as const) s.push({ k: 'tube', a: B([x * 0.22 * fat, y, z]), b: B([x * 0.24 * fat, y - 0.05, z - l]), ra: 0.05, rb: 0.012, m: corpse, part: 9 });
  }
  // Shoulder and hip armour of bare bone, and a great scar of embers down the chest
  if (big) {
    for (const x of [-1, 1]) {
      s.push({ k: 'egg', c: B([x * 0.32, 0.38, 0.93]), r: [0.1, 0.18, 0.13], axes, m: pale, part: 2 });
      s.push({ k: 'tube', a: B([x * 0.36, 0.42, 1.02]), b: B([x * 0.53, 0.26, 1.13]), ra: 0.055, rb: 0.01, m: HORN, part: 3 });
      s.push({ k: 'tube', a: B([x * 0.36, 0.26, 1.0]), b: B([x * 0.5, 0.08, 1.1]), ra: 0.045, rb: 0.008, m: HORN, part: 3 });
      s.push({ k: 'egg', c: B([x * 0.27, -0.5, 0.92]), r: [0.1, 0.17, 0.14], axes, m: pale, part: 4 });
      s.push({ k: 'tube', a: B([x * 0.3, -0.5, 0.98]), b: B([x * 0.45, -0.64, 1.14]), ra: 0.05, rb: 0.008, m: pale, part: 5 });
    }
    // Her belly hangs open. The ones she swallowed are still trying to climb out.
    s.push({ k: 'egg', c: B([0, 0.02, 0.5]), r: [0.24, 0.42, 0.17], axes, m: deadSkin(0x9c6a62, 23, 0.45, 5), part: 70 });
    const reach = Math.sin(t * TAU);
    for (const [x, y, z, ox, oy, oz, bend] of [[0.27, 0.1, 0.6, 0.85, 0.2, -0.35, 0.9], [-0.27, -0.02, 0.62, -0.85, 0.15, -0.3, 1], [0.25, -0.22, 0.56, 0.8, -0.2, -0.45, 0.7], [-0.25, 0.2, 0.55, -0.75, 0.35, -0.5, 0.8]] as const) {
      s.push(...deadArm(B([x, y, z]), [ox, oy, oz], 0.36, bend + reach * 0.25 * (x > 0 ? 1 : -1), corpse, 71 + (x > 0 ? 0 : 3)));
    }
    s.push(...guts(B([0.05, 0.16, 0.42]), 3, 0.045, reach * 0.05, 78));
    s.push(...guts(B([-0.08, -0.14, 0.4]), 2, 0.05, -reach * 0.05, 80));
    // Skulls of the dead, hung from hooks along her flanks
    for (const x of [-1, 1]) {
      for (const [y, z] of [[0.18, 0.86], [-0.2, 0.88]] as const) s.push(...humanSkull(B([x * 0.33, y, z]), 0.15, (p) => [x * p[1] + p[0] * 0.2, p[0] * -x, p[2]], 82 + (y > 0 ? 0 : 1)));
    }
    // A knight she never bothered to shake off, run through on the spikes of her spine
    const knight = B([0.02, -0.2, 1.17]);
    s.push({ k: 'tube', a: add(knight, [-0.17, 0.04, 0]), b: add(knight, [0.15, -0.02, 0.02]), ra: 0.105, rb: 0.085, m: mat(0x8a90a8, { shine: 0.6 }), part: 86 });
    s.push({ k: 'egg', c: add(knight, [0.3, -0.02, -0.07]), r: [0.085, 0.085, 0.09], m: corpse, part: 87 });
    s.push({ k: 'tube', a: add(knight, [0.13, 0.03, 0]), b: add(knight, [0.33, 0.13, -0.24]), ra: 0.045, rb: 0.03, m: corpse, part: 88 });
    s.push({ k: 'tube', a: add(knight, [-0.16, 0.03, 0]), b: add(knight, [-0.34, 0.1, -0.24]), ra: 0.055, rb: 0.04, m: mat(0x5a5068), part: 88 });
    s.push({ k: 'tube', a: add(knight, [-0.14, -0.06, 0]), b: add(knight, [-0.36, -0.1, -0.2]), ra: 0.055, rb: 0.04, m: mat(0x5a5068), part: 88 });
    s.push({ k: 'tube', a: add(knight, [0, 0, -0.1]), b: add(knight, [0.03, -0.06, 0.3]), ra: 0.055, rb: 0.01, m: pale, part: 89 });
    s.push({ k: 'dab', c: add(knight, [0.02, 0.06, 0.08]), r: 0.07, m: GORE });
  }
  // Legs
  const legs: [V3, V3, V3, V3, number][] = [
    [[0.2, 0.42, 0.68], [0.25, 0.3, 0.4], [0.23, 0.4, 0.15], [0.23, 0.5, 0.06], 0.115],
    [[-0.2, 0.42, 0.68], [-0.25, 0.3, 0.4], [-0.23, 0.4, 0.15], [-0.23, 0.5, 0.06], 0.115],
    [[0.18, -0.48, 0.7], [0.25, -0.32, 0.42], [0.22, -0.6, 0.22], [0.22, -0.46, 0.06], 0.13],
    [[-0.18, -0.48, 0.7], [-0.25, -0.32, 0.42], [-0.22, -0.6, 0.22], [-0.22, -0.46, 0.06], 0.13],
  ];
  legs.forEach(([a0, b0, c0, d0, r0], i) => {
    const r = r0 * (big ? 1.32 : 1);
    const wide = (p: V3): V3 => [p[0] * fat, p[1], p[2]];
    const [a, b, c, d] = [wide(a0), wide(b0), wide(c0), wide(d0)];
    const [fwd, lift] = paws[i]!;
    const top = B(a);
    const knee = add(lerp3(B(b), b, 0.4), [0, fwd * 0.5, lift * 0.7]);
    const heel = add(c, [0, fwd * 0.9, lift]);
    const paw = add(d, [0, fwd, lift]);
    const id = 10 + i;
    s.push({ k: 'egg', c: top, r: [r * 1.05, r * 1.5, r * 1.6], axes, m: skin, part: id });
    s.push({ k: 'tube', a: top, b: knee, ra: r, rb: r * 0.7, m: skin, part: id });
    s.push({ k: 'tube', a: knee, b: heel, ra: r * 0.68, rb: r * 0.5, m: dark, part: id });
    s.push({ k: 'tube', a: heel, b: paw, ra: r * 0.52, rb: r * 0.62, m: dark, part: id });
    s.push({ k: 'egg', c: add(paw, [0, 0.03, 0]), r: [r * 0.85, r * 1.05, r * 0.52], m: dark, part: id });
    for (const x of [-0.6, 0, 0.6]) s.push({ k: 'tube', a: add(paw, [x * r, 0.1, 0.01]), b: add(paw, [x * r * 1.25, 0.2, -0.03]), ra: 0.026, rb: 0.006, m: pale, part: 20 + i });
    if (big) s.push({ k: 'tube', a: add(knee, [0, i < 2 ? -0.05 : 0.04, 0]), b: add(knee, [0, i < 2 ? -0.2 : 0.17, 0.06]), ra: 0.035, rb: 0.006, m: pale, part: 24 + i });
  });
  // Neck and head
  const skull = add(B([0, big ? 0.94 : 0.98, 1.12]), [0, headOut, headUp]);
  const size = big ? 1.42 : 1.08;
  s.push({ k: 'tube', a: B([0, 0.42, 0.84]), b: skull, ra: 0.23 * (big ? 1.38 : 1), rb: 0.14 * size, m: skin, part: 1 });
  const nod = headUp * -1.4;
  const H = (p: V3): V3 => add(skull, pitch([p[0] * size, p[1] * size, p[2] * size], nod));
  const headStart = s.length;
  const faceAxes = turnAxes((p) => pitch(p, nod));
  s.push({ k: 'egg', c: H([0, 0.02, 0.01]), r: [0.165, 0.19, 0.15], axes: faceAxes, m: skin, part: 40 });
  // Bone mask over the brow and snout
  s.push({ k: 'egg', c: H([0, 0.08, 0.055]), r: [0.13, 0.16, 0.115], axes: faceAxes, m: pale, part: 41 });
  s.push({ k: 'tube', a: H([0, 0.14, 0.01]), b: H([0, 0.43, -0.045]), ra: 0.105, rb: 0.056, m: pale, part: 41 });
  // Two nostrils, a cracked brow ridge, and a split down the bone
  for (const x of [-1, 1]) {
    s.push({ k: 'dab', c: H([x * 0.034, 0.48, -0.025]), r: 0.022, m: PIT });
    s.push({ k: 'tube', a: H([x * 0.03, 0.2, 0.115]), b: H([x * 0.15, 0.1, 0.135]), ra: 0.034, rb: 0.02, m: pale, part: 48 });
  }
  if (big) s.push({ k: 'tube', a: H([0.012, 0.17, 0.115]), b: H([-0.01, 0.4, 0.03]), ra: 0.012, rb: 0.006, m: PIT, part: 41 });
  const drop = jaw * 0.26;
  s.push({ k: 'tube', a: H([0, 0.08, -0.09]), b: H([0, 0.36, -0.12 - drop]), ra: 0.085, rb: 0.05, m: dark, part: 42 });
  if (jaw > 0.3) s.push({ k: 'tube', a: H([0, 0.1, -0.06 - drop * 0.3]), b: H([0, 0.34, -0.08 - drop * 0.6]), ra: 0.055, rb: 0.03, m: clip === 'cast' ? glowing(0xffd27a) : INNER, part: 43 });
  for (const x of [-1, 1]) {
    for (let i = 0; i < (big ? 4 : 2); i++) {
      const y = 0.2 + i * (big ? 0.07 : 0.13);
      s.push({ k: 'tube', a: H([x * 0.07, y, -0.05]), b: H([x * 0.075, y + 0.01, -0.12 - (i === (big ? 3 : 1) ? 0.04 : 0)]), ra: 0.018, rb: 0.005, m: pale, part: 44 });
      s.push({ k: 'tube', a: H([x * 0.055, y - 0.02, -0.1 - drop * 0.8]), b: H([x * 0.06, y - 0.02, -0.03 - drop * 0.8]), ra: 0.016, rb: 0.005, m: pale, part: 45 });
    }
    // Eyes sunk in the mask
    s.push({ k: 'dab', c: H([x * 0.105, 0.17, 0.05]), r: big ? 0.066 : 0.055, m: PIT });
    s.push({ k: 'dab', c: H([x * 0.1, 0.2, 0.045]), r: big ? 0.034 : 0.034, m: eye });
    // Two long fangs at the front, so the jaw reads from every side
    s.push({ k: 'tube', a: H([x * 0.05, 0.42, -0.07]), b: H([x * 0.066, 0.45, big ? -0.21 : -0.16]), ra: 0.022, rb: 0.005, m: pale, part: 49 });
    // Ears and swept horns
    s.push({ k: 'tube', a: H([x * 0.13, -0.04, 0.1]), b: H([x * 0.24, -0.16, 0.2]), ra: 0.055, rb: 0.012, m: dark, part: 46 });
    const h1 = H([x * 0.09, 0.0, 0.13]);
    const h2 = H([x * 0.2, -0.1, 0.31]);
    s.push({ k: 'tube', a: h1, b: h2, ra: 0.05, rb: 0.036, m: HORN, part: 47 });
    s.push({ k: 'tube', a: h2, b: H([x * 0.17, 0.06, big ? 0.5 : 0.42]), ra: 0.036, rb: 0.006, m: HORN, part: 47 });
  }
  // The jaw is split at the chin, and everything drips
  for (const x of [-1, 1]) {
    s.push({ k: 'tube', a: H([x * 0.04, 0.24, -0.12 - drop * 0.7]), b: H([x * (0.09 + jaw * 0.06), 0.4, -0.14 - drop]), ra: 0.045, rb: 0.02, m: dark, part: 42 });
    s.push({ k: 'tube', a: H([x * 0.06, 0.34, -0.13 - drop]), b: H([x * 0.065, 0.34, -0.3 - drop - (x > 0 ? 0.07 : 0)]), ra: 0.016, rb: 0.006, m: GORE, part: 43 });
  }
  s.push({ k: 'tube', a: H([0.01, 0.16, -0.08 - drop * 0.5]), b: H([0.05, 0.44, -0.16 - drop * 0.9]), ra: 0.045, rb: 0.022, m: GUT, part: 43 });
  if (big && clip !== 'cast' && clip !== 'attack') s.push(...deadArm(H([0.1, 0.33, -0.09]), [0.5, 0.1, -0.85], 0.3, -0.5, corpse, 90));
  // Everything on the head grows with it
  for (let i = headStart; i < s.length; i++) {
    const p = s[i]!;
    if (p.k === 'tube') s[i] = { ...p, ra: p.ra * size, rb: p.rb * size };
    else if (p.k === 'egg') s[i] = { ...p, r: [p.r[0] * size, p.r[1] * size, p.r[2] * size] };
    else if (p.k === 'dab') s[i] = { ...p, r: p.r * Math.min(size, 1.15) };
  }
  // A collar of burning quills behind the skull
  if (big) {
    for (let i = 0; i < 11; i++) {
      const a = -0.55 + (i / 10) * (Math.PI + 1.1);
      const out: V3 = [Math.cos(a), 0, Math.sin(a)];
      const root = add(skull, [out[0] * 0.17, -0.16, out[2] * 0.15 - 0.02]);
      const long = (0.24 + (i % 2) * 0.1) * (0.5 + 0.5 * Math.max(0, out[2]));
      s.push({ k: 'tube', a: root, b: add(root, [out[0] * long, -0.13, out[2] * long]), ra: 0.055, rb: 0.007, m: i % 2 ? spike : mat(0x8c1c24, { shine: 0.4 }), part: 54 + (i % 2) });
    }
  }
  // Mane and back spikes
  const spikes = big ? 13 : 7;
  for (let i = 0; i < spikes; i++) {
    const k = i / (spikes - 1);
    const base = k < 0.35 ? lerp3(add(skull, [0, -0.1, 0.08]), B([0, 0.4, 1.06]), k / 0.35) : lerp3(B([0, 0.4, 1.06]), B([0, -0.62, 0.96]), (k - 0.35) / 0.65);
    const tall = (k < 0.4 ? 0.26 : 0.19) * (1 - k * 0.35);
    for (const x of big && k < 0.45 ? [-0.55, 0, 0.55] : [0]) {
      s.push({ k: 'tube', a: add(base, [x * 0.2, 0, -Math.abs(x) * 0.07]), b: add(base, [x * 0.52, -0.13, tall - Math.abs(x) * 0.12]), ra: 0.05, rb: 0.007, m: i % 3 === 2 ? pale : spike, part: 50 + (i % 2) });
    }
  }
  // Tail with a living flame
  const wag = Math.sin(t * TAU) * 0.12;
  const t1 = B([0, -0.7, 0.86]);
  const t2 = B([wag * 0.5, -0.98, 0.98]);
  const t3 = B([wag, -1.14, 1.2]);
  s.push({ k: 'tube', a: t1, b: t2, ra: 0.075, rb: 0.05, m: dark, part: 60 }, { k: 'tube', a: t2, b: t3, ra: 0.05, rb: 0.035, m: dark, part: 60 });
  if (clip !== 'death' || frame < 3) s.push({ k: 'flame', c: t3, size: big ? 0.62 : 0.5, frame: frame + (clip === 'walk' ? 3 : 0), part: 61 });
  if (clip === 'death') {
    const k = Math.min(1, frame / 3) ** 1.6;
    return place(s, (p) => tilt(p, k * 1.4), [0.55 * k, 0, 0.2 * k], [0, 0, 0]);
  }
  return s;
}

/** The knight statues of the Proving Ground: Reichtonian, sword point down, watching. */
export function knightStatue(): Shape[] {
  const stone = mat(0x6f6890, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, 4) - 0.5) * 0.4 });
  const plinth = mat(0x7a2740, { pattern: (u, v, w) => (noise3(u * 6, v * 6, w * 6, 6) - 0.5) * 0.3 });
  const eye = glowing(0xffc46a);
  const q: Pose = { ...personPose('idle', 0, 0), armL: [0.75, 0.05, 0.55], armR: [0.75, 0.05, 0.55] };
  const j = skeleton({ hip: 0.72, hipWide: 0.13, thigh: 0.36, shin: 0.34, torso: 0.36, neck: 0.2, head: 0.2, shoulderWide: 0.3, shoulderUp: 0.1, upperArm: 0.3, foreArm: 0.3, hunch: 0 }, q);
  const s: Shape[] = [];
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.foot[i], ra: 0.13, rb: 0.1, m: stone, part: 1 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.06, 0]), r: [0.1, 0.17, 0.08], m: stone, part: 1 + i });
    s.push({ k: 'egg', c: add(j.shoulder[i], [0, 0, 0.03]), r: [0.17, 0.16, 0.14], m: stone, part: 3 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.1, rb: 0.085, m: stone, part: 5 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: [side * 0.05, 0.36, 0.98], ra: 0.085, rb: 0.07, m: stone, part: 5 + i });
    s.push({ k: 'dab', c: add(j.head, [side * 0.07, 0.19, 0]), r: 0.032, m: eye });
    s.push({ k: 'tube', a: add(j.head, [side * 0.15, -0.02, 0.08]), b: add(j.head, [side * 0.3, -0.1, 0.24]), ra: 0.05, rb: 0.02, m: stone, part: 12 });
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.2, 0.16, 0.16], m: stone, part: 7 });
  s.push({ k: 'egg', c: j.chest, r: [0.29, 0.2, 0.3], m: stone, part: 8 });
  for (const x of [-0.8, 0, 0.8]) s.push({ k: 'tube', a: add(j.chest, [x * 0.2, -0.17, 0.2]), b: [x * 0.38, -0.3, 0.1], ra: 0.1, rb: 0.14, m: stone, part: 9 });
  s.push({ k: 'egg', c: j.head, r: [0.18, 0.19, 0.22], m: stone, part: 10 });
  s.push({ k: 'box', c: add(j.head, [0, 0.17, -0.09]), r: [0.05, 0.03, 0.1], m: stone, part: 11 });
  s.push({ k: 'box', c: [0, 0.4, 0.45], r: [0.05, 0.02, 0.46], m: stone, part: 13 });
  s.push({ k: 'box', c: [0, 0.4, 0.9], r: [0.2, 0.04, 0.035], m: stone, part: 14 });
  const up = place(s, (p) => p, [0, 0, 0.62], [0, 0, 0], 1.12);
  up.push({ k: 'box', c: [0, 0.03, 0.3], r: [0.6, 0.5, 0.3], m: plinth, part: 20 });
  up.push({ k: 'box', c: [0, 0.03, 0.6], r: [0.68, 0.57, 0.05], m: plinth, part: 21 });
  up.push({ k: 'box', c: [0, 0.03, 0.05], r: [0.68, 0.57, 0.05], m: plinth, part: 22 });
  return up;
}

/** An iron fire basket on three legs. The fire itself is a separate moving sprite. */
export function brazier(): Shape[] {
  const iron = mat(0x4c4664, { shine: 0.55 });
  const coal = mat(0x40202a, { glowColour: 0xff7a24, pattern: (u, v) => (noise3(u * 22, v * 22, 1) > 0.55 ? GLOW + 1 : 0) });
  const s: Shape[] = [];
  for (const a of [0.5, 2.6, 4.7]) s.push({ k: 'tube', a: [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.62], b: [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.02], ra: 0.04, rb: 0.04, m: iron });
  s.push({ k: 'drum', c: [0, 0, 0.7], r: 0.2, h: 0.1, top: 1.7, m: iron });
  s.push({ k: 'egg', c: [0, 0, 0.8], r: [0.29, 0.29, 0.1], m: coal });
  return s;
}
