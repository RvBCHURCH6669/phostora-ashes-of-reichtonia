import type { BuildingPlan } from '../art/buildings';
import { flying } from '../art/flags';
import { clouds } from '../art/noise';
import { studio } from '../art/studio';
import { tree } from '../art/wilds';
import { Rng } from '../core/rng';
import { settings } from '../core/settings';
import { story } from '../core/storyData';
import { Clay } from './clay';
import { Crowd, Puffs } from './crowd';
import { drawRanges, setRanges } from './far';
import { Film, many, type Key, type Shot, type Track } from './film';
import { PLAIN_MOOD, type Mood, type Solid } from './lens';
import { clamp, lerp, rgb3, smooth, stand, type V3 } from './maths';
import { Path } from './path';
import { play, show, Troupe, unit, type Kind, type Unit } from './people';
import { bitsOf, drawBits, fire, type Bits } from './shapes';
import { Sheet } from './sheet';
import { skin, skins, SKIN } from './skins';

// The old wall of the Highlanders, across the only pass there is. North of it lie a village and the horde, south of it the
// road winds down into the valley. The wall runs from west to east at z = 0. In metres.

const WALL = { high: 17, deep: 7, half: 82, gate: 5 };
const TOP = WALL.high;
const ROAD = new Path([[0, -260], [-6, -150], [4, -70], [0, -14], [0, 4], [0, 26], [-9, 52], [-22, 76], [-12, 104], [14, 128], [18, 156], [-4, 184], [-34, 206], [-48, 240], [-40, 290], [-60, 360]]);
/** Where on the road the wall stands. */
const GATE = (() => {
  let s = 0;
  while (ROAD.at(s).z < 4) s += 0.5;
  return s;
})();
/** Moments of the film, in seconds. */
const T = { above: 7, man: 16.4, cry: 18, sky: 23.6, dive: 27.6, blow: 28.7, take: 31.6, stoop: 33.4, raise: 34.9, crest: 38.6, break: 44.2, fall: 44.9, run: 50, end: 60.5 } as const;
const PACE = 12.5;

function high(x: number, z: number): number {
  const side = Math.max(0, Math.abs(x + Math.sin(z * 0.012) * 9) - 78);
  const k = smooth(side / 74);
  let h = z > 6 ? -(z - 6) * 0.105 : Math.min(7, -z * 0.016);
  h += k * 118 + Math.max(0, side - 74) * 0.5 + (clouds(x * 0.024, z * 0.024, 7, 4) - 0.5) * 46 * smooth(side / 34);
  // The snow lies in drifts, but not on the road and not where people built
  h += (clouds(x * 0.05, z * 0.05, 3, 2) - 0.5) * 2.4 * smooth((Math.abs(z) - 14) / 30) * smooth(side / 6 + 0.35);
  return h;
}

const DUSK: Mood = {
  ...PLAIN_MOOD, sun: [-0.72, 0.3, 0.5], sunlight: [0.78, 0.5, 0.34], sky: [0.36, 0.38, 0.52], earth: [0.3, 0.26, 0.3], fog: rgb3(0x6a6a84), haze: rgb3(0xd89a72), thick: 0.0021, low: 0.004, top: rgb3(0x2a3050), mid: rgb3(0x6a5a78), rim: rgb3(0xc08a72),
  cover: 0.4, lit: rgb3(0xd09a80), dull: rgb3(0x4a4660), glow: 0.5, bloom: 0.7, blur: 0.85, edge: 0.6, rays: 0.3, rim2: 0.6, tint: [1.02, 0.99, 1.02], lift: [0.006, 0.004, 0.02], contrast: 1.1, colour: 1.05, shadow: 0.35, long: 1,
};
/** The village burns, and what comes behind it lights up the clouds. */
const FIRE: Mood = { ...DUSK, sun: [0.1, 0.34, -0.9], sunlight: [0.95, 0.42, 0.2], sky: [0.34, 0.29, 0.4], earth: [0.3, 0.17, 0.14], fog: rgb3(0x5c3430), haze: rgb3(0xc0582c), thick: 0.0017, rim: rgb3(0xd85a24), mid: rgb3(0x5a2c34), top: rgb3(0x1c1a2c), lit: rgb3(0xb04c2e), dull: rgb3(0x30202a), rim2: 1.2, bloom: 1, rays: 0.5, glow: 0.3 };
const MAN: Mood = { ...FIRE, sky: [0.44, 0.38, 0.46], sunlight: [0.9, 0.44, 0.24], rim2: 1, blur: 1 };
const COLD: Mood = { ...MAN, sky: [0.3, 0.34, 0.46], sunlight: [0.62, 0.3, 0.2], earth: [0.16, 0.14, 0.2], rim: rgb3(0x8a3420), mid: rgb3(0x3a2634), colour: 0.72, contrast: 1.2, edge: 0.85 };
const RUSH: Mood = { ...FIRE, sun: [-0.5, 0.5, 0.6], sunlight: [0.62, 0.46, 0.36], sky: [0.56, 0.5, 0.54], fog: rgb3(0x8a7468), haze: rgb3(0xc08a60), thick: 0.0024, bloom: 0.6, colour: 0.98, rim2: 0.7 };

interface Chunk {
  s: Solid;
  x: number;
  y: number;
  z: number;
  /** When it breaks, and how it turns. */
  at: number;
  seed: number;
  high: boolean;
  down: boolean;
}

/** What the carts leave behind: a village, a wall that has never fallen, and the man who commanded it. */
export class Wall extends Film {
  /** Keys along the road: how far beyond the gate, how high, and what it looks at. */
  private static ride(s: number, up: number, back: number, aim: number, fov: number, side = 0): Key {
    const e = ROAD.at(GATE + s, side);
    const a = ROAD.at(GATE + s - back);
    return { eye: [e.x, high(e.x, e.z) + up, e.z], aim: [a.x, high(a.x, a.z) + aim, a.z], fov };
  }
  protected readonly shots: readonly Shot[] = [
    // In front of the carts, and then away from them, down the winding road and up into the air
    { long: T.above, ease: 'rush', sway: 1.2, lean: 0.1, near: 4, keys: [Wall.ride(41, 2, 26, 3.4, 32, 3.4), Wall.ride(52, 3.4, 42, 6, 38, 4), Wall.ride(74, 12, 74, 12, 44, 8), { eye: [26, 46, 168], aim: [0, 10, 0], fov: 46 }] },
    { long: T.man - T.above, ease: 'settle', sway: 0.8, lean: 0.35, keys: [{ eye: [26, 46, 168], aim: [0, 10, 0], fov: 46 }, { eye: [20, 78, 196], aim: [0, 6, -40], fov: 48 }, { eye: [8, 104, 214], aim: [0, 0, -80], fov: 50 }] },
    // One man
    { long: T.sky - T.man, ease: 'drift', sway: 1.3, lean: 0, keys: [{ eye: [-2.6, TOP + 0.9, 7.6], aim: [0.1, TOP + 2.1, -0.4], fov: 31 }, { eye: [-1.5, TOP + 0.8, 6.2], aim: [0.1, TOP + 2.25, -0.4], fov: 29 }, { eye: [-0.9, TOP + 0.75, 5.4], aim: [0.1, TOP + 2.35, -0.4], fov: 27 }] },
    // And something above him
    { long: T.dive - T.sky, ease: 'drift', sway: 1.2, lean: 0, keys: [{ eye: [-2.4, TOP + 1.3, 5.4], aim: [2.2, TOP + 7.4, -6], fov: 44 }, { eye: [-2.6, TOP + 1.2, 5.8], aim: [2, TOP + 6, -6], fov: 42 }] },
    { long: T.take - T.dive, ease: 'settle', sway: 1, lean: 0, keys: [{ eye: [-0.2, TOP + 1.5, 9.6], aim: [0.5, TOP + 1.9, -0.4], fov: 33 }, { eye: [-0.5, TOP + 1.25, 8.4], aim: [-0.1, TOP + 1.5, -0.4], fov: 31 }] },
    { long: T.crest - T.take, ease: 'drift', sway: 1.3, lean: 0, keys: [{ eye: [-3.4, TOP + 1.1, 7.6], aim: [-0.7, TOP + 1.3, -0.4], fov: 32 }, { eye: [-2.6, TOP + 0.7, 6.8], aim: [-1.2, TOP + 1.7, -0.4], fov: 32 }, { eye: [-1.9, TOP + 0.45, 6.2], aim: [-1.4, TOP + 2.5, -0.4], fov: 34 }] },
    // They come over the edge everywhere at once
    { long: T.break - T.crest, ease: 'soft', sway: 1, lean: 0.25, near: 4, keys: [{ eye: [-34, TOP + 9, 44], aim: [0, TOP - 2, -4], fov: 40 }, { eye: [-22, TOP + 11, 56], aim: [4, TOP - 7, -6], fov: 46 }, { eye: [-4, TOP + 9, 72], aim: [2, 4, 0], fov: 50 }] },
    // The wall that has never fallen
    { long: T.run - T.break, ease: 'drift', sway: 1.2, lean: 0.15, near: 4, keys: [{ eye: [20, 6, 88], aim: [-2, 11, 0], fov: 42 }, { eye: [15, 9, 100], aim: [0, 9, 0], fov: 45 }, { eye: [10, 14, 116], aim: [-2, 5, 10], fov: 47 }] },
    // Faster than the dust
    { long: T.end - T.run, ease: 'drift', sway: 1.6, lean: 0.05, near: 3.4, keys: [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const s = 96 + i * ((PACE * (T.end - T.run)) / 6);
      return Wall.ride(s, 1.7 + Math.sin(i * 1.4) * 0.5 + (i > 3 ? 0.6 : 0), 26 + i * 1.5, 7.5 - i * 0.5, 44 - i * 0.6, 1.7 - (i % 2) * 1.2);
    }) },
  ];
  protected readonly moods = [
    [0, DUSK], [3, DUSK], [T.above + 4, FIRE], [T.man - 0.01, FIRE], [T.man, MAN], [T.sky, MAN], [T.sky + 1.6, COLD], [T.crest - 0.01, COLD], [T.crest, { ...FIRE, sky: [0.44, 0.37, 0.46], sunlight: [1, 0.5, 0.26] }], [T.break - 0.01, FIRE], [T.break, RUSH], [T.end, RUSH],
  ] as readonly (readonly [number, Mood])[];
  protected override fades: Track = [[0, 1], [0.7, 0], [T.man - 0.1, 0], [T.man, 0.8], [T.man + 0.3, 0], [T.end - 0.25, 0], [T.end, 1]];
  protected override pace: Track = [[0, 1], [T.blow - 0.25, 1], [T.blow - 0.12, 0.28], [T.blow + 0.5, 0.26], [T.blow + 0.9, 1]];

  private readonly rng = new Rng(41);
  private live!: Crowd;
  private quick!: Puffs;
  private bits!: Bits;
  private flood!: Crowd;
  private after!: Crowd;
  private stain!: Solid;
  private readonly chunks: Chunk[] = [];
  private readonly line: { u: Unit; x: number; seed: number }[] = [];
  private readonly carts: { s: number; u: Unit; riders: { u: Unit; dx: number; up: number; back: number }[] }[] = [];
  private readonly wings: { u: Unit; seed: number; x: number; y: number; z: number; v: number }[] = [];
  private readonly climbers: { u: Unit; x: number; at: number; dx: number }[] = [];
  private fergus!: Unit;
  private body!: Unit;
  private head!: Unit;
  private angel!: Unit;

  async build(moved: () => void): Promise<void> {
    const { lens, rng } = this;
    const weak = settings.quality === 'low';
    const fine = settings.quality === 'high';
    const sheet = new Sheet();
    const cast = new Troupe(sheet, moved);
    const face = fine ? 88 : 68;
    const near = { ppm: face, camera: 0.02, fine: true };
    cast.add('fergus', 'fergus', { idle: 'dsu', cheer: 'd' }, near);
    cast.add('body', 'fergus_headless', { hurt: 'd', death: 's' }, near);
    cast.add('head', 'fergus_head', { idle: 'd' }, { ppm: face * 0.8, camera: 0.1 });
    cast.add('angel', 'fallen_angel', { idle: 'd', dive: 's', strike: 's', stand: 's', stoop: 'd', raise: 'd' }, { ppm: fine ? 50 : 38, camera: 0.04 });
    for (const who of ['highlander_a', 'highlander_b', 'highlander_f']) cast.add(who, who, { idle: 'du', attack: 'd' }, { ...near, ppm: face * 0.62 }).add(`small/${who}`, who, { idle: 'u', attack: 'u', death: 's' }, { ppm: 15, step: 2 });
    cast.add('small/fergus', 'fergus', { idle: 'u' }, { ppm: 15 });
    for (const who of ['hell_thrall', 'hell_thrall_2', 'burning_legion', 'imp']) cast.add(who, who, { walk: 'dus' }, { ppm: 20, step: 2 }).add(`far/${who}`, who, { walk: 'd' }, { ppm: 9, step: 2 });
    cast.add('winged_fiend', 'winged_fiend', { walk: 'dsu' }, { ppm: 16 });
    cast.add('wagon', 'wagon', { walk: 'd' }, { ppm: fine ? 46 : 36, camera: 0.1 });
    const rides = { ppm: fine ? 46 : 36, camera: 0.06, fine: true };
    if (this.booth.hero) cast.add('hero', this.booth.hero, { idle: 'u' }, rides);
    cast.add('ewan', 'ewan_calm', { idle: 'd' }, rides).add('decimus', 'decimus_armed_calm', { idle: 'u' }, rides).add('lucian', 'lucian_cart', { sit: 'd' }, rides);
    for (const who of ['citizen_a', 'citizen_b', 'citizen_c', 'farm_woman', 'highlander_calm']) cast.add(who, who, { sit: 'd' }, rides);
    drawBits(sheet);
    drawRanges(sheet, { rock: 0x8e8a9c, shade: 0x3c3c54, snow: 0xe4e6f2, line: 0.24, rough: 1 });
    sheet.frames('flag', Array.from({ length: 5 }, (_, i) => flying(i / 5, 'brandaria')), 13, 4);
    for (const look of [0, 1]) {
      const t = tree('snow', look);
      sheet.still(`tree/${look}`, t, 15, t.ox, t.oy);
    }
    const houses: [BuildingPlan['style'], number, number, number][] = [['blackhouse', 7, 4.2, 1.9], ['croft', 4, 4.4, 1.7], ['blackhouse', 6.6, 4.2, 1.9], ['kirk', 4.6, 5.2, 3], ['croft', 4.2, 4.4, 1.8]];
    await Promise.all([cast.ready(), ...houses.map(async ([style, w, d, h], i) => {
      const p = await studio.house({ style, w, d, h, look: i, burn: 1 });
      sheet.still(`house/${i}`, p, 16, p.w / 2, p.oy);
      moved();
    })]);
    lens.pictures(sheet);
    lens.materials(skins(), SKIN);
    const bits = (this.bits = bitsOf(sheet));
    moved();

    // ---- The pass
    lens.ground({ x: -330, z: -660, w: 660, d: 1100, high, paint: this.paint(), cells: { low: 120, medium: 180, high: 240 }[settings.quality], rock: 1, tear: 4 });
    const far = lens.crowd(new Crowd(60));
    far.flat = true;
    setRanges(far, sheet, [{ r: 1700, size: 2.9, y: -190, tint: 0xa89cb8 }, { r: 980, size: 1.7, y: -130, tint: 0x8c849c }]);
    const wood = lens.crowd(new Crowd(700));
    for (let i = 0; i < 620; i++) {
      const [x, z] = [rng.range(-130, 130), rng.range(14, 420)];
      if (Math.abs(x - this.roadAt(z)) < 8 + rng.range(0, 5) || (Math.sin(x * 0.07) + Math.cos(z * 0.05) < 0.2 && Math.abs(x) < 70)) continue;
      wood.put(sheet.get(`tree/${i % 2}`), x, -0.3, z, { size: rng.range(1.1, 1.9) });
    }
    const still = lens.smoke(new Puffs(weak ? 1400 : 3600));
    lens.wind = [2.2, 0, 1.4];
    // ---- The village. One roof after the other
    const town = lens.crowd(new Crowd(60));
    for (let i = 0; i < 26; i++) {
      const row = Math.floor(i / 2);
      const e = i % 2 ? 1 : -1;
      const z = -16 - row * 9 + rng.range(-2, 2);
      const x = this.roadAt(z) + e * (9 + rng.range(0, 7) + (row % 3) * 9);
      town.put(sheet.get(`house/${i === 9 ? 3 : i % 5 === 3 ? 0 : i % 5}`), x, 0, z, { size: 1.5 });
      const since = 2.2 + row * 0.55 + rng.range(0, 0.8);
      fire(still, bits, x + rng.range(-1, 1), high(x, z) + 2.6, z + 0.6, rng.range(1.7, 2.8), { since, smoke: 1.6, high: 10, sparks: 2 });
    }
    // ---- What comes behind it
    for (let i = 0; i < 12; i++) {
      const [x, z] = [rng.range(-70, 70), -rng.range(180, 600)];
      still.put(bits.light, { x, y: 14, z, life: 1, loop: 2, from: 150, to: 150, add: true, c0: 0xe04818, a0: 0.4, birth: -i });
      for (let n = 0; n < 8; n++) still.put(bits.smoke, { x: x + rng.range(-9, 9), y: 6, z, vx: 1, vy: 12, life: 20, birth: -(n / 8) * 20 - i, loop: 1, spin: rng.range(-0.5, 0.5), from: 18, to: 110, c0: 0x5a3432, a0: 0.75, c1: 0x2a2230, a1: 0.5, wind: 1.4 });
    }
    for (let i = 0; i < 150; i++) {
      const z = -rng.range(90, 560);
      still.put(bits.flame, { x: rng.range(-72, 72), y: high(0, z) + 0.6, z, life: 1, loop: 2, from: rng.range(1.5, 3), to: 2.2, add: true, c0: 0xffffff, a0: 0.9, birth: -i });
    }
    // Snow, and later ash among it
    for (let i = 0; i < (weak ? 260 : 900); i++) still.put(bits.spark, { x: rng.range(-60, 60), y: rng.range(10, 70), z: rng.range(-30, 210), vx: 0.6, vy: -3.4, vz: 0.6, life: 12, birth: -rng.range(0, 12), loop: 1, from: 0.12, to: 0.12, c0: 0xf0f2ff, a0: 0.8, wind: 0.5 });
    for (let i = 0; i < 160; i++) still.put(bits.spark, { x: rng.range(-9, 9), y: TOP + rng.range(3, 7), z: rng.range(-8, 7), vx: 0.5, vy: -1.3, vz: 0.3, life: 5, birth: -rng.range(0, 5), loop: 1, from: 0.05, to: 0.05, c0: i % 3 ? 0xf4f4ff : 0xffa060, a0: 0.9, wind: 0.3 });

    this.raise();
    moved();
    this.muster(cast, sheet);
    this.script();
    moved();
  }
  private roadAt(z: number): number {
    let [low, top] = [0, ROAD.long];
    for (let i = 0; i < 18; i++) {
      const m = (low + top) / 2;
      if (ROAD.at(m).z < z) low = m;
      else top = m;
    }
    return ROAD.at(low).x;
  }

  private paint(): HTMLCanvasElement {
    const { rng } = this;
    const el = document.createElement('canvas');
    const k = settings.quality === 'high' ? 1.7 : 1;
    el.width = Math.round(660 * k);
    el.height = Math.round(1100 * k);
    const g = el.getContext('2d', { willReadFrequently: true })!;
    g.setTransform(k, 0, 0, k, 330 * k, 660 * k);
    g.fillStyle = '#c4c8d8';
    g.fillRect(-330, -660, 660, 1100);
    const spot = (x: number, z: number, r: number, c: string, a: number): void => {
      g.globalAlpha = a;
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, z, r, r * rng.range(0.4, 0.8), rng.range(0, 3), 0, 7);
      g.fill();
    };
    for (let i = 0; i < 1500; i++) {
      const [x, z] = [rng.range(-330, 330), rng.range(-660, 440)];
      const steep = Math.abs(high(x + 3, z) - high(x - 3, z)) / 6;
      if (steep > 0.7 || Math.abs(x) > 84) spot(x, z, rng.range(4, 15), rng.pick(['#5c5866', '#6e6a78', '#4c4856']), rng.range(0.3, 0.8));
      else spot(x, z, rng.range(3, 14), rng.pick(['#dce0ee', '#b0b6ca', '#9a9a8e', '#a8acb8']), rng.range(0.3, 0.7));
    }
    // North of the wall ten thousand feet have been
    for (let i = 0; i < 700; i++) spot(rng.range(-76, 76), -rng.range(6, 640), rng.range(4, 16), rng.pick(['#3a2e2c', '#4c3c36', '#2c2426', '#5a463c']), rng.range(0.3, 0.8));
    g.globalAlpha = 1;
    g.lineCap = g.lineJoin = 'round';
    for (const [w, c] of [[9, '#8a7a6c'], [6.4, '#6a5646'], [1, '#54443a']] as const) for (const side of w > 1 ? [0] : [-1.5, 1.5]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      for (let s = 0; s < ROAD.long; s += 3) {
        const p = ROAD.at(s, side);
        if (s) g.lineTo(p.x, p.z);
        else g.moveTo(p.x, p.z);
      }
      g.stroke();
    }
    return el;
  }

  /** The wall, in pieces that hold together as long as nothing happens to them. */
  private raise(): void {
    const { lens, rng } = this;
    const stone = { tint: 0xe2dee6, low: 0x8a8692 };
    const piece = (x: number, y: number, z: number, high2: boolean, make: (c: Clay) => void): void => {
      const c = new Clay();
      make(c);
      const s = lens.solid(c, stand(x, y, z));
      const off = Math.abs(x) / WALL.half;
      this.chunks.push({ s, x, y, z, at: T.fall + off * 4.3 + (high2 ? 0 : 0.55) + rng.range(0, 0.35), seed: rng.range(0, 9), high: high2, down: false });
    };
    const wide = 6;
    const n = Math.floor(WALL.half / wide);
    for (let i = -n; i < n; i++) {
      const x = (i + 0.5) * wide;
      const gate = Math.abs(x) < WALL.gate;
      const base = high(x, 0);
      if (!gate) piece(x, base - 2, 0, false, (c) => c.box(0, 0, 0, wide + 0.02, TOP * 0.5 + 2 - base, WALL.deep + 1.4, skin.ashlar, { ...stone, m: 4 }));
      const y = gate ? 7.5 : TOP * 0.5;
      piece(x, y, 0, true, (c) => {
        c.box(0, 0, 0, wide + 0.02, TOP - y, WALL.deep, skin.ashlar, { tint: stone.tint, top: skin.cobble, topTint: 0xd8d8e4 });
        c.teeth([-wide / 2, TOP - y, -WALL.deep / 2 + 0.3], [wide / 2, TOP - y, -WALL.deep / 2 + 0.3], skin.ashlar, { ...stone, high: 1.5, wide: 1.2, gap: 0.8 });
        c.box(0, TOP - y, WALL.deep / 2 - 0.25, wide, 0.45, 0.5, skin.ashlar, stone);
      });
    }
    for (const [x, r, h] of [[-8.4, 4.4, 25], [8.4, 4.4, 25], [-46, 4.6, 24], [46, 4.6, 24]] as const) {
      piece(x, high(x, 0) - 2, 0.6, false, (c) => c.drum(0, 0, 0, r, h * 0.55, skin.ashlar, { ...stone, n: 12 }));
      piece(x, high(x, 0) - 2 + h * 0.55, 0.6, true, (c) => {
        c.drum(0, 0, 0, r, h * 0.45 - 1, skin.ashlar, { tint: stone.tint, n: 12 });
        c.drum(0, h * 0.45 - 1, 0, r * 1.14, 1.3, skin.ashlar, { ...stone, n: 12, cap: skin.cobble });
        for (let k = 0; k < 9; k++) c.box(Math.cos((k / 9) * 6.283) * r, h * 0.45 + 0.3, Math.sin((k / 9) * 6.283) * r, 1.2, 1.3, 0.7, skin.ashlar, { turn: -(k / 9) * 6.283 + Math.PI / 2, ...stone });
      });
    }
    // The gate itself
    piece(0, 0, 1, false, (c) => {
      c.box(0, 0, 0, WALL.gate * 2, 7.6, 0.6, skin.gate, { m: 5 });
      c.box(0, 7, 1.6, WALL.gate * 2 + 1, 1, 3, skin.ashlar, stone);
    });
    const pool = new Clay();
    const at = (a: number, r: number): V3 => [Math.cos(a) * r * 1.5, 0, Math.sin(a) * r * 0.8];
    for (let i = 0; i < 12; i++) pool.tri(at(((i + 1) / 12) * 6.283, 0.8 + rng.range(0, 0.5)), at((i / 12) * 6.283, 0.8 + rng.range(0, 0.5)), [0, 0, 0], skin.plain, { tint: 0x6a0a12, n: [0, 1, 0] });
    this.stain = lens.solid(pool, stand(-0.3, TOP + 0.04, 0));
    this.stain.visible = false;
  }

  private muster(cast: Troupe, sheet: Sheet): void {
    const { lens, rng } = this;
    const k = (n: string): Kind => cast.kind(n);
    // ---- The flood: it runs all the time, and a line moves with it behind which one sees it
    const kinds = ['hell_thrall', 'burning_legion', 'imp', 'hell_thrall_2'];
    const pour = (n: number, from: number, long: number, half: (z: number) => number, far: boolean): Crowd => {
      const c = lens.crowd(new Crowd(n));
      c.flat = far;
      for (let i = 0; i < n; i++) {
        const m = k(far ? `far/${kinds[i % 4]!}` : kinds[i % 4]!).walk!;
        const v = rng.range(4.4, 6.4);
        const x = rng.range(-1, 1);
        c.put(m.d, x * half(from + long * 0.5) * (0.7 + 0.3 * Math.abs(x)), 0, from, { fps: m.fps * 1.3, phase: rng.range(0, 99), size: 1.3 * rng.range(0.9, 1.15), tint: rng.pick([0xffffff, 0xe0d0d0, 0xc8b0b4]), vz: v, wrap: long });
      }
      return c;
    };
    this.flood = pour(many('wall', 'flood'), -560, 556, () => 74, true);
    this.after = pour(many('wall', 'over'), 2, 210, () => 44, false);
    this.after.visible = false;
    this.live = lens.crowd(new Crowd(1400, true));
    this.quick = lens.smoke(new Puffs(settings.quality === 'low' ? 420 : 1500, true));
    // ---- The line on the wall
    const n = many('wall', 'line');
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 92;
      if (Math.abs(x) < 4.4) continue;
      const who = ['highlander_a', 'highlander_b', 'highlander_f'][i % 3]!;
      this.line.push({ u: unit(k(Math.abs(x) < 13 ? who : `small/${who}`), 'idle', x, -1.7, -Math.PI / 2, { size: 1.15, since: -rng.range(0, 3) }), x, seed: rng.range(0, 9) });
    }
    // Two who have always stood beside him
    for (const [x, who] of [[-2.5, 'highlander_b'], [2.6, 'highlander_a'], [-4.1, 'highlander_f'], [4.2, 'highlander_b']] as const) this.line.push({ u: unit(k(who), 'idle', x, -1.5, -Math.PI / 2, { size: 1.1, since: -rng.range(0, 3) }), x, seed: rng.range(0, 9) });
    this.fergus = unit(k('fergus'), 'idle', 0, -0.4, -Math.PI / 2, { size: 1.12 });
    this.body = unit(k('body'), 'hurt', 0, -0.4, Math.PI / 2, { size: 1.12 });
    this.head = unit(k('head'), 'idle', 0, -0.3, Math.PI / 2, { size: 1.3 });
    this.angel = unit(k('angel'), 'idle', 10, -5, Math.PI / 2, { size: 1.5 });
    // ---- Three carts, and everybody on them
    const folk = ['citizen_a', 'farm_woman', 'citizen_b', 'highlander_calm', 'citizen_c'];
    for (let i = 0; i < 4; i++) {
      const riders: (typeof this.carts)[number]['riders'] = [];
      const seat = (name: string, clip: string, dx: number, up: number, back: number, size = 1): void => void riders.push({ u: unit(k(name), clip, 0, 0, Math.PI / 2, { since: -rng.range(0, 2), size }), dx, up, back });
      if (i === 0) {
        // The last cart carries the king, and those who belong to him
        seat('lucian', 'sit', -0.42, 1.02, 0.7);
        seat('ewan', 'idle', 0.5, 0.95, 1.6);
        if (this.booth.hero) seat('hero', 'idle', -0.34, 0.95, 2.1);
        seat('decimus', 'idle', 0.28, 0.95, 2.4);
      } else for (let j = 0; j < 4; j++) seat(folk[(i * 2 + j) % folk.length]!, 'sit', j % 2 ? 0.42 : -0.42, 1.0, 0.8 + Math.floor(j / 2) * 0.9);
      this.carts.push({ s: i * 9, u: unit(k('wagon'), 'walk', 0, 0, Math.PI / 2, { since: -i, size: 1.2 }), riders });
    }
    for (let i = 0; i < many('wall', 'wings'); i++) this.wings.push({ u: unit(k('winged_fiend'), 'walk', 0, 0, Math.PI / 2, { size: rng.range(1.2, 2), since: -rng.range(0, 4) }), seed: rng.range(0, 9), x: rng.range(-70, 70), y: rng.range(20, 46), z: -rng.range(120, 420), v: rng.range(12, 22) });
    for (let i = 0; i < many('wall', 'climbers'); i++) this.climbers.push({ u: unit(k(kinds[i % 4]!), 'walk', 0, 0, Math.PI / 2, { size: 1.3 * rng.range(0.9, 1.15), since: -rng.range(0, 3), rate: 1.5 }), x: rng.range(-62, 62), at: T.crest - 0.3 + rng.next() ** 1.5 * 6.4, dx: rng.range(-4, 4) });
    this.count.demons = this.flood.count + this.after.count + this.climbers.length;
    this.count.line = this.line.length;
    this.sheetOf = sheet;
  }

  private script(): void {
    const { booth, cues } = this;
    const { sound } = booth;
    cues.push(
      [0, () => { booth.music('last_stand'); sound.bed('wind', 0.6, 1); sound.bed('horde', 0.15, 2); }],
      [2.4, () => sound.bed('fire', 0.5, 3)],
      [T.above, () => { sound.bed('horde', 1, 4); sound.bed('rumble', 0.9, 4); sound.drums('slow', 0.8); this.shake(3); }],
      [T.above + 4, () => sound.horns('deep', 0.8)],
      [T.man, () => { sound.bed('rumble', 0.3, 0.5); sound.bed('horde', 0.5, 0.5); sound.drums('slow', 0.4); }],
      [T.cry, () => { booth.caption(`“${story.lastStand.cry}”`); play(this.fergus, 'cheer', this.time, 0.7, true); this.shake(1.5); }],
      [T.cry + 1.3, () => { sound.cheer(0.9, 2.2); for (const l of this.line) play(l.u, 'attack', this.time + l.seed * 0.04, 0.8, true); }],
      [T.sky - 0.3, () => booth.caption(null)],
      // Everything holds its breath
      [T.sky + 0.6, () => { sound.drums('slow', 0); sound.bed('horde', 0.12, 1); sound.bed('fire', 0.15, 1); sound.bed('wind', 0.9, 1); }],
      ...[0.7, 1.7, 2.6, 3.3].map((t, i) => [T.sky + t, () => sound.wing(0.4 + i * 0.25)] as const),
      [T.dive, () => sound.wing(1.2)],
      [T.blow - 0.16, () => { booth.music('cut'); sound.hush(0.05); sound.blade(1.3); }],
      [T.blow, () => { this.flash(0.55, 0.25, [1, 0.9, 0.9]); this.shake(9); this.stain.visible = true; this.gush(1.6, 30); }],
      ...[0.25, 0.55, 0.95, 1.4].map((t, i) => [T.blow + t, () => this.gush(1 - i * 0.2, 12)] as const),
      [T.take, () => sound.bed('wind', 0.7, 1)],
      [T.raise + 0.3, () => { sound.choir([-12, -6, 0], 3.6, 1.1); this.flash(0.4, 0.6, [0.8, 0.85, 1]); sound.blast(0.5); }],
      // That was the signal
      [T.crest - 0.2, () => { booth.music('horde'); sound.bed('horde', 1, 0.3); sound.bed('rumble', 1, 0.3); sound.cheer(0.9, 3); this.shake(10); sound.impact(0.8); }],
      [T.crest + 2, () => this.shake(6)], [T.crest + 3.6, () => { sound.impact(0.6); this.shake(6); }],
      [T.break, () => { booth.wheels(1); sound.bed('rumble', 1, 0.2); sound.drums('charge', 1); }],
      [T.fall, () => { sound.collapse(6.5, 1); this.shake(12); }],
      ...[1.1, 2.3, 3.6, 5].map((t) => [T.fall + t, () => { this.shake(9); sound.blast(0.7); }] as const),
      [T.fall - 0.4, () => booth.caption(story.wall.words[0]!)], [T.fall + 2.4, () => booth.caption(null)], [T.run + 1, () => booth.caption(story.wall.words[1]!)], [T.run + 3.4, () => booth.caption(null)],
      [T.end - 2.2, () => booth.caption(story.wall.words[2]!)],
      [T.end - 0.1, () => { booth.wheels(0); sound.hush(0.05); booth.music('cut'); booth.caption(null); }],
    );
  }
  /** What comes out of somebody who has lost his head. */
  private gush(power: number, n: number): void {
    const { rng, quick, bits, time } = this;
    const tall = this.body.m === this.body.k.death ? 0.9 : 2.05;
    for (let i = 0; i < n; i++) quick.put(bits.drop, { x: -0.05, y: TOP + tall, z: -0.25, vx: rng.range(-3.4, 1.2) * power, vy: rng.range(1.5, 6.5) * power, vz: rng.range(-0.8, 1.6), fall: -12, life: rng.range(0.8, 1.5), birth: time + rng.range(0, 0.12), spin: 0, from: rng.range(0.1, 0.28), to: 0.16, c0: 0xc81420, a0: 1, c1: 0x7a0a14 });
    for (let i = 0; i < 4; i++) quick.put(bits.dust, { x: -0.1, y: TOP + tall, z: -0.3, vx: -1.2 * power, vy: 1, vz: 0, life: 0.9, birth: time, from: 0.3, to: 1.3, c0: 0xb01420, a0: 0.5, c1: 0x6a0a12, a1: 0.2, drag: 2 });
  }

  protected override step(dt: number): void {
    const { time: t, live, now, lens } = this;
    live.clear();
    const at = (u: Unit): void => show(live, u, t, now.right, now.ahead);
    lens.lamps.length = 0;
    // ---- How far the flood has come
    this.flood.flood = t < T.man ? lerp(-430, -7, smooth((t - 1) / 12)) : -6;
    this.flood.visible = t < T.run;
    this.after.visible = t > T.crest + 1.4 && t < T.end - 3;
    // They follow the carts. They do not catch them
    this.after.flood = Math.min(6 + (t - T.crest - 1.4) * 8, t > T.break ? ROAD.at(GATE + this.along(t) - 46).z : 99);
    for (const w of this.wings) {
      const u = w.u;
      u.z = w.z + t * w.v;
      if (u.z > 150 || (t > T.man && t < T.crest && u.z > -14)) continue;
      u.x = w.x + Math.sin(t * 0.5 + w.seed) * 9;
      u.y = w.y + Math.sin(t * 0.9 + w.seed) * 4 - high(u.x, u.z);
      at(u);
    }
    // ---- On the wall
    const up = (x: number, z: number): number => TOP - high(x, z);
    const held = t < T.break;
    const close = t >= T.man && t < T.crest;
    if (held) for (const l of this.line) {
      const u = l.u;
      const near = Math.abs(l.x) < 13;
      const swept = T.crest + 0.9 + l.seed * 0.22;
      if (near && !close) {
        // From far away they are as small as the others
        if (t > swept) continue;
      }
      u.x = l.x;
      u.y = up(l.x, u.z);
      if (close) u.a = t > T.blow + 0.3 || (t > T.cry - 0.6 && t < T.cry + 2.4) ? Math.PI / 2 : -Math.PI / 2;
      else {
        u.a = -Math.PI / 2;
        if (t > swept) {
          play(u, 'death', swept, 1);
          u.alpha = 1 - smooth((t - swept - 1.5) / 1);
          if (u.alpha <= 0) continue;
        }
      }
      if (close && t > T.cry + 2.2) play(u, 'idle', t, 0.5);
      at(u);
    }
    if (t < T.crest + 2) for (const x of [-8.4, 8.4, -46, 46]) live.put(this.flagReel(), x, 24 - high(x, 0), 0.6, { fps: 7, phase: x, size: 1.9 });
    this.duel(t, at);
    // ---- Over the edge
    for (const c of this.climbers) {
      const s = t - c.at;
      if (s < 0 || s > 5 || t > T.fall + 1) continue;
      const u = c.u;
      u.a = Math.PI / 2;
      u.x = c.x + c.dx * smooth(s / 2);
      if (s < 0.5) [u.z, u.y] = [-4.4 + s * 1.6, lerp(TOP - 7, TOP + 1.6, smooth(s / 0.5))];
      else if (s < 1.5) [u.z, u.y] = [-3.6 + (s - 0.5) * 7.4, TOP + Math.max(0, 1.6 - (s - 0.5) * 6)];
      else {
        const f = s - 1.5;
        u.z = 3.8 + f * 7;
        u.y = Math.max(high(u.x, u.z), TOP + 2.6 * f - 15 * f * f);
      }
      u.y -= high(u.x, u.z);
      at(u);
    }
    this.ride(t, dt, at);
    this.collapse(t, dt);
  }
  private flagReel(): ReturnType<Sheet['get']> {
    return (this.flagOf ??= this.sheetOf!.get('flag'));
  }
  private flagOf: ReturnType<Sheet['get']> | null = null;
  private sheetOf: Sheet | null = null;

  /** One man, black wings, and one blow. */
  private duel(t: number, at: (u: Unit) => void): void {
    const { fergus: f, body: b, head: h, angel: a, lens } = this;
    const up = (x: number, z: number): number => TOP - high(x, z);
    const S = Math.PI / 2;
    f.y = b.y = up(0, 0);
    if (t < T.blow) {
      f.a = t < T.cry - 0.7 ? -S : t < T.sky + 0.4 ? S : t < T.sky + 1.5 ? -S : 0;
      if (t > T.cry + 3.4) play(f, 'idle', t, 0.6);
      at(f);
    } else if (t < T.crest + 1) {
      const fallen = t > T.blow + 1.15;
      play(b, fallen ? 'death' : 'hurt', fallen ? T.blow + 1.15 : T.blow, fallen ? 0.7 : 0.35);
      b.a = fallen ? Math.PI : S;
      at(b);
    }
    const rest: V3 = [-2.3, TOP + 0.05, 0.1];
    if (t >= T.blow && t < T.stoop + 0.75) {
      // It flies, it bounces once, it lies still
      const s = t - T.blow;
      const k = clamp(s / 0.85);
      h.x = lerp(0, rest[0], k + clamp((s - 0.85) / 0.4) * 0.14) * 0.94;
      h.z = lerp(-0.3, rest[2], k);
      h.y = (k < 1 ? lerp(2, 0.05, k) + Math.sin(k * Math.PI) * 1.3 : Math.sin(clamp((s - 0.85) / 0.4) * Math.PI) * 0.28) + up(0, 0);
      h.rate = k < 1 ? 1 : 0.0001;
      if (k >= 1) h.since = t;
      at(h);
    }
    if (t < T.sky || t > T.crest + 1.4) return;
    lens.lamps.push({ at: [a.x, TOP + 3, 2.4], r: 7, c: [0.24, 0.3, 0.5] });
    if (t < T.dive) {
      const k = (t - T.sky) / (T.dive - T.sky);
      a.x = lerp(5.4, 3.4, k);
      a.z = lerp(-26, -7, smooth(k));
      a.y = up(a.x, a.z) + lerp(19, 7.4, smooth(k)) + Math.sin(t * 5) * 0.3;
      a.a = S;
      play(a, 'idle', t, 0.8);
    } else if (t < T.blow - 0.18) {
      const k = clamp((t - T.dive) / (T.blow - 0.18 - T.dive));
      a.x = lerp(7.4, 1.65, k * k);
      a.z = -0.35;
      a.y = up(0, 0) + lerp(8.4, 0, k ** 1.5);
      a.a = Math.PI;
      play(a, 'dive', t);
    } else if (t < T.blow + 1) {
      a.x = 1.65;
      a.y = up(0, 0);
      a.a = Math.PI;
      play(a, 'strike', T.blow - 0.18, 1.1);
    } else if (t < T.stoop) {
      a.x = lerp(1.65, -1.35, smooth((t - T.take) / (T.stoop - T.take)));
      a.z = lerp(-0.35, -0.75, smooth((t - T.take) / 1));
      play(a, 'stand', t, 1);
      a.a = Math.PI;
    } else if (t < T.raise) {
      a.a = S;
      play(a, 'stoop', T.stoop, 0.9);
    } else {
      a.a = S;
      play(a, 'raise', T.raise, 1);
    }
    at(a);
  }

  /** How far the first of the racing carts has come beyond the gate. */
  private along(t: number): number {
    return t < T.run ? 34 + PACE * (t - T.break) * 0.7 : 82 + PACE * (t - T.run);
  }
  /** The carts: at a walk at first, and then for their lives. */
  private ride(t: number, dt: number, at: (u: Unit) => void): void {
    const { rng, quick, bits } = this;
    const fast = t > T.break - 1;
    if (!fast && t > T.man) return;
    for (const [i, c] of this.carts.entries()) {
      const s = GATE + (fast ? this.along(t) - c.s * 0.86 : 7 + c.s * 0.72 + 2.7 * t);
      const lane = fast ? [0.4, -1.3, 1.2, -0.4][i]! : 0;
      const p = ROAD.at(s, lane);
      const u = c.u;
      const jolt = fast ? Math.abs(Math.sin(t * 17 + i * 2)) * 0.16 : Math.abs(Math.sin(t * 6 + i)) * 0.03;
      u.x = p.x;
      u.z = p.z;
      u.y = jolt;
      u.rate = fast ? 2.4 : 0.8;
      u.a = Math.PI / 2;
      at(u);
      for (const r of c.riders) {
        const q = ROAD.at(s - r.back, lane + r.dx);
        r.u.x = q.x;
        r.u.z = q.z;
        r.u.y = r.up + jolt + high(p.x, p.z) - high(q.x, q.z);
        if (r.u.k === undefined) continue;
        r.u.a = (r.u.m === r.u.k.idle && !('sit' in r.u.k) && i === 0 && r.back > 1.9) ? -Math.PI / 2 : Math.PI / 2;
        at(r.u);
      }
      if (rng.chance(dt * (fast ? 16 : 2))) quick.put(bits.dust, { x: p.x + rng.range(-1.2, 1.2), y: high(p.x, p.z) + 0.4, z: p.z - 1.4, vx: rng.range(-1, 1), vy: 1.4, vz: fast ? 3 : 0.6, life: 1.9, birth: t, spin: rng.range(-1, 1), from: 0.8, to: fast ? 5 : 2.4, c0: 0xc8bcb4, a0: 0.5, c1: 0xa8a0a4, a1: 0.3, drag: 1.2 });
    }
  }

  /** From the gate outward it lets go. What is above falls first, what is below follows, and then there is only dust. */
  private collapse(t: number, dt: number): void {
    const { rng, quick, bits } = this;
    if (t < T.fall - 0.8) return;
    for (const c of this.chunks) {
      const s = t - c.at;
      if (s < 0) {
        // It only trembles
        const k = clamp((t - T.fall + 0.9) * 0.9) * 0.1;
        c.s.at = stand(c.x + Math.sin(t * 47 + c.seed) * k, c.y + Math.abs(Math.sin(t * 39 + c.seed * 3)) * k, c.z, 0, Math.sin(t * 43 + c.seed) * k * 0.05);
        continue;
      }
      if (!c.down) {
        c.down = true;
        // The cloud comes from where it lands, not from where it was
        for (let i = 0; i < 4; i++) quick.put(bits.smoke, { x: c.x + rng.range(-4, 4), y: Math.max(0, high(c.x, 6)) + rng.range(0, 3), z: 5 + rng.range(0, 6), vx: rng.range(-5, 5), vy: rng.range(4, 12), vz: rng.range(5, 13), life: rng.range(2.6, 4.4), birth: t + (c.high ? 0.95 : 0.5) + rng.range(0, 0.3), spin: rng.range(-0.8, 0.8), from: 3, to: rng.range(13, 24), c0: 0xe0d6ca, a0: 0.9, c1: 0xa8a0a2, a1: 0.5, drag: 1.5 });
        for (let i = 0; i < 4; i++) quick.put(bits.rock, { x: c.x + rng.range(-3, 3), y: c.y + 4, z: 4, vx: rng.range(-5, 5), vy: rng.range(5, 15), vz: rng.range(9, 25), fall: -20, life: 3, birth: t, spin: rng.range(-9, 9), from: rng.range(0.8, 2.8), to: 2, c0: 0xe0dce4, a0: 1 });
      }
      const g = c.high ? 9 : 7;
      const fall = Math.min(c.y + 8, 0.5 * g * s * s);
      const out = Math.min(16, s * (c.high ? 5.4 : 2));
      c.s.at = stand(c.x + Math.sin(c.seed) * s * 1.2, c.y - fall, c.z + out, Math.sin(c.seed * 3) * s * 0.3, Math.min(2.2, s * (c.high ? 0.95 : 0.4)), Math.sin(c.seed * 5) * s * 0.4);
      if (fall >= c.y + 8) c.s.visible = false;
    }
    // ---- The great cloud, as wide as the pass. It is faster than any horse
    const front = (t - T.fall - 2.6) * 16.5;
    if (front > 0) {
      const n = settings.quality === 'low' ? 26 : 70;
      for (let i = 0; i < 6; i++) if (rng.chance((dt * n) / 6)) {
        const z = Math.max(4, front - rng.range(0, 22));
        const x = this.roadAt(z) + rng.range(-1, 1) * (30 + z * 0.1);
        quick.put(bits.smoke, { x, y: high(x, z) + rng.range(0, 7), z, vx: rng.range(-2, 2), vy: rng.range(1, 4), vz: 12.5, life: rng.range(2.6, 4), birth: t, spin: rng.range(-0.7, 0.7), from: rng.range(6, 10), to: rng.range(18, 30), c0: 0xdcd2c6, a0: 0.85, c1: 0xb0a6a2, a1: 0.5, drag: 0.5 });
      }
      // Stones that overtake them
      if (rng.chance(dt * 9)) {
        const s = this.along(t) - 12 + rng.range(-16, 18);
        const p = ROAD.at(GATE + s, (rng.chance(0.5) ? 1 : -1) * rng.range(3, 9));
        const y = high(p.x, p.z);
        quick.put(bits.rock, { x: p.x - 2, y: y + 15, z: p.z - 16, vx: 2, vy: -1, vz: 16, fall: -14, life: 1.6, birth: t, spin: rng.range(-8, 8), from: rng.range(0.9, 2.6), to: 2, c0: 0xe0dce4, a0: 1 });
        quick.put(bits.dust, { x: p.x, y: y + 0.6, z: p.z + 6, vx: 0, vy: 2, vz: 4, life: 1.6, birth: t + 1.1, spin: 0.5, from: 1.5, to: 7, c0: 0xd8ccc0, a0: 0.8, c1: 0xa8a0a0, a1: 0.3, drag: 1.6 });
      }
    }
    // And in the end there is nothing else
    if (t > T.end - 1.5) for (let i = 0; i < 4; i++) if (rng.chance(dt * 24)) {
      const e = this.now.eye;
      quick.put(bits.smoke, { x: e[0] + rng.range(-5, 5), y: e[1] + rng.range(-3, 3), z: e[2] - rng.range(6, 13), vx: 0, vy: 0.4, vz: 15, life: 1.8, birth: t, spin: rng.range(-0.6, 0.6), from: 5, to: 15, c0: 0xc8baa8, a0: 0.9, c1: 0xb0a49c, a1: 0.8 });
    }
  }
}
