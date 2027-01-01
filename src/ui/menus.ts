import { ACTIONS, keysFor, type Action } from '../core/input';
import type { Saves, SaveData, Slot } from '../core/save';
import { SLOTS } from '../core/save';
import { changeSettings, settings, touchDevice, type Settings } from '../core/settings';
import { t } from '../core/strings';
import credits from '../../data/credits.json';
import { Book, TABS, type Tab } from './book';
import { charts } from './chart';
import { button, h, moveFocus, toast } from './dom';
import { steers } from './focusRows';
import { canFill, isFull, toggleFull } from './fullscreen';
import { icon } from './icons';
import { logo } from './logo';

/** What the menus can ask the game to do. */
export interface MenuHost {
  readonly root: HTMLElement;
  readonly saves: Saves;
  newGame(): void;
  /** Places you can visit straight from the title while the story is being built. */
  places(): { name: string; go: () => void }[];
  load(data: SaveData): void;
  /** Saves to a slot. Returns the reason if saving is not allowed right now. */
  save(slot: Slot): string | null;
  resume(): void;
  /** One page of the menu. The last one, the options, is made here. */
  page(tab: Exclude<Tab, 'options'>): HTMLElement;
  badge(tab: Tab): string;
  bumpers(): [string, string];
  /** A scene is running: only the options can be opened. */
  only(): boolean;
  /** Back to where the last checkpoint was. */
  last(): void;
  /** A menu has just come up, and a controller needs something to hold on to. */
  opened(): void;
  /** Every key and button, to see and to change. */
  controls(bind: (a: Action, code: string) => void): HTMLElement;
  quit(): void;
  /** The small lantern in the corner that leads to the admin menu. */
  lantern(): HTMLElement;
  /** What the pause menu says while somebody jumps around with it, or nothing. */
  session(): string;
  toggleDebug(): void;
  editTouch(done: () => void): void;
}

/** Shows one menu at a time on top of the game, and remembers the way back. */
export class Menus {
  private stack: HTMLElement[] = [];
  /** What had the highlight on each menu when another one came over it. */
  private readonly left = new Map<HTMLElement, HTMLElement>();
  private book: Book | null = null;

  constructor(private readonly host: MenuHost) {
    addEventListener('keydown', (e) => {
      const top = this.stack.at(-1);
      if (!top) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      const book = top === this.book?.el && !top.querySelector('.cover') ? this.book : null;
      const digit = /^Digit([1-7])$/.exec(e.code);
      if (book && digit && tag !== 'INPUT' && tag !== 'TEXTAREA') return book.open(TABS[Number(digit[1]) - 1]!, true);
      const chart = charts.get(top) ?? (book ? charts.get(top.querySelector('.mapscreen') ?? top) : undefined);
      if (chart?.canvas.isConnected && !e.ctrlKey && !e.metaKey && chart.key(e.code)) return e.preventDefault();
      const slider = tag === 'INPUT' && (e.target as HTMLInputElement).type === 'range';
      const bag = top.querySelector('.bag');
      if (bag && tag !== 'INPUT' && !e.repeat && !e.ctrlKey && !e.metaKey) bag.dispatchEvent(new CustomEvent('bagkey', { detail: e.code }));
      const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
      if (dir && tag !== 'TEXTAREA' && !(slider && dir[0] !== 0)) {
        e.preventDefault();
        if (book) return book.move(dir[0]!, dir[1]!, false);
        const cover = top.querySelector<HTMLElement>('.cover');
        const own = top.matches('.creator') ? top : top.querySelector('.creator');
        const steer = !cover && own ? steers.get(own) : undefined;
        if (steer) steer.move(dir[0]!, dir[1]!, false);
        else moveFocus(cover ?? top, dir[0]!, dir[1]!);
      }
    });
  }

  get isOpen(): boolean {
    return this.stack.length > 0;
  }

  private push(el: HTMLElement): void {
    const under = this.stack.at(-1);
    const now = document.activeElement as HTMLElement | null;
    if (under && now && under.contains(now)) this.left.set(under, now);
    under?.style.setProperty('display', 'none');
    el.classList.remove('leaving');
    this.stack.push(el);
    this.host.root.append(el);
    this.host.opened();
  }

  /** Goes back one menu. Returns false when there was nothing to go back to. */
  /** A menu fades for a moment before it is gone. Nothing can be pressed on it any more. */
  private fade(el: HTMLElement): void {
    el.classList.add('leaving');
    setTimeout(() => {
      // Somebody was quick and has opened the same page again
      if (el.classList.contains('leaving')) el.remove();
    }, 170);
  }
  back(): boolean {
    // A question on top of the screen closes first
    const cover = this.stack.at(-1)?.querySelector('.cover');
    if (cover) {
      cover.remove();
      const last = this.left.get(this.stack.at(-1)!);
      if (last?.isConnected) last.focus({ preventScroll: true });
      return true;
    }
    if (this.stack.length < 2) return false;
    this.fade(this.stack.pop()!);
    const top = this.stack.at(-1)!;
    top.style.removeProperty('display');
    // The highlight is where it was
    const last = this.left.get(top);
    if (last?.isConnected) last.focus({ preventScroll: true });
    else this.host.opened();
    return true;
  }

  closeAll(): void {
    const top = this.stack.pop();
    if (top?.matches('.book, .theend, .title')) this.fade(top);
    else top?.remove();
    for (const el of this.stack) el.remove();
    this.stack = [];
    this.book = null;
  }

  /** The page of the menu that is open, or nothing. */
  get tab(): Tab | null {
    return this.book && this.stack.at(-1) === this.book.el ? this.book.tab : null;
  }
  /** Opens the menu on one of its pages, or turns to that page. */
  open(tab: Tab, keys = false): void {
    if (!this.book) {
      this.closeAll();
      this.book = new Book({ page: (id) => (id === 'options' ? this.options() : this.host.page(id)), badge: (id) => this.host.badge(id), only: () => this.host.only(), bumpers: () => this.host.bumpers(), close: () => this.host.resume() });
      this.push(this.book.el);
    }
    this.book.open(tab, keys);
  }

  private panel(title: string, cls: string, ...body: HTMLElement[]): HTMLElement {
    const el = h(
      'div',
      { class: 'screen shade' },
      h('div', { class: `panel ${cls}` }, h('h2', {}, title), ...body, h('div', { class: 'row' }, button(t('back'), () => void (this.back() || this.host.resume())))),
    );
    this.push(el);
    return el;
  }

  /** The very first screen: nothing but the picture and one line. Any key, any button or a touch goes on. */
  gate(words: () => (Node | string)[], begin: () => void): { redraw(): void; go(): void } {
    this.closeAll();
    const line = h('p', { class: 'gateline' }, ...words());
    const el = h('div', { class: 'screen gate', role: 'button', 'aria-label': t('gate.any') }, line);
    const stop = new AbortController();
    const go = (): void => {
      if (stop.signal.aborted) return;
      stop.abort();
      begin();
    };
    // The end of a touch, not its beginning: the same finger must not press what comes up under it
    el.addEventListener('click', go, { signal: stop.signal });
    addEventListener('keydown', (e) => {
      if (['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'F11', 'F12', 'F5'].includes(e.code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      go();
    }, { capture: true, signal: stop.signal });
    this.push(el);
    return { redraw: () => line.replaceChildren(...words()), go };
  }

  /** `first` lets the lettering come out of the dark slowly. */
  title(first = false): void {
    this.closeAll();
    // "Continue" always goes on from the last autosave. Every save by hand is an autosave as well
    const latest = this.host.saves.read('auto') ? 'auto' : this.host.saves.latest();
    const heading = logo();
    // Holding a finger on the title opens the hidden debug menu on phones.
    let hold = 0;
    heading.addEventListener('pointerdown', () => {
      hold = window.setTimeout(() => this.host.toggleDebug(), 800);
    });
    for (const end of ['pointerup', 'pointerleave', 'pointercancel'] as const) heading.addEventListener(end, () => clearTimeout(hold));
    const saved = latest ? this.host.saves.read(latest) : null;
    const item = (text: string, go: () => void, cls = '', more = ''): HTMLElement => h('button', { class: `titem ${cls}`, type: 'button', 'aria-label': text, onclick: go }, h('i', { class: 'ember', 'aria-hidden': 'true' }), h('span', {}, text), more ? h('small', {}, more) : null);
    const full = canFill() ? item(t(isFull() ? 'title.window' : 'title.fullscreen'), () => void toggleFull().then(() => (full!.querySelector('span')!.textContent = t(isFull() ? 'title.window' : 'title.fullscreen'))), 'less') : null;
    const menu = h('nav', { class: 'tmenu' },
      saved ? item(t('title.continue'), () => this.host.load(saved), 'crimson', t('title.saved', { place: saved.title.place, n: saved.title.level })) : null,
      item(t('title.new'), () => this.host.newGame(), saved ? '' : 'crimson'),
      saved ? item(t('title.load'), () => this.slots('load')) : null,
      item(t('title.settings'), () => this.settings()),
      item(t('title.credits'), () => this.credits()),
      h('div', { class: 'tless' }, item(t('title.places'), () => this.places(), 'less'), full),
    );
    this.push(h('div', { class: `screen title${first ? ' first' : ''}` }, heading, menu, this.host.lantern(), touchDevice() ? null : h('p', { class: 'best' }, t('title.best'))));
    if (!touchDevice()) menu.querySelector<HTMLElement>('.crimson')?.focus({ preventScroll: true });
  }
  /** A few places to try the game out without a story. */
  private places(): void {
    this.custom(t('title.places'), h('div', { class: 'col' }, ...this.host.places().map((p) => button(p.name, p.go))));
  }
  /** A question over the menu. Nothing happens until somebody says yes. */
  ask(text: string, yes: string, act: () => void): void {
    const top = this.stack.at(-1);
    if (!top) return;
    this.left.set(top, document.activeElement as HTMLElement);
    const el = h('div', { class: 'screen shade cover' }, h('div', { class: 'panel ask' }, h('p', {}, text), h('div', { class: 'row' }, button(yes, act, 'crimson'), button(t('back'), () => void this.back()))));
    top.append(el);
    el.querySelector('button')!.focus();
  }

  /** The last page of the menu: going on, saving, loading, every setting and every key. */
  private part: 'settings' | 'save' | 'load' | 'controls' = 'settings';
  private options(): HTMLElement {
    const page = h('div', { class: 'options' });
    const draw = (): void => {
      const part = (id: 'settings' | 'save' | 'load' | 'controls', text: string, sign: string): HTMLElement => h('button', { class: `btn orow ${id === this.part ? 'on' : ''}`, type: 'button', 'data-key': `options-${id}`, onclick: () => {
        this.part = id;
        draw();
      } }, icon(sign), h('span', {}, text));
      const act = (key: string, text: string, sign: string, cls: string, go: () => void): HTMLElement => h('button', { class: `btn orow ${cls}`, type: 'button', 'data-key': key, onclick: go }, icon(sign), h('span', {}, text));
      const body = { settings: () => this.settingsBody(), save: () => this.slotsBody('save'), load: () => this.slotsBody('load'), controls: () => this.host.controls((a, code) => this.bind(a, code)) }[this.part]();
      page.replaceChildren(
        h('nav', { class: 'orail scroll' }, act('options-resume', t('pause.resume'), 'interact', 'crimson', () => this.host.resume()), act('options-last', t('pause.last'), 'fire', '', () => this.ask(t('pause.last.note'), t('pause.last.yes'), () => this.host.last())), part('save', t('pause.save'), 'save'), part('load', t('pause.load'), 'journal'), part('settings', t('pause.settings'), 'options'), part('controls', t('settings.controls'), 'keys'), act('options-quit', t('pause.quit'), 'exit', 'blood', () => this.host.quit()), h('div', { class: 'railfoot' }, this.host.lantern(), this.host.session() ? h('small', {}, this.host.session()) : null)),
        h('section', { class: `opage ${this.part}` }, body),
      );
    };
    draw();
    steers.set(page, {
      settle: () => void (page.querySelector<HTMLElement>('[data-key="options-resume"]')?.focus({ preventScroll: true })),
      // Up and down stay in the column one is in; left and right go from one to the other
      move: (dx, dy) => {
        const now = document.activeElement as HTMLElement | null;
        const rail = [...page.querySelectorAll<HTMLElement>('.orail button')];
        const body = page.querySelector<HTMLElement>('.opage')!;
        const at = now ? rail.indexOf(now) : -1;
        if (at >= 0) {
          if (dy) {
            if (at + dy < 0) return false;
            rail[at + dy]?.focus();
            rail[at + dy]?.scrollIntoView({ block: 'nearest' });
          } else if (dx > 0) (body.querySelector<HTMLElement>('.on, .btn.main') ?? body.querySelector<HTMLElement>('button:not(:disabled), input'))?.focus({ preventScroll: true });
          return true;
        }
        if (!now || !body.contains(now)) return page.querySelector<HTMLElement>('[data-key="options-resume"]')?.focus(), true;
        moveFocus(body, dx, dy);
        if (document.activeElement !== now) return true;
        if (dx < 0) page.querySelector<HTMLElement>('.orail .on')?.focus({ preventScroll: true });
        else if (dy) {
          const box = now.closest('.scroll') ?? body.querySelector('.scroll');
          if (dy < 0 && (box?.scrollTop ?? 0) < 5) return false;
          box?.scrollBy({ top: dy * 90, behavior: 'smooth' });
        }
        return true;
      },
    });
    return page;
  }

  /** A screen that brings its own layout, such as the character creator. */
  whole(el: HTMLElement): void {
    this.push(el);
  }

  /** Who made this, slowly from bottom to top. B, Escape or a click leaves; the cross or the wheel makes it quicker. */
  credits(): void {
    const roll = h('div', { class: 'roll' }, logo(), ...credits.parts.map((p) => h('section', {}, p.title ? h('h3', {}, p.title) : null, ...p.lines.map((l) => h('p', { class: l.startsWith('* ') ? 'fine' : '' }, l.replace(/^\* /, ''))))));
    const leave = button(t('back'), () => void this.back(), 'plain leave');
    leave.dataset.back = '';
    const el = h('div', { class: 'screen rolling' }, h('div', { class: 'rollbox' }, roll), leave);
    this.push(el);
    leave.focus({ preventScroll: true });
    let y = 0;
    let push = 0;
    let last = performance.now();
    el.addEventListener('wheel', (e) => void (push = Math.max(-420, Math.min(900, push + e.deltaY * 3))), { passive: true });
    el.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowDown') push = 500;
      if (e.code === 'ArrowUp') push = -300;
    });
    const frame = (now: number): void => {
      if (!el.isConnected) return;
      requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      y = Math.max(0, y + (credits.speed + push) * dt);
      push *= Math.exp(-dt * 3);
      const tall = roll.parentElement!.clientHeight;
      roll.style.transform = `translateY(${(tall - y).toFixed(1)}px)`;
      // After the last line comes the title again
      if (y > roll.offsetHeight + tall + 20) this.back();
    };
    requestAnimationFrame(frame);
  }

  slots(mode: 'save' | 'load'): void {
    this.panel(t(mode === 'save' ? 'save.title' : 'load.title'), '', this.slotsBody(mode));
  }
  private slotsBody(mode: 'save' | 'load'): HTMLElement {
    const list = h('div', { class: 'slots scroll' });
    const draw = (): void => {
      list.replaceChildren();
      for (const slot of SLOTS) {
        if (mode === 'save' && slot === 'auto') continue;
        const save = this.host.saves.read(slot);
        const name = slot === 'auto' ? t('slot.auto') : t('slot.n', { n: slot });
        const main = h(
          'button',
          {
            class: 'btn main',
            type: 'button',
            onclick: () => {
              if (mode === 'load') {
                if (save) this.host.load(save);
                else this.importInto(slot, draw);
                return;
              }
              const problem = this.host.save(slot);
              toast(this.host.root, problem ?? t('save.done'));
              draw();
            },
          },
          h('span', {}, name),
          h('span', {}, save ? `${save.title.name}, ${t('slot.level', { level: save.title.level })}` : t(mode === 'load' && slot !== 'auto' ? 'save.import' : 'slot.empty')),
          h('small', {}, save ? `${save.title.place} · ${new Date(save.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : ''),
        );
        list.append(h('div', { class: 'slot' }, main, save ? button(t('save.export'), () => this.exportSlot(slot)) : null));
      }
    };
    draw();
    return list;
  }

  private exportSlot(slot: Slot): void {
    const text = this.host.saves.exportText(slot);
    const area = h('textarea', { readOnly: true });
    area.value = text;
    this.panel(
      t('save.export'),
      '',
      h('p', { style: 'margin:0;max-width:600px' }, t('save.exportNote')),
      area,
      h(
        'div',
        { class: 'row' },
        button(t('save.copy'), () => {
          area.select();
          void navigator.clipboard?.writeText(text).catch(() => document.execCommand('copy'));
          toast(this.host.root, t('save.copied'));
        }),
        button(t('save.download'), () => {
          const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
          h('a', { href: url, download: `ashes-of-reichtonia-save-${slot}.txt` }).click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }),
      ),
    );
  }

  private importInto(slot: Slot, after: () => void): void {
    if (slot === 'auto') return;
    const area = h('textarea', { spellcheck: 'false' });
    const file = h('input', { type: 'file', accept: '.txt,text/plain', style: 'display:none' });
    file.onchange = () => void file.files?.[0]?.text().then((text) => (area.value = text));
    this.panel(
      t('save.import'),
      '',
      h('p', { style: 'margin:0' }, t('save.importNote')),
      area,
      file,
      h(
        'div',
        { class: 'row' },
        button(t('save.chooseFile'), () => file.click()),
        button(t('save.importGo'), () => {
          try {
            this.host.saves.importText(slot, area.value);
            this.back();
            after();
            toast(this.host.root, t('save.imported', { slot: t('slot.n', { n: slot }) }));
          } catch (e) {
            toast(this.host.root, e instanceof Error ? e.message : String(e));
          }
        }),
      ),
    );
  }

  controls(): void {
    this.panel(t('settings.controls'), 'controlspanel', this.host.controls((a, code) => this.bind(a, code)));
  }

  /** A menu page built by the game itself. */
  custom(title: string, ...body: HTMLElement[]): void {
    this.panel(title, '', ...body);
  }

  /** A page without a way back, such as the defeat screen. */
  plain(cls: string, ...body: HTMLElement[]): void {
    this.push(h('div', { class: `screen shade ${cls}` }, h('div', { class: 'panel' }, ...body)));
  }

  settings(): void {
    this.panel(t('settings.title'), 'settings', this.settingsBody());
  }
  private settingsBody(): HTMLElement {
    const body = h('div', { class: 'scroll' });
    const slider = (key: 'master' | 'music' | 'effects' | 'buttonSize' | 'hudScale' | 'textScale' | 'shake', min: number, max: number): HTMLElement => {
      const input = h('input', { type: 'range', min: String(min), max: String(max), step: '0.05', 'aria-label': t(`settings.${key}`) });
      input.value = String(settings[key]);
      input.oninput = () => changeSettings({ [key]: Number(input.value) });
      return h('div', { class: 'setting' }, h('span', {}, t(`settings.${key}`)), input);
    };
    const choice = <K extends keyof Settings>(key: K, values: Settings[K][], label: (v: Settings[K]) => string, help = false): HTMLElement => {
      const note = h('span', { class: 'help' });
      const row = h('div', { class: 'choices' });
      const draw = (): void => {
        row.replaceChildren(
          ...values.map((v) =>
            button(
              label(v),
              () => {
                changeSettings({ [key]: v, ...(key === 'quality' ? { autoQuality: false } : {}) } as unknown as Partial<Settings>);
                draw();
              },
              settings[key] === v ? 'on' : '',
            ),
          ),
        );
        if (help) note.textContent = t(`help.${String(settings[key])}`);
      };
      draw();
      return h('div', { class: 'setting' }, h('span', {}, t(`settings.${key}`)), row, help ? note : null);
    };
    const opt = (v: unknown): string => t(`opt.${String(v)}`);
    const fill = h('div', { class: 'choices' });
    const paint = (): void => fill.replaceChildren(...[true, false].map((on) => button(t(on ? 'opt.on' : 'opt.off'), () => void (isFull() === on ? Promise.resolve(true) : toggleFull()).then(() => setTimeout(paint, 80)), isFull() === on ? 'on' : '')));
    paint();
    const full = canFill() ? h('div', { class: 'setting' }, h('span', {}, t('title.fullscreen')), fill) : null;
    body.append(...[
      h('h3', {}, t('settings.play')),
      choice('difficulty', ['story', 'normal', 'grim'], opt, true),
      h('h3', {}, t('settings.picture')),
      choice('minimap', ['small', 'medium', 'large', 'off'], opt),
      choice('quality', ['low', 'medium', 'high'], opt),
      choice('fps', ['auto', '30', '60', 'none'], (v) => t(`fps.${v}`)),
      choice('wildlife', ['normal', 'low', 'off'], (v) => t(`wild.${v}`)),
      choice('camera', ['near', 'normal', 'far'], opt),
      slider('shake', 0, 1),
      choice('uiScale', ['s', 'm', 'l'], (v) => t(`size.${v}`)),
      full,
      slider('hudScale', 0.7, 1.5),
      slider('textScale', 0.85, 1.4),
      h('h3', {}, t('settings.sound')),
      slider('master', 0, 1),
      slider('music', 0, 1),
      slider('effects', 0, 1),
      h('h3', {}, t('settings.controls')),
      choice('rumble', [true, false], (v) => t(v ? 'opt.on' : 'opt.off')),
      h('div', { class: 'setting' }, h('span', {}, t('settings.controlsText')), button(t('settings.controlsOpen'), () => (this.book ? this.book.el.querySelector<HTMLElement>('[data-key="options-controls"]')?.click() : this.controls()), 'purple')),
      ...(touchDevice() || navigator.maxTouchPoints > 0 ? [
        h('h3', {}, t('settings.touch')),
        slider('buttonSize', 0.7, 1.6),
        h('div', { class: 'setting' }, h('span', {}), button(t('settings.layout'), () => this.editLayout())),
      ] : []),
    ].filter((x): x is HTMLElement => !!x));
    return body;
  }

  private editLayout(): void {
    const top = this.stack.at(-1)!;
    top.style.display = 'none';
    this.host.editTouch(() => top.style.removeProperty('display'));
  }

  /** Gives a key to an action. If another action already had it, the two swap. */
  private bind(action: Action, code: string): void {
    const keys = { ...settings.keys };
    const other = ACTIONS.find((a) => a !== action && keysFor(a).includes(code));
    if (other) keys[other] = keysFor(action)[0]!;
    keys[action] = code;
    changeSettings({ keys });
  }
}
