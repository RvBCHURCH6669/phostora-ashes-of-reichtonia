import json from '../../data/admin.json';
import { copyCharacter, type Character } from '../core/character';
import { Journal } from '../core/journal';
import { SAVE_VERSION, type SaveData } from '../core/save';
import { SIDES } from '../core/sides';
import { t } from '../core/strings';
import { momentsOf } from '../entities/talents';
import { freed } from '../open/free';
import { OPEN } from '../world/open';
import { kit } from './kit';
import { LINE, type Point } from './line';

/** Where a jump leads. */
export interface Jump {
  area: string;
  place: string;
  /** In the time after the war. */
  open?: boolean;
  /** How many nights of the siege the city has seen, where the point itself does not say it. */
  night?: number;
  /** The point of the story whose state is taken. Without it the last one counts after the war, and the first one on a training ground. */
  point?: Point;
  /** Set down here instead of at the checkpoint. */
  at?: [number, number];
  /** Straight into a house with this plan. */
  house?: string;
  level?: number;
  tier?: number;
}
/** What was chosen in the menu. Null means: whatever is right for this point. */
export interface Wishes {
  level: number | null;
  tier: number | null;
}

/**
 * The save that somebody would have at this point if they had played up to it. It is made from nothing but data/admin.json
 * and the chosen hero, and it is marked as belonging to an admin session: see `Saves` in core/save.ts.
 */
export function stateAt(j: Jump, who: Character, wish: Wishes): SaveData {
  const p = j.point ?? (j.open ? LINE.at(-1)! : LINE[0]!);
  const level = wish.level ?? j.level ?? (j.open ? json.open.level : p.level);
  const tier = wish.tier ?? j.tier ?? (j.open ? json.open.tier : p.tier);
  const night = j.night ?? p.night;
  const journal = new Journal();
  for (const a of j.open ? LINE.map((q) => q.area) : p.seen) if (!journal.has(a)) journal.visit(a);
  const extra = momentsOf(j.area, (a) => journal.has(a), night, j.open === true).length;
  const player: Record<string, unknown> = { job: who.job, character: copyCharacter(who), ...kit(who, level, tier, extra) };
  const side = p.side ? SIDES[p.side] : undefined;
  if (side) player.gift = side.perk.id;
  if (j.point && !j.open) (player.powers as { learned: number }).learned = p.learned;
  const flags: SaveData['flags'] = { ...p.flags, log: p.log.join(',') };
  if (!p.log.length) delete flags.log;
  if (night) flags.siege = night;
  const save: SaveData = {
    version: SAVE_VERSION, savedAt: Date.now(), admin: true,
    title: { name: who.name || t('trial.name'), place: (j.open && OPEN[j.area]?.name) || t(`area.${j.area}`), level },
    area: j.area, checkpoint: j.place, seed: Math.floor(Math.random() * 1e9), player, flags: { ...flags, day: p.day, taughtHeavy: true, taughtLock: true, taughtSpecial: true }, journal: journal.save(),
  };
  if (!j.open) return save;
  const free = freed(save);
  return { ...free, area: j.area, checkpoint: j.place, title: save.title, flags: { ...free.flags, day: json.open.day } };
}
