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
  twist?: number;
  legL?: [number, number];
  legR?: [number, number];
  armL?: [number, number, number];
  armR?: [number, number, number];
  nod?: number;
  /** How far the cloak streams behind. */
  cloak?: number;
  /** Whole-body forward roll. */
  spin?: number;
  /** Falling onto the back: 0 standing, 1 flat. */
  fall?: number;
  /** Counts frames, for flickering fire. */
  frame?: number;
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
  const pelvis: V3 = [0, 0, b.hip + (q.up ?? 0)];
  const body = (p: V3): V3 => yaw(pitch(p, lean), twist);
  const face = (p: V3): V3 => yaw(pitch(p, lean * 0.35 + (q.nod ?? 0)), twist * 0.4);
  const chest = add(pelvis, body([0, 0, b.torso]));
  const neck = add(chest, body([0, 0, b.neck]));
  const head = add(neck, face([0, 0.02, b.head]));
  const arms = [q.armL ?? [0, 0.18, 0.15], q.armR ?? [0, 0.18, 0.15]] as const;
  const legs = [q.legL ?? [0, 0], q.legR ?? [0, 0]] as const;
  const two = <T>(fn: (side: 1 | -1, i: 0 | 1) => T): [T, T] => [fn(SIDES[0], 0), fn(SIDES[1], 1)];
  const reach = (side: number, swing: number, out: number, len: number): V3 =>
    yaw([side * Math.sin(out) * len, Math.sin(swing) * Math.cos(out) * len, -Math.cos(swing) * Math.cos(out) * len], twist);
  const shoulder = two((s) => add(chest, body([s * b.shoulderWide, 0, b.shoulderUp])));
  const elbow = two((s, i) => add(shoulder[i], reach(s, arms[i][0], arms[i][1], b.upperArm)));
  const hand = two((s, i) => add(elbow[i], reach(s, arms[i][0] + arms[i][2], arms[i][1] * 0.4, b.foreArm)));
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
  idle: { frames: 4, fps: 4, loop: true },
  walk: { frames: 6, fps: 11, loop: true },
  attack: { frames: 3, fps: 12, loop: false },
  cast: { frames: 3, fps: 9, loop: false },
  roll: { frames: 5, fps: 13, loop: false },
  hurt: { frames: 2, fps: 10, loop: false },
  death: { frames: 5, fps: 8, loop: false },
};

export function personPose(clip: string, t: number, frame: number): Pose {
  const s = Math.sin(t * TAU);
  const c = Math.cos(t * TAU);
  switch (clip) {
    case 'walk':
      return {
        frame,
        up: Math.abs(c) * 0.045 - 0.02,
        lean: 0.12,
        twist: s * 0.16,
        legL: [s * 0.72, c > 0 ? 0.75 * c : 0.1],
        legR: [-s * 0.72, c < 0 ? -0.75 * c : 0.1],
        armL: [-s * 0.6, 0.22, 0.5],
        armR: [s * 0.6, 0.22, 0.5],
        cloak: 0.24 + 0.08 * Math.sin(t * TAU * 2),
      };
    case 'attack': {
      const k = frame / 2;
      return { frame, lean: 0.05 + 0.25 * k, twist: 0.6 - 1.1 * k, legL: [0.35, 0.1], legR: [-0.35, 0.2], armR: [2.3 - 1.6 * k, 0.35, 0.35], armL: [0.3, 0.5, 0.7], cloak: 0.1 + 0.15 * k };
    }
    case 'cast': {
      const k = Math.sin((frame / 2) * Math.PI * 0.5);
      return { frame, up: 0.02 * k, lean: -0.08 + 0.2 * k, armR: [0.6 + 1.1 * k, 0.25, 0.3], armL: [0.6 + 1.0 * k, 0.3, 0.3], legL: [0.2, 0.05], legR: [-0.2, 0.1], cloak: 0.18 * k };
    }
    case 'roll':
      return { frame, spin: t * TAU, up: -0.12, lean: 0.9, nod: 0.5, legL: [1.5, 1.9], legR: [1.3, 1.8], armL: [1.2, 0.2, 1.2], armR: [1.2, 0.2, 1.2], cloak: 0 };
    case 'hurt':
      return { frame, lean: -0.3 + 0.12 * frame, nod: -0.25, legL: [0.3, 0.3], legR: [-0.2, 0.25], armL: [0.4, 0.8, 0.5], armR: [0.3, 0.8, 0.6], cloak: -0.04 };
    case 'death': {
      const k = Math.min(1, frame / 3.4);
      return { frame, fall: k * k, lean: -0.15 * k, nod: -0.2 * k, legL: [0.35 * k, 0.4 * k], legR: [0.1 * k, 0.2], armL: [0.5 * k, 0.3 + 0.9 * k, 0.3], armR: [0.3 * k, 0.3 + 0.8 * k, 0.2], cloak: 0 };
    }
    default:
      return { frame, up: 0.018 * s, lean: 0.02 * s, armL: [0.05, 0.2 + 0.03 * s, 0.35], armR: [0.12, 0.2 + 0.03 * s, 0.45], cloak: 0.03 + 0.03 * s };
  }
}
