import barksJson from '../../data/barks.json';
import bossesJson from '../../data/bosses.json';
import classesCsv from '../../data/classes.csv?raw';
import encountersJson from '../../data/encounters.json';
import enemiesCsv from '../../data/enemies.csv?raw';
import gearCsv from '../../data/gear.csv?raw';
import itemsCsv from '../../data/items.csv?raw';
import levelsCsv from '../../data/levels.csv?raw';
import lootJson from '../../data/loot.json';
import tuningJson from '../../data/tuning.json';
import { num, parseCsv, type Row } from './csv';

export type Stat = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type Scores = Record<Stat, number>;

export interface ClassData {
  id: string;
  name: string;
  baseHealth: number;
  healthPerLevel: number;
  armour: number;
  castingStat: Stat | null;
  weapon: string;
  scores: Scores;
}
export interface WeaponData {
  id: string;
  name: string;
  kind: 'melee' | 'arrow' | 'bolt' | 'fire';
  base: number;
  stat: Stat;
  cooldown: number;
  reach: number;
  arc: number;
  knock: number;
  shotSpeed: number;
  mana: number;
  /** How far the fire spreads where the shot lands, in metres. */
  blast: number;
  picture: string;
}
export type GearSlot = 'weapon' | 'armour' | 'ring' | 'trinket';
export const GEAR_SLOTS: readonly GearSlot[] = ['weapon', 'armour', 'ring', 'trinket'];
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
/** What a piece of gear gives. Armour, damage, crit and speed are in percent. */
export const BONUSES = ['health', 'armour', 'damage', 'crit', 'speed', 'mana', 'stamina'] as const;
export type Bonus = (typeof BONUSES)[number];
export interface GearData {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  /** "any", or the weapon its owner must use. */
  fits: string;
  picture: string;
  colour: number;
  bonus: Record<Bonus, number>;
  line: string;
}
export interface LootRow {
  coins: [number, number];
  /** Chances from 0 to 1. For a boss these are how many. */
  vial: number;
  potion: number;
  gear: number;
  always?: string[];
}
export interface EnemyData {
  id: string;
  name: string;
  figures: string[];
  brain: 'swarm' | 'hound' | 'boss';
  health: number;
  armour: number;
  speed: number;
  radius: number;
  length: number;
  weight: number;
  damage: number;
  reach: number;
  windup: number;
  recover: number;
  cooldown: number;
  xp: number;
  courage: string;
}
export interface BossAttack {
  warning: number;
  [key: string]: unknown;
}
export interface BossPhase {
  below: number;
  pause: number;
  speed: number;
  attacks: string[];
  /** The boss cannot be hurt until these helpers are dead. */
  guard?: { goal: string; pause: number; attacks: string[]; summon: { id: string; count: number }[] };
  /** The place turns red and the boss stops holding back. */
  fury?: boolean;
}
export interface BossData {
  title: string;
  roar: number;
  /** Extra damage it takes while stunned, as a share. */
  stunBonus: number;
  lines: Record<string, string[]>;
  phases: BossPhase[];
  attacks: Record<string, BossAttack>;
}
export interface Wave {
  goal: string;
  wait: number;
  potions?: number;
  spawn: { id: string; count: number; at?: number[] }[];
}
export interface Encounter {
  checkpointEveryWave: boolean;
  waves: Wave[];
  done: string;
}

const RAD = Math.PI / 180;

function table<T extends { id: string }>(file: string, text: string, read: (r: Row, n: (column: string) => number) => T): Map<string, T> {
  const out = new Map<string, T>();
  for (const row of parseCsv(text)) out.set(row.id!, read(row, (c) => num(row, c, file)));
  return out;
}

export const classes = table<ClassData>('classes.csv', classesCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  baseHealth: n('base_health'),
  healthPerLevel: n('health_per_level'),
  armour: n('armour'),
  castingStat: r.casting_stat === 'none' ? null : (r.casting_stat as Stat),
  weapon: r.start_weapon!,
  scores: { str: n('str'), dex: n('dex'), con: n('con'), int: n('int'), wis: n('wis'), cha: n('cha') },
}));

export const weapons = table<WeaponData>('items.csv', itemsCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  kind: r.kind as WeaponData['kind'],
  base: n('base_damage'),
  stat: r.stat as Stat,
  cooldown: n('cooldown'),
  reach: n('reach'),
  arc: n('arc_degrees') * RAD,
  knock: n('knock'),
  shotSpeed: n('shot_speed'),
  mana: n('mana'),
  blast: n('blast'),
  picture: r.picture!,
}));

export const gear = table<GearData>('gear.csv', gearCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  slot: r.slot as GearSlot,
  rarity: r.rarity as Rarity,
  fits: r.fits!,
  picture: r.picture!,
  colour: parseInt(r.colour!, 16),
  bonus: Object.fromEntries(BONUSES.map((b) => [b, n(b)])) as Record<Bonus, number>,
  line: r.line!,
}));
/** Experience needed to reach each level. The first entry is level 1. */
export const levels: readonly number[] = parseCsv(levelsCsv).map((r) => num(r, 'xp', 'levels.csv'));
export const loot = lootJson as unknown as {
  rarities: Record<Rarity, { name: string; colour: string }>;
  vialHeal: number;
  duplicateCoins: number;
  drops: Record<string, LootRow>;
  gearOdds: Partial<Record<Rarity, number>>;
};

export const enemies = table<EnemyData>('enemies.csv', enemiesCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  figures: r.figures!.split('|'),
  brain: r.brain as EnemyData['brain'],
  health: n('health'),
  armour: n('armour'),
  speed: n('speed'),
  radius: n('radius'),
  length: n('length'),
  weight: n('weight'),
  damage: n('damage'),
  reach: n('reach'),
  windup: n('windup'),
  recover: n('recover'),
  cooldown: n('cooldown'),
  xp: n('xp'),
  courage: r.courage!,
}));

export const bosses = bossesJson as unknown as Record<string, BossData>;
export const encounters = encountersJson as unknown as Record<string, Encounter>;
export const barks = barksJson as Record<string, string[]>;
export const tuning = tuningJson;

export function need<T>(map: Map<string, T>, id: string, file: string): T {
  const v = map.get(id);
  if (!v) throw new Error(`data/${file} has no row called "${id}".`);
  return v;
}
