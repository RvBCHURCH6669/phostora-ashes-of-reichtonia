import { add, GLOW, glowing, lerp3, mat, pitch, place, tilt, turnAxes, type Material, type Shape, type V3 } from './bake';
import { cracks, noise3 } from './noise';
import { personPose, skeleton, wholeBody, type Build, type Clip, type Pose } from './skeleton';

const EMBER = 0xff8a2a;
const hide = (colour: number, seed: number, density: number, wide: number): Material =>
  mat(colour, {
    glowColour: EMBER,
    pattern: (u, v, w) => {
      const x = (u + w * 0.6) * density;
      const y = (v - w * 0.4) * density;
      if (cracks(x, y, seed) < wide && noise3(u * density * 0.6, v * density * 0.6, w * density * 0.6, seed) > 0.4) return GLOW + 0.95;
      return (noise3(u * density * 4, v * density * 4, w * density * 4, seed) - 0.5) * 0.42;
    },
  });
const BONE = mat(0xe6d3b0, { shine: 0.2, pattern: (u, v) => (noise3(u * 12, v * 12, 3) - 0.5) * 0.25 });
const PIT = mat(0x12060c);
const HORN = mat(0x3a2733, { shine: 0.35 });
const FIRE = [glowing(0xff7a2a), glowing(0xffd27a)] as const;

const IMP: Build = {
  hip: 0.3, hipWide: 0.09, thigh: 0.16, shin: 0.15, torso: 0.17, neck: 0.1, head: 0.17,
  shoulderWide: 0.15, shoulderUp: 0.04, upperArm: 0.17, foreArm: 0.18, hunch: 0.42,
};

/** Small, nasty and fast: big ears, bat wings, a whip of a tail. */
export function imp(q: Pose): Shape[] {
  const j = skeleton(IMP, q);
  const skin = mat(0xb8323a, { pattern: (u, v, w) => (noise3(u * 18, v * 18, w * 18, 2) - 0.5) * 0.35 });
  const belly = mat(0xd8764a);
  const web = mat(0x6d1c34, { pattern: (u) => Math.sin(u * 30) * 0.12 });
  const eye = glowing(0xffe14a);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  for (const i of [0, 1] as const) {
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.07, rb: 0.05, m: skin, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.05, rb: 0.035, m: skin, part: 10 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.05, 0]), r: [0.05, 0.09, 0.035], m: HORN, part: 12 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.05, rb: 0.042, m: skin, part: 20 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.042, rb: 0.045, m: skin, part: 20 + i });
    for (const c of [-0.05, 0, 0.05]) s.push({ k: 'tube', a: j.hand[i], b: add(j.hand[i], [c, 0.09, -0.05]), ra: 0.022, rb: 0.008, m: BONE, part: 22 + i });
    const side = i === 0 ? 1 : -1;
    const flap = 0.12 * Math.sin((q.frame ?? 0) * 1.9);
    const root = at([side * 0.05, -0.11, 0.06]);
    const tip = at([side * 0.42, -0.24, 0.3 + flap]);
    s.push({ k: 'tube', a: root, b: tip, ra: 0.03, rb: 0.012, m: HORN, part: 24 });
    for (const k of [0.35, 0.65, 0.95]) {
      const p = lerp3(root, tip, k);
      s.push({ k: 'tube', a: p, b: add(p, [side * 0.05, -0.02, -0.2 - 0.1 * (1 - k)]), ra: 0.055, rb: 0.018, m: web, part: 25 });
    }
    s.push({ k: 'tube', a: on([side * 0.14, 0, 0]), b: on([side * 0.33, -0.06, 0.1]), ra: 0.06, rb: 0.012, m: skin, part: 31 });
    s.push({ k: 'tube', a: on([side * 0.07, 0.05, 0.12]), b: on([side * 0.12, -0.02, 0.27]), ra: 0.035, rb: 0.01, m: BONE, part: 32 });
    s.push({ k: 'dab', c: on([side * 0.07, 0.15, 0.01]), r: 0.036, m: eye });
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.11, 0.09, 0.09], m: skin, part: 15 });
  s.push({ k: 'egg', c: at([0, 0, -0.03]), r: [0.135, 0.11, 0.14], axes: j.bodyAxes, m: skin, part: 16 });
  s.push({ k: 'egg', c: at([0, 0.05, -0.05]), r: [0.09, 0.08, 0.1], axes: j.bodyAxes, m: belly, part: 16 });
  const sway = Math.sin((q.frame ?? 0) * 1.3) * 0.08;
  s.push({ k: 'tube', a: add(j.pelvis, [0, -0.06, 0]), b: add(j.pelvis, [sway, -0.28, 0.02]), ra: 0.035, rb: 0.022, m: skin, part: 17 });
  s.push({ k: 'tube', a: add(j.pelvis, [sway, -0.28, 0.02]), b: add(j.pelvis, [sway * 2.4, -0.38, 0.22]), ra: 0.022, rb: 0.016, m: skin, part: 17 });
  s.push({ k: 'tube', a: add(j.pelvis, [sway * 2.4, -0.38, 0.2]), b: add(j.pelvis, [sway * 2.4, -0.4, 0.31]), ra: 0.045, rb: 0.008, m: HORN, part: 18 });
  s.push({ k: 'egg', c: j.head, r: [0.155, 0.145, 0.14], axes: j.faceAxes, m: skin, part: 30 });
  s.push({ k: 'tube', a: on([0, 0.1, -0.03]), b: on([0, 0.23, -0.05]), ra: 0.045, rb: 0.018, m: skin, part: 30 });
  s.push({ k: 'egg', c: on([0, 0.12, -0.085]), r: [0.095, 0.045, 0.022], axes: j.faceAxes, m: BONE, part: 33 });
  return wholeBody(s, q, 0.36);
}

const THRALL: Build = {
  hip: 0.64, hipWide: 0.11, thigh: 0.33, shin: 0.32, torso: 0.3, neck: 0.16, head: 0.17,
  shoulderWide: 0.23, shoulderUp: 0.08, upperArm: 0.32, foreArm: 0.36, hunch: 0.5,
};

/** A starved husk with coals where its heart was. Alone it is weak. It is never alone. */
export function hellThrall(q: Pose, variant = 0): Shape[] {
  const j = skeleton(THRALL, q);
  const tone = [0x7d5a5e, 0x6b4a5c, 0x8a6450][variant % 3]!;
  const skin = hide(tone, 3 + variant, 7.5, 0.09);
  const rag = mat(0x3b2530, { pattern: (u, v, w) => (noise3(u * 16, v * 16, w * 16, 8) - 0.5) * 0.4 });
  const iron = mat(0x5e5a70, { shine: 0.5 });
  const eye = glowing(0xff6a2a);
  const s: Shape[] = [];
  const on = (p: V3): V3 => add(j.head, j.face(p));
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.085, rb: 0.055, m: skin, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.055, rb: 0.042, m: skin, part: 10 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.07, 0]), r: [0.06, 0.12, 0.045], m: skin, part: 10 + i });
    s.push({ k: 'egg', c: j.shoulder[i], r: [0.095, 0.095, 0.095], m: skin, part: 20 + i });
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.062, rb: 0.048, m: skin, part: 20 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.05, rb: 0.05, m: skin, part: 20 + i });
    s.push({ k: 'drum', c: lerp3(j.elbow[i], j.hand[i], 0.78), r: 0.068, h: 0.03, m: iron, part: 21 + i });
    for (const c of [-0.06, -0.01, 0.045]) s.push({ k: 'tube', a: j.hand[i], b: add(j.hand[i], [c, 0.07, -0.13]), ra: 0.028, rb: 0.008, m: BONE, part: 23 + i });
    s.push({ k: 'dab', c: on([side * 0.065, 0.15, 0.015]), r: 0.034, m: eye });
    // Broken horns, one shorter than the other
    s.push({ k: 'tube', a: on([side * 0.1, 0.02, 0.1]), b: on([side * 0.2, 0.03, i === variant % 2 ? 0.17 : 0.29]), ra: 0.04, rb: 0.014, m: HORN, part: 32 });
  }
  s.push({ k: 'egg', c: j.pelvis, r: [0.15, 0.11, 0.12], m: rag, part: 15 });
  s.push({ k: 'tube', a: add(j.pelvis, [0, 0.06, -0.02]), b: add(j.pelvis, [0.03, 0.09, -0.26]), ra: 0.09, rb: 0.05, m: rag, part: 15 });
  s.push({ k: 'tube', a: add(j.pelvis, [0, -0.06, -0.02]), b: add(j.pelvis, [-0.03, -0.12, -0.24]), ra: 0.09, rb: 0.05, m: rag, part: 15 });
  s.push({ k: 'egg', c: at([0, 0, -0.02]), r: [0.205, 0.145, 0.22], axes: j.bodyAxes, m: skin, part: 16 });
  // Coals showing between the ribs
  s.push({ k: 'dab', c: at([0, 0.17, 0.02]), r: 0.05, m: glowing(0xffa03a) });
  for (const z of [-0.06, 0.03, 0.11]) {
    for (const x of [-1, 1]) s.push({ k: 'tube', a: at([x * 0.03, 0.15, z]), b: at([x * 0.18, 0.06, z + 0.03]), ra: 0.018, rb: 0.015, m: BONE, part: 17 });
  }
  for (let i = 0; i < 4; i++) s.push({ k: 'tube', a: at([0, -0.12, -0.12 + i * 0.09]), b: at([0, -0.21, -0.08 + i * 0.09]), ra: 0.03, rb: 0.01, m: BONE, part: 18 });
  s.push({ k: 'tube', a: j.neck, b: j.head, ra: 0.06, rb: 0.06, m: skin, part: 30 });
  s.push({ k: 'egg', c: j.head, r: [0.14, 0.15, 0.15], axes: j.faceAxes, m: skin, part: 30 });
  s.push({ k: 'egg', c: on([0, 0.09, -0.11]), r: [0.09, 0.09, 0.07], axes: j.faceAxes, m: skin, part: 31 });
  s.push({ k: 'dab', c: on([0, 0.18, -0.11]), r: 0.04, m: mat(0x240a14, {}, 3) });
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

/**
 * Hellhounds, from the pack beasts to Gravemaw, the mother of the pack: crimson hide split by embers, a mask of
 * bare bone, a mane of spikes and a tail that burns.
 */
export function hound(clip: string, t: number, frame: number, big: boolean): Shape[] {
  const TAU = Math.PI * 2;
  const s: Shape[] = [];
  const skin = hide(big ? 0xa03444 : 0x8a3040, 21, big ? 3.6 : 4.5, big ? 0.085 : 0.1);
  const dark = hide(big ? 0x6a2238 : 0x5a2034, 27, big ? 3.6 : 4.5, 0.05);
  const eye = glowing(0xfff07a);
  const spike = mat(0xf07a30, { shine: 0.3 });
  const breath = Math.sin(t * TAU) * 0.018;
  const fat = big ? 1.32 : 1;
  let bodyUp = breath;
  let bodyTip = 0;
  let headUp = 0;
  let headOut = 0;
  let jaw = 0.12;
  // Paw offsets: forward and up, for front-left, front-right, back-left, back-right.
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
  const mid: V3 = [0, 0, 0.7];
  const B = (p: V3): V3 => add(add(pitch(add(p, [0, 0, -0.7]), bodyTip), mid), [0, 0, bodyUp]);
  const axes = turnAxes((p) => pitch(p, bodyTip));
  // Trunk
  s.push({ k: 'egg', c: B([0, 0.36, 0.76]), r: [0.29 * fat, 0.37, 0.32 * (big ? 1.2 : 1)], axes, m: skin, part: 1 });
  s.push({ k: 'egg', c: B([0, -0.06, 0.74]), r: [0.21 * fat, 0.42, 0.235 * (big ? 1.15 : 1)], axes, m: skin, part: 1 });
  s.push({ k: 'egg', c: B([0, -0.46, 0.74]), r: [0.25 * fat, 0.29, 0.28 * (big ? 1.12 : 1)], axes, m: skin, part: 1 });
  // Shoulder and hip armour of bare bone, and a great scar of embers down the chest
  if (big) {
    for (const x of [-1, 1]) {
      s.push({ k: 'egg', c: B([x * 0.32, 0.38, 0.93]), r: [0.1, 0.18, 0.13], axes, m: BONE, part: 2 });
      s.push({ k: 'tube', a: B([x * 0.36, 0.42, 1.02]), b: B([x * 0.53, 0.26, 1.13]), ra: 0.055, rb: 0.01, m: HORN, part: 3 });
      s.push({ k: 'tube', a: B([x * 0.36, 0.26, 1.0]), b: B([x * 0.5, 0.08, 1.1]), ra: 0.045, rb: 0.008, m: HORN, part: 3 });
      s.push({ k: 'egg', c: B([x * 0.27, -0.5, 0.92]), r: [0.1, 0.17, 0.14], axes, m: BONE, part: 4 });
      s.push({ k: 'tube', a: B([x * 0.3, -0.5, 0.98]), b: B([x * 0.45, -0.64, 1.14]), ra: 0.05, rb: 0.008, m: BONE, part: 5 });
    }
    for (let i = 0; i < 5; i++) s.push({ k: 'tube', a: B([0.05 * (i % 2 ? 1 : -1), 0.72 - i * 0.012, 0.92 - i * 0.09]), b: B([0.05 * (i % 2 ? -1 : 1), 0.72 - (i + 1) * 0.012, 0.83 - i * 0.09]), ra: 0.03, rb: 0.02, m: FIRE[1], part: 6 });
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
    for (const x of [-0.6, 0, 0.6]) s.push({ k: 'tube', a: add(paw, [x * r, 0.1, 0.01]), b: add(paw, [x * r * 1.25, 0.2, -0.03]), ra: 0.026, rb: 0.006, m: BONE, part: 20 + i });
    if (big) s.push({ k: 'tube', a: add(knee, [0, i < 2 ? -0.05 : 0.04, 0]), b: add(knee, [0, i < 2 ? -0.2 : 0.17, 0.06]), ra: 0.035, rb: 0.006, m: BONE, part: 24 + i });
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
  s.push({ k: 'egg', c: H([0, 0.08, 0.055]), r: [0.13, 0.16, 0.115], axes: faceAxes, m: BONE, part: 41 });
  s.push({ k: 'tube', a: H([0, 0.14, 0.01]), b: H([0, 0.43, -0.045]), ra: 0.105, rb: 0.056, m: BONE, part: 41 });
  // Two nostrils, a cracked brow ridge, and a split down the bone
  for (const x of [-1, 1]) {
    s.push({ k: 'dab', c: H([x * 0.034, 0.48, -0.025]), r: 0.022, m: PIT });
    s.push({ k: 'tube', a: H([x * 0.03, 0.2, 0.115]), b: H([x * 0.15, 0.1, 0.135]), ra: 0.034, rb: 0.02, m: BONE, part: 48 });
  }
  if (big) s.push({ k: 'tube', a: H([0.012, 0.17, 0.115]), b: H([-0.01, 0.4, 0.03]), ra: 0.012, rb: 0.006, m: PIT, part: 41 });
  const drop = jaw * 0.26;
  s.push({ k: 'tube', a: H([0, 0.08, -0.09]), b: H([0, 0.36, -0.12 - drop]), ra: 0.085, rb: 0.05, m: dark, part: 42 });
  if (jaw > 0.3) s.push({ k: 'tube', a: H([0, 0.1, -0.06 - drop * 0.3]), b: H([0, 0.34, -0.08 - drop * 0.6]), ra: 0.055, rb: 0.03, m: FIRE[clip === 'cast' ? 1 : 0], part: 43 });
  for (const x of [-1, 1]) {
    for (let i = 0; i < (big ? 4 : 2); i++) {
      const y = 0.2 + i * (big ? 0.07 : 0.13);
      s.push({ k: 'tube', a: H([x * 0.07, y, -0.05]), b: H([x * 0.075, y + 0.01, -0.12 - (i === (big ? 3 : 1) ? 0.04 : 0)]), ra: 0.018, rb: 0.005, m: BONE, part: 44 });
      s.push({ k: 'tube', a: H([x * 0.055, y - 0.02, -0.1 - drop * 0.8]), b: H([x * 0.06, y - 0.02, -0.03 - drop * 0.8]), ra: 0.016, rb: 0.005, m: BONE, part: 45 });
    }
    // Eyes sunk in the mask
    s.push({ k: 'dab', c: H([x * 0.105, 0.17, 0.05]), r: big ? 0.066 : 0.055, m: PIT });
    s.push({ k: 'dab', c: H([x * 0.1, 0.2, 0.045]), r: big ? 0.034 : 0.034, m: eye });
    // Two long fangs at the front, so the jaw reads from every side
    s.push({ k: 'tube', a: H([x * 0.05, 0.42, -0.07]), b: H([x * 0.066, 0.45, big ? -0.21 : -0.16]), ra: 0.022, rb: 0.005, m: BONE, part: 49 });
    // Ears and swept horns
    s.push({ k: 'tube', a: H([x * 0.13, -0.04, 0.1]), b: H([x * 0.24, -0.16, 0.2]), ra: 0.055, rb: 0.012, m: dark, part: 46 });
    const h1 = H([x * 0.09, 0.0, 0.13]);
    const h2 = H([x * 0.2, -0.1, 0.31]);
    s.push({ k: 'tube', a: h1, b: h2, ra: 0.05, rb: 0.036, m: HORN, part: 47 });
    s.push({ k: 'tube', a: h2, b: H([x * 0.17, 0.06, big ? 0.5 : 0.42]), ra: 0.036, rb: 0.006, m: HORN, part: 47 });
  }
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
      s.push({ k: 'tube', a: root, b: add(root, [out[0] * long, -0.13, out[2] * long]), ra: 0.055, rb: 0.007, m: i % 2 ? spike : mat(0xc4402c, { shine: 0.2 }), part: 54 + (i % 2) });
    }
  }
  // Mane and back spikes
  const spikes = big ? 13 : 7;
  for (let i = 0; i < spikes; i++) {
    const k = i / (spikes - 1);
    const base = k < 0.35 ? lerp3(add(skull, [0, -0.1, 0.08]), B([0, 0.4, 1.06]), k / 0.35) : lerp3(B([0, 0.4, 1.06]), B([0, -0.62, 0.96]), (k - 0.35) / 0.65);
    const tall = (k < 0.4 ? 0.26 : 0.19) * (1 - k * 0.35);
    for (const x of big && k < 0.45 ? [-0.55, 0, 0.55] : [0]) {
      s.push({ k: 'tube', a: add(base, [x * 0.2, 0, -Math.abs(x) * 0.07]), b: add(base, [x * 0.52, -0.13, tall - Math.abs(x) * 0.12]), ra: 0.05, rb: 0.007, m: i % 3 === 2 ? BONE : spike, part: 50 + (i % 2) });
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
