import { hash2 } from '../core/rng';
import { dressOf, looksOf, peopleOf, weaponOf, type Character, type Dress } from '../core/character';
import { classChoices, classes, weapons } from '../core/data';
import { add, bake, glowing, lerp3, mat, place, STAIN, sub, type Axes, type Material, type Picture, type Shape, type V3 } from './bake';
import { dim, mix, ramp } from './colour';
import { GORE } from './flesh';
import { head, hide, veins } from './head';
import { plaited } from './knot';
import { inEmblem } from './marks';
import { noise3 } from './noise';
import { weaponShapes } from './people';
import { personPose, skeleton, wholeBody, type Build, type Joints, type Pose } from './skeleton';

/** Turns a Character into a figure: the body of its people, the clothes of its class, the colours of its home. */

interface Body extends Build {
  /** Thickness of limbs and chest. */
  girth: number;
  /** Size of the head. */
  k: number;
}
/** How each people differs from a plain human: legs, shoulders, girth, head, torso, stoop, neck. */
const SHAPE: Record<string, [number, number, number, number, number, number, number]> = {
  brandari: [1, 1.03, 1.05, 1, 1, 0, 1], sundarian: [1.02, 1.06, 1.08, 0.97, 1.02, 0, 1], silvacin: [1.02, 0.95, 0.93, 0.99, 1, 0, 1],
  lowell: [1.03, 0.94, 0.9, 0.98, 1, 0, 1.02], half_elf: [1.01, 0.96, 0.94, 0.99, 1, 0, 1], dwarf: [0.66, 1.2, 1.3, 1.08, 0.96, 0.02, 0.8],
  dragonborn: [0.98, 1.12, 1.14, 0.96, 1.06, 0.05, 1.12], aarakocra: [1.0, 0.94, 0.88, 1.04, 1, 0.06, 1.1], minotaur: [0.9, 1.26, 1.32, 0.94, 1.12, 0.11, 0.9], goblin: [0.78, 0.86, 0.84, 1.22, 0.88, 0.1, 0.86],
};

/** `fine` is the taller figure of the large pictures. On the battlefield heads are big, so faces read. */
function bodyOf(c: Character, fine: boolean): Body {
  const [legs, wide, girth, headK, torso, hunch, neck] = SHAPE[c.people] ?? [1, 1, 1, 1, 1, 0, 1];
  const f = c.body === 'f';
  const thigh = (fine ? 0.4 : 0.31) * legs;
  const shin = (fine ? 0.39 : 0.29) * legs;
  return {
    hip: thigh + shin + 0.03, hipWide: 0.105 * (f ? 1.04 : 1) * Math.sqrt(girth), thigh, shin, torso: (fine ? 0.34 : 0.3) * torso, neck: (fine ? 0.2 : 0.19) * neck, head: (fine ? 0.2 : 0.265) * (0.4 + headK * 0.6),
    shoulderWide: (fine ? 0.235 : 0.245) * wide * (f ? 0.87 : 1), shoulderUp: 0.09, upperArm: fine ? 0.29 : 0.25, foreArm: fine ? 0.27 : 0.24, hunch: 0.02 + hunch, girth: girth * (f ? 0.9 : 1), k: (fine ? 0.76 : 1.1) * headK * (f ? 0.97 : 1),
  };
}

/** Sizes in metres: the top of the figure, the middle of its head, the head's half width with ears and horns, and where the weapon hand is. */
export function measure(c: Character, fine = true): { top: number; head: number; wide: number; grip: number } {
  const b = bodyOf(c, fine);
  const size = peopleOf(c).size * (dressOf(c).size ?? 1);
  const mid = b.hip + b.torso + b.neck + b.head;
  const [up, wide] = { goblin: [0.32, 0.5], minotaur: [0.46, 0.5], dragonborn: [0.44, 0.4], aarakocra: [0.42, 0.36], lowell: [0.3, 0.42], half_elf: [0.3, 0.36] }[c.people] ?? [0.3, 0.33];
  return { top: (mid + up * b.k) * size, head: (mid + 0.02 * b.k) * size, wide: wide * b.k * size, grip: (b.hip + b.torso) * size };
}

/** A square picture of the face, or of the whole figure. */
export function portrait(c: Character, size: number, view: { facing?: number; whole?: boolean; armed?: boolean } = {}): Picture {
  const m = measure(c);
  const ppm = view.whole ? (size * 0.9) / Math.max(m.top, 1.5) : (size * 0.5) / m.wide;
  const middle = view.whole ? size * 0.95 : size * 0.52 + m.head * ppm * 0.995;
  return bake(hero(c, STAND, { fine: true, armed: view.armed }), { w: size, h: size, ox: size / 2, oy: Math.round(middle), ppm, facing: view.facing ?? 0.35, camera: 0.1 });
}
/** Standing at ease, with the weapon hand a little forward. */
export const STAND: Pose = { ...personPose('idle', 0, 0), armR: [0.5, 0.3, 0.9], armL: [0.1, 0.3, 0.5] };

const far = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Three directions whose third points along `d`. */
function along(d: V3, side: V3 = [1, 0, 0]): Axes {
  const z = norm(d);
  const y = norm(cross(z, side));
  return [norm(cross(y, z)), y, z];
}
/** A skirt or robe from the waist `a` to the hem `b`. */
const skirt = (a: V3, b: V3, ra: number, rb: number, m: Material, part: number): Shape => ({ k: 'drum', c: lerp3(a, b, 0.5), r: rb, top: ra / rb, h: far(a, b) / 2, axes: along(sub(a, b)), m, part });

/** Border patterns along a hem, one for each people. `s` runs around the cloth, `z` is the height above its edge, in metres. */
const HEMS: Record<string, (s: number, z: number) => boolean> = {
  // A Roman key
  reichtonian: (s, z) => z < 0.018 || (z > 0.034 && z < 0.09 && ((((s / 0.07) % 1) + 1) % 1 < 0.28 || (z > 0.074 && ((s / 0.07) % 1 + 1) % 1 < 0.72))),
  brandari: (_, z) => z < 0.014,
  // Sun rays
  sundarian: (s, z) => z < 0.02 || z < 0.13 * (1 - Math.abs((((s / 0.08) % 1) + 1) % 1 - 0.5) * 2.2),
  // Leaves
  silvacin: (s, z) => z < 0.012 || Math.hypot(((((s / 0.075) % 1) + 1) % 1 - 0.5) * 0.075 * 1.7, z - 0.055) < 0.032,
  // Ribbons without an end, and stars
  lowell: (s, z) => z < 0.012 || plaited(s * 104, (z - 0.016) * 104, 7) > 1 || (z > 0.1 && z < 0.2 && hash2(Math.floor(s * 26), Math.floor(z * 26), 4) > 0.9),
  half_elf: (s, z) => z < 0.014 || Math.abs(z - 0.045 - Math.abs(Math.sin(s * 30)) * 0.026) < 0.009,
  // Hammered zigzag
  dwarf: (s, z) => z < 0.02 || Math.abs(z - 0.062 - (Math.abs((((s / 0.09) % 1) + 1) % 1 - 0.5) - 0.25) * 0.1) < 0.013 || (z > 0.104 && z < 0.118),
  dragonborn: (s, z) => z < 0.016 || (z > 0.03 && z < 0.1 && Math.abs((((s / 0.05 + z * 9) % 1) + 1) % 1 - 0.5) < 0.16),
  aarakocra: (s, z) => z < 0.05 * Math.abs(Math.cos(s * 38)) + 0.01,
  // A corridor with a way out
  minotaur: (s, z) => z < 0.016 || (z > 0.03 && z < 0.1 && ((((s / 0.09) % 1) + 1) % 1 < 0.2 || Math.abs(z - 0.09) < 0.011 || (Math.abs(z - 0.05) < 0.01 && ((s / 0.09) % 1 + 1) % 1 > 0.4))),
  goblin: (s, z) => z < 0.022 && ((s / 0.03) % 2 + 2) % 2 < 1,
};

interface Wear {
  main: number;
  second: number;
  trim: number;
  metal: number;
  leather: number;
  light: number;
  /** The bloodline of a sorcerer, or null. */
  blood: number[] | null;
}
function wearOf(c: Character): Wear {
  const w = looksOf(c).wear;
  const hex = (s: string): number => parseInt(s, 16);
  const o: Wear = { main: hex(w.main), second: hex(w.second), trim: hex(w.trim), metal: hex(w.metal), leather: hex(w.leather), light: hex(w.light), blood: null };
  const own = dressOf(c).wear;
  if (own) {
    for (const [k, v] of Object.entries(own)) o[k as 'main'] = hex(v!);
    o.blood = bloodOf(c);
    return o;
  }
  if (c.job === 'paladin') return { ...o, main: 0xf2ecdf, second: o.main, metal: 0xd4dcee };
  if (c.job === 'cleric') return { ...o, second: o.main, main: o.light };
  if (c.job === 'rogue') return { ...o, second: mix(o.second, 0x17121f, 0.55), main: mix(o.main, 0x1c1626, 0.24) };
  if (c.job === 'sorcerer') return { ...o, blood: bloodOf(c), main: mix(o.second, 0x1a1428, 0.45), second: o.main };
  return o;
}
/** The colours of a sorcerer's blood. */
export function bloodOf(c: Pick<Character, 'job' | 'path'>): number[] | null {
  const list = c.job === 'sorcerer' ? classChoices.sorcerer!.options.find((o) => o.id === c.path)?.colours : undefined;
  return list ? list.map((s) => parseInt(s, 16)) : null;
}

const weave = (u: number, v: number, w: number): number => (noise3(u * 14, v * 14, w * 14) - 0.5) * 0.16;
const furry = (colour: number): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 34, v * 34, w * 14, 5) - 0.5) * 0.55 });

/** Cloth with the pattern of its people. `half` is half the height of the piece, `round` its radius. */
function cloth(c: Character, colour: number, w: Wear, half: number, round: number, hem = true): Material {
  const trim = ramp(w.trim, 7);
  const second = ramp(w.second, 7);
  const cut = dressOf(c).cut ?? c.people;
  const border = HEMS[cut]!;
  const tartan = cut === 'brandari';
  const patch = c.people === 'goblin';
  const light = ramp(w.light, 7);
  return mat(colour, {
    pattern: (u, v) => Math.sin(Math.atan2(u, v) * 9) * 0.1 - 0.02,
    paint: (u, v, z) => {
      const s = Math.atan2(u, v) * round;
      if (hem && border(s, z + half)) return trim;
      if (tartan) {
        const a = ((s / 0.105) % 1 + 1) % 1;
        const b = (((z + half) / 0.105) % 1 + 1) % 1;
        if (Math.abs(a - 0.5) < 0.055 || Math.abs(b - 0.5) < 0.055) return trim;
        if (a < 0.26 || b < 0.26) return second;
      }
      if (patch) {
        const p = hash2(Math.floor(s / 0.1), Math.floor((z + half) / 0.1), 11);
        if (p > 0.8) return p > 0.9 ? second : light;
      }
      return null;
    },
  });
}

/** Weapons in the hand of the large picture: which way they point (x is the figure's left). */
const HOLD: Record<string, V3> = { sword: [-0.42, 0.4, 0.82], greatsword: [-0.3, 0.22, 0.93], twin: [-0.46, 0.45, 0.76], axe: [-0.24, 0.2, 0.95], mace: [-0.38, 0.42, 0.82], daggers: [-0.3, 0.8, 0.5], rapier: [-0.34, 0.72, 0.6], spear: [-0.06, 0.12, 1], staff: [-0.05, 0.03, 1], bow: [-0.5, 0.8, 0.1] };

/** Tools rest on the ground, or on a shoulder. */
const TOOLS: Record<string, V3> = { hoe: [-0.12, -0.35, 0.94], broom: [-0.06, 0.08, 1], crook: [-0.08, 0.14, 1], hammer: [-0.2, 0.5, -0.6] };

export interface HeroView {
  /** The tall figure with a painted face, for the creator and portraits. */
  fine?: boolean;
  /** Draw the weapon in the hand. In play the game draws it, so it can swing. */
  armed?: boolean;
  /** Only the upper half, for somebody who has other legs. */
  legless?: boolean;
  /** A bard with the lute in the hands instead of on the back. */
  playing?: boolean;
}

export function hero(c: Character, q: Pose, view: HeroView = {}): Shape[] {
  const fine = view.fine ?? false;
  const b = bodyOf(c, fine);
  const j = skeleton(b, q);
  const w = wearOf(c);
  const job = classes.get(c.job)!;
  const weapon = weapons.get(dressOf(c).hand ?? weaponOf(c))!;
  const s: Shape[] = [];
  const dress = dressOf(c);
  const ctx: Ctx = { c, q, b, j, w, s, d: dress, fine, f: c.body === 'f', g: b.girth, skin: w.blood ? veins(hide(c), w.blood[0]!) : hide(c), weight: dress.weight ?? job.weight, sway: q.cloak ?? 0, at: (p) => add(j.chest, j.body(p)), on: (p) => add(j.pelvis, j.body(p)) };
  if (!view.legless) legs(ctx);
  trunk(ctx);
  arms(ctx);
  back(ctx);
  if (!dress.plain) extras(ctx, view.playing);
  if (dress.carries) carry(ctx);
  if (dress.headless) {
    // A stump, and what still comes out of it
    s.push({ k: 'tube', a: ctx.at([0, 0, 0.12]), b: lerp3(j.neck, j.head, 0.3), ra: 0.078, rb: 0.07, m: ctx.skin, part: 49 });
    s.push({ k: 'egg', c: lerp3(j.neck, j.head, 0.36), r: [0.066, 0.066, 0.03], axes: j.faceAxes, m: GORE, part: 50 });
    const f2 = q.frame ?? 0;
    for (const [x, y, l] of [[-0.03, 0.03, 0.2], [0.03, 0.02, 0.27], [0, -0.03, 0.16]] as const) s.push({ k: 'tube', a: add(lerp3(j.neck, j.head, 0.36), [x, y, 0]), b: add(lerp3(j.neck, j.head, 0.36), [x * (2.4 + f2 * 0.4), y * 2.4, l * (0.7 + ((f2 * 3 + x * 90) % 3) * 0.16)]), ra: 0.02, rb: 0.006, m: GORE, part: 51 });
    for (const [x, z] of [[-0.09, 0.08], [0.02, 0.1], [0.1, 0.06], [-0.03, 0.0], [0.07, -0.05]] as const) s.push({ k: 'dab', c: ctx.at([x, 0.2, z]), r: 0.035, m: GORE });
  } else s.push({ k: 'tube', a: ctx.at([0, 0, 0.12]), b: lerp3(j.neck, j.head, 0.75), ra: 0.075 * Math.sqrt(b.girth), rb: 0.068 * Math.sqrt(b.girth), m: ctx.skin, part: 49 });
  // Chest places for beards and braids: a little further out over armour
  const chest = (p: V3): V3 => add(j.chest, j.body([p[0] * Math.sqrt(b.girth), p[1] * (0.86 + 0.14 * b.girth) + Math.sign(p[1]) * 0.03 * b.girth, p[2]]));
  if (!dress.headless) s.push(...head(c, { on: (p) => add(j.head, j.face([p[0] * b.k, p[1] * b.k, p[2] * b.k])), axes: j.faceAxes, k: b.k, at: chest, sway: ctx.sway, fine }));
  if (dress.bandage) bandage(ctx);
  if (dress.horns) horns(ctx);
  if (dress.sash) sash(ctx);
  if (dress.wreath) wreath(ctx);
  if (dress.slung) slung(ctx);
  if (dress.plait) plait(ctx);
  const held = dress.weapon ?? weapon.picture;
  if (weapon.shield && !dress.plain && !dress.weapon && dress.armed !== false) shield(ctx);
  if (view.armed && (!dress.plain || dress.weapon) && dress.armed !== false) {
    const pair = weapon.id === 'twin' || weapon.id === 'daggers';
    for (const i of pair ? ([1, 0] as const) : held === 'bow' ? ([0] as const) : ([1] as const)) {
      // Bows and spears keep their line, everything else goes round with the arm
      const d = (/bow|spear/.test(held) ? undefined : q.hold) ?? TOOLS[held] ?? HOLD[held] ?? HOLD[weapon.id] ?? HOLD.sword!;
      const dir: V3 = i === 0 ? [-d[0], d[1], d[2]] : d;
      const [ax, ay, az] = along(dir, [0, 1, 0]);
      const turn = (p: V3): V3 => add(add([az[0] * p[0], az[1] * p[0], az[2] * p[0]], [ay[0] * p[1], ay[1] * p[1], ay[2] * p[1]]), [ax[0] * p[2], ax[1] * p[2], ax[2] * p[2]]);
      s.push(...place(weaponShapes(held), turn, j.hand[i], [0, 0, 0], fine ? (held === 'flask' ? 0.6 : 1.05) : 1).map((x): Shape => ({ ...x, part: 90 + i })));
    }
  }
  const size = peopleOf(c).size * (dress.size ?? 1);
  const whole = wholeBody(s, q, b.hip + b.torso * 0.35);
  return size === 1 ? whole : place(whole, (p) => p, [0, 0, 0], [0, 0, 0], size);
}

interface Ctx {
  c: Character;
  q: Pose;
  b: Body;
  j: Joints;
  w: Wear;
  s: Shape[];
  d: Dress;
  fine: boolean;
  f: boolean;
  g: number;
  skin: Material;
  weight: 'heavy' | 'medium' | 'light' | 'robe';
  sway: number;
  at: (p: V3) => V3;
  on: (p: V3) => V3;
}
const isBeast = (c: Character): boolean => c.people === 'dragonborn' || c.people === 'aarakocra' || c.people === 'minotaur';
const metal = (colour: number): Material => mat(colour, { shine: 0.8 });

function legs(x: Ctx): void {
  const { c, j, w, s, g, weight, skin } = x;
  const leather = mat(w.leather, { pattern: weave });
  const trousers = mat(weight === 'robe' ? mix(w.second, 0x201828, 0.3) : mix(w.second, w.leather, 0.2), { pattern: weave });
  const plate = metal(w.metal);
  const trim = mat(w.trim, { shine: 0.5 });
  const bare = isBeast(c) || c.people === 'goblin';
  const t = Math.sqrt(g);
  for (const i of [0, 1] as const) {
    const bareLeg = c.people === 'brandari' || c.job === 'barbarian';
    s.push({ k: 'tube', a: j.hip[i], b: j.knee[i], ra: 0.1 * t, rb: 0.076 * t, m: c.people === 'minotaur' || (bareLeg && weight !== 'robe') ? skin : trousers, part: 10 + i });
    const shin = weight === 'heavy' ? plate : leather;
    if (c.people === 'aarakocra') {
      // Thin scaly legs with talons
      const talon = mat(0xe0a040, { pattern: (u) => Math.sin(u * 160) * 0.12 });
      const claw = mat(0x2a2028);
      s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.066, rb: 0.034, m: talon, part: 12 + i });
      if (weight === 'heavy' || weight === 'medium') s.push({ k: 'tube', a: lerp3(j.knee[i], j.foot[i], 0.05), b: lerp3(j.knee[i], j.foot[i], 0.6), ra: 0.076, rb: 0.055, m: shin, part: 14 + i });
      for (const a of [-0.06, 0, 0.06]) {
        s.push({ k: 'tube', a: add(j.foot[i], [0, 0, 0.0]), b: add(j.foot[i], [a * 1.3, 0.13, -0.015]), ra: 0.03, rb: 0.024, m: talon, part: 12 + i });
        s.push({ k: 'tube', a: add(j.foot[i], [a * 1.3, 0.13, -0.015]), b: add(j.foot[i], [a * 1.5, 0.175, -0.03]), ra: 0.02, rb: 0.006, m: claw, part: 16 + i });
      }
      s.push({ k: 'tube', a: j.foot[i], b: add(j.foot[i], [0, -0.09, -0.015]), ra: 0.026, rb: 0.008, m: talon, part: 12 + i });
      continue;
    }
    s.push({ k: 'tube', a: j.knee[i], b: j.foot[i], ra: 0.078 * t, rb: (bare ? 0.052 : 0.06) * t, m: bare && weight !== 'heavy' ? skin : shin, part: 12 + i });
    if (weight === 'heavy' || weight === 'medium') {
      s.push({ k: 'egg', c: add(j.knee[i], [0, 0.03, 0]), r: [0.075 * t, 0.075 * t, 0.07], m: weight === 'heavy' ? plate : leather, part: 14 + i });
      if (weight === 'heavy') s.push({ k: 'dab', c: add(j.knee[i], [0, 0.1, 0.01]), r: 0.022, m: trim });
    } else if (!bare) s.push({ k: 'tube', a: lerp3(j.knee[i], j.foot[i], 0.22), b: lerp3(j.knee[i], j.foot[i], 0.3), ra: 0.088 * t, rb: 0.086 * t, m: mat(mix(w.leather, w.trim, 0.3)), part: 14 + i });
    if (c.people === 'minotaur') {
      // Shaggy ankles and split hooves
      const hoof = mat(0x2c2228, { shine: 0.4 });
      s.push({ k: 'tube', a: add(j.foot[i], [0, 0, 0.13]), b: add(j.foot[i], [0, 0.01, 0.03]), ra: 0.075, rb: 0.105, m: furry(dim(c.skin, 0.8)), part: 14 + i });
      for (const a of [-1, 1]) s.push({ k: 'egg', c: add(j.foot[i], [a * 0.036, 0.06, -0.005]), r: [0.042, 0.09, 0.05], m: hoof, part: 16 + i });
    } else if (c.people === 'dragonborn' || c.people === 'goblin') {
      const claw = mat(0xe8dcc0);
      s.push({ k: 'egg', c: add(j.foot[i], [0, 0.05, 0]), r: [0.075 * t, 0.12, 0.055], m: skin, part: 12 + i });
      for (const a of [-1, 0, 1]) {
        s.push({ k: 'egg', c: add(j.foot[i], [a * 0.05 * t, 0.15, -0.012]), r: [0.028, 0.045, 0.03], m: skin, part: 16 + i });
        s.push({ k: 'tube', a: add(j.foot[i], [a * 0.05 * t, 0.18, -0.012]), b: add(j.foot[i], [a * 0.055 * t, 0.21, -0.025]), ra: 0.014, rb: 0.004, m: claw, part: 18 + i });
      }
    } else {
      s.push({ k: 'egg', c: add(j.foot[i], [0, 0.05, 0]), r: [0.07 * t, 0.13, 0.062], m: shin, part: 12 + i });
      s.push({ k: 'egg', c: add(j.foot[i], [0, 0.05, -0.035]), r: [0.076 * t, 0.138, 0.028], m: mat(dim(w.leather, 0.6)), part: 16 + i });
    }
  }
}

function trunk(x: Ctx): void {
  const { c, j, w, s, f, g, weight, skin, sway, at, on, b, fine } = x;
  const t = Math.sqrt(g);
  const chestR: V3 = [(f ? 0.182 : 0.222) * (b.shoulderWide / (f ? 0.205 : 0.235)) ** 0.7, 0.15 * t, 0.225 * (b.torso / 0.32) ** 0.4];
  const sign = x.d.emblem ?? peopleOf(c).emblem;
  const signRamp = ramp(w.trim, 7);
  const dark = ramp(dim(w.metal, 0.62), 7);
  const secondRamp = ramp(w.second, 7);
  /** The front of a chest piece with the sign of its people on it. */
  const signed = (base: Material, size = 0.2, colours = signRamp): Material => ({ ...base, paint: (u, v, z) => (v > 0 && inEmblem(sign, u, z - 0.015, size, fine) ? colours : (base.paint?.(u, v, z) ?? null)) });
  // Aeriador wears its blue over the steel: a tabard with a silver edge
  const cut = x.d.cut ?? c.people;
  const tabard = cut === 'lowell' && !x.d.plain && (weight === 'heavy' || weight === 'medium');
  const blue = ramp(w.main, 7);
  // The banded armour of the legions
  const legion = cut === 'reichtonian' && weight === 'heavy';
  const bright = ramp(mix(w.metal, 0xffffff, 0.35), 7);
  const bare = c.job === 'barbarian';
  const plate = metal(w.metal);
  const leather = mat(w.leather, { pattern: weave });
  const coat = cloth(c, w.main, w, 0.2, 0.2, false);
  const top: Material = bare
    ? f ? leather : skin
    : weight === 'heavy'
      ? tabard
        ? signed({ ...plate, paint: (u, _v, z) => (Math.abs(u) < 0.115 * t && z < 0.13 ? (Math.abs(u) > 0.115 * t - 0.012 ? signRamp : blue) : null) }, 0.17)
        : legion
          ? signed({ ...plate, paint: (u, v, z) => {
              const k = (((z + 0.3) / 0.052) % 1 + 1) % 1;
              if (z < 0.05 && k < 0.2) return dark;
              if (z < 0.05 && k > 0.78) return bright;
              return v > 0 && Math.abs(u) < 0.006 ? dark : v > 0 && z > 0.05 && Math.abs(Math.abs(u) - 0.1) < 0.02 && Math.abs(z - 0.08) < 0.014 ? signRamp : null;
            } }, 0.13)
          : signed({ ...plate, paint: c.people === 'dwarf' ? (_u, v, z) => (v > 0 && Math.abs(z + 0.11) < 0.012 ? dark : null) : undefined }, 0.19)
      : weight === 'medium'
        ? tabard
          ? signed({ ...plate, paint: (u, _v, z) => (Math.abs(u) < 0.115 * t && z < 0.13 ? (Math.abs(u) > 0.115 * t - 0.012 ? signRamp : blue) : null) }, 0.16)
          : { ...plate, paint: (u, v, z) => (v > 0 && inEmblem(sign, u, z - 0.015, 0.17, fine) ? signRamp : Math.abs(u) > chestR[0] * 0.8 ? secondRamp : null) }
        : x.d.plain
          ? mat(w.main, { pattern: (u, v, z) => weave(u, v, z) + (v > 0 && Math.abs(u) < 0.02 && z > 0.02 ? -0.3 : 0) })
        : weight === 'light'
          ? { ...mat(mix(w.leather, w.second, 0.35), { pattern: weave }), paint: (u, v, z) => (v > 0 && Math.abs(u) < 0.045 - z * 0.12 && z > -0.2 ? (Math.abs(Math.abs(u) - 0.045 + z * 0.12) < 0.012 ? signRamp : ramp(w.light, 7)) : null) }
          : coat;
  s.push({ k: 'egg', c: j.pelvis, r: [(f ? 0.175 : 0.17) * t, 0.135 * t, 0.13], axes: j.bodyAxes, m: bare ? leather : mat(w.second, { pattern: weave }), part: 20 });
  // Waist and chest
  const belly: Material = bare ? skin : weight === 'heavy' ? mat(dim(w.metal, 0.75), { pattern: (_u, _v, z) => (Math.sin(z * 130) > 0.2 ? 0.14 : -0.12) }) : x.d.plain ? top : weight === 'robe' ? coat : leather;
  s.push({ k: 'egg', c: lerp3(j.pelvis, j.chest, 0.45), r: [(f ? 0.138 : 0.172) * t, 0.125 * t, 0.17], axes: j.bodyAxes, m: belly, part: 20 });
  s.push({ k: 'egg', c: at([0, 0, -0.01]), r: chestR, axes: j.bodyAxes, m: top, part: 21 });
  if (bare && !f) {
    // Bare chest and belly
    for (const a of [-1, 1]) s.push({ k: 'egg', c: at([a * 0.085 * t, 0.085 * t, 0.035]), r: [0.092 * t, 0.075, 0.07], axes: j.bodyAxes, m: skin, part: 21 });
  }
  if (f) s.push({ k: 'egg', c: at([0, 0.072 * t, 0.02]), r: [0.148 * t, 0.098, 0.088], axes: j.bodyAxes, m: { ...top, paint: undefined }, part: 21 });
  if (f && weight !== 'heavy' && top.paint) s.push({ k: 'egg', c: at([0, 0.074 * t, 0.02]), r: [0.149 * t, 0.099, 0.089], axes: j.bodyAxes, m: top, part: 21 });
  if (f && weight === 'heavy') s.push({ k: 'egg', c: at([0, 0.074 * t, 0.02]), r: [0.149 * t, 0.099, 0.089], axes: j.bodyAxes, m: signed(plate, 0.15), part: 21 });

  // Below the belt
  const hipR = 0.178 * t;
  const waist = on([0, 0, 0.07]);
  if (weight === 'robe' || c.job === 'cleric') {
    const hem: V3 = [j.pelvis[0], j.pelvis[1] - sway * 0.45, 0.075];
    const half = far(waist, hem) / 2;
    s.push(skirt(waist, hem, hipR * 0.94, 0.27 * t, cloth(c, w.main, w, half, 0.24 * t), 23));
    if (!x.d.plain) {
    // A long panel down the front
    const z0 = j.pelvis[2] + 0.05;
    const front = w.blood ? w.blood[1] ?? w.blood[0]! : w.second;
    const panel: Material = { ...mat(front, { pattern: (_u, _v, z) => Math.sin(z * 20) * 0.05 }), paint: (u, _v, z) => (Math.abs(u) > 0.052 || z < -(z0 - 0.09) / 2 + 0.03 ? signRamp : inEmblem(sign, u, z + 0.1, 0.09) ? signRamp : null) };
    const lean = Math.atan2(0.115 * t, z0 - 0.09);
    s.push({ k: 'box', c: [0, 0.21 * t + j.pelvis[1] - sway * 0.2, (z0 + 0.09) / 2], r: [0.066, 0.012, (z0 - 0.09) / 2], axes: [[1, 0, 0], [0, Math.cos(lean), Math.sin(lean)], [0, -Math.sin(lean), Math.cos(lean)]], m: panel, part: 24 });
    } else if (f) {
      // An apron over the skirt
      const z0 = j.pelvis[2] + 0.04;
      const lean = Math.atan2(0.1 * t, z0 - 0.2);
      s.push({ k: 'box', c: [0, 0.2 * t + j.pelvis[1] - sway * 0.2, (z0 + 0.22) / 2], r: [0.1 * t, 0.012, (z0 - 0.22) / 2], axes: [[1, 0, 0], [0, Math.cos(lean), Math.sin(lean)], [0, -Math.sin(lean), Math.cos(lean)]], m: mat(w.light, { pattern: weave }), part: 24 });
    }
  } else if (cut === 'reichtonian' && weight !== 'light' && !x.d.plain) {
    // The leather strips of the old legions
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = on([Math.sin(a) * hipR * 0.96, Math.cos(a) * hipR * 0.86, 0.05]);
      const e: V3 = [p[0] + Math.sin(a) * 0.05, p[1] + Math.cos(a) * 0.05 - sway * 0.2, p[2] - 0.25];
      s.push({ k: 'tube', a: p, b: e, ra: 0.036, rb: 0.036, m: mat(i % 2 ? w.main : mix(w.main, w.leather, 0.5), { stain: signRamp, pattern: (u) => (u > 0.2 && u < 0.225 ? STAIN + 0.1 : 0) }), part: 23 + (i % 2) });
    }
  } else {
    const long = cut === 'brandari' || c.job === 'barbarian' ? 0.27 : weight === 'light' ? 0.3 : 0.22;
    const hem = add(on([0, 0, 0.04]), [0, -sway * 0.3, -long]);
    s.push(skirt(waist, hem, hipR * 0.95, hipR * 1.34, cloth(c, w.main, w, far(waist, hem) / 2, hipR * 1.2), 23));
  }
  if (tabard) {
    // The tabard hangs on below the belt, front and back
    const top2 = j.pelvis[2] + 0.06;
    const low = top2 - 0.46;
    const cloth2: Material = { ...mat(w.main, { pattern: (u) => Math.sin(u * 60) * 0.07 }), paint: (u, _v, z) => (Math.abs(u) > 0.098 * t || z < -0.215 ? signRamp : null) };
    for (const e of [1, -1]) {
      const lean = e * 0.13 + sway * 0.35;
      s.push({ k: 'box', c: [0, j.pelvis[1] + e * 0.19 * t - sway * 0.12, (top2 + low) / 2], r: [0.11 * t, 0.012, 0.23], axes: [[1, 0, 0], [0, Math.cos(lean), Math.sin(lean)], [0, -Math.sin(lean), Math.cos(lean)]], m: cloth2, part: 24 });
    }
  }
  // Belt and buckle
  s.push({ k: 'drum', c: on([0, 0, 0.085]), r: hipR * (f ? 0.94 : 1.03), h: 0.03, axes: j.bodyAxes, m: mat(dim(w.leather, 0.8)), part: 25 });
  s.push({ k: 'egg', c: on([0, hipR * 0.98, 0.085]), r: [0.042, 0.02, 0.036], axes: j.bodyAxes, m: mat(w.trim, { shine: 0.8 }), part: 26 });

  // What each home adds
  if (c.people === 'sundarian' && weight !== 'light') {
    // A wide collar of beaten gold
    s.push({ k: 'drum', c: at([0, 0.02, 0.165]), r: 0.23 * t, top: 0.45, h: 0.045, axes: j.bodyAxes, m: mat(w.trim, { shine: 0.7, pattern: (u, v) => (Math.sin(Math.atan2(u, v) * 16) > 0.3 ? 0.12 : -0.14) }), part: 27 });
  }
  if ((x.d.cut ?? c.people) === 'brandari' && weight !== 'robe' && !x.d.plain) {
    // A plaid thrown over the shoulder
    const plaid = mat(w.main, { stain: ramp(w.trim, 7), pattern: (u, v) => (Math.abs((u * 11) % 1 - 0.5) < 0.09 || Math.abs(v) < 0.09 ? STAIN : (u * 11) % 1 < 0.24 ? -0.24 : 0) });
    s.push({ k: 'tube', a: at([-0.15 * t, 0.09 * t, 0.17]), b: at([0.16 * t, 0.14 * t, -0.2]), ra: 0.06, rb: 0.055, m: plaid, part: 28 });
    s.push({ k: 'tube', a: at([-0.15 * t, 0.06 * t, 0.18]), b: at([-0.1 * t, -0.17 * t, -0.1]), ra: 0.062, rb: 0.07, m: plaid, part: 28 });
    s.push({ k: 'dab', c: at([-0.12 * t, 0.17 * t, 0.12]), r: 0.03, m: mat(w.trim, { shine: 0.9 }) });
  }
}

function arms(x: Ctx): void {
  const { c, j, w, s, g, weight, skin, at, fine } = x;
  const t = Math.sqrt(g);
  const plate = metal(w.metal);
  const leather = mat(w.leather, { pattern: weave });
  const trim = mat(w.trim, { shine: 0.5 });
  const bare = c.job === 'barbarian' || (c.people === 'sundarian' && weight !== 'robe');
  const sleeve = mat(weight === 'light' && !x.d.plain ? w.light : w.main, { pattern: weave });
  const claws = isBeast(c) || c.people === 'goblin';
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    s.push({ k: 'tube', a: j.shoulder[i], b: j.elbow[i], ra: 0.07 * t, rb: 0.058 * t, m: bare ? skin : sleeve, part: 30 + i });
    if (weight === 'robe') {
      // Wide sleeves with a border
      const colour = c.job === 'sorcerer' ? w.second : w.main;
      s.push({ k: 'tube', a: j.elbow[i], b: lerp3(j.elbow[i], j.hand[i], 0.62), ra: 0.066 * t, rb: 0.1 * t, m: mat(colour, { stain: ramp(w.trim, 7), pattern: (u) => (u > 0.135 ? STAIN : 0) }), part: 32 + i });
      s.push({ k: 'tube', a: lerp3(j.elbow[i], j.hand[i], 0.6), b: j.hand[i], ra: 0.048 * t, rb: 0.044 * t, m: skin, part: 34 + i });
    } else {
      s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.06 * t, rb: 0.048 * t, m: skin, part: 32 + i });
      if (c.people === 'reichtonian' && weight === 'heavy') {
        // Legionaries fight with bare arms, so everyone can read whose they are
        const ink = c.mark ? ramp(mix(c.markColour, c.skin, 0.25), 7) : null;
        const inked: Material = ink ? { ...skin, paint: (u, v) => (u > 0.03 && u < 0.19 && (Math.abs(((u / 0.05) % 1) - 0.5) < 0.12 || (Math.floor(u / 0.05) % 2 === Math.floor((v + 2) * 2.4) % 2 && ((u / 0.05) % 1) > 0.7)) ? ink : null) } : skin;
        s.push({ k: 'tube', a: j.elbow[i], b: j.hand[i], ra: 0.062 * t, rb: 0.05 * t, m: inked, part: 32 + i });
        s.push({ k: 'tube', a: lerp3(j.elbow[i], j.hand[i], 0.74), b: lerp3(j.elbow[i], j.hand[i], 0.84), ra: 0.058 * t, rb: 0.056 * t, m: leather, part: 33 + i });
      } else if (!x.d.plain) s.push({ k: 'tube', a: lerp3(j.elbow[i], j.hand[i], 0.22), b: lerp3(j.elbow[i], j.hand[i], 0.86), ra: 0.07 * t, rb: 0.058 * t, m: weight === 'heavy' ? plate : leather, part: 33 + i });
      if (c.people === 'sundarian') s.push({ k: 'tube', a: lerp3(j.shoulder[i], j.elbow[i], 0.62), b: lerp3(j.shoulder[i], j.elbow[i], 0.74), ra: 0.074 * t, rb: 0.074 * t, m: trim, part: 36 + i });
    }
    s.push({ k: 'egg', c: j.hand[i], r: [0.056 * t, 0.056 * t, 0.06 * t], m: skin, part: 38 + i });
    if (fine) {
      // Thumb, and claws for those who have them
      s.push({ k: 'egg', c: add(j.hand[i], j.body([-side * 0.03 * t, 0.045 * t, 0.012])), r: [0.02 * t, 0.028 * t, 0.024 * t], m: skin, part: 38 + i });
      if (claws) for (const a of [-1, 0, 1]) s.push({ k: 'tube', a: add(j.hand[i], [a * 0.026 * t, 0.045 * t, -0.03]), b: add(j.hand[i], [a * 0.03 * t, 0.075 * t, -0.062]), ra: 0.011, rb: 0.003, m: mat(0x2a2028), part: 39 + i });
    }
    // Shoulders
    if (weight === 'heavy' || (weight === 'medium' && i === 0 && !bare)) {
      const up = add(j.shoulder[i], j.body([side * 0.012, 0, 0.035]));
      const big = c.people === 'dwarf' ? 1.12 : 1;
      s.push({ k: 'egg', c: up, r: [0.115 * t * big, 0.118 * t * big, 0.095], axes: j.bodyAxes, m: { ...plate, paint: (_u, _v, z) => (z < -0.028 && z > -0.05 ? trim.ramp : null) }, part: 40 + i });
      s.push({ k: 'egg', c: add(up, j.body([side * 0.035 * t, 0, -0.06])), r: [0.095 * t, 0.1 * t, 0.06], axes: j.bodyAxes, m: plate, part: 42 + i });
      if (c.people === 'reichtonian' || c.people === 'lowell') {
        // Plates that lie over each other down the arm
        for (const [k, r] of [[0.36, 0.088], [0.56, 0.08]] as const) {
          const p = lerp3(j.shoulder[i], j.elbow[i], k);
          s.push({ k: 'egg', c: p, r: [r * t, r * t, 0.045], axes: j.bodyAxes, m: { ...plate, paint: (_u, _v, z) => (z < -0.02 ? ramp(dim(w.metal, 0.6), 7) : null) }, part: 42 + i + Math.round(k * 10) * 2 });
        }
      }
      if (c.people === 'minotaur' || c.people === 'dragonborn') s.push({ k: 'tube', a: add(up, j.body([side * 0.04, 0, 0.06])), b: add(up, j.body([side * 0.1, 0, 0.17])), ra: 0.035, rb: 0.006, m: trim, part: 44 });
    } else if (weight === 'robe') s.push({ k: 'egg', c: add(j.shoulder[i], [0, 0, 0.02]), r: [0.092 * t, 0.1 * t, 0.075], axes: j.bodyAxes, m: mat(w.second, { pattern: weave }), part: 40 + i });
    else if (weight === 'light' && !x.d.plain) s.push({ k: 'egg', c: add(j.shoulder[i], [0, 0, 0.02]), r: [0.09 * t, 0.092 * t, 0.07], axes: j.bodyAxes, m: { ...leather, paint: (_u, _v, z) => (z < -0.02 && z > -0.038 ? trim.ramp : null) }, part: 40 + i });
  }
  if (c.job === 'barbarian') {
    // A pelt across the shoulders
    const pelt = furry(mix(0x6a4a34, w.leather, 0.3));
    for (const [a, y, z] of [[-0.24, 0, 0.13], [-0.13, 0.03, 0.19], [0, -0.05, 0.2], [0.13, 0.03, 0.19], [0.24, 0, 0.13], [0, -0.14, 0.1], [-0.17, -0.1, 0.12], [0.17, -0.1, 0.12]] as const) s.push({ k: 'egg', c: at([a * t, y, z]), r: [0.1 * t, 0.09, 0.07], axes: j.bodyAxes, m: pelt, part: 45 });
    s.push({ k: 'tube', a: at([0.17 * t, 0.12 * t, 0.13]), b: at([-0.13 * t, 0.15 * t, -0.17]), ra: 0.024, rb: 0.024, m: leather, part: 46 });
  }
}

/** Cloaks, wings and tails. */
function back(x: Ctx): void {
  const { c, j, w, s, g, weight, sway, at, on, q, b } = x;
  const t = Math.sqrt(g);
  if (c.people === 'dragonborn') {
    const m = hide(c);
    let p = on([0, -0.1 * t, 0]);
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const n: V3 = [Math.sin(k * 2.6 + (q.frame ?? 0) * 0.5) * 0.09 * k, j.pelvis[1] - 0.12 - k * 0.42 - sway * k, Math.max(0.06, j.pelvis[2] * (1 - k * 1.25) + k * k * 0.16)];
      s.push({ k: 'tube', a: p, b: n, ra: 0.1 * t * (1 - (k - 1 / steps) * 0.86), rb: 0.1 * t * (1 - k * 0.86), m, part: 47 });
      p = n;
    }
  }
  if (c.people === 'minotaur') {
    const end: V3 = [Math.sin((q.frame ?? 0) * 0.8) * 0.06 + 0.08, j.pelvis[1] - 0.24 - sway, 0.32];
    s.push({ k: 'tube', a: on([0, -0.13 * t, 0]), b: end, ra: 0.03, rb: 0.018, m: hide(c), part: 47 }, { k: 'egg', c: [end[0], end[1], end[2] - 0.04], r: [0.045, 0.045, 0.08], m: furry(c.hairColour), part: 47 });
  }
  if (c.people === 'aarakocra') {
    // Folded wings instead of a cloak, and a fan of tail feathers
    const tip = ramp(c.features.second ?? w.light, 7);
    const quill = (l: number): Material => ({ ...hide(c), stain: tip, pattern: (u, v) => (u > l * 0.78 ? STAIN + Math.abs(v) * -0.1 : Math.sin(v * 7) * 0.1) });
    for (const e of [-1, 1]) {
      const root = at([e * 0.1, -0.13, 0.08]);
      const wrist = at([e * 0.24, -0.2, 0.3]);
      s.push({ k: 'tube', a: root, b: wrist, ra: 0.06, rb: 0.055, m: hide(c), part: 47 });
      for (let i = 0; i < 6; i++) {
        const k = i / 5;
        const a = lerp3(wrist, root, k * 0.9);
        const end: V3 = [j.chest[0] + e * (0.24 - k * 0.1), j.chest[1] - 0.27 - sway * 1.1 - k * 0.03, Math.max(0.18, j.pelvis[2] * (0.3 + k * 0.42)) + sway * 0.4];
        s.push({ k: 'tube', a, b: end, ra: 0.055, rb: 0.032, m: quill(far(a, end)), part: 47 + (i % 2) });
      }
    }
    for (const e of [-1, 0, 1]) {
      const a = on([0, -0.12, 0]);
      const end: V3 = [e * 0.11, j.pelvis[1] - 0.26 - sway * 0.6, j.pelvis[2] * 0.42];
      s.push({ k: 'tube', a, b: end, ra: 0.045, rb: 0.04, m: quill(far(a, end)), part: 46 + (e & 1) });
    }
    return;
  }
  if (x.d.shawl) {
    // A shawl over both shoulders, its ends hanging in front
    const m = mat(parseInt(x.d.shawl, 16), { pattern: weave });
    for (const e of [-1, 1]) {
      s.push({ k: 'tube', a: at([0, -0.12 * t, 0.15]), b: at([e * 0.2 * t, 0.0, 0.12]), ra: 0.075, rb: 0.08, m, part: 47 });
      s.push({ k: 'tube', a: at([e * 0.2 * t, 0.0, 0.12]), b: at([e * 0.04, 0.17 * t, -0.08]), ra: 0.078, rb: 0.05, m, part: 47 });
    }
    s.push({ k: 'egg', c: at([0, -0.15 * t, 0.02]), r: [0.19 * t, 0.06, 0.15], axes: j.bodyAxes, m, part: 47 });
  }
  if (x.d.plain || x.d.cloak === false) return;
  const colour = c.job === 'paladin' ? w.second : c.job === 'cleric' ? w.second : w.main;
  const wearsCloak = x.d.cloak === true || weight === 'heavy' || c.job === 'ranger' || c.job === 'rogue' || c.job === 'cleric' || c.job === 'bard' || c.job === 'wizard';
  if (!wearsCloak) return;
  const low = c.job === 'bard' ? j.pelvis[2] * 0.75 : c.job === 'rogue' ? j.pelvis[2] * 0.5 : 0.16;
  const wide = b.shoulderWide / 0.24;
  const list = c.job === 'bard' ? [0.1, 0.5, 1] : [-1, -0.35, 0.35, 1];
  const trimRamp = ramp(w.trim, 7);
  for (const e of list) {
    const a = at([e * 0.17 * wide, -0.12 * t, 0.14]);
    const hem: V3 = [j.chest[0] + e * 0.26 * wide, j.chest[1] - 0.22 * t - sway - 0.04 * (1 - Math.abs(e)), low + sway * 0.4];
    const l = far(a, hem);
    const tartan = (x.d.cut ?? c.people) === 'brandari';
    s.push({ k: 'tube', a, b: hem, ra: 0.072 * wide, rb: 0.112 * wide, m: mat(colour, { stain: trimRamp, pattern: (u, v, d) => (u > l - 0.002 && d > 0.25 ? STAIN + 0.03 : tartan && Math.abs((u * 8) % 1 - 0.5) < 0.07 ? STAIN - 0.05 : tartan && (u * 8) % 1 < 0.25 ? -0.25 : Math.sin(v * 5) * 0.09 - 0.1 * (u / l)) }), part: 48 });
  }
  if (c.job === 'ranger' || c.job === 'rogue') {
    // A hood, thrown back so the hair can be seen
    const hood = mat(colour, { pattern: weave });
    s.push({ k: 'egg', c: at([0, -0.12 * t, 0.2]), r: [0.17 * wide, 0.12, 0.09], axes: j.bodyAxes, m: hood, part: 47 });
    s.push({ k: 'tube', a: at([-0.15 * wide, 0.02, 0.18]), b: at([0, 0.12 * t, 0.12]), ra: 0.055, rb: 0.05, m: hood, part: 47 }, { k: 'tube', a: at([0.15 * wide, 0.02, 0.18]), b: at([0, 0.12 * t, 0.12]), ra: 0.055, rb: 0.05, m: hood, part: 47 });
  } else if (c.job !== 'bard') s.push({ k: 'tube', a: at([-0.17 * wide, 0.0, 0.18]), b: at([0.17 * wide, 0.0, 0.18]), ra: 0.066, rb: 0.066, m: (x.d.cut ?? c.people) === 'brandari' || c.people === 'dwarf' ? furry(0x8a7866) : mat(colour), part: 47 });
  s.push({ k: 'dab', c: at([0.1 * wide, 0.16 * t, 0.15]), r: 0.03, m: mat(w.trim, { shine: 0.7 }) });
}

/** What somebody running for their life would not leave behind. */
/** A band around the head and one from the shoulder to the ribs. The blood has come through. */
function bandage(x: Ctx): void {
  const { j, b, s, at, g } = x;
  const t = Math.sqrt(g);
  const linen = mat(0xeee6d6, { stain: mat(0x9c2430).ramp, pattern: (u, v, w) => (v > 0.05 * b.k && u > 0.02 * b.k && u < 0.13 * b.k ? 50.1 : Math.sin(w * 160) * 0.1) });
  const on = (p: V3): V3 => add(j.head, j.face([p[0] * b.k, p[1] * b.k, p[2] * b.k]));
  s.push({ k: 'egg', c: on([0, -0.005, 0.105]), r: [0.215 * b.k, 0.225 * b.k, 0.062 * b.k], axes: j.faceAxes, m: linen, part: 85 });
  s.push({ k: 'tube', a: on([-0.16, -0.14, 0.09]), b: on([-0.2, -0.24, -0.06]), ra: 0.026 * b.k, rb: 0.016 * b.k, m: linen, part: 86 });
  const wrap = mat(0xeee6d6, { stain: mat(0x9c2430).ramp, pattern: (u, _v, w) => (u > 0.17 && u < 0.27 ? 50.1 : Math.sin(w * 120) * 0.1) });
  s.push({ k: 'tube', a: at([0.17 * t, 0.07 * t, 0.17]), b: at([-0.15 * t, 0.13 * t, -0.16]), ra: 0.062, rb: 0.062, m: wrap, part: 87 });
  s.push({ k: 'tube', a: at([0.17 * t, 0.05 * t, 0.18]), b: at([-0.1 * t, -0.16 * t, -0.14]), ra: 0.062, rb: 0.062, m: wrap, part: 87 });
}
/** Cloth over the left shoulder, across the chest, around the hip, and the end of it over the arm. */
function sash(x: Ctx): void {
  const { s, at, on, g, j } = x;
  const t = Math.sqrt(g);
  const colour = parseInt(x.d.sash!, 16);
  const m = mat(colour, { stain: mat(x.d.sashEdge ? parseInt(x.d.sashEdge, 16) : 0xf0c860).ramp, pattern: (u, v) => (Math.abs(Math.abs(v) - 1.5) < 0.32 ? STAIN + 0.05 : Math.sin(v * 7 + u * 5) * 0.16) });
  const run = (a: V3, b: V3, ra: number, rb: number, part: number): void => void s.push({ k: 'tube', a, b, ra, rb, m, part });
  run(at([0.17 * t, 0.05 * t, 0.17]), at([-0.1 * t, 0.17 * t, -0.13]), 0.078, 0.082, 82);
  run(at([-0.1 * t, 0.17 * t, -0.13]), on([-0.17 * t, 0.06 * t, 0.02]), 0.082, 0.07, 82);
  run(at([0.17 * t, 0.0, 0.18]), at([-0.08 * t, -0.17 * t, -0.12]), 0.078, 0.085, 83);
  run(at([-0.08 * t, -0.17 * t, -0.12]), on([-0.17 * t, -0.02, 0.03]), 0.085, 0.07, 83);
  run(on([-0.14 * t, 0.13 * t, 0.03]), on([0.14 * t, 0.16 * t, 0.1]), 0.062, 0.066, 84);
  if (x.d.sashEdge) {
    // A silver crescent that holds the cloth, with a star in it
    const silver = mat(0xeef4ff, { shine: 0.9 });
    for (let i = 0; i < 8; i++) {
      const a = 0.9 + (i / 7) * 4.5;
      s.push({ k: 'egg', c: at([0.085 * t + Math.cos(a) * 0.036, 0.175 * t, 0.085 + Math.sin(a) * 0.036]), r: [0.014, 0.012, 0.014], m: silver, part: 93 });
    }
    s.push({ k: 'dab', c: at([0.1 * t, 0.19 * t, 0.088]), r: 0.014, m: silver });
    return;
  }
  // The free end hangs from the left arm
  const arm = j.elbow[0];
  run(at([0.19 * t, 0.02, 0.15]), [arm[0] + 0.03, arm[1] + 0.03, arm[2]], 0.075, 0.072, 85);
  run([arm[0] + 0.03, arm[1] + 0.03, arm[2]], [arm[0] + 0.05, arm[1] + 0.02, Math.max(0.24, arm[2] - 0.42)], 0.07, 0.085, 85);
}
/** A braid around the head, and one that falls over the right shoulder. */
function plait(x: Ctx): void {
  const { c, j, b, s, at, g } = x;
  const strand = [mat(c.hairColour, { shine: 0.3 }), mat(dim(c.hairColour, 0.74))];
  const on = (p: V3): V3 => add(j.head, j.face([p[0] * b.k, p[1] * b.k, p[2] * b.k]));
  for (let i = 0; i <= 13; i++) {
    const a = -1.95 + (i / 13) * 3.9;
    s.push({ k: 'egg', c: on([Math.sin(a) * 0.212, Math.cos(a) * 0.172, 0.215 - Math.abs(a) * 0.062]), r: [0.036 * b.k, 0.034 * b.k, 0.04 * b.k], m: strand[i % 2]!, part: 94 + (i % 2) });
  }
  const from = on([-0.19, -0.07, -0.02]);
  const over = at([-0.13 * Math.sqrt(g), 0.1, 0.19]);
  const end = at([-0.1 * Math.sqrt(g), 0.175, -0.17]);
  for (let i = 0; i < 11; i++) {
    const k = i / 10;
    const p = k < 0.42 ? lerp3(from, over, k / 0.42) : lerp3(over, end, (k - 0.42) / 0.58);
    s.push({ k: 'egg', c: add(p, [i % 2 ? 0.014 : -0.014, 0, 0]), r: [0.05 - k * 0.018, 0.046 - k * 0.016, 0.042], m: strand[i % 2]!, part: 94 + (i % 2) });
  }
  s.push({ k: 'egg', c: add(end, [0, 0, -0.035]), r: [0.022, 0.022, 0.018], m: mat(0x2c56b0), part: 96 });
}
/** A long bow across the back, its tips showing over the shoulder and beside the hip. */
function slung(x: Ctx): void {
  const { s, at, g } = x;
  const m = mat(parseInt(x.d.slung!, 16), { shine: 0.9 });
  const own = weaponShapes('bow').map((q): Shape => ('m' in q ? { ...q, m: q.k === 'egg' ? mat(0x2c56b0) : m } : q));
  const turn = (p: V3): V3 => [p[2] * 0.62 - p[0] * 0.1, -p[0] * 0.75, p[2] * 0.8 + p[0] * 0.1];
  s.push(...place(own, turn, at([0.02, -0.2 * Math.sqrt(g), 0.02]), [0.1, 0, 0], 1.3).map((q): Shape => ({ ...q, part: 92 })));
}
/** Laurel, a little gold in it. */
function wreath(x: Ctx): void {
  const { j, b, s } = x;
  const leafy = [mat(0x7a9a3c), mat(0xd8b448, { shine: 0.5 })];
  for (let i = 0; i < 14; i++) {
    const a = 0.35 + (i / 13) * (Math.PI * 2 - 0.7);
    s.push({ k: 'egg', c: add(j.head, j.face([Math.sin(a) * 0.205 * b.k, Math.cos(a) * 0.215 * b.k, 0.115 * b.k])), r: [0.034 * b.k, 0.034 * b.k, 0.045 * b.k], m: leafy[i % 3 ? 0 : 1]!, part: 89 + (i & 1) });
  }
}
/** Two black horns that curl back over the hair. */
function horns(x: Ctx): void {
  const { j, b, s } = x;
  const m = mat(0x2a2230, { shine: 0.5, pattern: (u) => (Math.sin(u * 90) > 0.4 ? 0.14 : -0.04) });
  const on = (p: V3): V3 => add(j.head, j.face([p[0] * b.k, p[1] * b.k, p[2] * b.k]));
  const line: V3[] = [[0.1, 0.1, 0.17], [0.17, 0.11, 0.29], [0.24, 0.0, 0.36], [0.27, -0.14, 0.33], [0.25, -0.2, 0.24]];
  for (const e of [-1, 1]) for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1]!, line[i]!];
    s.push({ k: 'tube', a: on([p[0] * e, p[1], p[2]]), b: on([q[0] * e, q[1], q[2]]), ra: (0.052 - (i - 1) * 0.011) * b.k, rb: (0.052 - i * 0.011) * b.k, m, part: 88 });
  }
}
function carry(x: Ctx): void {
  const { j, s, d, w } = x;
  const mid = lerp3(j.hand[0], j.hand[1], 0.5);
  const at = add(mid, [0, 0.06, 0.06]);
  if (d.carries === 'bundle') {
    const cloth = mat(0xb89a72, { pattern: weave });
    s.push({ k: 'egg', c: at, r: [0.17, 0.13, 0.13], m: cloth, part: 80 }, { k: 'egg', c: add(at, [0, 0, 0.14]), r: [0.05, 0.05, 0.05], m: cloth, part: 81 }, { k: 'tube', a: add(at, [-0.16, 0.03, 0.02]), b: add(at, [0.16, 0.03, 0.05]), ra: 0.02, rb: 0.02, m: mat(0x7a4a2c), part: 82 });
    return;
  }
  // A small child, wrapped up, with its head on a shoulder
  const wrap = mat(w.second, { pattern: weave });
  s.push({ k: 'egg', c: at, r: [0.12, 0.11, 0.17], m: wrap, part: 80 }, { k: 'egg', c: add(at, [0.03, 0.0, 0.23]), r: [0.095, 0.095, 0.1], m: mat(0x8a5a34), part: 81 }, { k: 'egg', c: add(at, [0.03, 0.045, 0.215]), r: [0.07, 0.06, 0.07], m: mat(0xeec0a0), part: 82 });
}

/** The small things that tell you what someone does. */
function extras(x: Ctx, playing = false): void {
  const { c, j, w, s, g, at, on, fine } = x;
  const t = Math.sqrt(g);
  const leather = mat(w.leather, { pattern: weave });
  const gold = mat(w.trim, { shine: 0.8 });
  const wood = mat(0x7a4a30);
  const pouch = (p: V3, r: number): void => {
    s.push({ k: 'egg', c: on(p), r: [r, r * 0.8, r], axes: j.bodyAxes, m: leather, part: 70 }, { k: 'dab', c: add(on(p), j.body([0, r * 0.8, 0.01])), r: 0.014, m: gold });
  };
  switch (c.job) {
    case 'ranger': {
      // A quiver over the shoulder
      const a = at([0.08, -0.2 * t, -0.16]);
      const b = at([-0.16, -0.21 * t, 0.26]);
      s.push({ k: 'tube', a, b, ra: 0.055, rb: 0.065, m: leather, part: 71 });
      for (let i = 0; i < 4; i++) {
        const p = add(b, [(i - 1.5) * 0.026, (i % 2) * 0.026, 0]);
        const e = add(p, [-0.05 + (i - 1.5) * 0.012, 0, 0.14]);
        s.push({ k: 'tube', a: p, b: e, ra: 0.01, rb: 0.01, m: wood, part: 72 }, { k: 'tube', a: lerp3(p, e, 0.55), b: e, ra: 0.022, rb: 0.018, m: mat(i % 2 ? w.trim : w.light), part: 73 });
      }
      s.push({ k: 'tube', a: at([-0.17 * t, 0.08, 0.15]), b: at([0.14 * t, 0.15 * t, -0.16]), ra: 0.02, rb: 0.02, m: leather, part: 74 });
      pouch([0.13 * t, 0.12 * t, 0.03], 0.05);
      return;
    }
    case 'rogue':
      for (const [e, z] of [[1, 0.1], [-1, 0.1]] as const) s.push({ k: 'tube', a: at([e * 0.15 * t, 0.1 * t, z + 0.04]), b: at([-e * 0.11 * t, 0.155 * t, -0.17]), ra: 0.017, rb: 0.017, m: leather, part: 74 });
      pouch([0.12 * t, 0.13 * t, 0.03], 0.046);
      pouch([-0.13 * t, 0.12 * t, 0.03], 0.04);
      return;
    case 'wizard':
      // A book on a chain, and a scroll case
      s.push({ k: 'box', c: on([0.2 * t, 0.06, -0.06]), r: [0.035, 0.075, 0.095], axes: j.bodyAxes, m: { ...mat(0x7a2a34), paint: (_u, v, z) => (Math.abs(v) > 0.062 || Math.abs(z) > 0.082 || Math.hypot(v, z) < 0.022 ? gold.ramp : null) }, part: 71 });
      s.push({ k: 'tube', a: on([-0.19 * t, 0.12, 0.05]), b: on([-0.22 * t, -0.06, -0.03]), ra: 0.03, rb: 0.03, m: mat(0xe8dcc0), part: 72 });
      return;
    case 'sorcerer': {
      // Sparks of the blood hang around the hands
      const blood = w.blood;
      if (!blood) return;
      for (const i of [0, 1] as const) {
        for (let n = 0; n < 5; n++) {
          const a = n * 2.4 + i + (x.q.frame ?? 0) * 0.7;
          s.push({ k: 'egg', c: add(j.hand[i], [Math.sin(a) * 0.13, Math.cos(a * 1.3) * 0.1, Math.sin(a * 1.7) * 0.12]), r: [0.013, 0.013, 0.013], m: glowing(blood[n % blood.length]!), part: 75 });
        }
      }
      s.push({ k: 'egg', c: at([0, 0.158 * t, 0.1]), r: [0.035, 0.022, 0.045], axes: j.bodyAxes, m: glowing(blood[0]!), part: 76 });
      return;
    }
    case 'cleric':
      // A stole with the sign of the phoenix lantern, and a holy lamp
      for (const e of [-1, 1]) s.push({ k: 'tube', a: at([e * 0.085 * t, 0.12 * t, 0.15]), b: on([e * 0.075 * t, 0.2 * t, -0.2]), ra: 0.032, rb: 0.036, m: mat(w.second, { stain: gold.ramp, pattern: (u) => (Math.abs((u * 6) % 1 - 0.5) < 0.12 ? STAIN : 0) }), part: 71 });
      s.push({ k: 'egg', c: on([0.21 * t, 0.05, -0.08]), r: [0.042, 0.042, 0.055], m: glowing(0xffd27a), part: 72 }, { k: 'tube', a: on([0.21 * t, 0.05, 0.05]), b: on([0.21 * t, 0.05, -0.02]), ra: 0.012, rb: 0.012, m: gold, part: 72 });
      return;
    case 'bard': {
      // A lute on the back
      const lute = mat(0xc07a3c, { shine: 0.4 });
      const body = playing ? at([-0.1, 0.25 * t, -0.16]) : at([0.07, -0.24 * t, -0.13]);
      const neck = playing ? at([0.3, 0.27 * t, 0.1]) : at([-0.17, -0.2 * t, 0.34]);
      s.push({ k: 'egg', c: body, r: [0.13, 0.065, 0.16], axes: along(sub(neck, body)), m: lute, part: 71 });
      s.push({ k: 'tube', a: body, b: neck, ra: 0.026, rb: 0.022, m: wood, part: 72 });
      s.push({ k: 'box', c: lerp3(body, neck, 1.08), r: [0.035, 0.018, 0.045], axes: j.bodyAxes, m: gold, part: 73 });
      // Ruffles at the neck
      for (let i = -2; i <= 2; i++) s.push({ k: 'egg', c: at([i * 0.035, 0.13 * t, 0.12 - Math.abs(i) * -0.012]), r: [0.028, 0.022, 0.04], axes: j.bodyAxes, m: mat(w.light), part: 74 + (i & 1) });
      return;
    }
    case 'paladin':
      // Oath scrolls sealed to the armour
      for (const [e, z] of [[-0.11, -0.02], [0.13, -0.05]] as const) s.push({ k: 'box', c: on([e * t, 0.215 * t, z - 0.05]), r: [0.026, 0.006, 0.085], axes: j.bodyAxes, m: { ...mat(0xf2e6c4), paint: (_u, _v, h) => (h > 0.066 ? ramp(0xb8202c, 7) : Math.sin(h * 260) > 0.6 && fine ? ramp(0x8a7450, 7) : null) }, part: 71 });
      return;
    default:
      pouch([0.14 * t, 0.12 * t, 0.02], 0.045);
  }
}

/** Shields, in the shape and with the sign of each people. */
function shield(x: Ctx): void {
  const { c, j, w, s, fine } = x;
  const sign = peopleOf(c).emblem;
  const n = norm([0.72, 0.7, 0.04]);
  const c0 = add(j.hand[0], [n[0] * 0.085, n[1] * 0.085, 0.05]);
  // u runs across the shield, v up it, w outward
  const axes: Axes = [norm(cross([0, 0, 1], n)), [0, 0, 1], n];
  // Seen from the front, u must run to the right of the picture
  const across: V3 = [-axes[0][0], -axes[0][1], -axes[0][2]];
  const trim = ramp(w.trim, 7);
  const field = mat(c.job === 'paladin' ? w.second : w.main, { shine: 0.25 });
  const k = fine ? 1 : 0.92;
  const face = (inside: (u: number, v: number) => number): Material => ({
    ...field,
    paint: (u, v, h) => {
      const e = inside(u / k, v / k);
      if (e > 0.88 || h < 0) return trim;
      return inEmblem(sign, -u / k, v / k, fine ? 0.27 : 0.24, fine) ? trim : null;
    },
  });
  const turned: Axes = [[-across[0], -across[1], -across[2]], axes[1], axes[2]];
  if (c.people === 'reichtonian' || c.people === 'minotaur' || c.people === 'dwarf') {
    const [rw, rh] = c.people === 'dwarf' ? [0.2, 0.22] : [0.19, 0.29];
    s.push({ k: 'box', c: c0, r: [rw * k, rh * k, 0.026], axes: turned, m: face((u, v) => Math.max(Math.abs(u) / rw, Math.abs(v) / rh)), part: 80 });
  } else if (c.people === 'lowell') {
    // The kite shield of Aeriador: a ring of stars around the crescent and the dagger
    const W2 = 0.2 * k;
    const width = (v: number): number => (v > 0.02 ? W2 * (1 - Math.max(0, v - 0.22 * k) * 1.4) : W2 * Math.max(0, 1 - ((0.02 - v) / (0.36 * k)) ** 1.7));
    const edge2 = ramp(mix(w.main, w.metal, 0.45), 7);
    s.push({
      k: 'form', c: c0, r: [W2 + 0.01, 0.37 * k, 0.07], size: 1, axes: turned, part: 80,
      f: (u, v, h) => {
        const wd = width(v);
        if (v > 0.26 * k - (Math.abs(u) / W2) * 0.03 || wd < 0.004) return 0.05;
        // Folded a little along the middle, like the keel of a boat
        return Math.max(Math.abs(u) - wd, Math.abs(h - 0.03 + Math.abs(u) * 0.24) - 0.018);
      },
      m: {
        ...field,
        paint: (u, v, h) => {
          const wd = width(v);
          const rim = wd - Math.abs(u);
          if (h < -0.03 || rim < 0.01 || v > 0.245 * k) return trim;
          if (rim < 0.03) return edge2;
          if (inEmblem(sign, -u / k, v / k - 0.03, 0.2, fine)) return trim;
          const a = Math.atan2(v - 0.03 * k, u);
          const ring = Math.hypot(u, (v - 0.03 * k) / 1.15);
          return fine && Math.abs(ring - 0.135 * k) < 0.011 && Math.abs((((a / (Math.PI * 2)) * 18) % 1 + 1) % 1 - 0.5) < 0.2 ? trim : null;
        },
      },
    });
  } else if (c.people === 'silvacin' || c.people === 'half_elf') {
    s.push({ k: 'egg', c: c0, r: [0.18 * k, 0.29 * k, 0.05], axes: turned, m: { ...field, paint: (u, v, h) => ((u / 0.18 / k) ** 2 + (v / 0.29 / k) ** 2 > 0.8 || h < 0 ? trim : inEmblem(sign, -u / k, v / k, 0.21) ? trim : null) }, part: 80 });
  } else {
    s.push({ k: 'drum', c: c0, r: 0.225 * k, h: 0.028, axes: turned, m: face((u, v) => Math.hypot(u, v) / 0.225), part: 80 });
  }
}
