import { settings, touchDevice, type Point } from './settings';

/** Things the player can do. The names are also used in the settings and strings files. */
export const ACTIONS = [
  'up', 'down', 'left', 'right',
  'attack1', 'attack2', 'attack3', 'attack4', 'attack5', 'dodge', 'block', 'potion', 'interact', 'lock',
  'commandCycle', 'commandUse', 'sheet', 'inventory', 'talents', 'journal', 'map', 'mapZoom', 'mapOut', 'pause', 'debug',
] as const;
export type Action = (typeof ACTIONS)[number];
/** The five attacks, in the order of their buttons. */
export const ATTACKS = ['attack1', 'attack2', 'attack3', 'attack4', 'attack5'] as const;

const DEFAULT_KEYS: Record<Action, string[]> = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  attack1: ['Digit1'],
  attack2: ['Digit2'],
  attack3: ['Digit3'],
  attack4: ['Digit4'],
  attack5: ['Digit5'],
  dodge: ['Space'],
  block: ['ShiftLeft'],
  potion: ['KeyR'],
  interact: ['KeyE'],
  lock: ['Tab'],
  commandCycle: ['KeyZ'],
  commandUse: ['KeyX'],
  sheet: ['KeyC'],
  inventory: ['KeyI'],
  talents: ['KeyT'],
  journal: ['KeyJ'],
  map: ['KeyM'],
  mapZoom: ['Equal', 'NumpadAdd'],
  mapOut: ['Minus', 'NumpadSubtract'],
  pause: ['Escape'],
  debug: ['Backquote', 'F1'],
};

export function keysFor(action: Action): string[] {
  const custom = settings.keys[action];
  return custom ? [custom] : DEFAULT_KEYS[action];
}

/** What the player wants to do during one update of the game. Directions are in screen space. */
export interface Intent {
  move: Point;
  /** Direction to aim, or null when the player is not aiming at anything right now. */
  aim: Point | null;
  block: boolean;
  /** The button for using things is down. */
  held?: boolean;
  /** Every button that went down since the last update. One press is one blow: holding a button does nothing more. */
  pressed: ReadonlySet<Action>;
}

const IDLE: Intent = { move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set() };

function clampStick(x: number, y: number): Point {
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}

export class Input {
  /** Which kind of control the player touched last. The touch buttons show only for 'touch'. */
  device: 'keyboard' | 'touch' | 'gamepad' = touchDevice() ? 'touch' : 'keyboard';
  /** Where the hero stands on the page, so the mouse can aim from there. */
  aimOrigin: Point = { x: 0, y: 0 };
  /** While a menu is open the hero must not move. */
  enabled = false;

  /** Written by the controller. Null while there is none, or while it steers a menu. */
  pad: { move: Point; aim: Point | null; block: boolean; held: boolean } | null = null;

  /** Written by the on-screen sticks. */
  readonly touch = { move: { x: 0, y: 0 }, aim: null as Point | null, block: false, held: false };

  private readonly held = new Set<string>();
  private readonly mouse = { x: 0, y: 0, seen: false };
  private pressed = new Set<Action>();
  private readonly deviceListeners = new Set<() => void>();
  private readonly pressListeners = new Set<(a: Action) => void>();

  attach(canvas: HTMLElement): void {
    addEventListener('keydown', (e) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      this.use('keyboard');
      const action = ACTIONS.find((a) => keysFor(a).includes(e.code));
      if (action && this.enabled) e.preventDefault();
      if (action === 'debug') e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      if (action) this.press(action);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.release());
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      // Browsers also report a mouse that only lies there, whenever the page changes under it. Only a new place counts
      const far = this.mouse.seen ? Math.abs(e.clientX - this.mouse.x) + Math.abs(e.clientY - this.mouse.y) : this.device === 'gamepad' ? 0 : 9;
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.seen = true;
      if (far > 2) this.use('keyboard');
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return this.use('touch');
      this.use('keyboard');
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.seen = true;
      // The mouse buttons are the first two attacks, once for every click
      if (e.button === 0) this.press('attack1');
      if (e.button === 2) this.press('attack2');
      if (e.button === 1) this.press('lock');
    });
    canvas.addEventListener('wheel', (e) => {
      if (this.enabled) this.press(e.deltaY < 0 ? 'mapZoom' : 'mapOut');
    }, { passive: true });
    addEventListener('touchstart', () => this.use('touch'), { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Is one of these keys down right now? */
  holds(...codes: string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  onDevice(fn: () => void): void {
    this.deviceListeners.add(fn);
  }

  /** Calls back at once when an action is pressed, even while a menu is open. */
  onPress(fn: (a: Action) => void): void {
    this.pressListeners.add(fn);
  }

  use(device: Input['device']): void {
    if (this.device === device) return;
    this.device = device;
    for (const fn of this.deviceListeners) fn();
  }

  press(action: Action): void {
    if (this.enabled) this.pressed.add(action);
    for (const fn of this.pressListeners) fn(action);
  }

  release(): void {
    this.held.clear();
    this.touch.move = { x: 0, y: 0 };
    this.touch.aim = null;
    this.touch.block = this.touch.held = false;
    this.pad = null;
    this.pressed.clear();
  }

  /** Shakes the controller, if there is one and the player likes it. Set by the gamepad code. */
  rumble: ((power: number, milliseconds: number) => void) | null = null;

  private down(action: Action): boolean {
    return keysFor(action).some((k) => this.held.has(k));
  }

  /** Reads the controls for one game update and clears the single presses. */
  sample(): Intent {
    if (!this.enabled) {
      this.pressed.clear();
      return IDLE;
    }
    const pressed = this.pressed;
    this.pressed = new Set();
    if (this.device === 'gamepad') return this.pad ? { ...this.pad, pressed } : { ...IDLE, pressed };
    if (this.device === 'touch') {
      const { move, aim, block, held } = this.touch;
      return { move, aim, block, held, pressed };
    }
    const move = clampStick(
      Number(this.down('right')) - Number(this.down('left')),
      Number(this.down('down')) - Number(this.down('up')),
    );
    let aim: Point | null = null;
    if (this.mouse.seen) {
      const dx = this.mouse.x - this.aimOrigin.x;
      const dy = this.mouse.y - this.aimOrigin.y;
      if (Math.hypot(dx, dy) > 3) aim = { x: dx, y: dy };
    }
    return { move, aim, block: this.down('block'), held: this.down('interact'), pressed };
  }
}
