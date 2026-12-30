import { portrait } from '../art/hero';
import { studio } from '../art/studio';
import { cast } from '../core/cast';
import type { Character } from '../core/character';
import { t } from '../core/strings';
import { Talk, type Line, type Listener } from '../story/talk';
import { toCanvas } from './creatorPreview';
import { button, h } from './dom';

/** Letters per second. A tap shows the rest at once. */
const SPEED = 55;

/** The box at the bottom of the screen where people speak: a portrait, a name, the words, and up to four answers. */
export class TalkBox {
  private el: HTMLElement | null = null;
  private talk: Talk | null = null;
  private over: () => void = () => undefined;
  private shown = 0;
  private full = '';
  private last = 0;
  private born = 0;
  private readonly faces = new Map<string, HTMLCanvasElement>();
  /** Everything said lately, for the Log button. */
  private readonly log: { name: string; text: string }[] = [];
  private readonly words = h('p', { class: 'ttext' });
  private readonly name = h('b', { class: 'tname' });
  private readonly face = h('div', { class: 'tface' });
  private readonly answers = h('div', { class: 'tanswers' });
  private readonly more = h('i', { class: 'tmore' }, '▼');
  private l!: Listener;

  constructor(private readonly root: HTMLElement) {
    addEventListener('keydown', (e) => this.key(e), true);
  }

  get open(): boolean {
    return this.el !== null;
  }

  start(lines: readonly Line[], l: Listener, over: () => void): void {
    this.close();
    this.l = l;
    this.talk = new Talk(lines, l);
    if (!this.talk.now) return over();
    this.over = over;
    this.born = performance.now();
    this.el = h('div', { class: 'talk' }, h('div', { class: 'tbox' }, this.face, h('div', { class: 'tmain' }, this.name, this.words, this.answers), this.more, button(t('talk.log'), () => this.showLog(), 'plain tlog')));
    this.el.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      this.tap();
    });
    this.root.append(this.el);
    this.say();
    requestAnimationFrame((n) => this.frame(n));
  }

  close(): void {
    this.el?.remove();
    this.el = null;
    this.talk = null;
  }

  private person(who: string): Character | null {
    return who === 'you' ? this.l.who : who ? cast(who) : null;
  }

  private say(): void {
    const line = this.talk!.now!;
    const p = this.person(line.who);
    const name = line.who === 'you' ? this.l.who.name.split(' ')[0]! : (p?.name ?? '');
    this.full = this.talk!.text;
    // Three dots from yourself only mean: it is your turn
    const mine = line.who === 'you' && this.full === '...';
    this.shown = mine ? this.full.length : 0;
    this.last = 0;
    this.name.textContent = name;
    this.name.style.display = name ? '' : 'none';
    this.words.textContent = '';
    this.words.style.display = mine ? 'none' : '';
    this.answers.replaceChildren();
    this.more.style.visibility = 'hidden';
    this.face.style.display = p ? '' : 'none';
    this.el!.classList.toggle('told', !p);
    if (p) this.show(line.who, p);
    if (!mine) this.log.push({ name, text: this.full });
    if (this.log.length > 60) this.log.shift();
    if (mine) this.ready();
  }

  private show(id: string, p: Character): void {
    const key = id === 'you' ? `you-${p.name}` : id;
    const now = this.faces.get(key);
    if (now) return this.face.replaceChildren(now);
    // Drawn on the spot the first time: it only takes a moment, and an empty frame looks broken
    const c = toCanvas(portrait(p, 64));
    this.faces.set(key, c);
    this.face.replaceChildren(c);
  }
  /** Draws portraits ahead of time, in the background. */
  prepare(ids: readonly string[]): void {
    for (const id of ids) {
      if (this.faces.has(id)) continue;
      void studio.portrait(cast(id), 64, false, () => true).then((p) => p && this.faces.set(id, toCanvas(p)));
    }
  }

  private frame(now: number): void {
    if (!this.el || !this.talk) return;
    if (this.last) this.shown += ((now - this.last) / 1000) * SPEED;
    this.last = now;
    if (this.shown < this.full.length) this.words.textContent = this.full.slice(0, Math.floor(this.shown));
    else if (this.words.textContent !== this.full) {
      this.words.textContent = this.full;
      this.ready();
    }
    requestAnimationFrame((n) => this.frame(n));
  }

  /** The line stands there. Now the answers appear, or the small arrow. */
  private ready(): void {
    const list = this.talk!.choices;
    this.more.style.visibility = list.length ? 'hidden' : 'visible';
    if (this.answers.childElementCount) return;
    this.answers.append(
      ...list.map((c, i) => {
        const need = /^(\w+) (\d+)$/.exec(c.need ?? '');
        const text = c.text.replace('{name}', this.l.who.name.split(' ')[0]!);
        const b = h('button', { class: `tanswer ${c.works ? '' : 'cannot'}`, type: 'button', onclick: () => this.pick(i) }, h('i', {}, String(i + 1)), need ? h('em', {}, `[${need[1]!.toUpperCase()} ${need[2]}]`) : null, h('span', {}, text));
        return b;
      }),
    );
  }

  private pick(i: number): void {
    // A tap meant for the last line should not choose an answer by accident
    if (performance.now() - this.born < 200) return;
    const c = this.talk!.choices[i];
    if (!c?.works) return;
    if (!c.text.startsWith('(')) this.log.push({ name: t('talk.you'), text: c.text.replace('{name}', this.l.who.name.split(' ')[0]!) });
    if (this.talk!.choose(i)) this.say();
    else this.finish();
  }

  private tap(): void {
    if (performance.now() - this.born < 200) return;
    if (this.shown < this.full.length) {
      this.shown = this.full.length;
      return;
    }
    if (this.talk!.choices.length) return;
    if (this.talk!.next()) this.say();
    else this.finish();
  }

  private finish(): void {
    const over = this.over;
    this.close();
    over();
  }

  private showLog(): void {
    const list = h('div', { class: 'tlist scroll' }, ...this.log.map((e) => h('p', {}, e.name ? h('b', {}, `${e.name}: `) : null, e.text)));
    const el = h('div', { class: 'screen shade tlogs' }, h('div', { class: 'panel' }, h('h2', {}, t('talk.logTitle')), list, h('div', { class: 'row' }, button(t('back'), () => el.remove()))));
    this.root.append(el);
    list.scrollTop = 1e6;
  }

  private key(e: KeyboardEvent): void {
    if (!this.el || !this.el.isConnected) return;
    const logs = this.root.querySelector('.tlogs');
    if (e.code === 'Escape' && logs) {
      e.stopPropagation();
      logs.remove();
      return;
    }
    if (e.repeat || logs) return;
    const n = Number(e.code.replace(/^(Digit|Numpad)/, ''));
    if (n >= 1 && n <= 4 && this.answers.childElementCount) {
      e.stopPropagation();
      this.pick(n - 1);
      return;
    }
    if (['Space', 'Enter', 'KeyF', 'KeyE'].includes(e.code)) {
      e.stopPropagation();
      e.preventDefault();
      this.tap();
    }
  }
}
