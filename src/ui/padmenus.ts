import type { PadButton, PadMenus } from '../core/gamepad';
import type { Point } from '../core/settings';
import { books, type Book } from './book';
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
  /** Is a film running? Then nothing but Start works. */
  film(): boolean;
  /** Somebody speaks, and no menu lies over the talk. */
  talking(): boolean;
}

/** Lets a controller steer every menu: the highlight, the tabs, the sliders, the talks and the small menus. */
export class PadMenu implements PadMenus {
  constructor(private readonly host: Host) {}

  busy(): boolean {
    const { picker } = this.host;
    return !this.host.playing() || this.host.talking() || picker.open || this.host.film();
  }

  /** The part of the page that is in front of everything else. */
  private layer(): HTMLElement | null {
    const seen = (e: HTMLElement): boolean => e.getClientRects().length > 0;
    const covers = [...this.host.root.querySelectorAll<HTMLElement>('.cover')].filter(seen);
    if (covers.length) return covers.at(-1)!;
    const screens = [...this.host.root.querySelectorAll<HTMLElement>('.screen:not(.leaving), .creator, .debug')].filter(seen);
    return screens.at(-1) ?? null;
  }

  /** The menu with the tabs, if that is what lies in front. */
  private book(layer: HTMLElement | null): Book | undefined {
    const el = layer && !layer.matches('.cover') ? layer.closest('.book') : null;
    return el ? books.get(el) : undefined;
  }

  /** The chart in front, unless something on it has the highlight. */
  sticks(left: Point, right: Point, dt: number): boolean {
    const layer = this.host.talking() || this.host.picker.open ? null : this.layer();
    const chart = layer && charts.get(layer);
    if (!chart?.canvas.isConnected) return false;
    // Whoever pushes the map has left the buttons
    if (Math.hypot(left.x, left.y) > 0.3) (document.activeElement as HTMLElement | null)?.blur();
    chart.sticks(left, right, dt);
    return true;
  }
  move(dx: number, dy: number): void {
    const { talk, picker } = this.host;
    if (picker.open) return picker.pad(dx, dy);
    if (this.host.talking() && !talk.logOpen) {
      // Whoever still pushes the stick from walking must not end up on another button before there is anything to answer
      const answers = talk.box!.querySelector<HTMLElement>('.tanswer:not(.cannot)');
      if (!answers) return;
      if (!document.activeElement?.matches('.tanswer')) return answers.focus();
      return moveFocus(talk.box!, dx, dy);
    }
    const layer = this.layer();
    if (!layer) return;
    const now = document.activeElement as HTMLElement | null;
    if (now instanceof HTMLInputElement && now.type === 'range' && dx && !(dx < 0 && Number(now.value) <= Number(now.min))) {
      // Left and right turn a slider up and down
      const step = (Number(now.max) - Number(now.min)) / 20;
      now.value = String(Number(now.value) + dx * step);
      now.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const book = this.book(layer);
    if (book) return book.move(dx, dy, true);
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
    const talking = this.host.talking() && !talk.logOpen;
    const layer = talking ? talk.box : this.layer();
    if (!layer || layer.contains(document.activeElement)) return;
    const book = this.book(layer);
    // On a map the sticks look around, and no button needs to be marked
    if (book) return void (charts.get(layer)?.canvas.isConnected || (book.el.contains(document.activeElement) && document.activeElement !== document.body) || book.enter());
    if (talking) layer.querySelector<HTMLElement>('.tanswer:not(.cannot)')?.focus();
    else this.first(layer);
  }

  press(b: PadButton): void {
    const { host } = this;
    const { talk, picker } = host;
    if (b === 'start') return host.start();
    if (picker.open) {
      if (b === 'a') picker.take();
      else picker.cancel();
      return;
    }
    if (host.talking()) {
      if (talk.logOpen) {
        if (b === 'a' || b === 'b') talk.closeLog();
        return;
      }
      if (b === 'y') talk.openLog();
      else if (b === 'a') {
        const now = document.activeElement as HTMLElement | null;
        const first = talk.box!.querySelector<HTMLElement>('.tanswer:not(.cannot)');
        if (now?.matches('.tanswer') && talk.box!.contains(now)) now.click();
        else if (first) first.focus();
        else talk.advance();
      }
      this.settle();
      return;
    }
    if (host.film() && host.playing()) return;
    if (b === 'back') return host.select();
    const layer = this.layer();
    if (!layer) return;
    const chart = charts.get(layer);
    const book = this.book(layer);
    if (book) {
      if (b === 'lb' || b === 'rb') {
        book.turn(b === 'rb' ? 1 : -1, true);
        if (charts.get(this.layer()!)) (document.activeElement as HTMLElement | null)?.blur();
        return;
      }
      const now = document.activeElement as HTMLElement | null;
      if (b === 'a' && now && now !== document.body && book.el.contains(now)) return now.click(), void requestAnimationFrame(() => this.settle());
      if ((b === 'lt' || b === 'rt') && !chart?.canvas.isConnected) {
        // The triggers turn the smaller tabs inside a page
        const tabs = [...book.el.querySelectorAll<HTMLElement>('.bookbody [role=tab]')].filter((x) => x.getClientRects().length);
        const at = tabs.findIndex((x) => x.getAttribute('aria-selected') === 'true');
        if (tabs.length) tabs[(at + (b === 'rt' ? 1 : -1) + tabs.length) % tabs.length]!.click();
        return void requestAnimationFrame(() => this.settle());
      }
    }
    if (chart?.canvas.isConnected && chart.button(book && b === 'lt' ? 'lb' : book && b === 'rt' ? 'rb' : b)) return;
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
