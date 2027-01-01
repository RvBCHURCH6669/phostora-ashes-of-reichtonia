import { Journal } from '../core/journal';
import type { SaveData } from '../core/save';
import { OPEN } from '../world/open';

/** The war is over: what was only about the siege is forgotten, and everything else goes along into the open world. */
export function freed(from: SaveData): SaveData {
  const { siege: _s, pursuit: _p, supplies: _f, oil: _o, day: _d, ...kept } = from.flags;
  const save: SaveData = { ...from, area: 'midstad', checkpoint: 'stone:midstad', flags: { ...kept, open: true, day: 0.32 }, title: { ...from.title, place: OPEN.midstad!.name } };
  save.player = { ...save.player, unarmed: false };
  delete save.player.x;
  delete save.player.y;
  // Wherever the story has been, the stones remember the hero
  const journal = Journal.load(save.journal);
  for (const [area, o] of Object.entries(OPEN)) if (journal.has(area) || area === 'midstad') for (const q of o.stones ?? []) journal.stones.add(`${area}/${q.id}`);
  save.journal = journal.save();
  return save;
}
