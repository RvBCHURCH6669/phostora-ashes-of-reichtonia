import castJson from '../../data/cast.json';
import { dressAs, plainCharacter, settle, skinsOf, type Dress, type Npc } from './character';
import { looks } from './data';
import { folkEntry } from './folk';

interface Entry {
  name?: string;
  /** Takes everything not said here from somebody else. */
  like?: string;
  people?: string;
  body?: 'm' | 'f';
  job?: string;
  /** Fighting style, animal or bloodline. */
  path?: string;
  look?: { skin?: number; eyes?: string; face?: number; hair?: number; hairColour?: string; features?: Record<string, number>; scars?: string[] };
  dress?: Dress;
}
const CAST = castJson as unknown as Record<string, Entry>;
const made = new Map<string, Npc>();

export const inCast = (id: string): boolean => id in CAST || !!folkEntry(id);

function entry(id: string): Entry {
  const e = CAST[id] ?? (folkEntry(id) as Entry | null);
  if (!e) throw new Error(`data/cast.json has nobody called "${id}".`);
  return e.like ? { ...entry(e.like), ...e, like: undefined } : e;
}

/** Somebody from the story, as a complete person who can be drawn. */
export function cast(id: string): Npc {
  const ready = made.get(id);
  if (ready) return ready;
  const e = entry(id);
  const own = looks.npc[e.people ?? ''];
  const people = own?.like ?? e.people ?? 'reichtonian';
  const c = dressAs(plainCharacter(e.job ?? 'fighter', people, e.body ?? 'm'), people, e.body ?? 'm');
  const l = e.look ?? {};
  const skins = own ? own.skins.map((s) => parseInt(s, 16)) : skinsOf(c);
  if (l.skin !== undefined) c.skin = skins[Math.min(skins.length - 1, l.skin)]!;
  if (l.eyes) c.eyes = parseInt(l.eyes, 16);
  if (l.hairColour) c.hairColour = parseInt(l.hairColour, 16);
  if (l.face !== undefined) c.face = l.face;
  if (l.hair !== undefined) c.hair = l.hair;
  if (l.features) c.features = { ...c.features, ...l.features };
  c.scars = l.scars ?? [];
  settle(c);
  if (own) {
    c.features = { ...c.features, ...own.features };
    c.skin = skins[Math.min(skins.length - 1, l.skin ?? 0)]!;
  }
  c.job = e.job ?? 'fighter';
  if (e.path) c.path = e.path;
  if (e.dress?.hide) c.skin = parseInt(e.dress.hide, 16);
  c.name = e.name ?? id;
  const npc: Npc = { ...c, dress: own ? { ...e.dress, wear: { ...own.wear, ...e.dress?.wear } } : (e.dress ?? {}) };
  made.set(id, npc);
  return npc;
}
