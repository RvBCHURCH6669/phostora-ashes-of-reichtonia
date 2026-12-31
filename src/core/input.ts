import { settings, touchDevice, type Point } from './settings';

/** Things the player can do. The names are also used in the settings and strings files. */
export const ACTIONS = [
  'up', 'down', 'left', 'right',
  'ability1', 'ability2', 'dodge', 'block', 'potion', 'interact',
  'commandCycle', 'commandUse', 'inventory', 'sheet', 'map', 'mapZoom', 'pause', 'debug',
] as const;
export type Action = (typeof ACTIONS)[number];

const DEFAULT_KEYS: Record<Action, string[]> = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  ability1: ['Digit1', 'KeyQ'],
  ability2: ['Digit2', 'KeyE'],
  dodge: ['Space'],
  block: ['ShiftLeft'],
  potion: ['KeyR', 'KeyH'],
  interact: ['KeyF'],
  commandCycle: ['KeyZ'],
  commandUse: ['KeyX'],
  inventory: ['Tab', 'KeyI'],
  sheet: ['KeyC'],
  map: ['KeyM'],
  mapZoom: ['KeyN'],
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
  attack: boolean;
  block: boolean;
  /** The button for using things is down. */
  held?: boolean;
  pressed: ReadonlySet<Action>;
}

const IDLE: Intent = { move: { x: 0, y: 0 }, aim: null, attack: false, block: false, pressed: new Set() };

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
  pad: { move: Point; aim: Point | null; attack: boolean; block: boolean; held: boolean } | null = null;

  /** Written by the on-screen sticks. */
  readonly touch = { move: { x: 0, y: 0 }, aim: null as Point | null, attack: false, block: false, held: false };

  private readonly held = new Set<string>();
  private readonly mouse = { x: 0, y: 0, down: false, right: false, seen: false };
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
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.seen = true;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.use('keyboard');
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return this.use('touch');
      this.use('keyboard');
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.seen = true;
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.mouse.right = true;
    });
    addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.mouse.right = false;
    });
    addEventListener('touchstart', () => this.use('touch'), { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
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
    this.mouse.down = this.mouse.right = false;
    this.touch.move = { x: 0, y: 0 };
    this.touch.aim = null;
    this.touch.attack = this.touch.block = this.touch.held = false;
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
      const { move, aim, attack, block, held } = this.touch;
      return { move, aim, attack, block, held, pressed };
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
    return { move, aim, attack: this.mouse.down, block: this.mouse.right || this.down('block'), held: this.down('interact'), pressed };
  }
}
