import { entries, ADMIN_TABS, type AdminTab, type Entry, type Version } from '../admin/entries';
import { Lock } from '../admin/lock';
import type { Wishes } from '../admin/state';
import { levels } from '../core/data';
import { TIERS } from '../core/items';
import { loot } from '../core/data';
import { t } from '../core/strings';
import { button, h } from './dom';
import { keyboard } from './keyboard';
import { lanternSign } from './lantern';

export interface AdminHost {
  /** Lays a page over the menu that is open, and takes it away again. */
  push(el: HTMLElement): void;
  back(): void;
  pad(): boolean;
  bumpers(): [string, string];
  go(entry: Entry, version: Version, wish: Wishes): void;
  /** One line about the player's own save, which stays as it is. */
  note(): string;
}

/**
 * The small lantern in the corner. It asks for the password EVERY time. Whoever gets it right sees the menu once: the
 * menu is a page that exists only while it is open, and nothing anywhere remembers that it was.
 */
export class AdminLantern {
  private readonly lock = new Lock();
  /** What was chosen the last time, for the next one. It says nothing about the password. */
  private tab: AdminTab = 'story';
  constructor(private readonly host: AdminHost) {}

  button(): HTMLElement {
    return h('button', { class: 'adminlamp', type: 'button', 'aria-label': t('admin.lantern'), 'data-key': 'admin-lantern', onclick: () => this.ask() }, lanternSign());
  }

  private ask(): void {
    let word = '';
    const dots = h('div', { class: 'dots', role: 'status', 'aria-label': t('admin.password') });
    const line = h('p', { class: 'dimmed', role: 'alert' });
    const draw = (): void => dots.replaceChildren(...Array.from({ length: Math.max(4, word.length) }, (_, i) => h('i', { class: i < word.length ? 'on' : '' })));
    const closed = (): void => {
      if (!el.isConnected) return;
      const s = this.lock.wait;
      el.classList.toggle('shut', s > 0);
      for (const b of el.querySelectorAll('.kkey')) b.toggleAttribute('disabled', s > 0);
      if (s) {
        line.textContent = t('admin.wait', { n: s });
        setTimeout(closed, 250);
      } else if (line.dataset.shut) {
        line.textContent = '';
        el.querySelector<HTMLElement>('.kkey')?.focus({ preventScroll: true });
      }
      line.dataset.shut = s ? '1' : '';
    };
    const done = (): void => {
      if (!word) return;
      const said = this.lock.try(word);
      word = '';
      draw();
      if (said === 'right') {
        this.host.back();
        return this.open();
      }
      line.textContent = said === 'wrong' ? t('admin.wrong') : '';
      dots.classList.remove('no');
      void dots.offsetWidth;
      dots.classList.add('no');
      if (said === 'shut') closed();
    };
    const keys = keyboard({
      label: t('admin.enter'),
      type: (c) => {
        if (this.lock.wait || word.length >= 16 || c === ' ') return;
        word += c;
        line.textContent = '';
        draw();
      },
      erase: () => {
        word = word.slice(0, -1);
        draw();
      },
      done,
    });
    const leave = button(t('back'), () => this.host.back(), 'plain');
    leave.dataset.back = '';
    const el = h('div', { class: 'screen shade adminbox' }, h('div', { class: 'panel' }, h('h2', {}, t('admin.password')), dots, line, keys, h('div', { class: 'row' }, leave)));
    draw();
    this.host.push(el);
    closed();
    el.querySelector<HTMLElement>('.kkey:not([disabled])')?.focus({ preventScroll: true });
  }

  private open(): void {
    const wish: Wishes = { level: null, tier: null };
    const chosen = new Map<string, Version>();
    let words = '';
    const list = h('div', { class: 'adminlist scroll' });
    const tabs = h('nav', { class: 'booktabs', role: 'tablist' });
    const field = h('input', { type: 'text', class: 'adminsearch', placeholder: t('admin.search'), 'aria-label': t('admin.search'), 'data-key': 'search', autocomplete: 'off', spellcheck: 'false', maxlength: '40' });
    const wishes = h('div', { class: 'wishes' });

    const row = (e: Entry): HTMLElement => {
      const version = (): Version => chosen.get(e.id) ?? (e.to.campaign || e.film ? 'campaign' : 'open');
      const go = h('button', { class: 'btn adminrow', type: 'button', 'data-key': e.id, onclick: () => this.host.go(e, version(), { ...wish }) }, h('b', {}, e.title), h('small', {}, e.why ? `${e.note ? `${e.note}. ` : ''}${e.why}` : e.note));
      if (!e.both) return h('div', { class: 'adminentry', 'data-id': e.id }, go);
      const pick = h('div', { class: 'adminswitch', role: 'radiogroup', 'aria-label': t('admin.version') });
      const draw = (): void => pick.replaceChildren(...(['campaign', 'open'] as const).map((v) => {
        const b = h('button', { class: `btn ${version() === v ? 'on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(version() === v), 'data-key': `${e.id}:${v}`, 'data-version': v, title: e.to[v] ? '' : e.why, onclick: () => {
          chosen.set(e.id, v);
          draw();
          pick.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
        } }, t(`admin.${v}`));
        b.toggleAttribute('disabled', !e.to[v]);
        return b;
      }));
      draw();
      return h('div', { class: 'adminentry both', 'data-id': e.id }, go, pick);
    };
    const fill = (): void => {
      const find = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
      // Whoever searches looks through everything, not just through this tab
      const found = entries().filter((e) => (find.length ? find.every((w) => `${e.title} ${e.note} ${e.group} ${t(`admin.tab.${e.tab}`)}`.toLowerCase().includes(w)) : e.tab === this.tab));
      const parts: HTMLElement[] = [];
      let group = '';
      for (const e of found) {
        const name = find.length ? `${t(`admin.tab.${e.tab}`)} · ${e.group}` : e.group;
        if (name !== group) parts.push(h('h3', {}, (group = name)));
        parts.push(row(e));
      }
      list.replaceChildren(...(parts.length ? parts : [h('p', { class: 'dimmed' }, t('admin.nothing'))]));
      list.scrollTop = 0;
    };
    const turn = (tab: AdminTab): void => {
      this.tab = tab;
      words = field.value = '';
      tabs.replaceChildren(...ADMIN_TABS.map((id) => h('button', { class: `booktab ${id === tab ? 'on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(id === tab), 'data-key': `tab-${id}`, onclick: () => turn(id) }, h('span', {}, t(`admin.tab.${id}`)))));
      fill();
      if (this.host.pad()) requestAnimationFrame(() => list.querySelector<HTMLElement>('.adminrow')?.focus({ preventScroll: true }));
    };
    const step = (what: 'level' | 'tier', most: number, say: (n: number) => string): HTMLElement => {
      const n = wish[what];
      const set = (by: number) => (): void => {
        const next = (n ?? 0) + by;
        wish[what] = next < 1 ? null : Math.min(most, next);
        draw();
        wishes.querySelector<HTMLElement>(`[data-key="${what}${by}"]:not([disabled])`)?.focus({ preventScroll: true });
      };
      const b = (text: string, by: number, can: boolean): HTMLElement => {
        const x = h('button', { class: 'btn step', type: 'button', 'data-key': `${what}${by}`, 'aria-label': `${t(`admin.${what}`)} ${text}`, onclick: set(by) }, text);
        x.toggleAttribute('disabled', !can);
        return x;
      };
      return h('div', { class: 'wish', 'data-wish': what }, h('span', {}, t(`admin.${what}`)), b('−', -1, n !== null), h('b', {}, n === null ? t('admin.auto') : say(n)), b('+', 1, (n ?? 0) < most));
    };
    const draw = (): void => wishes.replaceChildren(step('level', levels.length, String), step('tier', TIERS.length, (n) => `${n} ${loot.rarities[TIERS[n - 1]!].name}`));
    draw();
    field.addEventListener('input', () => {
      words = field.value;
      fill();
    });
    // With a controller the letters come up on the screen
    field.addEventListener('click', () => {
      if (!this.host.pad()) return;
      const show = h('div', { class: 'typed' }, words || ' ');
      const set = (w: string): void => {
        words = field.value = w;
        show.textContent = w || ' ';
        fill();
      };
      const close = (): void => {
        cover.remove();
        (list.querySelector<HTMLElement>('.adminrow') ?? field).focus({ preventScroll: true });
      };
      const cover = h('div', { class: 'screen shade cover' }, h('div', { class: 'panel' }, h('h2', {}, t('admin.search')), show, keyboard({ label: t('admin.find'), type: (c) => set(words + c.toLowerCase()), erase: () => set(words.slice(0, -1)), done: close })));
      el.append(cover);
      cover.querySelector<HTMLElement>('.kkey')?.focus({ preventScroll: true });
    });
    const close = h('button', { class: 'btn icon-btn bookclose', type: 'button', 'aria-label': t('close'), 'data-back': '', onclick: () => this.host.back() }, '✕');
    const [lb, rb] = this.host.bumpers();
    const el = h('div', { class: 'screen shade admin' }, h('div', { class: 'panel bookpanel' },
      h('div', { class: 'booktop' }, h('kbd', { class: 'glyph onlypad' }, lb), tabs, h('kbd', { class: 'glyph onlypad' }, rb), close),
      h('div', { class: 'adminbar' }, field, wishes),
      list,
      h('p', { class: 'adminnote' }, this.host.note())));
    this.host.push(el);
    turn(this.tab);
    (list.querySelector<HTMLElement>('.adminrow') ?? close).focus({ preventScroll: true });
  }
}
