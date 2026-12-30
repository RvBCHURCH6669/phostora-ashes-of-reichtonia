import { add, bake, glowing, mat, type Picture, type Shape, type V3 } from './bake';
import { mix } from './colour';
import { noise3 } from './noise';
import { skeleton, wholeBody, type Build, type Pose } from './skeleton';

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
}

export const HERO_LOOK: PersonLook = {
  body: 'm', skin: 0xe0a882, hair: 0xd9d3e6, hairStyle: 'short', beard: false,
  cloth: 0x3b4266, trim: 0xe0b04c, armour: 0x9aa6c4, metal: true, cloak: 0x1fb5a4, weight: 'heavy',
};

const PERSON: Build = {
  hip: 0.62, hipWide: 0.105, thigh: 0.31, shin: 0.29, torso: 0.3, neck: 0.19, head: 0.27,
  shoulderWide: 0.245, shoulderUp: 0.09, upperArm: 0.25, foreArm: 0.24, hunch: 0.02,
};

const weave = (u: number, v: number, w: number): number => (noise3(u * 14, v * 14, w * 14) - 0.5) * 0.18;

export function person(look: PersonLook, q: Pose): Shape[] {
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
    const cloak = mat(look.cloak, { pattern: (_, v) => Math.sin(v * 5) * 0.09 });
    const sway = q.cloak ?? 0;
    for (const x of [-1, -0.35, 0.35, 1]) {
      const top = at([x * 0.17, -0.13, 0.15]);
      const hem: V3 = [j.chest[0] + x * 0.27, j.chest[1] - 0.24 - sway - 0.04 * (1 - Math.abs(x)), 0.2 + sway * 0.4];
      s.push({ k: 'tube', a: top, b: hem, ra: 0.075, rb: 0.115, m: cloak, part: 40 });
    }
    s.push({ k: 'tube', a: at([-0.2, 0.02, 0.19]), b: at([0.2, 0.02, 0.19]), ra: 0.075, rb: 0.075, m: cloak, part: 41 });
    s.push({ k: 'dab', c: at([0.09, 0.2, 0.15]), r: 0.035, m: trim });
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
  return wholeBody(s, q, 0.72);
}

const STEEL = mat(0xaab6d4, { shine: 0.9 });
const GOLD = mat(0xe0b04c, { shine: 0.6 });
const WOOD = mat(0x7a4a30, { pattern: (u, v) => (noise3(u * 3, v * 30, 0) - 0.5) * 0.3 });
const GRIP = mat(0x4a2a24);
const GEM = glowing(0x59e3ff);

/** Weapons point to the right. The game turns them toward the aim. `grip` is where the hand holds them. */
const WEAPONS: Record<string, Shape[]> = {
  sword: [
    { k: 'box', c: [0.55, 0, 0], r: [0.4, 0.012, 0.045], m: STEEL },
    { k: 'tube', a: [0.95, 0, 0], b: [1.06, 0, 0], ra: 0.04, rb: 0.01, m: STEEL },
    { k: 'box', c: [0.15, 0, 0], r: [0.03, 0.04, 0.13], m: GOLD },
    { k: 'tube', a: [-0.06, 0, 0], b: [0.13, 0, 0], ra: 0.03, rb: 0.03, m: GRIP },
    { k: 'egg', c: [-0.09, 0, 0], r: [0.045, 0.045, 0.045], m: GOLD },
  ],
  staff: [
    { k: 'tube', a: [-0.55, 0, 0], b: [0.72, 0, 0], ra: 0.035, rb: 0.035, m: WOOD },
    { k: 'tube', a: [0.7, 0, -0.02], b: [0.86, 0, -0.11], ra: 0.04, rb: 0.025, m: GOLD },
    { k: 'tube', a: [0.7, 0, 0.02], b: [0.86, 0, 0.11], ra: 0.04, rb: 0.025, m: GOLD },
    { k: 'egg', c: [0.85, 0, 0], r: [0.075, 0.075, 0.075], m: GEM },
  ],
  bow: [
    { k: 'tube', a: [0.2, 0, 0.0], b: [0.16, 0, 0.26], ra: 0.035, rb: 0.03, m: WOOD },
    { k: 'tube', a: [0.16, 0, 0.26], b: [0.02, 0, 0.46], ra: 0.03, rb: 0.018, m: WOOD },
    { k: 'tube', a: [0.2, 0, 0.0], b: [0.16, 0, -0.26], ra: 0.035, rb: 0.03, m: WOOD },
    { k: 'tube', a: [0.16, 0, -0.26], b: [0.02, 0, -0.46], ra: 0.03, rb: 0.018, m: WOOD },
    { k: 'tube', a: [0.02, 0, 0.46], b: [0.02, 0, -0.46], ra: 0.01, rb: 0.01, m: mat(0xe8e0f4) },
    { k: 'egg', c: [0.2, 0, 0], r: [0.05, 0.05, 0.09], m: GOLD },
  ],
};

export function weaponPicture(id: string, ppm: number): Picture & { ox: number; oy: number } {
  const shapes = WEAPONS[id];
  if (!shapes) throw new Error(`There is no weapon picture called "${id}".`);
  const w = Math.ceil(ppm * 2) + 4;
  const h = Math.ceil(ppm * 1.2) + 4;
  const ox = Math.round(ppm * 0.7);
  const oy = h >> 1;
  return { ...bake(shapes, { w, h, ox, oy, ppm, camera: 0 }), ox, oy };
}
export const WEAPON_IDS = Object.keys(WEAPONS);
