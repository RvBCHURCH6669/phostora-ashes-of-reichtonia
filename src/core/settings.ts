export type Quality = 'low' | 'medium' | 'high';
export type Difficulty = 'story' | 'normal' | 'grim';
export type AimMode = 'auto' | 'manual';
export interface Point {
  x: number;
  y: number;
}

export interface Settings {
  master: number;
  music: number;
  effects: number;
  quality: Quality;
  shake: boolean;
  difficulty: Difficulty;
  aimMode: AimMode;
  buttonSize: number;
  hudScale: number;
  textScale: number;
  camera: 'near' | 'normal' | 'far';
  /** Where the player dragged each touch button: distance from the right and bottom edges. */
  touchLayout: Record<string, Point>;
  /** Keys the player changed on PC: action name to key code. */
  keys: Record<string, string>;
  /** Controller buttons the player changed: action name to button. */
  pad: Record<string, string>;
  /** How far a stick may be off its middle without counting, and how quickly it answers. */
  padDead: number;
  padSense: number;
  rumble: boolean;
}

const KEY = 'phostora-ashes.settings';

export function touchDevice(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

export function defaultSettings(): Settings {
  return {
    master: 0.8,
    music: 0.7,
    effects: 0.9,
    quality: touchDevice() ? 'medium' : 'high',
    shake: true,
    difficulty: 'normal',
    aimMode: 'auto',
    buttonSize: 1,
    hudScale: 1,
    textScale: 1,
    camera: 'normal',
    touchLayout: {},
    keys: {},
    pad: {},
    padDead: 0.18,
    padSense: 1,
    rumble: true,
  };
}

type Listener = (s: Settings) => void;
const listeners = new Set<Listener>();

function load(): Settings {
  const base = defaultSettings();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { ...base, ...saved };
  } catch {
    return base;
  }
}

export const settings: Settings = load();

export function changeSettings(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private browsing can block storage. The setting still works until the page closes.
  }
  for (const fn of listeners) fn(settings);
}

export function onSettings(fn: Listener): () => void {
  listeners.add(fn);
  fn(settings);
  return () => listeners.delete(fn);
}
