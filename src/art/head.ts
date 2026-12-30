import { hash2 } from '../core/rng';
import { ancestryOf, looksOf, type Character, dressOf } from '../core/character';
import { GLOW, flat, mat, type Axes, type Material, type Shape, type V3 } from './bake';
import { dim, mix, ramp } from './colour';
import { marked, scarred } from './marks';
import { noise3 } from './noise';

/** Where the head is and how it is turned. `on` takes a place on a head of normal size to a place in the figure. */
export interface HeadSpot {
  on(p: V3): V3;
  axes: Axes;
  /** Size of the head: small heads look grown-up in the large picture, big ones read well on the battlefield. */
  k: number;
  /** A place on the chest, for long hair and beards. */
  at(p: V3): V3;
  sway: number;
  /** Large pictures get painted eyes and brows. Small ones get two dark dots, which read better. */
  fine: boolean;
}

/** One face, put together from small sets of parts. Sizes in metres. */
interface Face {
  /** Half widths: jaw corners, chin and cheekbones. */
  jaw: number;
  chin: number;
  cheek: number;
  /** How far the chin sits below the mouth, and how hollow the cheeks are (0 to 1). */
  long: number;
  hollow: number;
  /** Eye width, height, slant and distance from the middle. */
  eye: [number, number, number, number];
  /** Brow thickness, slant and height above the eye. */
  brow: [number, number, number];
  /** Nose width, length and how far it stands out. */
  nose: [number, number, number];
  /** Mouth width, fullness and curve. */
  mouth: [number, number, number];
  lines?: boolean;
  stubble?: boolean;
}
const FACES: Record<'m' | 'f', Face[]> = {
  m: [
    // Young, soldier, broad, sly, gaunt, weathered
    { jaw: 0.132, chin: 0.052, cheek: 0.166, long: 0.092, hollow: 0.5, eye: [0.042, 0.022, 0.06, 0.08], brow: [0.0125, 0.14, 0.042], nose: [0.026, 0.1, 0.034], mouth: [0.046, 0.013, 0.04] },
    { jaw: 0.146, chin: 0.066, cheek: 0.17, long: 0.1, hollow: 0.75, eye: [0.041, 0.0175, 0.12, 0.08], brow: [0.0165, 0.36, 0.033], nose: [0.03, 0.115, 0.044], mouth: [0.05, 0.011, -0.12], stubble: true },
    { jaw: 0.162, chin: 0.084, cheek: 0.172, long: 0.098, hollow: 0.35, eye: [0.037, 0.0165, -0.02, 0.084], brow: [0.0215, 0.2, 0.031], nose: [0.043, 0.1, 0.046], mouth: [0.058, 0.014, -0.06] },
    { jaw: 0.112, chin: 0.036, cheek: 0.164, long: 0.096, hollow: 0.8, eye: [0.044, 0.018, 0.28, 0.08], brow: [0.01, 0.5, 0.036], nose: [0.022, 0.115, 0.04], mouth: [0.042, 0.013, 0.02] },
    { jaw: 0.122, chin: 0.05, cheek: 0.16, long: 0.112, hollow: 1, eye: [0.039, 0.0165, -0.1, 0.077], brow: [0.0155, -0.1, 0.037], nose: [0.03, 0.14, 0.058], mouth: [0.048, 0.009, -0.2], lines: true, stubble: true },
    { jaw: 0.152, chin: 0.074, cheek: 0.174, long: 0.1, hollow: 0.55, eye: [0.038, 0.0185, -0.08, 0.084], brow: [0.019, 0.06, 0.036], nose: [0.045, 0.105, 0.054], mouth: [0.056, 0.012, 0.12], lines: true },
  ],
  f: [
    // Gentle, fierce, strong, sharp, weathered, bright
    { jaw: 0.128, chin: 0.05, cheek: 0.158, long: 0.082, hollow: 0.2, eye: [0.05, 0.031, 0.08, 0.079], brow: [0.0085, 0.1, 0.055], nose: [0.019, 0.088, 0.024], mouth: [0.036, 0.019, 0.05] },
    { jaw: 0.13, chin: 0.046, cheek: 0.161, long: 0.088, hollow: 0.45, eye: [0.05, 0.024, 0.2, 0.079], brow: [0.0105, 0.38, 0.045], nose: [0.02, 0.1, 0.03], mouth: [0.039, 0.0175, -0.05] },
    { jaw: 0.143, chin: 0.062, cheek: 0.163, long: 0.088, hollow: 0.3, eye: [0.047, 0.026, 0.05, 0.081], brow: [0.013, 0.2, 0.047], nose: [0.026, 0.094, 0.031], mouth: [0.045, 0.0215, 0.02] },
    { jaw: 0.12, chin: 0.038, cheek: 0.16, long: 0.09, hollow: 0.6, eye: [0.052, 0.0255, 0.3, 0.079], brow: [0.008, 0.4, 0.051], nose: [0.0175, 0.1, 0.028], mouth: [0.034, 0.021, 0.0] },
    { jaw: 0.131, chin: 0.052, cheek: 0.157, long: 0.094, hollow: 0.65, eye: [0.046, 0.0235, 0.0, 0.078], brow: [0.0105, 0.02, 0.048], nose: [0.023, 0.112, 0.036], mouth: [0.042, 0.0135, -0.06], lines: true },
    { jaw: 0.137, chin: 0.054, cheek: 0.167, long: 0.08, hollow: 0.2, eye: [0.049, 0.031, 0.02, 0.083], brow: [0.0115, 0.06, 0.057], nose: [0.024, 0.08, 0.026], mouth: [0.047, 0.02, 0.14] },
  ],
};
/** Each people bends the six faces its own way: jaw, eye height, eye slant, nose width, nose length, whole width. */
const BEND: Record<string, [number, number, number, number, number, number]> = {
  reichtonian: [1.02, 1, 0.02, 0.95, 1.15, 1], brandari: [1.06, 1.02, -0.02, 1, 0.98, 1.01], sundarian: [1.03, 1.02, 0.04, 1.34, 0.92, 1.01], silvacin: [0.95, 0.96, 0.12, 0.96, 1.06, 0.98],
  lowell: [0.9, 1.06, 0.14, 0.84, 1, 0.95], half_elf: [0.95, 1.03, 0.08, 0.9, 1.02, 0.97], dwarf: [1.14, 0.95, 0, 1.55, 1.15, 1.1], goblin: [0.84, 1.4, 0.2, 1.2, 2.1, 1.02],
};
const EYE = 0.005;
const MOUTH = -0.135;

/** Hair on the skull: strands that run down from the crown. */
const hairMat = (c: number): Material => mat(c, { pattern: (u, v, w) => (noise3(Math.atan2(u, v + 0.02) * 6, w * 3, 1) - 0.5) * 0.5 });
/** Hair in a lock: strands that run along it. */
const lockMat = (c: number): Material => mat(c, { pattern: (u, v) => Math.sin(v * 7 + noise3(u * 9, v * 2, 3) * 5) * 0.13 - 0.03 });
/** Skin gets warmer in the shade, never grey. */
const shade = (skin: number, k: number): number => mix(dim(skin, k), 0xb03a3c, (1 - k) * 0.55);
export const skinRamp = (skin: number): number[] => [mix(shade(skin, 0.36), 0x3a1230, 0.3), shade(skin, 0.56), shade(skin, 0.74), shade(skin, 0.89), skin, mix(skin, 0xfff0d8, 0.2), mix(skin, 0xfff4e2, 0.42)];
const lip = (skin: number, f: boolean): number[] => ramp(mix(skin, f ? 0xb02848 : 0x7a2430, f ? 0.46 : 0.34), 7);

/** How a feeling moves the face. Brows: how much the outer end rises against the inner one, and how high they sit. */
const FEEL: Record<string, { tilt: number; high: number; eye: number; look: number; curve: number; open: number }> = {
  calm: { tilt: 0, high: 0, eye: 1, look: 0, curve: 0, open: 0 },
  sad: { tilt: -0.62, high: 0.006, eye: 0.84, look: 0.005, curve: -1.5, open: 0 },
  tears: { tilt: -0.74, high: 0.008, eye: 0.8, look: 0.006, curve: -1.8, open: 0 },
  angry: { tilt: 0.52, high: -0.011, eye: 0.9, look: 0, curve: -0.9, open: 0.026 },
  afraid: { tilt: -0.5, high: 0.018, eye: 1.28, look: -0.001, curve: -0.8, open: 0.016 },
  warm: { tilt: -0.12, high: 0.006, eye: 0.82, look: 0, curve: 1.5, open: 0 },
  grim: { tilt: 0.24, high: -0.008, eye: 0.78, look: 0, curve: -0.7, open: 0 },
};
const calm = FEEL.calm!;

/** Answers, for a place on the face, which colours belong there. */
function painter(c: Character, face: Face, small: boolean): (x: number, y: number, z: number) => readonly number[] | null {
  const f = c.body === 'f';
  const skin = c.skin;
  const feel = FEEL[c.mood ?? 'calm'] ?? calm;
  const [rx, tall, slant, gap] = face.eye;
  const rz = tall * feel.eye;
  const wet = c.mood === 'tears' || c.mood === 'sad';
  const water = flat(0xbfe4ff);
  const drop = flat(0xf2fbff);
  const red = skinRamp(mix(skin, 0xd84048, 0.3));
  const dark = flat(0x2a0a14);
  const tooth = flat(0xf0e6da);
  const goblin = c.people === 'goblin';
  const white = flat(goblin ? 0xf4e27a : 0xf6eef4);
  const iris = flat(c.eyes);
  const rim = flat(dim(c.eyes, 0.45));
  const black = flat(0x140a1c);
  const lash = flat(mix(0x1a0c18, dim(skin, 0.3), f ? 0 : 0.35));
  const fold = skinRamp(shade(skin, f ? 0.8 : 0.7));
  const bridge = skinRamp(shade(skin, f ? 0.92 : 0.85));
  const cut = skinRamp(shade(skin, 0.9));
  const shine = flat(0xffffff);
  const brow = ramp(mix(c.hairColour, 0x4a2418, 0.42), 7);
  const mouthLine = flat(mix(dim(skin, 0.4), 0x4a0c1c, 0.5));
  const lips = lip(skin, f);
  const scar = ramp(mix(skin, skin > 0x900000 ? 0xc8505a : 0xe8a090, 0.55), 7);
  const ink = c.mark ? ramp(c.markColour, 7) : null;
  const shadow = ramp(mix(skin, mix(c.hairColour, 0x30242c, 0.5), 0.2), 7);
  const blush = skinRamp(mix(skin, 0xe05058, 0.11));
  const freckle = ramp(mix(skin, 0x9a4a2a, 0.42), 7);
  const freckled = looksOf(c).freckles;
  return (x, y, z) => {
    if (y < 0.05) return null;
    const ax = Math.abs(x);
    if (!small) {
      const ex = ax - gap;
      const ez = z - EYE - ex * slant;
      // An almond: flat below, arched above, pointed at both ends
      const u = ex / rx;
      const lid = (1 - Math.abs(u) ** 2.2) * rz;
      if (Math.abs(u) < 1 && ez < lid && ez > -lid * 0.72) {
        const side = x < 0 ? -1 : 1;
        const r = Math.max(rz * 0.98, 0.0165);
        const cx = x - side * gap;
        const cz = z - EYE - rz * 0.12 + feel.look;
        const d = Math.hypot(cx, cz);
        if (ez > lid - 0.0065) return lash;
        // The lower lid fills up
        if (wet && ez < -lid * 0.72 + 0.0075) return water;
        if (Math.hypot(cx + r * 0.4, cz - r * 0.3) < r * 0.3) return shine;
        if (d < r * 0.45) return black;
        if (d < r * 0.84) return iris;
        if (d < r) return rim;
        return white;
      }
      if (Math.abs(u) < 1.12 && ez >= lid && ez < lid + (f ? 0.0085 : 0.005)) return lash;
      if (f && u > 0.8 && u < 1.42 && Math.abs(ez - (u - 0.8) * 0.016) < 0.0055) return lash;
      // The crease above the eye and the shadow below it
      if (Math.abs(u) < 1.05 && ez > lid + 0.008 && ez < lid + 0.0135 && !f) return fold;
      if (!f && Math.abs(u) < 0.8 && ez < -lid * 0.72 && ez > -lid * 0.72 - 0.0055) return fold;
      if (c.mood === 'tears') {
        // One tear, on the side that faces us. It leaves a wet line behind.
        const run = c.tear ?? 0.6;
        const tx = gap - 0.004 + Math.sin(z * 60) * 0.0025;
        const from = EYE - tall * 0.62;
        const to = from - 0.02 - run * 0.105;
        if (Math.abs(x - tx) < 0.0085 && z < to + 0.016 && z > to - 0.004) return Math.abs(x - tx + 0.003) < 0.004 && z > to + 0.004 ? drop : water;
        if (Math.abs(x - tx) < 0.0042 && z < from && z > to) return water;
      }
      if (wet && Math.abs(u) < 1.1 && ez < -lid * 0.72 && ez > -lid * 0.72 - 0.011) return red;
      const bz = z - EYE - face.brow[2] - feel.high - ex * (face.brow[1] * 0.55 + feel.tilt);
      const taper = 1 - Math.max(0, ex / (rx * 1.6)) * 0.75;
      if (ex > -rx * 1.15 && ex < rx * 1.45 && Math.abs(bz) < face.brow[0] * taper) return brow;
      if (scarred(c.scars, x / 0.2, z / 0.24)) return scar;
      const [mw, mf, bend] = face.mouth;
      const curve = bend + feel.curve;
      const mz = z - MOUTH - curve * ax * ax * 4 + (feel.curve < 0 ? feel.curve * 0.004 : 0);
      if (feel.open && ax < mw * 0.72) {
        // A mouth that shouts
        const o = Math.sqrt(1 - (ax / (mw * 0.72)) ** 2) * feel.open;
        if (mz < 0.004 && mz > -o * 1.5) return mz > -0.005 ? tooth : dark;
        if (mz <= -o * 1.5 && mz > -o * 1.5 - 0.009) return lips;
      }
      if (ax < mw) {
        const edge = Math.sqrt(1 - (ax / mw) ** 2);
        if (Math.abs(mz) < 0.0042) return mouthLine;
        if (mz > 0 && mz < mf * 0.72 * edge * (1 - 0.3 * Math.max(0, 1 - ax / 0.012))) return lips;
        if (mz <= 0 && mz > -mf * 1.1 * edge) return lips;
      }
      if (ax < mw * 0.5 && mz < -mf * 1.7 && mz > -mf * 1.7 - 0.006) return fold;
      // The shadow side of the nose and the cut of the cheek
      const nz = 0.03 - face.nose[1];
      if (ax < face.nose[0] * (f ? 0.8 : 0.95) && z < nz - 0.004 && z > nz - (f ? 0.0095 : 0.0125)) return fold;
      // The bridge: a soft line down each side, wider toward the tip
      if (z < (f ? nz + 0.045 : 0.024) && z > nz + 0.004) {
        const k = (0.024 - z) / (0.024 - nz);
        if (Math.abs(ax - 0.013 - (face.nose[0] - 0.011) * k * k) < 0.0052) return bridge;
      }
      if (!f && face.hollow > 0.6 && Math.abs(z + 0.079 - (ax - 0.115) * 0.62) < 0.0065 && ax > 0.088 && ax < 0.142) return cut;
      if (face.lines) {
        if (Math.abs(ax - 0.046 - (nz + 0.012 - z) * 0.4) < (f ? 0.0035 : 0.005) && z < nz + (f ? 0 : 0.01) && z > MOUTH + (f ? 0.012 : -0.004)) return fold;
        if (!f && ax < 0.075 && Math.abs(z - 0.118 - ax * 0.08) < 0.0045) return fold;
        if (Math.abs(ex) < rx * 0.9 && Math.abs(ez + rz + 0.0165) < 0.0045) return fold;
      }
    }
    if (ink && marked(c.mark, x / 0.19, z / 0.215)) return ink;
    if (small) return null;
    if (f && Math.hypot(ax - 0.104, (z + 0.058) * 1.7) < 0.034 && c.people !== 'goblin') return blush;
    if (face.stubble && !f && (c.features.beard ?? 0) === 0 && (z < -0.118 - (ax - 0.1) * 0.2 || (z < -0.1 && ax < 0.05))) return shadow;
    if (freckled && z < -0.012 && z > -0.1 && ax < 0.17 && hash2(Math.floor(x * 95), Math.floor(z * 95), 7) > 0.8) return freckle;
    return null;
  };
}

/** Builds the head, hair and everything that grows out of it. */
export function head(c: Character, h: HeadSpot): Shape[] {
  if (c.people === 'dragonborn') return dragon(c, h);
  if (c.people === 'aarakocra') return bird(c, h);
  if (c.people === 'minotaur') return bull(c, h);
  return folk(c, h);
}

class Clay {
  readonly s: Shape[] = [];
  constructor(readonly h: HeadSpot) {}
  egg(c: V3, r: V3, m: Material, part: number): void {
    const { k } = this.h;
    this.s.push({ k: 'egg', c: this.h.on(c), r: [r[0] * k, r[1] * k, r[2] * k], axes: this.h.axes, m, part });
  }
  tube(a: V3, b: V3, ra: number, rb: number, m: Material, part: number): void {
    this.s.push({ k: 'tube', a: this.h.on(a), b: this.h.on(b), ra: ra * this.h.k, rb: rb * this.h.k, m, part });
  }
  /** A tube through several places, getting thinner. */
  chain(points: readonly V3[], ra: number, rb: number, m: Material, part: number): void {
    const n = points.length - 1;
    for (let i = 0; i < n; i++) this.tube(points[i]!, points[i + 1]!, ra + ((rb - ra) * i) / n, ra + ((rb - ra) * (i + 1)) / n, m, part);
  }
  dab(c: V3, r: number, m: Material): void {
    this.s.push({ k: 'dab', c: this.h.on(c), r: r * this.h.k, m });
  }
  /** Skin whose paint knows where on the face it is. */
  skin(base: Material, at: V3, paint: ReturnType<typeof painter>): Material {
    const { k } = this.h;
    return { ...base, paint: (u, v, w) => paint(u / k + at[0], v / k + at[1], w / k + at[2]) };
  }
}

const LOW = -0.27;
const CELLS = 160;
const CELL = 0.54 / CELLS;
/** A list of heights and values, in straight lines between them. `soften` rounds the corners a little. */
function profile(list: readonly (readonly [number, number])[], soften = 0): Float32Array {
  let out = Float32Array.from({ length: CELLS + 1 }, (_, n) => {
    const z = LOW + n * CELL;
    if (z <= list[0]![0]) return list[0]![1];
    const i = list.findIndex((p) => p[0] >= z);
    if (i < 0) return list.at(-1)![1];
    const [z0, v0] = list[i - 1]!;
    const [z1, v1] = list[i]!;
    return v0 + ((v1 - v0) * (z - z0)) / (z1 - z0);
  });
  for (let k = 0; k < soften; k++) out = out.map((v, i, a) => (i < 2 || i > CELLS - 2 || v === 0 ? v : (a[i - 2]! + a[i - 1]! * 2 + v * 3 + a[i + 1]! * 2 + a[i + 2]!) / 9));
  return out;
}
const read = (p: Float32Array, z: number): number => {
  const n = (z - LOW) / CELL;
  if (n <= 0) return p[0]!;
  if (n >= CELLS) return p[CELLS]!;
  const i = n | 0;
  return p[i]! + (p[i + 1]! - p[i]!) * (n - i);
};
const bump = (x: number, z: number, x0: number, z0: number, rx: number, rz: number): number => {
  const d = ((x - x0) / rx) ** 2 + ((z - z0) / rz) ** 2;
  return d >= 1 ? 0 : (1 - d) ** 2;
};

/** The skull and face in one piece: jaw line, cheekbones, brow, eye sockets, nose and lips. */
function skull(face: Face, f: boolean, wide: number): { f: (x: number, y: number, z: number) => number; r: V3; bottom: number } {
  const bottom = MOUTH - face.long;
  // Half widths, front and back at each height. A woman's cheek runs down to the chin in one clean line; a man's
  // jaw has a corner.
  const top = [[0.03, 0.172], [0.1, 0.182], [0.165, 0.172], [0.215, 0.128], [0.243, 0.07], [0.256, 0.0]];
  const low = f
    ? [[bottom - 0.012, 0.0], [bottom, face.chin * 0.72], [bottom + 0.014, face.chin], [bottom + 0.05, face.chin + (face.jaw - face.chin) * 0.6], [MOUTH + 0.012, face.jaw * 0.96], [MOUTH + 0.05, face.jaw + (face.cheek - face.jaw) * 0.55], [-0.05, face.cheek * 0.985], [-0.012, face.cheek * 1.01]]
    : [[bottom - 0.012, 0.0], [bottom, face.chin * 0.8], [bottom + 0.022, face.chin], [MOUTH + 0.004, face.jaw * 0.955], [MOUTH + 0.04, face.jaw], [-0.042, face.cheek], [-0.012, face.cheek * 1.005]];
  const W = profile([...low, ...top].map(([z, v]) => [z!, v! * wide] as const), f ? 5 : 2);
  const F = profile(f
    ? [[bottom - 0.012, 0.08], [bottom, 0.14], [bottom + 0.024, 0.157], [MOUTH - 0.028, 0.151], [MOUTH, 0.158], [-0.09, 0.158], [-0.03, 0.161], [0.03, 0.166], [0.052, 0.174], [0.12, 0.176], [0.18, 0.15], [0.225, 0.095], [0.256, 0.0]]
    : [[bottom - 0.012, 0.09], [bottom, 0.158], [bottom + 0.026, 0.174], [MOUTH - 0.028, 0.16], [MOUTH, 0.17], [-0.09, 0.166], [-0.03, 0.165], [0.03, 0.166], [0.052, 0.18], [0.12, 0.178], [0.18, 0.15], [0.225, 0.095], [0.256, 0.0]], f ? 4 : 1);
  const B = profile([[bottom, 0.0], [MOUTH - 0.04, 0.03], [MOUTH, 0.06], [-0.08, 0.13], [-0.02, 0.19], [0.06, 0.212], [0.14, 0.2], [0.2, 0.14], [0.256, 0.0]]);
  const [nw, nl, no] = face.nose;
  const tipZ = 0.03 - nl;
  const gap = face.eye[3];
  const relief = (x: number, z: number): number => {
    const ax = Math.abs(x);
    let d = (f ? -0.012 : -0.02) * bump(ax, z, gap, EYE + 0.004, 0.062, 0.038);
    // Brow bone and cheekbone, with the hollow under it
    d += (f ? 0.006 : 0.012) * bump(ax, z, gap * 0.92, 0.056, 0.085, 0.024);
    if (f) d += 0.007 * bump(ax, z, 0.1, -0.04, 0.075, 0.06);
    else {
      const slope = z + 0.046 + (ax - 0.115) * -0.32;
      if (ax > 0.05 && ax < 0.185) d += 0.008 * Math.max(0, 1 - Math.abs(slope) / 0.03) ** 1.5 * Math.min(1, (ax - 0.05) / 0.04);
    }
    d -= (f ? 0.0025 : 0.006) * face.hollow * bump(ax, z, 0.108, -0.112, 0.055, 0.056);
    // Nose: a straight ridge with sides, cut off sharply underneath
    if (z < 0.05 && z > tipZ - 0.012) {
      const k = Math.min(1, (0.05 - z) / (0.05 - tipZ));
      const under = z < tipZ ? Math.max(0, 1 - (tipZ - z) / 0.012) : 1;
      const half = 0.013 + (nw - 0.013) * k ** 2.2;
      d += (0.012 + no * k) * Math.max(0, 1 - ax / (half * 1.25)) ** 0.8 * under;
    }
    // Lips and the dip below them
    d += 0.009 * bump(ax, z, 0, MOUTH, face.mouth[0] * 1.15, 0.026) - 0.006 * bump(ax, z, 0, MOUTH - 0.036, 0.05, 0.016);
    return d;
  };
  return {
    bottom,
    r: [0.2 * wide, 0.29, 0.27],
    f: (x, y, z) => {
      if (z > 0.255 || z < bottom - 0.011) return 0.2;
      const w = read(W, z);
      if (w <= 0.001) return 0.2;
      const u = Math.abs(x) / w;
      if (u > 1.05) return u - 1;
      if (y <= 0) {
        const deep = read(B, z);
        return deep <= 0.001 ? 0.2 : u * u + (y / deep) ** 2 - 1;
      }
      let deep = read(F, z);
      if (deep <= 0.001 || y > deep + 0.085) return 0.2;
      deep += relief(x, z) * Math.max(0, 1 - u) ** 0.25;
      // A little squarer than an egg, so the planes of the face show
      return u ** 2.35 + (y / deep) ** 2.35 - 1;
    },
  };
}

const SCALP_W = profile([[-0.2, 0.12], [-0.1, 0.15], [0, 0.174], [0.1, 0.183], [0.165, 0.174], [0.215, 0.132], [0.243, 0.076], [0.258, 0.0]]);
const SCALP_F = profile([[0, 0.168], [0.1, 0.18], [0.14, 0.174], [0.18, 0.152], [0.225, 0.1], [0.258, 0.0]]);
const SCALP_B = profile([[-0.16, 0.12], [-0.08, 0.165], [-0.02, 0.196], [0.06, 0.216], [0.14, 0.204], [0.2, 0.144], [0.258, 0.0]]);
/** Hair lying on the skull. `thick` in metres, `brow` is how high the hairline sits and `nape` how low the back reaches. */
function scalp(wide: number, thick: number, brow: number, nape: number, side = -0.01): (x: number, y: number, z: number) => number {
  return (x, y, z) => {
    // The hairline: high over the brow, down in front of the ear, low at the back
    const edge = y > 0.125 ? brow : y > 0.045 ? side + (brow - side) * ((y - 0.045) / 0.08) ** 0.7 : y > -0.03 ? side : nape + (side - nape) * Math.max(0, (y + 0.09) / 0.06);
    if (z < edge) return 0.2;
    const zz = z - thick * Math.max(0, (z - 0.05) / 0.2);
    const w = read(SCALP_W, zz) * wide;
    const d = read(y > 0 ? SCALP_F : SCALP_B, zz);
    if (w < 0.004 || d < 0.004) return 0.2;
    return (Math.abs(x) / (w + thick)) ** 2.15 + (Math.abs(y) / (d + thick)) ** 2.15 - 1;
  };
}

function folk(c: Character, h: HeadSpot): Shape[] {
  const q = new Clay(h);
  const f = c.body === 'f';
  const [bj, be, bs, bn, bl, wide] = BEND[c.people] ?? [1, 1, 0, 1, 1, 1];
  const raw = FACES[f ? 'f' : 'm'][c.face]!;
  const goblin = c.people === 'goblin';
  const face: Face = { ...raw, jaw: raw.jaw * bj, chin: raw.chin * (goblin ? 0.7 : bj), long: raw.long * (c.people === 'dwarf' ? 0.92 : goblin ? 1.12 : 1), eye: [raw.eye[0], raw.eye[1] * be, raw.eye[2] + bs, raw.eye[3] * (wide > 1.05 ? 1.04 : 1)], nose: [raw.nose[0] * bn, raw.nose[1] * (goblin ? 1.05 : 1), raw.nose[2] * bl] };
  const base: Material = { ramp: skinRamp(c.skin), soft: h.fine ? (f ? 0.42 : 0.2) : 0.12 };
  const shape = skull(face, f, wide);
  q.s.push({ k: 'form', c: h.on([0, 0, 0]), r: shape.r, f: shape.f, size: h.k, axes: h.axes, m: { ...base, paint: painter(c, face, !h.fine) }, part: 50 });
  if (h.fine) {
    const [nw, nl] = face.nose;
    for (const x of [-1, 1]) q.egg([x * nw * 0.72, 0.176 + face.nose[2] * 0.35, 0.035 - nl], [nw * 0.42, nw * 0.62, nw * 0.4], base, 50);
  } else {
    const eye = mat(0x1a1030, {}, 3);
    for (const x of [-1, 1]) q.dab([x * raw.eye[3] * 1.06, 0.19, EYE], 0.034, eye);
    if ((c.features.beard ?? 0) === 0 || f) q.dab([0, 0.18, MOUTH], 0.026, { ramp: flat(mix(dim(c.skin, 0.6), 0x7a1f28, 0.5)) });
  }
  ears(c, q, base);
  const helm = dressOf(c).helm;
  if (helm === 'legion' || helm === 'officer' || helm === 'azure') helmet(q, helm, wide);
  else if (helm) scarf(c, q, helm);
  else hair(c, q);
  if (!f || c.people === 'dwarf') beard(c, q);
  if (goblin) for (const x of [-1, 1]) q.tube([x * 0.03, 0.175, MOUTH - 0.012], [x * 0.034, 0.19, MOUTH + 0.03], 0.011, 0.004, mat(0xf4ecd0), 54);
  return q.s;
}

/** Steel on the head: the brimmed helmet of the legions, or the winged one of the Azure Guard. */
function helmet(q: Clay, kind: 'legion' | 'officer' | 'azure', wide: number): void {
  const azure = kind === 'azure';
  const steel = mat(azure ? 0xc4d0ea : 0xb4bccf, { shine: 0.9 });
  const gold = mat(azure ? 0xe8eefc : 0xe8b04a, { shine: 0.8 });
  const { h } = q;
  // The bowl sits low on the brow and covers the back of the head
  q.s.push({ k: 'form', c: h.on([0, 0, 0]), r: [0.26, 0.28, 0.3], f: scalp(wide, 0.03, 0.082, -0.11, -0.005), size: h.k, axes: h.axes, m: { ...steel, paint: (x, y, z) => (z < 0.106 && y > 0.05 ? gold.ramp : azure && Math.abs(x) < 0.02 ? gold.ramp : null) }, part: 51 });
  for (const x of [-1, 1]) {
    // Cheek guards
    q.tube([x * 0.178 * wide, 0.075, 0.03], [x * 0.128 * wide, 0.15, -0.135], 0.042, 0.03, steel, 61);
    q.tube([x * 0.17 * wide, 0.05, 0.02], [x * 0.14 * wide, 0.1, -0.12], 0.045, 0.03, steel, 61);
    if (azure) q.tube([x * 0.19, 0.0, 0.08], [x * 0.25, -0.14, 0.25], 0.045, 0.008, gold, 62);
  }
  if (azure) {
    // A ridge like the crest of a wave, and a guard for the nose
    q.chain([[0, 0.17, 0.12], [0, 0.12, 0.27], [0, -0.04, 0.335], [0, -0.2, 0.25]], 0.03, 0.028, gold, 63);
    q.tube([0, 0.2, 0.12], [0, 0.215, -0.03], 0.02, 0.014, gold, 63);
    return;
  }
  // A brim in front, a flared guard over the neck
  q.tube([-0.13 * wide, 0.19, 0.09], [0.13 * wide, 0.19, 0.09], 0.026, 0.026, gold, 63);
  q.egg([0, -0.17, -0.1], [0.19 * wide, 0.09, 0.026], steel, 61);
  if (kind === 'legion') {
    q.tube([0, -0.01, 0.28], [0, -0.01, 0.35], 0.022, 0.008, gold, 63);
    return;
  }
  // An officer's brush runs from ear to ear
  for (let i = 0; i < 9; i++) {
    const a = ((i - 4) / 4) * 1.15;
    q.tube([Math.sin(a) * 0.2, -0.02, 0.06 + Math.cos(a) * 0.2], [Math.sin(a) * 0.38, -0.03, 0.06 + Math.cos(a) * 0.4], 0.034, 0.042, mat(0xb02238, { pattern: (_u, v) => Math.sin(v * 9) * 0.2 }), 64 + (i % 2));
  }
}
/** A headscarf, or a hood pulled up. */
function scarf(c: Character, q: Clay, kind: string): void {
  const { h } = q;
  const colour = parseInt(dressOf(c).shawl ?? dressOf(c).wear?.second ?? '6a4a3a', 16);
  const m = mat(colour, { pattern: (u, v, w) => Math.sin(Math.atan2(u, v) * 7 + w * 9) * 0.1 });
  const wide = BEND[c.people]?.[5] ?? 1;
  q.s.push({ k: 'form', c: h.on([0, 0, 0]), r: [0.27, 0.29, 0.32], f: scalp(wide, kind === 'hood' ? 0.05 : 0.022, 0.115, -0.15, -0.14), size: h.k, axes: h.axes, m, part: 51 });
  for (const x of [-1, 1]) q.tube([x * 0.18, 0.05, 0.02], [x * 0.09, 0.12, -0.2], 0.045, 0.05, m, 51);
  // A little hair at the brow
  if (kind === 'scarf') q.egg([0, 0.13, 0.125], [0.11, 0.05, 0.03], hairMat(c.hairColour), 50);
}

function ears(c: Character, q: Clay, skin: Material): void {
  const kind = c.features.ears ?? 0;
  const inner = mat(mix(c.skin, 0x8a2a38, 0.35));
  for (const x of [-1, 1]) {
    if (c.people === 'goblin') {
      // Small, wide, long and drooping
      const [len, up, fat] = ([[0.2, 0.08, 0.075], [0.3, 0.05, 0.095], [0.4, 0.14, 0.085], [0.34, -0.12, 0.09]] as const)[kind]!;
      const tip: V3 = [x * (0.17 + len), -0.06, up];
      q.tube([x * 0.17, -0.01, -0.01], [x * (0.17 + len * 0.4), -0.03, up * 0.45 + 0.02], fat, fat * 0.85, skin, 55);
      q.tube([x * (0.17 + len * 0.4), -0.03, up * 0.45 + 0.02], tip, fat * 0.85, 0.012, skin, 55);
      q.tube([x * 0.2, 0.05, 0.0], [x * (0.17 + len * 0.7), 0.012, up * 0.7 + 0.01], 0.034, 0.012, inner, 56);
      continue;
    }
    q.egg([x * 0.182, -0.012, -0.012], [0.024, 0.04, 0.052], skin, 55);
    if (c.people !== 'lowell' && c.people !== 'half_elf') continue;
    const long = c.people === 'lowell' ? 1 : 0.68;
    if (kind === 4) {
      // Wood elves: hardly longer than a human ear, with a soft tip
      q.tube([x * 0.178, -0.006, 0.014], [x * 0.238, -0.03, 0.078], 0.044, 0.02, skin, 55);
      q.tube([x * 0.198, 0.028, 0.012], [x * 0.228, -0.006, 0.058], 0.016, 0.009, inner, 56);
      continue;
    }
    const [out, up, back] = ([[0.09, 0.13, -0.06], [0.17, 0.07, -0.08], [0.05, 0.2, -0.05], [0.19, -0.01, -0.05]] as const)[kind]!;
    q.tube([x * 0.178, -0.006, 0.012], [x * (0.182 + out * long * 0.55), back * 0.5, 0.02 + up * long * 0.5], 0.042, 0.032, skin, 55);
    q.tube([x * (0.182 + out * long * 0.55), back * 0.5, 0.02 + up * long * 0.5], [x * (0.182 + out * long), back, 0.02 + up * long], 0.032, 0.006, skin, 55);
    q.tube([x * 0.192, 0.028, 0.004], [x * (0.187 + out * long * 0.6), back * 0.5 + 0.024, 0.02 + up * long * 0.6], 0.016, 0.006, inner, 56);
  }
}

type Lock = readonly [number, number, number, number, number, number, number, number];
/** Hair at the brow, lock by lock: from where, to where, and how thick. */
/** How high combed hair stands over the brow. */
const COMB = 0.05;
// Parted in the middle and falling to both sides
const PART: Lock[] = [[-0.012, 0.13, 0.235, -0.19, 0.115, 0.03, 0.05, 0.036], [0.012, 0.13, 0.235, 0.19, 0.115, 0.03, 0.05, 0.036], [-0.01, 0.06, 0.262, -0.2, 0.05, 0.08, 0.055, 0.045], [0.01, 0.06, 0.262, 0.2, 0.05, 0.08, 0.055, 0.045]];
// Uneven points over the forehead
const MESSY: Lock[] = [[-0.1, 0.06, 0.25, -0.18, 0.14, 0.06, 0.05, 0.014], [-0.06, 0.08, 0.255, -0.1, 0.2, 0.085, 0.052, 0.012], [-0.01, 0.08, 0.26, -0.03, 0.215, 0.115, 0.05, 0.012], [0.05, 0.08, 0.255, 0.055, 0.21, 0.08, 0.052, 0.012], [0.09, 0.07, 0.25, 0.13, 0.185, 0.1, 0.05, 0.012], [0.12, 0.05, 0.24, 0.19, 0.12, 0.05, 0.048, 0.014]];
// Cut straight above the eyes
const BLUNT: Lock[] = [-0.16, -0.11, -0.055, 0, 0.055, 0.11, 0.16].map((x): Lock => [x * 0.55, 0.06, 0.262 - Math.abs(x) * 0.2, x, 0.205 - Math.abs(x) * 0.42, 0.088, 0.045, 0.034]);
// All of it thrown to one side
const OVER: Lock[] = [[-0.05, 0.09, 0.255, 0.02, 0.2, 0.13, 0.055, 0.035], [-0.03, 0.05, 0.27, 0.1, 0.19, 0.1, 0.06, 0.035], [0.02, 0.02, 0.275, 0.17, 0.14, 0.07, 0.06, 0.04], [0.04, -0.03, 0.275, 0.21, 0.06, 0.05, 0.062, 0.05]];

function hair(c: Character, q: Clay): void {
  const m = hairMat(c.hairColour);
  const lock = lockMat(c.hairColour);
  const { h } = q;
  const tie = mat(0xf0bd4e, { shine: 0.6 });
  const sway = h.sway;
  /** The cap that covers the skull. `line` moves the hairline up. */
  const wide = BEND[c.people]?.[5] ?? 1;
  const shell = (thick: number, brow: number, nape: number, stuff: Material, part: number, side?: number): void => {
    q.s.push({ k: 'form', c: h.on([0, 0, 0]), r: [0.24, 0.26, 0.29], f: scalp(wide, thick, brow, nape, side), size: h.k, axes: h.axes, m: stuff, part });
  };
  /** Hair combed back in one sculpted wave, with grooves where the comb went. `high` is how far it stands up. */
  const comb = (high: number, brow: number): void => {
    const under = scalp(wide, 0, brow, -0.13);
    const ease = (v: number): number => {
      const k = Math.max(0, Math.min(1, v));
      return k * k * (3 - 2 * k);
    };
    const f = (x: number, y: number, z: number): number => {
      if (z < -0.13) return 0.2;
      const lift = ease((z - 0.09) / 0.1) * (0.35 + 0.65 * ease((y + 0.14) / 0.24));
      // The grooves fan out from the brow to the back of the head
      const fan = x * (1 + Math.max(0, -y) * 1.1) + (z < 0.12 ? (0.12 - z) * Math.sign(x) * 0.5 : 0);
      const groove = Math.abs(Math.sin(fan * 62 + 0.6)) ** 0.7;
      const t2 = 0.006 + high * lift + 0.013 * groove * (0.4 + 0.6 * lift);
      const zz = z - t2 * Math.max(0, (z - 0.05) / 0.2);
      // Below the hairline nothing grows, and above it the wave leans a little over the brow
      if (zz < 0.24 && under(x, Math.max(-0.2, y - 0.03 * lift), Math.max(z, -0.13)) === 0.2 && z < brow) return 0.2;
      const w = read(SCALP_W, zz) * wide;
      const d = read(y > 0 ? SCALP_F : SCALP_B, zz);
      if (w < 0.004 || d < 0.004) return 0.2;
      return (Math.abs(x) / (w + t2 * 0.75)) ** 2.15 + (Math.abs(y) / (d + t2)) ** 2.15 - 1;
    };
    q.s.push({ k: 'form', c: h.on([0, 0, 0]), r: [0.25, 0.27, 0.34], f, size: h.k, axes: h.axes, m, part: 51 });
  };
  const cap = (grow = 1, line = 0): void => shell(0.004 + (grow - 0.98) * 0.24, 0.128 + line, -0.13, m, 51);
  /** Locks along the brow. */
  const fringe = (list: readonly Lock[]): void => {
    list.forEach(([x0, y0, z0, x1, y1, z1, ra, rb], i) => {
      const mid: V3 = [(x0 + x1) / 2, (y0 + y1) / 2 + 0.03, (z0 + z1) / 2 + 0.022];
      q.tube([x0, y0, z0], mid, ra, (ra + rb) / 2, lock, 51 + (i % 2) * 20);
      q.tube(mid, [x1, y1, z1], (ra + rb) / 2, rb, lock, 51 + (i % 2) * 20);
    });
  };
  const sides = (low: number, r = 0.05): void => {
    for (const x of [-1, 1]) q.tube([x * 0.168, 0.05, 0.09], [x * 0.17, 0.03, low], r * 0.8, r * 0.6, lock, 51);
  };
  /** Hair that falls to a place on the back or chest. */
  const fall = (from: V3, mid: V3, end: V3, ra: number, rb: number, part = 51): void => {
    const a = h.on(from);
    const b = h.on(mid);
    const e = h.at([end[0], end[1] - sway * 0.6, end[2]]);
    q.s.push({ k: 'tube', a, b, ra: ra * h.k, rb: ra * h.k * 0.95, m: lock, part }, { k: 'tube', a: b, b: e, ra: ra * h.k * 0.95, rb: rb * h.k, m: lock, part });
  };
  const braid = (from: V3, end: V3, r: number, n = 7): void => {
    const a = h.on(from);
    const b = h.at([end[0], end[1] - sway * 0.4, end[2]]);
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const bow = Math.sin(k * Math.PI) * 0.05;
      const p: V3 = [a[0] + (b[0] - a[0]) * k + (i % 2 ? 0.012 : -0.012), a[1] + (b[1] - a[1]) * k + bow, a[2] + (b[2] - a[2]) * k];
      q.s.push({ k: 'egg', c: p, r: [r * (1 - k * 0.35), r * (1 - k * 0.35), r * 0.95], m, part: 57 + (i % 2) });
    }
    q.s.push({ k: 'egg', c: [b[0], b[1], b[2] - 0.01], r: [r * 0.8, r * 0.8, r * 0.5], m: tie, part: 59 });
    q.s.push({ k: 'tube', a: b, b: [b[0], b[1], b[2] - 0.07], ra: r * 0.6, rb: r * 0.2, m: lock, part: 57 });
  };
  if (c.body === 'm') {
    switch (c.hair) {
      case 0: // Cropped short
        cap(0.99, 0.012);
        return;
      case 1: // Swept back
        cap(1.02, 0.02);
        comb(COMB, 0.142);
        sides(-0.0, 0.03);
        return;
      case 2: // Wild and uncombed
        cap(1.06, 0.01);
        fringe(MESSY);
        for (let i = 0; i < 9; i++) {
          const a = i * 0.7 + 0.3;
          q.tube([Math.sin(a) * 0.17, -0.06 - Math.cos(a) * 0.12, 0.1 + (i % 3) * 0.05], [Math.sin(a) * 0.29, -0.09 - Math.cos(a) * 0.22, 0.06 + (i % 3) * 0.09], 0.06, 0.012, lock, 51);
        }
        sides(-0.05, 0.04);
        return;
      case 3: // Long and loose
        cap(1.03, 0.015);
        fringe(PART);
        fall([0, -0.12, 0.05], [0, -0.17, -0.12], [0, -0.23, 0.0], 0.17, 0.1);
        for (const x of [-1, 1]) fall([x * 0.19, 0.03, 0.08], [x * 0.215, 0.0, -0.1], [x * 0.17, 0.09, 0.1], 0.055, 0.035);
        return;
      case 4: { // Shaved sides, knot on top
        const shaved = mat(mix(c.skin, c.hairColour, 0.5));
        shell(0.003, 0.135, -0.12, shaved, 50);
        q.egg([0, -0.03, 0.115], [0.115, 0.205, 0.165], m, 51);
        q.egg([0, -0.17, 0.25], [0.075, 0.075, 0.07], m, 52);
        q.tube([0, -0.12, 0.215], [0, -0.14, 0.235], 0.05, 0.05, tie, 53);
        return;
      }
      case 5: { // Crest from brow to neck
        const shaved = mat(mix(c.skin, c.hairColour, 0.35));
        shell(0.003, 0.135, -0.12, shaved, 50);
        for (let i = 0; i < 9; i++) {
          const a = -0.75 + i * 0.32;
          const y = -Math.sin(a) * 0.2 - 0.03;
          const z = 0.05 + Math.cos(a) * 0.2;
          q.tube([0, y, z], [0, y * 1.55 + 0.01, 0.05 + (z - 0.05) * 1.62], 0.042, 0.016, lock, 51);
        }
        return;
      }
      case 6: // Half tied, a braid at each temple
        cap(1.02, 0.02);
        comb(COMB, 0.142);
        fall([0, -0.17, 0.06], [0, -0.215, -0.1], [0, -0.23, 0.06], 0.1, 0.055);
        q.tube([0, -0.19, 0.03], [0, -0.21, -0.02], 0.085, 0.085, tie, 53);
        for (const x of [-1, 1]) braid([x * 0.2, 0.06, 0.04], [x * 0.15, 0.17, 0.12], 0.03, 6);
        return;
      default: // Bald
        return;
    }
  }
  switch (c.hair) {
    case 0: // Long and loose
      cap(1.04, 0.012);
      fringe(PART);
      fall([0, -0.12, 0.06], [0, -0.17, -0.12], [0, -0.23, -0.2], 0.175, 0.1);
      for (const x of [-1, 1]) {
        fall([x * 0.185, 0.03, 0.08], [x * 0.2, 0.0, -0.12], [x * 0.14, 0.1, 0.02], 0.05, 0.022);
        fall([x * 0.17, -0.06, 0.06], [x * 0.2, -0.07, -0.12], [x * 0.17, -0.1, -0.08], 0.07, 0.04);
      }
      return;
    case 1: // One thick braid over the shoulder
      cap(1.04, 0.012);
      comb(COMB, 0.142);
      sides(-0.06, 0.045);
      q.tube([0, -0.19, 0.02], [0.13, -0.13, -0.14], 0.11, 0.075, lock, 51);
      braid([0.15, -0.08, -0.17], [0.15, 0.2, -0.16], 0.055, 8);
      return;
    case 2: // Knot at the back
      cap(1.03, 0.015);
      fringe(PART);
      q.egg([0, -0.24, 0.12], [0.11, 0.1, 0.105], m, 52);
      q.tube([0, -0.19, 0.1], [0, -0.205, 0.105], 0.085, 0.085, tie, 53);
      for (const x of [-1, 1]) q.tube([x * 0.19, 0.09, 0.08], [x * 0.2, 0.09, -0.12], 0.026, 0.01, lock, 51);
      return;
    case 3: // Cut at the jaw
      cap(1.07, 0.0);
      fringe(BLUNT);
      for (const x of [-1, 1]) {
        q.tube([x * 0.2, 0.03, 0.06], [x * 0.205, 0.05, -0.15], 0.07, 0.05, lock, 51);
        q.tube([x * 0.14, -0.14, 0.04], [x * 0.14, -0.13, -0.15], 0.11, 0.085, lock, 51);
      }
      return;
    case 4: // High tail
      cap(1.02, 0.02);
      comb(COMB, 0.142);
      q.tube([0, -0.14, 0.24], [0, -0.18, 0.27], 0.06, 0.06, tie, 53);
      q.tube([0, -0.18, 0.27], [0, -0.3, 0.24], 0.07, 0.095, lock, 52);
      fall([0, -0.3, 0.24], [0, -0.36, 0.0], [0, -0.33, -0.12], 0.095, 0.03, 52);
      for (const x of [-1, 1]) q.tube([x * 0.19, 0.08, 0.08], [x * 0.2, 0.08, -0.1], 0.024, 0.01, lock, 51);
      return;
    case 5: { // Shaved on one side, swept over to the other
      const shaved = mat(mix(c.skin, c.hairColour, 0.45));
      shell(0.003, 0.135, -0.12, shaved, 50);
      q.egg([0.04, -0.035, 0.09], [0.175, 0.205, 0.19], m, 51);
      fringe(OVER);
      fall([0.17, 0.02, 0.08], [0.23, 0.04, -0.1], [0.19, 0.12, 0.08], 0.09, 0.05);
      fall([0.09, -0.14, 0.05], [0.12, -0.17, -0.12], [0.1, -0.21, 0.04], 0.12, 0.07);
      return;
    }
    case 6: // Two braids
      cap(1.03, 0.012);
      fringe(PART);
      for (const x of [-1, 1]) {
        q.egg([x * 0.2, -0.03, -0.04], [0.062, 0.075, 0.08], m, 51);
        braid([x * 0.21, 0.0, -0.09], [x * 0.2, 0.17, -0.12], 0.05, 8);
      }
      return;
    default: // Short and choppy
      cap(1.04, 0.012);
      fringe(MESSY);
      sides(-0.05, 0.045);
      q.egg([0, -0.17, -0.03], [0.14, 0.08, 0.12], m, 51);
  }
}

function beard(c: Character, q: Clay): void {
  const n = c.features.beard ?? 0;
  if (!n) return;
  const m = lockMat(mix(c.hairColour, 0x2a1810, 0.12));
  const { h } = q;
  const dwarf = c.people === 'dwarf';
  const bead = mat(dwarf ? (c.features.beads ?? 0xf0bd4e) : 0xf0bd4e, { shine: 0.8 });
  const moustache = (w: number, drop: number, r = 0.026): void => {
    for (const x of [-1, 1]) q.tube([x * 0.01, 0.186, MOUTH + 0.028], [x * w * 0.85, 0.15, MOUTH + 0.026 - drop], r * 0.8, r * 0.34, m, 60);
  };
  const f = FACES[c.body][c.face]!;
  const [bj, , , , , bw] = BEND[c.people] ?? [1, 1, 0, 1, 1, 1];
  const side = f.jaw * bj * bw;
  const chin = MOUTH - f.long * (dwarf ? 0.92 : 1);
  const jaw = (r: number, low = 0): void => {
    // Follows the jaw bone from the ear to the chin, and leaves the cheeks free
    for (const x of [-1, 1]) q.chain([[x * (0.172 * bw - r * 0.35), 0.03, -0.004], [x * (side - r * 0.3), 0.06, MOUTH + 0.016 - low * 0.3], [x * f.chin * bj * 1.15, 0.128, chin + 0.02 - low]], r * 0.5, r * 0.86, m, 60);
    q.egg([0, 0.142, chin + 0.022 - low], [f.chin * bj * 1.25, 0.05, 0.032 + low * 0.5 + r * 0.22], m, 60);
  };
  /** Hair that hangs from the chin down the chest. */
  const hang = (x: number, end: V3, ra: number, rb: number): void => {
    q.s.push({ k: 'tube', a: h.on([x * 0.85, 0.13, chin + 0.012]), b: h.at(end), ra: ra * 0.86 * h.k, rb: rb * h.k, m, part: 60 });
  };
  const ring = (p: V3, r: number): void => {
    q.s.push({ k: 'egg', c: h.at(p), r: [r, r, r * 0.8], m: bead, part: 61 });
  };
  if (dwarf) {
    // Every dwarf beard is long. They differ in how it is dressed.
    jaw(0.062, 0.012);
    switch (n) {
      case 1: moustache(0.1, 0.07, 0.034); hang(0, [0, 0.21, 0.06], 0.13, 0.05); return;
      case 2: moustache(0.12, 0.05, 0.034); hang(0, [0, 0.22, -0.02], 0.12, 0.06); ring([0, 0.23, -0.04], 0.062); hang(0, [0, 0.21, -0.13], 0.05, 0.03); return;
      case 3: moustache(0.13, 0.09, 0.036); for (const x of [-1, 1]) { hang(x * 0.06, [x * 0.1, 0.22, 0.02], 0.085, 0.045); ring([x * 0.1, 0.225, -0.01], 0.05); } return;
      case 4: moustache(0.14, 0.02, 0.034); for (const x of [-1, 0, 1]) { hang(x * 0.07, [x * 0.13, 0.2 + (x ? 0 : 0.03), x ? 0.06 : -0.06], 0.072, 0.032); ring([x * 0.13, 0.21 + (x ? 0 : 0.03), x ? 0.04 : -0.08], 0.04); } return;
      case 5: moustache(0.17, -0.04, 0.036); hang(0, [0, 0.22, 0.12], 0.15, 0.1); return;
      case 6: jaw(0.075, 0.03); moustache(0.11, 0.1, 0.036); hang(0, [0, 0.23, -0.12], 0.16, 0.05); return;
      default: jaw(0.07, 0.02); moustache(0.08, 0.05, 0.034); return;
    }
  }
  switch (n) {
    case 1: jaw(0.028); moustache(0.06, 0.03, 0.017); return; // Short and trimmed
    case 2: jaw(0.05, 0.02); moustache(0.08, 0.045); return; // Full
    case 3: moustache(0.09, 0.02, 0.022); return; // Moustache
    case 4: moustache(0.06, 0.05, 0.018); q.tube([0, 0.155, chin + 0.03], [0, 0.172, chin - 0.04], 0.032, 0.01, m, 60); return; // Pointed chin
    case 5: jaw(0.056, 0.03); moustache(0.09, 0.06, 0.03); hang(0, [0, 0.2, 0.12], 0.1, 0.05); return; // Long
    case 6: jaw(0.05, 0.02); moustache(0.1, 0.08, 0.026); hang(0, [0, 0.2, 0.1], 0.07, 0.035); ring([0, 0.205, 0.09], 0.038); return; // Braided
    default: for (const x of [-1, 1]) q.chain([[x * 0.17, 0.035, 0.03], [x * (side - 0.008), 0.06, -0.09], [x * side * 0.8, 0.1, -0.15]], 0.02, 0.034, m, 60); // Side whiskers
  }
}

/** Eyes that sit on the sides of a snout, for the beast peoples. */
function beastEyes(c: Character, q: Clay, x0: number, y: number, z: number, r: number, slit: boolean, white: number): void {
  if (!q.h.fine) {
    for (const x of [-1, 1]) q.dab([x * x0, y + r * 0.8, z], 0.036, { ramp: flat(slit || c.people === 'aarakocra' ? mix(c.eyes, 0xffffff, 0.15) : 0x140a1c) });
    return;
  }
  const { k } = q.h;
  const iris = flat(c.eyes);
  const rim = flat(dim(c.eyes, 0.5));
  const black = flat(0x120818);
  const shine = flat(0xffffff);
  const pale = flat(white);
  for (const x of [-1, 1]) {
    const m: Material = {
      ramp: pale,
      paint: (u, v, w) => {
        // The eye looks forward and a little outward
        const s = (u * x * 0.75 - v * 0.55) / (r * k);
        const t = w / (r * k);
        if (Math.hypot(s + 0.28, t - 0.34) < 0.2) return shine;
        if (slit ? Math.abs(s) < 0.17 * (1 - Math.abs(t)) + 0.05 : Math.hypot(s, t) < 0.42) return black;
        return Math.hypot(s, t) < 0.78 ? iris : Math.hypot(s, t) < 0.95 ? rim : null;
      },
    };
    q.egg([x * x0, y, z], [r, r, r], m, 62);
  }
}

const BEAST: Record<'m' | 'f', [number, number, number, number, number][]> = {
  // Snout length, snout width, eye size, brow weight, jaw weight
  m: [[1, 1, 1, 1, 1], [1.2, 0.86, 0.86, 1.4, 0.9], [0.86, 1.25, 0.86, 1.6, 1.3], [1.1, 0.78, 1.1, 0.7, 0.8], [1.3, 1.05, 0.8, 1.2, 1.15], [0.9, 1.1, 1.18, 0.9, 1.2]],
  f: [[0.88, 0.84, 1.16, 0.6, 0.8], [1.06, 0.74, 0.98, 1, 0.74], [0.8, 1, 1.02, 0.9, 0.95], [0.98, 0.7, 1.24, 0.5, 0.68], [1.12, 0.86, 0.9, 1.1, 0.86], [0.78, 0.9, 1.28, 0.6, 0.9]],
};

function dragon(c: Character, h: HeadSpot): Shape[] {
  const q = new Clay(h);
  const [len, wide, eye, brow, jaw] = BEAST[c.body][c.face]!;
  const glow = parseInt(ancestryOf(c).glow, 16);
  const ink = c.mark ? ramp(c.markColour, 7) : null;
  const scar = ramp(mix(c.skin, 0xe8b0a0, 0.5), 7);
  const pale = ramp(mix(c.skin, 0xf0dcb0, 0.42), 7);
  const scales = (at: V3, belly = false): Material => {
    const { k } = h;
    return {
      ...mat(c.skin, { shine: 0.25 }),
      pattern: (u, v, w) => {
        const a = (u / k + at[0]) * 26;
        const b = (w / k + at[2]) * 26 + (v / k + at[1]) * 14;
        const row = Math.floor(b);
        const e = Math.abs(((a + (row % 2) * 0.5) % 1 + 1) % 1 - 0.5) * 2;
        return (b - row) * 0.2 - 0.1 - (e > 0.78 ? 0.12 : 0);
      },
      paint: (u, v, w) => {
        const x = u / k + at[0];
        const z = w / k + at[2];
        if (h.fine && scarred(c.scars, x / 0.2, z / 0.24)) return scar;
        if (ink && v / k + at[1] > 0.02 && marked(c.mark, x / 0.19, z / 0.215)) return ink;
        return belly ? pale : null;
      },
    };
  };
  const put = (at: V3, r: V3, part = 50, belly = false): void => q.egg(at, r, scales(at, belly), part);
  put([0, -0.02, 0.05], [0.195, 0.215, 0.205]);
  for (const x of [-1, 1]) put([x * 0.115, 0.07, -0.05], [0.085 * jaw, 0.12, 0.09]);
  // Snout: upper jaw, lower jaw, nostrils
  const L = 0.17 * len;
  const W = 0.092 * wide;
  q.tube([0, 0.12, -0.02], [0, 0.17 + L, -0.055], W * 1.1, W * 0.78, scales([0, 0.15, 0]), 50);
  q.egg([0, 0.17 + L, -0.05], [W * 0.92, 0.055, 0.05], scales([0, 0.2, -0.05]), 50);
  q.tube([0, 0.08, -0.115], [0, 0.13 + L, -0.13], W * 0.9 * jaw, W * 0.6, scales([0, 0.1, -0.12], true), 63);
  for (const x of [-1, 1]) {
    q.dab([x * W * 0.5, 0.215 + L, -0.035], 0.014, { ramp: flat(dim(c.skin, 0.3)) });
    // Teeth along the lip
    if (h.fine) for (let i = 0; i < 3; i++) q.tube([x * W * 0.86, 0.12 + L * (0.35 + i * 0.32), -0.092], [x * W * 0.86, 0.12 + L * (0.35 + i * 0.32), -0.122], 0.011, 0.003, mat(0xf6eed8), 64);
    // Heavy brows
    q.tube([x * 0.05, 0.17, 0.055 + 0.01 * brow], [x * 0.16, 0.12, 0.085 + 0.012 * brow], 0.02 + 0.013 * brow, 0.018, scales([x * 0.1, 0.15, 0.08]), 65);
    // Spikes along the jaw
    for (let i = 0; i < 3; i++) q.tube([x * (0.17 - i * 0.02), 0.03 + i * 0.045, -0.1 - i * 0.012], [x * (0.225 - i * 0.02), 0.0 + i * 0.04, -0.15 - i * 0.012], 0.022, 0.004, scales([0, 0, 0]), 65);
  }
  beastEyes(c, q, 0.105, 0.142, 0.035, 0.044 * eye, true, mix(c.eyes, 0xfff0a0, 0.3));

  // Horns: swept back, straight up, curled, short stubs, four of them
  const horn = mat(mix(c.skin, 0x2a2028, 0.62), { pattern: (u) => (Math.sin(u * 90) > 0.4 ? 0.12 : -0.05) });
  const kind = c.features.horns ?? 0;
  for (const x of [-1, 1]) {
    if (kind === 0) q.chain([[x * 0.12, -0.02, 0.19], [x * 0.17, -0.14, 0.29], [x * 0.18, -0.3, 0.33]], 0.05, 0.01, horn, 66);
    else if (kind === 1) q.chain([[x * 0.11, 0.02, 0.21], [x * 0.17, -0.01, 0.34], [x * 0.15, -0.05, 0.47]], 0.045, 0.008, horn, 66);
    else if (kind === 2) q.chain([[x * 0.15, -0.02, 0.17], [x * 0.27, -0.1, 0.19], [x * 0.31, -0.06, 0.05], [x * 0.25, 0.04, 0.01]], 0.052, 0.012, horn, 66);
    else if (kind === 3) q.chain([[x * 0.1, 0.06, 0.2], [x * 0.13, 0.05, 0.28]], 0.042, 0.012, horn, 66);
    else for (const [dz, l] of [[0.19, 1], [0.1, 0.7]] as const) q.chain([[x * 0.15, -0.03, dz], [x * (0.15 + 0.1 * l), -0.12 * l, dz + 0.08 * l], [x * (0.15 + 0.12 * l), -0.26 * l, dz + 0.1 * l]], 0.042 * l, 0.008, horn, 66);
  }
  // Side frills: none, fins, fans, or long feathery ones
  const skinFin = mat(mix(c.skin, glow, 0.45), { pattern: (_, v) => Math.sin(v * 5) * 0.14 });
  const frill = c.features.frill ?? 0;
  if (frill) {
    for (const x of [-1, 1]) {
      const n = frill === 1 ? 3 : frill === 2 ? 5 : 4;
      for (let i = 0; i < n; i++) {
        const a = frill === 3 ? -0.5 + i * 0.16 : -0.55 + (i * 1.35) / (n - 1);
        const l = frill === 1 ? 0.13 : frill === 2 ? 0.19 : 0.27 - i * 0.03;
        q.tube([x * 0.17, -0.02, 0.0], [x * (0.17 + Math.cos(a) * l), -0.08, Math.sin(a) * l + 0.01], 0.04, 0.014, skinFin, 67);
      }
    }
  }
  // Crest along the head and neck: the "hair" of the dragonborn
  crestOf(c, q, scales([0, 0, 0]), skinFin, horn);
  return q.s;
}

/** Eight crests for dragonborn: from a bare head to a full sail. */
function crestOf(c: Character, q: Clay, scale: Material, fin: Material, horn: Material): void {
  const n = c.hair;
  const ridge = (count: number, tall: number, r: number, m: Material, from = -0.55, to = 2.1): void => {
    for (let i = 0; i < count; i++) {
      const a = from + ((to - from) * i) / (count - 1);
      const y = -Math.sin(a) * 0.205 - 0.02;
      const z = 0.05 + Math.cos(a) * 0.2;
      const t = tall * (0.6 + 0.4 * Math.sin(((i + 0.7) / count) * Math.PI));
      q.tube([0, y, z], [0, y - Math.sin(a + 0.35) * t, z + Math.cos(a + 0.35) * t], r, r * 0.22, m, 68);
    }
  };
  const small = c.body === 'f' ? 0.85 : 1;
  if (n === 0) ridge(6, 0.07 * small, 0.03, horn);
  else if (n === 1) ridge(9, 0.15 * small, 0.034, fin);
  else if (n === 2) ridge(5, 0.2 * small, 0.04, horn, -0.3, 1.8);
  else if (n === 3) for (const x of [-1, 0, 1]) for (let i = 0; i < 5; i++) q.tube([x * 0.09, -0.06 - i * 0.03, 0.22 - i * 0.05], [x * 0.13, -0.17 - i * 0.045, 0.27 - i * 0.085], 0.026, 0.006, horn, 68);
  else if (n === 4) for (let i = 0; i < 7; i++) q.tube([(i - 3) * 0.05, -0.14, 0.14 - Math.abs(i - 3) * 0.02], [(i - 3) * 0.095, -0.36, -0.02 - Math.abs(i - 3) * 0.05], 0.034, 0.012, fin, 68);
  else if (n === 5) ridge(12, 0.22 * small, 0.03, fin, -0.75, 2.4);
  else if (n === 6) for (const x of [-1, 1]) for (let i = 0; i < 4; i++) q.tube([x * (0.06 + i * 0.03), -0.04 - i * 0.035, 0.23 - i * 0.03], [x * (0.09 + i * 0.06), -0.13 - i * 0.05, 0.36 - i * 0.06], 0.026, 0.006, scale, 68);
}

function bird(c: Character, h: HeadSpot): Shape[] {
  const q = new Clay(h);
  const [len, wide, eye, brow, jaw] = BEAST[c.body][c.face]!;
  const second = c.features.second ?? 0xf4ecd8;
  const kind = c.features.pattern ?? 0;
  const ink = c.mark ? ramp(c.markColour, 7) : null;
  const scar = ramp(mix(c.skin, 0xe8a0a0, 0.5), 7);
  const other = ramp(second, 7);
  const plume = (at: V3): Material => {
    const { k } = h;
    return {
      ...mat(c.skin),
      pattern: (u, v, w) => {
        const b = (w / k + at[2]) * 22 + (v / k) * 8;
        const row = Math.floor(b);
        const e = Math.abs((((u / k + at[0]) * 18 + (row % 2) * 0.5) % 1 + 1) % 1 - 0.5) * 2;
        return (b - row - e * 0.5) * 0.22;
      },
      paint: (u, v, w) => {
        const x = u / k + at[0];
        const y = v / k + at[1];
        const z = w / k + at[2];
        if (h.fine && scarred(c.scars, x / 0.2, z / 0.24)) return scar;
        if (ink && y > 0.02 && marked(c.mark, x / 0.19, z / 0.215)) return ink;
        // Plain with a pale throat, a pale face, spots, or a dark band behind the eye
        if (kind === 0) return z < -0.075 && y > -0.05 ? other : null;
        if (kind === 1) return y > 0.03 + Math.abs(z - 0.02) * 0.5 ? other : null;
        if (kind === 2) return hash2(Math.floor(x * 24 + 50), Math.floor(z * 20 + y * 16 + 50), 5) > 0.72 ? other : null;
        return Math.abs(z - 0.03 + y * 0.12) < 0.052 ? other : null;
      },
    };
  };
  const put = (at: V3, r: V3): void => q.egg(at, r, plume(at), 50);
  put([0, -0.015, 0.04], [0.21, 0.215, 0.215]);
  put([0, 0.045, -0.06], [0.165 * jaw, 0.14, 0.13]);
  put([0, -0.02, -0.18], [0.165, 0.155, 0.12]);
  put([0, -0.02, -0.27], [0.18, 0.165, 0.1]);
  // Beaks: eagle, crow, owl, heron
  const shape = c.features.beak ?? 0;
  const horny = mat(shape === 1 ? 0x3a3444 : shape === 2 ? 0xc8a878 : 0xf0b03a, { shine: 0.5 });
  const under = mat(shape === 1 ? 0x2a2634 : 0xc07a28);
  const L = len;
  const W = wide;
  if (shape === 0) {
    q.chain([[0, 0.13, -0.015], [0, 0.23 * L + 0.02, -0.02], [0, 0.29 * L + 0.02, -0.075], [0, 0.285 * L + 0.02, -0.13]], 0.066 * W, 0.012, horny, 63);
    q.tube([0, 0.12, -0.075], [0, 0.24 * L, -0.095], 0.046 * W, 0.018, under, 64);
  } else if (shape === 1) {
    q.chain([[0, 0.12, -0.02], [0, 0.26 * L, -0.045], [0, 0.38 * L, -0.085]], 0.062 * W, 0.012, horny, 63);
    q.tube([0, 0.12, -0.075], [0, 0.34 * L, -0.1], 0.042 * W, 0.01, under, 64);
  } else if (shape === 2) {
    q.chain([[0, 0.17, -0.01], [0, 0.225 * L + 0.01, -0.05], [0, 0.215 * L + 0.01, -0.115]], 0.052 * W, 0.012, horny, 63);
    for (const x of [-1, 1]) q.egg([x * 0.09, 0.12, 0.015], [0.092, 0.062, 0.1], { ...plume([x * 0.09, 0.12, 0.015]), ramp: ramp(mix(c.skin, second, 0.55), 7) }, 50);
  } else {
    q.chain([[0, 0.13, -0.03], [0, 0.3 * L, -0.05], [0, 0.5 * L, -0.08]], 0.05 * W, 0.008, horny, 63);
    q.tube([0, 0.12, -0.07], [0, 0.45 * L, -0.093], 0.034 * W, 0.007, under, 64);
  }
  beastEyes(c, q, 0.108, 0.135, 0.04, 0.05 * eye, false, mix(c.eyes, 0xffe89a, 0.55));
  if (h.fine) for (const x of [-1, 1]) q.tube([x * 0.05, 0.172, 0.07 + brow * 0.006], [x * 0.165, 0.09, 0.09 + brow * 0.012], 0.014 + 0.008 * brow, 0.01, plume([x * 0.1, 0.15, 0.09]), 65);

  plumes(c, q, second);
  return q.s;
}

/** The crest is the hair of the bird folk. */
function plumes(c: Character, q: Clay, second: number): void {
  const { h } = q;
  const f = c.body === 'f';
  const tipped = (l: number): Material => ({ ...mat(c.hairColour), stain: ramp(second, 7), pattern: (u, v) => (u > l * 0.7 ? 50 : Math.sin(v * 6) * 0.12) });
  const quill = (a: V3, b: V3, r: number): void => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * h.k;
    q.tube(a, b, r, r * 0.35, tipped(l), 68);
  };
  const k = f ? 0.88 : 1;
  switch (c.hair) {
    case 0: for (let i = 0; i < 5; i++) quill([(i - 2) * 0.02, 0.04 - i * 0.02, 0.22], [(i - 2) * 0.07, -0.12, 0.36 * k - Math.abs(i - 2) * 0.03], 0.03); return;
    case 1: for (let i = 0; i < 6; i++) quill([0, 0.1 - i * 0.05, 0.215], [0, 0.0 - i * 0.07, 0.42 * k - i * 0.035], 0.034); return;
    case 2: for (let i = 0; i < 7; i++) quill([(i - 3) * 0.045, -0.1, 0.17], [(i - 3) * 0.1, -0.34, 0.14 - Math.abs(i - 3) * 0.02], 0.034); return;
    case 3: for (const x of [-1, 1]) for (let i = 0; i < 3; i++) quill([x * 0.11, 0.02 - i * 0.03, 0.18], [x * (0.17 + i * 0.03), -0.08 - i * 0.05, 0.36 * k - i * 0.05], 0.03); return;
    case 4: for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3; quill([Math.sin(a) * 0.06, -0.05, 0.2], [Math.sin(a) * 0.25, -0.12, 0.13 + Math.cos(a) * 0.27 * k], 0.03); } return;
    case 5: for (let i = 0; i < 3; i++) q.chain([[(i - 1) * 0.03, -0.06, 0.22], [(i - 1) * 0.05, -0.24, 0.32], [(i - 1) * 0.07, -0.4, 0.22 - i * 0.02]], 0.028, 0.012, tipped(9), 68); return;
    case 6: for (let i = 0; i < 12; i++) quill([Math.sin(i * 1.7) * 0.14, -0.05 - (i % 3) * 0.05, 0.16 + (i % 2) * 0.04], [Math.sin(i * 1.7) * 0.24, -0.14 - (i % 3) * 0.08, 0.24 + (i % 2) * 0.07], 0.036); return;
    default: quill([0, 0.02, 0.22], [0, -0.05, 0.29], 0.03);
  }
}

function bull(c: Character, h: HeadSpot): Shape[] {
  const q = new Clay(h);
  const [len, wide, eye, brow, jaw] = BEAST[c.body][c.face]!;
  const ink = c.mark ? ramp(c.markColour, 7) : null;
  const scar = ramp(mix(c.skin, 0xe8a0a0, 0.5), 7);
  const fur = (at: V3, colour = c.skin): Material => {
    const { k } = h;
    return {
      ...mat(colour, { pattern: (u, v, w) => (noise3(u * 30, v * 30, w * 12, 3) - 0.5) * 0.34 }),
      paint: (u, v, w) => {
        const x = u / k + at[0];
        const z = w / k + at[2];
        if (h.fine && scarred(c.scars, x / 0.2, z / 0.24)) return scar;
        return ink && v / k + at[1] > 0.02 && marked(c.mark, x / 0.19, z / 0.215) ? ink : null;
      },
    };
  };
  const put = (at: V3, r: V3, m = fur(at)): void => q.egg(at, r, m, 50);
  put([0, -0.02, 0.055], [0.2, 0.2, 0.19]);
  put([0, 0.09, -0.02], [0.125 * wide, 0.13, 0.13]);
  for (const x of [-1, 1]) put([x * 0.1, 0.04, -0.075], [0.085 * jaw, 0.12, 0.1]);
  // Muzzle
  const pale = mix(c.skin, 0xf0d8c0, 0.42);
  const y = 0.17 + 0.075 * len;
  put([0, y, -0.115], [0.098 * wide, 0.088, 0.08], fur([0, y, -0.115], pale));
  put([0, y - 0.03, -0.175], [0.075 * wide, 0.07, 0.042], fur([0, y, -0.175], mix(pale, c.skin, 0.3)));
  q.egg([0, y + 0.064, -0.085], [0.062 * wide, 0.034, 0.036], mat(0x3a2430, { shine: 0.6 }), 63);
  for (const x of [-1, 1]) {
    q.dab([x * 0.034 * wide, y + 0.094, -0.087], 0.014, { ramp: flat(0x140810) });
    // Ears below the horns
    q.tube([x * 0.17, -0.02, 0.075], [x * 0.33, -0.04, 0.02], 0.055, 0.02, fur([0, 0, 0]), 55);
    q.tube([x * 0.2, 0.03, 0.065], [x * 0.3, -0.005, 0.03], 0.024, 0.01, mat(mix(c.skin, 0xe0909a, 0.45)), 56);
    q.tube([x * 0.05, 0.17, 0.075], [x * 0.15, 0.12, 0.09 + brow * 0.01], 0.018 + 0.012 * brow, 0.016, fur([x * 0.1, 0.15, 0.08]), 50);
  }
  beastEyes(c, q, 0.108, 0.142, 0.032, 0.041 * eye, false, 0xf4ecec);
  const ring = c.features.ring ?? 0;
  if (ring) {
    const m = mat(ring === 1 ? 0xf0bd4e : 0xc8d0e0, { shine: 0.9 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = ((i + 1) / 8) * Math.PI * 2;
      const at = (p: number): V3 => [Math.sin(p) * 0.036, y + 0.1, -0.128 + Math.cos(p) * 0.036];
      q.tube(at(a), at(b), 0.01, 0.01, m, 69);
    }
  }
  // A mop of hair between the horns
  const mop = hairMat(c.hairColour);
  for (const [x, yy, z] of [[-0.09, 0.12, 0.19], [0, 0.15, 0.2], [0.09, 0.12, 0.19], [-0.05, 0.17, 0.13], [0.05, 0.17, 0.14], [0, 0.03, 0.24], [0, -0.1, 0.2], [0, -0.17, 0.08]] as const) q.egg([x, yy, z], [0.08, 0.06, 0.07], mop, 51);
  if (c.body === 'f') for (const x of [-1, 1]) q.tube([x * 0.15, -0.1, 0.12], [x * 0.17, -0.12, -0.16], 0.075, 0.04, mop, 51);
  // Horns: eight shapes
  const colour = c.features.horn ?? 0xe8dcc0;
  const k = c.body === 'f' ? 0.86 : 1;
  const horn: Material = { ...mat(colour, { shine: 0.3 }), pattern: (u) => (Math.sin(u * 70) > 0.5 ? 0.1 : -0.04) };
  const shapes: V3[][] = [
    [[0.13, 0, 0.17], [0.28, 0.02, 0.21], [0.37, 0.05, 0.36], [0.33, 0.06, 0.48]],
    [[0.13, 0, 0.16], [0.32, 0.0, 0.17], [0.47, 0.06, 0.24], [0.53, 0.12, 0.36]],
    [[0.13, 0, 0.17], [0.28, 0.06, 0.2], [0.34, 0.2, 0.22], [0.28, 0.33, 0.25]],
    [[0.12, -0.02, 0.18], [0.24, -0.1, 0.24], [0.33, -0.2, 0.14], [0.33, -0.1, 0.0], [0.3, 0.05, 0.02]],
    [[0.1, 0, 0.2], [0.14, -0.02, 0.36], [0.2, -0.03, 0.5]],
    [[0.13, 0, 0.17], [0.27, -0.06, 0.24], [0.32, -0.2, 0.33], [0.28, -0.36, 0.38]],
    [[0.14, 0, 0.17], [0.25, 0.04, 0.22]],
    [[0.13, 0, 0.17], [0.3, 0.02, 0.14], [0.36, 0.06, 0.02], [0.32, 0.12, -0.08]],
  ];
  for (const x of [-1, 1]) {
    // One of the eight has lost half a horn
    const line = shapes[c.hair]!.map((p): V3 => [x * (0.12 + (p[0] - 0.12) * k), p[1] * k, 0.17 + (p[2] - 0.17) * k]);
    q.chain(c.hair === 6 && x > 0 ? [...line, [x * 0.33, 0.05, 0.36], [x * 0.28, 0.05, 0.45]] : line, 0.064 * k, c.hair === 6 && x < 0 ? 0.045 : 0.01, horn, 66);
    q.tube([x * 0.12, 0, 0.165], [x * 0.17, 0.005, 0.18], 0.07 * k, 0.066 * k, mat(mix(c.skin, 0x201418, 0.4)), 67);
  }
  return q.s;
}

/** The skin, scales, fur or feathers of the body, without face paint. */
export function hide(c: Character): Material {
  switch (c.people) {
    case 'dragonborn':
      return mat(c.skin, { shine: 0.2, pattern: (u, v, w) => (((Math.floor(u * 30) + Math.floor((v + w) * 5)) % 2 ? 0.07 : -0.07)) });
    case 'aarakocra':
      return mat(c.skin, { pattern: (u, v) => (((u * 22 + Math.abs(v) * 0.6) % 1) - 0.5) * 0.24 });
    case 'minotaur':
      return mat(c.skin, { pattern: (u, v, w) => (noise3(u * 26, v * 9, w * 9, 3) - 0.5) * 0.34 });
    default:
      return { ramp: skinRamp(c.skin) };
  }
}
/** Skin with light in the veins, for sorcerers. */
export function veins(base: Material, colour: number): Material {
  return { ...base, glowColour: colour, pattern: (u, v, w) => (Math.abs(noise3(u * 9, v * 2.2, w * 2.2, 9) - 0.5) < 0.035 ? GLOW + 0.7 : (base.pattern?.(u, v, w) ?? 0)) };
}
