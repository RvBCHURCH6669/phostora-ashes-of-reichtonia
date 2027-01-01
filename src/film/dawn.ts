import { flying, type FlagKind } from '../art/flags';
import { clouds } from '../art/noise';
import { hash2, Rng } from '../core/rng';
import { settings } from '../core/settings';
import { Clay } from './clay';
import { Crowd, Puffs } from './crowd';
import { drawRanges, setRanges } from './far';
import { along, Film, many, type Shot, type Track } from './film';
import { PLAIN_MOOD, type Mood } from './lens';
import { clamp, lerp, rgb3, smooth } from './maths';
import { hill, MidstadSet } from './midstadSet';
import { play, show, Troupe, unit, type Kind, type Unit } from './people';
import { bitsOf, drawBits, fire, type Bits } from './shapes';
import { Sheet, type Reel } from './sheet';
import { skin, skins, SKIN } from './skins';

// The last morning of the war. West of Midstad stands the mountain, east of it a long green hill, and between them, from the
// walls to the end of the world, the horde. Everything here is in metres around the palace; people are half as large again as in
// life, so that one can still see them from the clouds.

const SIZE = 780;
const BIG = 1.5;
/** The hill in the east: where its foot and its crest are, and how high it is. */
const HILL = { foot: 122, crest: 216, high: 54 };
/** The mountain in the west. */
const PEAK = { foot: -120, crest: -236, high: 112 };
/** The field before the great gate. */
const FIELD = { x: 98, north: 124, south: 336 };
/** Where the last defenders sit: a platform on the wall of the palace. */
const DECK = { x: 16, z: 22, w: 17, d: 11, y: 24 };

/** The rock from which one man looks down. */
const LEDGE = { x: -230, z: 214, y: 130 };

/** The moments of the film, in seconds. */
const T = { sea: 8, horn: 17.2, faces: 16, close: 18.8, behind: 20.8, crest: 23.4, valley: 31, sound: 34, charge: 35, wide: 36, line: 41, hit: 44.2, after: 47.4, nolan: 50.4, blast: 55, pour: 56, hit2: 62.2, above: 62.6, gate: 72.4, open: 73.2, last: 78.4, end: 86.4 } as const;

const crag = (x: number, z: number): number => {
  const n = clouds(x * 0.021 + 40, z * 0.021 + 7, 5, 4);
  return (1 - Math.abs(n - 0.5) * 4) * 0.6 + clouds(x * 0.06, z * 0.05, 9, 3) * 0.6;
};
/** The land. */
function high(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 114) return hill(r);
  const span = smooth((z + 330) / 160) * smooth((520 - z) / 170);
  let h = 0;
  if (x > HILL.foot) h = HILL.high * smooth((x - HILL.foot) / (HILL.crest - HILL.foot)) - 24 * smooth((x - HILL.crest - 5) / 90) + (clouds(x * 0.02, z * 0.02, 3, 2) - 0.5) * 9 * smooth((x - HILL.foot) / 60);
  else if (x < PEAK.foot) {
    const k = clamp((PEAK.foot - x) / (PEAK.foot - PEAK.crest), 0, 2.6);
    h = PEAK.high * smooth(Math.min(1, k)) ** 1.12 + Math.max(0, k - 1) * 52 + (crag(x, z) - 0.55) * 34 * smooth(k * 1.6);
  }
  h *= 0.12 + 0.88 * span;
  // A shoulder of the mountain on which one man can stand
  const d = Math.hypot(x - LEDGE.x, z - LEDGE.z);
  if (d < 26) h += (LEDGE.y - h) * (1 - smooth((d - 7) / 19));
  // Low hills where the land goes on
  h += smooth((r - 330) / 380) * (Math.sin(x * 0.013 + 1) * Math.cos(z * 0.011) + 1) * 13 * (z < 0 ? 1.5 : 0.5);
  return h;
}

const NIGHT: Mood = {
  ...PLAIN_MOOD, sun: [-0.5, 0.62, -0.6], sunlight: [0.12, 0.15, 0.26], sky: [0.2, 0.22, 0.34], earth: [0.13, 0.1, 0.1], fog: rgb3(0x2c2232), haze: rgb3(0x4a2a2e), thick: 0.0021, low: 0.006,
  top: rgb3(0x0c0c1e), mid: rgb3(0x2a1a2c), rim: rgb3(0x7a3222), cover: 0.42, lit: rgb3(0x5a2c2c), dull: rgb3(0x1c1420), stars: 0, glow: 0.2, bloom: 1.2, blur: 0.95, edge: 0.75, rays: 0, rim2: 0.6, tint: [1.06, 1.01, 0.94], lift: [0.008, 0.006, 0.024], contrast: 1.12, colour: 1.05, shadow: 0, heat: 0.0006,
};
/** The horde by the light of its own fires. */
const SEA: Mood = { ...NIGHT, sun: [0.15, 0.42, 0.9], sunlight: [0.66, 0.29, 0.15], sky: [0.3, 0.23, 0.32], earth: [0.3, 0.12, 0.08], fog: rgb3(0x6a2a1e), haze: rgb3(0x9a3c20), thick: 0.00125, low: 0.008, rim: rgb3(0xc85420), mid: rgb3(0x54222a), top: rgb3(0x140e1e), lit: rgb3(0xa8442a), dull: rgb3(0x2a161c), rim2: 0.9, bloom: 1.3, blur: 0.8 };
/** The last of the night: something pale in the east. */
const HOPE: Mood = { ...NIGHT, sun: [0.9, 0.16, -0.2], sunlight: [0.5, 0.3, 0.2], sky: [0.27, 0.27, 0.42], rim: rgb3(0xc87a4a), mid: rgb3(0x5a3c50), top: rgb3(0x1c2244), haze: rgb3(0xd8824a), lit: rgb3(0xc87a5a), dull: rgb3(0x3a2a40), glow: 0.7, rays: 0.4, rim2: 1.1 };
/** The sun behind the hill. */
const RISE: Mood = {
  ...HOPE, sun: [0.875, 0.395, -0.28], sunlight: [1.1, 0.76, 0.36], sky: [0.5, 0.46, 0.5], earth: [0.38, 0.28, 0.2], fog: rgb3(0x8a6450), haze: rgb3(0xffb858), thick: 0.0034, low: 0.004, top: rgb3(0x3a5290), mid: rgb3(0xd8a070), rim: rgb3(0xffc060),
  cover: 0.46, lit: rgb3(0xffd890), dull: rgb3(0x8a5a50), disc: 1, glow: 0.95, bloom: 0.7, rays: 1.2, rim2: 1.5, tint: [1.02, 1.01, 0.96], shadow: 0.4, long: 1, heat: 0,
};
const MORNING: Mood = { ...RISE, sunlight: [1.1, 0.88, 0.56], sky: [0.56, 0.56, 0.66], earth: [0.42, 0.36, 0.3], fog: rgb3(0x9a9098), haze: rgb3(0xffce8c), thick: 0.0015, glow: 0.7, rays: 0.8, rim2: 0.55, top: rgb3(0x3f66ac), mid: rgb3(0xa8b4cc), rim: rgb3(0xf8d09a), shadow: 0.42, bloom: 0.6, colour: 1.14, lift: [0, 0, 0.012], tint: [1.03, 1.01, 0.95], contrast: 1.08 };
const BLUE: Mood = { ...MORNING, sunlight: [1.0, 0.88, 0.66], sky: [0.52, 0.58, 0.74], haze: rgb3(0xe8d0a8), rays: 0.3, tint: [0.98, 1, 1.05] };
const DAY: Mood = { ...MORNING, sun: [0.85, 0.42, -0.22], sunlight: [1.1, 0.94, 0.64], sky: [0.56, 0.57, 0.66], thick: 0.0012, cover: 0.5, rays: 0.7, glow: 0.45, bloom: 0.4 };

interface Soldier extends Unit {
  /** How far the line is before or behind here. */
  ragged?: number;
  /** Where they wait, and how far behind the first line they stay. */
  hx: number;
  hz: number;
  rank: number;
  v: number;
  /** When they begin to run. */
  go: number;
  /** When they come up from behind the crest. */
  up: number;
  east: boolean;
  there: boolean;
  flag: Reel | null;
  horse: boolean;
  seed: number;
}
interface Demon extends Unit {
  /** How far each of the two lines is before or behind here: nobody stands in a straight line. */
  east: number;
  west: number;
  x0: number;
  z0: number;
  fate: number;
  seed: number;
  fell: number;
  vx: number;
  vy: number;
  vz: number;
  brute: boolean;
}

/** From despair to the sun: the horn, two armies that nobody has sent for, and a horde with nowhere left to go. */
export class Dawn extends Film {
  protected readonly shots: readonly Shot[] = [
    // The last wall. Nobody says anything
    { long: 8, ease: 'drift', sway: 1.6, lean: 0, keys: [{ eye: [11.2, DECK.y + 1.2, 16.8], aim: [12.6, DECK.y + 1.12, 23.4], fov: 27 }, { eye: [14.8, DECK.y + 1.16, 16.2], aim: [15.6, DECK.y + 1.12, 23.4], fov: 27 }, { eye: [18.6, DECK.y + 1.2, 16.8], aim: [17.9, DECK.y + 1.12, 23.4], fov: 26 }] },
    // Out over the edge, and up, until the city is an island
    { long: 8, ease: 'soft', sway: 0.8, lean: 0.35, keys: [{ eye: [15.4, DECK.y + 2.6, 36], aim: [15.4, DECK.y + 1.6, 24], fov: 38 }, { eye: [13, 42, 82], aim: [9, 24, 20], fov: 42 }, { eye: [5, 74, 240], aim: [2, 14, 70], fov: 46 }, { eye: [0, 112, 430], aim: [0, 8, 80], fov: 50 }] },
    // A horn. The faces
    { long: 2.8, ease: 'drift', sway: 1.4, lean: 0, keys: [{ eye: [15.8, DECK.y + 1.2, 16.4], aim: [15.5, DECK.y + 1.1, 23.4], fov: 27 }, { eye: [15.7, DECK.y + 1.2, 17.2], aim: [15.5, DECK.y + 1.14, 23.4], fov: 26 }] },
    { long: 2, ease: 'drift', sway: 1.2, lean: 0, keys: [{ eye: [13.5, DECK.y + 1.62, 19.2], aim: [13.05, DECK.y + 1.62, 23], fov: 19 }, { eye: [13.5, DECK.y + 1.63, 19.6], aim: [13.02, DECK.y + 1.66, 23], fov: 18 }] },
    { long: 2.6, ease: 'drift', sway: 1.2, lean: 0, keys: [{ eye: [12.4, DECK.y + 2.3, 24.6], aim: [60, DECK.y + 7.6, 25.6], fov: 34 }, { eye: [13.4, DECK.y + 2.3, 24.8], aim: [60, DECK.y + 8.6, 25.6], fov: 32 }] },
    // Banners grow out of the hill
    { long: 7.6, ease: 'drift', sway: 1, lean: 0, keys: [{ eye: [177, 38, 246], aim: [217, 56.5, 226], fov: 36 }, { eye: [175, 37.5, 232], aim: [217, 57, 216], fov: 38 }, { eye: [172, 37.5, 214], aim: [217, 57, 204], fov: 41 }] },
    // Over their heads, down into the valley
    { long: 5, ease: 'soft', sway: 0.8, lean: 0.1, near: 5, keys: [{ eye: [268, 52, 250], aim: [120, 44, 214], fov: 40 }, { eye: [244, 62, 236], aim: [70, 20, 200], fov: 46 }, { eye: [222, 84, 228], aim: [40, 0, 190], fov: 52 }] },
    // Down the hill
    { long: 5, ease: 'drift', sway: 1, lean: 0.15, near: 5, keys: [{ eye: [182, 40, 292], aim: [212, 47, 236], fov: 44 }, { eye: [152, 23, 286], aim: [180, 30, 234], fov: 46 }, { eye: [118, 10, 280], aim: [148, 14, 232], fov: 46 }] },
    // The line itself
    { long: 6.4, ease: 'drift', sway: 1.3, lean: 0, near: 8.5, keys: [{ eye: [143, 14.2, 257], aim: [146, 13.6, 236], fov: 38 }, { eye: [120, 5.2, 256], aim: [121, 4.6, 236], fov: 38 }, { eye: [98, 2.7, 255.4], aim: [95, 3, 236], fov: 37 }, { eye: [89, 2.6, 255], aim: [85, 3, 236], fov: 37 }] },
    // What it does to them
    { long: 3, ease: 'settle', sway: 0.8, lean: 0.3, keys: [{ eye: [34, 26, 322], aim: [76, 2, 236], fov: 44 }, { eye: [20, 40, 334], aim: [64, 0, 228], fov: 47 }] },
    // The other side. One man on a rock
    { long: 4.6, ease: 'drift', sway: 1.4, lean: 0, keys: [{ eye: [-222.4, LEDGE.y + 2.2, 219.6], aim: [-230, LEDGE.y + 4.7, 214], fov: 30 }, { eye: [-219.6, LEDGE.y + 1.2, 221.6], aim: [-230, LEDGE.y + 5.6, 214], fov: 35 }] },
    // And then the mountain
    { long: 7.6, ease: 'soft', sway: 0.9, lean: 0.12, near: 5, keys: [{ eye: [-118, 15, 262], aim: [-206, 84, 208], fov: 44 }, { eye: [-106, 15, 268], aim: [-176, 50, 210], fov: 46 }, { eye: [-66, 24, 300], aim: [-118, 8, 224], fov: 48 }] },
    // From above: nowhere left to go
    { long: 9.8, ease: 'soft', sway: 0.6, lean: 0.6, keys: [{ eye: [0, 84, 388], aim: [0, 4, 226], fov: 48 }, { eye: [0, 150, 352], aim: [0, 0, 226], fov: 46 }, { eye: [0, 104, 320], aim: [0, 0, 224], fov: 42 }] },
    // The last gate they still had
    { long: 6, ease: 'drift', sway: 1.2, lean: 0, keys: [{ eye: [-3.6, 13.2, 46], aim: [0.6, 18.2, 22], fov: 42 }, { eye: [-2.4, 12.2, 43], aim: [0.4, 17.4, 22], fov: 44 }] },
    // And the sun
    { long: 8, ease: 'soft', sway: 0.9, lean: 0.2, near: 15, keys: [{ eye: [-34, 10.5, 254], aim: [20, 12, 228], fov: 42 }, { eye: [-27, 15, 274], aim: [14, 14, 212], fov: 46 }, { eye: [-6, 27, 290], aim: [4, 20, 160], fov: 48 }] },
  ];
  protected readonly moods = [
    [0, NIGHT], [T.sea, NIGHT], [T.sea + 2.6, SEA], [T.faces - 0.01, SEA], [T.faces, NIGHT], [T.horn, NIGHT], [T.close + 1.6, HOPE], [T.crest - 0.02, HOPE], [T.crest, { ...RISE, sun: [0.86, 0.37, -0.33], disc: 0, glow: 0.6 }], [T.crest + 6.6, { ...RISE, sun: [0.84, 0.5, -0.34] }], [T.valley - 0.01, RISE], [T.valley, MORNING], [T.nolan - 0.01, MORNING], [T.nolan, BLUE], [T.above, BLUE], [T.above + 6, DAY], [T.end, { ...DAY, rays: 1.1 }],
  ] as readonly (readonly [number, Mood])[];
  protected override fades: Track = [[0, 1], [2.2, 0], [T.sea - 0.12, 0], [T.sea, 0.6], [T.sea + 0.3, 0], [T.faces - 0.4, 0], [T.faces, 1], [T.faces + 0.5, 0], [T.crest - 0.3, 0], [T.crest, 0.8], [T.crest + 0.7, 0], [T.nolan - 0.1, 0], [T.nolan, 0.7], [T.nolan + 0.4, 0], [T.end - 1.1, 0], [T.end - 0.1, 1]];
  protected override pace: Track = [[0, 1], [T.hit - 0.5, 1], [T.hit - 0.2, 0.3], [T.hit + 1, 0.34], [T.hit + 1.5, 1], [T.open + 0.5, 1], [T.open + 0.8, 0.55], [T.open + 2, 0.55], [T.open + 2.6, 1]];

  private readonly rng = new Rng(77);
  private readonly set = new MidstadSet(60, { burning: true });
  private readonly army: Soldier[] = [];
  private readonly horde: Demon[] = [];
  private readonly deck: { u: Unit; from: number; to: number; do?: (u: Unit, t: number) => void }[] = [];
  private readonly guard: { u: Unit; v: number; go: number; x: number }[] = [];
  /** The part of the horde that stands in the field but is too far away to be anybody: first as it looks at the city, then at the hill, then both ways. */
  private readonly mass: { c: Crowd; from: number; to: number }[] = [];
  /** Everybody who comes down the mountain or stands behind a line, too many to be told apart. */
  private flood!: Crowd;
  private readonly lines: { c: Crowd; east: boolean; from: number; to: number }[] = [];
  private south!: Crowd;
  /** And the part that lies around the walls. */
  private ring!: Crowd;
  private readonly wings: { u: Unit; r: number; v: number; high: number; seed: number; x: number; z: number }[] = [];
  private live!: Crowd;
  private people!: Crowd;
  private quick!: Puffs;
  private bits!: Bits;
  private sheet!: Sheet;
  private flags!: Record<string, Reel>;

  async build(moved: () => void): Promise<void> {
    const { lens } = this;
    const sheet = (this.sheet = new Sheet());
    const cast = new Troupe(sheet, moved);
    const weak = settings.quality === 'low';
    const p = settings.quality === 'high' ? 21 : 17;
    const all = { walk: 'dsu', attack: 'su', idle: 'su', cheer: 'dsu' };
    for (const who of ['film_legion', 'film_legion_b', 'film_iron', 'film_iron_f', 'dwarf_guard', 'dwarf_guard_f']) cast.add(who, who, all, { ppm: p, step: 2 });
    for (const who of ['rider_a', 'rider_b']) cast.add(who, who, { walk: 'dsu', idle: 'su' }, { ppm: p, step: 2 });
    for (const who of ['hell_thrall', 'hell_thrall_2', 'burning_legion', 'imp', 'pit_brute', 'infernal_hexer']) cast.add(who, who, { walk: 'dsu', ...(who === 'pit_brute' ? {} : { attack: 's', death: 's' }) }, { ppm: p * (who === 'pit_brute' ? 0.8 : 1), step: 2 });
    cast.add('winged_fiend', 'winged_fiend', { walk: 'su' }, { ppm: 14 });
    for (const who of ['hell_thrall', 'burning_legion', 'imp', 'hell_thrall_3']) cast.add(`far/${who}`, who, { walk: 'dsu' }, { ppm: 9, step: 2 });
    // Those who are seen from very near
    if (!weak) {
      for (const who of ['rider_a', 'rider_b', 'film_legion']) cast.add(`near/${who}`, who, { walk: 's' }, { ppm: 40, camera: 0.1 });
      for (const who of ['hell_thrall', 'burning_legion', 'imp']) cast.add(`near/${who}`, who, { walk: 's', attack: 's', death: 's', hurt: 's' }, { ppm: 40, camera: 0.1 });
    }
    const face = settings.quality === 'high' ? 92 : 74;
    const near = { ppm: face, camera: 0.04, fine: true };
    cast.add('ewan', 'ewan', { sit: 'd', idle: 'ds' }, { ...near, turn: -0.3 }).add('ewan/turned', 'ewan_calm', { idle: 's' }, { ...near, ppm: face * 1.35, turn: -0.75 });
    cast.add('decimus', 'decimus_armed', { sit: 'd', idle: 's' }, { ...near, turn: 0.35 }).add('aila', 'captain_aila', { idle: 'ds' }, near).add('boy', 'mid_boy', { sit: 'd', idle: 's' }, { ...near, turn: 0.3 });
    cast.add('watch', 'highlander_b', { hold: 'u', idle: 'su' }, { ...near, ppm: face * 0.8 }).add('kneels', 'highlander_f', { pray: 'd', idle: 'su' }, { ...near, ppm: face * 0.8, turn: 0.4 }).add('hurt', 'wounded', { sit: 'd' }, { ...near, turn: -0.2 }).add('tired', 'highlander_a', { sit: 'd', idle: 'u' }, { ...near, ppm: face * 0.8 });
    cast.add('nolan', 'nolan', { idle: 's', cast: 's' }, { ...near, camera: -0.12, turn: -0.5 }).add('nolan/far', 'nolan', { walk: 's', cast: 's' }, { ppm: 26 });
    for (const who of ['highlander_a', 'highlander_b', 'highlander_f']) cast.add(`out/${who}`, who, { run: 'd', walk: 'dsu', cheer: 'ds', attack: 's' }, { ppm: 32, camera: 0.12, step: 1 });
    cast.add('out/ewan', 'ewan', { run: 'd', cheer: 'd' }, { ppm: 34, camera: 0.12 }).add('out/decimus', 'decimus_armed', { run: 'd', cheer: 'd' }, { ppm: 34, camera: 0.12 });
    drawBits(sheet);
    drawRanges(sheet, { rock: 0xa09aa8, shade: 0x46465e, snow: 0xf4f0f8, line: 0.36, rough: 0.95 });
    for (const kind of ['empire', 'aeriador', 'dwarves', 'demon'] as FlagKind[]) sheet.frames(`flag/${kind}`, Array.from({ length: 5 }, (_, i) => flying(i / 5, kind)), 13, 4);
    await Promise.all([cast.ready(), this.set.draw(sheet, moved)]);
    lens.pictures(sheet);
    lens.materials(skins(), SKIN);
    this.flags = Object.fromEntries(['empire', 'aeriador', 'dwarves', 'demon'].map((k) => [k, sheet.get(`flag/${k}`)]));
    this.bits = bitsOf(sheet);
    moved();
    this.land();
    moved();
    const still = lens.smoke(new Puffs(weak ? 1500 : 4200));
    this.set.build(lens, sheet, still);
    this.stage(still, sheet);
    this.people = lens.crowd(new Crowd(700, true));
    this.live = lens.crowd(new Crowd(7000, true));
    this.quick = lens.smoke(new Puffs(weak ? 260 : 1100, true));
    this.muster(cast, weak);
    this.script();
    moved();
  }

  /** The ground, the mountain and what stands at the end of the world. */
  private land(): void {
    const { lens, rng } = this;
    const paint = this.set.paint(SIZE, {
      war: true,
      more: (g) => {
        const spot = (x: number, z: number, r: number, c: string, a: number, flat = 0.6): void => {
          g.globalAlpha = a;
          g.fillStyle = c;
          g.beginPath();
          g.ellipse(x, z, r, r * flat, rng.range(-0.4, 0.4), 0, 7);
          g.fill();
        };
        // The field: trodden, burnt, and red in places
        for (let i = 0; i < 520; i++) spot(rng.range(-116, 118), rng.range(114, 620), rng.range(3, 20), rng.pick(['#241c1a', '#3a2c26', '#4a382c', '#2a2020', '#4e1c18']), rng.range(0.15, 0.5));
        // The hill is still green
        g.globalAlpha = 0.92;
        g.fillStyle = '#587640';
        g.fillRect(HILL.foot + 2, -400, SIZE, 1000);
        for (let i = 0; i < 620; i++) {
          const [x, z] = [rng.range(HILL.foot - 2, 420), rng.range(-330, 520)];
          spot(x, z, rng.range(6, 24), rng.pick(['#5c7a3a', '#6c8a40', '#4c6a34', '#7a8a44', '#7a6484', '#58743c']), rng.range(0.4, 0.9));
        }
        // Bare rock in the west, and snow where it is not too steep
        for (let i = 0; i < 2600; i++) {
          const [x, z] = [rng.range(-560, PEAK.foot + 4), rng.range(-400, 560)];
          spot(x, z, rng.range(4, 17), rng.pick(['#6a6672', '#5a5662', '#7c7680', '#4a4654', '#857c78']), rng.range(0.4, 0.95), 0.4);
        }
        for (let i = 0; i < 3600; i++) {
          const [x, z] = [rng.range(-560, -150), rng.range(-400, 560)];
          const steep = Math.abs(high(x + 4, z) - high(x - 4, z)) / 8 + Math.abs(high(x, z + 4) - high(x, z - 4)) / 8;
          if (high(x, z) > 34 + steep * 34 + rng.range(-12, 12)) spot(x, z, rng.range(2, 9), '#c4cee2', rng.range(0.5, 1), 0.5);
        }
        g.globalAlpha = 1;
      },
    });
    lens.ground({ x: -SIZE, z: -SIZE, w: SIZE * 2, d: SIZE * 2, high, paint, cells: { low: 130, medium: 190, high: 270 }[settings.quality], grain: 1 });
    const far = lens.crowd(new Crowd(90));
    far.flat = true;
    setRanges(far, this.sheet, [{ r: 1900, size: 2.6, y: -80, tint: 0x9a90b0 }, { r: 1150, size: 1.3, y: -60, tint: 0x8a8098 }]);
  }

  /** Rock, siege towers, fires, and the platform on the last wall. */
  private stage(still: Puffs, sheet: Sheet): void {
    const { lens, rng, bits } = this;
    const clay = new Clay();
    const D = DECK;
    const stone = { tint: 0xd8d0d4, low: 0x8a8088 };
    clay.box(D.x, D.y - 16, D.z, D.w, 16, D.d, skin.ashlar, { ...stone, top: skin.cobble });
    const [x0, x1, z0, z1] = [D.x - D.w / 2, D.x + D.w / 2, D.z - D.d / 2, D.z + D.d / 2];
    clay.box(D.x, D.y, z1 - 0.3, D.w, 0.75, 0.6, skin.ashlar, stone);
    clay.teeth([x0, D.y + 0.75, z1 - 0.3], [x1, D.y + 0.75, z1 - 0.3], skin.ashlar, { ...stone, high: 0.95, wide: 1.15, deep: 0.6, gap: 0.8 });
    clay.box(x1 - 0.3, D.y, D.z, 0.6, 0.5, D.d, skin.ashlar, stone);
    clay.teeth([x1 - 0.3, D.y + 0.5, z0], [x1 - 0.3, D.y + 0.5, z1], skin.ashlar, { ...stone, high: 0.8, wide: 1.1, deep: 0.6, gap: 1.2 });
    // What is left of their supplies
    for (const [x, z, w] of [[x0 + 1.2, z1 - 1.5, 1], [x0 + 2, z1 - 1.4, 0.8], [x1 - 1.8, z1 - 1.6, 1.1]] as const) clay.box(x, D.y, z, w, w * 0.8, w, skin.planks, { turn: x, m: 1.6 });
    // Crags on the mountain
    for (let i = 0; i < 420; i++) {
      const [x, z] = [rng.range(-330, PEAK.foot - 8), rng.range(60, 380)];
      if (Math.hypot(x - LEDGE.x, z - LEDGE.z) < 24) continue;
      const s = rng.range(1.6, 6.5) * (0.6 + smooth((PEAK.foot - x) / 120) * 0.8);
      clay.crag(x, high(x, z) - s * 1.5, z, s, s * rng.range(2.1, 3.4), skin.rock, i, { tint: 0xdcd6e2, low: 0x9a94a4, top: high(x, z) > 62 ? skin.snow : skin.rock });
    }
    // The rock on which one man stands
    clay.box(LEDGE.x - 0.8, LEDGE.y - 2, LEDGE.z - 0.6, 6, 5, 5, skin.rock, { turn: 0.5, taper: 0.7, tint: 0xd8d2e0, low: 0x7a7484, m: 4 });
    for (const [dx, dz, r, h] of [[-4, -3, 2.4, 5.4], [3.4, -3.6, 1.8, 3], [-3.6, 3.4, 2, 3.4], [2.8, 3.2, 1.5, 2.2]] as const) clay.crag(LEDGE.x + dx, LEDGE.y - 1, LEDGE.z + dz, r, h, skin.rock, Math.round(dx * 7), { tint: 0xd0cad8, low: 0x7a7484, m: 3 });
    // Towers the horde has built, as high as the walls
    for (const [x, z] of [[-52, 128], [46, 132], [-86, 118], [88, 122]] as const) {
      const h = 17;
      clay.box(x, 0, z, 6, h, 6, skin.planks, { taper: 0.8, tint: 0x8a6a60, low: 0x4a3430, m: 5 });
      for (const [dx, dz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]] as const) clay.drum(x + dx, h, z + dz, 0.24, 4, skin.dark, { n: 4, top: 0.2, tint: 0x7a5a58 });
      fire(still, bits, x, h + 0.4, z, 1.5, { smoke: 1.6 });
    }
    lens.solid(clay);
    // ---- Fires: a few near ones in the horde, many small ones as far as one can see, and great columns of smoke behind everything
    const until = T.above + 5;
    for (let i = 0; i < 44; i++) {
      const a = rng.range(0, 6.28);
      const r = rng.range(118, 330);
      const [x, z] = i < 20 ? [rng.range(-92, 92), rng.range(134, 330)] : [Math.cos(a) * r, Math.sin(a) * r];
      if (Math.abs(x) > 112) continue;
      fire(still, bits, x, high(x, z), z, rng.range(1.1, 2.2), { smoke: 0.7, until: i < 20 ? until : undefined, high: 7 });
    }
    for (let i = 0; i < 340; i++) {
      const [x, z] = [rng.range(-115, 118) * (1 + Math.max(0, i - 120) / 200), i % 3 ? rng.range(300, 760) : -rng.range(116, 500)];
      still.put(bits.light, { x, y: high(x, z) + 1.4, z, life: 1, loop: 2, from: rng.range(4, 9), to: 6, add: true, c0: 0xff6a24, a0: 0.55, birth: -i });
      still.put(bits.flame, { x, y: high(x, z) + 0.4, z, life: 1, loop: 2, from: rng.range(1.6, 3), to: 2.4, add: true, c0: 0xffffff, a0: 0.9, birth: -i });
    }
    for (let i = 0; i < 15; i++) {
      const a = -0.2 + (i / 15) * 6.6;
      const r = rng.range(420, 900);
      const [x, z] = [Math.cos(a) * r * 0.7, Math.sin(a) * r];
      still.put(bits.light, { x, y: 20, z, life: 1, loop: 2, from: 210, to: 210, add: true, c0: 0xd83c14, a0: 0.34, birth: -i });
      for (let n = 0; n < 9; n++) still.put(bits.smoke, { x: x + rng.range(-14, 14), y: 8, z, vx: 2, vy: 13, life: 24, birth: -((n + hash2(i, n, 3)) / 9) * 24, loop: 1, spin: rng.range(-0.5, 0.5), from: 26, to: 150, c0: 0x5a3a38, a0: 0.75, c1: 0x2c2434, a1: 0.5, wind: 2.2 });
    }
    lens.wind = [-1.6, 0, 0.6];
    // Ash that falls on the last wall
    for (let i = 0; i < 150; i++) still.put(bits.spark, { x: rng.range(2, 30), y: DECK.y + rng.range(5, 9), z: rng.range(12, 34), vx: -0.4, vy: -0.9, vz: 0.1, life: 9, birth: -rng.range(0, 9), loop: 1, from: 0.05, to: 0.05, c0: 0xc8b8b4, a0: 0.8, wind: 0.3, until: T.crest });
    // The fire they sit around. It is nearly out
    const f = { x: 15.5, y: D.y + 0.02, z: 21.3 };
    for (const [s, since, until2] of [[0.62, -1, 3.4], [0.44, 3.4, 6.4], [0.26, 6.4, T.crest]] as const) for (let i = 0; i < 3; i++) still.put(bits.flame, { x: f.x + (i - 1) * 0.16, y: f.y, z: f.z + i * 0.05, life: 1, loop: 2, birth: -i * 7, from: s * (1.5 - i * 0.25), to: s, add: true, c0: 0xffffff, a0: 0.95, since, until: until2 });
    for (let i = 0; i < 9; i++) still.put(bits.smoke, { x: f.x, y: f.y + 0.4, z: f.z, vx: 0.1, vy: 0.9, life: 5, birth: -i * 0.55, loop: 1, spin: 0.3, from: 0.3, to: 1.7, c0: 0x7a6a70, a0: 0.4, c1: 0x4a4450, a1: 0.2, wind: 0.25, until: T.crest });
    for (let i = 0; i < 12; i++) still.put(bits.spark, { x: f.x, y: f.y + 0.2, z: f.z, vx: rng.range(-0.3, 0.3), vy: 1.1, life: 2.6, birth: -i * 0.3, loop: 1, from: 0.05, to: 0.02, add: true, c0: 0xffc060, a0: 1, wind: 0.2, until: T.crest });
    void sheet;
  }

  private muster(cast: Troupe, weak: boolean): void {
    const { rng } = this;
    const k = (name: string): Kind => cast.kind(name);
    const near = (name: string): Kind => (weak ? k(name) : k(`near/${name}`));
    // ---- The horde in the field, one by one
    const kinds = ['hell_thrall', 'hell_thrall_2', 'hell_thrall', 'imp', 'imp', 'burning_legion', 'burning_legion', 'hell_thrall_2'];
    const n = many('dawn', 'demons');
    for (let i = 0; i < n; i++) {
      const brute = i % 61 === 0;
      const x0 = rng.range(-FIELD.x, FIELD.x);
      const z0 = FIELD.north + rng.next() ** 0.9 * (FIELD.south - FIELD.north);
      const close = Math.abs(z0 - 236) < 11 && x0 > 40;
      const name = brute ? 'pit_brute' : i % 23 === 0 ? 'infernal_hexer' : close ? rng.pick(['hell_thrall', 'burning_legion', 'imp']) : rng.pick(kinds);
      const u = unit(close && !brute && i % 23 ? near(name) : k(name), 'walk', x0, z0, -Math.PI / 2 + rng.range(-0.3, 0.3), { size: BIG * (brute ? 1.5 : rng.range(0.9, 1.15)), since: -rng.range(0, 4), rate: 0.35 });
      this.horde.push({ ...u, x0, z0, fate: rng.next(), seed: rng.range(0, 9), fell: -1, vx: 0, vy: 0, vz: 0, brute, east: this.ragged(z0, 1), west: this.ragged(z0, 4) });
    }
    // ---- And those far away, who only stand and wait: around the walls, and south to the end of the world
    const far = many('dawn', 'far');
    const herd = (this.south = this.lens.crowd(new Crowd(far + 60)));
    const ring = (this.ring = this.lens.crowd(new Crowd(Math.ceil(far * 0.5) + 60)));
    herd.flat = ring.flat = true;
    const farKinds = ['hell_thrall', 'burning_legion', 'imp', 'hell_thrall_3'].map((w) => k(`far/${w}`));
    for (let i = 0; i < far; i++) {
      const m = farKinds[i % 4]!.walk!;
      let [x, z] = [0, 0];
      const where = rng.next();
      if (where < 0.24) {
        // In the outer rings and close around the walls
        const a = rng.range(0, 6.28);
        const r = rng.range(110, 150);
        [x, z] = [Math.cos(a) * r * 0.86, Math.sin(a) * r];
        if (z > 116 || Math.abs(x) > 119) continue;
      } else if (where < 0.42) [x, z] = [rng.range(-116, 118), -rng.range(112, 520)];
      else {
        z = FIELD.south - 60 + rng.next() ** 1.15 * 460;
        x = rng.range(-1, 1) * (118 + Math.sin(z * 0.05) * 9 + Math.max(0, z - 300) * 0.62);
        if (z < FIELD.south && Math.abs(x) < FIELD.x) continue;
      }
      const facing = Math.atan2(-z, -x);
      const back = Math.sin(facing) < -0.4;
      (z < 130 ? ring : herd).put(back ? m.u : Math.sin(facing) > 0.4 ? m.d : m.s, x, 0, z, { fps: m.fps * rng.range(0.3, 0.6), phase: rng.range(0, 9), size: BIG * rng.range(0.92, 1.2), flip: Math.cos(facing) < 0, tint: rng.pick([0xffffff, 0xd8c8c8, 0xb8a0a4]) });
    }
    // Banners of torn cloth over the horde
    for (let i = 0; i < 46; i++) (i < 26 ? herd : ring).put(this.flags.demon!, rng.range(-100, 100), 0, i < 26 ? rng.range(330, 560) : -rng.range(116, 260), { fps: 6, phase: i, size: rng.range(1.1, 1.5) });
    // Shoulder to shoulder between the two slopes
    const field = many('dawn', 'field');
    const spots = Array.from({ length: field }, () => ({ x: rng.range(-FIELD.x, FIELD.x), z: rng.range(FIELD.north - 4, FIELD.south + 2), m: rng.int(0, 3), fps: rng.range(0.3, 0.7), phase: rng.range(0, 9), size: BIG * rng.range(0.9, 1.2), tint: rng.pick([0xffffff, 0xe0d0d0, 0xc0a8ac]) }));
    for (const [n, from, to] of [[0, 0, T.valley], [1, T.valley, T.hit2 - 2], [2, T.hit2 - 2, T.gate]] as const) {
      const c = this.lens.crowd(new Crowd(field + 20));
      c.flat = settings.quality !== 'high';
      for (const q of spots) {
        const m = farKinds[q.m]!.walk!;
        c.put(n ? m.s : m.u, q.x, 0, q.z, { fps: m.fps * q.fps * (n ? 2 : 1), phase: q.phase, size: q.size, tint: q.tint, flip: n === 2 && q.x < -6 });
      }
      for (let i = 0; i < 14; i++) c.put(this.flags.demon!, ((i * 37) % 180) - 90, 0, 140 + ((i * 71) % 180), { fps: 6, phase: i, size: 1.25 });
      this.mass.push({ c, from, to });
    }

    // ---- Reichtonia: banners first, then the horses, then block after block
    const add = (name: Kind, east: boolean, o: Partial<Soldier> & { hx: number; hz: number }): void => {
      const u = unit(name, 'walk', o.hx, o.hz, east ? Math.PI : 0, { size: BIG, since: -rng.range(0, 3) });
      this.army.push({ ...u, rank: 0, v: 10, go: T.charge, up: 0, east, there: false, flag: null, horse: false, seed: rng.range(0, 9), ...o });
    };
    const reich = many('dawn', 'reichtonia');
    const [flags, horses] = [Math.round(reich * 0.07), Math.round(reich * 0.26)];
    const [north, south] = [FIELD.north + 6, FIELD.south - 6];
    const across = (i: number, all: number): number => north + ((i + 0.5) / all) * (south - north);
    for (let i = 0; i < flags; i++) add(k(i % 2 ? 'film_legion' : 'film_legion_b'), true, { hx: HILL.crest - 11 + rng.range(-1, 1), hz: across(i, flags) + rng.range(-0.6, 0.6), rank: 9 + rng.range(0, 6), v: 10.4, go: T.charge + 0.7, flag: this.flags.empire! });
    for (let i = 0; i < horses; i++) {
      const z = across(i % Math.ceil(horses / 3), Math.ceil(horses / 3)) + rng.range(-1.4, 1.4);
      const row = Math.floor(i / Math.ceil(horses / 3));
      const close = Math.abs(z - 236) < 11;
      add((close ? near : k)(i % 4 ? 'rider_a' : 'rider_b'), true, { hx: HILL.crest - 5 + row * 6 + rng.range(-1, 1), hz: z, rank: row * 4.4 + rng.range(-1.6, 1.6), v: rng.range(13.6, 15.4), go: T.charge + row * 0.22 + rng.range(0, 0.25), horse: true });
    }
    // Blocks of ten by six, with a standard in the middle of each
    const foot = reich - flags - horses;
    for (let i = 0; i < foot; i++) {
      const block = Math.floor(i / 60);
      const [col, row] = [i % 10, Math.floor((i % 60) / 10)];
      const cols = 9;
      const z = north + 10 + (block % cols) * ((south - north - 20) / (cols - 1)) + (col - 4.5) * 1.75;
      const deep = Math.floor(block / cols);
      const mid = i % 60 === 25;
      const close = Math.abs(z - 236) < 11 && row < 2 && deep === 0;
      add(close ? near('film_legion') : k(i % 3 ? 'film_legion' : 'film_legion_b'), true, { hx: HILL.crest + 15 + deep * 17 + row * 2.1, hz: z, rank: 13 + deep * 13 + row * 2.1 + rng.range(-0.4, 0.4), v: 10.2, go: T.charge + 0.5 + deep * 0.5, flag: mid ? this.flags.empire! : null, seed: 0, since: 0 });
    }
    // ---- Aeriador and the dwarves: through five clefts in the rock, and then in one line
    const allies = many('dawn', 'allies');
    for (let i = 0; i < allies; i++) {
      const cleft = i % 5;
      const wave = Math.floor((i / allies) * 8);
      const z = across(i * 7.31 % allies, allies) + rng.range(-1, 1);
      const cz = 146 + cleft * 40 + rng.range(-7, 7);
      const dwarf = i % 10 < 5;
      const flagged = i % 21 === 0;
      add(k(dwarf ? (i % 4 ? 'dwarf_guard' : 'dwarf_guard_f') : i % 3 ? 'film_iron' : 'film_iron_f'), false, { hx: PEAK.crest - 6 - wave * 7 - rng.range(0, 5), hz: lerp(cz, z, 0.12), z0: z, rank: wave * 3.2 + rng.range(0, 3), v: rng.range(19.5, 22.5), go: T.pour + wave * 0.34 + rng.range(0, 0.5), flag: flagged ? this.flags[i % 42 ? 'dwarves' : 'aeriador']! : null } as Partial<Soldier> & { hx: number; hz: number });
    }
    // Behind those who can be told apart, as many again and more: they pour down the rock, and later stand behind the lines
    const masses = many('dawn', 'masses');
    const flood = (this.flood = this.lens.crowd(new Crowd(masses + 60)));
    flood.flat = true;
    const own = ['dwarf_guard', 'film_iron', 'dwarf_guard_f', 'film_iron_f'].map((w) => k(w).walk!);
    for (let i = 0; i < masses; i++) {
      const m = own[i % 4]!;
      flood.put(m.s, -290, 0, 146 + (i % 5) * 40 + rng.range(-10, 10) + Math.sin(i) * 3, { fps: m.fps * 1.2, phase: rng.range(0, 9), size: BIG * rng.range(0.94, 1.08), vx: rng.range(19, 22), wrap: 186 });
    }
    for (let i = 0; i < 40; i++) flood.put(this.flags[i % 2 ? 'dwarves' : 'aeriador']!, -290, 0, 146 + (i % 5) * 40 + rng.range(-9, 9), { fps: 8, phase: i * 0.21 + i, size: 1.5, vx: 20, wrap: 186 });
    for (const [east, names] of [[true, ['film_legion', 'film_legion_b']], [false, ['film_iron', 'dwarf_guard', 'film_iron_f', 'dwarf_guard_f']]] as const) for (const [clip, from, to] of [['walk', T.above, T.last + 0.5], ['cheer', T.last + 0.5, T.end + 9]] as const) {
      const c = this.lens.crowd(new Crowd(Math.ceil(masses * 0.5) + 60));
      for (let i = 0; i < masses * 0.5; i++) {
        const m = k(names[i % names.length]!)[clip]!;
        const deep = 10 + rng.next() ** 1.3 * (east ? 26 : 44);
        c.put(clip === 'cheer' ? (i % 3 ? m.u : m.d) : m.s, (east ? 1 : -1) * deep, 0, rng.range(FIELD.north + 4, FIELD.south - 6), { fps: m.fps * rng.range(0.6, 1), phase: rng.range(0, 9), size: BIG, flip: east && clip === 'walk' });
      }
      for (let i = 0; i < 26; i++) c.put(this.flags[east ? 'empire' : i % 2 ? 'dwarves' : 'aeriador']!, (east ? 1 : -1) * rng.range(8, 30), 0.6, rng.range(FIELD.north + 8, FIELD.south - 8), { fps: 8, phase: i * 1.3, size: 1.4 });
      this.lines.push({ c, east, from, to });
    }
    add(k('nolan/far'), false, { hx: PEAK.crest + 14, hz: 214, rank: -1.5, v: 20, go: T.pour, size: BIG * 1.15, glow: 0.12 });

    // ---- Wings over the city
    for (let i = 0; i < (weak ? 12 : 42); i++) this.wings.push({ u: unit(k('winged_fiend'), 'walk', 0, 0, 0, { size: rng.range(1.2, 2), since: -rng.range(0, 4) }), r: rng.range(30, 150), v: rng.range(0.12, 0.3) * (i % 2 ? 1 : -1), high: rng.range(34, 90), seed: rng.range(0, 9), x: rng.range(-40, 40), z: rng.range(20, 240) });

    // ---- The last defenders
    const D = DECK;
    const at = (name: string, clip: string, x: number, z: number, a: number, from: number, to: number, act?: (u: Unit, t: number) => void, size = 1): void => {
      this.deck.push({ u: unit(k(name), clip, x, z, a, { y: D.y - high(x, z), size, since: -rng.range(0, 2) }), from, to, do: act });
    };
    const S = Math.PI / 2;
    const N = -S;
    const sits = [T.close + 0.4, T.close + 0.1, T.close + 0.7];
    // The camera looks south: they look north, at the fire, and east is on the left
    at('ewan', 'sit', 13.25, 23.5, N, 0, T.close);
    at('ewan/turned', 'idle', 13.25, 23, 0, T.close, T.behind);
    at('decimus', 'sit', 17.8, 23.6, N, 0, T.close);
    at('aila', 'idle', 19.9, 22.6, N, 0, T.close, (u, t) => t > T.horn + 1 && (u.a = 0));
    at('boy', 'sit', 11.9, 23.9, N, 0, T.close);
    at('kneels', 'pray', 15.6, 24.4, N, 0, T.close);
    at('hurt', 'sit', 21.6, 24, N, 0, T.close);
    at('tired', 'sit', 10, 23.6, N, 0, T.close);
    at('watch', 'hold', 9.2, 25.2, S, 0, T.close);
    void sits;
    // From behind: all of them at the parapet
    for (const [name, z, x] of [['tired', 21.4, 22.6], ['ewan', 23.1, 22.9], ['watch', 27.2, 22.7], ['kneels', 25.8, 23], ['boy', 24.3, 22.9], ['decimus', 28.6, 22.4], ['watch', 19.7, 22.8]] as const) at(name === 'ewan' || name === 'decimus' || name === 'boy' ? (name === 'boy' ? 'boy' : 'watch') : name, 'idle', x, z, 0, T.behind, T.crest, undefined, name === 'boy' ? 1 : 1);
    this.deck.push({ u: unit(k('nolan'), 'idle', LEDGE.x, LEDGE.z, 0, { y: LEDGE.y + 3 - high(LEDGE.x, LEDGE.z), since: 0, size: 1.3 }), from: T.nolan, to: T.blast, do: (u, t) => t > T.nolan + 2.2 && play(u, 'cast', t, 0.6) });

    // ---- Those who come out of the gate
    const out = many('dawn', 'defenders');
    for (let i = 0; i < out; i++) {
      const lead = i < 2;
      const name = lead ? (i ? 'out/decimus' : 'out/ewan') : `out/${['highlander_a', 'highlander_b', 'highlander_f'][i % 3]!}`;
      this.guard.push({ u: unit(k(name), 'run', 0, 0, S, { size: 1.25, since: -rng.range(0, 2) }), v: rng.range(8.4, 10), go: T.open + 0.7 + (lead ? 0 : 0.2 + i * 0.03), x: lead ? (i ? 1.3 : -1) : rng.range(-1.9, 1.9) });
    }
    this.count.demons = this.horde.length + herd.count + ring.count + field;
    this.count.reichtonia = reich;
    this.count.allies = allies;
  }

  private script(): void {
    const { booth, cues } = this;
    const { sound } = booth;
    booth.music('silence');
    cues.push(
      [0.05, () => { sound.bed('horde', 0.22, 3); sound.bed('fire', 0.3, 2); sound.bed('wind', 0.3, 3); }],
      [T.sea, () => { sound.bed('horde', 1, 4); sound.bed('rumble', 0.8, 4); sound.drums('slow', 0.8); sound.choir([-12, -5, -4], 8, 1); }],
      // Silence. Then something nobody there has ever heard
      [T.faces - 0.4, () => { sound.hush(0.3); }],
      [T.horn, () => sound.horns('highland', 0.12)],
      [T.behind, () => { sound.horns('legion', 0.35); sound.bed('wind', 0.4, 1); }],
      [T.crest - 0.2, () => { booth.music('pincer'); sound.bed('rumble', 0.4, 4); sound.march(0.7); sound.drums('march', 0.6); }],
      [T.crest + 3.4, () => sound.horns('legion', 0.7)],
      [T.valley, () => { sound.march(1); sound.bed('horde', 0.7, 2); }],
      [T.sound, () => { sound.horns('legion', 1); sound.cheer(1, 2.6); this.shake(2); }],
      [T.charge, () => { sound.march(0); sound.drums('charge', 1); sound.bed('rumble', 1, 1); this.shake(4); }],
      [T.hit - 0.12, () => { sound.impact(1); this.shake(13); this.flash(0.5, 0.5); }],
      [T.hit + 0.6, () => { sound.clash(1); sound.impact(0.8); this.shake(8); }],
      [T.after, () => { sound.impact(0.7); this.shake(7); }],
      [T.after + 1.4, () => { sound.impact(0.6); this.shake(5); }],
      [T.nolan, () => { sound.clash(0.15); sound.drums('slow', 0.7); sound.bed('horde', 0.2, 0.5); sound.bed('wind', 0.8, 0.5); sound.bed('rumble', 0.2, 1); }],
      [T.nolan + 2.4, () => { sound.choir([0, 7, 12], 2.6, 1); this.flash(0.35, 0.7, [0.5, 0.75, 1]); }],
      [T.pour, () => { sound.horns('deep', 1); sound.cheer(1, 3); sound.drums('charge', 1); }],
      [T.hit2, () => { sound.impact(1); this.shake(12); this.flash(0.4, 0.4); sound.clash(1); }],
      [T.above + 0.8, () => sound.choir([-12, 0, 7, 12], 8, 1.2)],
      [T.above + 3, () => { sound.impact(0.5); this.shake(3); }],
      [T.above + 7, () => { sound.impact(1); this.shake(9); }],
      [T.gate, () => { sound.clash(0.5); sound.drums('slow', 0.9); }],
      [T.open, () => { sound.collapse(0.9, 0.5); this.shake(4); }],
      [T.open + 0.6, () => { sound.cheer(1.2, 3); sound.horns('highland', 0.9); sound.drums('charge', 1); }],
      [T.last, () => { sound.clash(0.4); sound.cheer(1, 4); sound.choir([0, 4, 7, 12], 7, 1.2); }],
      [T.last + 3.4, () => sound.cheer(0.8, 4)],
    );
    for (let i = 0; i < 9; i++) cues.push([T.blast + i * 0.31, () => this.powder(i)]);
    this.say(2.4, 'caption.nobody', 4.4);
    this.say(T.sea + 2.8, 'caption.horde', 3.8);
    this.say(T.crest + 2.2, 'caption.riders', 3.6);
    this.say(T.pour + 0.9, 'caption.dwarves', 4.6);
    this.say(T.above + 3.4, 'caption.pincer', 4.6);
  }

  /** Powder in the rock: a flash, a fountain of stones, and a cloud. */
  private powder(i: number): void {
    const { rng, quick, bits, time } = this;
    const [x, z] = [rng.range(-228, -178), 140 + ((i * 53) % 150)];
    const y = high(x, z) + 1;
    quick.put(bits.light, { x, y, z, life: 0.5, birth: time, from: 20, to: 74, add: true, c0: 0xffc070, a0: 1, c1: 0xff5a20, a1: 0.4 });
    for (let n = 0; n < 20; n++) quick.put(bits.smoke, { x: x + rng.range(-3, 3), y, z: z + rng.range(-3, 3), vx: rng.range(4, 26), vy: rng.range(6, 34), vz: rng.range(-14, 14), life: rng.range(2.4, 4.6), birth: time + rng.range(0, 0.12), spin: rng.range(-1, 1), from: 3, to: rng.range(14, 26), drag: 3.4, c0: n < 7 ? 0xffa850 : 0xb0a8b4, a0: 0.95, c1: 0x6a646e, a1: 0.6, wind: 1 });
    for (let n = 0; n < 16; n++) quick.put(bits.rock, { x, y, z, vx: rng.range(6, 34), vy: rng.range(12, 34), vz: rng.range(-16, 16), fall: -26, life: rng.range(2, 3.4), birth: time, spin: rng.range(-9, 9), from: rng.range(1, 3.6), to: 2.4, c0: 0xd8d0dc, a0: 1 });
    this.booth.sound.blast(0.5 + rng.next() * 0.5);
    this.shake(7);
  }

  // ---- While it runs ----

  /** How far each army has come. East is Reichtonia. */
  private readonly eastFront: Track = [[T.hit, FIELD.x + 2], [T.hit + 1.2, 88], [T.after + 1.6, 66], [T.nolan + 2, 54], [T.above + 1, 44], [T.above + 8.8, 7], [T.last, 2], [T.end, 2]];
  private readonly westFront: Track = [[T.hit2, -FIELD.x - 2], [T.hit2 + 1.6, -78], [T.above + 4, -46], [T.above + 8.8, -7], [T.last, -2], [T.end, -2]];
  /** Nobody stands in a straight line. */
  private ragged(z: number, seed: number): number {
    return (Math.sin(z * 0.16 + seed) + Math.sin(z * 0.41 + seed * 3) * 0.6 + Math.sin(z * 0.93 + seed) * 0.4) * 2.6;
  }

  private beat = 0;
  /** How far to both sides the camera sees at a distance of one. */
  private wide = 1;
  /** Is somebody anywhere near the picture? Generous, because of long shadows and because a mountain is high. */
  private near(u: Unit): boolean {
    const { eye, ahead, right } = this.now;
    const [x, z] = [u.x - eye[0], u.z - eye[2]];
    const front = x * ahead[0] - eye[1] * ahead[1] + z * ahead[2];
    return front > -26 && Math.abs(x * right[0] + z * right[2]) < Math.max(0, front) * this.wide + 44;
  }
  protected override step(dt: number): void {
    const { time: t, live, people, now, lens } = this;
    // A light that is nearly out, and later the blue of a blade
    lens.lamps.length = 0;
    if (t < T.crest) {
      const k = (t < 3.4 ? 1 : t < 6.4 ? 0.8 : 0.55) * (0.86 + Math.sin(t * 13) * 0.07 + Math.sin(t * 29 + 1) * 0.07);
      lens.lamps.push({ at: [15.5, DECK.y + 0.9, 21.1], r: 11, c: [1.9 * k, 0.95 * k, 0.42 * k] });
      // From below, where everything burns
      lens.lamps.push({ at: [15, DECK.y - 3, 44], r: 30, c: [0.5, 0.18, 0.1] });
    } else if (t > T.nolan && t < T.pour) {
      const k = smooth((t - T.nolan - 1.6) / 1.2);
      lens.lamps.push({ at: [LEDGE.x + 1.6, LEDGE.y + 6.4, LEDGE.z + 0.8], r: 3 + k * 6, c: [0.1 + k * 0.16, 0.2 + k * 0.42, 0.45 + k * 0.95] });
      if (k > 0.2 && this.rng.chance(dt * 26)) this.quick.put(this.bits.spark, { x: LEDGE.x + 1.2 + this.rng.range(-0.7, 0.7), y: LEDGE.y + 5.6, z: LEDGE.z + 0.6 + this.rng.range(-0.4, 0.4), vx: this.rng.range(-0.7, 0.7), vy: this.rng.range(0.8, 3), vz: 0, life: 1.4, birth: t, from: 0.12, to: 0.03, add: true, c0: 0x9ad8ff, a0: 1, c1: 0x3a7aff, a1: 0.8 });
    } else if (t > T.gate && t < T.last) {
      const k = smooth((t - T.open) / 0.8);
      lens.lamps.push({ at: [0, hill(22) + 4, 24], r: 26, c: [1.7 * k, 1.2 * k, 0.6 * k] });
    }
    this.wide = Math.tan((now.fov * Math.PI) / 360) * (lens.el.width / lens.el.height) * 1.2;
    people.clear();
    for (const d of this.deck) {
      if (t < d.from || t >= d.to) continue;
      d.do?.(d.u, t);
      show(people, d.u, t, now.right, now.ahead);
    }
    this.gate(t);
    live.clear();
    // Close to the last wall nobody sees the field, and in the mountain nobody sees the hill
    const inside = t > T.gate && t < T.last;
    const field = t > T.sea && !(t > T.faces && t < T.crest) && !inside;
    live.visible = field;
    this.ring.visible = t < T.gate;
    const edges = [t > T.hit2 ? along(this.westFront, t) : -999, t > T.hit ? along(this.eastFront, t) : 999] as const;
    this.south.edges = t > T.hit ? edges : null;
    this.south.visible = !inside;
    this.flood.visible = t > T.pour && t < T.above;
    this.flood.edges = [-999, PEAK.crest - 4 + (t - T.pour) * 21];
    for (const l of this.lines) {
      l.c.visible = t >= l.from && t < l.to && !inside;
      l.c.shift = [along(l.east ? this.eastFront : this.westFront, t), 0];
    }
    for (const m of this.mass) {
      m.c.visible = field && t >= m.from && t < m.to;
      m.c.edges = edges;
    }
    if (field) {
      this.demons(t, dt);
      this.soldiers(t, dt);
    } else if (inside && ++this.beat % 6 === 0) {
      // At the gate the battle is behind the camera. It goes on, and nobody has to draw it
      this.demons(t, dt * 6);
      live.clear();
    }
    if (t < T.faces || (t > T.valley && t < T.gate)) for (const w of this.wings) {
      const a = w.seed + t * w.v;
      const u = w.u;
      const flee = Math.max(0, t - T.hit2) * 11;
      [u.x, u.z] = [w.x + Math.cos(a) * w.r, w.z + Math.sin(a) * w.r + flee];
      u.y = w.high + Math.sin(t * 0.7 + w.seed) * 6 + flee * 0.3 - high(u.x, u.z);
      u.a = a + (w.v > 0 ? Math.PI / 2 : -Math.PI / 2);
      show(people, u, t, now.right, now.ahead);
    }
  }

  private demons(t: number, dt: number): void {
    const { rng, live, now } = this;
    const E = along(this.eastFront, t);
    const W = along(this.westFront, t);
    const [eastOn, westOn] = [t > T.hit - 0.1, t > T.hit2 - 0.1];
    for (const d of this.horde) {
      if (d.fell >= 0) {
        const age = t - d.fell;
        if (age > 6.5) continue;
        if (d.vy !== 0 || d.y > 0) {
          d.vy -= 24 * dt;
          d.y = Math.max(0, d.y + d.vy * dt);
          d.x += d.vx * dt;
          d.z += d.vz * dt;
          if (d.y <= 0) d.vy = d.vx = d.vz = 0;
        }
        d.alpha = 1 - smooth((age - 4) / 2.4);
        if (this.near(d)) show(live, d, t, now.right, now.ahead);
        continue;
      }
      const e = E + d.east;
      const w = W + d.west;
      // They stand where they stand until something pushes them
      let x = d.x0;
      const gapE = e - x;
      const gapW = x - w;
      if (eastOn && gapE < 0.6) {
        if (d.fate < 0.62 || d.x0 - e > 14) {
          this.strike(d, t, -1);
          continue;
        }
        x = d.x0 = e - rng.range(0.6, 5);
      }
      if (westOn && gapW < 0.6) {
        if (d.fate < 0.62 || w - d.x0 > 14) {
          this.strike(d, t, 1);
          continue;
        }
        x = d.x0 = w + rng.range(0.6, 5);
      }
      // Where both lines are close there is no room to live
      if (westOn && e - w < 46 && rng.chance(dt * (0.16 + (46 - (e - w)) * 0.012))) {
          this.strike(d, t, d.x0 > 0 ? -1 : 1);
          continue;
        }
      d.x += (x - d.x) * Math.min(1, dt * 7);
      d.z = d.z0;
      const near = Math.min(eastOn ? Math.abs(gapE) : 99, westOn ? Math.abs(gapW) : 99);
      if (t < T.crest) d.a = -Math.PI / 2 + Math.sin(d.seed * 3) * 0.3;
      else {
        // First some of them look round, then all of them
        const first = t > T.crest + 2 + d.seed * 0.5;
        const second = t > T.hit2 - 5 + d.seed * 0.4 && d.x < E * 0.4 - 6;
        d.a = second ? Math.PI : first ? 0 : -Math.PI / 2;
      }
      if (near < 4.5 && !d.brute) play(d, 'attack', t, 0.8, (t - d.since) * d.m.fps * d.rate > d.m.n + d.seed * 0.6);
      else play(d, 'walk', t, near < 18 ? 1.1 : 0.35);
      if (this.near(d)) show(live, d, t, now.right, now.ahead);
    }
  }
  /** One of them goes down, or up into the air. */
  private strike(d: Demon, t: number, way: number): void {
    const { rng } = this;
    d.fell = t;
    d.since = t;
    play(d, 'death', t, 0.9, true);
    if (d.fate > 0.42 || d.brute) {
      d.vx = way * rng.range(3, 13);
      d.vy = rng.range(4, 13);
      d.vz = rng.range(-3, 3);
      d.y = 0.1;
    }
    show(this.live, d, t, this.now.right, this.now.ahead);
    if (Math.hypot(d.x - this.now.eye[0], d.z - this.now.eye[2]) > 190 && rng.chance(0.6)) return;
    const y = high(d.x, d.z);
    if (rng.chance(0.55)) for (let i = 0; i < 4; i++) this.quick.put(this.bits.drop, { x: d.x, y: y + 2, z: d.z, vx: way * rng.range(1, 8), vy: rng.range(2, 8), vz: rng.range(-3, 3), fall: -18, life: 1, birth: t, from: 0.5, to: 0.3, c0: 0xb01820, a0: 1, c1: 0x6a0c14 });
    if (rng.chance(0.4)) this.quick.put(this.bits.dust, { x: d.x, y: y + 1, z: d.z, vx: way * 3, vy: 1.6, vz: 0, life: 1.8, birth: t, spin: rng.range(-1, 1), from: 2, to: 7, c0: 0xa8937a, a0: 0.7, c1: 0x8a7a70, a1: 0.4, drag: 2 });
  }

  private soldiers(t: number, dt: number): void {
    const { rng, live, now, quick, bits } = this;
    const seeEast = t >= T.crest && !(t > T.nolan && t < T.above - 2);
    const seeWest = t >= T.blast;
    const [E, W] = [along(this.eastFront, t), along(this.westFront, t)];
    for (const s of this.army) {
      if (s.east ? !seeEast : !seeWest) continue;
      const d = s.east ? -1 : 1;
      const z1 = (s as Soldier & { z0?: number }).z0 ?? s.hz;
      let x = s.hx;
      let run = 0;
      if (s.east && t < T.crest + 6) {
        // Up from behind the hill: the cloth first, then the helmets, then all of them
        x += 30 * (1 - clamp((t - T.crest + (s.flag ? 1.9 : s.horse ? 0.3 : -0.4)) / 4.8));
        run = x > s.hx + 0.1 ? 0.6 : 0;
      }
      if (t > s.go) {
        const speed = s.v * smooth((t - s.go) / 1.1 + 0.25);
        x = s.hx + d * (t - s.go) * speed;
        run = 1;
      }
      const front = (s.east ? E : W) + (s.ragged ??= this.ragged(z1, s.east ? 1 : 4));
      const goal = front - d * s.rank;
      const hit = s.east ? t > T.hit - 0.2 : t > T.hit2 - 0.2;
      // Before the clash the first line is simply as far as it has run
      const there = hit && (s.east ? x <= goal : x >= goal);
      if (there) {
        x = goal;
        s.there = true;
      } else if (hit && s.there) x = goal;
      s.x = x;
      const k = s.east ? smooth(Math.abs(x - s.hx) / 90) : smooth((Math.abs(x - s.hx) - 62) / 70);
      s.z = s.hz + (z1 - s.hz) * k;
      s.y = run > 0 && s.horse ? Math.abs(Math.sin(t * 9 + s.seed)) * 0.35 : 0;
      s.a = s.east ? Math.PI : 0;
      // When it is over they turn to the city, or to each other
      if (t > T.last && s.seed > 3) s.a = -Math.PI / 2 + Math.sin(s.seed * 7) * 1.2;
      const fights = there && s.rank < 6 && t < T.last + 1;
      if (t > T.last + 0.3 + s.seed * 0.2 && !s.horse) play(s, 'cheer', t, 0.7 + (s.seed % 1) * 0.5);
      else if (fights && !s.horse) play(s, 'attack', t, 0.85, (t - s.since) * s.m.fps * s.rate > s.m.n + s.seed * 0.3);
      else play(s, run > 0 && !there ? 'walk' : there && s.horse ? 'walk' : 'idle', t, run > 0 && !there ? (s.horse ? 1.15 : 1.25) : 0.6);
      // Nobody is drawn who is behind the camera
      if (!this.near(s)) continue;
      show(live, s, t, now.right, now.ahead);
      if (s.flag) live.put(s.flag, s.x - d * 0.4, s.y + 0.8 * BIG, s.z - 0.05, { fps: 8, phase: s.seed * 3 + s.hz, size: 1.35, flip: s.east !== now.right[0] > 0, shadow: 0.6 });
      // Dust under hooves and boots
      if (run === 1 && !there && rng.chance(dt * (s.horse ? 2.2 : 0.7))) quick.put(bits.dust, { x: s.x - d, y: high(s.x, s.z) + 0.5, z: s.z, vx: -d * 2.4, vy: 1.4, vz: 0, life: 2, birth: t, spin: rng.range(-1, 1), from: 1.4, to: 6.5, c0: s.east ? 0xc8a878 : 0xc8c8d4, a0: 0.62, c1: 0xa89880, a1: 0.35, drag: 1.4, wind: 0.6 });
    }
    // Where the lines meet there is always something in the air
    for (const [on, track, seed, d] of [[t > T.hit, this.eastFront, 1, 1], [t > T.hit2, this.westFront, 4, -1]] as const) if (on && t < T.end - 1) for (let i = 0; i < 4; i++) if (rng.chance(dt * 15)) {
      const z = rng.range(FIELD.north, FIELD.south);
      const x = along(track, t) + this.ragged(z, seed) + rng.range(-2, 2);
      const y = high(x, z);
      if (i < 2) quick.put(bits.dust, { x, y: y + 1, z, vx: -d * 3, vy: 3, vz: 0, life: 2.4, birth: t, spin: 0.6, from: 2.6, to: 9, c0: 0xb89a78, a0: 0.6, c1: 0x8a7a70, a1: 0.35, drag: 1.6, wind: 0.6 });
      else quick.put(bits.spark, { x, y: y + 2.4, z, vx: rng.range(-4, 4), vy: rng.range(2, 6), vz: rng.range(-3, 3), fall: -12, life: 0.7, birth: t, from: 0.4, to: 0.1, add: true, c0: 0xffe0a0, a0: 1, c1: 0xff8030 });
    }
  }

  /** The last gate opens, and everybody who can still stand comes out of it. */
  private gate(t: number): void {
    const { people, now, rng } = this;
    const door = this.set.doors.find((d) => Math.abs(d.a - Math.PI / 2) < 0.01 && d.r < 24)!;
    door.set(smooth((t - T.open) / 0.9));
    if (t > T.last) {
      // They have reached the others
      for (const [i, g] of this.guard.entries()) {
        const { u } = g;
        [u.x, u.z] = [((i * 7.3) % 26) - 13, 212 + ((i * 11.7) % 44)];
        u.y = 0;
        u.size = BIG;
        u.a = -Math.PI / 2 + (i % 3) * 0.9;
        play(u, 'cheer', t, 0.8);
        show(people, u, t, now.right, now.ahead);
        if (i % 8 === 0) people.put(this.sheet.get('flag'), u.x, 0.6, u.z, { fps: 8, phase: i, size: 1.5 });
      }
      return;
    }
    if (t < T.open) return;
    if (t < T.open + 0.12) for (let i = 0; i < 3; i++) this.quick.put(this.bits.dust, { x: rng.range(-3, 3), y: hill(22) + rng.range(0.4, 3), z: 23, vx: rng.range(-3, 3), vy: 1, vz: rng.range(2, 7), life: 2.4, birth: t, spin: 0.5, from: 1.2, to: 5, c0: 0xe8d0a0, a0: 0.6, c1: 0xa89880, a1: 0.3, drag: 2 });
    for (const g of this.guard) {
      const s = (t - g.go) * g.v;
      if (s < 0 || s > 40) continue;
      const { u } = g;
      u.z = 19.4 + s;
      u.x = g.x * (1 + smooth((s - 4) / 16) * 2.4);
      u.y = 0;
      show(people, u, t, now.right, now.ahead);
    }
  }
}
