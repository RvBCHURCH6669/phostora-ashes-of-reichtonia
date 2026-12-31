import { t } from '../core/strings';
import { button, h } from './dom';

export const debug = { fps: false, hitboxes: false, god: false, cooldowns: false, sections: false };

export interface DebugHost {
  spawn(id: string, count: number): void;
  spawnList(): { id: string; name: string }[];
  clearEnemies(): void;
  heal(): void;
  givePotions(n: number): void;
  setLevel(n: number): void;
  level(): number;
  /** Every place the menu can jump to. `ready` is false for chapters that are not built yet. */
  places(): { id: string; name: string; ready: boolean }[];
  goTo(id: string): void;
  say(text: string): void;
  /** The great enemy has almost no health left. */
  weaken(): void;
}

/** The hidden test menu. Backquote (`) or F1 on PC, or hold the title on a phone. */
export class DebugMenu {
  private el: HTMLElement | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly host: DebugHost,
  ) {}

  toggle(): void {
    if (this.el) {
      this.el.remove();
      this.el = null;
      return;
    }
    this.draw();
  }

  private draw(): void {
    this.el?.remove();
    const flag = (key: keyof typeof debug): HTMLElement =>
      button(
        t(`debug.${key}`),
        () => {
          debug[key] = !debug[key];
          this.draw();
        },
        debug[key] ? 'on' : '',
      );
    const spawns = this.host.spawnList();
    this.el = h(
      'div',
      { class: 'panel debug' },
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, t('debug.title')), button('X', () => this.toggle())),
      h(
        'div',
        { class: 'scroll' },
        h('div', { class: 'grid' }, flag('fps'), flag('hitboxes'), flag('god'), flag('cooldowns'), flag('sections'), button(t('debug.heal'), () => this.host.heal()), button(t('debug.potions'), () => this.host.givePotions(5)), button(t('debug.weaken'), () => this.host.weaken())),
        h('h3', {}, `${t('debug.level')} ${this.host.level()}`),
        h(
          'div',
          { class: 'row' },
          ...[1, 2, 3, 4, 5, 6].map((n) =>
            button(String(n), () => {
              this.host.setLevel(n);
              this.draw();
            }, this.host.level() === n ? 'on' : ''),
          ),
        ),
        h('h3', {}, t('debug.spawn')),
        h(
          'div',
          { class: 'grid' },
          ...spawns.flatMap((s) => [button(s.name, () => this.host.spawn(s.id, 1)), button(`${s.name} x10`, () => this.host.spawn(s.id, 10))]),
        ),
        button(t('debug.clear'), () => this.host.clearEnemies()),
        h('h3', {}, t('debug.chapters')),
        h(
          'div',
          { class: 'col' },
          ...this.host.places().map((p) => button(p.name, () => (p.ready ? this.host.goTo(p.id) : this.host.say(t('debug.later'))))),
        ),
      ),
    );
    this.root.append(this.el);
  }
}
