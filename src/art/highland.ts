import { add, glowing, mat, STAIN, turnAxes, type Axes, type Material, type Shape, type V3 } from './bake';
import { ramp } from './colour';
import { plaited } from './knot';
import { noise3 } from './noise';

// Things that stand about in the country of the Brandari and in the streets of Midstad. Sizes in metres.

const grain = (colour: number, seed = 3): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 4, v * 16, w * 16, seed) - 0.5) * 0.42 });
const wood = grain(0x8a5636);
const dark = grain(0x5a3426, 8);
const iron = mat(0x4a5068, { shine: 0.6 });
const steel = mat(0xb4bccf, { shine: 0.9 });
const MOSS = ramp(0x6a7c3c, 7);
/** Old grey stone with moss on its shoulders. */
const stone = (colour = 0x8c8a94, seed = 9, moss = 0.62): Material => mat(colour, { stain: MOSS, pattern: (u, v, w) => (noise3(u * 5, v * 5, w * 5, seed) > moss ? STAIN + (noise3(u * 20, v * 20, w * 20, 2) - 0.5) * 0.3 : (noise3(u * 9, v * 9, w * 9, seed + 2) - 0.5) * 0.44) });
const box = (c: V3, r: V3, m: Material, part: number, axes?: Axes): Shape => ({ k: 'box', c, r, m, part, axes });
const lean = (a: number, b = 0): Axes => turnAxes((p: V3): V3 => {
  const x = p[0] * Math.cos(a) + p[2] * Math.sin(a);
  const z = -p[0] * Math.sin(a) + p[2] * Math.cos(a);
  return [x * Math.cos(b) - p[1] * Math.sin(b), x * Math.sin(b) + p[1] * Math.cos(b), z];
});

/** A stone somebody set up before anybody wrote anything down. `look` 2 has signs cut into it. */
export function menhir(look: number): Shape[] {
  const tall = [1.15, 0.82, 1.0][look]!;
  const s: Shape[] = [];
  const m = stone(look === 1 ? 0x827e88 : 0x8e8c96, 9 + look);
  if (look === 2) {
    // A crescent with a broken arrow, two discs with a bar, and a plait below: cut by the first people of these hills
    const cut = ramp(0x4a4852, 7);
    const face: Material = {
      ...m,
      paint: (u, v, w) => {
        if (v < 0.13) return null;
        const a = Math.hypot(u, w - 0.55);
        const crescent = a < 0.2 && a > 0.12 && w < 0.6;
        const arrow = Math.abs(Math.abs(u) * 0.8 + w - 0.78) < 0.02 && Math.abs(u) < 0.2;
        const discs = Math.abs(Math.hypot(Math.abs(u) - 0.13, w - 0.12) - 0.075) < 0.022 || (Math.abs(w - 0.12) < 0.02 && Math.abs(u) < 0.07);
        const band = w < -0.18 && w > -0.5 && plaited((u + 1) * 40, (w + 0.5) * 40, 12) === 0 && Math.abs(u) < 0.24;
        return crescent || arrow || discs || band ? cut : null;
      },
    };
    s.push(box([0, 0, tall * 0.92], [0.34, 0.15, tall * 0.92], face, 1));
    s.push({ k: 'egg', c: [0, 0, tall * 1.84], r: [0.34, 0.15, 0.12], m, part: 1 });
  } else {
    const a = lean(look ? -0.12 : 0.07);
    s.push({ k: 'egg', c: [0, 0, tall * 0.8], r: [0.34, 0.24, tall], axes: a, m, part: 1 });
    s.push(box([0.02, 0, tall * 0.62], [0.27, 0.17, tall * 0.72], m, 1, a));
  }
  s.push({ k: 'egg', c: [0.1, 0.12, 0.04], r: [0.4, 0.24, 0.12], m: mat(0x5a6a38, { pattern: (u, v, w) => (noise3(u * 20, v * 20, w * 20, 4) - 0.5) * 0.6 }), part: 2 });
  return s;
}
/** Stones piled up by everybody who passes. */
export function cairn(): Shape[] {
  const s: Shape[] = [];
  for (let i = 0; i < 26; i++) {
    const k = i / 26;
    const a = i * 2.4;
    const r = 0.5 * (1 - k);
    s.push({ k: 'egg', c: [Math.cos(a) * r, Math.sin(a) * r * 0.9, 0.08 + k * 0.72], r: [0.17 - k * 0.07, 0.15 - k * 0.06, 0.1 - k * 0.03], m: stone([0x8c8a94, 0x7a7680, 0x9a9490][i % 3]!, i), part: 1 + (i % 7) });
  }
  return s;
}
/** The high cross of the Irish: a ring around the arms, plaits up the shaft, and a stepped foot. */
export function highCross(): Shape[] {
  const s: Shape[] = [];
  const cut = ramp(0x5c5a62, 7);
  const m = stone(0xa6a29c, 5, 0.74);
  const knots = (wide: number): Material => ({ ...m, paint: (u, v, w) => (v > 0.09 && Math.abs(u) < wide && plaited((w + 9) * 36, (u + wide) * 36, wide * 72) === 0 ? cut : null) });
  s.push(box([0, 0, 0.14], [0.46, 0.36, 0.14], m, 1), box([0, 0, 0.36], [0.34, 0.27, 0.1], m, 2));
  s.push(box([0, 0, 1.28], [0.16, 0.115, 0.9], knots(0.11), 3));
  s.push(box([0, 0, 1.78], [0.5, 0.11, 0.125], { ...m, paint: (u, v, w) => (v > 0.08 && Math.abs(w) < 0.085 && plaited((u + 9) * 36, (w + 0.085) * 36, 6) === 0 ? cut : null) }, 4));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const b = ((i + 1) / 20) * Math.PI * 2;
    s.push({ k: 'tube', a: [Math.cos(a) * 0.36, 0, 1.78 + Math.sin(a) * 0.36], b: [Math.cos(b) * 0.36, 0, 1.78 + Math.sin(b) * 0.36], ra: 0.058, rb: 0.058, m, part: 5 });
  }
  s.push({ k: 'egg', c: [0, 0.1, 1.78], r: [0.1, 0.06, 0.1], m, part: 6 }, box([0, 0, 2.24], [0.2, 0.14, 0.05], m, 7), { k: 'egg', c: [0, 0, 2.32], r: [0.1, 0.1, 0.09], m, part: 7 });
  return s;
}
/** The market cross: an eight-sided drum to stand on, a tall shaft, and a stag on top. */
export function mercatCross(): Shape[] {
  const s: Shape[] = [];
  const m = stone(0xa09888, 4, 0.8);
  const gold = mat(0xd8a840, { shine: 0.8 });
  for (let i = 0; i < 3; i++) s.push({ k: 'drum', c: [0, 0, 0.1 + i * 0.18], r: 1.5 - i * 0.2, h: 0.1, m, part: 1 + i });
  s.push({ k: 'drum', c: [0, 0, 1.0], r: 0.9, h: 0.5, m: { ...m, paint: (u, v, w) => (w > -0.3 && w < 0.3 && Math.abs((((Math.atan2(v, u) / Math.PI) * 4 + 8.5) % 1) - 0.5) < 0.34 && plaited(Math.atan2(v, u) * 22 + 90, (w + 0.3) * 26, 15) === 0 ? ramp(0x565058, 7) : null) }, part: 5 });
  s.push({ k: 'drum', c: [0, 0, 1.54], r: 1.0, h: 0.06, m, part: 6 });
  s.push({ k: 'tube', a: [0, 0, 1.6], b: [0, 0, 3.7], ra: 0.13, rb: 0.1, m, part: 7 });
  s.push({ k: 'drum', c: [0, 0, 3.76], r: 0.2, h: 0.07, m, part: 8 });
  // The stag, sitting, with a crown between the antlers
  s.push({ k: 'egg', c: [0, 0, 4.0], r: [0.13, 0.17, 0.17], m: gold, part: 9 }, { k: 'egg', c: [0, 0.1, 4.24], r: [0.07, 0.11, 0.08], m: gold, part: 10 });
  for (const x of [-1, 1]) s.push({ k: 'tube', a: [x * 0.04, 0.05, 4.3], b: [x * 0.16, 0, 4.52], ra: 0.022, rb: 0.016, m: gold, part: 11 }, { k: 'tube', a: [x * 0.12, 0.02, 4.42], b: [x * 0.24, 0.02, 4.44], ra: 0.016, rb: 0.01, m: gold, part: 11 });
  return s;
}
/** A straw man on a post, for the recruits to hit. */
export function dummy(): Shape[] {
  const straw = mat(0xc8a452, { pattern: (u, v, w) => (noise3(u * 9, v * 26, w * 26, 4) - 0.5) * 0.9 });
  return [
    { k: 'tube', a: [0, 0, 0], b: [0, 0, 1.3], ra: 0.05, rb: 0.05, m: dark, part: 1 }, { k: 'tube', a: [-0.5, 0, 1.12], b: [0.5, 0, 1.18], ra: 0.05, rb: 0.05, m: dark, part: 2 },
    { k: 'egg', c: [0, 0, 0.95], r: [0.24, 0.18, 0.34], m: straw, part: 3 }, { k: 'egg', c: [0, 0, 1.46], r: [0.15, 0.15, 0.17], m: mat(0xb89a68), part: 4 }, { k: 'drum', c: [0, 0, 1.56], r: 0.16, h: 0.05, m: iron, part: 5 },
    { k: 'tube', a: [-0.12, 0.15, 1.1], b: [0.13, 0.17, 0.78], ra: 0.022, rb: 0.022, m: mat(0x3a1418), part: 6 }, { k: 'tube', a: [-0.24, 0.1, 0.9], b: [0.24, 0.1, 0.92], ra: 0.03, rb: 0.03, m: mat(0x8a2a2a), part: 7 },
    { k: 'drum', c: [0.36, 0.08, 1.1], r: 0.24, h: 0.03, axes: turnAxes((p: V3): V3 => [p[0], p[2], -p[1]]), m: wood, part: 8 },
  ];
}
/** An anvil on a block, with a hammer that somebody will be back for. */
export function anvil(): Shape[] {
  return [
    { k: 'drum', c: [0, 0, 0.22], r: 0.24, h: 0.22, m: dark, part: 1 }, { k: 'drum', c: [0, 0, 0.38], r: 0.255, h: 0.03, m: iron, part: 2 },
    box([0, 0, 0.5], [0.12, 0.09, 0.07], iron, 3), box([0, 0, 0.62], [0.26, 0.11, 0.06], steel, 4), { k: 'tube', a: [-0.24, 0, 0.62], b: [-0.48, 0, 0.64], ra: 0.075, rb: 0.012, m: steel, part: 5 },
    { k: 'tube', a: [0.05, -0.1, 0.71], b: [0.3, 0.14, 0.73], ra: 0.02, rb: 0.02, m: wood, part: 6 }, box([0.3, 0.14, 0.75], [0.06, 0.04, 0.04], iron, 7), { k: 'egg', c: [-0.02, 0.02, 0.7], r: [0.11, 0.025, 0.02], m: glowing(0xff8a30), part: 8 },
  ];
}
/** Peat bricks, stacked to dry. */
export function peat(): Shape[] {
  const s: Shape[] = [];
  const m = mat(0x4e382a, { pattern: (u, v, w) => (noise3(u * 14, v * 14, w * 14, 3) - 0.5) * 0.5 });
  for (let z = 0; z < 5; z++) for (let x = 0; x < 6 - z * 0.6; x++) s.push(box([(x - (5 - z * 0.6) / 2) * 0.24, (z % 2) * 0.03, 0.08 + z * 0.14], [0.11, 0.24 - z * 0.02, 0.062], m, 1 + ((x + z) % 3)));
  return s;
}
/** Shirts, plaids and one sheet on a line between two poles. */
export function laundry(look: number): Shape[] {
  const s: Shape[] = [];
  for (const x of [-1.5, 1.5]) s.push({ k: 'tube', a: [x, 0, 0], b: [x, 0, 1.9], ra: 0.045, rb: 0.035, m: dark, part: 1 });
  for (let i = 0; i < 12; i++) {
    const at = (k: number): V3 => [-1.5 + (3 * k) / 12, 0, 1.84 - Math.sin((k / 12) * Math.PI) * 0.18];
    s.push({ k: 'tube', a: at(i), b: at(i + 1), ra: 0.012, rb: 0.012, m: mat(0xc8b890), part: 2 });
  }
  const plaid = (a: number, b: number): Material => mat(a, { stain: ramp(b, 7), pattern: (u, _v, w) => (Math.abs((((u * 9) % 1) + 1) % 1 - 0.5) < 0.1 || Math.abs((((w * 9) % 1) + 1) % 1 - 0.5) < 0.1 ? STAIN : 0) });
  const list = look ? [plaid(0x2a5a3a, 0xc8a040), mat(0xe8e0d0), mat(0x8a3a34)] : [mat(0xe0dccc), plaid(0x7a2a30, 0x2a3a5a), mat(0x4a6a9a), mat(0xd8d0b8)];
  list.forEach((m, i) => {
    const x = -1.1 + (2.2 * i) / (list.length - 1);
    const wide = 0.2 + (i % 2) * 0.09;
    const top = 1.82 - Math.sin(((x + 1.5) / 3) * Math.PI) * 0.18;
    s.push(box([x, 0.03 * (i % 2), top - 0.32], [wide, 0.022, 0.31 + (i % 2) * 0.06], m, 4 + i, turnAxes((p: V3): V3 => [p[0], p[1] - p[2] * 0.12, p[2]])));
  });
  return s;
}
/** Two milestones' worth of cut logs. */
export function woodpile(): Shape[] {
  const s: Shape[] = [];
  for (let z = 0; z < 4; z++) for (let x = 0; x < 7 - z; x++) {
    const X = (x - (6 - z) / 2) * 0.22;
    s.push({ k: 'tube', a: [X, -0.3, 0.11 + z * 0.19], b: [X, 0.34, 0.11 + z * 0.19], ra: 0.1, rb: 0.1, m: grain([0x8a6a48, 0x7a5a3e, 0x9a7a54][(x + z) % 3]!, x), part: 1 + ((x * 3 + z) % 5) });
    s.push({ k: 'dab', c: [X, 0.45, 0.11 + z * 0.19], r: 0.05, m: mat(0xc8a878) });
  }
  return s;
}
/** Sacks of oats, one of them open. */
export function sacks(): Shape[] {
  const cloth = (c: number, seed: number): Material => mat(c, { pattern: (u, v, w) => (noise3(u * 9, v * 9, w * 9, seed) - 0.5) * 0.44 });
  return [
    { k: 'egg', c: [-0.3, 0, 0.24], r: [0.25, 0.21, 0.29], m: cloth(0xb49a6c, 1), part: 1 }, { k: 'egg', c: [0.22, -0.06, 0.25], r: [0.26, 0.21, 0.3], m: cloth(0xa88c60, 2), part: 2 }, { k: 'egg', c: [0, 0.2, 0.18], r: [0.24, 0.19, 0.22], m: cloth(0xc0a878, 3), part: 3 },
    { k: 'tube', a: [0.22, -0.06, 0.5], b: [0.24, -0.06, 0.62], ra: 0.05, rb: 0.09, m: cloth(0xa88c60, 2), part: 4 }, { k: 'egg', c: [0, 0.2, 0.36], r: [0.15, 0.12, 0.05], m: mat(0xe0c070), part: 5 },
  ];
}
/** A signpost with three arms, so that nobody is lost between the walls. */
export function signpost(): Shape[] {
  const s: Shape[] = [{ k: 'tube', a: [0, 0, 0], b: [0, 0, 2.1], ra: 0.06, rb: 0.05, m: dark, part: 1 }, { k: 'egg', c: [0, 0, 2.16], r: [0.08, 0.08, 0.08], m: mat(0xd8a840, { shine: 0.7 }), part: 2 }];
  for (const [z, d, c] of [[1.86, 1, 0x9a7048], [1.58, -1, 0xa87c50], [1.3, 1, 0x8c6440]] as const) {
    s.push(box([d * 0.34, 0.05, z], [0.33, 0.03, 0.1], grain(c, z * 9), 3 + z), box([d * 0.7, 0.05, z], [0.07, 0.03, 0.07], grain(c, z * 9), 3 + z, turnAxes((p: V3): V3 => [(p[0] + p[2]) * 0.71, p[1], (p[2] - p[0]) * 0.71])));
    for (let i = 0; i < 5; i++) s.push({ k: 'dab', c: [d * (0.14 + i * 0.1), 0.1, z + (i % 2) * 0.02], r: 0.026, m: mat(0x2a1c18) });
  }
  return s;
}
/** Lies on a wall or in a street, and nobody has had the time to carry him away. `look` picks his plaid. */
export function fallen(look: number): Shape[] {
  const plaid = mat([0x2a5a3a, 0x5a2a30, 0x3a4a6a][look]!, { stain: ramp(0xb89840, 7), pattern: (u, v) => (Math.abs((((u * 8) % 1) + 1) % 1 - 0.5) < 0.1 || Math.abs((((v * 8) % 1) + 1) % 1 - 0.5) < 0.1 ? STAIN : 0) });
  const skin = mat(0xc0a498);
  const mail = mat(0x6a7080, { shine: 0.4 });
  const d = look % 2 ? -1 : 1;
  const p = (x: number, y: number, z: number): V3 => [x * d, y, z];
  return [
    { k: 'egg', c: p(0.55, 0.05, 0.04), r: [0.34, 0.2, 0.012], m: mat(0x6a0c18), part: 1 }, { k: 'egg', c: p(0.05, 0, 0.13), r: [0.34, 0.2, 0.13], m: mail, part: 2 }, { k: 'egg', c: p(-0.26, 0.02, 0.12), r: [0.24, 0.23, 0.12], m: plaid, part: 3 },
    { k: 'tube', a: p(-0.4, 0.08, 0.1), b: p(-0.86, 0.2, 0.07), ra: 0.08, rb: 0.06, m: skin, part: 4 }, { k: 'tube', a: p(-0.4, -0.06, 0.1), b: p(-0.84, -0.1, 0.07), ra: 0.08, rb: 0.06, m: skin, part: 5 },
    { k: 'tube', a: p(0.26, 0.14, 0.12), b: p(0.4, 0.46, 0.05), ra: 0.055, rb: 0.045, m: skin, part: 6 }, { k: 'tube', a: p(0.22, -0.14, 0.13), b: p(0.62, -0.32, 0.05), ra: 0.055, rb: 0.045, m: skin, part: 7 },
    { k: 'egg', c: p(0.5, 0.02, 0.13), r: [0.14, 0.13, 0.13], m: skin, part: 8 }, { k: 'egg', c: p(0.56, -0.02, 0.17), r: [0.15, 0.14, 0.11], m: mat([0xa84a22, 0x6a3a20, 0xd0a050][look]!), part: 9 },
    { k: 'tube', a: add(p(0.7, -0.3, 0.04), [0, 0, 0]), b: p(1.35, -0.1, 0.05), ra: 0.024, rb: 0.012, m: steel, part: 10 },
  ];
}
/** A barrel of tar on fire, or a great fire basket on three legs. */
export function basket(): Shape[] {
  const s: Shape[] = [];
  for (const a of [0.4, 2.5, 4.6]) s.push({ k: 'tube', a: [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0], b: [Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.72], ra: 0.03, rb: 0.03, m: iron, part: 1 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    s.push({ k: 'tube', a: [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.7], b: [Math.cos(a) * 0.28, Math.sin(a) * 0.28, 1.06], ra: 0.022, rb: 0.022, m: iron, part: 2 });
  }
  s.push({ k: 'drum', c: [0, 0, 0.72], r: 0.19, h: 0.03, m: iron, part: 3 }, { k: 'egg', c: [0, 0, 0.88], r: [0.2, 0.2, 0.12], m: { ...mat(0x3a1a14), glowColour: 0xff7a24, pattern: (u, v, w) => (noise3(u * 14, v * 14, w * 14, 3) > 0.52 ? 100 : 0) }, part: 4 });
  return s;
}
