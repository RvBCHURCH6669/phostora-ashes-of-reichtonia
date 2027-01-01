import type { Action, Input } from '../core/input';
import { changeSettings, onSettings, settings, type Point } from '../core/settings';
import { t } from '../core/strings';
import { button, h } from './dom';
import { icon } from './icons';
import { pageSize, size } from './size';

interface ButtonSpec {
  id: string;
  action?: Action;
  hold?: 'block';
  icon: string;
  size?: 'small' | 'big' | 'huge';
  /** Distance of the button's centre from the right and bottom edges, before scaling. */
  at: Point;
}

/** The default places: the light blow under the thumb, the others in a ring around it, and the roll where the thumb falls next. */
const BUTTONS: ButtonSpec[] = [
  { id: 'attack1', action: 'attack1', icon: 'attack', at: { x: 72, y: 72 }, size: 'huge' },
  { id: 'attack2', action: 'attack2', icon: 'heavy', at: { x: 168, y: 46 } },
  { id: 'attack3', action: 'attack3', icon: 'ability1', at: { x: 158, y: 124 } },
  { id: 'attack4', action: 'attack4', icon: 'ability2', at: { x: 100, y: 176 } },
  { id: 'attack5', action: 'attack5', icon: 'special', at: { x: 36, y: 166 } },
  { id: 'dodge', action: 'dodge', icon: 'dodge', at: { x: 252, y: 58 }, size: 'big' },
  { id: 'potion', action: 'potion', icon: 'potion', at: { x: 38, y: 238 } },
  { id: 'lock', action: 'lock', icon: 'lock', at: { x: 226, y: 132 }, size: 'small' },
  { id: 'block', hold: 'block', icon: 'block', at: { x: 326, y: 96 }, size: 'small' },
  { id: 'interact', action: 'interact', icon: 'interact', at: { x: 176, y: 202 } },
  { id: 'command', action: 'commandUse', icon: 'command_attack', at: { x: 108, y: 250 }, size: 'small' },
  { id: 'commandCycle', action: 'commandCycle', icon: 'command_next', at: { x: 164, y: 262 }, size: 'small' },
];
const DEAD_ZONE = 0.16;

/** The on-screen sticks and buttons. Several fingers can use them at the same time. */
export class TouchControls {
  readonly el = h('div', { class: 'touch' });
  private readonly buttons = new Map<string, HTMLElement>();
  private readonly shown = new Map<string, boolean>([['interact', false], ['block', false], ['command', false], ['commandCycle', false]]);
  private active = false;

  constructor(private readonly input: Input) {
    const left = h('div', { class: 'zone l' });
    const right = h('div', { class: 'zone r' });
    this.el.append(left, right);
    this.stick(left, 'stick', (v) => {
      input.touch.move = v ?? { x: 0, y: 0 };
    });
    // The right side only turns the hero. Nothing strikes by itself
    this.stick(right, 'stick aim', (v) => {
      input.touch.aim = v;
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
      const on = this.shown.get(id) ?? true;
      el.style.display = on ? '' : 'none';
    }
  }

  private position(id: string, fallback: Point): Point {
    const s = settings.buttonSize;
    return settings.touchLayout[id] ?? { x: fallback.x * s, y: fallback.y * s };
  }

  private put(el: HTMLElement, p: Point): void {
    const { w, h: hh } = pageSize();
    const x = Math.min(Math.max(p.x, 30), w - 30);
    const y = Math.min(Math.max(p.y, 30), hh - 30);
    el.style.left = `calc(${w - x}px - var(--safe-r))`;
    el.style.top = `calc(${hh - y}px - var(--safe-b))`;
    el.style.translate = '-50% -50%';
  }

  private place(): void {
    for (const spec of BUTTONS) this.put(this.buttons.get(spec.id)!, this.position(spec.id, spec.at));
    this.refresh();
  }

  private addButton(spec: ButtonSpec): void {
    const el = h('div', { class: `tbtn ${spec.size ?? ''}`, 'data-id': spec.id, role: 'button' }, icon(spec.icon));
    const set = (down: boolean): void => {
      el.classList.toggle('down', down);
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
  private stick(zone: HTMLElement, cls: string, write: (v: Point | null) => void): void {
    let id = -1;
    let base: HTMLElement | null = null;
    let cx = 0;
    let cy = 0;
    const move = (e: PointerEvent): void => {
      const reach = 50 * settings.buttonSize;
      const [px, py] = [e.clientX / size.zoom, e.clientY / size.zoom];
      let x = (px - cx) / reach;
      let y = (py - cy) / reach;
      const len = Math.hypot(x, y);
      if (len > 1) {
        // The stick follows a thumb that slides too far, so it never gets lost.
        cx = px - (x / len) * reach;
        cy = py - (y / len) * reach;
        base!.style.left = `${cx}px`;
        base!.style.top = `${cy}px`;
        x /= len;
        y /= len;
      }
      base!.style.setProperty('--x', `${x * reach}px`);
      base!.style.setProperty('--y', `${y * reach}px`);
      write(Math.min(1, len) < DEAD_ZONE ? null : { x, y });
    };
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      id = -1;
      base?.remove();
      base = null;
      write(null);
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
      cx = e.clientX / size.zoom;
      cy = e.clientY / size.zoom;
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
            const p = { x: Math.round((innerWidth - m.clientX) / size.zoom), y: Math.round((innerHeight - m.clientY) / size.zoom) };
            settings.touchLayout = { ...settings.touchLayout, [id]: p };
            this.put(el, p);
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
