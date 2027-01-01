import { flying, type FlagKind } from '../art/flags';
import { Rng } from '../core/rng';
import { settings } from '../core/settings';
import { Clay } from './clay';
import { Crowd, Puffs } from './crowd';
import { drawRanges, setRanges } from './far';
import { Film, many, type Shot, type Track } from './film';
import { PLAIN_MOOD, type Mood } from './lens';
import { rgb3, smooth, type V3 } from './maths';
import { hill, MidstadSet } from './midstadSet';
import { play, show, Troupe, unit, type Unit } from './people';
import { bitsOf, drawBits, fire, type Bits } from './shapes';
import { Sheet } from './sheet';
import { skin, skins, SKIN } from './skins';

const SIZE = 620;
/** The corner of the outer wall where he stands. The sun comes up in the east, and there is nothing before it. */
const DECK = { x: 92.5, z: 62, w: 8, d: 6.4, y: 13 };
const HIM = { x: DECK.x + DECK.w / 2 - 0.72, z: DECK.z + 0.6 };
/** Moments of the film, in seconds. */
const T = { far: 8.4, toast: 12.6, high: 13.8, pour: 17.6, flows: 18.6, dry: 23.6, heart: 25.2, words: 28.6, rise: 32.4, end: 53 } as const;

const high = (x: number, z: number): number => {
  const r = Math.hypot(x, z);
  if (r < 116) return hill(r);
  const far = smooth((r - 300) / 260);
  return far * (Math.sin(x * 0.017 + 1) * Math.cos(z * 0.014) * 9 + 17) * (z > 0 ? 0.6 : 1.4);
};

/** Before the sun. */
const BLUE: Mood = {
  ...PLAIN_MOOD, sun: [0.93, 0.13, -0.2], sunlight: [0.62, 0.38, 0.22], sky: [0.34, 0.38, 0.54], earth: [0.24, 0.22, 0.27], fog: rgb3(0x8a90b0), haze: rgb3(0xf0b080), thick: 0.0022, low: 0.006, top: rgb3(0x28407c), mid: rgb3(0x8288ac), rim: rgb3(0xf0b488), cover: 0.53, lit: rgb3(0xf4b890), dull: rgb3(0x5a5c80),
  disc: 0, glow: 0.8, bloom: 0.45, blur: 1, edge: 0.6, rays: 0.3, rim2: 0.7, tint: [1.04, 1.04, 1.04], lift: [0.006, 0.006, 0.016], contrast: 1.06, colour: 1.02, shade: 0, shadow: 0.26, long: 1,
};
/** The first light, right behind his hand. */
const FIRST: Mood = { ...BLUE, sun: [0.92, 0.3, -0.26], sunlight: [1, 0.7, 0.4], sky: [0.42, 0.44, 0.56], haze: rgb3(0xf8b878), disc: 1, glow: 0.34, rays: 0.5, bloom: 0.26, rim2: 0.85, top: rgb3(0x3c5c9c), mid: rgb3(0xb0a8b8), rim: rgb3(0xffcc90) };
/** And then everywhere. */
const GOLD: Mood = { ...FIRST, sun: [0.84, 0.42, 0.2], sunlight: [1.16, 0.88, 0.5], sky: [0.5, 0.52, 0.66], earth: [0.4, 0.36, 0.32], fog: rgb3(0xb0b4cc), haze: rgb3(0xffdca0), thick: 0.0009, low: 0.004, top: rgb3(0x3c70b8), mid: rgb3(0xa4bcd8), rim: rgb3(0xfadcb0), glow: 0.6, rays: 0.7, rim2: 0.4, bloom: 0.4, blur: 0.8, edge: 0.45, colour: 1.18, shade: 0.4, shadow: 0.4 };

/** One for Fergus. Nobody speaks, and everybody understands. */
export class Flask extends Film {
  private static at(dx: number, dy: number, dz: number): V3 {
    return [HIM.x + dx, DECK.y + dy, HIM.z + dz];
  }
  protected readonly shots: readonly Shot[] = [
    // His hands, and what is in them. Then his face
    { long: T.far, ease: 'soft', sway: 1.6, lean: 0, keys: [{ eye: Flask.at(0.9, 1.36, 4.6), aim: Flask.at(0.2, 1.24, 0), fov: 13 }, { eye: Flask.at(0.8, 1.44, 4.5), aim: Flask.at(0.18, 1.36, 0), fov: 13 }, { eye: Flask.at(0.5, 1.66, 4.5), aim: Flask.at(0.12, 1.62, 0), fov: 13.6 }] },
    // All of him, and the morning
    { long: T.toast - T.far, ease: 'drift', sway: 1.4, lean: 0, keys: [{ eye: Flask.at(-3, 1.34, 5.8), aim: Flask.at(0.8, 1.26, 0), fov: 26 }, { eye: Flask.at(-3.5, 1.28, 5.9), aim: Flask.at(0.9, 1.34, 0), fov: 28 }] },
    // Up, as high as it goes, against the sun. And there it stays
    { long: T.pour - T.toast, ease: 'drift', sway: 1.2, lean: 0, keys: [{ eye: Flask.at(-3.9, 0.8, 2.6), aim: Flask.at(0.6, 1.62, -0.1), fov: 33 }, { eye: Flask.at(-3.7, 0.62, 2.3), aim: Flask.at(0.6, 1.86, -0.1), fov: 32 }] },
    // Over the wall, for somebody who would have liked it
    { long: T.heart - T.pour, ease: 'drift', sway: 1.2, lean: 0, keys: [{ eye: Flask.at(-2.6, 1.52, 5.6), aim: Flask.at(0.7, 1.2, 0), fov: 27 }, { eye: Flask.at(-2, 1.44, 5.9), aim: Flask.at(0.84, 1.04, 0), fov: 27 }, { eye: Flask.at(-1.3, 1.34, 6.3), aim: Flask.at(0.94, 0.86, 0), fov: 29 }] },
    { long: T.rise - T.heart, ease: 'drift', sway: 1.5, lean: 0, keys: [{ eye: Flask.at(-1.2, 1.52, 4.8), aim: Flask.at(0.16, 1.4, 0), fov: 21 }, { eye: Flask.at(-1.1, 1.5, 4.5), aim: Flask.at(0.12, 1.44, 0), fov: 20 }] },
    // And up, and back, until he is only a small red spot on a very long wall
    { long: T.end - T.rise, ease: 'soft', sway: 0.8, lean: 0.25, near: 2.5, keys: [
      { eye: Flask.at(-1.1, 1.5, 4.5), aim: Flask.at(0.12, 1.44, 0), fov: 20 }, { eye: Flask.at(4, 4.4, 15), aim: Flask.at(-4, 2.6, -4), fov: 32 }, { eye: Flask.at(18, 20, 62), aim: [34, 18, 52], fov: 42 }, { eye: [88, 50, 206], aim: [10, 16, 62], fov: 46 }, { eye: [66, 62, 244], aim: [2, 14, 70], fov: 47 }, { eye: [56, 68, 256], aim: [0, 15, 66], fov: 46 },
    ] },
  ];
  protected readonly moods = [[0, BLUE], [T.far, { ...BLUE, sunlight: [0.78, 0.5, 0.3] }], [T.toast - 0.01, { ...BLUE, sunlight: [0.84, 0.56, 0.34] }], [T.toast, FIRST], [T.pour - 0.01, FIRST], [T.pour, { ...FIRST, glow: 0.6, bloom: 0.4, rim2: 0.8 }], [T.rise, { ...FIRST, sun: [0.9, 0.34, -0.06], glow: 0.6, bloom: 0.4, rim2: 0.7 }], [T.rise + 11, GOLD], [T.end, GOLD]] as readonly (readonly [number, Mood])[];
  protected override fades: Track = [[0, 1], [2.6, 0], [T.end - 2.2, 0], [T.end - 0.2, 1]];
  private readonly rng = new Rng(61);
  private readonly set = new MidstadSet(0);
  private live!: Crowd;
  private quick!: Puffs;
  private bits!: Bits;
  private him!: { close: Unit; mid: Unit; small: Unit };
  private readonly birds: { u: Unit; x: number; y: number; z: number; vx: number; vz: number; seed: number }[] = [];
  private wet = 0;

  async build(moved: () => void): Promise<void> {
    const { lens, rng } = this;
    const weak = settings.quality === 'low';
    const fine = settings.quality === 'high';
    const sheet = new Sheet();
    const cast = new Troupe(sheet, moved);
    cast.add('close', 'lucian_flask', { keep: 's', heart: 's' }, { ppm: fine ? 250 : 190, camera: 0.02, fine: true, turn: -0.62, step: 1 });
    cast.add('mid', 'lucian_flask', { keep: 's', toast: 's', pour: 's', heart: 's' }, { ppm: fine ? 130 : 100, camera: 0.02, fine: true, step: 1 });
    cast.add('small', 'lucian_flask', { heart: 'sd', idle: 'sd' }, { ppm: 30, camera: 0.14, fine: true });
    for (const who of ['film_legion', 'film_legion_b', 'film_iron', 'film_iron_f', 'dwarf_guard', 'dwarf_guard_f', 'highlander_a', 'highlander_b', 'highlander_f']) cast.add(who, who, { idle: 'u' }, { ppm: 14, step: 2 });
    for (const who of ['farm_woman', 'citizen_b', 'highlander_calm', 'highlander_calm_f', 'mid_boy']) cast.add(who, who, { walk: 'dsu' }, { ppm: 13, step: 2 });
    cast.add('tent', 'tent', { idle: 'd' }, { ppm: 15 });
    cast.add('bird', 'goose', { fly: 'su' }, { ppm: 15 });
    drawBits(sheet);
    drawRanges(sheet, { rock: 0x9c96a4, shade: 0x54567a, snow: 0xf6eef0, line: 0.48, rough: 0.8 });
    for (const kind of ['empire', 'aeriador', 'dwarves'] as FlagKind[]) sheet.frames(`flag/${kind}`, Array.from({ length: 5 }, (_, i) => flying(i / 5, kind)), 13, 4);
    await Promise.all([cast.ready(), this.set.draw(sheet, moved)]);
    lens.pictures(sheet);
    lens.materials(skins(), SKIN);
    const bits = (this.bits = bitsOf(sheet));
    moved();
    lens.ground({ x: -SIZE, z: -SIZE, w: SIZE * 2, d: SIZE * 2, high, cells: { low: 110, medium: 150, high: 200 }[settings.quality], paint: this.set.paint(SIZE, {
      more: (g) => {
        // Where the war was the grass is young, and here and there the earth still shows
        for (let i = 0; i < 260; i++) {
          g.globalAlpha = rng.range(0.15, 0.45);
          g.fillStyle = rng.pick(['#7a6a4c', '#8aa04c', '#6a5a44', '#94a858']);
          g.beginPath();
          g.ellipse(rng.range(-130, 130), rng.range(116, 300), rng.range(3, 12), rng.range(2, 7), rng.range(0, 3), 0, 7);
          g.fill();
        }
        g.globalAlpha = 1;
      },
    }) });
    const still = lens.smoke(new Puffs(weak ? 900 : 2600));
    this.set.build(lens, sheet, still);
    lens.wind = [-0.9, 0, 0.5];
    const far = lens.crowd(new Crowd(100));
    far.flat = true;
    setRanges(far, sheet, [{ r: 2300, size: 2.9, y: -110, tint: 0xc8c8e8 }, { r: 1450, size: 1.7, y: -90, tint: 0xd4ccd8 }, { r: 860, size: 0.86, y: -56, tint: 0xa8b494 }]);
    const wood = lens.crowd(new Crowd(700));
    for (let i = 0; i < 620; i++) {
      const a = rng.range(0, 6.28);
      const r = rng.range(128, 470);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      if (z > 90 && Math.abs(x) < 150 && z < 330) continue;
      if (Math.sin(x * 0.05) + Math.cos(z * 0.06) < 0.2) continue;
      wood.put(sheet.get(`tree/${r > 260 || i % 3 === 0 ? 'pine' : 'green'}/${i % 2}`), x, -0.2, z, { size: rng.range(1.2, 2) });
    }
    // ---- His corner of the wall
    const c = new Clay();
    const D = DECK;
    const stone = { tint: 0xf4eee8, low: 0x9a929a };
    const [x0, x1, z0, z1] = [D.x - D.w / 2, D.x + D.w / 2, D.z - D.d / 2, D.z + D.d / 2];
    c.box(D.x, -2, D.z, D.w, D.y + 2, D.d, skin.ashlar, { ...stone, top: skin.cobble });
    // Low on two sides: over one of them one looks at him, and over the other he looks at the sun
    c.box(x1 - 0.17, D.y, D.z, 0.34, 0.66, D.d, skin.ashlar, { ...stone, m: 2 });
    c.box(D.x, D.y, z1 - 0.2, D.w, 0.24, 0.4, skin.ashlar, stone);
    c.teeth([x0, D.y, z0 + 0.3], [x1, D.y, z0 + 0.3], skin.ashlar, { ...stone, high: 1.3, wide: 1.2, deep: 0.6, gap: 0.9 });
    // New stones between the old ones, and a scaffold that nobody has taken down yet
    for (const a of [1.34, 1.9] as const) {
      const [x, z] = [Math.cos(a) * 109.4, Math.sin(a) * 109.4];
      for (const dx of [-3.4, 0, 3.4]) for (const dz of [0, 2.2]) c.box(x + dx, 0, z + dz, 0.24, 13, 0.24, skin.planks);
      for (const y of [3.6, 7.2, 10.8]) c.box(x, y, z + 1.1, 7.6, 0.2, 2.6, skin.planks);
    }
    lens.solid(c);

    // ---- Those who came, below the wall. They have taken off their helmets, and they are quiet
    const many2 = many('flask', 'armies');
    const army = lens.crowd(new Crowd(many2 + 200));
    const blocks: [string[], FlagKind, number][] = [[['film_iron', 'dwarf_guard', 'film_iron_f', 'dwarf_guard_f'], 'aeriador', -74], [['highlander_a', 'highlander_b', 'highlander_f'], 'brandaria', -12], [['film_legion', 'film_legion_b'], 'empire', 56]];
    for (let i = 0; i < many2; i++) {
      const [names, , cx] = blocks[i % 3]!;
      const n = Math.floor(i / 3);
      const [col, row] = [n % 22, Math.floor(n / 22)];
      const m = cast.kind(names[n % names.length]!).idle!;
      // Two roads stay open between them
      army.put(m.u, cx + (col - 10.5) * 2.05 + (col > 10 ? 2.4 : 0) + rng.range(-0.25, 0.25), 0, 130 + row * 2.3 + Math.floor(row / 6) * 3.4 + rng.range(-0.25, 0.25), { fps: m.fps * 0.7, phase: rng.range(0, 9), size: 1.28 });
    }
    for (let i = 0; i < 54; i++) {
      const [, kind, cx] = blocks[i % 3]!;
      const n = Math.floor(i / 3);
      const f = kind === 'brandaria' ? sheet.get('flag') : sheet.get(`flag/${kind === 'aeriador' && n % 2 ? 'dwarves' : kind}`);
      army.put(f, cx + ((n % 6) - 2.5) * 8.4, 0.4, 128.6 + Math.floor(n / 6) * 17.2, { fps: 7, phase: i * 1.7, size: 1.25 });
    }
    const camp = lens.crowd(new Crowd(200));
    for (let i = 0; i < many('flask', 'tents'); i++) {
      const [x, z] = [rng.range(-150, 150), rng.range(196, 300)];
      camp.put(cast.kind('tent').idle!.d, x, 0, z, { size: rng.range(1.5, 2), flip: i % 2 === 0 });
      if (i % 7 === 0) fire(still, bits, x + 4, high(x, z), z + 3, 0.8, { smoke: 1.2, high: 8 });
    }
    // ---- And the city gets up
    const folk = lens.crowd(new Crowd(400));
    const streets = this.set.c.streets.filter((s) => s.length > 1);
    const { fort } = this.set.c;
    for (let i = 0; i < many('flask', 'folk'); i++) {
      const s = rng.pick(streets);
      const j = rng.int(1, s.length - 1);
      const [p, q] = [s[j - 1]!, s[j]!];
      const a = Math.atan2(q.y - p.y, q.x - p.x);
      const m = cast.kind(['farm_woman', 'citizen_b', 'highlander_calm', 'highlander_calm_f', 'mid_boy'][i % 5]!).walk!;
      const way = Math.abs(Math.cos(a)) > 0.7 ? 's' : Math.sin(a) > 0 ? 'd' : 'u';
      folk.put(m[way], p.x - fort.cx + rng.range(-1, 1), 0, p.y - fort.cy + rng.range(-1, 1), { fps: m.fps * 0.7, phase: rng.range(0, 99), size: 1.15, flip: way === 's' && Math.cos(a) < 0, vx: Math.cos(a) * 1.2, vz: Math.sin(a) * 1.2, wrap: Math.max(3, Math.hypot(q.x - p.x, q.y - p.y)) });
    }
    this.count.armies = many2;
    this.count.folk = folk.count;

    this.live = lens.crowd(new Crowd(120, true));
    this.quick = lens.smoke(new Puffs(600, true));
    const up = D.y - high(HIM.x, HIM.z);
    const make = (name: string, clip: string, size: number): Unit => unit(cast.kind(name), clip, HIM.x, HIM.z, 0, { y: up, size });
    this.him = { close: make('close', 'keep', 1), mid: make('mid', 'keep', 1), small: make('small', 'heart', 1) };
    for (let i = 0; i < many('flask', 'birds'); i++) this.birds.push({ u: unit(cast.kind('bird'), 'fly', 0, 0, 0, { size: rng.range(1.3, 1.9), since: -rng.range(0, 3) }), x: -40 + rng.range(-24, 24), y: 40 + rng.range(-8, 8), z: 120 + rng.range(-20, 20), vx: rng.range(10, 12), vz: -rng.range(5, 7), seed: rng.range(0, 9) });
    this.script();
    moved();
  }

  private script(): void {
    const { booth, cues } = this;
    const { sound } = booth;
    cues.push(
      [0.05, () => { booth.music('flask'); sound.bed('wind', 0.45, 3); }],
      [T.toast + 0.4, () => sound.choir([0, 7], 4.4, 0.5)],
      [T.flows, () => sound.bed('wind', 0.3, 1)],
      [T.heart + 0.3, () => booth.pipes()],
      [T.rise + 4, () => sound.bed('crowd', 0.12, 5)],
      [T.rise + 7, () => sound.bell(0.4)], [T.rise + 9.6, () => sound.bell(0.32)],
      // Silence. Only the wind
      [T.end - 5, () => { booth.music('silence'); sound.bed('crowd', 0, 3); sound.bed('wind', 0.3, 2); }],
      [T.end - 1.4, () => sound.hush(1.2)],
    );
    this.say(T.words, 'caption.more', 3.6);
  }

  protected override step(dt: number): void {
    const { time: t, live, now, rng, quick, bits, him, lens } = this;
    live.clear();
    const near = t < T.far || (t >= T.heart && t < T.rise + 1.2);
    const u = near ? him.close : t < T.rise + 6.4 ? him.mid : him.small;
    if (t < T.far) play(u, 'keep', t, 0.6);
    else if (t < T.toast) play(u, 'keep', t, 0.6);
    else if (t < T.pour) play(u, 'toast', T.toast + 0.25, 0.62);
    else if (t < T.heart) play(u, 'pour', T.pour + 0.1, 0.72);
    else play(u, 'heart', T.heart + 0.3, 0.55);
    if (t > T.heart && !near) play(u, 'heart', 0, 1);
    show(live, u, t, now.right, now.ahead);
    lens.lamps.length = 0;
    // ---- What was left in it. In the first sun it is the colour of honey
    if (t > T.flows && t < T.dry) {
      const thin = smooth((T.dry - t) / 1.4) * smooth((t - T.flows) / 0.3);
      this.wet += dt * (40 + 110 * thin);
      const at: V3 = [HIM.x + 0.72, DECK.y + 1.21, HIM.z + 0.02];
      while (this.wet > 1) {
        this.wet--;
        const light = rng.chance(0.3);
        quick.put(bits.drop, { x: at[0] + rng.range(-0.02, 0.02), y: at[1], z: at[2] + rng.range(-0.02, 0.02), vx: 0.55 + 0.75 * thin + rng.range(-0.05, 0.05), vy: 0.12, vz: rng.range(-0.04, 0.04), fall: -6.6, life: 2.1, birth: t + rng.range(0, 0.03), from: 0.055 + 0.035 * thin, to: 0.05, wide: 0.6, c0: light ? 0xffe8a8 : 0xf0a030, a0: 1, c1: 0xc87820, a1: 0.9, add: light });
      }
      if (rng.chance(dt * 8)) quick.put(bits.light, { x: at[0] + 0.3, y: at[1] - 0.2, z: at[2], vy: -1.5, life: 0.5, birth: t, from: 0.18, to: 0.5, add: true, c0: 0xffc060, a0: 0.5 });
    }
    // Breath in the cold, and the sun on the metal
    if (t < T.toast && rng.chance(dt * 0.5)) for (let i = 0; i < 3; i++) quick.put(bits.dust, { x: HIM.x + 0.24, y: DECK.y + 1.62, z: HIM.z + 0.1, vx: 0.25, vy: 0.08, vz: 0.02, life: 1.8, birth: t + i * 0.1, from: 0.05, to: 0.34, c0: 0xf0f0ff, a0: 0.22, drag: 1.5 });
    if (t > T.high && t < T.high + 3) quick.put(bits.spark, { x: HIM.x + 0.55 + rng.range(-0.04, 0.04), y: DECK.y + 1.9 + rng.range(-0.08, 0.08), z: HIM.z + 0.1, life: 0.25, birth: t, from: 0.02, to: 0.05, add: true, c0: 0xfff4d0, a0: 0.9 });
    for (const b of this.birds) {
      const q = t - T.rise - 5;
      if (q < 0) continue;
      b.u.x = b.x + b.vx * q;
      b.u.z = b.z + b.vz * q;
      b.u.y = b.y + Math.sin(t * 0.8 + b.seed) * 2 - high(b.u.x, b.u.z);
      b.u.a = Math.atan2(b.vz, b.vx);
      show(live, b.u, t, now.right, now.ahead);
    }
  }
}
