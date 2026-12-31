import type { Action, Input } from '../core/input';
import { changeSettings, onSettings, settings, type Point } from '../core/settings';
import { t } from '../core/strings';
import { button, h } from './dom';
import { icon } from './icons';

interface ButtonSpec {
  id: string;
  action?: Action;
  hold?: 'attack' | 'block';
  icon: string;
  small?: boolean;
  /** Distance of the button's centre from the right and bottom edges, before scaling. */
  at: Point;
}

/** The default places: a ring around the right thumb. The player can drag them anywhere. */
const BUTTONS: ButtonSpec[] = [
  { id: 'dodge', action: 'dodge', icon: 'dodge', at: { x: 216, y: 52 } },
  { id: 'ability1', action: 'ability1', icon: 'ability1', at: { x: 226, y: 130 } },
  { id: 'ability2', action: 'ability2', icon: 'ability2', at: { x: 178, y: 200 } },
  { id: 'potion', action: 'potion', icon: 'potion', at: { x: 96, y: 226 } },
  { id: 'attack', hold: 'attack', icon: 'attack', at: { x: 292, y: 92 } },
  { id: 'block', hold: 'block', icon: 'block', at: { x: 296, y: 176 }, small: true },
  { id: 'interact', action: 'interact', icon: 'interact', at: { x: 300, y: 250 } },
  { id: 'command', action: 'commandUse', icon: 'command_attack', at: { x: 34, y: 262 }, small: true },
  { id: 'commandCycle', action: 'commandCycle', icon: 'command_next', at: { x: 90, y: 292 }, small: true },
];
const AIM_HOME: Point = { x: 104, y: 104 };
const DEAD_ZONE = 0.16;
/** How far to push the right stick before it attacks. Less than this only aims. */
const ATTACK_ZONE = 0.42;

/** The on-screen sticks and buttons. Several fingers can use them at the same time. */
export class TouchControls {
  readonly el = h('div', { class: 'touch' });
  private readonly buttons = new Map<string, HTMLElement>();
  private readonly shown = new Map<string, boolean>([['interact', false], ['block', false], ['command', false], ['commandCycle', false]]);
  private readonly aimHome = h('div', { class: 'stick aim idle' });
  private active = false;

  constructor(private readonly input: Input) {
    const left = h('div', { class: 'zone l' });
    const right = h('div', { class: 'zone r' });
    this.el.append(left, right, this.aimHome);
    this.stick(left, 'stick', (v) => {
      input.touch.move = v ?? { x: 0, y: 0 };
    });
    this.stick(right, 'stick aim', (v, raw) => {
      this.aimHome.style.visibility = v ? 'hidden' : '';
      input.touch.aim = v;
      if (settings.aimMode === 'auto') input.touch.attack = v !== null && raw >= ATTACK_ZONE;
    });
    for (const spec of BUTTONS) this.addButton(spec);
    onSettings(() => this.place());
    addEventListener('resize', () => this.place());
    input.onDevice(() => this.refresh());
    this.refresh();
  }

  /** Shows or hides the whole set. */
  setActive(on: boolean): void {
    this.active = on;
    this.refresh();
  }

  /** Shows one button only when it is useful, such as Interact beside a person. */
  setShown(id: string, on: boolean): void {
    if (this.shown.get(id) === on) return;
    this.shown.set(id, on);
    this.refresh();
  }

  setIcon(id: string, node: Node): void {
    const el = this.buttons.get(id);
    el?.querySelector('svg, canvas')?.remove();
    el?.prepend(node);
  }

  buttonElement(id: string): HTMLElement | undefined {
    return this.buttons.get(id);
  }

  private refresh(): void {
    this.el.style.display = this.active && this.input.device === 'touch' ? '' : 'none';
    for (const [id, el] of this.buttons) {
      const on = id === 'attack' ? settings.aimMode === 'manual' : (this.shown.get(id) ?? true);
      el.style.display = on ? '' : 'none';
    }
  }

  private position(id: string, fallback: Point): Point {
    const s = settings.buttonSize;
    return settings.touchLayout[id] ?? { x: fallback.x * s, y: fallback.y * s };
  }

  private put(el: HTMLElement, p: Point, centred: boolean): void {
    const w = innerWidth;
    const hh = innerHeight;
    const x = Math.min(Math.max(p.x, 30), w - 30);
    const y = Math.min(Math.max(p.y, 30), hh - 30);
    el.style.left = `calc(${w - x}px - var(--safe-r))`;
    el.style.top = `calc(${hh - y}px - var(--safe-b))`;
    if (centred) el.style.translate = '-50% -50%';
  }

  private place(): void {
    for (const spec of BUTTONS) this.put(this.buttons.get(spec.id)!, this.position(spec.id, spec.at), true);
    this.put(this.aimHome, this.position('aim', AIM_HOME), false);
    this.refresh();
  }

  private addButton(spec: ButtonSpec): void {
    const el = h('div', { class: `tbtn${spec.small ? ' small' : ''}`, 'data-id': spec.id, role: 'button' }, icon(spec.icon));
    const set = (down: boolean): void => {
      el.classList.toggle('down', down);
      if (spec.hold === 'attack') this.input.touch.attack = down;
      if (spec.hold === 'block') this.input.touch.block = down;
      if (spec.id === 'interact') this.input.touch.held = down;
    };
    el.addEventListener('pointerdown', (e) => {
      if (this.el.classList.contains('edit')) return;
      e.preventDefault();
      this.input.use('touch');
      el.setPointerCapture(e.pointerId);
      set(true);
      if (spec.action) this.input.press(spec.action);
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(end, () => set(false));
    this.buttons.set(spec.id, el);
    this.el.append(el);
  }

  /** A stick that appears wherever the thumb lands inside its half of the screen. */
  private stick(zone: HTMLElement, cls: string, write: (v: Point | null, raw: number) => void): void {
    let id = -1;
    let base: HTMLElement | null = null;
    let cx = 0;
    let cy = 0;
    const move = (e: PointerEvent): void => {
      const reach = 50 * settings.buttonSize;
      let x = (e.clientX - cx) / reach;
      let y = (e.clientY - cy) / reach;
      const len = Math.hypot(x, y);
      if (len > 1) {
        // The stick follows a thumb that slides too far, so it never gets lost.
        cx = e.clientX - (x / len) * reach;
        cy = e.clientY - (y / len) * reach;
        base!.style.left = `${cx}px`;
        base!.style.top = `${cy}px`;
        x /= len;
        y /= len;
      }
      base!.style.setProperty('--x', `${x * reach}px`);
      base!.style.setProperty('--y', `${y * reach}px`);
      const raw = Math.min(1, len);
      write(raw < DEAD_ZONE ? null : { x, y }, raw);
    };
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      id = -1;
      base?.remove();
      base = null;
      write(null, 0);
    };
    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || id !== -1) return;
      e.preventDefault();
      // Things of the display under the thumb: the small map can be touched
      const under = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.closest('.hud button'));
      if (under) return under.closest('button')!.click();
      this.input.use('touch');
      id = e.pointerId;
      zone.setPointerCapture(id);
      cx = e.clientX;
      cy = e.clientY;
      base = h('div', { class: cls });
      base.style.left = `${cx}px`;
      base.style.top = `${cy}px`;
      this.el.append(base);
      move(e);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === id) move(e);
    });
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  /** Lets the player drag every button to a new place. */
  edit(done: () => void): void {
    const wasActive = this.active;
    this.el.classList.add('edit');
    this.el.style.display = '';
    for (const el of this.buttons.values()) el.style.display = '';
    const stop = new AbortController();
    const grab = (el: HTMLElement, id: string): void => {
      el.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          el.setPointerCapture(e.pointerId);
          const drag = (m: PointerEvent): void => {
            const p = { x: Math.round(innerWidth - m.clientX), y: Math.round(innerHeight - m.clientY) };
            settings.touchLayout = { ...settings.touchLayout, [id]: p };
            this.put(el, p, id !== 'aim');
          };
          const drop = (): void => {
            el.removeEventListener('pointermove', drag);
            changeSettings({ touchLayout: settings.touchLayout });
            for (const b of this.buttons.values()) b.style.display = '';
          };
          el.addEventListener('pointermove', drag);
          el.addEventListener('pointerup', drop, { once: true });
        },
        { signal: stop.signal },
      );
    };
    for (const [id, el] of this.buttons) grab(el, id);
    grab(this.aimHome, 'aim');
    const bar = h(
      'div',
      { class: 'layout-bar' },
      h('span', {}, t('layout.title')),
      button(t('layout.reset'), () => {
        changeSettings({ touchLayout: {} });
        for (const b of this.buttons.values()) b.style.display = '';
      }),
      button(t('done'), () => {
        stop.abort();
        bar.remove();
        this.el.classList.remove('edit');
        this.active = wasActive;
        this.place();
        done();
      }),
    );
    this.el.parentElement!.append(bar);
  }
}
