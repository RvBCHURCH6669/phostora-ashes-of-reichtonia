import { add, pitch, place, tilt, turnAxes, yaw, type Axes, type Shape, type V3 } from './bake';

/** Bone lengths of an upright figure, in metres. */
export interface Build {
  hip: number;
  hipWide: number;
  thigh: number;
  shin: number;
  torso: number;
  neck: number;
  head: number;
  shoulderWide: number;
  shoulderUp: number;
  upperArm: number;
  foreArm: number;
  /** How far the figure stoops forward when it stands still. */
  hunch: number;
}

/** Angles in radians. Legs: swing forward, knee bend. Arms: swing forward, out to the side, elbow bend. */
export interface Pose {
  up?: number;
  lean?: number;
  /** Leaning to the figure's left (above 0) or right: the weight goes from one foot to the other. */
  tip?: number;
  twist?: number;
  legL?: [number, number];
  legR?: [number, number];
  armL?: [number, number, number, number?];
  /** Swing, how far out, how far the elbow bends. The last one lays the forearm across the body. */
  armR?: [number, number, number, number?];
  nod?: number;
  /** How far the cloak streams behind. */
  cloak?: number;
  /** Whole-body forward roll. */
  spin?: number;
  /** Falling onto the back: 0 standing, 1 flat. */
  fall?: number;
  /** Counts frames, for flickering fire. */
  frame?: number;
  /** Which way the tool in the hand points, when it follows the work: x is the figure's left, y forward, z up. */
  hold?: V3;
}

export interface Joints {
  pelvis: V3;
  chest: V3;
  neck: V3;
  head: V3;
  /** Which way the chest and head are turned. */
  body: (p: V3) => V3;
  face: (p: V3) => V3;
  bodyAxes: Axes;
  faceAxes: Axes;
  shoulder: [V3, V3];
  elbow: [V3, V3];
  hand: [V3, V3];
  hip: [V3, V3];
  knee: [V3, V3];
  foot: [V3, V3];
}
/** Left is index 0 (the figure's own left), right is index 1. */
const SIDES = [1, -1] as const;

export function skeleton(b: Build, q: Pose): Joints {
  const lean = b.hunch + (q.lean ?? 0);
  const twist = q.twist ?? 0;
  const tip = q.tip ?? 0;
  const pelvis: V3 = [tip * 0.16, 0, b.hip + (q.up ?? 0)];
  const body = (p: V3): V3 => {
    const v = yaw(pitch(p, lean), twist);
    return tip ? tilt(v, tip) : v;
  };
  const face = (p: V3): V3 => yaw(pitch(p, lean * 0.35 + (q.nod ?? 0)), twist * 0.4);
  const chest = add(pelvis, body([0, 0, b.torso]));
  const neck = add(chest, body([0, 0, b.neck]));
  const head = add(neck, face([0, 0.02, b.head]));
  const arms: readonly (readonly [number, number, number, number?])[] = [q.armL ?? [0, 0.18, 0.15], q.armR ?? [0, 0.18, 0.15]];
  const legs = [q.legL ?? [0, 0], q.legR ?? [0, 0]] as const;
  const two = <T>(fn: (side: 1 | -1, i: 0 | 1) => T): [T, T] => [fn(SIDES[0], 0), fn(SIDES[1], 1)];
  const reach = (side: number, swing: number, out: number, len: number): V3 =>
    yaw([side * Math.sin(out) * len, Math.sin(swing) * Math.cos(out) * len, -Math.cos(swing) * Math.cos(out) * len], twist);
  const shoulder = two((s) => add(chest, body([s * b.shoulderWide, 0, b.shoulderUp])));
  const elbow = two((s, i) => add(shoulder[i], reach(s, arms[i][0], arms[i][1], b.upperArm)));
  const hand = two((s, i) => add(elbow[i], reach(s, arms[i][0] + arms[i][2], arms[i][3] ?? arms[i][1] * 0.4, b.foreArm)));
  const hip = two((s): V3 => add(pelvis, [s * b.hipWide, 0, -0.02]));
  const knee = two((_, i): V3 => add(hip[i], [0, Math.sin(legs[i][0]) * b.thigh, -Math.cos(legs[i][0]) * b.thigh]));
  const foot = two((_, i): V3 => add(knee[i], [0, Math.sin(legs[i][0] - legs[i][1]) * b.shin, -Math.cos(legs[i][0] - legs[i][1]) * b.shin]));
  return { pelvis, chest, neck, head, body, face, bodyAxes: turnAxes(body), faceAxes: turnAxes(face), shoulder, elbow, hand, hip, knee, foot };
}

/** Rolls or topples the finished figure. */
export function wholeBody(shapes: Shape[], q: Pose, middle: number): Shape[] {
  let out = shapes;
  if (q.spin) out = place(out, (p) => pitch(p, q.spin!), [0, 0, -middle * 0.35], [0, 0, middle]);
  if (q.fall) {
    const a = -q.fall * 1.45;
    out = place(out, (p) => tilt(pitch(p, a), q.fall! * 0.35), [0, 0.25 * q.fall, 0.12 * q.fall]);
  }
  return out;
}

const TAU = Math.PI * 2;
export interface Clip {
  frames: number;
  fps: number;
  loop: boolean;
}

/** The moves every upright figure has. `t` runs from 0 to 1 through the move. */
export const PERSON_CLIPS: Record<string, Clip> = {
  idle: { frames: 6, fps: 4.4, loop: true },
  walk: { frames: 8, fps: 12.5, loop: true },
  attack: { frames: 6, fps: 16, loop: false },
  cast: { frames: 4, fps: 11, loop: false },
  roll: { frames: 6, fps: 15.5, loop: false },
  hurt: { frames: 3, fps: 13, loop: false },
  death: { frames: 6, fps: 9, loop: false },
};
/** The blow of `attack` comes with its third picture. Whoever winds up waits just before it. */
export const WINDUP = 0.11;
export const STRIKE = 0.13;
/** Moves that only some people need: praying on both knees, and climbing over the side of a boat. */
export const EXTRA_CLIPS: Record<string, Clip> = {
  pray: { frames: 2, fps: 1.6, loop: true },
  climb: { frames: 4, fps: 8, loop: true },
  limp: { frames: 6, fps: 8, loop: true },
  flail: { frames: 6, fps: 14, loop: true },
  duck: { frames: 2, fps: 6, loop: true },
  cover: { frames: 2, fps: 7, loop: true },
  point: { frames: 2, fps: 5, loop: true },
  freeze: { frames: 2, fps: 11, loop: true },
  stumble: { frames: 5, fps: 7, loop: false },
  sit: { frames: 2, fps: 0.8, loop: true },
  haul: { frames: 6, fps: 11, loop: true },
  hold: { frames: 2, fps: 1.4, loop: true },
  talk: { frames: 6, fps: 5, loop: true },
  cheer: { frames: 4, fps: 7, loop: true },
  seat: { frames: 2, fps: 0.9, loop: true },
  drink: { frames: 3, fps: 3, loop: false },
  keep: { frames: 2, fps: 1.2, loop: true },
  toast: { frames: 4, fps: 4, loop: false },
  pour: { frames: 4, fps: 3.4, loop: false },
  heart: { frames: 3, fps: 2.6, loop: false },
  heave: { frames: 3, fps: 7, loop: false },
  grip: { frames: 2, fps: 1.4, loop: true },
  run: { frames: 8, fps: 15, loop: true },
  dig: { frames: 8, fps: 7, loop: true },
  hammer: { frames: 6, fps: 8, loop: true },
  knead: { frames: 6, fps: 6, loop: true },
  sweep: { frames: 6, fps: 6, loop: true },
  pick: { frames: 6, fps: 4, loop: true },
  wave: { frames: 6, fps: 8, loop: true },
};

export function personPose(clip: string, t: number, frame: number): Pose {
  const s = Math.sin(t * TAU);
  const c = Math.cos(t * TAU);
  switch (clip) {
    case 'walk':
      // Two steps. The hips go down with each of them, the shoulders turn against the hips, and the weight changes sides
      return {
        frame,
        up: Math.abs(c) * 0.055 - 0.03,
        lean: 0.12 + Math.abs(s) * 0.03,
        tip: -c * 0.055,
        twist: s * 0.2,
        nod: -0.03 + Math.abs(s) * 0.05,
        legL: [s * 0.74, c > 0 ? 0.95 * c : 0.08],
        legR: [-s * 0.74, c < 0 ? -0.95 * c : 0.08],
        armL: [-s * 0.72, 0.2, 0.42 + Math.max(0, -s) * 0.35],
        armR: [s * 0.72, 0.2, 0.42 + Math.max(0, s) * 0.35],
        cloak: 0.24 + 0.1 * Math.sin(t * TAU * 2 + 0.6),
      };
    case 'run':
      return {
        frame, up: Math.abs(c) * 0.085 - 0.03, lean: 0.3, nod: -0.12, twist: s * 0.24,
        legL: [s * 1.0 + 0.08, c > 0 ? 1.25 * c : 0.22], legR: [-s * 1.0 + 0.08, c < 0 ? -1.25 * c : 0.22], armL: [-s * 0.95, 0.2, 1.25], armR: [s * 0.95, 0.2, 1.25], cloak: 0.44 + 0.12 * Math.sin(t * TAU * 2),
      };
    case 'dig': {
      // Up over the shoulder slowly, down into the ground at once, and a short pull
      const k = [0.1, 0.45, 0.8, 1, 0.55, -0.1, -0.2, -0.05][frame % 8]!;
      const lift = Math.max(0, k);
      return { frame, up: -0.05 - (1 - lift) * 0.05, lean: 0.52 - 0.5 * lift, nod: 0.3 - 0.3 * lift, twist: -0.18 + 0.2 * lift, legL: [0.36, 0.34], legR: [-0.32, 0.22], armL: [0.75 + 0.9 * lift, -0.1, 0.5], armR: [0.55 + 1.35 * lift, 0.05, 0.6], hold: [0.1, 0.75 - 0.5 * lift, -0.75 + 1.7 * lift], cloak: 0.05 };
    }
    case 'hammer': {
      const k = [0.2, 0.7, 1, 0.5, -0.1, 0][frame % 6]!;
      return { frame, up: -0.02, lean: 0.22 - 0.14 * k, nod: 0.24, twist: 0.12 + 0.2 * k, legL: [0.24, 0.14], legR: [-0.22, 0.12], armL: [0.8, 0.12, 0.8], armR: [0.75 + 1.5 * k, 0.2, 0.55 + 0.4 * k], hold: [-0.1, 0.9 - 0.7 * k, -0.15 + 1.1 * k], cloak: 0.03 };
    }
    case 'knead':
      return { frame, up: -0.02 + 0.012 * s, lean: 0.24 + 0.1 * s, nod: 0.3, twist: 0.06 * c, legL: [0.12, 0.06], legR: [-0.1, 0.06], armL: [0.75 + 0.22 * s, 0.05, 0.7 - 0.25 * s], armR: [0.75 + 0.22 * s, 0.05, 0.7 - 0.25 * s], cloak: 0.02 };
    case 'sweep':
      return { frame, up: -0.02, lean: 0.2, nod: 0.24, twist: s * 0.42, legL: [0.16, 0.1], legR: [-0.14, 0.1], armL: [0.7, 0.05, 0.7], armR: [0.6, 0.05, 0.55], hold: [0.5 * s, 0.5, -0.75], cloak: 0.05 };
    case 'pick': {
      // Bends down for something small, and looks at it
      const k = [0.2, 0.75, 1, 1, 0.55, 0.1][frame % 6]!;
      return { frame, up: -0.24 * k, lean: 0.14 + 0.72 * k, nod: 0.2 + 0.2 * k, legL: [0.7 * k, 1.05 * k], legR: [0.2 * k, 1.0 * k], armL: [0.7, 0.05, 1.2 - 0.4 * k], armR: [0.45 + 0.7 * k, 0.05, 0.9 - 0.8 * k], cloak: 0.02 };
    }
    case 'wave':
      return { frame, up: 0.01 * s, lean: -0.04, nod: -0.12, twist: 0.08, armR: [2.5, 0.45 + 0.35 * s, 0.4], armL: [0.1, 0.24, 0.4], legL: [0.08, 0.04], legR: [-0.08, 0.04], cloak: 0.03 };
    case 'pray':
      return { frame, up: -0.3, lean: 0.16 + 0.05 * frame, nod: 0.42 + 0.1 * frame, legL: [0.12, 1.62], legR: [0.02, 1.62], armL: [0.75, -0.28, 1.35], armR: [0.75, -0.28, 1.35], cloak: 0 };
    case 'sit':
      // On the planks, back against something, looking at nothing
      return { frame, up: -0.5 - frame * 0.006, lean: -0.1, nod: 0.5 + frame * 0.05, twist: 0.06, legL: [1.5, 0.22], legR: [1.62, 0.95], armL: [0.42, 0.12, 0.55], armR: [0.85, -0.05, 0.75], cloak: 0 };
    case 'haul':
    case 'hold': {
      // Both hands on the poles of a stretcher. The arms hang straight, only the legs work.
      const k = clip === 'haul' ? 1 : 0;
      return { frame, up: (Math.abs(c) * 0.04 - 0.02) * k, lean: 0.1, twist: 0, nod: 0.05, legL: [s * 0.62 * k + 0.05, c > 0 ? 0.7 * c * k : 0.1], legR: [-s * 0.62 * k - 0.05, c < 0 ? -0.7 * c * k : 0.1], armL: [0.12, 0.13, 0.12], armR: [0.12, 0.13, 0.12], cloak: 0.1 * k };
    }
    case 'talk':
      return { frame, up: 0.012 * s, lean: 0.04, twist: s * 0.1, nod: 0.06 * c, armL: [0.55 + 0.35 * s, 0.35, 1.2], armR: [0.35 + 0.3 * c, 0.3, 1.0 + 0.3 * s], cloak: 0.03 };
    case 'cheer':
      // Both fists in the air, one after the other
      return { frame, up: Math.abs(c) * 0.07 - 0.02, lean: -0.1, twist: s * 0.12, nod: -0.3, legL: [0.2, 0.12], legR: [-0.18, 0.12], armL: [2.45 - s * 0.35, 0.28, 0.35], armR: [2.65 + s * 0.35, 0.22, 0.25], cloak: 0.08 };
    case 'seat':
      // On a throne: straight back, both arms on the rests
      return { frame, up: -0.19 + frame * 0.006, lean: -0.05, nod: 0.06, legL: [1.42, 1.42], legR: [1.42, 1.42], armL: [0.55, 0.34, 0.75], armR: [0.55, 0.34, 0.75], cloak: 0 };
    case 'drink': {
      // The flask goes up, the head goes back
      const k = [0.4, 0.85, 1][frame]!;
      return { frame, lean: -0.1 * k, nod: -0.42 * k, twist: 0.08, armR: [1.35 + 0.5 * k, -0.3, 1.7], armL: [0.1, 0.25, 0.4], cloak: 0.02 };
    }
    case 'keep':
      // Something small in both hands, held in front of the chest
      return { frame, up: 0.006 * frame, lean: 0.04, nod: 0.22, legL: [0.08, 0.04], legR: [-0.08, 0.04], armL: [0.78, -0.42, 1.32], armR: [0.82, -0.38, 1.28], hold: [0.05, 0.12, 0.99], cloak: 0.03 };
    case 'toast': {
      // One hand takes it, and lifts it as high as it goes. The eyes go up with it
      const k = [0.2, 0.6, 0.92, 1][frame]!;
      return { frame, up: 0.02 * k, lean: 0.02 - 0.12 * k, nod: 0.1 - 0.5 * k, legL: [0.1, 0.04], legR: [-0.1, 0.05], armR: [0.95 + 1.38 * k, 0.06, 1.15 - 1.1 * k], armL: [0.3 * (1 - k) + 0.06, 0.2, 0.6 - 0.2 * k], hold: [0, 0.05, 1], cloak: 0.05 };
    }
    case 'pour': {
      // The arm comes down in front, no lower than the shoulder, and only the hand turns over
      const k = [0.25, 0.7, 1, 1][frame]!;
      const over = [0.1, 0.45, 0.85, 1][frame]!;
      return { frame, up: 0.01, lean: 0.04, nod: -0.16, legL: [0.14, 0.05], legR: [-0.14, 0.07], armR: [2.33 - 0.62 * k, 0.05, 0.05], armL: [0.08, 0.2, 0.42], hold: [0, 0.15 + 0.95 * over, 1 - 1.62 * over], cloak: 0.05 };
    }
    case 'heart': {
      // The head goes down, and the fist comes to rest on the heart
      const k = [0.3, 0.8, 1][frame]!;
      return { frame, up: -0.01 * k, lean: 0.1 * k, nod: 0.5 * k, legL: [0.05, 0.03], legR: [-0.05, 0.03], armR: [0.3 + 0.2 * k, 0.1, 0.9 + 0.8 * k, -0.95 * k], armL: [0.08, 0.16, 0.3], hold: [0.8 * k, 0.1, 0.9 - 0.45 * k], cloak: 0.02 };
    }
    case 'grip':
      // Holds somebody up by the collar, without any trouble
      return { frame, up: 0.01 * frame, lean: -0.08, nod: 0.1, legL: [0.22, 0.12], legR: [-0.2, 0.1], armL: [1.5, -0.05, 0.35], armR: [1.5, -0.05, 0.35], cloak: 0.04 };
    case 'heave': {
      // And lets go
      const k = frame / 2;
      return { frame, up: 0.03 * k, lean: -0.22 + 0.62 * k, nod: 0.05, legL: [0.45, 0.25], legR: [-0.4, 0.15], armL: [2.5 - 1.1 * k, 0.1, 0.25], armR: [2.5 - 1.1 * k, 0.1, 0.25], cloak: 0.1 + 0.25 * k };
    }
    case 'limp':
      // One leg drags, one arm holds what hurts
      return { frame, up: -0.05 + Math.max(0, s) * 0.05, lean: 0.34, twist: 0.15 + s * 0.1, nod: 0.2, legL: [s * 0.55, c > 0 ? 0.7 * c : 0.1], legR: [-s * 0.22 - 0.1, 0.12], armL: [-s * 0.5, 0.35, 0.4], armR: [0.75, -0.35, 1.5], cloak: 0.1 };
    case 'flail':
      // Runs for dear life, with both arms in the air
      return { frame, up: Math.abs(c) * 0.06 - 0.02, lean: 0.26, twist: s * 0.22, nod: -0.25, legL: [s * 0.95, c > 0 ? 1.1 * c : 0.15], legR: [-s * 0.95, c < 0 ? -1.1 * c : 0.15], armL: [2.2 - s * 0.7, 0.45, 0.5], armR: [2.2 + s * 0.7, 0.45, 0.5], cloak: 0.4 };
    case 'duck':
      return { frame, up: -0.3 + frame * 0.015, lean: 0.62, nod: 0.55, legL: [1.15, 1.9], legR: [0.25, 1.75], armL: [2.35, 0.12 + frame * 0.05, 1.75], armR: [2.35, 0.12 + frame * 0.05, 1.75], cloak: 0 };
    case 'cover':
      // The shield goes up over the head
      return { frame, up: -0.1 + frame * 0.012, lean: 0.12, nod: 0.45, legL: [0.45, 0.6], legR: [-0.25, 0.55], armL: [2.75 + frame * 0.05, -0.2, 0.25], armR: [1.3, 0.2, 1.5], cloak: 0.03 };
    case 'point':
      return { frame, lean: -0.14, nod: -0.5, twist: -0.25 + frame * 0.05, legL: [0.3, 0.1], legR: [-0.3, 0.2], armR: [2.35 + frame * 0.09, 0.25, 0.04], armL: [0.6, 0.35, 1.7], cloak: 0.05 };
    case 'freeze':
      return { frame, up: -0.05, lean: -0.05, nod: -0.4, twist: frame ? 0.05 : -0.05, legL: [0.14, 0.3], legR: [-0.02, 0.28], armL: [0.85, -0.1, 1.85], armR: [0.85, -0.1, 1.85], cloak: 0 };
    case 'stumble': {
      // Trips, lands on both hands, and scrambles up again
      const k = [0.45, 0.95, 1, 0.8, 0.35][frame]!;
      return { frame, up: -0.34 * k, lean: 0.4 + 0.85 * k, nod: -0.5 * k, legL: [0.5 - 0.4 * k, 0.4 + 0.9 * k], legR: [-0.4 - 0.3 * k, 0.4 + 0.5 * k], armL: [1.5, 0.35, 0.2], armR: [1.75, 0.4, 0.15], cloak: 0.35 * k };
    }
    case 'climb':
      return { frame, up: 0.05 * Math.abs(s), lean: 0.34, nod: -0.3, legL: [0.7 + s * 0.65, 1.2 + s * 0.3], legR: [0.7 - s * 0.65, 1.2 - s * 0.3], armL: [2.2 + s * 0.45, 0.1, 0.5], armR: [2.2 - s * 0.45, 0.1, 0.5], cloak: 0.05 };
    case 'attack': {
      // Back over the shoulder, then all at once down and across, then slowly up again
      const wind = [0.55, 1, 0, 0, 0, 0][frame]!;
      const go = [0, 0, 0.72, 1, 0.7, 0.25][frame]!;
      return {
        frame, up: -0.03 * wind - 0.05 * go, lean: -0.12 * wind + 0.36 * go, tip: 0.07 * wind - 0.06 * go, twist: 0.75 * wind - 0.85 * go, nod: 0.05 * wind - 0.08 * go,
        legL: [0.2 + 0.3 * go, 0.12 + 0.3 * go], legR: [-0.22 - 0.24 * go - 0.12 * wind, 0.16 + 0.16 * wind], armR: [1.1 + 1.5 * wind - 0.35 * go, 0.55 * wind + 0.12 - 0.3 * go, 0.4 + 0.7 * wind - 0.25 * go], armL: [0.35 + 0.35 * wind - 0.6 * go, 0.4 + 0.25 * go, 0.8],
        cloak: 0.08 + 0.3 * go, hold: ([[-0.25, 0.1, 0.95], [-0.1, -0.5, 0.85], [-0.5, 0.85, 0.15], [0.35, 0.85, -0.4], [0.1, 0.9, -0.1], [-0.3, 0.5, 0.8]] as V3[])[frame]!,
      };
    }
    case 'cast': {
      const k = [0.35, 0.8, 1.05, 0.9][frame]!;
      return { frame, up: 0.03 * k - 0.02, lean: -0.14 + 0.28 * k, tip: 0.03 * k, armR: [0.5 + 1.2 * k, 0.32 - 0.1 * k, 0.9 - 0.65 * k], armL: [0.5 + 1.1 * k, 0.34 - 0.08 * k, 0.9 - 0.65 * k], legL: [0.24, 0.1], legR: [-0.24, 0.14], nod: -0.12 * k, cloak: 0.24 * k };
    }
    case 'roll':
      // Down over one shoulder, a ball, and up on one knee
      return { frame, spin: (t + 0.06) * TAU, up: -0.12 - 0.1 * Math.sin(t * Math.PI), lean: 0.7 + 0.35 * Math.sin(t * Math.PI), nod: 0.55, legL: [1.25 + 0.4 * Math.sin(t * Math.PI), 1.6 + 0.4 * Math.sin(t * Math.PI)], legR: [1.0 + 0.5 * Math.sin(t * Math.PI), 1.5 + 0.4 * Math.sin(t * Math.PI)], armL: [1.35, 0.2, 1.1], armR: [1.2, 0.25, 1.3], cloak: 0.1 * Math.sin(t * Math.PI) };
    case 'hurt':
      return { frame, up: [-0.04, -0.07, -0.02][frame]!, lean: [-0.4, -0.22, 0.05][frame]!, tip: [0.14, 0.08, 0][frame]!, nod: [-0.35, 0.1, 0.12][frame]!, twist: [0.3, 0.16, 0][frame]!, legL: [0.34, 0.4], legR: [-0.3, 0.3], armL: [[0.7, 0.45, 0.2][frame]!, [0.95, 0.7, 0.3][frame]!, 0.5], armR: [[0.5, 0.4, 0.2][frame]!, [0.95, 0.65, 0.3][frame]!, 0.6], cloak: -0.05 };
    case 'death': {
      // The knees give way first
      const sink = [0.4, 0.9, 0.7, 0.3, 0.1, 0][frame]!;
      const k = [0, 0.12, 0.45, 0.82, 1, 1][frame]!;
      return { frame, fall: k, up: -0.2 * sink, lean: 0.22 * sink - 0.15 * k, tip: 0.12 * sink, nod: 0.35 * sink - 0.2 * k, legL: [0.55 * sink + 0.35 * k, 1.1 * sink + 0.4 * k], legR: [0.2 * sink + 0.1 * k, 1.0 * sink + 0.2], armL: [0.3 * sink + 0.5 * k, 0.3 + 0.9 * k, 0.3], armR: [0.4 * sink + 0.3 * k, 0.3 + 0.8 * k, 0.2], cloak: 0.1 * sink };
    }
    default:
      // Breathes in and out, and shifts the weight a little
      return { frame, up: 0.02 * s - 0.004, lean: 0.03 * s, tip: 0.028 * Math.sin(t * TAU + 1), nod: -0.03 * s, twist: 0.03 * c, legL: [0.05, 0.03], legR: [-0.06, 0.05], armL: [0.06 - 0.03 * s, 0.22 + 0.05 * s, 0.38 + 0.05 * s], armR: [0.13 - 0.03 * s, 0.22 + 0.05 * s, 0.47 + 0.05 * s], cloak: 0.035 + 0.04 * c };
  }
}
