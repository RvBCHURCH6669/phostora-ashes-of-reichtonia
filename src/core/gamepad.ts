import type { Action, Input } from './input';
import { changeSettings, settings, type Point } from './settings';

/** The buttons of a controller, in the order every browser counts them ("standard mapping"). */
export const PAD_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right'] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];
export type PadKind = 'xbox' | 'playstation' | 'switch';

/** What each action needs pressed, unless the player chose something else. */
export const PAD_DEFAULTS: Partial<Record<Action, PadButton>> = {
  interact: 'a', block: 'b', dodge: 'x', potion: 'y', commandUse: 'lb', commandCycle: 'rb', ability2: 'lt', ability1: 'rt', sheet: 'back', pause: 'start', mapZoom: 'ls', inventory: 'rs', map: 'up',
};
export const PAD_ACTIONS = Object.keys(PAD_DEFAULTS) as Action[];
export const padFor = (a: Action): PadButton | undefined => (settings.pad[a] as PadButton | undefined) ?? PAD_DEFAULTS[a];

/** What is printed on the button of this maker. On a Switch, A and B have changed places, and so have X and Y. */
const LABELS: Record<PadKind, Record<PadButton, string>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: '⧉', start: '☰', ls: 'L●', rs: 'R●', up: '↑', down: '↓', left: '←', right: '→' },
  playstation: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: '⧉', start: '☰', ls: 'L3', rs: 'R3', up: '↑', down: '↓', left: '←', right: '→' },
  switch: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', back: '−', start: '+', ls: 'L●', rs: 'R●', up: '↑', down: '↓', left: '←', right: '→' },
};
export const kindOf = (id: string): PadKind => (/xbox|xinput|045e/i.test(id) ? 'xbox' : /playstation|dualshock|dualsense|054c|^wireless controller/i.test(id) ? 'playstation' : /nintendo|switch|joy-?con|057e|pro controller/i.test(id) ? 'switch' : 'xbox');

/** How far a trigger goes down before it counts, and how far to push the right stick before it attacks. */
const TRIGGER = 0.45;
const ATTACK_ZONE = 0.42;
const HOLD = 0.36;
const REPEAT = 0.13;

/** What the menus want to know from a controller. */
export interface PadMenus {
  /** True while a menu, a talk or a film is in front of the game. */
  busy(): boolean;
  move(dx: number, dy: number): void;
  press(b: PadButton): void;
  /** A map that is steered with both sticks. Returns true when there is one. */
  sticks?(left: Point, right: Point, dt: number): boolean;
}

/** Reads the first controller that somebody touches. Works with everything that the browser knows, over cable or Bluetooth. */
export class Pad {
  kind: PadKind = 'xbox';
  connected = false;
  private index = -1;
  private readonly was = new Set<PadButton>();
  private readonly watchers = new Set<() => void>();
  private catcher: ((b: PadButton) => void) | null = null;
  private way: Point = { x: 0, y: 0 };
  private again = 0;

  constructor(
    private readonly input: Input,
    private readonly menus: PadMenus,
  ) {
    addEventListener('gamepadconnected', (e) => this.hello((e as GamepadEvent).gamepad));
    addEventListener('gamepaddisconnected', (e) => {
      if ((e as GamepadEvent).gamepad.index !== this.index) return;
      this.index = -1;
      this.connected = false;
      this.input.pad = null;
      if (this.input.device === 'gamepad') this.input.use('keyboard');
      for (const f of this.watchers) f();
    });
    input.rumble = (power, ms) => this.rumble(power, ms);
  }

  onChange(f: () => void): void {
    this.watchers.add(f);
  }
  label(b: PadButton): string {
    return LABELS[this.kind][b];
  }
  /** The next button goes to `f` and to nobody else. For the page where buttons are chosen. */
  catch(f: ((b: PadButton) => void) | null): void {
    this.catcher = f;
  }

  private hello(p: Gamepad): void {
    this.index = p.index;
    this.connected = true;
    this.kind = kindOf(p.id);
    for (const f of this.watchers) f();
  }

  private find(): Gamepad | null {
    if (typeof navigator.getGamepads !== 'function') return null;
    const all = navigator.getGamepads();
    const mine = this.index >= 0 ? all[this.index] : null;
    if (mine?.connected) return mine;
    for (const p of all) {
      if (!p?.connected) continue;
      this.hello(p);
      return p;
    }
    return null;
  }

  /** A stick, without the small tremble in the middle, and as quick as the player likes it. */
  static stick(x: number, y: number): Point {
    const len = Math.hypot(x, y);
    const dead = settings.padDead;
    if (len <= dead) return { x: 0, y: 0 };
    const k = Math.min(1, (len - dead) / (1 - dead)) ** (1 / settings.padSense);
    return { x: (x / len) * k, y: (y / len) * k };
  }

  /** Call this once per picture. */
  poll(dt: number): void {
    const p = this.find();
    if (!p) return;
    const down = new Set<PadButton>();
    PAD_BUTTONS.forEach((b, i) => {
      const v = p.buttons[i];
      if (v && (v.pressed || v.value > TRIGGER)) down.add(b);
    });
    const left = Pad.stick(p.axes[0] ?? 0, p.axes[1] ?? 0);
    const right = Pad.stick(p.axes[2] ?? 0, p.axes[3] ?? 0);
    const fresh = [...down].filter((b) => !this.was.has(b));
    this.was.clear();
    for (const b of down) this.was.add(b);
    if (fresh.length || Math.hypot(left.x, left.y) > 0.3 || Math.hypot(right.x, right.y) > 0.3) this.input.use('gamepad');
    if (this.input.device !== 'gamepad') return;

    if (this.catcher && fresh[0]) {
      const f = this.catcher;
      this.catcher = null;
      f(fresh[0]);
      return;
    }
    if (this.menus.busy()) {
      this.input.pad = null;
      const cross = { x: Number(down.has('right')) - Number(down.has('left')), y: Number(down.has('down')) - Number(down.has('up')) };
      if (this.menus.sticks?.(cross.x || cross.y ? cross : left, right, dt)) this.way = { x: 0, y: 0 };
      else this.browse(dt, down, left);
      for (const b of fresh) if (!/^(up|down|left|right)$/.test(b)) this.menus.press(b);
      return;
    }
    this.way = { x: 0, y: 0 };
    const held = (a: Action): boolean => {
      const b = padFor(a);
      return !!b && down.has(b);
    };
    const push = Math.hypot(right.x, right.y);
    const auto = settings.aimMode === 'auto';
    this.input.pad = {
      move: left,
      aim: push > 0.02 ? right : null,
      // With "aim only", pressing the stick in is the attack
      attack: auto ? push >= ATTACK_ZONE : down.has('rs'),
      block: held('block'),
      held: held('interact'),
    };
    for (const b of fresh) {
      const a = PAD_ACTIONS.find((x) => padFor(x) === b);
      if (a && a !== 'block' && !(a === 'inventory' && !auto && b === 'rs')) this.input.press(a);
    }
  }

  /** The highlight moves at once, waits a moment, and then runs. */
  private browse(dt: number, down: Set<PadButton>, stick: Point): void {
    const x = Number(down.has('right')) - Number(down.has('left')) || (Math.abs(stick.x) > 0.55 && Math.abs(stick.x) >= Math.abs(stick.y) ? Math.sign(stick.x) : 0);
    const y = Number(down.has('down')) - Number(down.has('up')) || (Math.abs(stick.y) > 0.55 && Math.abs(stick.y) > Math.abs(stick.x) ? Math.sign(stick.y) : 0);
    if (x === this.way.x && y === this.way.y) {
      if (!x && !y) return;
      if ((this.again -= dt) > 0) return;
      this.again = REPEAT;
    } else {
      this.way = { x, y };
      this.again = HOLD;
      if (!x && !y) return;
    }
    this.menus.move(x, y);
  }

  rumble(power: number, ms: number): void {
    if (!settings.rumble || this.input.device !== 'gamepad') return;
    const p = this.find() as (Gamepad & { hapticActuators?: { pulse?(v: number, d: number): Promise<unknown> }[] }) | null;
    const strong = Math.min(1, power);
    void p?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: Math.min(1, power * 0.8) })?.catch(() => undefined);
    if (!p?.vibrationActuator) void p?.hapticActuators?.[0]?.pulse?.(strong, ms)?.catch(() => undefined);
  }
}

/** Gives a button to an action. If another action already had it, the two swap. */
export function bindPad(action: Action, b: PadButton): void {
  const pad = { ...settings.pad };
  const other = PAD_ACTIONS.find((a) => a !== action && padFor(a) === b);
  if (other) pad[other] = padFor(action)!;
  pad[action] = b;
  changeSettings({ pad });
}
