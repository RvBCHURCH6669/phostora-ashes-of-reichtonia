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
  /** The game chose the graphics by itself, and may choose again. */
  autoQuality: boolean;
  /** Pictures a second: 'auto' is 30 on phones and tablets and no limit on a PC. */
  fps: 'auto' | '30' | '60' | 'none';
  /** How many small animals there are. */
  wildlife: 'normal' | 'low' | 'off';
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

/** A phone or a tablet: fingers instead of a mouse, on a screen that is not a desk's. */
export function handheld(): boolean {
  if (typeof matchMedia !== 'function') return false;
  const fine = matchMedia('(any-pointer: fine) and (hover: hover)').matches;
  const small = Math.min(screen.width, screen.height) < 1100;
  return touchDevice() && (small || !fine);
}
/** A phone with little memory or few cores. */
export function weakDevice(): boolean {
  if (!handheld()) return false;
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
}

export function defaultSettings(): Settings {
  return {
    master: 0.8,
    music: 0.7,
    effects: 0.9,
    quality: weakDevice() ? 'low' : touchDevice() ? 'medium' : 'high',
    autoQuality: true,
    fps: 'auto',
    wildlife: 'normal',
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

let phone: boolean | null = null;
/** The most pictures a second, or 0 for no limit. */
export function frameCap(): number {
  if (settings.fps === 'auto') return (phone ??= handheld()) ? 30 : 0;
  return settings.fps === 'none' ? 0 : Number(settings.fps);
}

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
