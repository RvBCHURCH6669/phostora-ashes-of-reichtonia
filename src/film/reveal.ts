import { skins, SKIN } from './skins';
import { Crowd, Puffs } from './crowd';
import { Film, many, type Shot } from './film';
import { PLAIN_MOOD, type Mood } from './lens';
import { smooth, type V3 } from './maths';
import { hill, MidstadSet } from './midstadSet';
import { show, Troupe, unit, type Unit } from './people';
import { drawBits } from './shapes';
import { Sheet } from './sheet';
import { Rng } from '../core/rng';
import { t } from '../core/strings';
import { drawRanges, setRanges } from './far';
import { rgb3 } from './maths';

const SIZE = 620;
/** The country around Midstad: flat where the walls are, and hills that grow towards the mountains. */
const high = (x: number, z: number): number => {
  const r = Math.hypot(x, z);
  if (r < 116) return hill(r);
  const far = smooth((r - 150) / 330);
  const wave = Math.sin(x * 0.021 + 1) * Math.cos(z * 0.017) * 9 + Math.sin(x * 0.047 + z * 0.031) * 3.4;
  // The road stays low
  const road = Math.exp(-(((x + 6) / 26) ** 2)) * smooth(z / 60);
  return Math.max(-1, far * (wave + 14 + (z < 0 ? 26 : 4)) * (1 - road * 0.85) + smooth((r - 116) / 40) * (wave * 0.12) * (1 - road));
};

const GOLD: Mood = {
  ...PLAIN_MOOD,
  sun: [-0.74, 0.36, 0.56], sunlight: [0.98, 0.76, 0.46], sky: [0.46, 0.49, 0.66], earth: [0.34, 0.29, 0.28],
  fog: rgb3(0x9aa0c0), haze: rgb3(0xffcf8a), thick: 0.00105, low: 0.004, top: rgb3(0x3a5aa0), mid: rgb3(0xa8a8c8), rim: rgb3(0xf4cfa0), cover: 0.5, lit: rgb3(0xffe0b0), dull: rgb3(0x8a7a9c),
  disc: 1, glow: 0.9, bloom: 0.75, blur: 0.85, edge: 0.55, rays: 0.9, rim2: 0.32, tint: [1.04, 1, 0.94], lift: [0.02, 0.01, 0.03], contrast: 1.08, colour: 1.14, shade: 0.55, shadow: 0.34, long: 1,
};

/**
 * The first sight of Midstad. One single take: from the wheels of a cart on the road, up over the great gate, once around the
 * walls inside the walls, and up to the banner on the palace.
 */
export class Reveal extends Film {
  protected readonly shots: readonly Shot[] = [
    { long: 25, ease: 'drift', sway: 0.7, lean: 0.35, keys: [
      { eye: [-5.6, 1.7, 226], aim: [0, 7, 150], fov: 42 },
      { eye: [-6.4, 2.3, 198], aim: [0, 13, 104], fov: 42 },
      { eye: [-9, 9, 158], aim: [1, 14, 92], fov: 44 },
      { eye: [-13, 27, 122], aim: [6, 11, 44], fov: 47 },
      { eye: [-34, 41, 78], aim: [12, 11, -6], fov: 48 },
      { eye: [-72, 50, 22], aim: [8, 13, -16], fov: 48 },
      { eye: [-66, 60, -50], aim: [6, 16, 2], fov: 47 },
      { eye: [2, 68, -88], aim: [2, 22, 4], fov: 46 },
      { eye: [72, 60, -40], aim: [0, 32, 2], fov: 44 },
      { eye: [80, 49, 34], aim: [0, 42, -2], fov: 42 },
      { eye: [66, 40, 74], aim: [0, 50, -3], fov: 40 },
    ] },
    { long: 3.4, ease: 'settle', sway: 1.4, lean: 0.35, keys: [{ eye: [66, 40, 74], aim: [0, 50, -3], fov: 40 }, { eye: [60, 39, 69], aim: [0, 52, -3], fov: 38 }] },
  ];
  protected readonly moods = [[0, GOLD]] as const;
  protected override fades = [[0, 1], [1.1, 0], [27.4, 0], [28.3, 1]] as const;
  private readonly rng = new Rng(4);
  private readonly walkers: { u: Unit; way: V3[]; at: number; v: number; long: number; high: number }[] = [];
  private live!: Crowd;
  private flock: { u: Unit; dx: number; dy: number; dz: number; seed: number }[] = [];
  private readonly set = new MidstadSet(0);

  async build(moved: () => void): Promise<void> {
    const { lens, rng } = this;
    const sheet = new Sheet();
    const cast = new Troupe(sheet, moved);
    for (const who of ['highlander_a', 'highlander_b', 'highlander_f']) cast.add(who, who, { walk: 'dsu' }, { ppm: 13, step: 2 });
    for (const who of ['farm_woman', 'citizen_b', 'highlander_calm', 'highlander_calm_f', 'farm_elder']) cast.add(who, who, { walk: 'dsu', idle: 'd' }, { ppm: 13, step: 2 });
    cast.add('wagon', 'wagon', { walk: 'us' }, { ppm: 22, step: 1, camera: 0.12 });
    cast.add('hawk', 'hawk', { idle: 'su' }, { ppm: 15 });
    for (const who of ['farm_woman', 'highlander_calm', 'citizen_b']) cast.add(`near/${who}`, who, { walk: 'dsu' }, { ppm: 24, camera: 0.12 });
    drawRanges(sheet, { rock: 0x9c96a4, shade: 0x4c4c6c, snow: 0xf4ecf0, line: 0.5, rough: 0.8 });
    drawBits(sheet);
    await Promise.all([cast.ready(), this.set.draw(sheet, moved)]);
    lens.pictures(sheet);
    lens.materials(skins(), SKIN);
    lens.ground({ x: -SIZE, z: -SIZE, w: SIZE * 2, d: SIZE * 2, high, paint: this.set.paint(SIZE), cells: 200 });
    const puffs = lens.smoke(new Puffs(2200));
    this.set.build(lens, sheet, puffs);
    // ---- Mountains all around, one row behind the other
    const far = lens.crowd(new Crowd(120));
    setRanges(far, sheet, [{ r: 2300, size: 2.9, y: -90, tint: 0xb8bce0 }, { r: 1500, size: 1.75, y: -70, tint: 0xd0ccd8 }, { r: 860, size: 0.86, y: -46, tint: 0xa8b48c }]);
    lens.wind = [1.3, 0, 0.5];
    // ---- Trees outside, in groups
    const wood = lens.crowd(new Crowd(1200));
    for (let i = 0; i < 1100; i++) {
      const a = rng.range(0, 6.28);
      const r = rng.range(128, 480);
      const [x, z] = [Math.cos(a) * r + rng.range(-9, 9), Math.sin(a) * r];
      if (Math.sin(x * 0.05) + Math.cos(z * 0.06) < 0.3 || (Math.abs(x + 6) < 17 && z > 0)) continue;
      const pine = r > 260 || rng.chance(0.3);
      wood.put(sheet.get(`tree/${pine ? 'pine' : rng.chance(0.25) ? 'autumn' : 'green'}/${i % 2}`), x, -0.2, z, { size: rng.range(1.2, 2) });
    }
    // Two trees beside the road that pass very near
    for (const [x, z] of [[-12, 206], [9, 190], [-15, 176], [12, 164]] as const) wood.put(sheet.get('tree/green/0'), x, -0.2, z, { size: 1.6 });

    // ---- Guards on every wall
    this.live = lens.crowd(new Crowd(1200, true));
    const guards = many('reveal', 'guards');
    const { fort } = this.set.c;
    const walls = fort.walls;
    for (let i = 0; i < guards; i++) {
      const w = walls[[0, 0, 0, 1, 1, 2, 3][i % 7]!]!;
      const r = (w.from + w.to) / 2 + rng.range(-0.6, 0.6);
      const from = rng.range(0, 6.28);
      const turn = rng.chance(0.5) ? 1 : -1;
      const way = Array.from({ length: 12 }, (_, k): V3 => [Math.cos(from + (k * turn * 5) / r) * r, this.set.high(w.id), Math.sin(from + (k * turn * 5) / r) * r]);
      this.send(cast, ['highlander_a', 'highlander_b', 'highlander_f'][i % 3]!, way, rng.range(1, 1.5), rng.range(0, 55), 1.15);
    }
    // ---- People in the streets, and carts on the road
    const folk = many('reveal', 'folk');
    const streets = this.set.c.streets.filter((s) => s.length > 1);
    for (let i = 0; i < folk; i++) {
      const s = rng.pick(streets).map((p): V3 => [p.x - fort.cx + rng.range(-1.6, 1.6), 0, p.y - fort.cy + rng.range(-1.2, 1.2)]);
      if (rng.chance(0.5)) s.reverse();
      this.send(cast, ['farm_woman', 'citizen_b', 'highlander_calm', 'highlander_calm_f', 'farm_elder'][i % 5]!, s, rng.range(0.9, 1.5), rng.range(0, 90), 1.1);
    }
    const road: V3[] = [[-6, 0, 300], [-4, 0, 170], [3, 0, 122], [0, 0, 108], [0, 0, 40]];
    for (let i = 0; i < 7; i++) this.send(cast, 'wagon', road, 2.6, 62 + i * 11 + (i > 1 ? 14 : 0), 1.05);
    for (let i = 0; i < 26; i++) this.send(cast, ['near/farm_woman', 'near/highlander_calm', 'near/citizen_b'][i % 3]!, road.map((p): V3 => [p[0] + rng.pick([-3, 3, 3.8, -3.8]), 0, p[2]]), 2.3, 56 + i * 4.3, 1.05);
    // ---- Birds that cross the picture
    const birds = many('reveal', 'birds');
    for (let i = 0; i < birds; i++) this.flock.push({ u: unit(cast.kind('hawk'), 'idle', 0, 0, 0, { size: rng.range(0.9, 1.4), since: rng.range(-3, 0), tint: 0x4a4658 }), dx: rng.range(-16, 16), dy: rng.range(-5, 5), dz: rng.range(-12, 12), seed: rng.range(0, 9) });

    this.count.guards = guards;
    this.count.folk = folk;
    this.cues.push([0.05, () => this.booth.sound.bed('wind', 0.35, 3)], [8.6, () => this.booth.sound.bed('crowd', 0.3, 4)], [10, () => this.booth.sound.bell(0.5)], [12.4, () => this.booth.sound.bell(0.4)], [14.8, () => this.booth.sound.bell(0.32)], [23.4, () => this.booth.news(t('area.midstad'), t('area.midstad.line'))]);
  }

  private send(cast: Troupe, who: string, way: V3[], v: number, at: number, size: number): void {
    const long = way.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - way[i]![0], p[2] - way[i]![2]), 0);
    this.walkers.push({ u: unit(cast.kind(who), 'walk', 0, 0, 0, { size, since: -this.rng.range(0, 3), rate: 0.62 * Math.max(0.8, v / 1.6) }), way, at: at % Math.max(1, long), v, long, high: way[0]![1] });
  }

  protected override step(): void {
    const { live, time, now } = this;
    live.clear();
    for (const w of this.walkers) {
      let d = (w.at + time * w.v) % w.long;
      let i = 0;
      let part = 0;
      while (i < w.way.length - 1) {
        part = Math.hypot(w.way[i + 1]![0] - w.way[i]![0], w.way[i + 1]![2] - w.way[i]![2]);
        if (d <= part || i === w.way.length - 2) break;
        d -= part;
        i++;
      }
      const [a, b] = [w.way[i]!, w.way[i + 1]!];
      const k = Math.min(1, d / Math.max(0.01, part));
      w.u.x = a[0] + (b[0] - a[0]) * k;
      w.u.z = a[2] + (b[2] - a[2]) * k;
      w.u.y = w.high;
      w.u.a = Math.atan2(b[2] - a[2], b[0] - a[0]);
      show(live, w.u, time, now.right, now.ahead);
    }
    // Two flights of birds: one as the camera crosses the wall, one around the spire
    for (const [i, f] of this.flock.entries()) {
      const second = i % 2 === 1;
      const t = time - (second ? 14.5 : 7.4);
      if (t < 0 || t > 9) continue;
      const u = f.u;
      u.x = (second ? 70 - t * 17 : -58 + t * 15) + f.dx + Math.sin(t * 1.3 + f.seed);
      const z = (second ? -62 + t * 9 : 104 - t * 8) + f.dz;
      u.z = z;
      u.y = (second ? 56 : 30) + f.dy + Math.sin(t * 0.8 + f.seed) * 2 - high(u.x, z);
      u.a = second ? Math.atan2(9, -17) : Math.atan2(-8, 15);
      show(live, u, time, now.right, now.ahead);
    }
  }
}
