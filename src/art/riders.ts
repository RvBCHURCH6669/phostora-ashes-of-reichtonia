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
