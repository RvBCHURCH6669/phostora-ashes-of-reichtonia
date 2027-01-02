import attacksJson from '../../data/attacks.json';
import abilitiesJson from '../../data/abilities.json';
import barksJson from '../../data/barks.json';
import bossesJson from '../../data/bosses.json';
import choicesJson from '../../data/class_choices.json';
import classesCsv from '../../data/classes.csv?raw';
import encountersJson from '../../data/encounters.json';
import enemiesCsv from '../../data/enemies.csv?raw';
import outlawsCsv from '../../data/outlaws.csv?raw';
import outlawsJson from '../../data/outlaws.json';
import gearCsv from '../../data/gear.csv?raw';
import itemsCsv from '../../data/items.csv?raw';
import levelsCsv from '../../data/levels.csv?raw';
import looksJson from '../../data/looks.json';
import lootJson from '../../data/loot.json';
import namesJson from '../../data/names.json';
import racesCsv from '../../data/races.csv?raw';
import spellsCsv from '../../data/spells.csv?raw';
import tuningJson from '../../data/tuning.json';
import talentsJson from '../../data/talents.json';
import { num, parseCsv, type Row } from './csv';
import { Armoury, tagsOf, type Tags } from './items';

export type Stat = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const STATS: readonly Stat[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export type Scores = Record<Stat, number>;

/** What a blow is made of. Some people resist some of these. */
export type Element = 'blow' | 'fire' | 'cold' | 'poison' | 'acid' | 'lightning' | 'magic' | 'holy' | 'shadow' | 'wild';
export const STATUSES = ['burning', 'poisoned', 'bleeding', 'chilled', 'slowed', 'rooted', 'feared', 'weakened'] as const;
export type Status = (typeof STATUSES)[number];
export interface SpellData {
  id: string;
  name: string;
  /** Wizards can write it in their book. The others belong to a bloodline. */
  book: boolean;
  kind: 'shot' | 'ray' | 'ward' | 'chain' | 'roots' | 'cloud';
  element: Element;
  /** Damage as a share of what the hero hits for. */
  power: number;
  cooldown: number;
  mana: number;
  speed: number;
  reach: number;
  blast: number;
  width: number;
  knock: number;
  status: Status | null;
  statusTime: number;
  statusPower: number;
  text: string;
}

export interface ClassData {
  id: string;
  name: string;
  baseHealth: number;
  healthPerLevel: number;
  armour: number;
  castingStat: Stat | null;
  weapon: string;
  weight: 'heavy' | 'medium' | 'light' | 'robe';
  /** The recommended way to spend the points. */
  scores: Scores;
  line: string;
  /** The two class abilities, and the special that comes later. */
  abilities: { id: string; name: string; text: string }[];
}
/** A question a class asks in the character creator, such as the sorcerer's bloodline. */
export interface ClassChoice {
  title: string;
  options: { id: string; name: string; text: string; weapon?: string; colours?: string[] }[];
}
export interface PeopleData {
  id: string;
  name: string;
  /** Homelands share the race "human". */
  race: string;
  passive: string;
  passiveText: string;
  about: string;
  bonus: Scores;
  /** Health and speed in percent. Size changes the figure and how easy it is to hit. */
  health: number;
  speed: number;
  size: number;
  emblem: string;
}
/** One row of choices on the Features tab. */
export interface FeatureData {
  key: string;
  kind: 'beard' | 'dwarfbeard' | 'ears' | 'ancestry' | 'horns' | 'frill' | 'beak' | 'feathers' | 'ring' | 'colour';
  only?: 'm' | 'f';
  count?: number;
  colours?: string[];
}
export interface PeopleLooks {
  skins: string[];
  freckles?: boolean;
  wear: Record<'main' | 'second' | 'trim' | 'metal' | 'leather' | 'light', string>;
  features: FeatureData[];
  marks: string[];
  /** The look this people is first shown with. */
  start: { skin: number; eyes: string; hairColour: string; paint: string; m: Record<string, number>; f: Record<string, number> };
}
export interface WeaponData {
  id: string;
  name: string;
  kind: 'melee' | 'arrow' | 'bolt' | 'fire';
  /** Which gear fits: "sword" is everything swung by hand. */
  family: 'sword' | 'bow' | 'staff';
  shield: boolean;
  base: number;
  /** "cast" is the score the class casts with. */
  stat: Stat | 'cast';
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
/** The places on the body where something can be worn. Rings have two, one for each hand. */
export const GEAR_SLOTS = ['weapon', 'offhand', 'head', 'chest', 'hands', 'legs', 'boots', 'cloak', 'ring', 'ring2', 'trinket'] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];
/** Where a piece can go. */
export const placesFor = (g: { slot: GearSlot }): GearSlot[] => (g.slot === 'ring' ? ['ring', 'ring2'] : [g.slot]);
export type Rarity = 'common' | 'fine' | 'masterwork' | 'legendary';
/** What a piece of gear gives. Armour, damage, crit and speed are in percent. */
export const BONUSES = ['health', 'armour', 'damage', 'crit', 'speed', 'mana', 'stamina'] as const;
export type Bonus = (typeof BONUSES)[number];
export interface GearData extends Tags {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  /** Taken from one of the three world bosses. There is only one of it, and its name says so. */
  boss?: boolean;
  /** "any", or the weapon its owner must use. */
  fits: string;
  picture: string;
  colour: number;
  bonus: Record<Bonus, number>;
  line: string;
  /** Only the story gives this one away. */
  story: boolean;
  /** Made from a plain thing, a tier and a level, instead of having a row of its own. */
  made: boolean;
  hands: 1 | 2;
  /** The row of items.csv that says how it fights. Empty: like the weapon the hero's class starts with. */
  weapon: string;
  /** light, medium, heavy or robe. */
  cut: string;
  /** The people whose work it is. */
  home: string;
  element: Element | '';
}
export interface TalentData {
  id: string;
  name: string;
  icon: string;
  ranks: number;
  /** Points that have to be in the same branch first. */
  needs: number;
  /** The talents it hangs on. One of them has to be learned. */
  from: string[];
  /** Its row in the tree, and its place there: 0 left, 1 in the middle, 2 right. */
  tier: number;
  side: number;
  capstone?: boolean;
  gives: Record<string, number>;
  text: string;
  /** What it is for a fighting style, a bloodline or an animal. */
  byPath?: Record<string, { name: string; icon: string; gives: Record<string, number>; text: string }>;
}
export interface TalentBranch {
  id: string;
  name: string;
  icon: string;
  colour: string;
  talents: TalentData[];
}
export const talents = talentsJson as unknown as { respec: { base: number; perLevel: number }; moments: { area?: string; night?: number; open?: boolean; name: string }[]; classes: Record<string, TalentBranch[]> };
export interface LootRow {
  coins: [number, number];
  /** Chances from 0 to 1. For a boss these are how many. */
  vial: number;
  potion: number;
  gear: number;
  /** Chance of a spell scroll, for wizards. */
  scroll?: number;
  always?: string[];
  /** Chances for things out of goods.csv. */
  goods?: Record<string, number>;
  /** How many tiers better its gear is than usual. */
  tier?: number;
}
export interface EnemyData {
  id: string;
  name: string;
  figures: string[];
  brain: 'swarm' | 'hound' | 'boss' | 'line' | 'fiend' | 'hexer' | 'brute' | 'archer' | 'slam' | 'charge' | 'captain' | 'line2';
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
  /** What its blows can leave behind. */
  gives: { status: Status; chance: number; seconds: number; power: number } | null;
  /** The share of armour its blows find a way around. */
  pierce: number;
  /** How far it can pounce, in metres. 0 means it has to walk. */
  leap: number;
  /** Outlaws and beasts strike at the place where somebody is going, not where they are: 0 not at all, 1 exactly. Demons never do. */
  lead?: number;
  /** How much faster it runs while its prey is still far away. */
  rush?: number;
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
  /** The light does not turn red. It goes out instead. */
  cold?: boolean;
  /** How thick the rain falls from here on, from 0 to 1. */
  veil?: number;
  /** Another picture from here on. */
  figure?: string;
  /** What it says when this part begins: a key of `lines`. */
  says?: string;
}
export interface BossReward {
  coins: number;
  potions?: number;
  goods: Record<string, number>;
}
export interface BossData {
  title: string;
  /** Where the fight is, for the admin lantern: an area and a checkpoint of it. Without a level and gear, those of that point of the story. */
  at?: { area: string; place: string; open?: boolean; level?: number; tier?: number };
  /** Its warnings on the floor get a broad rim that nobody can overlook. */
  loud?: boolean;
  roar: number;
  /** Every blow of it is multiplied by this. The one screw that makes the whole fight harder or easier. */
  power?: number;
  /** Extra damage it takes while stunned, as a share. */
  stunBonus: number;
  /** Between two attacks it circles around its prey in the air, out of reach for a sword. */
  flies?: { radius: number; speed: number; height: number; /** Her wings are in front of her up there: so much of what hits her is lost. */ armour: number };
  /** What a world boss leaves behind: the first time, and every time after that. */
  reward?: { item: string; first: BossReward; again: BossReward };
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
/** Reads "poisoned:0.2:4:2": which status, how likely, how many seconds, how strong. */
function giving(text: string): EnemyData['gives'] {
  const [status, chance, seconds, power] = text.split(':');
  return status ? { status: status as Status, chance: Number(chance), seconds: Number(seconds), power: Number(power) } : null;
}

function table<T extends { id: string }>(file: string, text: string, read: (r: Row, n: (column: string) => number) => T): Map<string, T> {
  const out = new Map<string, T>();
  for (const row of parseCsv(text)) out.set(row.id!, read(row, (c) => num(row, c, file)));
  return out;
}

const special = (job: string): { id: string; name: string; text: string } => {
  const s = (attacksJson.specials as unknown as Record<string, { id: string; name: string; text: string }>)[job];
  if (!s) throw new Error(`data/attacks.json has no special for the class "${job}".`);
  return { id: s.id, name: s.name, text: s.text };
};
export const classes = table<ClassData>('classes.csv', classesCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  baseHealth: n('base_health'),
  healthPerLevel: n('health_per_level'),
  armour: n('armour'),
  castingStat: r.casting_stat === 'none' ? null : (r.casting_stat as Stat),
  weapon: r.start_weapon!,
  weight: r.armour_type as ClassData['weight'],
  line: r.line!,
  abilities: [{ id: r.ability1_id!, name: r.ability1!, text: r.ability1_text! }, { id: r.ability2_id!, name: r.ability2!, text: r.ability2_text! }, special(r.id!)],
  scores: { str: n('str'), dex: n('dex'), con: n('con'), int: n('int'), wis: n('wis'), cha: n('cha') },
}));

export const peoples = table<PeopleData>('races.csv', racesCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  race: r.race!,
  passive: r.passive!,
  passiveText: r.passive_text!,
  about: r.about!,
  bonus: { str: n('str'), dex: n('dex'), con: n('con'), int: n('int'), wis: n('wis'), cha: n('cha') },
  health: n('health'),
  speed: n('speed'),
  size: n('size'),
  emblem: r.emblem!,
}));
export const classChoices = choicesJson as Record<string, ClassChoice>;
export const names = namesJson as Record<string, Record<'m' | 'f' | 'last', string[]>>;
export const looks = looksJson as unknown as {
  hairNatural: string[];
  hairFantasy: string[];
  eyes: string[];
  paint: string[];
  ancestry: { id: string; name: string; text: string; skins: string[]; glow: string }[];
  /** Peoples of the story that nobody can play. */
  npc: Record<string, { about: string; like: string; skins: string[]; wear: Partial<Record<'main' | 'second' | 'trim' | 'metal' | 'leather' | 'light', string>>; features: Record<string, number> }>;
  peoples: Record<string, PeopleLooks>;
};

export const weapons = table<WeaponData>('items.csv', itemsCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  kind: r.kind as WeaponData['kind'],
  family: r.family as WeaponData['family'],
  shield: r.shield === '1',
  base: n('base_damage'),
  stat: r.stat as WeaponData['stat'],
  cooldown: n('cooldown'),
  reach: n('reach'),
  arc: n('arc_degrees') * RAD,
  knock: n('knock'),
  shotSpeed: n('shot_speed'),
  mana: n('mana'),
  blast: n('blast'),
  picture: r.picture!,
}));

export const spells = table<SpellData>('spells.csv', spellsCsv, (r, n) => ({
  id: r.id!,
  name: r.name!,
  book: r.book === '1',
  kind: r.kind as SpellData['kind'],
  element: r.element as Element,
  power: n('power'),
  cooldown: n('cooldown'),
  mana: n('mana'),
  speed: n('speed'),
  reach: n('reach'),
  blast: n('blast'),
  width: n('width'),
  knock: n('knock'),
  status: (r.status || null) as Status | null,
  statusTime: n('status_time'),
  statusPower: n('status_power'),
  text: r.text!,
}));

export const gear: Map<string, GearData> = new Armoury(table<GearData>('gear.csv', gearCsv, (r, n) => ({
  id: r.id!,
  name: r.boss === '1' ? `${r.name!} (Boss)` : r.name!,
  slot: r.slot as GearSlot,
  rarity: r.rarity as Rarity,
  fits: r.fits!,
  picture: r.picture!,
  story: r.story === '1',
  made: false,
  ...tagsOf({ slot: r.slot as GearSlot, rarity: r.rarity as Rarity, fits: r.fits!, picture: r.picture! }),
  colour: parseInt(r.colour!, 16),
  bonus: Object.fromEntries(BONUSES.map((b) => [b, n(b)])) as Record<Bonus, number>,
  line: r.line!,
  ...(r.boss === '1' ? { boss: true } : {}),
})));
/** Experience needed to reach each level. The first entry is level 1. */
export const levels: readonly number[] = parseCsv(levelsCsv).map((r) => num(r, 'xp', 'levels.csv')).slice(0, tuningJson.levels.cap);
export const loot = lootJson as unknown as {
  rarities: Record<Rarity, { name: string; colour: string }>;
  /** How things from a world boss are called, and their colour. */
  boss: { name: string; colour: string };
  vialHeal: number;
  duplicateCoins: number;
  /** What one of a great many leaves behind: chances. */
  crowd: { coin: number; vial: number; gear: number };
  drops: Record<string, LootRow>;
  gearOdds: Partial<Record<Rarity, number>>;
  /** The same for the open world. */
  openOdds: Record<Rarity, number>;
};

const enemyRow = (r: Record<string, string>, n: (c: string) => number): EnemyData => ({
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
  pierce: n('pierce'),
  leap: n('leap'),
  gives: giving(r.gives ?? ''),
});
/** Everything that fights: the demons of the story, and the outlaws and beasts of the open world. */
export const enemies: Map<string, EnemyData> = new Map([...table<EnemyData>('enemies.csv', enemiesCsv, enemyRow), ...[...table<EnemyData>('outlaws.csv', outlawsCsv, enemyRow)].map(([id, d]): [string, EnemyData] => [id, { ...d, lead: outlawsJson.lead, rush: (outlawsJson.rush as Record<string, number>)[id] ?? 1 }])]);

export const bosses = bossesJson as unknown as Record<string, BossData>;
{
  // Everything about the Demon Lord that decides how hard he is stands in tuning.json
  const D = tuningJson.demonLord;
  const lord = bosses.demon_lord!;
  lord.phases = D.phases as unknown as BossPhase[];
  for (const a of Object.values(lord.attacks)) for (const k of ['damage', 'burnDamage']) if (typeof a[k] === 'number') a[k] = Math.round(Number(a[k]) * D.damage * 10) / 10;
}
for (const b of Object.values(bosses)) if (b.power) for (const a of Object.values(b.attacks)) for (const k of ['damage', 'burnDamage', 'slap', 'wave']) if (typeof a[k] === 'number') a[k] = Math.round(Number(a[k]) * b.power * 10) / 10;
export const encounters = encountersJson as unknown as Record<string, Encounter>;
export const barks = barksJson as Record<string, string[]>;
export const tuning = tuningJson;
export const abilities = abilitiesJson;

export function need<T>(map: Map<string, T>, id: string, file: string): T {
  const v = map.get(id);
  if (!v) throw new Error(`data/${file} has no row called "${id}".`);
  return v;
}
