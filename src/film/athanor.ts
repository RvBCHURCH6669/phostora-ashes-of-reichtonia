import type { BuildingPlan } from '../art/buildings';
import { flying } from '../art/flags';
import { clouds } from '../art/noise';
import { studio } from '../art/studio';
import { tree } from '../art/wilds';
import { Rng } from '../core/rng';
import { settings } from '../core/settings';
import { Clay } from './clay';
import { Crowd, Puffs } from './crowd';
import { drawRanges, setRanges } from './far';
import { Film, many, type Shot, type Track } from './film';
import { PLAIN_MOOD, type Mood } from './lens';
import { lerp, rgb3, smooth, type V3 } from './maths';
import { show, Troupe, unit, type Kind, type Unit } from './people';
import { bitsOf, chimney, drawBits, halve } from './shapes';
import { Sheet } from './sheet';
import { trireme, type Ship } from './ships';
import { skin, skins, SKIN } from './skins';

// Athanor, the white city. The bay lies in the south, the quay runs along z = 0, and behind it the city climbs the hill in
// seven terraces up to the great temple. In metres.

const STEP = { deep: 44, high: 9.5, n: 7, first: -16 };
/** Moments of the film, in seconds. */
const T = { water: 7.4, up: 17.6, end: 31 } as const;
/** How the ship comes in. */
const SAIL = { x: -18, z: 232, v: 4.6 };

/** Where the land ends: in the middle straight along the quay, on both sides two long arms around the bay. */
const coast = (x: number): number => smooth((Math.abs(x) - 190) / 150) * 190 + (Math.abs(x) > 190 ? (clouds(x * 0.02, 1, 5, 2) - 0.5) * 30 : 0);
function high(x: number, z: number): number {
  const t = coast(x) - z;
  if (t < 0) return Math.max(-9, -1.2 + t * 0.22);
  const side2 = smooth((Math.abs(x) - 176) / 70);
  const d = Math.max(0, -z + STEP.first);
  const k = Math.min(STEP.n, Math.floor(d / STEP.deep));
  const part = d / STEP.deep - k;
  const steps = k >= STEP.n ? STEP.n * STEP.high : (k + smooth((part - 0.93) / 0.07)) * STEP.high;
  const hill = Math.min(1, t / 30) * (6 + clouds(x * 0.016, z * 0.016, 7, 3) * 44 * smooth(t / 90)) + Math.max(0, -z - 30) * 0.16;
  return lerp(2 + steps, hill, side2) + smooth((-z - 335) / 130) * (40 + clouds(x * 0.014, z * 0.014, 9, 3) * 90);
}
const MORNING: Mood = {
  ...PLAIN_MOOD, sun: [0.62, 0.42, 0.62], sunlight: [0.86, 0.73, 0.5], sky: [0.48, 0.55, 0.72], earth: [0.42, 0.4, 0.38], fog: rgb3(0xbcd0e4), haze: rgb3(0xffe6b8), thick: 0.0009, low: 0.003,
  top: rgb3(0x2f6ec0), mid: rgb3(0x8cc0e8), rim: rgb3(0xf6e2c4), cover: 0.53, lit: [1, 0.97, 0.9], dull: rgb3(0x9ab0cc), disc: 1, glow: 0.6, bloom: 0.3, blur: 0.8, edge: 0.42, rays: 0.5, rim2: 0.22, tint: [1.03, 1.01, 0.97], lift: [0.01, 0.008, 0.012], contrast: 1.07, colour: 1.07, shade: 0.35, shadow: 0.3, long: 0.8,
};
/** Before the sun is through: everything is mist. */
const MIST: Mood = { ...MORNING, sunlight: [0.72, 0.6, 0.44], sky: [0.56, 0.6, 0.72], fog: rgb3(0xd8d4d8), haze: rgb3(0xffe2b4), thick: 0.0042, top: rgb3(0x6a94c4), mid: rgb3(0xc0cede), rim: rgb3(0xf4e0cc), glow: 1, rays: 0.8, bloom: 0.6, colour: 1 };

/** Land. It is still standing, and it has gardens. */
export class Athanor extends Film {
  protected readonly shots: readonly Shot[] = [
    // At the bow, among those who have not seen anything beautiful for a long time
    { long: T.water, ease: 'drift', sway: 2, lean: 0, near: 1.6, keys: [0, 1, 2].map((i) => ({ eye: [SAIL.x + 0.9 - i * 0.5, 5 + i * 0.25, SAIL.z - 12.6 - (i / 2) * SAIL.v * 0.94 * T.water] as V3, aim: [SAIL.x + 5 + i * 4, 9.5 + i * 2.6, 110 - i * 18] as V3, fov: 42 + i })) },
    // Along the water, past the ships and the people who wave
    { long: T.up - T.water, ease: 'drift', sway: 1, lean: 0.05, near: 3, keys: [
      { eye: [-128, 3, 104], aim: [-60, 11, 10], fov: 46 }, { eye: [-78, 2.7, 70], aim: [-20, 9, -4], fov: 46 }, { eye: [-22, 3.1, 46], aim: [28, 8, -8], fov: 45 }, { eye: [34, 4, 36], aim: [74, 9, -14], fov: 44 }, { eye: [72, 7, 34], aim: [72, 13, -30], fov: 45 },
    ] },
    // Up over the arch, garden after garden, to the temple
    { long: T.end - T.up, ease: 'soft', sway: 0.8, lean: 0.3, near: 4, keys: [
      { eye: [72, 7, 34], aim: [72, 13, -30], fov: 45 }, { eye: [62, 26, 44], aim: [30, 22, -60], fov: 47 }, { eye: [28, 54, 36], aim: [0, 40, -150], fov: 48 }, { eye: [-30, 86, 20], aim: [0, 56, -240], fov: 46 }, { eye: [-46, 106, -40], aim: [4, 76, -300], fov: 43 }, { eye: [-38, 112, -76], aim: [6, 82, -312], fov: 42 },
    ] },
  ];
  protected readonly moods = [[0, MIST], [2.2, MIST], [T.water - 0.6, { ...MORNING, thick: 0.0016 }], [T.water, MORNING], [T.end, MORNING]] as readonly (readonly [number, Mood])[];
  protected override fades: Track = [[0, 1], [1.8, 0], [T.water - 0.16, 0], [T.water, 0.7], [T.water + 0.4, 0], [T.end - 1.2, 0], [T.end - 0.1, 1]];
  private readonly rng = new Rng(29);
  private live!: Crowd;
  private own!: Ship;
  private readonly fleet: { s: Ship; x: number; z: number; turn: number; vx: number; vz: number; row: number }[] = [];
  private readonly aboard: { u: Unit; u0: number; v: number; wave?: number }[] = [];
  private readonly birds: { u: Unit; x: number; y: number; z: number; vx: number; vz: number; seed: number; from: number }[] = [];

  async build(moved: () => void): Promise<void> {
    const { lens, rng } = this;
    const weak = settings.quality === 'low';
    const fine = settings.quality === 'high';
    const sheet = new Sheet();
    const cast = new Troupe(sheet, moved);
    const near = { ppm: fine ? 84 : 64, camera: 0.04, fine: true };
    for (const who of ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d']) cast.add(who, who, { idle: 'u', wave: 'u' }, near);
    cast.add('sailor', 'sailor', { point: 'u' }, near).add('decimus', 'decimus_armed_calm', { idle: 'u' }, near).add('nolan', 'nolan', { idle: 'u' }, near);
    if (this.booth.hero) cast.add('hero', this.booth.hero, { idle: 'u' }, near);
    // Every people of Aeriador, and none of them the many
    const folk = ['ath_centaur_a', 'ath_dragon_blue', 'ath_aarakocra_m', 'ath_minotaur_m', 'ath_goblin_f', 'ath_lowell_f', 'ath_dwarf_m', 'ath_half_elf_f', 'ath_dragon_red', 'ath_sundarian_m', 'ath_silvacin_f', 'ath_goblin_m', 'ath_brandari_f', 'ath_dragon_white', 'ath_lowell_m', 'ath_aarakocra_f', 'ath_minotaur_f'].slice(0, fine ? 17 : 12);
    for (const who of folk) cast.add(`dock/${who}`, who, { idle: 'd', walk: 's', ...(who.includes('centaur') ? {} : { wave: 'd' }) }, { ppm: fine ? 26 : 21, step: 2, camera: 0.14 });
    cast.add('dock/azure', 'azure', { idle: 'd' }, { ppm: 26, step: 2 });
    cast.add('bird', 'goose', { fly: 'su' }, { ppm: 15 });
    drawBits(sheet);
    drawRanges(sheet, { rock: 0xb0a8b8, shade: 0x7482a8, snow: 0xfaf8fa, line: 0.55, rough: 0.7 });
    sheet.frames('flag', Array.from({ length: 6 }, (_, i) => flying(i / 6, 'aeriador')), 13, 4);
    for (const kind of ['cypress', 'green', 'blossom']) for (const look of [0, 1]) {
      const t = tree(kind, look);
      sheet.still(`tree/${kind}/${look}`, t, 15, t.ox, t.oy);
    }
    type Plan = { key: string; plan: BuildingPlan; low: number; top: number; often: number };
    const plans: Plan[] = [];
    const want = (style: BuildingPlan['style'], w: number, d: number, h: number, looks: number[], low: number, top: number, often: number): void => {
      for (const look of looks) for (const burn of often > 1 && look === looks[0] ? [0, 3] : [0]) plans.push({ key: `${style}/${look}/${burn}`, plan: { style, w, d, h, look, burn }, low, top, often: burn ? often * 0.3 : often });
    };
    want('townhouse', 6, 4, 5, [0, 1, 2, 3, 4], 0, 5, 3);
    want('longhall', 9, 5, 3.2, [0, 1, 2], 0, 4, 2);
    want('gallery', 18, 3, 5.4, [0, 2], 0, 3, 1);
    want('manor', 5, 4, 3.4, [1, 5, 9], 1, 6, 2);
    want('villa', 7, 4, 3.4, [2, 5], 1, 6, 2);
    want('library', 20, 8, 7.6, [0, 1], 2, 5, 0.7);
    want('baths', 18, 7, 4.6, [2], 1, 4, 0.6);
    want('tholos', 7, 5, 4.6, [0, 1], 2, 7, 1);
    want('hall', 20, 7, 6, [1], 3, 6, 0.6);
    want('spire', 2.6, 2, 7.4, [0, 1], 2, 7, 1.2);
    want('pergola', 8, 2.4, 2.6, [0, 2], 1, 6, 1);
    want('stoa', 6, 3, 3, [1], 0, 6, 1);
    want('great_temple', 26, 11, 8, [0], 9, 9, 0);
    want('arch', 14, 2, 7, [0], 9, 9, 0);
    want('lighthouse', 5, 4, 12, [0], 9, 9, 0);
    want('shipshed', 7, 8, 4, [0, 1], 9, 9, 0);
    want('monument', 3.4, 2, 4, [0, 1], 9, 9, 0);
    want('theatre', 24, 10, 4, [0], 9, 9, 0);
    const lines = new Map<string, number>();
    await Promise.all([cast.ready(), ...plans.map(async ({ key, plan }) => {
      const p = await studio.house(plan);
      const whole = plan.style === 'great_temple' || plan.style === 'arch';
      const h = whole ? p : halve(p);
      sheet.still(key, h, whole ? 16 : 8, h.w / 2, p.oy / (whole ? 1 : 2));
      lines.set(key, p.w / 16);
      moved();
    })]);
    lens.pictures(sheet);
    lens.materials(skins(), SKIN);
    const bits = bitsOf(sheet);
    moved();
    lens.ground({ x: -520, z: -620, w: 1040, d: 880, high, paint: this.paint(), cells: { low: 120, medium: 180, high: 260 }[settings.quality], tear: 3, rock: 0.5 });
    lens.waters(-2400, -700, 4800, 4200);
    lens.water = { deep: rgb3(0x0e4f86), shallow: rgb3(0x3cc4c4), glass: 0.62, glint: [0.95, 0.8, 0.5] };
    lens.wind = [0.9, 0, -0.5];
    const far = lens.crowd(new Crowd(80));
    far.flat = true;
    setRanges(far, sheet, [{ r: 2300, size: 3, y: -60, tint: 0xc8d4f0, from: Math.PI * 0.96, to: Math.PI * 2.04 }, { r: 1300, size: 1.6, y: -60, tint: 0xbcc8dc, from: Math.PI, to: Math.PI * 2 }]);

    this.stone();
    // ---- Terrace after terrace
    const town = lens.crowd(new Crowd(900));
    const still = lens.smoke(new Puffs(weak ? 500 : 1500));
    const houses = many('athanor', 'houses');
    let n = 0;
    for (let k = 0; k < STEP.n; k++) for (const [r, back] of [[0, 11], [1, 23], [2, 35]] as const) {
      const z = STEP.first - k * STEP.deep - back;
      const half = 188 - k * 10;
      let x = -half + rng.range(0, 8);
      while (x < half && n < houses) {
        const pool = plans.filter((p) => p.often && k >= p.low && k <= p.top && !(r === 0 && p.plan.h > 7));
        let luck = rng.next() * pool.reduce((s, p) => s + p.often, 0);
        const p = pool.find((q) => (luck -= q.often) < 0) ?? pool[0]!;
        const size = rng.range(1.2, 1.45);
        const w = lines.get(p.key)! * size;
        const at = x + w / 2;
        x += w + (rng.chance(0.3) ? rng.range(6, 13) : rng.range(0.8, 2.6));
        // The avenue, and the place before the temple
        if (Math.abs(at) < w / 2 + 10 || (k >= 5 && Math.abs(at - 4) < 62)) continue;
        town.put(sheet.get(p.key), at, 0, z + rng.range(-1, 1), { size, shadow: 0.7 });
        n++;
        if (p.plan.burn === 3 && rng.chance(0.5)) chimney(still, bits, at, high(at, z) + 7, z, 1.5);
        if (rng.chance(0.12)) town.put(sheet.get('flag'), at, 9 * size, z - 0.3, { fps: 7, phase: x, size: 1.3, shadow: 0 });
      }
    }
    for (const [key, x, z, s] of [['great_temple/0/0', 4, -326, 3.5], ['tholos/0/0', -62, -312, 2.3], ['tholos/1/0', 70, -312, 2.3], ['spire/0/0', -36, -318, 2.6], ['spire/1/0', 44, -318, 2.6], ['arch/0/0', 0, -13, 1.7], ['theatre/0/0', 120, -96, 2], ['shipshed/0/0', -150, -8, 1.7], ['shipshed/1/0', -136, -8, 1.7], ['shipshed/0/0', -122, -8, 1.7]] as const) town.put(sheet.get(key), x, 0, z, { size: s, shadow: z < -200 ? 0 : 0.7 });
    town.put(sheet.get('lighthouse/0/0'), 152, 3.4, 124, { size: 2.9 });
    for (let i = 0; i < 14; i++) town.put(sheet.get(`monument/${i % 2}/0`), (i % 2 ? 1 : -1) * 11.5, 0, -24 - Math.floor(i / 2) * 42, { size: 1.5 });
    for (let i = 0; i < 20; i++) town.put(sheet.get('flag'), -164 + i * 17.3, 0, -1.6, { fps: 7, phase: i * 1.3, size: 1.45, shadow: 0.5 });
    // ---- Gardens
    const green = lens.crowd(new Crowd(1400));
    const trees = many('athanor', 'trees');
    for (let i = 0; i < trees; i++) {
      const wild = i % 3 === 0;
      const k = rng.int(0, STEP.n - 1);
      const back = wild && i % 2 === 0;
      const x = back ? rng.range(-330, 330) : wild ? rng.pick([-1, 1]) * rng.range(192, 480) : rng.range(-188, 188);
      const z = back ? -rng.range(352, 600) : wild ? coast(x) - rng.range(12, 420) : STEP.first - k * STEP.deep - rng.pick([5.5, 7, 17, 29, 39]);
      if (Math.abs(x) < 9 && !wild) continue;
      const kind = wild ? rng.pick(['cypress', 'green', 'green']) : rng.pick(['cypress', 'cypress', 'blossom', 'green']);
      green.put(sheet.get(`tree/${kind}/${i % 2}`), x, -0.2, z, { size: rng.range(1, 1.6) });
    }
    for (let i = 0; i < 26; i++) for (const e of [-1, 1]) green.put(sheet.get(`tree/cypress/${i % 2}`), e * 15, 0, -22 - i * 11, { size: 1.35 });

    // ---- Everybody has come down to the water
    const people = lens.crowd(new Crowd(1300));
    const many2 = many('athanor', 'crowd');
    const names = folk.map((w) => `dock/${w}`);
    for (let i = 0; i < many2; i++) {
      const name = i % 17 === 0 ? 'dock/azure' : names[i % names.length]!;
      const m = cast.kind(name);
      const front = i < many2 * 0.72;
      const x = front ? rng.range(-166, 178) : rng.range(-9, 9);
      const z = front ? -1.8 - rng.next() ** 1.4 * 11 : -18 - rng.next() * 270;
      if (front && rng.chance(0.24) && m.walk) {
        const flip = rng.chance(0.5);
        people.put(m.walk.s, x, 0, z - 2, { fps: m.walk.fps * 0.7, phase: rng.range(0, 99), size: 1.12, flip, vx: flip ? -1.3 : 1.3, wrap: 26 });
        continue;
      }
      const wave = m.wave && rng.chance(0.55) ? m.wave : m.idle!;
      people.put(wave.d, x, 0, z, { fps: wave.fps * rng.range(0.7, 1.1), phase: rng.range(0, 99), size: rng.range(1.02, 1.16) });
    }
    this.count.crowd = people.count;
    this.count.houses = n;
    this.count.peoples = names.length;

    // ---- Ships: those at the quay, those that come and go, and ours
    this.own = trireme(lens, { hurt: true });
    for (const [x, z, turn, vx, vz, row, set] of [[-98, 14, 0, 0, 0, 0, 0], [-46, 12.5, 0.04, 0, 0, 0, 0], [44, 13, -0.03, 0, 0, 0, 0], [96, 15, 0.02, 0, 0, 0, 0], [-92, 96, 0.5, 2, -1, 1, 1], [60, 130, 2.5, -2.4, -1.6, 1, 1], [126, 74, -2.9, -1.6, 0.4, 1, 1]] as const) this.fleet.push({ s: trireme(lens, { set: !!set, sail: x === 60 ? 'sail' : 'crescent' }), x, z, turn, vx, vz, row });
    this.live = lens.crowd(new Crowd(200, true));
    const k = (name: string): Kind => cast.kind(name);
    const N = -Math.PI / 2;
    for (const [name, u0, v, wave] of [['sailor', 11.6, 0.5, 0], ['citizen_b', 9.4, -1.5, 4.6], ['citizen_a', 9.7, 1.7, 5.4], ['nolan', 7.6, -0.6, 0], ['citizen_c', 6.6, 1.5, 5], ['citizen_d', 5.6, -1.9, 6], ['decimus', 5, 0.9, 0]] as const) this.aboard.push({ u: unit(k(name), name === 'sailor' ? 'idle' : 'idle', 0, 0, N, { since: -rng.range(0, 3) }), u0, v, wave: wave || undefined });
    if (this.booth.hero) this.aboard.push({ u: unit(k('hero'), 'idle', 0, 0, N), u0: 6.9, v: 0.35 });
    const flock = many('athanor', 'birds');
    for (let i = 0; i < flock; i++) {
      const second = i % 2;
      this.birds.push({ u: unit(k('bird'), 'fly', 0, 0, 0, { size: rng.range(1.5, 2), since: -rng.range(0, 3) }), x: (second ? 120 : -60) + rng.range(-16, 16), y: (second ? 78 : 15) + rng.range(-6, 6), z: (second ? -40 : 70) + rng.range(-14, 14), vx: second ? -13 : 9, vz: second ? -14 : -5, seed: rng.range(0, 9), from: second ? T.up + 4.5 : T.water + 1.5 });
    }
    this.script();
    moved();
  }

  private paint(): HTMLCanvasElement {
    const { rng } = this;
    const el = document.createElement('canvas');
    const k = settings.quality === 'high' ? 1.9 : 1;
    el.width = Math.round(1040 * k);
    el.height = Math.round(880 * k);
    const g = el.getContext('2d', { willReadFrequently: true })!;
    g.setTransform(k, 0, 0, k, 520 * k, 620 * k);
    g.fillStyle = '#76864e';
    g.fillRect(-520, -620, 1040, 880);
    const spot = (x: number, z: number, r: number, c: string, a: number): void => {
      g.globalAlpha = a;
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, z, r, r * rng.range(0.4, 0.8), rng.range(0, 3), 0, 7);
      g.fill();
    };
    for (let i = 0; i < 1100; i++) spot(rng.range(-520, 520), rng.range(-620, 260), rng.range(5, 22), rng.pick(['#647a44', '#8a9458', '#a09a6c', '#586e40', '#b0a67c', '#80885a']), rng.range(0.25, 0.7));
    g.globalAlpha = 1;
    // Sand where the arms meet the sea
    g.strokeStyle = '#ead8b0';
    g.lineWidth = 16;
    for (const e of [-1, 1]) {
      g.beginPath();
      for (let x = 186; x < 520; x += 6) g.lineTo(e * x, coast(e * x));
      g.stroke();
    }
    // Lawns and paving on the terraces
    for (let q = 0; q < STEP.n; q++) {
      const z = STEP.first - q * STEP.deep;
      g.fillStyle = q % 2 ? '#8eae58' : '#82a450';
      g.fillRect(-190, z - STEP.deep, 380, STEP.deep);
      g.fillStyle = '#dccfb4';
      for (const d of [3, 20, 38]) g.fillRect(-190, z - d - 3, 380, 5);
      for (let i = 0; i < 9; i++) g.fillRect(-178 + i * 42 + (q % 2) * 20, z - STEP.deep, 4, STEP.deep);
      for (let i = 0; i < 60; i++) spot(rng.range(-186, 186), z - rng.pick([10, 26, 34]), rng.range(0.8, 2.2), rng.pick(['#e87898', '#f0d060', '#f4f0f0', '#a868c8']), 0.9);
      g.globalAlpha = 1;
    }
    g.fillStyle = '#e8dcc2';
    g.fillRect(-196, STEP.first, 392, 24);
    g.fillRect(-9, -340, 18, 340);
    g.fillStyle = '#d0bfa0';
    for (let z = -338; z < 0; z += 3) g.fillRect(-9, z, 18, 0.7);
    g.fillStyle = '#e8dcc2';
    g.fillRect(-64, -346, 136, 46);
    return el;
  }

  /** Quay, retaining walls with colonnades, stairs, the mole, and piers. */
  private stone(): void {
    const { lens } = this;
    const c = new Clay();
    const white = { tint: 0xfff8ec, low: 0xd8ccbc };
    for (let x = -196; x < 196; x += 14) {
      c.quad([x, -3, 0.6], [x + 14, -3, 0.6], [x + 14, 2.15, 0.6], [x, 2.15, 0.6], skin.marble, { u: 3.5, v: 1.3, tint: 0xf4e8d4, low: 0x8a9a94 });
      c.box(x + 7, 2.05, 0.1, 0.9, 1, 0.9, skin.marble, { ...white, taper: 0.8 });
    }
    c.quad([-196, 2.15, 0.6], [196, 2.15, 0.6], [196, 2.15, -4], [-196, 2.15, -4], skin.paving, { u: 98, v: 1.2, n: [0, 1, 0] });
    for (let k = 0; k < STEP.n; k++) {
      const z = STEP.first - (k + 1) * STEP.deep + 3.4;
      const y0 = 2 + k * STEP.high;
      const y1 = y0 + STEP.high + 0.1;
      const half = 190 - k * 10;
      for (const e of [-1, 1]) {
        const [a, b] = e < 0 ? [-half, -9.5] : [9.5, half];
        const wide = b - a;
        c.quad([a, y0 - 1, z], [b, y0 - 1, z], [b, y1, z], [a, y1, z], skin.marble, { u: wide / 4, v: (STEP.high + 1) / 4, tint: 0xeee0cc, low: 0xb8a894 });
        // Pillars before the wall, and a roof over them to walk on
        c.quad([a, y0, z + 3.6], [b, y0, z + 3.6], [b, y1 - 1, z + 3.6], [a, y1 - 1, z + 3.6], skin.columns, { u: wide / 7, v: 1, n: [0, 0.2, 1], tint: 0xffffff });
        c.box((a + b) / 2, y1 - 1.1, z + 1.9, wide, 1.1, 4.4, skin.marble, { ...white, top: skin.paving });
        c.teeth([a, y1, z + 3.8], [b, y1, z + 3.8], skin.marble, { ...white, high: 0.9, wide: 0.5, gap: 1, deep: 0.4 });
      }
      // The great stairs
      for (let i = 0; i < 10; i++) c.box(0, y0 - 1, z + 3.4 - i * 0.78, 19, 1 + ((i + 1) * STEP.high) / 10, 0.8, skin.marble, { ...white, top: skin.marble });
    }
    for (let i = 0; i < 6; i++) c.box(4, high(4, -300) - 3 + i * 0.7, -304 - i * 2, 100 - i * 2.4, 3, 3, skin.marble, white);
    // The mole with the lighthouse at its end, and piers for the ships
    for (let i = 0; i < 12; i++) c.box(176 - i * 2.2, -3, 18 + i * 9.6, 11, 6.4, 10.2, skin.marble, { ...white, turn: 0.2, top: skin.paving });
    c.drum(152, -3, 126, 11, 6.6, skin.marble, { ...white, n: 14, cap: skin.paving });
    for (const x of [-72, -18, 70]) c.box(x, -3, 13, 5, 4.7, 27, skin.planks, { tint: 0xf0dcc0 });
    lens.solid(c);
  }

  private script(): void {
    const { booth, cues } = this;
    const { sound } = booth;
    cues.push(
      [0.05, () => { booth.music('athanor'); sound.bed('sea', 0.6, 2); sound.bed('wind', 0.2, 2); }],
      [1.2, () => sound.gulls(0.8)],
      [3.4, () => booth.caption('“LAND!”')], [5.6, () => booth.caption(null)],
      [T.water, () => { sound.bed('crowd', 0.35, 3); sound.gulls(1); }],
      [T.water + 4.2, () => { sound.bed('crowd', 0.6, 3); sound.cheer(0.35, 2.6); }],
      [T.water + 8, () => sound.gulls(0.7)],
      [T.up + 1, () => { sound.bed('crowd', 0.25, 4); sound.bell(0.8, 523); }],
      ...[2.4, 3.8, 5.2, 6.8, 8.6].map((t, i) => [T.up + t, () => sound.bell(0.7 - i * 0.08, i % 2 ? 523 : 659)] as const),
      [T.end - 1, () => sound.hush(0.9)],
    );
    this.say(T.water + 1, 'caption.standing', 3.6);
    this.say(T.up + 1.4, 'caption.gardens', 3.8);
    this.say(T.up + 6.4, 'caption.bells', 3.4);
  }

  protected override step(): void {
    const { time: t, live, now, own } = this;
    live.clear();
    own.put(SAIL.x, SAIL.z - 12 - SAIL.v * 0.94 * t, Math.PI / 2, t, 1);
    for (const q of this.fleet) q.s.put(q.x + q.vx * t, q.z + q.vz * t, q.turn, t + q.x, q.row);
    if (t < T.water) for (const a of this.aboard) {
      const p: V3 = own.on(a.u0, a.v);
      const { u } = a;
      [u.x, u.z] = [p[0], p[2]];
      u.y = p[1] - high(u.x, u.z);
      if (a.u.k.point && t > 3.2) u.m = a.u.k.point;
      if (a.wave && t > a.wave && u.k.wave) u.m = u.k.wave;
      show(live, u, t, now.right, now.ahead);
    }
    for (const b of this.birds) {
      const q = t - b.from;
      if (q < -1 || q > 11) continue;
      const { u } = b;
      u.x = b.x + b.vx * q + Math.sin(t * 1.2 + b.seed) * 1.4;
      u.z = b.z + b.vz * q;
      u.y = b.y + Math.sin(t * 0.9 + b.seed) * 1.6 - high(u.x, u.z);
      u.a = Math.atan2(b.vz, b.vx);
      show(live, u, t, now.right, now.ahead);
    }
  }
}
