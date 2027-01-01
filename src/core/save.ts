/** Save slots. They live in the browser's local storage and can be copied out as text. */
export const SAVE_VERSION = 1;
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type Slot = (typeof SLOTS)[number];

/** Everything needed to put the player back where they were. Grows with each milestone. */
export interface SaveData {
  version: number;
  savedAt: number;
  title: { name: string; place: string; level: number };
  /** Which area to load, and where in it. */
  area: string;
  checkpoint: string;
  seed: number;
  player: Record<string, unknown>;
  flags: Record<string, number | string | boolean>;
  /** What the hero has seen of the world, and what they wrote on their map. */
  journal?: unknown;
  /** Made in an admin session. The real store never takes such a save (see `Saves.write`). */
  admin?: true;
}

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PREFIX = 'phostora-ashes.save.';
const TAG = 'PHOSTORA1:';

function check(value: unknown): SaveData {
  const v = value as SaveData | null;
  if (!v || typeof v !== 'object' || typeof v.version !== 'number' || typeof v.area !== 'string' || !v.title) {
    throw new Error('This is not a save of this game.');
  }
  // The gate of Midstad was a place of its own before the city behind it was built
  if (v.area === 'midstad_gate') [v.area, v.checkpoint] = ['midstad', 'start'];
  if (v.version > SAVE_VERSION) throw new Error('This save comes from a newer version of the game.');
  return v;
}

/** Forgets everything as soon as nobody holds it any more. */
class Scratch implements Store {
  private readonly all = new Map<string, string>();
  getItem(key: string): string | null {
    return this.all.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.all.set(key, value);
  }
  removeItem(key: string): void {
    this.all.delete(key);
  }
}

/**
 * The save slots.
 *
 * ADMIN SESSIONS MUST NEVER TOUCH THE PLAYER'S REAL SAVES. Two locks see to that, and each of them is enough by itself:
 *  1. Between `beginAdmin` and `endAdmin` every slot, the autosave included, lies in a scratch store in memory. Reading,
 *     writing, removing and importing all go there. The real store is not even looked at, and the scratch store is gone
 *     when the session ends or the page is loaded again.
 *  2. Every save made in such a session is marked `admin`. Should one of them ever come here outside of a session, for
 *     example from a timer that was still running, it is thrown away instead of being written.
 */
export class Saves {
  private scratch: Store | null = null;
  constructor(private readonly real: Store) {}
  private get store(): Store {
    return this.scratch ?? this.real;
  }
  /** True while somebody jumps around with the admin lantern. */
  get admin(): boolean {
    return this.scratch !== null;
  }
  beginAdmin(): void {
    this.scratch = new Scratch();
  }
  endAdmin(): void {
    this.scratch = null;
  }

  read(slot: Slot): SaveData | null {
    const text = this.store.getItem(PREFIX + slot);
    if (!text) return null;
    try {
      return check(JSON.parse(text));
    } catch {
      return null;
    }
  }

  write(slot: Slot, data: SaveData): void {
    if (data.admin && !this.scratch) {
      console.warn('[save] A save of an admin session came too late and was thrown away. The real save is untouched.');
      return;
    }
    if (this.scratch) data = { ...data, admin: true };
    this.store.setItem(PREFIX + slot, JSON.stringify(data));
  }

  remove(slot: Slot): void {
    this.store.removeItem(PREFIX + slot);
  }

  latest(): Slot | null {
    let best: Slot | null = null;
    let when = -1;
    for (const slot of SLOTS) {
      const save = this.read(slot);
      if (save && save.savedAt > when) {
        when = save.savedAt;
        best = slot;
      }
    }
    return best;
  }

  /** Turns a save into one line of text the player can copy to another device. */
  exportText(slot: Slot): string {
    const save = this.read(slot);
    if (!save) throw new Error('That slot is empty.');
    const bytes = new TextEncoder().encode(JSON.stringify(save));
    let raw = '';
    for (const b of bytes) raw += String.fromCharCode(b);
    return TAG + btoa(raw);
  }

  importText(slot: Slot, text: string): SaveData {
    const clean = text.replace(/\s+/g, '');
    if (!clean.startsWith(TAG)) throw new Error('This is not a save of this game.');
    let data: SaveData;
    try {
      const raw = atob(clean.slice(TAG.length));
      data = check(JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)))));
    } catch (e) {
      if (e instanceof Error && /newer/.test(e.message)) throw e;
      throw new Error('That save text is damaged or incomplete.');
    }
    this.write(slot, data);
    return data;
  }
}
