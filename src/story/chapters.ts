import { story } from '../core/storyData';
import type { Line } from './talk';
import type { Chapter } from './story';
import { arrival } from './arrival';
import { cove } from './cove';
import { crossing } from './crossing';
import { march } from './march';
import { MIDFOLK, WATCH } from './citizens';
import { midstad } from './midstad';
import { pass } from './pass';
import { theWall } from './wall';
import { cell } from './cell';
import { docks } from './docks';
import { COUNCILLORS, meeting } from './meeting';
import { AT_DOORS, DOOR_SPEAKERS } from './peoples';
import { street } from './street';
import { townsfolk } from './townsfolk';
import { voyage } from './voyage';

const files = import.meta.glob<Record<string, Line[]>>('/data/dialogue/*.json', { eager: true, import: 'default' });
/** Everything anybody says, from all chapters together. */
export const LINES: Record<string, Line[]> = Object.assign({}, ...Object.values(files));

export interface ChapterPlan {
  /** The map it plays on. */
  area: string;
  run: Chapter;
  /** Everybody from data/cast.json who appears, so their pictures are ready. */
  cast: string[];
  /** A town full of people, from data/crowds.json. How many different ones depends on the graphics quality. */
  crowd?: () => string[];
  /** Those who speak in the talk box. */
  speakers: string[];
  /** Who else is there when the chapter goes on from a checkpoint. */
  more?: Record<string, { cast: string[]; speakers: string[] }>;
  /** The time of day it begins at outdoors: 0 is midnight, 0.5 is noon. */
  day?: number;
  /** What the hero already has when the debug menu jumps straight here. */
  ready?: { level: number; flags?: Record<string, number | string | boolean>; side?: string };
}
const CLANS = ['highlander_a', 'highlander_b', 'highlander_f', 'highlander_bow'];
const FRIENDS = ['decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'lucian'];
const LEFT_ATHANOR = { side: 'brandaria', ewan: true, stirred: true, stood: true };
const SAVED_ALL = { ...LEFT_ATHANOR, survivors: 30, erlen: 1, kornau: 1, konrad: 1, stein: 1, hoch: 1 };
const VILLAGERS = ['farmer_spear', 'farmer_bow', 'farm_woman', 'farm_elder', 'old_legionary'];
const CROWD = ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d', 'citizen_e'];
const KEEPERS = ['legionary', 'centurion', 'highlander_calm', 'highlander_calm_f', 'dwarf_guard', 'dwarf_guard_f', 'sun_guard', 'silva_guard'];
const AT_THE_DOORS = { cast: [...AT_DOORS, 'ewan_calm'], speakers: DOOR_SPEAKERS };
export const CHAPTERS: Record<string, ChapterPlan> = {
  tripolis_jail: {
    area: 'tripolis_jail', run: cell,
    cast: ['decimus', 'decimus_armed', 'jailer', 'legionary', 'prisoner_a', 'prisoner_b', 'prisoner_c', 'prisoner_d', 'prisoner_e', 'prisoner_f'],
    speakers: ['decimus', 'jailer', 'prisoner_a', 'prisoner_b', 'prisoner_c', 'prisoner_d', 'prisoner_e', 'prisoner_f'],
  },
  tripolis_street: {
    area: 'tripolis_street', run: street,
    cast: ['decimus_armed', 'azure', 'azure_woman', 'azure_captain', 'legionary', 'centurion', ...CROWD],
    speakers: ['decimus', 'azure_captain', 'legionary', 'centurion', 'citizen_b'],
  },
  tripolis_docks: {
    area: 'tripolis_docks', run: docks,
    cast: ['decimus_armed', 'azure', 'azure_woman', 'legionary', 'centurion', 'nolan', 'joseph_carried', 'joseph_hurt', 'bearer_azure', 'bearer_legion', 'lucian', 'sailor', 'wounded', 'burning_legion', 'winged_fiend', 'infernal_hexer', 'pit_brute', ...CROWD],
    speakers: ['decimus', 'nolan', 'azure', 'centurion', 'legionary'],
  },
  the_ship: {
    area: 'the_ship', run: voyage,
    cast: ['decimus_armed', 'decimus_armed_calm', 'azure_woman', 'bearer_legion', 'nolan', 'joseph_hurt', 'lucian', 'sailor', 'burning_legion', 'winged_fiend', 'pit_brute', ...CROWD],
    speakers: ['nolan', 'decimus', 'joseph_hurt', 'lucian', 'azure_woman', 'citizen_b', 'citizen_c', 'citizen_d'],
  },
  athanor: {
    area: 'athanor', run: arrival,
    cast: ['spring', 'decimus_armed', 'decimus_armed_calm', 'azure', 'azure_woman', 'nolan', 'joseph_hurt', 'lucian', 'sailor', ...KEEPERS, ...CROWD],
    more: { peoples: AT_THE_DOORS, houses: AT_THE_DOORS },
    crowd: () => townsfolk('athanor'),
    speakers: ['nolan', 'joseph_hurt', 'decimus', 'azure', 'azure_woman', 'citizen_c', 'citizen_d', 'ath_centaur_a'],
  },
  athanor_hall: {
    area: 'athanor_hall', run: meeting,
    cast: ['decimus_cheers', 'ewan', 'ewan_calm', 'nolan', 'joseph_hurt', 'lucian', 'azure', 'azure_woman', 'legionary_cheers', 'centurion_cheers', 'reich_elder', 'reich_baker', 'reich_mother', 'reich_old', 'reich_girl', 'reich_smith', 'highlander_calm', 'highlander_calm_f', 'thane', 'dwarf_guard', 'dwarf_guard_f', 'sunspeaker', 'sun_guard', 'envoy', 'silva_guard', 'round_table', 'throne', 'alexandria', ...COUNCILLORS],
    speakers: ['alexandria', 'sen_goblin_m', 'sen_aarakocra_f', 'nolan', 'joseph_hurt', 'lucian', 'thane', 'sunspeaker', 'envoy', 'reich_elder', 'decimus'],
  },
  the_crossing: {
    area: 'the_crossing', run: crossing,
    cast: [...FRIENDS, 'piper', 'highlander_calm', 'highlander_calm_f', 'sailor', 'citizen_a', 'citizen_b'],
    speakers: ['decimus', 'ewan', 'lucian', 'piper', 'highlander_calm_f'],
    ready: { level: 3, side: 'brandaria', flags: LEFT_ATHANOR },
  },
  cove: {
    area: 'cove', run: cove,
    cast: [...FRIENDS, ...CLANS, 'highlander_calm', 'citizen_a', 'citizen_b', 'citizen_c', 'citizen_d', 'burning_legion', 'nets'],
    speakers: ['decimus', 'ewan', 'highlander_f'],
    ready: { level: 3, side: 'brandaria', flags: LEFT_ATHANOR },
  },
  march: {
    area: 'march', run: march,
    cast: [...FRIENDS, ...CLANS, 'highlander_calm', 'wagon', 'wreck', ...VILLAGERS, ...CROWD, 'burning_legion', 'winged_fiend', 'infernal_hexer', 'railing', 'railing_broken', 'well', 'shrine', 'scarecrow'],
    speakers: ['decimus', 'ewan', 'lucian', 'citizen_b', 'farmer_spear', 'farmer_bow', 'farm_woman', 'farm_elder', 'old_legionary'],
    day: 0.29,
    ready: { level: 3, side: 'brandaria', flags: LEFT_ATHANOR },
  },
  pass: {
    area: 'pass', run: pass,
    cast: [...FRIENDS, ...CLANS, ...VILLAGERS, ...CROWD, 'highlander_calm', 'fergus', 'wagon', 'wreck', 'burning_legion', 'winged_fiend', 'infernal_hexer', 'pit_brute'],
    speakers: ['decimus', 'ewan', 'fergus'],
    day: 0.62,
    ready: { level: 4, side: 'brandaria', flags: SAVED_ALL },
  },
  the_wall: {
    area: 'the_wall', run: theWall,
    cast: ['decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'lucian_cart', 'fergus', 'fergus_headless', 'fergus_head', 'fallen_angel', 'ladder', 'winged_fiend', ...CLANS, ...CROWD, 'farm_woman', 'highlander_calm', 'highlander_calm_f', 'wagon', 'well', 'burning_legion'],
    speakers: ['decimus', 'ewan', 'fergus', 'lucian'],
    day: 0.72,
    ready: { level: 5, side: 'brandaria', flags: SAVED_ALL },
  },
  midstad: {
    area: 'midstad', run: midstad,
    cast: ['decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'lucian', 'lucian_cart', 'piper', ...VILLAGERS, ...CROWD, ...WATCH, ...MIDFOLK, 'highlander_calm', 'highlander_calm_f', 'wagon'],
    speakers: ['decimus', 'ewan', 'lucian', ...story.midstad.talkers.map((x) => String(x[1]))],
    day: 0.7,
    ready: { level: 5, side: 'brandaria', flags: { ...SAVED_ALL, flask: true } },
  },
};
