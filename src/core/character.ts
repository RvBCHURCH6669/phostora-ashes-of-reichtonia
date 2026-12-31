import rewards from '../../data/rewards.json';
import { classChoices, classes, gear, looks, names, peoples, STATS, tuning, type FeatureData, type PeopleData, type Scores, type Stat } from './data';

/** Everything the player decides in the character creator. It drives the sprite, the portrait, the numbers and the talk. */
/** What a face can show. `tears` is sadness with a tear running down one cheek. */
export const MOODS = ['calm', 'sad', 'tears', 'angry', 'afraid', 'warm', 'grim'] as const;
export type Mood = (typeof MOODS)[number];

export interface Character {
  /** Only for a portrait: what the face shows right now, and how far the tear has run (0 to 1). */
  mood?: Mood;
  tear?: number;
  name: string;
  people: string;
  body: 'm' | 'f';
  skin: number;
  eyes: number;
  /** One of six faces and one of eight hair styles (or crests, frills and horns). */
  face: number;
  hair: number;
  hairColour: number;
  /** What only some peoples have: ears, beards, beaks. The number is a choice or a colour. */
  features: Record<string, number>;
  scars: string[];
  /** Tattoo or paint. Empty means none. */
  mark: string;
  markColour: number;
  job: string;
  /** Fighting style, animal or bloodline, for the classes that have one. */
  path: string;
  /** The points the player spent. The people's own bonus is not in here. */
  points: Scores;
}

/** What people of the story wear when it is not the gear of a class. */
export interface Dress {
  weight?: 'heavy' | 'medium' | 'light' | 'robe';
  /** Other colours than those of their home. */
  wear?: Partial<Record<'main' | 'second' | 'trim' | 'metal' | 'leather' | 'light', string>>;
  helm?: 'legion' | 'officer' | 'azure' | 'scarf' | 'hood';
  emblem?: string;
  /** Townsfolk and prisoners: no armour, no belt full of tools, no cloak. */
  plain?: boolean;
  /** A shawl or a short cape in this colour. */
  shawl?: string;
  cloak?: boolean;
  /** Something carried in the arms. */
  carries?: 'bundle' | 'child';
  /** White linen around the head and over one shoulder, not quite clean. */
  bandage?: boolean;
  /** Stands on the body of a horse: a centaur. Colours of the coat, the lower legs and the cloth on the back. */
  horse?: { coat: string; socks?: string; cloth?: string };
  /** Lies on a stretcher. */
  carried?: boolean;
  /** Holds its weapon and shield. */
  armed?: boolean;
  /** The row of items.csv for what the hero holds, when it is not the weapon of their class. It decides about the shield. */
  hand?: string;
  /** Holds this instead of the weapon of its class: a farmer with a spear, for one. */
  weapon?: string;
  /** Cut and pattern of another people than its own: tartan on somebody who was not born in it. */
  cut?: string;
  /** A sash in this colour over a white robe, thrown over the left shoulder: a member of the council of Aeriador. */
  sash?: string;
  /** The colour of the sash's edge, when it is not gold. With it comes a clasp: a crescent and a star. */
  sashEdge?: string;
  /** Hair braided around the head like a crown, and one long braid over the shoulder. */
  plait?: boolean;
  /** A bow of this colour across the back. */
  slung?: string;
  /** A laurel wreath. */
  wreath?: boolean;
  /** Somebody took it. */
  headless?: boolean;
  /** Only half of somebody. */
  half?: 'up' | 'low';
  /** Sits on a war horse instead of growing out of one. */
  rider?: boolean;
  /** Curved black horns, as tieflings have. */
  horns?: boolean;
  /** A skin that no people of the creator has. */
  hide?: string;
  /** How large, compared with others of their people. */
  size?: number;
  /** Only these moves are drawn, so a crowd loads quickly. */
  clips?: string[];
}
/** The hero in the clothes of the people they stand with, if they wear them. */
export function dressed(c: Character, worn: Partial<Record<string, string>>): Character {
  const side = Object.values(rewards.sides).find((s) => 'dress' in s && Object.values(s.gear).some((g) => typeof g === 'object' && 'ids' in g && g.ids.some((id) => id === worn.chest)));
  const hand = (worn.weapon && gear.get(worn.weapon)?.weapon) || undefined;
  const other = hand && hand !== weaponOf(c) ? { hand } : {};
  if (!side || !('dress' in side)) return hand && 'hand' in other ? ({ ...c, dress: other } as Npc) : c;
  return { ...c, dress: { ...side.dress, cloak: !!worn.cloak || undefined, ...other } } as Npc;
}
export interface Npc extends Character {
  dress: Dress;
}
export const dressOf = (c: Character): Dress => (c as Partial<Npc>).dress ?? {};

/** A source of chance: a number from 0 up to 1. */
export type Chance = () => number;
export const FACES = 6;
export const HAIRS = 8;
export const BEARDS = 8;
const P = tuning.points;
const hex = (s: string): number => parseInt(s, 16);
const pick = <T>(list: readonly T[], r: Chance): T => list[Math.min(list.length - 1, Math.floor(r() * list.length))]!;

export const peopleOf = (c: Pick<Character, 'people'>): PeopleData => peoples.get(c.people)!;
export const looksOf = (c: Pick<Character, 'people'>): (typeof looks.peoples)[string] => looks.peoples[c.people]!;
export const ancestryOf = (c: Pick<Character, 'features'>): (typeof looks.ancestry)[number] => looks.ancestry[c.features.ancestry ?? 0] ?? looks.ancestry[0]!;

/** The skin, scale, fur or feather colours this people can have. */
export const skinsOf = (c: Pick<Character, 'people' | 'features'>): number[] => (c.people === 'dragonborn' ? ancestryOf(c).skins : looksOf(c).skins).map(hex);
export const featuresOf = (c: Pick<Character, 'people' | 'body'>): FeatureData[] => looksOf(c).features.filter((f) => !f.only || f.only === c.body);
/** How many shapes a feature has. Beards count "none" as the first. */
export const featureCount = (f: FeatureData): number => f.count ?? (f.kind === 'ancestry' ? looks.ancestry.length : BEARDS);

// ---- Points ----

/** What it costs to raise a score by one from here. */
export const stepCost = (score: number): number => (score >= 13 ? 2 : 1);
export const pointsLeft = (p: Scores): number => {
  let n = P.pool;
  for (const s of STATS) for (let v: number = P.start; v < p[s]; v++) n -= stepCost(v);
  return n;
};
export const canRaise = (p: Scores, s: Stat): boolean => p[s] < P.max && pointsLeft(p) >= stepCost(p[s]);
export const canLower = (p: Scores, s: Stat): boolean => p[s] > P.start;
/** The final scores: points spent, plus what the people gives, never above the cap. */
export const scoresOf = (c: Pick<Character, 'people' | 'points'>): Scores =>
  Object.fromEntries(STATS.map((s) => [s, Math.max(1, Math.min(P.cap, c.points[s] + peopleOf(c).bonus[s]))])) as Scores;
export const recommended = (job: string): Scores => ({ ...classes.get(job)!.scores });

/** A random but sensible spread: the class's best scores come first, the rest falls where it falls. */
export function randomPoints(job: string, r: Chance): Scores {
  const best = classes.get(job)!.scores;
  const p = Object.fromEntries(STATS.map((s) => [s, P.start])) as Scores;
  for (let guard = 0; guard < 400 && pointsLeft(p) > 0; guard++) {
    const s = pick(STATS, r);
    if (r() < (best[s] - P.start + 1) / 9 && canRaise(p, s)) p[s]++;
  }
  // Whatever chance left over goes where it still fits
  for (const s of [...STATS].sort((a, b) => best[b] - best[a])) while (canRaise(p, s)) p[s]++;
  return p;
}

// ---- Class rules ----

/** Only Reichtonians swear the paladin's oath. */
export const mayBe = (people: string, job: string): boolean => job !== 'paladin' || people === 'reichtonian';
export const weaponOf = (c: Pick<Character, 'job' | 'path'>): string => classChoices[c.job]?.options.find((o) => o.id === c.path)?.weapon ?? classes.get(c.job)!.weapon;
export function setJob(c: Character, job: string): void {
  c.job = job;
  const options = classChoices[job]?.options;
  if (!options) c.path = '';
  // A bloodline is not something to pick by accident, so sorcerers start without one
  else if (!options.some((o) => o.id === c.path)) c.path = job === 'sorcerer' ? '' : options[0]!.id;
}
/** True when the class still asks a question that has no answer yet. */
export const needsPath = (c: Pick<Character, 'job' | 'path'>): boolean => !!classChoices[c.job] && !c.path;

// ---- Looks ----

const nearest = (list: readonly number[], c: number): number => {
  const far = (a: number, b: number): number => Math.abs((a >> 16) - (b >> 16)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs((a & 255) - (b & 255));
  return list.reduce((best, x) => (far(x, c) < far(best, c) ? x : best), list[0]!);
};

/** Makes sure every choice exists for this people and body, after either has changed. */
export function settle(c: Character): Character {
  if (!peoples.has(c.people)) c.people = 'reichtonian';
  if (c.body !== 'f') c.body = 'm';
  const features: Record<string, number> = {};
  for (const f of looksOf(c).features) {
    const v = Math.round(Number(c.features?.[f.key]));
    if (f.kind === 'colour') features[f.key] = f.colours!.map(hex).includes(v) ? v : hex(f.colours![0]!);
    else features[f.key] = v >= 0 && v < featureCount(f) ? v : 0;
  }
  c.features = features;
  c.skin = nearest(skinsOf(c), Number(c.skin) || 0);
  c.face = Math.max(0, Math.min(FACES - 1, Math.round(Number(c.face)) || 0));
  c.hair = Math.max(0, Math.min(HAIRS - 1, Math.round(Number(c.hair)) || 0));
  if (!looksOf(c).marks.includes(c.mark)) c.mark = '';
  if (!mayBe(c.people, c.job)) setJob(c, 'fighter');
  return c;
}

export function randomName(c: Pick<Character, 'people' | 'body'>, r: Chance): string {
  const n = names[c.people]!;
  return `${pick(n[c.body], r)} ${pick(n.last, r)}`;
}

/** Everything by chance: people, looks, class, scores and name. */
export function randomCharacter(r: Chance): Character {
  // Humans are one race with four homelands, so the race comes first
  const races = [...new Set([...peoples.values()].map((p) => p.race))];
  const race = pick(races, r);
  const people = pick([...peoples.values()].filter((p) => p.race === race), r).id;
  const job = pick([...classes.keys()].filter((j) => mayBe(people, j)), r);
  const c: Character = {
    name: '', people, body: r() < 0.5 ? 'm' : 'f', skin: 0, eyes: hex(pick(looks.eyes, r)), face: Math.floor(r() * FACES), hair: Math.floor(r() * HAIRS),
    hairColour: hex(pick(r() < 0.8 ? looks.hairNatural : looks.hairFantasy, r)), features: {}, scars: [], mark: '', markColour: hex(pick(looks.paint, r)), job, path: '', points: randomPoints(job, r),
  };
  for (const f of featuresOf(c)) c.features[f.key] = f.kind === 'colour' ? hex(pick(f.colours!, r)) : f.kind === 'dwarfbeard' && c.body === 'f' && r() < 0.7 ? 0 : Math.floor(r() * featureCount(f));
  settle(c);
  c.skin = pick(skinsOf(c), r);
  for (const s of ['eye', 'cheek', 'lip', 'nose']) if (r() < 0.14) c.scars.push(s);
  if (r() < 0.4) c.mark = pick(looksOf(c).marks, r);
  setJob(c, job);
  if (classChoices[job]) c.path = pick(classChoices[job]!.options, r).id;
  c.name = randomName(c, r);
  return c;
}

/** The hero shown first: the class as its trainers recommend it. */
export function plainCharacter(job = 'fighter', people = 'reichtonian', body: 'm' | 'f' = 'm'): Character {
  const c: Character = {
    name: '', people, body, skin: 0, eyes: 0, face: 0, hair: 0, hairColour: 0, features: {}, scars: [], mark: '', markColour: 0, job: 'fighter', path: '', points: recommended(job),
  };
  setJob(c, job);
  return dressAs(c, people, body);
}

/** Gives a hero the first look of a people. Class, name and points stay. */
export function dressAs(c: Character, people: string, body: 'm' | 'f'): Character {
  c.people = people;
  c.body = body;
  const s = looksOf(c).start;
  const { face = 0, hair = 0, ...rest } = s[body];
  c.features = { ...rest };
  c.skin = skinsOf(c)[s.skin] ?? skinsOf(c)[0]!;
  c.eyes = hex(s.eyes);
  c.hairColour = hex(s.hairColour);
  c.markColour = hex(s.paint);
  c.face = face;
  c.hair = hair;
  c.scars = [];
  c.mark = '';
  return settle(c);
}

/** Reads a hero out of a save. Anything missing or impossible becomes something sensible. */
export function readCharacter(value: unknown, job = 'fighter'): Character {
  const base = plainCharacter(classes.has(job) ? job : 'fighter');
  if (!value || typeof value !== 'object') return base;
  const v = value as Partial<Character>;
  const c: Character = { ...base, ...v, features: { ...(v.features ?? {}) }, scars: Array.isArray(v.scars) ? v.scars.map(String) : [], points: { ...base.points, ...(v.points ?? {}) } };
  if (!classes.has(c.job)) c.job = 'fighter';
  setJob(c, c.job);
  if (needsPath(c)) c.path = classChoices[c.job]!.options[0]!.id;
  for (const s of STATS) c.points[s] = Math.max(P.start, Math.min(P.max, Math.round(Number(c.points[s])) || P.start));
  if (pointsLeft(c.points) < 0) c.points = recommended(c.job);
  for (const k of ['eyes', 'hairColour', 'markColour'] as const) if (!Number.isFinite(c[k])) c[k] = base[k];
  c.name = String(c.name ?? '').slice(0, 28);
  return settle(c);
}
export const copyCharacter = (c: Character): Character => ({ ...c, features: { ...c.features }, scars: [...c.scars], points: { ...c.points } });
