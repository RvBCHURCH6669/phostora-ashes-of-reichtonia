import castJson from '../../data/cast.json';
import { dressAs, plainCharacter, settle, skinsOf, type Dress, type Npc } from './character';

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

export const inCast = (id: string): boolean => id in CAST;

function entry(id: string): Entry {
  const e = CAST[id];
  if (!e) throw new Error(`data/cast.json has nobody called "${id}".`);
  return e.like ? { ...entry(e.like), ...e, like: undefined } : e;
}

/** Somebody from the story, as a complete person who can be drawn. */
export function cast(id: string): Npc {
  const ready = made.get(id);
  if (ready) return ready;
  const e = entry(id);
  const c = dressAs(plainCharacter(e.job ?? 'fighter', e.people ?? 'reichtonian', e.body ?? 'm'), e.people ?? 'reichtonian', e.body ?? 'm');
  const l = e.look ?? {};
  const skins = skinsOf(c);
  if (l.skin !== undefined) c.skin = skins[Math.min(skins.length - 1, l.skin)]!;
  if (l.eyes) c.eyes = parseInt(l.eyes, 16);
  if (l.hairColour) c.hairColour = parseInt(l.hairColour, 16);
  if (l.face !== undefined) c.face = l.face;
  if (l.hair !== undefined) c.hair = l.hair;
  if (l.features) c.features = { ...c.features, ...l.features };
  c.scars = l.scars ?? [];
  settle(c);
  c.job = e.job ?? 'fighter';
  if (e.path) c.path = e.path;
  if (e.dress?.hide) c.skin = parseInt(e.dress.hide, 16);
  c.name = e.name ?? id;
  const npc: Npc = { ...c, dress: e.dress ?? {} };
  made.set(id, npc);
  return npc;
}
