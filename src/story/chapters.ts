import { story } from '../core/storyData';
import type { FilmId } from '../film/projector';
import type { Line } from './talk';
import type { Chapter } from './story';
import { arrival } from './arrival';
import { cove } from './cove';
import { crossing } from './crossing';
import { march } from './march';
import { MIDFOLK, WATCH } from './citizens';
import { greatHall } from './greatHall';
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
  more?: Record<string, { cast: string[]; speakers?: string[] }>;
  /** The great film that comes when the chapter goes on from this checkpoint. It is built while the place is being loaded. */
  films?: Record<string, FilmId>;
  /** More pictures that are only needed some of the time. */
  late?: () => string[];
  /** The time of day it begins at outdoors: 0 is midnight, 0.5 is noon. */
  day?: number;
  /** What the hero already has when the debug menu jumps straight here. */
  ready?: { level: number; flags?: Record<string, number | string | boolean>; side?: string };
}
const CLANS = ['highlander_a', 'highlander_b', 'highlander_f', 'highlander_bow'];
const FRIENDS = ['decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'lucian'];
const LEFT_ATHANOR = { side: 'brandaria', ewan: true, stirred: true, stood: true };
export const SAVED_ALL = { ...LEFT_ATHANOR, survivors: story.march.stops.reduce((n, v) => n + v.people, 0), ...Object.fromEntries(story.march.stops.map((v) => [v.id, 1])) };
const VILLAGERS = ['farmer_spear', 'farmer_bow', 'farm_woman', 'farm_elder', 'old_legionary', 'legionary', 'city_boy', 'dog'];
const CROWD = ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d', 'citizen_e'];
const KEEPERS = ['legionary', 'centurion', 'highlander_calm', 'highlander_calm_f', 'dwarf_guard', 'dwarf_guard_f', 'sun_guard', 'silva_guard'];
const AT_THE_DOORS = { cast: [...AT_DOORS, 'ewan_calm'], speakers: DOOR_SPEAKERS };
const FOES = ['burning_legion', 'winged_fiend', 'infernal_hexer', 'pit_brute'];
const LINE = [...CLANS, 'captain_aila', 'wounded', ...FOES];
/** Who else is there on the days and in the nights of the siege. */
const TRADERS = ['mid_smith', 'mid_nurse', 'quartermaster', 'old_seer'];
const CLIMB = [...LINE, 'rory', 'rory_up', 'rory_low', 'siege_ladder'];
const DEAD = [...LINE, 'pinned_0', 'pinned_1', 'pinned_2'];
const DARK = ['lamp', 'lamp_out', 'pots', 'hellhound', 'mid_old', 'mid_weaver', 'mid_girl', 'mid_boy', 'long_table_bare', 'family_room', ...FOES];
const ENDING = [...LINE, 'rider_a', 'rider_b', 'lucian_flask', 'legionary_cheers', 'nolan', 'brunna', 'dwarf_guard', 'dwarf_guard_f', 'azure', 'azure_woman', 'reich_smith', 'legionary', 'mother_kerr', 'quartermaster', ...MIDFOLK];
const SIEGE: NonNullable<ChapterPlan['more']> = {
  day1: { cast: [...CLIMB, ...TRADERS, 'mother_kerr'], speakers: ['captain_aila', 'rory', 'mother_kerr', 'highlander_calm', 'mid_boy', 'mid_monk', 'mid_sergeant'] },
  night1: { cast: CLIMB, speakers: ['captain_aila', 'rory'] },
  night1b: { cast: [...LINE, 'siege_ladder'], speakers: ['captain_aila'] },
  day10: { cast: [...DEAD, ...TRADERS, 'mother_kerr'], speakers: ['captain_aila', 'mother_kerr', 'mid_tam', 'mid_widow', 'mid_nurse'] },
  night10: { cast: DEAD, speakers: ['captain_aila'] },
  night10b: { cast: DEAD, speakers: ['captain_aila'] },
  day20: { cast: [...LINE, ...TRADERS, 'butcher'], speakers: ['captain_aila', 'mid_sergeant', 'butcher', 'highlander_calm', 'highlander_calm_f', 'mid_wean', 'mid_smith', 'mid_monk'] },
  night20: { cast: LINE, speakers: ['captain_aila'] },
  night35: { cast: DARK, speakers: ['highlander_a'] },
  night50: { cast: [...LINE, 'demon_lord'], speakers: ['captain_aila', 'lucian'] },
  night50b: { cast: [...LINE, 'demon_lord'], speakers: ['captain_aila', 'lucian'] },
  night60: { cast: ENDING, speakers: ['captain_aila', 'lucian'] },
  night60b: { cast: ENDING, speakers: ['captain_aila', 'lucian'] },
  ending: { cast: ENDING, speakers: ['lucian', 'nolan'] },
  // The city between two nights, as the debug menu shows it: only the demons in what is lost
  city: { cast: FOES },
  siege: { cast: FOES },
};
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
    cast: ['decimus_armed', 'decimus_armed_calm', 'azure_woman', 'bearer_legion', 'nolan', 'joseph_hurt', 'lucian', 'sailor', ...CROWD],
    speakers: ['nolan', 'decimus', 'joseph_hurt', 'lucian', 'azure_woman', 'citizen_b', 'citizen_c', 'citizen_d'],
    films: { start: 'tripolis' },
  },
  athanor: {
    area: 'athanor', run: arrival,
    cast: ['spring', 'decimus_armed', 'decimus_armed_calm', 'azure', 'azure_woman', 'nolan', 'joseph_hurt', 'lucian', 'sailor', ...KEEPERS, ...CROWD],
    more: { peoples: AT_THE_DOORS, houses: AT_THE_DOORS },
    crowd: () => townsfolk('athanor'),
    speakers: ['nolan', 'joseph_hurt', 'decimus', 'azure', 'azure_woman', 'citizen_c', 'citizen_d', 'ath_centaur_a'],
    films: { start: 'athanor' },
  },
  athanor_hall: {
    area: 'athanor_hall', run: meeting,
    cast: ['decimus_cheers', 'ewan', 'ewan_calm', 'nolan', 'joseph_hurt', 'lucian', 'azure', 'azure_woman', 'legionary_cheers', 'centurion_cheers', 'reich_elder', 'reich_baker', 'reich_mother', 'reich_old', 'reich_girl', 'reich_smith', 'highlander_calm', 'highlander_calm_f', 'brunna', 'dwarf_guard', 'dwarf_guard_f', 'ayo', 'sun_guard', 'seluc', 'silva_guard', 'round_table', 'throne', 'alexandria', ...COUNCILLORS],
    speakers: ['alexandria', 'sen_goblin_m', 'sen_aarakocra_f', 'nolan', 'joseph_hurt', 'lucian', 'brunna', 'ayo', 'seluc', 'reich_elder', 'decimus'],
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
    speakers: ['decimus', 'ewan', 'lucian', 'citizen_b', 'citizen_c', 'citizen_e', 'city_boy', 'legionary', 'farmer_spear', 'farmer_bow', 'farm_woman', 'farm_elder', 'old_legionary'],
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
    cast: ['decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'lucian_cart', 'fergus', 'ladder', 'winged_fiend', ...CLANS, ...CROWD, 'farm_woman', 'highlander_calm', 'highlander_calm_f', 'wagon', 'well', 'burning_legion'],
    speakers: ['decimus', 'ewan', 'fergus', 'lucian'],
    films: { start: 'wall', held: 'wall', flask: 'wall' },
    day: 0.72,
    ready: { level: 5, side: 'brandaria', flags: SAVED_ALL },
  },
  midstad: {
    area: 'midstad', run: midstad,
    cast: ['decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'lucian', 'lucian_cart', 'piper', ...VILLAGERS, ...CROWD, ...WATCH, ...MIDFOLK, 'highlander_calm', 'highlander_calm_f', 'wagon'],
    speakers: ['decimus', 'ewan', 'lucian', ...story.midstad.talkers.map((x) => String(x[1]))],
    more: SIEGE,
    films: { start: 'reveal', night60: 'dawn' },
    day: 0.7,
    ready: { level: 5, side: 'brandaria', flags: { ...SAVED_ALL, flask: true } },
  },
  midstad_hall: {
    area: 'midstad_hall', run: greatHall,
    cast: ['decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'lucian', 'captain_aila', 'quartermaster', 'old_seer', 'mid_old', 'mid_tam', 'mid_weaver', 'mid_drover', 'mid_lass', 'mid_monk', 'mid_widow', 'highlander_calm', 'highlander_calm_f', 'citizen_b', 'citizen_c', ...CLANS],
    more: { day50: { cast: ['wounded', 'dying_boy', 'mid_nurse', 'mid_smith', 'pallet', 'long_table_bare'], speakers: ['mid_nurse', 'dying_boy', 'highlander_f', 'mid_tam'] } },
    speakers: ['decimus', 'ewan', 'lucian', 'captain_aila', 'quartermaster', 'old_seer'],
    ready: { level: 5, side: 'brandaria', flags: { ...SAVED_ALL, flask: true } },
  },
};
