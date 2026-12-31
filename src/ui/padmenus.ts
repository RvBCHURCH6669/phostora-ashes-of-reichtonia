import type { PadButton, PadMenus } from '../core/gamepad';
import type { Point } from '../core/settings';
import { charts } from './chart';
import { moveFocus } from './dom';
import { steers } from './focusRows';
import type { Picker } from './picker';
import type { TalkBox } from './talkbox';

interface Host {
  readonly root: HTMLElement;
  readonly talk: TalkBox;
  readonly picker: Picker;
  /** True while the hero can be steered. */
  playing(): boolean;
  /** One step back, or out of the menu. */
  back(): void;
  /** What Start and Back do, wherever the player is. */
  start(): void;
  select(): void;
  /** The film that can be skipped, or null. */
  skip(): (() => void) | null;
}

/** Lets a controller steer every menu: the highlight, the tabs, the sliders, the talks and the small menus. */
export class PadMenu implements PadMenus {
  constructor(private readonly host: Host) {}

  busy(): boolean {
    const { talk, picker } = this.host;
    return !this.host.playing() || talk.open || picker.open || !!this.host.skip();
  }

  /** The part of the page that is in front of everything else. */
  private layer(): HTMLElement | null {
    const seen = (e: HTMLElement): boolean => e.getClientRects().length > 0;
    const covers = [...this.host.root.querySelectorAll<HTMLElement>('.cover')].filter(seen);
    if (covers.length) return covers.at(-1)!;
    const screens = [...this.host.root.querySelectorAll<HTMLElement>('.screen, .creator, .debug')].filter(seen);
    return screens.at(-1) ?? null;
  }

  /** The chart in front, unless something on it has the highlight. */
  sticks(left: Point, right: Point, dt: number): boolean {
    const layer = this.host.talk.open || this.host.picker.open ? null : this.layer();
    const chart = layer && charts.get(layer);
    if (!chart?.canvas.isConnected) return false;
    chart.sticks(left, right, dt);
    return true;
  }
  move(dx: number, dy: number): void {
    const { talk, picker } = this.host;
    if (picker.open) return picker.pad(dx, dy);
    if (talk.open && !talk.logOpen) return moveFocus(talk.box!, dx, dy);
    const layer = this.layer();
    if (!layer) return;
    const now = document.activeElement as HTMLElement | null;
    if (now instanceof HTMLInputElement && now.type === 'range' && dx) {
      // Left and right turn a slider up and down
      const step = (Number(now.max) - Number(now.min)) / 20;
      now.value = String(Number(now.value) + dx * step);
      now.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (!now || !layer.contains(now)) return this.first(layer);
    const before = now;
    const steer = steers.get(layer);
    if (steer) steer.move(dx, dy, true);
    else moveFocus(layer, dx, dy);
    // Nothing to jump to: move what is on the page instead
    if (document.activeElement === before && dy) (before.closest('.scroll') ?? layer.querySelector('.scroll'))?.scrollBy({ top: dy * 90, behavior: 'smooth' });
  }

  private first(layer: HTMLElement): void {
    const steer = steers.get(layer);
    if (steer) return steer.settle();
    const all = [...layer.querySelectorAll<HTMLElement>('button, input[type=range]')].filter((e) => e.getClientRects().length > 0 && !(e as HTMLButtonElement).disabled);
    (all.find((e) => e.matches('.crimson, .on')) ?? all[0])?.focus();
  }
  /** Called when a menu opens or a controller is picked up: something has to be marked. */
  settle(): void {
    const { talk, picker } = this.host;
    if (picker.open) return;
    const layer = talk.open && !talk.logOpen ? talk.box : this.layer();
    if (!layer || layer.contains(document.activeElement)) return;
    if (talk.open && !talk.logOpen) layer.querySelector<HTMLElement>('.tanswer:not(.cannot)')?.focus();
    else this.first(layer);
  }

  press(b: PadButton): void {
    const { host } = this;
    const { talk, picker } = host;
    if (b === 'start' && !talk.open) return host.start();
    if (picker.open) {
      if (b === 'a') picker.take();
      else picker.cancel();
      return;
    }
    if (talk.open) {
      if (talk.logOpen) {
        if (b === 'a' || b === 'b') talk.closeLog();
        return;
      }
      if (b === 'y') talk.openLog();
      else if (b === 'a') {
        const now = document.activeElement as HTMLElement | null;
        if (now?.matches('.tanswer') && talk.box!.contains(now)) now.click();
        else talk.advance();
      }
      this.settle();
      return;
    }
    const skip = host.skip();
    if (skip) {
      if (b === 'b' || b === 'a') skip();
      return;
    }
    if (b === 'back') return host.select();
    const layer = this.layer();
    if (!layer) return;
    const chart = charts.get(layer);
    if (chart?.canvas.isConnected && chart.button(b)) return;
    if (b === 'b') {
      const close = layer.matches('.cover') ? null : layer.querySelector<HTMLElement>('[data-back]');
      if (close) close.click();
      else host.back();
    } else if (b === 'a') {
      const now = document.activeElement as HTMLElement | null;
      if (now && layer.contains(now)) now.click();
      else this.first(layer);
    } else if (b === 'lb' || b === 'rb') {
      const tabs = [...layer.querySelectorAll<HTMLElement>('[role=tab]')];
      const at = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      if (tabs.length) {
        tabs[(at + (b === 'rb' ? 1 : -1) + tabs.length) % tabs.length]!.click();
        const now = [...layer.querySelectorAll<HTMLElement>('[role=tab]')].find((t) => t.getAttribute('aria-selected') === 'true');
        if (steers.has(layer)) this.first(layer);
        else now?.focus();
      }
    } else if (b === 'y' || b === 'x') {
      // A page can name one thing for each of these two: sorting, or a favourite
      layer.querySelector<HTMLElement>(`[data-${b}]`)?.click();
    } else if ((b === 'lt' || b === 'rt') && layer.matches('.creator')) {
      // The triggers turn the figure
      layer.querySelectorAll<HTMLElement>('.cturn')[b === 'lt' ? 0 : 1]?.click();
    }
    requestAnimationFrame(() => this.settle());
  }
}
