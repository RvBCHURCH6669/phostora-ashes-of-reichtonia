import { cast, inCast } from '../core/cast';
import { classes } from '../core/data';
import type { Actor } from '../entities/actor';
import type { ChapterPlan } from './chapters';
import type { Script, Story } from './story';

// A stage for the eye: everybody in turn stands, walks, runs, strikes, rolls, is hurt and falls. It is only in the debug menu.

const PEOPLES = ['reichtonian', 'brandari', 'sundarian', 'silvacin', 'lowell', 'half_elf', 'dwarf', 'dragonborn', 'aarakocra', 'minotaur', 'goblin'];
const heroes = [...classes.keys()].map((job, i) => `hero:${job}:${PEOPLES[i % PEOPLES.length]}:${i % 2 ? 'f' : 'm'}`);
const more = PEOPLES.map((p, i) => `hero:${[...classes.keys()][(i * 4) % classes.size]}:${p}:${i % 2 ? 'm' : 'f'}`);
/** Ten at a time. */
export const PAGES: string[][] = [
  heroes, more.slice(0, 10),
  ['decimus_armed', 'ewan', 'lucian', 'highlander_a', 'highlander_b', 'highlander_bow', 'legionary', 'centurion', 'azure', 'brunna'],
  ['folk_reichtonian_farmer_0', 'folk_reichtonian_wife_1', 'folk_reichtonian_smith_0', 'folk_reichtonian_baker_1', 'folk_brandari_shepherd_0', 'folk_brandari_maid_1', 'folk_wood_elf_farmer_0', 'folk_wood_elf_wife_1', 'folk_reichtonian_boy_0', 'folk_brandari_girl_1'],
  ['bandit_archer', 'bandit_cutthroat', 'bandit_cutthroat_f', 'bandit_brute', 'bandit_captain', 'deserter', 'raider', 'raider_f', 'boar', 'bear'],
  ['imp', 'hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'burning_legion', 'infernal_hexer', 'winged_fiend', 'hellhound', 'wolf', 'pit_brute'],
  ['deer', 'doe', 'fox', 'cow', 'sheep', 'horse', 'dog', 'cat', 'goose', 'rabbit'],
];
export const MOVES = ['idle', 'walk', 'run', 'attack', 'cast', 'roll', 'hurt', 'death'];

function* parade(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  h.put(23, 24.8);
  w.quietPlace = true;
  screen.black(null);
  let page = Math.max(0, Number(s.flags.page ?? 0));
  while (true) {
    const ids = PAGES[page % PAGES.length]!;
    s.flags.page = page % PAGES.length;
    const line: Actor[] = ids.map((id, i) => {
      const a = w.join(id, '', 'folk', 15.4 + (i % 5) * 3.8, 15.4 + Math.floor(i / 5) * 5, 100);
      a.ghost = a.untouchable = true;
      a.say(id.startsWith('hero:') ? id.split(':').slice(1, 3).join(' ') : inCast(id) ? cast(id).name : id.replace(/_/g, ' '), 30);
      return a;
    });
    let next = false;
    w.uses = [{ x: h.x, y: h.y, r: 99, label: 'debug.next', act: () => (next = true) }];
    for (let turn = 0; turn < 3 && !next; turn++) for (const clip of MOVES) {
      if (next) break;
      s.goal = `${clip}  (${page % PAGES.length + 1}/${PAGES.length})`;
      const angle = [Math.PI / 2, 0, -Math.PI / 2][turn]!;
      for (const a of line) {
        a.angle = angle;
        a.play(clip, 1, true);
      }
      yield* s.wait(1.5, () => {
        // Moves that end begin again after a moment
        for (const a of line) if (a.clipT > 1.1 && !/idle|walk|run/.test(clip) && clip !== 'death') a.play(clip, 1, true);
        if (next) s.skipped = true;
      });
      s.skipped = false;
    }
    for (const a of line) a.gone = true;
    page++;
    yield;
  }
}
export const PARADE: ChapterPlan = { area: 'proving_ground', run: parade, cast: [...new Set(PAGES.flat())], speakers: [] };
