import { gear, loot, need, spells, type GearData, type Rarity } from '../core/data';
import { TICK } from '../core/loop';
import { armoury, gearKey, TIERS } from '../core/items';
import type { Actor } from '../entities/actor';
import outlaws from '../../data/outlaws.json';
import type { World } from './world';

/** Something lying on the ground, waiting to be picked up. */
export interface Drop {
  kind: 'coin' | 'vial' | 'potion' | 'gear' | 'scroll' | 'good';
  /** Something out of goods.csv, and how many of it. */
  good?: string;
  n?: number;
  /** Somebody has just put it down, or there was no room for it. It waits until they have stepped away once. */
  held?: boolean;
  gear: GearData | null;
  /** The spell written on a scroll. */
  spell?: string;
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

/** Small things fly to the hero from this far away, in metres. */
const PULL = 2.6;
const PULL_AFTER = 0.55;
/** Coins and vials nobody wants fade after this many seconds. Gear and potions stay. */
export const FADES = 45;

function toss(world: World, kind: Drop['kind'], x: number, y: number, wide: number, item: GearData | null = null, angle?: number, spell?: string, n?: number, good?: string): void {
  const a = angle ?? world.rng.range(0, Math.PI * 2);
  const v = angle === undefined ? world.rng.range(0.4, 1) * wide : wide;
  world.drops.push({ kind, gear: item, x, y, z: 0.7, px: x, py: y, pz: 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: world.rng.range(3.5, 6), age: 0, spell, n, good });
}

/** In the open world every piece is made new, as strong as the place it is found in. `luck` moves it up by so many tiers. */
export function finds(world: World, level: number, luck = 0): GearData | null {
  const { rng, hero } = world;
  let roll = rng.next();
  let n = 0;
  for (const share of Object.values(loot.openOdds)) {
    if ((roll -= share) < 0) break;
    n++;
  }
  const tier = TIERS[Math.min(TIERS.length - 1, n + luck + (world.rng.chance(world.hero.talents.gives('luck') / 250) ? 1 : 0))]!;
  const bases = [...armoury.values()].filter((b) => b.from <= level);
  for (let i = 0; i < 30; i++) {
    const g = gear.get(gearKey(rng.pick(bases).id, tier, Math.max(1, Math.round(level + rng.range(-1, 1.4))), rng.int(0, 999)));
    // Two of three pieces are something this hero can wear
    if (g && (hero.canWear(g) || (i > 12 && rng.chance(0.3)))) return g;
  }
  return null;
}
/** Picks gear this hero can use and does not have yet. */
function pickGear(world: World, from?: Actor, luck = 0): GearData | null {
  if (world.map.data.open) return finds(world, from?.level || hero(world), luck);
  let roll = world.rng.next();
  let rarity: Rarity = 'fine';
  for (const [name, share] of Object.entries(loot.gearOdds)) {
    rarity = name as Rarity;
    if ((roll -= share) < 0) break;
  }
  const lying = new Set(world.drops.map((d) => d.gear?.id));
  // Legendary pieces are only ever given by the story
  const fresh = [...gear.values()].filter((g) => !g.story && world.hero.canWear(g) && !world.hero.bag.includes(g.id) && !lying.has(g.id));
  const pool = fresh.filter((g) => g.rarity === rarity);
  const list = pool.length ? pool : fresh.filter((g) => g.rarity !== 'legendary');
  return list.length ? world.rng.pick(list) : null;
}

/** Demons carry off what they cannot read. Only wizards find scrolls, and only spells they do not know yet. */
function scroll(world: World, from: Actor, chance: number): void {
  if (world.hero.who.job !== 'wizard' || !world.rng.chance(chance)) return;
  const lying = new Set(world.drops.map((d) => d.spell));
  const fresh = [...spells.values()].filter((s) => s.book && !world.hero.powers.book.includes(s.id) && !lying.has(s.id));
  if (fresh.length) toss(world, 'scroll', from.x, from.y, 1.8, null, undefined, world.rng.pick(fresh).id);
}

/** Throws out what a dead demon carried. */
const hero = (w: World): number => w.hero.level;
export function spill(world: World, from: Actor): void {
  const row = loot.drops[from.kind];
  if (!row) return;
  const { rng } = world;
  const wide = from.boss ? 9 : 2.4;
  if (from.little) {
    // In a battle against hundreds nobody stops to go through pockets
    if (rng.chance(loot.crowd.coin)) toss(world, 'coin', from.x, from.y, wide);
    if (rng.chance(loot.crowd.vial)) toss(world, 'vial', from.x, from.y, wide);
    if (rng.chance(loot.crowd.gear)) {
      const g = pickGear(world);
      if (g) toss(world, 'gear', from.x, from.y, 1.6, g);
    }
    return;
  }
  const count = (n: number): number => (n >= 1 ? Math.round(n) : rng.chance(n) ? 1 : 0);
  // Stronger ones carry more, in larger coins
  const rich = 1 + outlaws.levels.coins * Math.max(0, from.level - 1);
  let coins = Math.round(rng.int(row.coins[0], row.coins[1]) * rich * world.hero.talents.more('luck'));
  const worth = Math.max(1, Math.ceil(coins / 14));
  for (; coins > 0; coins -= worth) toss(world, 'coin', from.x, from.y, wide, null, undefined, undefined, Math.min(worth, coins));
  for (const [id, chance] of Object.entries(row.goods ?? {})) if (rng.chance(chance)) toss(world, 'good', from.x, from.y, wide * 0.6, null, undefined, undefined, 1, id);
  for (let i = count(row.vial); i > 0; i--) toss(world, 'vial', from.x, from.y, wide);
  for (let i = count(row.potion); i > 0; i--) toss(world, 'potion', from.x, from.y, wide * 0.7);
  scroll(world, from, row.scroll ?? 0);
  const items = (row.always ?? []).filter((id) => !world.hero.bag.includes(id)).map((id) => need(gear, id, 'gear.csv'));
  // Pieces are thrown in different directions, so their names can be read
  const total = items.length + count(row.gear);
  const start = rng.range(0, Math.PI * 2);
  for (let i = 0; i < total; i++) {
    const g = items[i] ?? pickGear(world, from, row.tier ?? 0);
    if (g) toss(world, 'gear', from.x, from.y, from.boss ? 4.6 : 1.6, g, start + (i / total) * Math.PI * 2);
  }
}

/** Puts something on the ground beside the hero, out of the bag. */
export function putDown(world: World, what: { gear?: GearData; good?: string; n?: number }): void {
  const h = world.hero;
  const a = h.angle + world.rng.range(-0.5, 0.5);
  const [x, y] = [h.x + Math.cos(a) * 0.7, h.y + Math.sin(a) * 0.7];
  const at = world.map.blocks(x, y) ? { x: h.x, y: h.y } : { x, y };
  world.drops.push({ kind: what.gear ? 'gear' : what.good === 'potion' ? 'potion' : 'good', gear: what.gear ?? null, good: what.good === 'potion' ? undefined : what.good, n: what.n, x: at.x, y: at.y, z: 0.4, px: at.x, py: at.y, pz: 0.4, vx: 0, vy: 0, vz: 1.5, age: 1, held: true });
}

/** Somebody throws the hero a potion. It lands beside them, on the side it came from. */
export function throwPotion(world: World, from: { x: number; y: number }): void {
  const { hero: h } = world;
  const a = Math.atan2(from.y - h.y, from.x - h.x);
  toss(world, 'potion', h.x + Math.cos(a) * 1.6, h.y + Math.sin(a) * 1.6, 0.6);
}

export function tickDrops(world: World): void {
  const h = world.hero;
  for (const d of world.drops) {
    d.px = d.x;
    d.py = d.y;
    d.pz = d.z;
    d.age += TICK;
    if (d.z > 0 || d.vz > 0) {
      d.vz -= 16 * TICK;
      d.z += d.vz * TICK;
      const x = d.x + d.vx * TICK;
      const y = d.y + d.vy * TICK;
      if (world.map.blocks(x, y)) d.vx = d.vy = 0;
      else {
        d.x = x;
        d.y = y;
      }
      if (d.z <= 0) {
        d.z = 0;
        d.vz = d.vz < -2.5 ? -d.vz * 0.35 : 0;
        d.vx *= 0.45;
        d.vy *= 0.45;
      }
    }
    if (d.age < PULL_AFTER || !h.alive) continue;
    const far = Math.hypot(h.x - d.x, h.y - d.y);
    if (d.held) {
      if (far > 1.7) d.held = false;
      else continue;
    }
    const wants = d.kind !== 'vial' || h.hp < h.maxHp;
    if (wants && d.kind !== 'gear' && d.kind !== 'scroll' && far < PULL && far > 0.01 && h.accepts(d)) {
      const v = Math.min(far, (3 + (PULL - far) * 5) * TICK);
      d.x += ((h.x - d.x) / far) * v;
      d.y += ((h.y - d.y) / far) * v;
    }
    if (wants && far < (d.kind === 'gear' || d.kind === 'scroll' ? 0.8 : 0.45)) {
      if (!h.accepts(d)) {
        d.held = true;
        world.emit({ type: 'full', name: d.gear?.name ?? '' });
        continue;
      }
      d.age = 1e6;
      h.take(world, d);
    }
  }
  world.drops = world.drops.filter((d) => d.age < FADES || (d.age < 1e6 && d.kind !== 'coin' && d.kind !== 'vial'));
}
