import { cast, inCast } from '../core/cast';
import { dressOf, plainCharacter, weaponOf, type Character } from '../core/character';
import { weapons } from '../core/data';
import { ANGEL_CLIPS, fallenAngel, headAlone, ANGEL_BOSS_CLIPS, angelBoss } from './angel';
import { hawk, wolf } from './beasts';
import { bake, type Picture, type Shape } from './bake';
import { board, campfire, cart, hay, lamp, log, pots, tent, trader, waystone } from './camp';
import { brazier, hellThrall, HOUND_CLIPS, hound, imp, knightStatue } from './demons';
import * as A from './farm';
import { BEASTS, beast, BIRD_CLIPS, fowl, FOWLS, frog, GRAZER_CLIPS, HOP_CLIPS, HUNTER_CLIPS, owl, rabbit } from './fauna';
import * as F from './furniture';
import { BRUTE_CLIPS, burningLegion, FLY_CLIPS, infernalHexer, pitBrute, wingedFiend } from './legion';
import * as H from './highland';
import * as I from './home';
import * as N from './nature';
import { hero, measure } from './hero';
import { centaur, halved, horseman, pinned, stretcher } from './riders';
import { demonLord, LORD_CLIPS } from './demonLord';
import { CROAKER_CLIPS, croaker, FALL_CLIPS, irises, LADY_CLIPS, lilyPad, mireLady, PAD_CLIPS, waterfall } from './mire';
import * as R from './wagon';
import { EXTRA_CLIPS, PERSON_CLIPS, personPose, type Clip } from './skeleton';

// What every figure looks like. Nothing in here touches the page, so it can also run in a background worker.

export type Bytes = { w: number; h: number; px: Uint8ClampedArray };
export const glowOf = (p: Picture): Bytes | null => (p.glow ? { w: p.w, h: p.h, px: p.glow } : null);

/** Every moving thing is drawn from three sides. Facing left is the right side, flipped. */
export type Side = 0 | 1 | 2;
export const DOWN: Side = 0;
export const SIDE: Side = 1;
export const UP: Side = 2;
const FACING = [0, Math.PI / 2, Math.PI] as const;

export interface FigureDef {
  id: string;
  w: number;
  h: number;
  ox: number;
  oy: number;
  ppm: number;
  clips: Record<string, Clip>;
  shapes(clip: string, t: number, frame: number): Shape[];
  sides?: readonly Side[];
}

const STILL: Record<string, Clip> = { idle: { frames: 1, fps: 1, loop: true } };

/** The player's character on the battlefield. Someone with a shield can also raise it, standing or walking. */
export function heroDef(c: Character): FigureDef {
  const tall = measure(c, false).top;
  const half = Math.max(26, Math.ceil(tall * 16.4 + 2));
  const shield = weapons.get(weaponOf(c))!.shield;
  const own: Record<string, Clip> = { ...PERSON_CLIPS, run: EXTRA_CLIPS.run!, power: { frames: 3, fps: 9, loop: false }, ...(c.job === 'bard' ? { song: { frames: 4, fps: 6, loop: true } } : {}) };
  const { armed = false, clips: only } = dressOf(c);
  const all: Record<string, Clip> = shield ? { ...own, guard: { frames: 1, fps: 1, loop: true }, guardwalk: PERSON_CLIPS.walk! } : own;
  const clips = only ? Object.fromEntries(only.map((k) => [k, (all[k] ?? EXTRA_CLIPS[k])!])) : all;
  return {
    id: 'hero', w: half * 2, h: half * 2, ox: half, oy: Math.round(half * 1.66), ppm: 17.5, clips,
    shapes: (clip, t, f) => {
      const guard = clip.startsWith('guard');
      if (clip === 'power') {
        // Chest out, arms thrown up and wide
        const k = Math.sin(((f + 1) / 3) * Math.PI * 0.5);
        return hero(c, { frame: f, up: 0.03 * k, lean: -0.22 * k, nod: -0.25 * k, armL: [1.0 * k + 0.2, 0.5 + 0.7 * k, 0.5], armR: [1.0 * k + 0.2, 0.5 + 0.7 * k, 0.5], legL: [0.18, 0.05], legR: [-0.16, 0.05], cloak: 0.16 * k });
      }
      if (clip === 'song') return hero(c, { frame: f, up: Math.sin(t * 6.283) * 0.02, lean: 0.06, twist: Math.sin(t * 6.283) * 0.12, nod: 0.12 + Math.sin(t * 12.57) * 0.06, armL: [0.95, 0.25, 0.9], armR: [0.45 + Math.sin(t * 12.57) * 0.16, 0.1, 1.5], legR: [-0.1, 0.05] }, { playing: true });
      const q = personPose(guard ? (clip === 'guard' ? 'idle' : 'walk') : clip, t, f);
      // Somebody with full arms holds them in front
      if (dressOf(c).carries && clip !== 'pray' && clip !== 'climb' && clip !== 'death') return hero(c, { ...q, armL: [0.75, 0.05, 1.1], armR: [0.75, 0.05, 1.1], lean: (q.lean ?? 0) + 0.05 });
      return hero(c, guard ? { ...q, armL: [1.15, -0.3, 0.75], twist: (q.twist ?? 0) * 0.3 - 0.2 } : q, { armed });
    },
  };
}

/** The figure of a creature, a thing, or somebody from data/cast.json. */
export function figureDef(id: string): FigureDef {
  const f = FIGURES[id];
  if (f) return f;
  if (id.startsWith('hero:')) {
    // Somebody of this class and people, for the stage in the debug menu
    const [, job, people, body] = id.split(':');
    return { ...heroDef(plainCharacter(job!, people!, body as 'm')), id };
  }
  if (inCast(id)) {
    const c = cast(id);
    if (c.dress.half) return { id, w: 48, h: 40, ox: 24, oy: 24, ppm: 17.5, sides: [DOWN], clips: { idle: { frames: 2, fps: 1.4, loop: true }, talk: { frames: 4, fps: 3, loop: true } }, shapes: (clip, t, f) => halved(c, c.dress.half === 'up', clip, t, f) };
    if (c.dress.horse && c.dress.rider) return { id, w: 104, h: 100, ox: 52, oy: 74, ppm: 17.5, clips: { idle: PERSON_CLIPS.idle!, walk: { frames: 8, fps: 15, loop: true } }, shapes: (clip, t, f) => horseman(c, clip, t, f) };
    if (c.dress.horse) return { id, w: 92, h: 92, ox: 46, oy: 70, ppm: 17.5, clips: { idle: PERSON_CLIPS.idle!, walk: { frames: 8, fps: 10, loop: true }, talk: EXTRA_CLIPS.talk! }, shapes: (clip, t, f) => centaur(c, clip, t, f) };
    if (c.dress.carried) return { id, w: 84, h: 74, ox: 42, oy: 48, ppm: 17.5, clips: { idle: { frames: 2, fps: 1.2, loop: true }, walk: PERSON_CLIPS.walk! }, shapes: (clip, t, f) => stretcher(c, clip, t, f) };
    return { ...heroDef(c), id };
  }
  throw new Error(`There is no figure called "${id}".`);
}

/** A thing that only stands there: how large its picture is, and where on it the ground is. */
const thing = (id: string, w: number, h: number, up: number, shapes: () => Shape[]): FigureDef => ({ id, w, h, ox: w >> 1, oy: h - up, ppm: 17, clips: STILL, sides: [DOWN], shapes });
const THINGS: FigureDef[] = [
  thing('bunk', 44, 62, 12, F.bunk), thing('cot', 40, 26, 10, F.cot), thing('bucket', 18, 20, 6, F.bucket), thing('cards', 58, 42, 14, F.cards), thing('stool', 18, 20, 6, F.stool), thing('desk', 46, 44, 14, F.desk),
  thing('shelf', 40, 58, 8, F.shelf), thing('rack', 40, 52, 8, F.rack), thing('crate', 24, 30, 9, F.crate), thing('barrel', 20, 30, 7, F.barrel), thing('rubble', 56, 40, 14, F.rubble), thing('barricade', 60, 42, 10, F.barricade),
  thing('column', 26, 82, 10, () => F.column()), thing('stump', 60, 50, 14, () => F.column(true)), thing('fountain', 70, 84, 26, F.fountain), thing('stall', 50, 56, 12, () => F.stall()), thing('stall_1', 50, 56, 12, () => F.stall(0x2c56b0, [0xe8e0d0, 0x8ab0e0, 0xd8b060])), thing('stall_2', 50, 56, 12, () => F.stall(0xc88a2c, [0xa04a8a, 0xe8d8a0, 0x6a4a8a])), thing('stall_3', 50, 56, 12, () => F.stall(0x3a7a54, [0xe8c0a0, 0xf0f0f4, 0xb06a48])), thing('bollard', 34, 28, 13, F.bollard), thing('cargo', 60, 44, 10, F.cargo),
  thing('torch', 14, 34, 6, F.torch), thing('long_table', 72, 50, 20, () => F.longTable()), thing('long_table_bare', 72, 50, 20, () => F.longTable(true)), thing('high_seat', 34, 58, 10, F.highSeat), thing('pallet', 40, 24, 11, F.pallet), thing('family_room', 130, 158, 112, F.familyRoom), thing('chained', 34, 48, 14, F.chained),
  thing('round_table', 94, 86, 36, R.roundTable), thing('throne', 26, 52, 9, R.throne), thing('railing', 40, 24, 6, () => R.railing()), thing('railing_broken', 40, 24, 6, () => R.railing(true)), thing('well', 34, 46, 12, R.well), thing('shrine', 22, 42, 8, R.shrine), thing('scarecrow', 30, 38, 5, R.scarecrow),
  thing('wreck', 52, 46, 14, R.wreck), thing('ladder', 22, 44, 8, R.ladder), thing('siege_ladder', 26, 102, 26, R.siegeLadder), ...[0, 1, 2].map((i) => thing(`pinned_${i}`, 52, 36, 15, () => pinned(i))), thing('nets', 42, 34, 6, R.nets), thing('beached', 60, 34, 12, R.beached), thing('charred_0', 40, 54, 6, () => R.charred(0)), thing('charred_1', 40, 58, 6, () => R.charred(1)), thing('charred_2', 36, 48, 6, () => R.charred(2)),
  thing('menhir_0', 24, 48, 9, () => H.menhir(0)), thing('menhir_1', 24, 40, 9, () => H.menhir(1)), thing('menhir_2', 24, 48, 9, () => H.menhir(2)), thing('cairn', 30, 30, 11, H.cairn), thing('high_cross', 28, 56, 11, H.highCross), thing('mercat_cross', 62, 108, 27, H.mercatCross),
  thing('dummy', 28, 40, 7, H.dummy), thing('anvil', 24, 26, 8, H.anvil), thing('peat', 34, 28, 10, H.peat), thing('laundry_0', 62, 44, 6, () => H.laundry(0)), thing('laundry_1', 62, 44, 6, () => H.laundry(1)), thing('woodpile', 36, 34, 12, H.woodpile), thing('sacks', 30, 24, 9, H.sacks), thing('signpost', 40, 46, 7, H.signpost),
  thing('fallen_0', 52, 24, 13, () => H.fallen(0)), thing('fallen_1', 52, 24, 13, () => H.fallen(1)), thing('fallen_2', 52, 24, 13, () => H.fallen(2)), thing('basket', 20, 32, 9, H.basket),
];

const FARM: FigureDef[] = [
  { ...thing('millwheel', 70, 66, 14, () => A.millwheel(0)), clips: { idle: { frames: 8, fps: 9, loop: true } }, shapes: (_, t) => A.millwheel(t) },
  { ...thing('rowboat', 56, 34, 14, () => A.rowboat(0)), clips: { idle: { frames: 6, fps: 3, loop: true } }, shapes: (_, t) => A.rowboat(t) },
  { ...thing('owl', 16, 22, 5, () => A.bench()), clips: { idle: { frames: 8, fps: 2.4, loop: true } }, shapes: (_, t) => owl(t) },
  thing('bench', 30, 24, 8, A.bench), thing('trough', 34, 24, 9, A.trough), thing('beehive', 32, 30, 8, A.beehive), thing('handcart', 46, 34, 12, A.handcart), thing('drywall', 40, 24, 8, () => A.drywall()), thing('drywall_v', 18, 44, 18, () => A.drywall(true)),
  thing('railside', 14, 44, 18, () => A.railside()), thing('railside_broken', 18, 44, 18, () => A.railside(true)), thing('wattle', 40, 20, 6, A.wattle), ...[0, 1, 2].map((i) => thing(`vines_${i}`, 42, 30, 7, () => A.vines(i))), ...[0, 1, 2].map((i) => thing(`greens_${i}`, 38, 20, 7, () => A.greens(i))),
  thing('sheaves', 26, 28, 9, A.sheaves), thing('haystack', 42, 52, 14, A.haystack), thing('milestone', 16, 26, 7, A.milestone), thing('waysign', 34, 38, 6, A.waysign), thing('grave_0', 16, 22, 7, () => A.grave(0)), thing('grave_1', 16, 22, 7, () => A.grave(1)), thing('memorial', 42, 52, 15, A.memorial),
  ...[0, 1, 2].map((i) => thing(`flowers_${i}`, 18, 22, 7, () => A.flowers(i))), thing('washing', 38, 24, 11, A.washing), thing('parapet', 34, 22, 6, () => A.parapet()), thing('parapet_v', 18, 38, 14, () => A.parapet(true)), thing('handrail', 40, 24, 6, A.handrail), thing('coop', 34, 34, 14, A.coop), thing('streetlight', 26, 44, 7, A.streetlight),
  thing('chest', 26, 26, 9, () => A.chest(false)), thing('chest_open', 26, 32, 9, () => A.chest(true)), thing('hides', 40, 36, 6, A.hides),
];
/** What stands in the houses. Three quilts, four meals. */
const HOME: FigureDef[] = [
  ...([[0xa84440, 0xe8cc84], [0x4c7a90, 0xe8dcb4], [0x66804c, 0xdcac5c]] as const).map(([q, d], i) => thing(`home_bed_${i}`, 30, 52, 20, () => I.bed(q, d))),
  ...[0, 1, 2, 3].map((i) => thing(`home_table_${i}`, 34, 36, 12, () => I.table(i))), thing('home_cradle', 20, 22, 7, I.cradle), thing('home_hearth', 46, 64, 9, I.hearth), thing('home_chair', 16, 26, 6, I.chair), thing('home_dresser', 30, 46, 8, I.dresser), thing('home_cupboard', 26, 44, 8, I.cupboard),
  thing('home_loom', 32, 42, 7, I.loom), thing('home_wheel', 24, 34, 6, I.wheel), thing('home_counter', 42, 34, 9, I.counter), thing('home_oven', 28, 50, 12, I.oven), thing('home_candle', 12, 32, 5, I.candle), thing('home_tub', 22, 22, 9, I.tub), thing('home_game_0', 16, 20, 6, () => I.pastime(0)), thing('home_game_1', 16, 20, 6, () => I.pastime(1)),
];
export const HOME_THINGS = HOME.map((t) => t.id);
/** Everything for the open world: what can be gathered (and what is left of it), the deep forest, the beach, and the settlements. */
const OPEN_AIR: FigureDef[] = [
  thing('gn_wood', 34, 56, 7, () => N.timber(true)), thing('gn_wood_0', 26, 20, 8, () => N.timber(false)), thing('gn_stone', 34, 28, 9, () => N.ore(null, true)), thing('gn_stone_0', 30, 18, 8, () => N.ore(null, false)), thing('gn_iron', 34, 28, 9, () => N.ore(0xd0703a, true)), thing('gn_iron_0', 30, 18, 8, () => N.ore(null, false)), thing('gn_silver', 34, 28, 9, () => N.ore(0xe8f0ff, true)), thing('gn_silver_0', 30, 18, 8, () => N.ore(null, false)),
  ...(['yarrow', 'heartleaf', 'moonwort', 'flax'] as const).flatMap((k) => [thing(`gn_${k}`, 24, 30, 8, () => N.herb(k)), thing(`gn_${k}_0`, 16, 12, 6, () => N.herb('cut'))]),
  thing('gn_berry', 32, 28, 8, () => N.berries(true)), thing('gn_berry_0', 32, 28, 8, () => N.berries(false)), thing('gn_mushroom', 24, 18, 8, () => N.caps(true)), thing('gn_mushroom_0', 24, 14, 8, () => N.caps(false)),
  ...[0, 1].map((i) => thing(`fern_${i}`, 30, 24, 10, () => N.fern(i))), thing('moss_log', 48, 30, 9, N.fallenLog), ...[0, 1].map((i) => thing(`moss_rock_${i}`, 34, 26, 9, () => N.mossRock(i))), ...[0, 1].map((i) => thing(`old_wall_${i}`, 54, 50, 10, () => N.ruin(i))),
  ...[0, 1].map((i) => thing(`driftwood_${i}`, 42, 24, 11, () => N.driftwood(i))), thing('ship_ribs', 98, 60, 16, N.wreckRibs), thing('crab_pot', 24, 22, 8, N.crabPot), thing('fish_rack', 44, 40, 8, N.fishRack), thing('pier_post', 12, 28, 8, N.pierPost),
  thing('palisade', 42, 46, 7, () => N.palisade()), thing('palisade_v', 16, 64, 19, () => N.palisade(true)), thing('log_pile', 50, 36, 13, N.logPile), thing('saw_horse', 44, 34, 11, N.sawHorse), thing('mine_mouth', 96, 74, 16, N.mineMouth), thing('ore_cart', 28, 34, 11, N.oreCart),
  ...[0, 1].map((i) => thing(`iris_${i}`, 30, 34, 9, () => irises(i))),
  thing('craft_bench', 44, 36, 11, N.workbench), thing('craft_forge', 50, 62, 16, N.smithFire), thing('craft_alchemy', 40, 40, 10, N.alchemyTable), thing('cook_pot', 30, 42, 12, N.cookPot),
];
export const OPEN_THINGS = OPEN_AIR.map((t) => t.id);
/** The animals. Their pictures are as large as they are long. */
const FAUNA: FigureDef[] = [
  ...Object.entries(BEASTS).map(([id, b]): FigureDef => {
    const ppm = 16.5;
    const half = Math.ceil((b.long / 2 + Math.max(b.neck + b.head * 2 + b.snout, b.tailLong) + 0.14) * ppm);
    const high = Math.ceil((b.high + b.deep + b.neck * b.rise + b.head * 2 + b.ears + (b.horns === 'antlers' ? 0.5 : 0.1)) * ppm);
    const low = Math.ceil((b.long / 2 + b.neck) * ppm * 0.62) + 4;
    const hunts = id === 'bear' || id === 'boar';
    return { id, w: half * 2, h: high + low, ox: half, oy: high, ppm, clips: hunts ? HUNTER_CLIPS : GRAZER_CLIPS, shapes: (c, t, f) => beast(b, c, t, f) };
  }),
  ...Object.entries(FOWLS).map(([id, b]): FigureDef => ({ id, w: Math.ceil(24 * b.size + 10), h: Math.ceil((20 + b.neck * 18) * b.size + 14), ox: Math.ceil(12 * b.size + 5), oy: Math.ceil((14 + b.neck * 18) * b.size + 7), ppm: 18, clips: BIRD_CLIPS, shapes: (c, t) => fowl(b, c, t) })),
  { id: 'rabbit', w: 20, h: 22, ox: 10, oy: 15, ppm: 20, clips: HOP_CLIPS, shapes: (c, t) => rabbit(c, t) }, { id: 'squirrel', w: 20, h: 22, ox: 10, oy: 15, ppm: 20, clips: HOP_CLIPS, shapes: (c, t) => rabbit(c, t, true) }, { id: 'frog', w: 14, h: 14, ox: 7, oy: 9, ppm: 21, clips: HOP_CLIPS, shapes: (c, t) => frog(c, t) },
];

/** Demons that only some places need. They are drawn when a chapter asks for them. */
export const LATE: readonly string[] = ['lamp_out', 'siege_ladder', 'pinned_0', 'pinned_1', 'pinned_2', 'demon_lord', 'angel_boss', 'mire_lady', 'mire_lady_dark', 'croaker', 'lily_pad', 'waterfall', 'long_table', 'long_table_bare', 'high_seat', 'pallet', 'family_room', 'stall_1', 'stall_2', 'stall_3', 'menhir_0', 'menhir_1', 'menhir_2', 'cairn', 'high_cross', 'mercat_cross', 'dummy', 'anvil', 'peat', 'laundry_0', 'laundry_1', 'woodpile', 'sacks', 'signpost', 'fallen_0', 'fallen_1', 'fallen_2', 'basket', 'fallen_angel', 'fergus_head', 'spring', 'ladder', 'burning_legion', 'winged_fiend', 'infernal_hexer', 'pit_brute', 'wagon', 'wreck', 'round_table', 'throne', 'railing', 'railing_broken', 'well', 'shrine', 'scarecrow', 'nets', 'beached', 'charred_0', 'charred_1', 'charred_2', ...HOME.map((f) => f.id), ...OPEN_THINGS, ...FARM.map((f) => f.id), ...FAUNA.map((f) => f.id)];

/** Everything that is not a person. */
export const FIGURES: Record<string, FigureDef> = {
  imp: { id: 'imp', w: 58, h: 56, ox: 29, oy: 43, ppm: 22.5, clips: PERSON_CLIPS, shapes: (c, t, f) => imp(personPose(c, t, f)) },
  hell_thrall: { id: 'hell_thrall', w: 68, h: 66, ox: 34, oy: 54, ppm: 21, clips: PERSON_CLIPS, shapes: (c, t, f) => hellThrall(personPose(c, t, f), 0) },
  hell_thrall_2: { id: 'hell_thrall_2', w: 68, h: 66, ox: 34, oy: 54, ppm: 20, clips: PERSON_CLIPS, shapes: (c, t, f) => hellThrall(personPose(c, t, f), 1) },
  hell_thrall_3: { id: 'hell_thrall_3', w: 68, h: 66, ox: 34, oy: 54, ppm: 22, clips: PERSON_CLIPS, shapes: (c, t, f) => hellThrall(personPose(c, t, f), 2) },
  hellhound: { id: 'hellhound', w: 90, h: 80, ox: 45, oy: 58, ppm: 20, clips: HOUND_CLIPS, shapes: (c, t, f) => hound(c, t, f, false) },
  gravemaw: { id: 'gravemaw', w: 210, h: 200, ox: 105, oy: 150, ppm: 52, clips: HOUND_CLIPS, shapes: (c, t, f) => hound(c, t, f, true) },
  burning_legion: { id: 'burning_legion', w: 84, h: 82, ox: 42, oy: 64, ppm: 21.5, clips: PERSON_CLIPS, shapes: (c, t, f) => burningLegion(personPose(c, t, f)) },
  winged_fiend: { id: 'winged_fiend', w: 104, h: 84, ox: 52, oy: 60, ppm: 24, clips: FLY_CLIPS, shapes: wingedFiend },
  infernal_hexer: { id: 'infernal_hexer', w: 72, h: 84, ox: 36, oy: 66, ppm: 21, clips: PERSON_CLIPS, shapes: (c, t, f) => infernalHexer(personPose(c, t, f), t) },
  pit_brute: { id: 'pit_brute', w: 176, h: 152, ox: 88, oy: 118, ppm: 36, clips: BRUTE_CLIPS, shapes: pitBrute },
  demon_lord: { id: 'demon_lord', w: 236, h: 212, ox: 118, oy: 168, ppm: 58, clips: LORD_CLIPS, shapes: demonLord },
  fallen_angel: { id: 'fallen_angel', w: 148, h: 132, ox: 74, oy: 100, ppm: 20.5, clips: ANGEL_CLIPS, shapes: fallenAngel },
  angel_boss: { id: 'angel_boss', w: 224, h: 200, ox: 112, oy: 150, ppm: 31, clips: ANGEL_BOSS_CLIPS, shapes: angelBoss },
  mire_lady: { id: 'mire_lady', w: 240, h: 240, ox: 120, oy: 188, ppm: 58, clips: LADY_CLIPS, shapes: (c, t, f) => mireLady(c, t, f) },
  mire_lady_dark: { id: 'mire_lady_dark', w: 240, h: 240, ox: 120, oy: 188, ppm: 58, clips: LADY_CLIPS, shapes: (c, t, f) => mireLady(c, t, f, true) },
  croaker: { id: 'croaker', w: 44, h: 42, ox: 22, oy: 28, ppm: 21, clips: CROAKER_CLIPS, shapes: croaker },
  lily_pad: { id: 'lily_pad', w: 56, h: 48, ox: 28, oy: 28, ppm: 17, clips: PAD_CLIPS, sides: [DOWN], shapes: (c, t) => lilyPad(c, t) },
  waterfall: { id: 'waterfall', w: 176, h: 128, ox: 88, oy: 104, ppm: 19, clips: FALL_CLIPS, sides: [DOWN], shapes: (_, t) => waterfall(t) },
  fergus_head: { id: 'fergus_head', w: 30, h: 34, ox: 15, oy: 17, ppm: 21, clips: { idle: { frames: 8, fps: 14, loop: true } }, sides: [DOWN], shapes: (_, t) => headAlone(t) },
  wagon: { id: 'wagon', w: 104, h: 104, ox: 52, oy: 66, ppm: 17.5, clips: { idle: { frames: 2, fps: 1.4, loop: true }, walk: { frames: 8, fps: 9, loop: true } }, shapes: (c, t) => R.wagon(c, t) },
  spring: { id: 'spring', w: 70, h: 84, ox: 35, oy: 58, ppm: 17, clips: { idle: { frames: 8, fps: 11, loop: true } }, sides: [DOWN], shapes: (_, t) => F.spring(t) },
  wolf: { id: 'wolf', w: 78, h: 70, ox: 39, oy: 50, ppm: 19, clips: HOUND_CLIPS, shapes: (c, t, f) => wolf(c, t, f) },
  hawk: { id: 'hawk', w: 40, h: 40, ox: 20, oy: 20, ppm: 21, clips: { idle: { frames: 6, fps: 9, loop: true }, dive: { frames: 1, fps: 1, loop: true } }, shapes: (c, t) => hawk(c, t) },
  statue: { id: 'statue', w: 52, h: 76, ox: 26, oy: 64, ppm: 16, clips: STILL, sides: [DOWN], shapes: () => knightStatue() },
  tent: { id: 'tent', w: 60, h: 48, ox: 30, oy: 32, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => tent() },
  cart: { id: 'cart', w: 52, h: 56, ox: 26, oy: 44, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => cart() },
  lamp: { id: 'lamp', w: 24, h: 40, ox: 10, oy: 34, ppm: 18, clips: STILL, sides: [DOWN], shapes: () => lamp() },
  lamp_out: { id: 'lamp_out', w: 24, h: 40, ox: 10, oy: 34, ppm: 18, clips: STILL, sides: [DOWN], shapes: () => lamp(false) },
  waystone: { id: 'waystone', w: 24, h: 44, ox: 12, oy: 36, ppm: 18, clips: STILL, sides: [DOWN], shapes: () => waystone() },
  campfire: { id: 'campfire', w: 28, h: 24, ox: 14, oy: 14, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => campfire() },
  board: { id: 'board', w: 48, h: 52, ox: 24, oy: 40, ppm: 19, clips: STILL, sides: [DOWN], shapes: () => board() },
  hay: { id: 'hay', w: 36, h: 28, ox: 18, oy: 20, ppm: 19, clips: STILL, sides: [DOWN], shapes: () => hay() },
  pots: { id: 'pots', w: 32, h: 30, ox: 16, oy: 20, ppm: 18, clips: STILL, sides: [DOWN], shapes: () => pots() },
  trader: { id: 'trader', w: 58, h: 60, ox: 29, oy: 48, ppm: 17, clips: { idle: { frames: 4, fps: 4, loop: true } }, shapes: (_, t, f) => trader(t, f) },
  log: { id: 'log', w: 36, h: 18, ox: 18, oy: 12, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => log() },
  brazier: { id: 'brazier', w: 32, h: 32, ox: 16, oy: 26, ppm: 17, clips: STILL, sides: [DOWN], shapes: () => brazier() },
  ...Object.fromEntries([...THINGS, ...HOME, ...OPEN_AIR, ...FARM, ...FAUNA].map((t) => [t.id, t])),
};

/** Every picture of one move seen from one side, with its glow. */
/** A weak phone gets every second picture of the long moves. They take the same time. */
export const thinned = (c: Clip): Clip => (c.frames > 4 ? { ...c, frames: Math.ceil(c.frames / 2), fps: (c.fps * Math.ceil(c.frames / 2)) / c.frames } : c);
export function strip(def: FigureDef, clip: string, side: Side, thin = false): { body: Bytes; glow: Bytes | null }[] {
  const n = def.clips[clip]!.frames;
  const step = thin && n > 4 ? 2 : 1;
  return Array.from({ length: Math.ceil(n / step) }, (_, i) => {
    const f = i * step;
    const p = bake(def.shapes(clip, f / n, f), { ...def, facing: FACING[side] });
    return { body: { w: p.w, h: p.h, px: p.px }, glow: glowOf(p) };
  });
}
