import json from '../../data/admin.json';
import { story } from '../core/storyData';
import { CHAPTERS } from '../story/chapters';

type Flag = number | string | boolean;
/** A checkpoint of the story, and what is true when somebody gets there by playing. */
export interface Point {
  /** area/place: the same names as in a save. */
  id: string;
  area: string;
  place: string;
  name: string;
  /** The part of the story it belongs to, such as "Tripolis". */
  part: string;
  /** A title for the list of missions, if something new begins here. */
  mission?: string;
  /** A scene on the map that begins here. */
  scene?: string;
  level: number;
  tier: number;
  night: number;
  day: number;
  side: string;
  learned: number;
  flags: Record<string, Flag>;
  /** What is done already, for the journal. */
  log: string[];
  /** The areas behind the hero. */
  seen: string[];
}
interface Row {
  area?: string;
  place?: string;
  auto?: string;
  name?: string;
  part?: string;
  mission?: string;
  scene?: string;
  level?: number;
  tier?: number;
  night?: number;
  day?: number;
  side?: string;
  learned?: number;
  set?: Record<string, Flag>;
  log?: string[];
}

/** The places along the road of chapter 6 stand in data/story.json. They are checkpoints as well. */
function road(): Row[] {
  const M = story.march as unknown as { stages: Record<string, number[]>; stops: { id: string; people: number; at: unknown }[] };
  const rows: Row[] = [];
  const names: Record<string, string> = { kornau: 'The bridge at Kornau', middle: 'Half the way', hills: 'Up into the hills', foot: 'The foot of the pass' };
  const stages = Object.keys(M.stages).filter((k) => k !== 'start');
  // By the time the road ends everybody who could be saved has been saved, some of them at each part of the way
  let people = 0;
  for (const [i, id] of stages.entries()) {
    const set: Record<string, Flag> = { begun: true };
    for (const v of M.stops.slice(Math.floor((i * M.stops.length) / stages.length), Math.floor(((i + 1) * M.stops.length) / stages.length))) {
      set[v.id] = 1;
      people += v.people;
    }
    rows.push({ area: 'march', place: id, name: names[id] ?? id, set: { ...set, survivors: people } });
  }
  return rows;
}

/** Every point of the story from the first to the last. Each row of data/admin.json goes on from the one before. */
function build(): Point[] {
  const rows = (json.line as Row[]).flatMap((r) => (r.auto === 'march.stages' ? road() : [r]));
  // Whatever the chapters know and nobody has written down yet stands behind its own place
  const known = new Set(rows.map((r) => `${r.area}/${r.place}`));
  for (const c of Object.values(CHAPTERS)) {
    for (const place of ['start', ...Object.keys(c.more ?? {}), ...Object.keys(c.films ?? {})]) {
      if (known.has(`${c.area}/${place}`) || ['city', 'siege'].includes(place)) continue;
      known.add(`${c.area}/${place}`);
      let at = rows.length - 1;
      while (at >= 0 && rows[at]!.area !== c.area) at--;
      rows.splice(at < 0 ? rows.length : at + 1, 0, { area: c.area, place, name: place, ...(at < 0 ? { mission: place, level: c.ready?.level } : {}) });
    }
  }
  const list: Point[] = [];
  let now: Point = { id: '', area: '', place: '', name: '', part: '', level: 1, tier: 1, night: 0, day: 0.3, side: '', learned: 1, flags: {}, log: [], seen: [] };
  for (const r of rows) {
    const { mission: _m, scene: _c, ...before } = now;
    const seen = now.area && now.area !== r.area && !now.seen.includes(now.area) ? [...now.seen, now.area] : now.seen;
    now = {
      ...before, id: `${r.area}/${r.place}`, area: r.area!, place: r.place!, name: r.name ?? r.place!, part: r.part ?? now.part, mission: r.mission, scene: r.scene,
      level: r.level ?? now.level, tier: r.tier ?? now.tier, night: r.night ?? now.night, day: r.day ?? now.day, side: r.side ?? now.side, learned: r.learned ?? now.learned,
      flags: { ...now.flags, ...r.set }, log: [...now.log, ...(r.log ?? [])], seen,
    };
    list.push(now);
  }
  return list;
}
export const LINE: readonly Point[] = build();
