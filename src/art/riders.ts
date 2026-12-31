import type { Npc } from '../core/character';
import { add, mat, pitch, place, type Material, type Shape, type V3 } from './bake';
import { dim } from './colour';
import { hero } from './hero';
import { noise3 } from './noise';
import { personPose, type Pose } from './skeleton';

// Bodies that are more than one person on two legs: somebody on a stretcher, and the centaurs of Aeriador.

const TAU = Math.PI * 2;
const fur = (colour: number, rough = 0.28): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 18, v * 9, w * 14, 6) - 0.5) * rough });

/** Somebody carried on a stretcher: flat on the back, feet first, with one arm hanging over the side. */
export function stretcher(c: Npc, clip: string, t: number, frame: number): Shape[] {
  const bob = clip === 'walk' ? Math.abs(Math.sin(t * TAU)) * 0.035 : 0;
  const swing = clip === 'walk' ? Math.sin(t * TAU) * 0.16 : 0.03 * Math.sin(t * TAU);
  const high = 0.6 + bob;
  const s: Shape[] = [];
  const wood = mat(0x7a5236, { pattern: (u) => Math.sin(u * 40) * 0.08 });
  const cloth = mat(0xd8ccb0, { pattern: (u, v) => Math.sin(u * 50) * 0.05 + Math.sin(v * 50) * 0.05 });
  for (const x of [-1, 1]) s.push({ k: 'tube', a: [x * 0.29, -1.22, high], b: [x * 0.29, 1.22, high], ra: 0.032, rb: 0.032, m: wood, part: 101 });
  s.push({ k: 'box', c: [0, -0.02, high - 0.03], r: [0.28, 0.88, 0.022], m: cloth, part: 100 });
  // Limp: the head has fallen to one side, one arm drags
  const limp: Pose = { frame, lean: 0, nod: -0.05, twist: 0.05, legL: [0.1, 0.12], legR: [-0.04, 0.06], armL: [-1.25 + swing, 0.42, 0.12], armR: [0.5, 0.05, 1.05], cloak: 0 };
  const body = hero(c, limp);
  const flat = (p: V3): V3 => pitch(p, -Math.PI / 2);
  s.push(...place(body, flat, [0, 0.78, high + 0.13]));
  // A blanket of purple over the legs
  const wool = mat(0x5e2a9c, { stain: mat(0xf0bd4e).ramp, pattern: (_u, v) => (Math.abs(Math.abs(v) - 0.33) < 0.02 ? 51 : Math.sin(v * 22) * 0.06) });
  s.push({ k: 'egg', c: [0, 0.42, high + 0.13], r: [0.25, 0.42, 0.12], m: wool, part: 103 });
  return s;
}

/** A centaur: the upper half of a person on the body of a horse. No player can be one. */
export function centaur(c: Npc, clip: string, t: number, frame: number): Shape[] {
  const look = c.dress.horse!;
  const coatColour = parseInt(look.coat, 16);
  const coat = fur(coatColour);
  const dark = fur(dim(coatColour, 0.72));
  const sock = fur(look.socks ? parseInt(look.socks, 16) : dim(coatColour, 0.62));
  const hoof = mat(0x2c2228, { shine: 0.5 });
  const mane = mat(c.hairColour, { pattern: (u, v) => (noise3(u * 9, v * 30, 2) - 0.5) * 0.4 });
  const walk = clip === 'walk';
  const up = walk ? Math.sin(t * TAU * 2) * 0.018 : Math.sin(t * TAU) * 0.008;
  const s: Shape[] = [];
  const B = (p: V3): V3 => add(p, [0, 0, up]);
  // Barrel, chest and croup
  s.push({ k: 'egg', c: B([0, -0.12, 0.76]), r: [0.215, 0.5, 0.225], m: coat, part: 1 });
  s.push({ k: 'egg', c: B([0, 0.3, 0.78]), r: [0.215, 0.24, 0.26], m: coat, part: 1 });
  s.push({ k: 'egg', c: B([0, -0.5, 0.79]), r: [0.225, 0.24, 0.245], m: coat, part: 1 });
  s.push({ k: 'tube', a: B([0, 0.2, 0.93]), b: B([0, -0.55, 0.95]), ra: 0.11, rb: 0.1, m: dark, part: 1 });
  s.push({ k: 'tube', a: B([0, 0.38, 0.8]), b: B([0, 0.44, 1.02]), ra: 0.2, rb: 0.16, m: coat, part: 1 });
  // A blue cloth over the back, with a silver edge
  const cloth = mat(parseInt(look.cloth ?? '2c56b0', 16), { stain: mat(0xd8e2f4).ramp, pattern: (u, v) => (Math.abs(v) > 0.2 || Math.abs(u) > 0.232 ? 50 : Math.sin(u * 30) * 0.05) });
  s.push({ k: 'egg', c: B([0, -0.16, 0.79]), r: [0.245, 0.235, 0.232], m: cloth, part: 2 });
  // Four legs, one after the other
  const legs: [number, number, number][] = [[0.13, 0.32, 0], [-0.13, 0.32, 0.5], [0.13, -0.52, 0.75], [-0.13, -0.52, 0.25]];
  legs.forEach(([x, y, phase], i) => {
    const q = (t + phase) * TAU;
    const fwd = walk ? Math.sin(q) * 0.2 : i === 2 ? -0.05 : 0;
    const lift = walk ? Math.max(0, Math.cos(q)) * 0.13 : 0;
    const back = i > 1;
    const top = B([x, y, 0.66]);
    const knee: V3 = [x * 1.04, y + fwd * 0.55 + (back ? -0.09 : 0.03), 0.38 + lift * 0.6];
    const heel: V3 = [x * 1.04, y + fwd * 0.95 + (back ? -0.03 : 0) - (lift > 0.02 ? 0.08 : 0), 0.13 + lift];
    s.push({ k: 'egg', c: top, r: [0.105, 0.15, 0.19], m: coat, part: 10 + i });
    s.push({ k: 'tube', a: top, b: knee, ra: 0.098, rb: 0.058, m: coat, part: 10 + i });
    s.push({ k: 'tube', a: knee, b: heel, ra: 0.056, rb: 0.044, m: sock, part: 10 + i });
    s.push({ k: 'egg', c: add(heel, [0, 0.0, 0.0]), r: [0.062, 0.066, 0.055], m: sock, part: 10 + i });
    s.push({ k: 'tube', a: add(heel, [0, 0.02, -0.03]), b: add(heel, [0, 0.045, -0.105]), ra: 0.05, rb: 0.068, m: hoof, part: 20 + i });
  });
  // The tail swings
  const wag = Math.sin(t * TAU) * (walk ? 0.09 : 0.05);
  const root = B([0, -0.72, 0.9]);
  const mid = B([wag * 0.6, -0.9, 0.72]);
  s.push({ k: 'tube', a: root, b: mid, ra: 0.05, rb: 0.085, m: mane, part: 30 }, { k: 'tube', a: mid, b: B([wag, -0.96, 0.32]), ra: 0.085, rb: 0.03, m: mane, part: 30 });
  // The person: everything from the hips up, set on the withers
  const q = personPose(walk ? 'idle' : clip, t, frame);
  const arms = walk ? { armL: [-Math.sin(t * TAU) * 0.3, 0.22, 0.5], armR: [Math.sin(t * TAU) * 0.3, 0.22, 0.5] } as Pose : {};
  const upper = hero(c, { ...q, ...arms, up: 0, legL: [0, 0], legR: [0, 0] }, { legless: true });
  s.push(...place(upper, (p) => p, B([0, 0.4, 0.37])).map((x): Shape => ({ ...x, part: (('part' in x ? x.part : 0) ?? 0) + 200 }) as Shape));
  // Hair runs on down the back
  s.push({ k: 'tube', a: B([0, 0.3, 1.32]), b: B([0, 0.16, 0.98]), ra: 0.05, rb: 0.07, m: mane, part: 31 });
  return s;
}

/** Half of somebody, on the ground. `up` still has a face, and is still talking. */
export function halved(c: Npc, up: boolean, clip: string, t: number, frame: number): Shape[] {
  const breath = Math.sin(t * TAU) * 0.02;
  const talk = clip === 'talk';
  const q: Pose = { frame, lean: 0, nod: up ? 0.16 + (talk ? Math.sin(t * TAU * 2) * 0.05 : 0) : 0, legL: [0.2, 0.3], legR: [-0.1, 0.12], armL: [0.5, 0.5, 0.9 + (talk ? Math.sin(t * TAU) * 0.2 : 0)], armR: [0.2, 0.7, 0.4], cloak: 0 };
  const WAIST = 0.93;
  const mid = (s: Shape): number => (s.k === 'tube' ? (s.a[2] + s.b[2]) / 2 : s.c[2]);
  if (!up) q.armL = q.armR = [2.9, 0.1, 0.1];
  const part = hero(c, q).filter((s) => (up ? mid(s) > WAIST : mid(s) < WAIST));
  const s: Shape[] = [];
  const gore = mat(0x8c0f20, { shine: 0.7 });
  const gut = mat(0xb8586a, { shine: 0.8, pattern: (u) => (Math.sin(u * 34) > 0.4 ? -0.3 : 0) });
  // Up on his elbows against nothing at all, or just two legs that lie there
  const lie = up ? -1.02 - breath : -Math.PI / 2;
  s.push(...place(part, (p) => pitch(p, lie), up ? [0, 0.28, -WAIST + 0.16] : [0, -0.4, -WAIST + 0.12], [0, 0, WAIST]));
  const cut: V3 = up ? [0, 0.3, 0.14] : [0, -0.38, 0.13];
  s.push({ k: 'egg', c: cut, r: [0.19, 0.09, 0.13], m: gore, part: 300 }, { k: 'egg', c: add(cut, [0, up ? 0.05 : -0.05, -0.1]), r: [0.42, 0.34, 0.012], m: mat(0x5e0a16, { shine: 0.5 }), part: 301 });
  if (up) for (const [x, y, k] of [[0.06, 0.34, 0.05], [-0.08, 0.42, 0.045], [0.12, 0.5, 0.04], [-0.02, 0.58, 0.036]] as const) s.push({ k: 'tube', a: add(cut, [x * 0.4, 0, -0.04]), b: [cut[0] + x, cut[1] + y - 0.2, 0.04], ra: k, rb: k * 0.8, m: gut, part: 302 });
  return s;
}

/** Two dead men from the old wall, pinned together on one spear, as they came back over the walls of Midstad. */
export function pinned(look: number): Shape[] {
  const s: Shape[] = [];
  const skin = mat(0xb09a94);
  const steel = mat(0x8a92a4, { shine: 0.8 });
  const wool = (c: number): Material => mat(c, { pattern: (u, v) => (Math.abs((((u * 8) % 1) + 1) % 1 - 0.5) < 0.1 || Math.abs((((v * 8) % 1) + 1) % 1 - 0.5) < 0.1 ? 0.5 : 0) });
  for (const k of [0, 1]) {
    const d = k ? -1 : 1;
    const y = k ? -0.24 : 0.14;
    const z = k ? 0.32 : 0.14;
    const plaid = wool([[0x2a5a3a, 0x5a2a30], [0x3a4a6a, 0x2a5a3a], [0x5a2a30, 0x4a5a3a]][look % 3]![k]!);
    s.push({ k: 'egg', c: [0.08 * d, y, z], r: [0.36, 0.2, 0.14], m: plaid, part: 10 * k + 1 }, { k: 'egg', c: [0.52 * d, y + 0.02, z - 0.01], r: [0.14, 0.13, 0.13], m: skin, part: 10 * k + 2 });
    s.push({ k: 'egg', c: [0.58 * d, y - 0.03, z + 0.03], r: [0.15, 0.14, 0.11], m: mat([0xa84a22, 0x6a3a20, 0xb8b0a8, 0xd0a050][(look * 2 + k) % 4]!), part: 10 * k + 3 });
    for (const e of [-1, 1]) s.push({ k: 'tube', a: [-0.24 * d, y + e * 0.08, z - 0.02], b: [-0.78 * d, y + e * 0.17, z * 0.4], ra: 0.08, rb: 0.055, m: skin, part: 10 * k + 4 }, { k: 'tube', a: [0.26 * d, y + e * 0.15, z], b: [(0.42 + e * 0.1) * d, y + e * 0.44, 0.05], ra: 0.055, rb: 0.042, m: skin, part: 10 * k + 5 });
  }
  s.push({ k: 'tube', a: [-0.32, 0.5, 0.02], b: [0.34, -0.62, 0.98], ra: 0.03, rb: 0.026, m: mat(0x6a4a34), part: 40 }, { k: 'tube', a: [0.34, -0.62, 0.98], b: [0.44, -0.8, 1.14], ra: 0.05, rb: 0.006, m: steel, part: 41 });
  s.push({ k: 'egg', c: [0, 0.1, 0.02], r: [0.62, 0.42, 0.01], m: mat(0x4a0a14, { shine: 0.3 }), part: 42 });
  return s;
}

/** Somebody in armour on a war horse, lance down. Reichtonia comes riding. */
export function horseman(c: Npc, clip: string, t: number, frame: number): Shape[] {
  // The horse is a centaur's body with a neck and a head where the person was
  const all = centaur(c, clip === 'idle' ? 'idle' : 'walk', t, frame).filter((s) => ((('part' in s ? s.part : 0) ?? 0) as number) < 200);
  const look = c.dress.horse!;
  const coat = fur(parseInt(look.coat, 16));
  const steel = mat(0xa8b0c2, { shine: 0.8 });
  const up = clip === 'idle' ? 0 : Math.sin(t * TAU * 2) * 0.035;
  const s: Shape[] = [...all];
  const B = (p: V3): V3 => add(p, [0, 0, up]);
  s.push({ k: 'tube', a: B([0, 0.44, 0.92]), b: B([0, 0.74, 1.36]), ra: 0.17, rb: 0.11, m: coat, part: 40 }, { k: 'tube', a: B([0, 0.72, 1.4]), b: B([0, 1.02, 1.2]), ra: 0.115, rb: 0.07, m: coat, part: 41 });
  s.push({ k: 'tube', a: B([0, 0.76, 1.46]), b: B([0, 1.0, 1.28]), ra: 0.08, rb: 0.05, m: steel, part: 42 });
  for (const x of [-1, 1]) s.push({ k: 'tube', a: B([x * 0.06, 0.68, 1.46]), b: B([x * 0.08, 0.66, 1.6]), ra: 0.035, rb: 0.01, m: coat, part: 43 }, { k: 'dab', c: B([x * 0.1, 0.84, 1.36]), r: 0.026, m: mat(0x140c10) });
  for (let i = 0; i < 6; i++) s.push({ k: 'tube', a: B([0, 0.66 - i * 0.055, 1.46 - i * 0.075]), b: B([0, 0.5 - i * 0.06, 1.42 - i * 0.08]), ra: 0.05, rb: 0.02, m: mat(0x2a2024), part: 44 });
  // The rider sits deep, legs along the flanks, shield arm in, lance arm forward
  const q: Pose = { frame, lean: clip === 'idle' ? 0.02 : 0.24, nod: -0.1, armL: [0.8, 0.2, 1.1], armR: [0.9, 0.24, 0.8], cloak: clip === 'idle' ? 0.06 : 0.5 };
  s.push(...place(hero(c, { ...q, legL: [0, 0], legR: [0, 0] }, { legless: true }), (p) => p, B([0, -0.12, 0.26])).map((x): Shape => ({ ...x, part: (('part' in x ? x.part : 0) ?? 0) + 200 }) as Shape));
  const boot = mat(0x5a4030);
  for (const x of [-1, 1]) s.push({ k: 'tube', a: B([x * 0.17, -0.04, 1.06]), b: B([x * 0.27, 0.14, 0.76]), ra: 0.1, rb: 0.075, m: mat(parseInt(c.dress.wear?.second ?? '4a2a6a', 16)), part: 50 }, { k: 'tube', a: B([x * 0.27, 0.14, 0.76]), b: B([x * 0.27, 0.06, 0.46]), ra: 0.075, rb: 0.06, m: boot, part: 51 });
  const low = clip === 'idle' ? 0.9 : 0.05;
  const h = B([-0.32, 0.36, 1.12]);
  s.push({ k: 'tube', a: add(h, [0, -0.6, -0.1 - low * 0.7]), b: add(h, [0.06, 1.35, 0.1 + low * 1.3]), ra: 0.034, rb: 0.026, m: mat(0x7a5236), part: 60 }, { k: 'tube', a: add(h, [0.06, 1.35, 0.1 + low * 1.3]), b: add(h, [0.065, 1.62, 0.12 + low * 1.56]), ra: 0.05, rb: 0.006, m: steel, part: 61 });
  s.push({ k: 'box', c: add(h, [0.05, 1.1, 0.02 + low * 1.1]), r: [0.02, 0.16, 0.1], m: mat(0x5e2a9c), part: 62 });
  return s;
}
