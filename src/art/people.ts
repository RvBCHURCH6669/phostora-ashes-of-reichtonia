import { add, bake, glowing, mat, STAIN, type Material, type Picture, type Shape, type V3 } from './bake';
import { mix } from './colour';
import { noise3 } from './noise';
import { skeleton, wholeBody, type Build, type Joints, type Pose } from './skeleton';

/** What a person looks like. The character creator (Milestone 4) will fill this in. */
export interface PersonLook {
  body: 'm' | 'f';
  skin: number;
  hair: number;
  hairStyle: 'short' | 'long' | 'bald';
  beard: boolean;
  /** Main cloth, second cloth, metal or leather, and cloak colours. */
  cloth: number;
  trim: number;
  armour: number;
  metal: boolean;
  cloak: number | null;
  weight: 'heavy' | 'light' | 'robe';
  /** A pointed hood, a thick scarf, and a long coat with a trimmed hem. */
  hood?: number;
  scarf?: number;
  coat?: number;
}

const PERSON: Build = {
  hip: 0.62, hipWide: 0.105, thigh: 0.31, shin: 0.29, torso: 0.3, neck: 0.19, head: 0.27,
  shoulderWide: 0.245, shoulderUp: 0.09, upperArm: 0.25, foreArm: 0.24, hunch: 0.02,
};

const weave = (u: number, v: number, w: number): number => (noise3(u * 14, v * 14, w * 14) - 0.5) * 0.18;

/** Cloth whose last few centimetres are trimmed in another colour. `long` is the length of the piece. */
const hemmed = (colour: number, trim: number, long: number, width = 0.075): Material =>
  mat(colour, { stain: mat(trim).ramp, pattern: (u, v) => (u > long - width ? STAIN + 0.05 : Math.sin(v * 5) * 0.09 - 0.1 * (u / long)) });
const far = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** `more` adds things only one person has, such as a hat or a pack, on the same joints. */
export function person(look: PersonLook, q: Pose, more?: (j: Joints) => Shape[]): Shape[] {
  const f = look.body === 'f';
  const b: Build = f ? { ...PERSON, shoulderWide: 0.215, hipWide: 0.11, hip: 0.6 } : PERSON;
  const j = skeleton(b, q);
  const skin = mat(look.skin);
  const cloth = mat(look.cloth, { pattern: weave });
  const trim = mat(look.trim, { shine: 0.5 });
  const armour = look.metal ? mat(look.armour, { shine: 0.75 }) : mat(look.armour, { pattern: weave });
  const leather = mat(0x5a3a2c, { pattern: weave });
  const hair = mat(look.hair, { pattern: (u, v, w) => (noise3(u * 26, v * 7, w * 7) - 0.5) * 0.4 });
  const s: Shape[] = [];
  const at = (p: V3): V3 => add(j.chest, j.body(p));
  const on = (p: V3): V3 => add(j.head, j.face(p));

  // Legs and boots
  for (const i of [0, 1] as const) {
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.1, rb: 0.08, m: cloth, part: 10 + i });
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.08, rb: 0.07, m: look.weight === 'heavy' ? armour : leather, part: 12 + i });
    s.push({ k: 'egg', c: add(j.foot[i], [0, 0.05, 0.0]), r: [0.075, 0.13, 0.065], m: look.weight === 'heavy' ? armour : leather, part: 12 + i });
  }
  // Body
  s.push({ k: 'egg', c: j.pelvis, r: [f ? 0.19 : 0.18, 0.14, 0.14], axes: j.bodyAxes, m: cloth, part: 20 });
  s.push({ k: 'egg', c: at([0, 0, -0.02]), r: [f ? 0.2 : 0.235, 0.165, 0.235], axes: j.bodyAxes, m: look.weight === 'robe' ? cloth : armour, part: 21 });
  if (f) s.push({ k: 'egg', c: at([0, 0.09, 0.03]), r: [0.155, 0.1, 0.09], axes: j.bodyAxes, m: look.weight === 'robe' ? cloth : armour, part: 21 });
  s.push({ k: 'drum', c: add(j.pelvis, j.body([0, 0, 0.1])), r: f ? 0.18 : 0.195, h: 0.03, axes: j.bodyAxes, m: leather, part: 22 });
  s.push({ k: 'dab', c: add(j.pelvis, j.body([0, 0.2, 0.1])), r: 0.035, m: trim });
  if (look.weight === 'robe') {
    s.push({ k: 'tube', a: add(j.pelvis, [0, 0, 0.02]), b: [j.pelvis[0], j.pelvis[1] - (q.cloak ?? 0) * 0.3, 0.17], ra: 0.17, rb: 0.24, m: cloth, part: 23 });
    s.push({ k: 'tube', a: add(j.pelvis, [0, 0.15, 0]), b: [0, j.pelvis[1] + 0.22, 0.12], ra: 0.03, rb: 0.035, m: trim, part: 23 });
  } else {
    // Short tunic skirt
    s.push({ k: 'tube', a: add(j.pelvis, [0, 0, 0]), b: add(j.pelvis, [0, -(q.cloak ?? 0) * 0.15, -0.14]), ra: 0.17, rb: 0.2, m: cloth, part: 23 });
  }
  // Arms
  for (const i of [0, 1] as const) {
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.075, rb: 0.065, m: cloth, part: 30 + i });
    s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.068, rb: 0.055, m: look.weight === 'heavy' ? armour : leather, part: 32 + i });
    s.push({ k: 'egg', c: j.hand[i], r: [0.062, 0.062, 0.062], m: skin, part: 34 + i });
    if (look.weight === 'heavy') {
      s.push({ k: 'egg', c: add(j.shoulder[i], [0, 0, 0.03]), r: [0.125, 0.125, 0.1], axes: j.bodyAxes, m: armour, part: 36 + i });
      s.push({ k: 'dab', c: add(j.shoulder[i], [0, 0.08, 0.08]), r: 0.03, m: trim });
    }
  }
  // Cloak
  if (look.cloak !== null) {
    const collar = mat(look.cloak);
    const sway = q.cloak ?? 0;
    for (const x of [-1, -0.35, 0.35, 1]) {
      const top = at([x * 0.17, -0.13, 0.15]);
      const hem: V3 = [j.chest[0] + x * 0.27, j.chest[1] - 0.24 - sway - 0.04 * (1 - Math.abs(x)), 0.2 + sway * 0.4];
      s.push({ k: 'tube', a: top, b: hem, ra: 0.075, rb: 0.115, m: hemmed(look.cloak, look.trim, far(top, hem), 0.05), part: 40 });
    }
    s.push({ k: 'tube', a: at([-0.2, 0.02, 0.19]), b: at([0.2, 0.02, 0.19]), ra: 0.075, rb: 0.075, m: collar, part: 41 });
    s.push({ k: 'dab', c: at([0.09, 0.2, 0.15]), r: 0.035, m: trim });
  }
  if (look.coat !== undefined) {
    // Split at the front, so the legs show when walking
    const sway = q.cloak ?? 0;
    for (const [x, y] of [[-0.21, 0.08], [0.21, 0.08], [-0.2, -0.1], [0.2, -0.1], [0, -0.17], [-0.12, 0.16], [0.12, 0.16]] as const) {
      const top = add(j.pelvis, j.body([x * 0.62, y * 0.7, 0.14]));
      const hem: V3 = [j.pelvis[0] + x * 1.25, j.pelvis[1] + y * 1.35 - sway * 0.8, 0.24 + sway * 0.2];
      s.push({ k: 'tube', a: top, b: hem, ra: 0.1, rb: 0.1, m: hemmed(look.coat, look.trim, far(top, hem), 0.02), part: 42 });
    }
    s.push({ k: 'egg', c: at([0, 0, -0.02]), r: [0.235, 0.18, 0.235], axes: j.bodyAxes, m: mat(look.coat, { pattern: weave }), part: 43 });
    s.push({ k: 'tube', a: at([0.02, 0.19, 0.16]), b: add(j.pelvis, j.body([0.02, 0.19, 0.06])), ra: 0.022, rb: 0.022, m: trim, part: 44 });
    s.push({ k: 'drum', c: add(j.pelvis, j.body([0, 0, 0.12])), r: 0.215, h: 0.032, axes: j.bodyAxes, m: trim, part: 45 });
    for (const i of [0, 1] as const) s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.085, rb: 0.08, m: mat(look.coat), part: 30 + i });
  }
  if (look.scarf !== undefined) {
    const wool = mat(look.scarf, { pattern: (u, v, w) => (noise3(u * 12, v * 12, w * 12, 6) - 0.5) * 0.25 });
    s.push({ k: 'egg', c: at([0, 0.02, 0.2]), r: [0.2, 0.185, 0.085], axes: j.bodyAxes, m: wool, part: 46 });
    if (look.hood !== undefined) s.push({ k: 'tube', a: at([0.1, 0.17, 0.16]), b: at([0.13, 0.21, -0.1]), ra: 0.05, rb: 0.045, m: wool, part: 46 });
  }
  // Head
  s.push({ k: 'tube', a: j.neck, b: j.head, ra: 0.08, rb: 0.08, m: skin, part: 50 });
  s.push({ k: 'egg', c: j.head, r: [0.235, 0.23, 0.25], axes: j.faceAxes, m: skin, part: 50 });
  s.push({ k: 'egg', c: on([0, 0.1, -0.1]), r: [0.14, 0.12, 0.11], axes: j.faceAxes, m: skin, part: 50 });
  for (const x of [-1, 1]) s.push({ k: 'egg', c: on([x * 0.215, 0, -0.02]), r: [0.03, 0.045, 0.055], axes: j.faceAxes, m: skin, part: 50 });
  const eye = mat(0x1a1030, {}, 3);
  for (const x of [-1, 1]) s.push({ k: 'dab', c: on([x * 0.095, 0.225, -0.02]), r: 0.034, m: eye });
  s.push({ k: 'dab', c: on([0, 0.2, -0.135]), r: 0.028, m: mat(mix(look.skin, 0x7a1f28, 0.5), {}, 3) });
  if (look.hairStyle !== 'bald') {
    s.push({ k: 'egg', c: on([0, -0.045, 0.075]), r: [0.27, 0.26, 0.235], axes: j.faceAxes, m: hair, part: 51 });
    for (const [x, y, z] of [[-0.13, 0.17, 0.13], [0.02, 0.19, 0.15], [0.14, 0.16, 0.12], [-0.21, 0.03, 0.03], [0.21, 0.03, 0.03]] as const) {
      s.push({ k: 'egg', c: on([x, y, z]), r: [0.075, 0.06, 0.07], axes: j.faceAxes, m: hair, part: 51 });
    }
    if (look.hairStyle === 'long') {
      s.push({ k: 'tube', a: on([0, -0.12, 0.05]), b: add(at([0, -0.2 - (q.cloak ?? 0) * 0.5, 0.05]), [0, 0, 0]), ra: 0.21, rb: 0.12, m: hair, part: 51 });
      for (const x of [-1, 1]) s.push({ k: 'tube', a: on([x * 0.19, 0.05, 0]), b: at([x * 0.19, 0.08, 0.1]), ra: 0.06, rb: 0.04, m: hair, part: 51 });
    }
  }
  if (look.beard) {
    s.push({ k: 'egg', c: on([0, 0.13, -0.16]), r: [0.13, 0.1, 0.13], axes: j.faceAxes, m: hair, part: 52 });
  }
  if (look.hood !== undefined) {
    const felt = mat(look.hood, { stain: mat(look.trim).ramp, pattern: (u, v, w) => (v > 0.115 && w < 0.2 ? STAIN : (noise3(u * 11, v * 11, w * 11, 4) - 0.5) * 0.2) });
    s.push({ k: 'egg', c: on([0, -0.07, 0.07]), r: [0.295, 0.27, 0.285], axes: j.faceAxes, m: felt, part: 53 });
    const crown = on([0, -0.08, 0.26]);
    const bend = on([0.02, -0.22, 0.43]);
    s.push({ k: 'tube', a: crown, b: bend, ra: 0.19, rb: 0.09, m: mat(look.hood), part: 53 });
    s.push({ k: 'tube', a: bend, b: on([0.05, -0.4 - (q.cloak ?? 0) * 0.3, 0.42]), ra: 0.09, rb: 0.03, m: mat(look.hood), part: 53 });
  }
  if (more) s.push(...more(j));
  return wholeBody(s, q, 0.72);
}

const STEEL = mat(0xaab6d4, { shine: 0.9 });
const DARK = mat(0x6c7690);
const GOLD = mat(0xe0b04c, { shine: 0.6 });
const WOOD = mat(0x7a4a30, { pattern: (u, v) => (noise3(u * 3, v * 30, 0) - 0.5) * 0.3 });
const GRIP = mat(0x4a2a24);
const COAL = glowing(0xff8a2a);

/** Weapons point to the right. The game turns them toward the aim. `grip` is where the hand holds them. */
const WEAPONS: Record<string, Shape[]> = {
  // Not a weapon at all: two horns, a sounding shell and a few strings
  lyre: [
    { k: 'egg', c: [0.1, 0, 0], r: [0.11, 0.05, 0.15], m: WOOD },
    { k: 'tube', a: [0.14, 0, 0.12], b: [0.36, 0, 0.19], ra: 0.03, rb: 0.024, m: GOLD },
    { k: 'tube', a: [0.14, 0, -0.12], b: [0.36, 0, -0.19], ra: 0.03, rb: 0.024, m: GOLD },
    { k: 'tube', a: [0.36, 0, 0.19], b: [0.52, 0, 0.13], ra: 0.024, rb: 0.02, m: GOLD },
    { k: 'tube', a: [0.36, 0, -0.19], b: [0.52, 0, -0.13], ra: 0.024, rb: 0.02, m: GOLD },
    { k: 'tube', a: [0.45, 0, -0.18], b: [0.45, 0, 0.18], ra: 0.022, rb: 0.022, m: WOOD },
    { k: 'tube', a: [0.12, 0.03, 0.04], b: [0.45, 0.02, 0.05], ra: 0.008, rb: 0.008, m: mat(0xf4f0ff) },
    { k: 'tube', a: [0.12, 0.03, -0.04], b: [0.45, 0.02, -0.05], ra: 0.008, rb: 0.008, m: mat(0xf4f0ff) },
  ],
  sword: [
    { k: 'box', c: [0.55, 0, 0], r: [0.4, 0.012, 0.045], m: STEEL },
    { k: 'tube', a: [0.95, 0, 0], b: [1.06, 0, 0], ra: 0.04, rb: 0.01, m: STEEL },
    { k: 'box', c: [0.15, 0, 0], r: [0.03, 0.04, 0.13], m: GOLD },
    { k: 'tube', a: [-0.06, 0, 0], b: [0.13, 0, 0], ra: 0.03, rb: 0.03, m: GRIP },
    { k: 'egg', c: [-0.09, 0, 0], r: [0.045, 0.045, 0.045], m: GOLD },
  ],
  // The flame between the prongs is drawn by the game, so it can move
  staff: [
    { k: 'tube', a: [-0.6, 0, 0.015], b: [0.1, 0, -0.01], ra: 0.036, rb: 0.034, m: WOOD },
    { k: 'tube', a: [0.1, 0, -0.01], b: [0.74, 0, 0.01], ra: 0.034, rb: 0.042, m: WOOD },
    { k: 'tube', a: [0.72, 0, 0], b: [0.86, 0, -0.13], ra: 0.042, rb: 0.03, m: WOOD },
    { k: 'tube', a: [0.72, 0, 0], b: [0.86, 0, 0.13], ra: 0.042, rb: 0.03, m: WOOD },
    { k: 'tube', a: [0.86, 0, -0.13], b: [1.0, 0, -0.09], ra: 0.03, rb: 0.015, m: WOOD },
    { k: 'tube', a: [0.86, 0, 0.13], b: [1.0, 0, 0.09], ra: 0.03, rb: 0.015, m: WOOD },
    { k: 'box', c: [0.62, 0, 0], r: [0.035, 0.05, 0.055], m: GOLD },
    { k: 'box', c: [-0.5, 0, 0], r: [0.03, 0.05, 0.05], m: GOLD },
    { k: 'egg', c: [0.84, 0, 0], r: [0.07, 0.07, 0.07], m: COAL },
  ],
  bow: [
    { k: 'tube', a: [0.2, 0, 0.0], b: [0.16, 0, 0.26], ra: 0.035, rb: 0.03, m: WOOD },
    { k: 'tube', a: [0.16, 0, 0.26], b: [0.02, 0, 0.46], ra: 0.03, rb: 0.018, m: WOOD },
    { k: 'tube', a: [0.2, 0, 0.0], b: [0.16, 0, -0.26], ra: 0.035, rb: 0.03, m: WOOD },
    { k: 'tube', a: [0.16, 0, -0.26], b: [0.02, 0, -0.46], ra: 0.03, rb: 0.018, m: WOOD },
    { k: 'tube', a: [0.02, 0, 0.46], b: [0.02, 0, -0.46], ra: 0.01, rb: 0.01, m: mat(0xe8e0f4) },
    { k: 'egg', c: [0.2, 0, 0], r: [0.05, 0.05, 0.09], m: GOLD },
  ],
  greatsword: [
    { k: 'box', c: [0.78, 0, 0], r: [0.58, 0.014, 0.062], m: STEEL },
    { k: 'box', c: [0.68, 0, 0], r: [0.46, 0.02, 0.014], m: DARK },
    { k: 'tube', a: [1.35, 0, 0], b: [1.48, 0, 0], ra: 0.056, rb: 0.01, m: STEEL },
    { k: 'box', c: [0.2, 0, 0], r: [0.032, 0.045, 0.2], m: GOLD },
    { k: 'tube', a: [-0.24, 0, 0], b: [0.18, 0, 0], ra: 0.032, rb: 0.032, m: GRIP },
    { k: 'egg', c: [-0.28, 0, 0], r: [0.055, 0.055, 0.055], m: GOLD },
  ],
  twin: [
    { k: 'box', c: [0.4, 0, 0], r: [0.27, 0.012, 0.042], m: STEEL },
    { k: 'tube', a: [0.67, 0, 0.0], b: [0.82, 0, 0.03], ra: 0.04, rb: 0.01, m: STEEL },
    { k: 'box', c: [0.11, 0, 0], r: [0.022, 0.035, 0.085], m: GOLD },
    { k: 'tube', a: [-0.07, 0, 0], b: [0.1, 0, 0], ra: 0.028, rb: 0.028, m: GRIP },
  ],
  handaxe: [
    { k: 'tube', a: [-0.14, 0, 0], b: [0.62, 0, 0], ra: 0.03, rb: 0.032, m: WOOD },
    { k: 'box', c: [0.52, 0, 0.1], r: [0.075, 0.018, 0.08], m: STEEL },
    { k: 'box', c: [0.51, 0, 0.2], r: [0.14, 0.012, 0.04], m: STEEL },
    { k: 'egg', c: [0.52, 0, 0], r: [0.05, 0.05, 0.05], m: DARK },
    { k: 'egg', c: [-0.15, 0, 0], r: [0.036, 0.036, 0.036], m: GOLD },
  ],
  crossbow: [
    { k: 'tube', a: [-0.3, 0, -0.03], b: [0.5, 0, 0], ra: 0.05, rb: 0.036, m: WOOD },
    { k: 'tube', a: [0.44, 0, 0], b: [0.32, 0, 0.36], ra: 0.036, rb: 0.018, m: STEEL },
    { k: 'tube', a: [0.44, 0, 0], b: [0.32, 0, -0.36], ra: 0.036, rb: 0.018, m: STEEL },
    { k: 'tube', a: [0.32, 0, 0.36], b: [0.08, 0, 0], ra: 0.01, rb: 0.01, m: mat(0xe8e0f4) },
    { k: 'tube', a: [0.32, 0, -0.36], b: [0.08, 0, 0], ra: 0.01, rb: 0.01, m: mat(0xe8e0f4) },
    { k: 'tube', a: [0.06, 0.05, 0], b: [0.6, 0.05, 0], ra: 0.014, rb: 0.012, m: GOLD },
  ],
  wand: [
    { k: 'tube', a: [-0.1, 0, 0], b: [0.42, 0, 0], ra: 0.03, rb: 0.018, m: WOOD },
    { k: 'box', c: [0.06, 0, 0], r: [0.02, 0.036, 0.036], m: GOLD },
    { k: 'egg', c: [0.47, 0, 0], r: [0.05, 0.05, 0.05], m: COAL },
  ],
  spear: [
    { k: 'tube', a: [-0.85, 0, 0], b: [0.95, 0, 0], ra: 0.03, rb: 0.028, m: WOOD },
    { k: 'tube', a: [0.93, 0, 0], b: [1.06, 0, 0], ra: 0.055, rb: 0.045, m: STEEL },
    { k: 'tube', a: [1.06, 0, 0], b: [1.26, 0, 0], ra: 0.052, rb: 0.008, m: STEEL },
    { k: 'box', c: [0.9, 0, 0], r: [0.03, 0.04, 0.05], m: GOLD },
  ],
  // Tools. They hang in the hands of people who have never held a sword
  hoe: [
    { k: 'tube', a: [-0.5, 0, 0], b: [0.72, 0, 0], ra: 0.032, rb: 0.03, m: WOOD },
    { k: 'box', c: [0.72, 0, -0.09], r: [0.02, 0.075, 0.1], m: STEEL },
    { k: 'egg', c: [0.72, 0, 0], r: [0.045, 0.045, 0.045], m: DARK },
  ],
  flask: [
    // Silver, with a cap of bright copper, and a line of light down its side
    { k: 'egg', c: [0.02, 0, 0], r: [0.17, 0.12, 0.07], m: mat(0xc8ccd8) },
    { k: 'egg', c: [0.05, 0.05, 0.05], r: [0.1, 0.035, 0.035], m: mat(0xffffff) },
    { k: 'tube', a: [0.16, 0, 0], b: [0.24, 0, 0], ra: 0.05, rb: 0.042, m: mat(0xa8acb8) },
    { k: 'tube', a: [0.24, 0, 0], b: [0.32, 0, 0], ra: 0.06, rb: 0.055, m: mat(0xf08a38) },
    { k: 'egg', c: [0.32, 0, 0], r: [0.03, 0.055, 0.055], m: mat(0xffc870) },
  ],
  broom: [
    { k: 'tube', a: [-0.5, 0, 0], b: [0.6, 0, 0], ra: 0.028, rb: 0.028, m: WOOD },
    { k: 'tube', a: [0.56, 0, 0], b: [0.86, 0, 0], ra: 0.045, rb: 0.11, m: mat(0xc8a050, { pattern: (u, v) => Math.sin(Math.atan2(u, v) * 14) * 0.3 }) },
    { k: 'tube', a: [0.56, 0, 0], b: [0.62, 0, 0], ra: 0.056, rb: 0.06, m: DARK },
  ],
  crook: [
    { k: 'tube', a: [-0.7, 0, 0], b: [0.66, 0, 0], ra: 0.03, rb: 0.028, m: WOOD },
    { k: 'tube', a: [0.66, 0, 0], b: [0.8, 0, 0.06], ra: 0.028, rb: 0.026, m: WOOD },
    { k: 'tube', a: [0.8, 0, 0.06], b: [0.78, 0, 0.17], ra: 0.026, rb: 0.024, m: WOOD },
    { k: 'tube', a: [0.78, 0, 0.17], b: [0.66, 0, 0.17], ra: 0.024, rb: 0.02, m: WOOD },
  ],
  hammer: [
    { k: 'tube', a: [-0.1, 0, 0], b: [0.42, 0, 0], ra: 0.03, rb: 0.03, m: WOOD },
    { k: 'box', c: [0.44, 0, 0], r: [0.062, 0.06, 0.12], m: STEEL },
  ],
  daggers: [
    { k: 'box', c: [0.26, 0, 0], r: [0.16, 0.01, 0.034], m: STEEL },
    { k: 'tube', a: [0.42, 0, 0], b: [0.52, 0, 0], ra: 0.032, rb: 0.008, m: STEEL },
    { k: 'box', c: [0.08, 0, 0], r: [0.018, 0.03, 0.07], m: GOLD },
    { k: 'tube', a: [-0.06, 0, 0], b: [0.07, 0, 0], ra: 0.026, rb: 0.026, m: GRIP },
  ],
  axe: [
    { k: 'tube', a: [-0.35, 0, 0], b: [0.92, 0, 0], ra: 0.034, rb: 0.036, m: WOOD },
    { k: 'box', c: [0.74, 0, 0.13], r: [0.09, 0.018, 0.09], m: STEEL },
    { k: 'box', c: [0.74, 0, 0.24], r: [0.17, 0.012, 0.045], m: STEEL },
    { k: 'box', c: [0.74, 0, -0.13], r: [0.09, 0.018, 0.09], m: STEEL },
    { k: 'box', c: [0.74, 0, -0.24], r: [0.17, 0.012, 0.045], m: STEEL },
    { k: 'egg', c: [0.74, 0, 0], r: [0.07, 0.06, 0.07], m: GOLD },
    { k: 'tube', a: [0.9, 0, 0], b: [1.04, 0, 0], ra: 0.03, rb: 0.008, m: STEEL },
  ],
  mace: [
    { k: 'tube', a: [-0.1, 0, 0], b: [0.56, 0, 0], ra: 0.03, rb: 0.032, m: WOOD },
    { k: 'egg', c: [0.66, 0, 0], r: [0.12, 0.1, 0.1], m: STEEL },
    { k: 'box', c: [0.66, 0, 0], r: [0.09, 0.022, 0.145], m: STEEL },
    { k: 'box', c: [0.66, 0, 0], r: [0.09, 0.145, 0.022], m: STEEL },
    { k: 'tube', a: [0.76, 0, 0], b: [0.85, 0, 0], ra: 0.036, rb: 0.012, m: GOLD },
    { k: 'box', c: [0.5, 0, 0], r: [0.022, 0.045, 0.045], m: GOLD },
    { k: 'egg', c: [-0.11, 0, 0], r: [0.04, 0.04, 0.04], m: GOLD },
  ],
  rapier: [
    { k: 'tube', a: [0.14, 0, 0], b: [1.12, 0, 0], ra: 0.026, rb: 0.01, m: STEEL },
    { k: 'egg', c: [0.12, 0, 0], r: [0.055, 0.095, 0.095], m: GOLD },
    { k: 'tube', a: [0.1, 0, -0.09], b: [-0.08, 0, -0.06], ra: 0.016, rb: 0.014, m: GOLD },
    { k: 'tube', a: [-0.08, 0, 0], b: [0.1, 0, 0], ra: 0.026, rb: 0.026, m: GRIP },
    { k: 'egg', c: [-0.1, 0, 0], r: [0.036, 0.036, 0.036], m: GOLD },
  ],
};
export const weaponShapes = (id: string): readonly Shape[] => WEAPONS[id]!;

/** `colour` repaints the blade of a sword or the wood of a bow or staff. */
export function weaponPicture(id: string, ppm: number, colour?: number): Picture & { ox: number; oy: number } {
  const plain = WEAPONS[id];
  if (!plain) throw new Error(`There is no weapon picture called "${id}".`);
  const wooden = id === 'bow' || id === 'staff' || id === 'wand' || id === 'crossbow';
  const paint = colour === undefined ? null : mat(colour, wooden ? {} : { shine: 0.9 });
  const shapes = paint ? plain.map((s) => ('m' in s && (wooden ? s.m === WOOD : s.m === STEEL) ? { ...s, m: paint } : s)) : plain;
  // Thin shafts and blades would fall between the pixels
  const thick = { spear: 1.55, wand: 1.7, daggers: 1.35, handaxe: 1.15 }[id] ?? 1;
  const drawn = thick === 1 ? shapes : shapes.map((s): Shape => (s.k === 'tube' ? { ...s, ra: s.ra * thick, rb: s.rb * thick } : s.k === 'box' ? { ...s, r: [s.r[0], s.r[1] * thick, s.r[2] * thick] } : s));
  const w = Math.ceil(ppm * 2.3) + 4;
  const h = Math.ceil(ppm * 1.2) + 4;
  const ox = Math.round(ppm * 0.7);
  const oy = h >> 1;
  return { ...bake(drawn, { w, h, ox, oy, ppm, camera: 0 }), ox, oy };
}
export const WEAPON_IDS = Object.keys(WEAPONS);
