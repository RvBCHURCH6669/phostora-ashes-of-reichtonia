import type { BuildingPlan } from '../art/buildings';
import { clouds } from '../art/noise';
import { studio } from '../art/studio';
import { hash2, Rng } from '../core/rng';
import { settings } from '../core/settings';
import { Clay } from './clay';
import { Crowd, Puffs } from './crowd';
import { drawRanges, setRanges } from './far';
import { Film, many, type Shot, type Track } from './film';
import { PLAIN_MOOD, type Mood, type Solid } from './lens';
import { tree } from '../art/wilds';
import { clamp, lerp, rgb3, smooth, stand, type V3 } from './maths';
import { show, side, Troupe, unit, type Kind, type Unit } from './people';
import { bitsOf, drawBits, fire, halve, type Bits } from './shapes';
import { Sheet } from './sheet';
import { HULL, trireme, type Ship } from './ships';
import { skin, skins, SKIN } from './skins';

// Tripolis in its last night. The quay runs from west to east at z = 0, the sea lies south of it, and the city climbs up to
// the great temple in the north. East of the walls lies open land, and the road on which whoever could walk has left. In metres.

const HILL = { x: 46, z: -300, r: 130, high: 58 };
/** How far the land goes, from west to east. */
const WIDE = 1900;
/** Moments of the film, in seconds. */
const T = { rise: 4.2, city: 9.2, shore: 13, edge: 17.6, gate: 20.6, road: 24, end: 29 } as const;
/** The gate in the eastern wall, and the road out of it: two straight pieces. */
const GATE = { x: 338, z: -192 };
const ROAD = [[GATE.x - 26, GATE.z - 2], [GATE.x + 4, GATE.z], [650, -178], [1120, -214]] as const;
/** Where the hero stands on the ship: at the rail of the stern. */
const HERO = { u: -12.3, v: 0.2 };
const TOWERS = [[-58, -15, 7.6], [82, -16, 10.4], [-150, -70, 12.2], [214, -120, 16.4], [-60, -190, 14.2], [262, -236, 21.4]] as const;

/** Where the road is, that far east. */
function roadAt(x: number): number {
  for (let i = 1; i < ROAD.length; i++) if (x < ROAD[i]![0] || i === ROAD.length - 1) return lerp(ROAD[i - 1]![1], ROAD[i]![1], clamp((x - ROAD[i - 1]![0]) / (ROAD[i]![0] - ROAD[i - 1]![0])));
  return GATE.z;
}
function high(x: number, z: number): number {
  if (z > -3) return -7;
  // In the west there are cliffs. In the east the land is open, and only far off it rises again
  const coast = x < -330 ? smooth((-x - 330) / 60) : x > 330 ? smooth((x - 330) / 90) * smooth((Math.abs(z + 196) - 110) / 190) * 0.9 : 0;
  const waves = x > 330 ? smooth((x - 330) / 120) * (clouds(x * 0.011, z * 0.011, 7, 3) - 0.4) * 9 * smooth((Math.abs(z - roadAt(x)) - 8) / 40) : 0;
  let h = 1.6 + Math.max(0, -z - 20) * 0.088;
  h += HILL.high * smooth(1 - Math.hypot(x - HILL.x, (z - HILL.z) * 1.1) / HILL.r) * 1.05;
  h += waves;
  h += coast * (10 + clouds(x * 0.02, z * 0.02, 4, 3) * 46) * smooth(-z / 30);
  return h;
}
const NIGHT: Mood = {
  ...PLAIN_MOOD, sun: [0.1, 0.3, -0.95], sunlight: [0.86, 0.4, 0.19], sky: [0.25, 0.26, 0.46], earth: [0.3, 0.14, 0.13], fog: rgb3(0x241e3c), haze: rgb3(0x8a3c28), thick: 0.0008, low: 0.004,
  top: rgb3(0x0a0c22), mid: rgb3(0x1c1834), rim: rgb3(0x6a2c2c), cover: 0.46, lit: rgb3(0x8a3a30), dull: rgb3(0x1a1630), stars: 0.8, glow: 0.3, tear: [1.1, 0.24, 0.16],
  bloom: 1.1, blur: 0.85, edge: 0.65, rays: 0.3, rim2: 0.9, tint: [1.16, 1.14, 1.14], lift: [0.008, 0.002, 0.022], contrast: 1.12, colour: 1.08, shade: 0, shadow: 0, heat: 0.0005,
};
/** Outside the walls it is darker and colder. Only the city behind them gives light. */
const ROADSIDE: Mood = { ...NIGHT, sky: [0.24, 0.27, 0.44], sunlight: [0.78, 0.36, 0.18], sun: [-0.8, 0.3, 0.1], earth: [0.2, 0.14, 0.16], fog: rgb3(0x1a1c30), haze: rgb3(0x7a3626), thick: 0.0011, edge: 0.78 };
const AWAY: Mood = { ...ROADSIDE, fog: rgb3(0x10121f), haze: rgb3(0x4a2420), thick: 0.0019, edge: 0.9 };

/**
 * Tripolis, seen for the last time. One single move: from the shoulder of somebody at the rail, up and back until the whole city
 * burns in front of them, along the shore to its eastern wall, and out onto the road where whoever could walk is leaving.
 */
export class Tripolis extends Film {
  protected shots: readonly Shot[] = [];
  protected readonly moods = [[0, NIGHT], [T.edge - 1, NIGHT], [T.gate + 1.4, ROADSIDE], [T.end - 2, ROADSIDE], [T.end, AWAY]] as readonly (readonly [number, Mood])[];
  protected override fades: Track = [[0, 1], [1.1, 0], [T.end - 2, 0], [T.end - 0.25, 1]];
  private readonly rng = new Rng(19);
  private live!: Crowd;
  private quick!: Puffs;
  private bits!: Bits;
  private ships: { s: Ship; x: number; z: number; v: number; dx: number; turn: number }[] = [];
  private readonly aboard: { u: Unit; u0: number; v: number; a: number }[] = [];
  private readonly towers: { parts: { s: Solid; y: number; h: number }[]; x: number; z: number; at: number; lean: number; done: boolean }[] = [];
  private readonly near: { u: Unit; at: number; from: readonly [number, number, number]; to: readonly [number, number, number] }[] = [];

  async build(moved: () => void): Promise<void> {
    const { lens, rng } = this;
    const weak = settings.quality === 'low';
    const fine = settings.quality === 'high';
    const sheet = (this.sheet = new Sheet());
    const cast = new Troupe(sheet, moved);
    for (const who of ['imp', 'hell_thrall', 'hell_thrall_2', 'burning_legion']) cast.add(who, who, { walk: 'dsu' }, { ppm: 9, step: 2 });
    cast.add('winged_fiend', 'winged_fiend', { walk: 'dsu' }, { ppm: 12 }).add('near/winged_fiend', 'winged_fiend', { walk: 's' }, { ppm: 40, camera: 0.1 });
    const near = { ppm: fine ? 80 : 62, camera: 0.04, fine: true };
    for (const who of ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d']) cast.add(who, who, { idle: 'u' }, near);
    // Those who go by land
    const walkers = { ppm: fine ? 26 : 20, camera: 0.3 };
    for (const who of ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d', 'farm_woman', 'farm_elder', 'city_boy']) cast.add(`road/${who}`, who, { walk: 'dsu' }, walkers);
    cast.add('road/hurt', 'wounded', { limp: 'dsu' }, walkers).add('road/legion', 'film_legion', { walk: 'dsu', idle: 'dsu' }, walkers).add('road/wagon', 'wagon', { walk: 'dsu' }, { ...walkers, camera: 0.24 });
    cast.add('nolan', 'nolan', { idle: 'u' }, near).add('guard', 'azure_woman', { idle: 'u' }, near).add('decimus', 'decimus_armed_calm', { idle: 'u' }, near).add('joseph', 'joseph_hurt', { sit: 'u' }, near);
    if (this.booth.hero) cast.add('hero', this.booth.hero, { idle: 'u' }, near);
    drawBits(sheet);
    for (const kind of ['charred', 'pine'] as const) for (const look of [0, 1]) {
      const q = tree(kind, look);
      sheet.still(`tree/${kind}/${look}`, q, 15, q.ox, q.oy);
    }
    drawRanges(sheet, { rock: 0x6a4a58, shade: 0x241a2c, snow: 0x8a6a70, line: 1.2, rough: 0.7 }, 2);
    const plans: { key: string; plan: BuildingPlan; share: number }[] = [];
    const want = (key: string, style: BuildingPlan['style'], w: number, d: number, h: number, look: number, burn: number, share = 1): void => void plans.push({ key, plan: { style, w, d, h, look, burn }, share });
    for (const [i, [w, h]] of [[5, 3.2], [5, 3.2], [6, 3.4], [4.6, 3.2]].entries()) for (const b of [0, 1, 2]) want(`timber${i}${b}`, 'timber', w!, 4, h!, i, b);
    for (const i of [0, 1, 2]) for (const b of [0, 1, 2]) want(`insula${i}${b}`, 'insula', 8, 4, 5, i, b, 1.4);
    for (const i of [1, 2]) for (const b of [0, 1]) want(`row${i}${b}`, 'row', 7, 4, 3, i, b);
    want('temple', 'temple', 12, 6, 4.6, 3, 1, 0);
    want('temple2', 'temple', 12, 6, 4.6, 1, 0, 0);
    want('jail', 'jail', 16, 5, 4, 1, 0, 0);
    want('gate', 'gate', 13, 3, 5, 1, 2, 0);
    await Promise.all([cast.ready(), ...plans.map(async ({ key, plan }) => {
      const p = await studio.house(plan);
      const h = halve(p);
      sheet.still(`house/${key}`, h, 8, h.w / 2, p.oy / 2);
      moved();
    })]);
    lens.pictures(sheet);
    lens.materials(skins(), SKIN);
    const bits = (this.bits = bitsOf(sheet));
    moved();
    lens.ground({ x: -620, z: -700, w: WIDE, d: 704, high, paint: this.paint(), cells: { low: 130, medium: 190, high: 250 }[settings.quality], tear: 5, rock: 0.9 });
    lens.waters(-2600, -1500, 5600, 5200);
    lens.water = { deep: rgb3(0x0c1226), shallow: rgb3(0x1c2c54), glass: 0.9, glint: [1, 0.44, 0.2] };
    lens.wind = [3, 0, -1.6];
    const far = lens.crowd(new Crowd(60));
    far.flat = true;
    setRanges(far, sheet, [{ r: 1500, size: 2.2, y: -40, tint: 0x6a6088, from: Math.PI * 1.0, to: Math.PI * 2.0 }, { r: 930, size: 1, y: -60, tint: 0x6a5470, from: Math.PI * 1.02, to: Math.PI * 1.98 }], 2);

    // ---- House after house, up to the temple
    const town = lens.crowd(new Crowd(2600));
    town.flat = true;
    const still = lens.smoke(new Puffs(weak ? 1500 : 4600));
    const pool = plans.filter((p) => p.share > 0);
    const roofs: { x: number; z: number; y: number }[] = [];
    const n = many('tripolis', 'houses');
    const rows = Math.round(Math.sqrt(n) * 0.72);
    for (let j = 0; j < rows; j++) {
      const z = -15 - (j / rows) ** 1.04 * 400;
      const half = 330 - Math.max(0, j / rows - 0.6) * 190;
      const count = Math.round(n / rows);
      for (let i = 0; i < count; i++) {
        // Streets from the harbour up to the hill stay open
        const x = ((i + 0.5 + rng.range(-0.22, 0.22)) / count - 0.5) * 2 * half;
        if (Math.abs(x - 8) < 7 || Math.abs(x + 150) < 5 || Math.abs(x - 170) < 5 || Math.hypot(x - HILL.x, (z - HILL.z) * 1.2) < 34) continue;
        const p = rng.pick(pool);
        const zz = z + rng.range(-2.4, 2.4);
        town.put(sheet.get(`house/${p.key}`), x, 0, zz, { size: rng.range(1.5, 2), tint: rng.pick([0xffffff, 0xf0e0dc, 0xe0ccc8]) });
        roofs.push({ x, z: zz, y: 8 });
      }
    }
    for (const [key, x, z, s] of [['temple', HILL.x, HILL.z + 8, 5], ['temple2', HILL.x - 66, HILL.z + 44, 3], ['temple2', HILL.x + 68, HILL.z + 38, 2.8], ['jail', -80, -60, 2], ['gate', 8, -10, 2.1]] as const) town.put(sheet.get(`house/${key}`), x, 0, z, { size: s });

    this.stone(still);
    // ---- Everything burns
    const fires = many('tripolis', 'fires');
    for (let i = 0; i < fires; i++) {
      const r = roofs[Math.floor(hash2(i, 5, 3) * roofs.length)]!;
      const big = i % 9 === 0;
      fire(still, bits, r.x, high(r.x, r.z) + (big ? 3 : 5.5), r.z + 0.6, big ? rng.range(4.4, 7) : rng.range(1.8, 3.4), { smoke: big ? 1.6 : 0.5, high: big ? 15 : 9, sparks: big ? 4 : 1 });
    }
    for (let i = 0; i < 13; i++) {
      const [x, z] = [rng.range(-300, 300), rng.range(-400, -60)];
      still.put(bits.light, { x, y: high(x, z) + 12, z, life: 1, loop: 2, from: 130, to: 130, add: true, c0: 0xff5418, a0: 0.34, birth: -i });
      for (let q = 0; q < 10; q++) still.put(bits.smoke, { x: x + rng.range(-8, 8), y: high(x, z) + 8, z, vx: 1.5, vy: 13, life: 22, birth: -(q / 10) * 22 - i, loop: 1, spin: rng.range(-0.5, 0.5), from: 16, to: 110, c0: 0x6a3430, a0: 0.8, c1: 0x221a28, a1: 0.6, wind: 1.6 });
    }
    // ---- Thousands in the streets, and on the roofs
    const herd = lens.crowd(new Crowd(many('tripolis', 'demons')));
    herd.flat = true;
    const kinds = ['imp', 'hell_thrall', 'hell_thrall_2', 'burning_legion'];
    for (let i = 0; i < herd.most; i++) {
      const on = i % 4 === 0 ? roofs[Math.floor(rng.next() * roofs.length)]! : null;
      const quay = i % 5 === 1;
      const [x, z] = on ? [on.x + rng.range(-4, 4), on.z - 0.4] : quay ? [rng.range(-320, 320), rng.range(-10, -3.6)] : [rng.range(-320, 320), -12 - rng.next() * 400];
      const way = rng.pick(['d', 's', 'u'] as const);
      const m = cast.kind(kinds[i % 4]!).walk!;
      const flip = way === 's' && rng.chance(0.5);
      const v = on ? 0 : rng.range(1, 4);
      herd.put(m[quay ? 'd' : way], x, on ? on.y + rng.range(-2, 2) : 0, z, { fps: m.fps * rng.range(0.5, 1.2), phase: rng.range(0, 99), size: rng.range(1.6, 2.2), flip, tint: rng.pick([0xffffff, 0xe8c8c0, 0xc0a0a0]), ...(quay || on ? {} : way === 's' ? { vx: flip ? -v : v, wrap: 30 } : { vz: way === 'd' ? v : -v, wrap: 22 }) });
    }
    // ---- And over everything
    const air = lens.crowd(new Crowd(many('tripolis', 'wings')));
    air.flat = true;
    for (let i = 0; i < air.most; i++) {
      const a = rng.range(0, 6.283);
      const v = rng.range(9, 20);
      const m = cast.kind('winged_fiend').walk!;
      const s = side(a, [1, 0, 0], [0, 0, -1]);
      const [x, z] = [rng.range(-340, 340), rng.range(-430, 60)];
      air.put(m[s.way], x - Math.cos(a) * 160, rng.range(16, 90), z - Math.sin(a) * 160, { fps: m.fps, phase: rng.range(0, 99), size: rng.range(1.4, 2.6), flip: s.flip, vx: Math.cos(a) * v, vz: Math.sin(a) * v, wrap: 320 });
    }
    this.count.demons = herd.count;
    this.count.wings = air.count;
    this.count.houses = roofs.length;

    this.leave(still, cast, town);

    // ---- The ships that got away
    for (const [i, [x, z, v, dx]] of [[0, 62, 2.4, 0], [-62, 96, 2.8, -0.4], [58, 118, 3, 0.5], [-24, 168, 3.2, -0.2], [104, 190, 3.1, 0.6], [-120, 160, 3, -0.7]].entries()) this.ships.push({ s: trireme(lens, { hurt: i === 0 || i === 3 }), x: x!, z: z!, v: v!, dx: dx!, turn: -Math.PI / 2 + dx! * 0.14 });
    this.live = lens.crowd(new Crowd(400, true));
    this.live.flat = true;
    this.quick = lens.smoke(new Puffs(weak ? 300 : 900, true));
    // They stand at the stern and look back
    const k = (name: string): Kind => cast.kind(name);
    const N = -Math.PI / 2;
    for (const [name, u0, v] of [['nolan', -12.5, -1.3], ['citizen_b', -11.9, 2.35], ['citizen_a', -12.9, 1.75], ['guard', -5.8, -2.1], ['citizen_c', -6.6, 2.3], ['citizen_d', -4.4, -1], ['decimus', -11.2, -2.4]] as const) this.aboard.push({ u: unit(k(name), 'idle', 0, 0, N, { since: -rng.range(0, 3) }), u0, v, a: N });
    if (this.booth.hero) this.aboard.push({ u: unit(k('hero'), 'idle', 0, 0, N), u0: HERO.u, v: HERO.v, a: N });
    for (const [i, at] of [5.4, 8.6, 11.8, 14.6, 18.6].entries()) {
      const e = i % 2 ? 1 : -1;
      this.near.push({ u: unit(k('near/winged_fiend'), 'walk', 0, 0, e > 0 ? 0 : Math.PI, { size: 1.5 }), at, from: [-e * 26, 3 - i, -24], to: [e * 26, 5 + (i % 3) * 3, -17] });
    }
    this.shots = this.way();
    this.windows(still, roofs);
    this.script();
    moved();
  }

  /** Whoever could walk: families, carts, the hurt, and behind them the last of the legion, who hold the gate. */
  private leave(still: Puffs, cast: Troupe, town: Crowd): void {
    const { lens, rng, bits } = this;
    const road = lens.crowd(new Crowd(many('tripolis', 'refugees')));
    const legs = [[ROAD[1], ROAD[2]], [ROAD[2], ROAD[3]]] as const;
    const walkers = ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d', 'farm_woman', 'farm_elder', 'city_boy', 'citizen_a', 'citizen_b'];
    const step = (from: number): { x: number; z: number; dx: number; dz: number } => {
      // `from` is how far along, from the gate to the end
      const leg = legs[from < 0.5 ? 0 : 1]!;
      const k = (from % 0.5) * 2;
      const [a, b] = leg;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l };
    };
    const lamp = (x: number, z: number, up: number, vx: number, vz: number): void => {
      const y = high(x, z) + up;
      still.put(bits.flame, { x, y: y - 0.3, z: z + 0.06, vx, vz, life: 60, loop: 0, birth: 0, from: 1.1, to: 1.1, add: true, c0: 0xffffff, a0: 0.95 });
      still.put(bits.light, { x, y: y + 0.4, z, vx, vz, life: 60, loop: 0, birth: 0, from: 11, to: 11, add: true, c0: 0xff8a3a, a0: 0.4 });
    };
    for (let i = 0; i < road.most - 90; i++) {
      // Close together at the gate, and farther apart out in the country
      const p = step(rng.next() ** 1.5 * 0.96);
      const hurt = i % 13 === 5;
      const cart = i % 41 === 7;
      const kind = cast.kind(cart ? 'road/wagon' : hurt ? 'road/hurt' : `road/${rng.pick(walkers)}`);
      const m = cart || !hurt ? kind.walk! : kind.limp!;
      const off = cart ? rng.range(-1.2, 1.2) : rng.range(-1, 1) * (3.4 + rng.next() * 3.2);
      const v = cart ? 1 : hurt ? 0.75 : rng.range(1, 1.7);
      const way = rng.chance(0.86) ? 'd' : 's';
      const [x, z] = [p.x - p.dz * off, p.z + p.dx * off];
      road.put(m[cart ? 'd' : way], x, 0, z, { fps: m.fps * (v / 1.7), phase: rng.range(0, 99), size: 1.25, tint: rng.pick([0xe8dcd4, 0xd0c4c0, 0xf0e4d8, 0xc0b4b8]), vx: p.dx * v, vz: p.dz * v, wrap: 70 });
      if (i % 15 === 3) lamp(x, z, 2.3, p.dx * v, p.dz * v);
    }
    // ---- The rear: two ranks between the gate and the last of the people, and some with torches on the towers
    const men = cast.kind('road/legion');
    for (let i = 0; i < 74; i++) {
      const row = i % 3;
      const [x, z] = [GATE.x + 15 + row * 2.6 + rng.range(-0.4, 0.4), GATE.z - 15 + (i / 74) * 30 + rng.range(-0.4, 0.4)];
      if (Math.abs(z - GATE.z) < 3.4) continue;
      road.put(men.idle!.u, x, 0, z, { fps: men.idle!.fps, phase: rng.range(0, 99), size: 1.3 });
      if (i % 9 === 4) lamp(x + 0.6, z, 2.9, 0, 0);
    }
    for (const q of [-9, 9]) fire(still, bits, GATE.x, high(GATE.x, GATE.z + q) + 24.6, GATE.z + q, 1.6, { smoke: 0.4, high: 12 });
    // ---- Trees without leaves, and farms that burn far out
    for (let i = 0; i < 260; i++) {
      const [x, z] = [rng.range(372, 1240), rng.range(-620, -24)];
      if (Math.abs(z - roadAt(x)) < 16) continue;
      const near = Math.abs(z - roadAt(x)) < 60;
      town.put(this.sheet!.get(`tree/${near || i % 3 ? 'charred' : 'pine'}/${i % 2}`), x, -0.3, z, { size: rng.range(1.3, 2.3), tint: 0xa8a0a4 });
    }
    for (const [x, z, k] of [[470, -290, 0], [560, -92, 1], [742, -316, 2], [860, -110, 0]] as const) {
      town.put(this.sheet!.get(`house/timber${k}1`), x, 0, z, { size: 1.9 });
      fire(still, bits, x, high(x, z) + 5, z + 0.6, 3.4, { smoke: 1.2, high: 15, sparks: 2 });
    }
  }
  private sheet: Sheet | null = null;

  /** Lamps behind the windows of the houses that do not burn yet. One after the other they go out. */
  private windows(still: Puffs, roofs: readonly { x: number; z: number }[]): void {
    const { rng, bits } = this;
    const n = settings.quality === 'low' ? 70 : 190;
    for (let i = 0; i < n; i++) {
      const r = rng.pick(roofs);
      const until = rng.range(T.rise, T.edge);
      const [x, y, z] = [r.x + rng.range(-3.4, 3.4), high(r.x, r.z) + rng.range(2.4, 6.4), r.z + 0.5];
      still.put(bits.spark, { x, y, z, life: 1, loop: 2, from: 1, to: 1, add: true, c0: 0xffd890, a0: 1, until });
      still.put(bits.light, { x, y, z: z + 0.1, life: 1, loop: 2, from: 5, to: 5, add: true, c0: 0xffb050, a0: 0.3, until });
    }
  }
  /** The way of the camera. It begins where the hero stands, and the ship does not stand still. */
  private way(): readonly Shot[] {
    const ship = this.ships[0]!;
    // From the feet of the hero: to the side, up, and back towards the bow
    const near = (t: number, side: number, up: number, back: number): V3 => {
      ship.s.put(ship.x + ship.dx * t, ship.z + ship.v * t, ship.turn, t + ship.x, 1);
      const p = ship.s.on(HERO.u, HERO.v);
      return [p[0] + side, p[1] + up, p[2] + back];
    };
    return [{ long: T.end, sway: 1.1, lean: 0.06, keys: [
      // Close behind a shoulder
      { at: 0, eye: near(0, 0.75, 1.85, 2.7), aim: near(0, -0.3, 1.55, -2), fov: 38 },
      { at: 2, eye: near(2, 0.95, 2, 3.2), aim: near(2, -0.25, 1.45, -4), fov: 39 },
      // Up and back, past the sail, until all of it is there
      { at: 3.3, eye: near(3.3, 2.4, 3, 4.9), aim: near(3.3, -0.5, 1.2, -8), fov: 41 },
      { at: T.rise + 0.5, eye: near(T.rise + 0.5, 5.4, 5.6, 8.6), aim: near(T.rise + 0.5, -0.8, 1.8, -16), fov: 44 },
      { at: 6.7, eye: [14, 16, 93], aim: [-1, 10, 0], fov: 46 },
      { at: T.city, eye: [22, 40, 158], aim: [6, 18, -70], fov: 50 },
      { at: 11.2, eye: [48, 50, 176], aim: [20, 20, -90], fov: 50 },
      // Along the shore, to where the city ends
      { at: T.shore, eye: [122, 54, 160], aim: [70, 18, -96], fov: 50 },
      { at: 15.4, eye: [272, 62, 92], aim: [168, 16, -120], fov: 50 },
      { at: T.edge, eye: [404, 68, -14], aim: [248, 18, -160], fov: 50 },
      // Over the wall, to the gate, and down to those who come out of it
      { at: T.gate, eye: [486, 52, -126], aim: [322, 22, -198], fov: 48 },
      { at: 22.4, eye: [540, 43, -158], aim: [366, 18, -194], fov: 47 },
      { at: T.road, eye: [610, 42, -164], aim: [420, 14, -190], fov: 47 },
      { at: 26.6, eye: [752, 62, -166], aim: [520, 10, -188], fov: 48 },
      { at: T.end, eye: [930, 104, -170], aim: [640, 8, -192], fov: 48 },
    ] }];
  }

  private paint(): HTMLCanvasElement {
    const { rng } = this;
    const el = document.createElement('canvas');
    const k = settings.quality === 'high' ? 1.3 : 0.8;
    el.width = Math.round(WIDE * k);
    el.height = Math.round(704 * k);
    const g = el.getContext('2d', { willReadFrequently: true })!;
    g.setTransform(k, 0, 0, k, 620 * k, 700 * k);
    g.fillStyle = '#5a4442';
    g.fillRect(-620, -700, WIDE, 704);
    // Beyond the walls: fields and dead grass
    g.fillStyle = '#3c4232';
    g.fillRect(344, -700, WIDE, 704);
    for (let i = 0; i < 1100; i++) {
      g.globalAlpha = rng.range(0.15, 0.45);
      g.fillStyle = rng.pick(['#2c3226', '#4c503a', '#584e38', '#343a2c', '#46402e']);
      g.beginPath();
      g.ellipse(rng.range(350, WIDE - 620), rng.range(-700, 0), rng.range(6, 34), rng.range(3, 14), rng.range(0, 3), 0, 7);
      g.fill();
    }
    for (let i = 0; i < 900; i++) {
      g.globalAlpha = rng.range(0.15, 0.5);
      g.fillStyle = rng.pick(['#3a2a2c', '#6a5048', '#2a2024', '#7a5c50', '#4a3638']);
      g.beginPath();
      g.ellipse(rng.range(-620, 336), rng.range(-700, 4), rng.range(4, 24), rng.range(3, 12), rng.range(0, 3), 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#8a7068';
    for (const [x, w] of [[8, 12], [-150, 7], [170, 7]] as const) {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(lerp(x, HILL.x, 0.6), -300);
      g.stroke();
    }
    // The road out into the country, trodden by everybody who is on it
    for (const [w, c] of [[17, '#4a4034'], [11, '#6a5a48'], [5, '#7a6a54']] as const) {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.beginPath();
      for (const [i, [x, z]] of ROAD.entries()) g[i ? 'lineTo' : 'moveTo'](x, z);
      g.stroke();
    }
    g.fillStyle = '#9a8078';
    g.fillRect(-340, -11, 680, 14);
    return el;
  }

  /** The quay, the walls, and towers that do not stand much longer. */
  private stone(still: Puffs): void {
    const { lens, rng, bits } = this;
    const c = new Clay();
    const wall = { tint: 0xd8b8a8, low: 0x8a6a68 };
    for (let x = -340; x < 340; x += 10) c.quad([x, -3, -2.6], [x + 10, -3, -2.6], [x + 10, 1.9, -2.6], [x, 1.9, -2.6], skin.ashlar, { u: 2.5, v: 1.2, tint: 0xb8988c, low: 0x5a4448 });
    c.quad([-340, 1.9, -2.6], [340, 1.9, -2.6], [340, 1.9, -12], [-340, 1.9, -12], skin.cobble, { u: 100, v: 2.4, tint: 0xc8a8a0, n: [0, 1, 0] });
    // Piers, some of them on fire
    for (const x of [-250, -176, -96, -34, 44, 128, 206, 286]) {
      c.box(x, -2, 13, 6, 3.3, 32, skin.planks, { tint: 0xb89080 });
      if (Math.abs(x) > 40) fire(still, bits, x + rng.range(-1, 1), 1.4, rng.range(4, 24), rng.range(1.4, 2.6), { smoke: 0.8 });
    }
    // The walls on both sides
    for (const e of [-1, 1]) for (let i = 0; i < 13; i++) {
      const [x, z] = [e * (338 - Math.max(0, i - 6) * 12), -12 - i * 30];
      if (e > 0 && i === 6) {
        // The eastern gate: two towers, and an arch that is wide open
        for (const q of [-9, 9]) c.drum(x, high(x, GATE.z + q) - 3, GATE.z + q, 5, 27, skin.ashlar, { ...wall, cap: skin.cobble });
        c.box(x, high(x, GATE.z) + 9, GATE.z, 7, 9, 12, skin.ashlar, { ...wall, top: skin.cobble });
        c.box(x, high(x, z - 21) - 3, z - 21, 5, 17, 18, skin.ashlar, { ...wall, top: skin.cobble });
        continue;
      }
      c.box(x, high(x, z) - 3, z - 15, 5, 17, 30.4, skin.ashlar, { ...wall, top: skin.cobble });
      if (i % 3 === 0) c.drum(x, high(x, z) - 3, z, 5.4, 25, skin.ashlar, { ...wall, cap: skin.cobble });
    }
    // Columns before the great temple, and steps up to it
    for (let i = 0; i < 9; i++) c.box(HILL.x, high(HILL.x, HILL.z) - 6 + i * 0.7, HILL.z + 36 - i * 2.4, 60 - i * 2, 0.9, 3, skin.marble, { tint: 0xd8b8b0 });
    for (const e of [-1, 1]) for (let i = 0; i < 6; i++) c.drum(HILL.x + e * (30 + i * 7), high(HILL.x + e * (30 + i * 7), HILL.z + 22), HILL.z + 22, 1.3, 13, skin.marble, { n: 8, tint: 0xe8ccc0 });
    lens.solid(c);
    // ---- Five towers, each in three pieces
    for (const [x, z, at] of TOWERS) {
      const h = 46;
      const parts = [0, 1, 2].map((i) => {
        const p = new Clay();
        const r = 7.4 - i * 0.8;
        p.drum(0, 0, 0, r, h / 3 + 0.1, skin.castle, { ...wall, n: 12, top: 0.94 });
        if (i === 2) {
          p.drum(0, h / 3, 0, r * 1.14, 1.8, skin.ashlar, { ...wall, n: 12, cap: skin.cobble });
          for (let q = 0; q < 9; q++) p.box(Math.cos((q / 9) * 6.283) * r, h / 3 + 1.8, Math.sin((q / 9) * 6.283) * r, 1.8, 1.9, 0.8, skin.ashlar, { turn: -(q / 9) * 6.283 + Math.PI / 2, ...wall });
        }
        const y = high(x, z) - 2 + (i * h) / 3;
        return { s: lens.solid(p, stand(x, y, z)), y, h: h / 3 };
      });
      this.towers.push({ parts, x, z, at, lean: x > 0 ? 1 : -1, done: false });
      fire(still, bits, x, high(x, z) + h, z, 3, { until: at + 0.5, smoke: 1.2, high: 14 });
    }
  }

  private script(): void {
    const { booth, cues } = this;
    const { sound } = booth;
    cues.push(
      [0.05, () => { sound.bed('wind', 0.5, 1.5); sound.bed('sea', 0.55, 1.5); sound.bed('fire', 0.16, 2); sound.creak(1); }],
      [1.9, () => sound.creak(0.8)],
      [3.3, () => sound.cries(0.7)],
      [T.rise, () => { sound.bed('fire', 0.6, 4); sound.bed('horde', 0.34, 4); sound.bed('rumble', 0.6, 5); sound.bed('wind', 0.35, 3); }],
      [T.rise + 0.6, () => sound.bell(0.5, 196)],
      [6.9, () => sound.cries(1)],
      [T.city - 0.4, () => sound.bell(0.42, 220)],
      [10.9, () => sound.cries(0.9)],
      [T.shore, () => { sound.bed('sea', 0.25, 4); sound.bed('fire', 0.75, 3); sound.bell(0.34, 196); }],
      [T.edge - 1, () => { sound.bed('fire', 0.5, 3); sound.bed('crowd', 0.34, 3); sound.bed('horde', 0.2, 3); }],
      [T.gate, () => { sound.bed('sea', 0, 2); sound.bed('wind', 0.6, 4); sound.march(0.25); sound.bell(0.22, 196); }],
      [T.road + 1, () => { sound.bed('fire', 0.14, 3); sound.bed('horde', 0.05, 3); sound.bed('rumble', 0.25, 3); sound.march(0.12); }],
      [T.end - 1.6, () => { sound.march(0); sound.hush(1); }],
    );
    for (const [i, t] of this.towers.entries()) cues.push([t.at, () => { sound.collapse(2.6, 0.9 - i * 0.12); this.shake(6 - i * 0.8); }]);
    for (const n of this.near) cues.push([n.at - 0.1, () => sound.wing(0.9)]);
  }

  protected override step(): void {
    const { time: t, live, now, rng, quick, bits, lens } = this;
    live.clear();
    for (const q of this.ships) q.s.put(q.x + q.dx * t, q.z + q.v * t, q.turn, t + q.x, 1);
    // ---- On board
    if (t < T.shore + 2) for (const a of this.aboard) {
      const p = this.ships[0]!.s.on(a.u0, a.v);
      const u = a.u;
      [u.x, u.z] = [p[0], p[2]];
      u.y = p[1] - high(u.x, u.z);
      u.a = a.a;
      show(live, u, t, now.right, now.ahead);
    }
    lens.lamps.length = 0;
    const s = this.ships[0]!.s.on(-13, 0, 2);
    lens.lamps.push({ at: [s[0], s[1], s[2]], r: 9, c: [0.3, 0.17, 0.09] });
    // ---- Black wings that cut across the picture
    for (const n of this.near) {
      const k = (t - n.at) / 1;
      if (k < 0 || k > 1) continue;
      const { eye, right, ahead } = now;
      const at = [0, 1, 2].map((i) => lerp(n.from[i]!, n.to[i]!, k)) as [number, number, number];
      const u = n.u;
      u.x = eye[0] + right[0] * at[0] - ahead[0] * at[2];
      u.z = eye[2] + right[2] * at[0] - ahead[2] * at[2];
      u.y = eye[1] + at[1] - ahead[1] * at[2] - high(u.x, u.z);
      u.a = Math.atan2(right[2] * (n.to[0] - n.from[0]), right[0] * (n.to[0] - n.from[0]));
      u.tint = 0x3a2430;
      show(live, u, t, right, ahead);
    }
    // ---- The towers
    for (const w of this.towers) {
      const q = t - w.at;
      if (q < 0) continue;
      if (!w.done) {
        w.done = true;
        const y = high(w.x, w.z);
        for (let i = 0; i < 46; i++) quick.put(bits.smoke, { x: w.x + rng.range(-8, 8), y: y + rng.range(0, 8), z: w.z + rng.range(-6, 8), vx: rng.range(-9, 9), vy: rng.range(4, 16), vz: rng.range(-5, 9), life: rng.range(4, 8), birth: t + 0.7 + rng.range(0, 1.2), spin: rng.range(-0.6, 0.6), from: 5, to: rng.range(24, 44), c0: i % 4 ? 0xc09a88 : 0xff9a50, a0: 0.85, c1: 0x5a4448, a1: 0.5, drag: 1.8, wind: 1 });
        for (let i = 0; i < 26; i++) quick.put(bits.spark, { x: w.x, y: y + 20, z: w.z, vx: rng.range(-16, 16), vy: rng.range(4, 22), vz: rng.range(-12, 12), fall: -12, life: 3.4, birth: t + rng.range(0.3, 1.4), from: 1.1, to: 0.3, add: true, c0: 0xffc060, a0: 1, c1: 0xff4a18, a1: 0.9 });
      }
      for (const [i, p] of w.parts.entries()) {
        // The upper pieces lean out first, the lowest one only sinks
        const d = Math.max(0, q - (2 - i) * 0.32);
        const fall = Math.min(p.y + p.h + 8, 4.9 * d * d);
        const lean = clamp(d * (0.1 + i * 0.28), 0, 1.7) * w.lean;
        p.s.at = stand(w.x + w.lean * i * d * 3.4, p.y - fall, w.z + d * i, d * 0.2, 0, -lean);
        p.s.visible = fall < p.y + p.h + 7;
      }
    }
    void HULL;
  }
}
