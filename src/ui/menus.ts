import { ACTIONS, keysFor, type Action } from '../core/input';
import type { Saves, SaveData, Slot } from '../core/save';
import { SLOTS } from '../core/save';
import { changeSettings, settings, type Settings } from '../core/settings';
import { t } from '../core/strings';
import { Book, TABS, type Tab } from './book';
import { charts } from './chart';
import { button, h, moveFocus, toast } from './dom';
import { steers } from './focusRows';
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
  /** Every key and button, to see and to change. */
  controls(bind: (a: Action, code: string) => void): HTMLElement;
  quit(): void;
  toggleDebug(): void;
  editTouch(done: () => void): void;
}

/** Shows one menu at a time on top of the game, and remembers the way back. */
export class Menus {
  private stack: HTMLElement[] = [];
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
    this.stack.at(-1)?.style.setProperty('display', 'none');
    this.stack.push(el);
    this.host.root.append(el);
  }

  /** Goes back one menu. Returns false when there was nothing to go back to. */
  back(): boolean {
    // A question on top of the screen closes first
    const cover = this.stack.at(-1)?.querySelector('.cover');
    if (cover) {
      cover.remove();
      return true;
    }
    if (this.stack.length < 2) return false;
    this.stack.pop()!.remove();
    this.stack.at(-1)!.style.removeProperty('display');
    return true;
  }

  closeAll(): void {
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
      this.book = new Book({ page: (id) => (id === 'options' ? this.options() : this.host.page(id)), badge: (id) => this.host.badge(id), bumpers: () => this.host.bumpers(), close: () => this.host.resume() });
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

  title(): void {
    this.closeAll();
    const latest = this.host.saves.latest();
    const heading = logo();
    // Holding a finger on the title opens the hidden debug menu on phones.
    let hold = 0;
    heading.addEventListener('pointerdown', () => {
      hold = window.setTimeout(() => this.host.toggleDebug(), 800);
    });
    for (const end of ['pointerup', 'pointerleave', 'pointercancel'] as const) heading.addEventListener(end, () => clearTimeout(hold));
    const saved = latest ? this.host.saves.read(latest) : null;
    const menu = h(
      'div',
      { class: 'panel menu' },
      saved ? button(t('title.continue', { n: saved.title.level }), () => this.host.load(saved), 'crimson') : null,
      button(t('title.new'), () => this.host.newGame(), saved ? 'purple' : 'crimson'),
      h(
        'div',
        { class: 'line' },
        button(t('title.load'), () => this.slots('load')),
        button(t('title.settings'), () => this.settings()),
        button(t('title.credits'), () => this.credits()),
        document.fullscreenEnabled ? button(t('title.fullscreen'), () => void goFullscreen()) : null,
      ),
    );
    const places = h('div', { class: 'places' }, h('span', {}, t('title.places')), h('div', { class: 'row' }, ...this.host.places().map((p) => button(p.name, p.go, 'plain'))));
    this.push(h('div', { class: 'screen title' }, heading, menu, places));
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
        h('nav', { class: 'orail scroll' }, act('options-resume', t('pause.resume'), 'interact', 'crimson', () => this.host.resume()), part('save', t('pause.save'), 'save'), part('load', t('pause.load'), 'journal'), part('settings', t('pause.settings'), 'options'), part('controls', t('settings.controls'), 'keys'), act('options-quit', t('pause.quit'), 'exit', 'blood', () => this.host.quit())),
        h('section', { class: `opage ${this.part}` }, body),
      );
    };
    draw();
    return page;
  }

  /** A screen that brings its own layout, such as the character creator. */
  whole(el: HTMLElement): void {
    this.push(el);
  }

  credits(): void {
    const lines = t('credits.body').split('\n').map((l) => h('p', { style: 'margin:4px 0;font-size:1.2em' }, l));
    this.panel(t('title.credits'), '', h('div', { style: 'text-align:center;padding:6px 16px' }, ...lines, ...['credits.music', 'credits.font'].map((k) => h('p', { style: 'color:var(--dim);font-size:.85em' }, t(k)))));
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
          h('a', { href: url, download: `phostora-save-${slot}.txt` }).click();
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
    const slider = (key: 'master' | 'music' | 'effects' | 'buttonSize' | 'hudScale' | 'textScale', min: number, max: number): HTMLElement => {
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
    body.append(
      h('h3', {}, t('settings.play')),
      choice('difficulty', ['story', 'normal', 'grim'], opt, true),
      h('h3', {}, t('settings.touch')),
      slider('buttonSize', 0.7, 1.6),
      h('div', { class: 'setting' }, h('span', {}), button(t('settings.layout'), () => this.editLayout())),
      h('h3', {}, t('settings.picture')),
      choice('minimap', ['small', 'medium', 'large', 'off'], opt),
      choice('quality', ['low', 'medium', 'high'], opt),
      choice('fps', ['auto', '30', '60', 'none'], (v) => t(`fps.${v}`)),
      choice('wildlife', ['normal', 'low', 'off'], (v) => t(`wild.${v}`)),
      choice('camera', ['near', 'normal', 'far'], opt),
      choice('shake', [true, false], (v) => t(v ? 'opt.on' : 'opt.off')),
      slider('hudScale', 0.7, 1.5),
      slider('textScale', 0.85, 1.4),
      h('h3', {}, t('settings.sound')),
      slider('master', 0, 1),
      slider('music', 0, 1),
      slider('effects', 0, 1),
      h('h3', {}, t('settings.controls')),
      h('div', { class: 'setting' }, h('span', {}, t('settings.controlsText')), button(t('settings.controlsOpen'), () => (this.book ? this.book.el.querySelector<HTMLElement>('[data-key="options-controls"]')?.click() : this.controls()), 'purple')),
    );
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

async function goFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      if (settings && matchMedia('(pointer: coarse)').matches && innerWidth < 1000) await o.lock?.('landscape');
    }
  } catch {
    // Some phones do not allow it. The game works fine without it.
  }
}
