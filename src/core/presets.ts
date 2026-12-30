import { readCharacter, type Character } from './character';
import type { Store } from './save';

/** Three favourite heroes from the creator, kept in the browser. */
const KEY = 'phostora-ashes.looks';
export const PRESETS = 3;

export function readPresets(store: Store): (Character | null)[] {
  let list: unknown = null;
  try {
    list = JSON.parse(store.getItem(KEY) ?? 'null');
  } catch {
    // A damaged entry counts as empty
  }
  return Array.from({ length: PRESETS }, (_, i) => (Array.isArray(list) && list[i] ? readCharacter(list[i]) : null));
}
/** Returns false when the browser has no room or does not allow storing. */
export function writePreset(store: Store, n: number, c: Character): boolean {
  const list = readPresets(store);
  list[n] = c;
  try {
    store.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
