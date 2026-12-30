import type { Line } from './talk';
import type { Chapter } from './story';
import { arrival } from './arrival';
import { cell } from './cell';
import { docks } from './docks';
import { street } from './street';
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
  /** Those who speak in the talk box. */
  speakers: string[];
}
const CROWD = ['citizen_a', 'citizen_b', 'citizen_c', 'citizen_d', 'citizen_e'];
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
    cast: ['decimus_armed', 'azure', 'azure_woman', 'legionary', 'centurion', 'nolan', 'joseph', 'lucian', 'sailor', 'wounded', 'burning_legion', 'winged_fiend', 'infernal_hexer', 'pit_brute', ...CROWD],
    speakers: ['decimus', 'nolan', 'joseph', 'azure', 'centurion', 'legionary'],
  },
  the_ship: {
    area: 'the_ship', run: voyage,
    cast: ['decimus_armed', 'azure_woman', 'nolan', 'joseph', 'lucian', 'sailor', 'burning_legion', 'winged_fiend', 'pit_brute', ...CROWD],
    speakers: ['nolan'],
  },
  athanor: {
    area: 'athanor', run: arrival,
    cast: ['decimus_armed', 'azure', 'azure_woman', 'nolan', 'joseph', 'lucian', 'sailor', ...CROWD],
    speakers: ['nolan', 'joseph', 'decimus', 'azure', 'azure_woman', 'citizen_c', 'citizen_d'],
  },
};
