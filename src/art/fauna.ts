import { add, lerp3, mat, pitch, turnAxes, yaw, type Material, type Shape, type V3 } from './bake';
import { noise3 } from './noise';
import type { Clip } from './skeleton';

// Every animal of the open world, wild and tame. Those with four legs are all built by one hand from a list of measures,
// so a deer and a cow share their bones and a phone needs only a few small pictures of each.

const TAU = Math.PI * 2;
const fur = (colour: number, rough = 0.45, spots?: { colour: number; share: number; size: number }): Material =>
  mat(colour, { stain: spots ? mat(spots.colour).ramp : undefined, pattern: (u, v, w) => (spots && noise3(u * spots.size, v * spots.size, w * spots.size, 9) > 1 - spots.share ? 50 : 0) + (noise3(u * 26, v * 12, w * 20, 6) - 0.5) * rough });

/** Measures of an animal in metres. The body is `long` from shoulder to rump and stands `high` above the ground. */
interface Beast {
  long: number;
  high: number;
  deep: number;
  wide: number;
  /** Chest and rump, compared with the belly. */
  chest: number;
  rump: number;
  leg: number;
  neck: number;
  /** How steeply the neck rises: 0 is straight ahead, 1 straight up. */
  rise: number;
  head: number;
  snout: number;
  ears: number;
  tail: 'bush' | 'thin' | 'stub' | 'horse' | 'wool';
  tailLong: number;
  coat: number;
  belly: number;
  back?: number;
  legs?: number;
  rough?: number;
  spots?: { colour: number; share: number; size: number };
  horns?: 'antlers' | 'cow' | 'ram' | 'tusks';
  mane?: number;
  wool?: boolean;
  paws?: boolean;
  nose?: number;
}
export const BEASTS: Record<string, Beast> = {
  deer: { long: 1.0, high: 0.98, deep: 0.23, wide: 0.17, chest: 1.05, rump: 1.02, leg: 0.045, neck: 0.5, rise: 0.78, head: 0.115, snout: 0.15, ears: 0.13, tail: 'stub', tailLong: 0.1, coat: 0xa06a40, belly: 0xe0c8a4, back: 0x8a5834, horns: 'antlers' },
  doe: { long: 0.94, high: 0.92, deep: 0.21, wide: 0.155, chest: 1, rump: 1.04, leg: 0.04, neck: 0.46, rise: 0.8, head: 0.105, snout: 0.14, ears: 0.14, tail: 'stub', tailLong: 0.1, coat: 0xb07a4c, belly: 0xe8d4b4, back: 0x9a663c, spots: { colour: 0xf0e0c4, share: 0.24, size: 13 } },
  fox: { long: 0.5, high: 0.36, deep: 0.115, wide: 0.09, chest: 1.05, rump: 1, leg: 0.03, neck: 0.16, rise: 0.4, head: 0.085, snout: 0.13, ears: 0.1, tail: 'bush', tailLong: 0.46, coat: 0xd8682c, belly: 0xf4ece0, legs: 0x2a1c1c, paws: true },
  cow: { long: 1.45, high: 1.06, deep: 0.38, wide: 0.29, chest: 0.98, rump: 1.03, leg: 0.075, neck: 0.42, rise: 0.22, head: 0.165, snout: 0.2, ears: 0.13, tail: 'thin', tailLong: 0.66, coat: 0xece4d8, belly: 0xf4d8cc, spots: { colour: 0x7a4028, share: 0.42, size: 3.4 }, horns: 'cow', nose: 0xd8a090 },
  sheep: { long: 0.72, high: 0.62, deep: 0.25, wide: 0.22, chest: 1, rump: 1, leg: 0.04, neck: 0.22, rise: 0.4, head: 0.1, snout: 0.12, ears: 0.1, tail: 'wool', tailLong: 0.12, coat: 0xf0e8d8, belly: 0xe0d4c0, legs: 0x3a2e2e, wool: true },
  ram: { long: 0.8, high: 0.68, deep: 0.27, wide: 0.24, chest: 1.05, rump: 1, leg: 0.045, neck: 0.22, rise: 0.4, head: 0.11, snout: 0.13, ears: 0.09, tail: 'wool', tailLong: 0.12, coat: 0xd8ccb8, belly: 0xc8bca4, legs: 0x3a2e2e, wool: true, horns: 'ram' },
  horse: { long: 1.3, high: 1.18, deep: 0.29, wide: 0.23, chest: 1.05, rump: 1.06, leg: 0.06, neck: 0.62, rise: 0.66, head: 0.135, snout: 0.26, ears: 0.1, tail: 'horse', tailLong: 0.7, coat: 0x8a5430, belly: 0x9a6640, legs: 0x3a2420, mane: 0x2a1a18 },
  dog: { long: 0.54, high: 0.46, deep: 0.14, wide: 0.11, chest: 1.12, rump: 0.92, leg: 0.036, neck: 0.18, rise: 0.56, head: 0.1, snout: 0.12, ears: 0.09, tail: 'bush', tailLong: 0.32, coat: 0x8a6a48, belly: 0xe8dcc8, back: 0x3a2c28, paws: true },
  cat: { long: 0.34, high: 0.25, deep: 0.082, wide: 0.066, chest: 1, rump: 1.05, leg: 0.022, neck: 0.09, rise: 0.6, head: 0.07, snout: 0.045, ears: 0.06, tail: 'thin', tailLong: 0.34, coat: 0x7a6a60, belly: 0xe8e0d4, paws: true, spots: { colour: 0x3a302c, share: 0.36, size: 17 } },
  boar: { long: 0.92, high: 0.6, deep: 0.29, wide: 0.22, chest: 1.18, rump: 0.9, leg: 0.05, neck: 0.18, rise: 0.02, head: 0.16, snout: 0.27, ears: 0.1, tail: 'thin', tailLong: 0.24, coat: 0x4c3c36, belly: 0x6a564c, back: 0x2a2020, rough: 0.8, horns: 'tusks', mane: 0x221a1a },
  bear: { long: 1.3, high: 0.86, deep: 0.43, wide: 0.36, chest: 1.1, rump: 1.08, leg: 0.12, neck: 0.26, rise: 0.26, head: 0.215, snout: 0.2, ears: 0.09, tail: 'stub', tailLong: 0.1, coat: 0x5a3c2a, belly: 0x7a5a40, back: 0x3c281e, rough: 0.6, paws: true },
};
export const GRAZER_CLIPS: Record<string, Clip> = { idle: { frames: 4, fps: 3, loop: true }, graze: { frames: 4, fps: 3.4, loop: true }, walk: { frames: 6, fps: 8, loop: true }, run: { frames: 6, fps: 14, loop: true }, death: { frames: 3, fps: 9, loop: false } };
export const HUNTER_CLIPS: Record<string, Clip> = { idle: { frames: 4, fps: 3.5, loop: true }, walk: { frames: 6, fps: 9, loop: true }, run: { frames: 6, fps: 14, loop: true }, windup: { frames: 2, fps: 8, loop: true }, attack: { frames: 4, fps: 12, loop: false }, hurt: { frames: 2, fps: 10, loop: false }, death: { frames: 4, fps: 9, loop: false } };

/** An animal with four legs in the middle of one of its moves. `rear` lifts it onto its hind legs, as bears do. */
export function beast(b: Beast, clip: string, t: number, frame: number): Shape[] {
  const s: Shape[] = [];
  const S = Math.sin(t * TAU);
  const C = Math.cos(t * TAU);
  const run = clip === 'run';
  const walk = clip === 'walk';
  const dead = clip === 'death' ? Math.min(1, (frame + 1) / 3) : 0;
  let up = run ? Math.abs(S) * 0.09 * b.high : walk ? Math.abs(C) * 0.02 : clip === 'idle' ? S * 0.008 : 0;
  let tip = run ? S * 0.12 : 0;
  let headUp = clip === 'idle' ? S * 0.012 : walk ? C * 0.02 : 0;
  let jaw = 0;
  if (clip === 'graze') headUp = -1;
  if (clip === 'windup') { up = -0.1 * b.high; tip = -0.09; headUp = -0.09 + frame * 0.015; }
  if (clip === 'attack') { tip = [0.16, 0.3, -0.1, 0][frame]!; headUp = [0.12, 0.16, -0.16, -0.05][frame]!; jaw = [0.3, 0.5, 0.2, 0][frame]!; up = [0.03, 0.08, 0, 0][frame]!; }
  if (clip === 'hurt') { tip = 0.1; headUp = 0.09; }
  const mid: V3 = [0, 0, b.high];
  const lie = (p: V3): V3 => (dead ? [p[0] * (1 - dead) + p[2] * 0.9 * dead * (p[2] > 0 ? 1 : 0.4), p[1], p[2] * (1 - dead * 0.86) + Math.max(0, p[0]) * dead * 0.5 + 0.06 * dead] : p);
  const B = (p: V3): V3 => lie(add(add(pitch(add(p, [0, 0, -b.high]), tip), mid), [0, 0, up]));
  const axes = turnAxes((p) => pitch(p, tip));
  const coat = fur(b.coat, b.rough, b.spots);
  const belly = fur(b.belly, 0.3);
  const back = b.back === undefined ? coat : fur(b.back, 0.55);
  const legm = fur(b.legs ?? b.coat, 0.3);
  const dark = mat(b.nose ?? 0x1c1620, { shine: 0.5 });
  const h2 = b.long / 2;
  const wool = b.wool ? mat(b.coat, { pattern: (u, v, w) => (noise3(u * 15, v * 15, w * 15, 6) - 0.4) * 0.8 }) : null;
  // Body: chest, belly, rump, and a darker back
  const trunk = wool ?? coat;
  s.push({ k: 'egg', c: B([0, h2 * 0.7, b.high]), r: [b.wide * b.chest, b.long * 0.3, b.deep * b.chest], axes, m: trunk, part: 1 });
  s.push({ k: 'egg', c: B([0, 0, b.high - 0.01]), r: [b.wide * 0.97, b.long * 0.42, b.deep * 0.95], axes, m: trunk, part: 1 });
  s.push({ k: 'egg', c: B([0, -h2 * 0.72, b.high + 0.01]), r: [b.wide * b.rump, b.long * 0.28, b.deep * b.rump], axes, m: trunk, part: 1 });
  s.push({ k: 'egg', c: B([0, 0.02, b.high - b.deep * 0.42]), r: [b.wide * 0.74, b.long * 0.4, b.deep * 0.56], axes, m: belly, part: 1 });
  if (b.back !== undefined) s.push({ k: 'tube', a: B([0, h2 * 0.8, b.high + b.deep * 0.56]), b: B([0, -h2 * 0.9, b.high + b.deep * 0.5]), ra: b.wide * 0.62, rb: b.wide * 0.5, m: back, part: 1 });
  if (wool) for (let i = 0; i < 14; i++) s.push({ k: 'egg', c: B([Math.sin(i * 2.4) * b.wide * 0.8, -h2 + (i / 13) * b.long, b.high + Math.cos(i * 2.4) * b.deep * 0.72]), r: [0.12, 0.13, 0.12], m: wool, part: 1 });
  // Neck and head
  const root = B([0, h2 * 0.92, b.high + b.deep * 0.34]);
  const a = b.rise * 1.45;
  const grazes = clip === 'graze';
  const skull: V3 = grazes ? lie([Math.sin(t * TAU) * 0.03, h2 + b.neck * 0.72 + 0.06, b.head * 1.15 + Math.max(0, S) * 0.03]) : add(root, lie([0, Math.cos(a) * b.neck, Math.sin(a) * b.neck + headUp - dead * b.neck * 0.7]));
  s.push({ k: 'tube', a: root, b: skull, ra: Math.min(b.deep * 0.72, b.wide * 0.95), rb: b.head * 0.95, m: wool ?? coat, part: 2 });
  const face = grazes ? 1.1 : 0.2 - headUp * 0.6;
  const F = (p: V3): V3 => add(skull, pitch(p, face));
  const fa = turnAxes((p) => pitch(p, face));
  const hm = b.wool ? legm : coat;
  s.push({ k: 'egg', c: F([0, 0.02, 0.02]), r: [b.head * 0.92, b.head * 1.1, b.head], axes: fa, m: hm, part: 3 });
  const tipOf: V3 = [0, b.head * 0.7 + b.snout, -b.head * 0.36];
  s.push({ k: 'tube', a: F([0, b.head * 0.6, -b.head * 0.14]), b: F(tipOf), ra: b.head * 0.62, rb: b.head * 0.4, m: b.paws && !b.wool ? belly : hm, part: 3 });
  s.push({ k: 'egg', c: F([0, tipOf[1] + b.head * 0.16, tipOf[2] + b.head * 0.1]), r: [b.head * 0.36, b.head * 0.24, b.head * 0.26], m: dark, part: 4 });
  if (jaw) s.push({ k: 'tube', a: F([0, b.head * 0.5, -b.head * 0.5]), b: F([0, tipOf[1] * 0.9, tipOf[2] - b.head * (0.3 + jaw)]), ra: b.head * 0.36, rb: b.head * 0.22, m: hm, part: 4 }, { k: 'egg', c: F([0, tipOf[1] * 0.75, tipOf[2] - b.head * 0.2]), r: [b.head * 0.3, b.head * 0.4, b.head * 0.18], m: mat(0x9a2030), part: 5 });
  for (const e of [-1, 1]) {
    s.push({ k: 'dab', c: F([e * b.head * 0.78, b.head * 0.52, b.head * 0.3]), r: Math.max(0.022, b.head * 0.2), m: mat(0x140e14, { shine: 0.6 }, 3) });
    const lift = Math.sin(t * TAU + e) * 0.02;
    s.push({ k: 'tube', a: F([e * b.head * 0.66, -b.head * 0.16, b.head * 0.7]), b: F([e * (b.head * 0.8 + b.ears * (b.paws ? 0.3 : 0.8)), -b.head * 0.3, b.head * 0.8 + b.ears * (b.paws ? 1 : 0.55) + lift]), ra: b.head * 0.34, rb: b.head * 0.1, m: back === coat ? hm : back, part: 6 });
  }
  if (b.horns === 'antlers') for (const e of [-1, 1]) {
    const bone = mat(0xc8a878);
    const line: V3[] = [[0.05, -0.03, 0.1], [0.14, -0.12, 0.28], [0.24, -0.1, 0.46], [0.2, 0.0, 0.62]];
    for (let i = 1; i < line.length; i++) s.push({ k: 'tube', a: F([line[i - 1]![0] * e, line[i - 1]![1], line[i - 1]![2]]), b: F([line[i]![0] * e, line[i]![1], line[i]![2]]), ra: 0.03 - i * 0.004, rb: 0.026 - i * 0.004, m: bone, part: 7 });
    for (const [i, y] of [[1, 0.14], [2, 0.18]] as const) s.push({ k: 'tube', a: F([line[i]![0] * e, line[i]![1], line[i]![2]]), b: F([line[i]![0] * e * 1.1, line[i]![1] + y, line[i]![2] + 0.12]), ra: 0.022, rb: 0.008, m: bone, part: 7 });
  }
  if (b.horns === 'cow') for (const e of [-1, 1]) s.push({ k: 'tube', a: F([e * 0.1, -0.02, 0.13]), b: F([e * 0.25, 0.03, 0.2]), ra: 0.036, rb: 0.026, m: mat(0xe0d4b8), part: 7 }, { k: 'tube', a: F([e * 0.25, 0.03, 0.2]), b: F([e * 0.26, 0.08, 0.31]), ra: 0.026, rb: 0.008, m: mat(0x5a4a40), part: 7 });
  if (b.horns === 'ram') for (const e of [-1, 1]) for (let i = 0; i < 7; i++) {
    const q = (n: number): V3 => F([e * (0.1 + n * 0.012), -0.06 - Math.sin(n * 0.7) * 0.11, 0.06 + Math.cos(n * 0.7) * 0.11]);
    s.push({ k: 'tube', a: q(i), b: q(i + 1), ra: 0.05 - i * 0.005, rb: 0.045 - i * 0.005, m: mat(0xb89a6c, { pattern: (u) => Math.sin(u * 90) * 0.2 }), part: 7 });
  }
  if (b.horns === 'tusks') for (const e of [-1, 1]) s.push({ k: 'tube', a: F([e * 0.07, tipOf[1] * 0.78, tipOf[2] - 0.02]), b: F([e * 0.115, tipOf[1] * 0.86, tipOf[2] + 0.12]), ra: 0.028, rb: 0.007, m: mat(0xf0e4cc), part: 7 });
  if (b.mane !== undefined) {
    const mane = fur(b.mane, 0.7);
    for (let i = 0; i < 6; i++) {
      const p = lerp3(skull, root, i / 6);
      s.push({ k: 'egg', c: add(p, [0, -b.head * 0.5, b.head * (b.horns ? 0.9 : 0.5)]), r: [0.05, 0.1, b.horns ? 0.13 : 0.15], m: mane, part: 8 });
    }
    if (b.horns) for (let i = 0; i < 5; i++) s.push({ k: 'egg', c: B([0, h2 * 0.8 - i * b.long * 0.18, b.high + b.deep * (1.02 - i * 0.06)]), r: [0.05, 0.1, 0.09], m: mane, part: 8 });
  }
  // Legs. In a walk they move crosswise, in a gallop two and two
  for (const [i, x, y] of [[0, 1, 1], [1, -1, 1], [2, 1, -1], [3, -1, -1]] as const) {
    const hip = B([x * b.wide * 0.62, y * h2 * 0.76, b.high - b.deep * 0.3]);
    const phase = walk ? t + (i === 0 || i === 3 ? 0 : 0.5) : run ? t + (y > 0 ? 0.06 : 0.46) + (x > 0 ? 0.05 : 0) : 0;
    const swing = Math.sin(phase * TAU) * (walk ? 0.34 : run ? 0.72 : 0) + (clip === 'attack' && y > 0 && frame < 3 ? 0.5 + frame * 0.16 : 0) + (clip === 'windup' ? y * 0.24 : 0);
    const lift = Math.max(0, Math.cos(phase * TAU)) * (walk ? 0.12 : run ? 0.3 : 0) * b.high + (clip === 'attack' && y > 0 && frame < 2 ? 0.16 * b.high : 0);
    const l = hip[2];
    const knee: V3 = dead ? lie([x * b.wide * 0.9, y * h2 * 0.9, b.high * 0.5]) : [hip[0] * 0.96, hip[1] + Math.sin(swing * 0.7) * l * 0.42 + (y < 0 ? -0.03 : 0.02) * b.high, l * 0.52 + lift * 0.5];
    const foot: V3 = dead ? lie([x * b.wide, y * h2 * 0.8, 0.05]) : [hip[0] * 0.94, hip[1] + Math.sin(swing) * l * 0.86, 0.035 + lift];
    s.push({ k: 'tube', a: hip, b: knee, ra: b.leg * (y < 0 ? 2.1 : 1.75), rb: b.leg * 1.05, m: y < 0 || !b.legs ? coat : coat, part: 9 + i });
    s.push({ k: 'tube', a: knee, b: foot, ra: b.leg * 1.05, rb: b.leg * 0.8, m: legm, part: 9 + i });
    s.push({ k: 'egg', c: add(foot, [0, b.leg * 0.5, 0]), r: [b.leg * (b.paws ? 1.35 : 1.02), b.leg * (b.paws ? 1.7 : 1.3), b.leg * 0.86], m: b.paws ? legm : dark, part: 9 + i });
  }
  // Tail
  const end = B([0, -h2 * 1.16, b.high + b.deep * 0.4]);
  const wag = Math.sin(t * TAU * (b.paws ? 2 : 1)) * 0.12;
  if (b.tail === 'stub') s.push({ k: 'egg', c: add(end, [wag * 0.2, -0.03, 0]), r: [0.05, 0.07, b.tailLong * 0.7], m: b.belly > 0xc00000 ? belly : coat, part: 14 });
  else if (b.tail === 'wool') s.push({ k: 'egg', c: add(end, [0, -0.02, -0.08]), r: [0.08, 0.08, 0.13], m: wool ?? coat, part: 14 });
  else if (b.tail === 'bush') {
    const far: V3 = add(end, [wag, -b.tailLong * 0.8, run ? 0.04 : -b.tailLong * 0.24 + (b.paws && b.back ? b.tailLong * 0.7 : 0)]);
    s.push({ k: 'tube', a: end, b: lerp3(end, far, 0.7), ra: b.wide * 0.34, rb: b.wide * 0.66, m: coat, part: 14 }, { k: 'egg', c: far, r: [b.wide * 0.42, b.wide * 0.8, b.wide * 0.42], m: b.back ? coat : belly, part: 14 });
  } else {
    const hair = fur(b.mane ?? b.spots?.colour ?? b.coat, 0.5);
    const low: V3 = add(end, [wag, -0.1 - (run ? b.tailLong * 0.6 : 0), run ? -0.06 : -b.tailLong]);
    s.push({ k: 'tube', a: end, b: low, ra: b.tail === 'horse' ? 0.06 : 0.022, rb: b.tail === 'horse' ? 0.09 : 0.02, m: b.tail === 'horse' ? hair : coat, part: 14 });
    if (b.tail === 'thin' && b.high > 0.5) s.push({ k: 'egg', c: low, r: [0.05, 0.05, 0.09], m: hair, part: 14 });
  }
  return s;
}

// ---- Two legs ----

export const BIRD_CLIPS: Record<string, Clip> = { idle: { frames: 4, fps: 3, loop: true }, peck: { frames: 4, fps: 6, loop: true }, walk: { frames: 4, fps: 9, loop: true }, swim: { frames: 4, fps: 3, loop: true }, fly: { frames: 4, fps: 13, loop: true }, death: { frames: 1, fps: 1, loop: true } };
interface Fowl {
  size: number;
  body: number;
  wing: number;
  belly: number;
  head: number;
  beak: number;
  neck: number;
  comb?: boolean;
  tail?: number;
}
export const FOWLS: Record<string, Fowl> = {
  chicken: { size: 1, body: 0xf0e4d0, wing: 0xd8c4a4, belly: 0xf8f0e0, head: 0xf4e8d4, beak: 0xe0a040, neck: 0.13, comb: true, tail: 0.18 },
  hen: { size: 0.96, body: 0xa8603a, wing: 0x8a4a2c, belly: 0xc07a4c, head: 0xb06a40, beak: 0xe0a040, neck: 0.13, comb: true, tail: 0.15 },
  goose: { size: 1.42, body: 0xf4f2ee, wing: 0xd8d4d0, belly: 0xffffff, head: 0xf8f6f2, beak: 0xf08a2c, neck: 0.36, tail: 0.1 },
  duck: { size: 1.02, body: 0x9a7a5c, wing: 0x7a6a60, belly: 0xd8ccb8, head: 0x1f6a48, beak: 0xe8b830, neck: 0.15, tail: 0.1 },
  gull: { size: 0.72, body: 0xf0f2f4, wing: 0x9aa4ae, belly: 0xffffff, head: 0xffffff, beak: 0xf0b030, neck: 0.1, tail: 0.14 },
  bird: { size: 0.44, body: 0x6a5a54, wing: 0x4a3e3c, belly: 0xd8a070, head: 0x5a4a48, beak: 0x4a4038, neck: 0.06, tail: 0.2 },
  bluebird: { size: 0.44, body: 0x4a7ac0, wing: 0x34589a, belly: 0xf0d8a0, head: 0x4a84d0, beak: 0x3a3438, neck: 0.06, tail: 0.2 },
};
export function fowl(b: Fowl, clip: string, t: number): Shape[] {
  const k = b.size;
  const S = Math.sin(t * TAU);
  const s: Shape[] = [];
  const plume = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 22, v * 11, w * 18, 5) - 0.5) * 0.34 });
  const body = plume(b.body);
  const fly = clip === 'fly';
  const swim = clip === 'swim';
  const dead = clip === 'death';
  const legs = fly || swim ? 0 : 0.17 * k;
  const z = legs + 0.15 * k + (clip === 'walk' ? Math.abs(S) * 0.02 * k : swim ? S * 0.012 : 0) - (dead ? 0.17 * k : 0);
  s.push({ k: 'egg', c: [0, 0, z], r: [0.12 * k, 0.2 * k, 0.13 * k], m: body, part: 1 }, { k: 'egg', c: [0, 0.05 * k, z - 0.035 * k], r: [0.1 * k, 0.16 * k, 0.1 * k], m: plume(b.belly), part: 1 });
  const pecks = clip === 'peck' && t > 0.3;
  const top: V3 = pecks ? [0, 0.28 * k, 0.09 * k] : [0, 0.17 * k + (clip === 'walk' ? S * 0.03 * k : 0), z + 0.1 * k + b.neck * k];
  s.push({ k: 'tube', a: [0, 0.12 * k, z + 0.05 * k], b: top, ra: 0.065 * k, rb: 0.05 * k, m: plume(b.neck > 0.3 ? b.belly : b.head), part: 2 }, { k: 'egg', c: top, r: [0.062 * k, 0.07 * k, 0.062 * k], m: plume(b.head), part: 3 });
  const nose: V3 = pecks ? [0, 0.05 * k, -0.08 * k] : [0, 0.13 * k, -0.015 * k];
  s.push({ k: 'tube', a: add(top, [nose[0], nose[1] * 0.4, nose[2] * 0.4]), b: add(top, nose), ra: 0.03 * k, rb: 0.012 * k, m: mat(b.beak), part: 4 });
  for (const e of [-1, 1]) s.push({ k: 'dab', c: add(top, [e * 0.05 * k, 0.04 * k, 0.02 * k]), r: Math.max(0.018, 0.018 * k), m: mat(0x120c12, {}, 3) });
  if (b.comb) s.push({ k: 'egg', c: add(top, [0, 0.01, 0.07 * k]), r: [0.016, 0.05 * k, 0.035 * k], m: mat(0xd02a34), part: 5 }, { k: 'egg', c: add(top, [0, 0.07 * k, -0.07 * k]), r: [0.02, 0.02, 0.035 * k], m: mat(0xd02a34), part: 5 });
  s.push({ k: 'tube', a: [0, -0.15 * k, z + 0.03 * k], b: [0, (-0.2 - (b.tail ?? 0.1)) * k, z + (b.comb ? 0.16 : 0.03) * k], ra: 0.06 * k, rb: 0.03 * k, m: plume(b.wing), part: 6 });
  for (const e of [-1, 1]) {
    if (fly) {
      const f = Math.sin(t * TAU) * 0.8;
      const elbow: V3 = [e * 0.2 * k, 0.02, z + 0.06 * k + f * 0.15 * k];
      s.push({ k: 'tube', a: [e * 0.08 * k, 0.02, z + 0.06 * k], b: elbow, ra: 0.07 * k, rb: 0.075 * k, m: plume(b.wing), part: 7 }, { k: 'tube', a: elbow, b: [e * 0.42 * k, -0.06 * k, z + 0.06 * k + f * 0.36 * k], ra: 0.075 * k, rb: 0.02 * k, m: plume(b.wing), part: 7 });
    } else s.push({ k: 'egg', c: [e * 0.1 * k, -0.02 * k, z + 0.02 * k], r: [0.04 * k, 0.15 * k, 0.085 * k], m: plume(b.wing), part: 7 });
    if (legs && !dead) {
      const step = clip === 'walk' ? Math.sin(t * TAU + (e > 0 ? 0 : Math.PI)) : 0;
      s.push({ k: 'tube', a: [e * 0.05 * k, 0, legs + 0.03 * k], b: [e * 0.05 * k, step * 0.08 * k, 0.015], ra: 0.018 * k, rb: 0.014 * k, m: mat(b.beak), part: 8 }, { k: 'egg', c: [e * 0.05 * k, step * 0.08 * k + 0.03 * k, 0.012], r: [0.035 * k, 0.05 * k, 0.012], m: mat(b.beak), part: 8 });
    }
  }
  return s;
}

// ---- Those one hardly sees ----

export const HOP_CLIPS: Record<string, Clip> = { idle: { frames: 4, fps: 3, loop: true }, walk: { frames: 4, fps: 9, loop: true }, run: { frames: 4, fps: 14, loop: true }, death: { frames: 1, fps: 1, loop: true } };
export function rabbit(clip: string, t: number, squirrel = false): Shape[] {
  const S = Math.sin(t * Math.PI);
  const hop = clip === 'walk' || clip === 'run' ? S : 0;
  const coat = fur(squirrel ? 0xa8502c : 0x9a8468, 0.4);
  const pale = fur(squirrel ? 0xf0d8c0 : 0xe8dcc8, 0.3);
  const z = 0.1 + hop * 0.14;
  const dead = clip === 'death';
  const tip = hop ? (t < 0.5 ? 0.35 : -0.3) : 0;
  const P = (p: V3): V3 => add(pitch(p, tip), [0, 0, dead ? 0.06 : z]);
  const s: Shape[] = [{ k: 'egg', c: P([0, -0.05, 0.02]), r: [0.085, 0.14, 0.1], m: coat, part: 1 }, { k: 'egg', c: P([0, 0.06, 0.02]), r: [0.07, 0.1, 0.08], m: coat, part: 1 }];
  const head = P([0, 0.15, squirrel ? 0.12 : 0.09 + (clip === 'idle' ? Math.sin(t * TAU) * 0.008 : 0)]);
  s.push({ k: 'egg', c: head, r: [0.056, 0.07, 0.058], m: coat, part: 2 }, { k: 'dab', c: add(head, [0, 0.07, -0.005]), r: 0.02, m: mat(0x3a2420, {}, 3) });
  for (const e of [-1, 1]) s.push({ k: 'dab', c: add(head, [e * 0.045, 0.03, 0.015]), r: 0.02, m: mat(0x140e12, {}, 3) }, { k: 'tube', a: add(head, [e * 0.025, -0.02, 0.04]), b: add(head, [e * 0.04, squirrel ? -0.02 : -0.07, squirrel ? 0.09 : 0.17]), ra: 0.022, rb: 0.014, m: coat, part: 3 }, { k: 'egg', c: P([e * 0.06, -0.08 - hop * 0.05, -0.06]), r: [0.035, 0.09, 0.04], m: coat, part: 4 }, { k: 'egg', c: P([e * 0.035, 0.12 + hop * 0.05, -0.07]), r: [0.022, 0.05, 0.022], m: pale, part: 4 });
  if (squirrel) {
    let p = P([0, -0.16, 0.04]);
    for (let i = 1; i <= 5; i++) {
      const q = P([0, -0.2 - Math.sin(i * 0.62) * 0.1, 0.04 + i * 0.062]);
      s.push({ k: 'tube', a: p, b: q, ra: 0.055, rb: 0.065, m: coat, part: 5 });
      p = q;
    }
  } else s.push({ k: 'egg', c: P([0, -0.19, 0.04]), r: [0.04, 0.035, 0.04], m: pale, part: 5 });
  return s;
}
export function frog(clip: string, t: number): Shape[] {
  const hop = clip === 'walk' || clip === 'run' ? Math.sin(t * Math.PI) : 0;
  const m = mat(0x5a9a3c, { shine: 0.5, pattern: (u, v, w) => (noise3(u * 30, v * 30, w * 30, 3) > 0.62 ? -0.3 : 0) });
  const z = 0.06 + hop * 0.16;
  const s: Shape[] = [{ k: 'egg', c: [0, 0, z], r: [0.08, 0.1, 0.055], m, part: 1 }, { k: 'egg', c: [0, 0.03, z - 0.018 + (clip === 'idle' ? Math.sin(t * TAU) * 0.006 : 0)], r: [0.065, 0.08, 0.04], m: mat(0xd8e0a0), part: 1 }];
  for (const e of [-1, 1]) s.push({ k: 'egg', c: [e * 0.042, 0.055, z + 0.05], r: [0.026, 0.026, 0.026], m, part: 2 }, { k: 'dab', c: [e * 0.05, 0.078, z + 0.056], r: 0.017, m: mat(0x140e10, {}, 3) }, { k: 'tube', a: [e * 0.06, -0.04, z], b: [e * (0.12 - hop * 0.04), -0.05 - hop * 0.12, z - 0.03 - hop * 0.05], ra: 0.03, rb: 0.018, m, part: 3 }, { k: 'tube', a: [e * 0.05, 0.05, z - 0.01], b: [e * 0.075, 0.08, 0.012 + hop * 0.14], ra: 0.018, rb: 0.014, m, part: 3 });
  return s;
}
/** An owl on a branch, that turns its head all the way round. */
export function owl(t: number): Shape[] {
  const turn = Math.sin(t * TAU) * 1.3;
  const m = mat(0x8a6a4c, { pattern: (u, v, w) => (noise3(u * 24, v * 24, w * 14, 4) - 0.5) * 0.7 });
  const head: V3 = [0, 0.02, 0.5];
  const H = (p: V3): V3 => add(head, yaw(p, turn));
  return [
    { k: 'egg', c: [0, 0, 0.24], r: [0.16, 0.14, 0.24], m, part: 1 }, { k: 'egg', c: [0, 0.06, 0.22], r: [0.11, 0.1, 0.18], m: mat(0xe0ccaa, { pattern: (_u, _v, w) => Math.sin(w * 90) * 0.24 }), part: 1 }, { k: 'egg', c: head, r: [0.15, 0.13, 0.13], m, part: 2 },
    ...[-1, 1].flatMap((e): Shape[] => [{ k: 'egg', c: H([e * 0.062, 0.1, 0.01]), r: [0.062, 0.04, 0.062], m: mat(0xf0e0c4), part: 3 }, { k: 'dab', c: H([e * 0.06, 0.14, 0.012]), r: 0.036, m: mat(0xf4b020, {}, 3) }, { k: 'dab', c: H([e * 0.06, 0.155, 0.012]), r: 0.018, m: mat(0x140c10, {}, 3) }, { k: 'tube', a: H([e * 0.08, 0, 0.1]), b: H([e * 0.12, -0.01, 0.18]), ra: 0.035, rb: 0.01, m, part: 4 }]),
    { k: 'dab', c: H([0, 0.15, -0.03]), r: 0.022, m: mat(0x3a2c28, {}, 3) },
  ];
}
