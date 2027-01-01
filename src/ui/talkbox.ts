import { portrait } from '../art/hero';
import { studio } from '../art/studio';
import { cast } from '../core/cast';
import type { Character, Mood } from '../core/character';
import { t } from '../core/strings';
import { Talk, type Line, type Listener } from '../story/talk';
import { toCanvas } from './creatorPreview';
import { button, h } from './dom';

/** Letters per second. A tap shows the rest at once. */
const SPEED = 55;
/** How far a tear has run in each picture. */
const TEAR = [0, 0.04, 0.1, 0.2, 0.34, 0.5, 0.68, 0.86, 1, 1, 1, 1];

/** The box at the bottom of the screen where people speak: a portrait, a name, the words, and up to four answers. */
export class TalkBox {
  private el: HTMLElement | null = null;
  private talk: Talk | null = null;
  private over: (chose: boolean) => void = () => undefined;
  /** Has the player given an answer in this talk? */
  private chose = false;
  private shown = 0;
  private full = '';
  private last = 0;
  private born = 0;
  private readonly faces = new Map<string, HTMLCanvasElement[]>();
  /** The pictures of the face that is on show. A crying one has several. */
  private showing: HTMLCanvasElement[] = [];
  private turned = -1;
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
  /** The pause menu lies over it: no word goes on, and no key reaches it. */
  held = false;
  /** For the controller. */
  get box(): HTMLElement | null {
    return this.el;
  }
  get logOpen(): boolean {
    return !!this.root.querySelector('.tlogs');
  }
  advance(): void {
    this.tap();
  }
  openLog(): void {
    if (this.el) this.showLog();
  }
  closeLog(): void {
    this.root.querySelector('.tlogs')?.remove();
  }
  /** Runs when the answers appear, so a controller can mark the first one. */
  onReady: () => void = () => undefined;

  /** In a film the lines follow each other by themselves, slowly enough to be read. A tap still hurries them. */
  auto = false;
  private stood = 0;
  /** A letter appears: how high this person speaks, from 0 to 1. */
  onLetter: (voice: number) => void = () => undefined;
  private ticked = 0;
  private voice = 0.5;
  /** `over` is told whether the player gave an answer. */
  start(lines: readonly Line[], l: Listener, over: (chose: boolean) => void, auto = false): void {
    this.close();
    this.auto = auto;
    this.l = l;
    this.chose = false;
    this.talk = new Talk(lines, l);
    if (!this.talk.now) return over(false);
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
    const name = line.name ? line.name : line.who === 'you' ? this.l.who.name.split(' ')[0]! : (p?.name ?? '');
    this.full = this.talk!.text;
    // Three dots from yourself only mean: it is your turn
    const mine = line.who === 'you' && this.full === '...';
    this.shown = mine ? this.full.length : 0;
    this.last = 0;
    this.stood = this.ticked = 0;
    this.voice = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7) / 97;
    this.name.textContent = name;
    this.name.style.display = name ? '' : 'none';
    this.words.textContent = '';
    this.words.style.display = mine ? 'none' : '';
    this.answers.replaceChildren();
    this.more.style.visibility = 'hidden';
    this.face.style.display = p ? '' : 'none';
    this.el!.classList.toggle('told', !p);
    if (p) this.show(line.who, p, line.mood ?? 'calm');
    if (!mine) this.log.push({ name, text: this.full });
    if (this.log.length > 60) this.log.shift();
    if (mine) this.ready();
  }

  /** A tear needs a few pictures: it gathers, runs, and is gone for a moment. */
  private static looks(p: Character, mood: Mood): Character[] {
    return mood === 'tears' ? TEAR.map((tear) => ({ ...p, mood, tear })) : [{ ...p, mood }];
  }
  private show(id: string, p: Character, mood: Mood): void {
    const key = `${id === 'you' ? `you-${p.name}` : id}:${mood}`;
    // Drawn on the spot the first time: it only takes a moment, and an empty frame looks broken
    const list = this.faces.get(key) ?? TalkBox.looks(p, mood).map((q) => toCanvas(portrait(q, 64)));
    this.faces.set(key, list);
    this.showing = list;
    this.turned = -1;
    this.face.replaceChildren(list[0]!);
    this.face.dataset.mood = mood;
  }
  /** Draws portraits ahead of time, in the background: every face these people make anywhere in the story. */
  prepare(ids: readonly string[], lines: Record<string, Line[]>): void {
    const want = new Map<string, [string, Mood]>();
    const look = (list: readonly Line[]): void => {
      for (const l of list) {
        if (ids.includes(l.who)) want.set(`${l.who}:${l.mood ?? 'calm'}`, [l.who, l.mood ?? 'calm']);
        for (const c of l.choices ?? []) look(c.then ?? []);
      }
    };
    for (const list of Object.values(lines)) look(list);
    for (const [key, [id, mood]] of want) {
      if (this.faces.has(key)) continue;
      void Promise.all(TalkBox.looks(cast(id), mood).map((q) => studio.portrait(q, 64, false, () => true))).then((all) => {
        if (!this.faces.has(key) && all.every(Boolean)) this.faces.set(key, all.map((x) => toCanvas(x!)));
      });
    }
  }

  private frame(now: number): void {
    if (!this.el || !this.talk) return;
    const dt = this.last && !this.held ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.shown += dt * SPEED;
    if (this.auto && this.words.textContent === this.full && !this.talk.choices.length && !this.logOpen) {
      // Time to read it, and a breath after that
      if ((this.stood += dt) > 1.2 + this.full.split(' ').length * 0.21) this.tap();
      if (!this.el || !this.talk) return;
    }
    this.last = now;
    if (this.showing.length > 1) {
      const n = Math.floor(now / 170) % this.showing.length;
      if (n !== this.turned) this.face.replaceChildren(this.showing[(this.turned = n)]!);
    }
    if (this.shown < this.full.length) {
      const n = Math.floor(this.shown);
      this.words.textContent = this.full.slice(0, n);
      // Every third letter is heard
      if (!this.held && n >= this.ticked + 3) {
        this.ticked = n;
        if (/[\p{L}]/u.test(this.full[n - 1] ?? '') && this.name.textContent) this.onLetter(this.voice);
      }
    }
    else if (this.words.textContent !== this.full) {
      this.words.textContent = this.full;
      this.ready();
    }
    requestAnimationFrame((n) => this.frame(n));
  }

  /** The line stands there. Now the answers appear, or the small arrow. */
  private ready(): void {
    const list = this.talk!.choices;
    this.more.style.visibility = list.length || this.auto ? 'hidden' : 'visible';
    if (this.answers.childElementCount) return;
    this.answers.append(
      ...list.map((c, i) => {
        const need = /^(\w+) (\d+)$/.exec(c.need ?? '');
        const text = c.text.replace('{name}', this.l.who.name.split(' ')[0]!);
        const b = h('button', { class: `tanswer ${c.works ? '' : 'cannot'}`, type: 'button', onclick: () => this.pick(i) }, h('i', {}, String(i + 1)), need ? h('em', {}, `[${need[1]!.toUpperCase()} ${need[2]}]`) : null, h('span', {}, text));
        return b;
      }),
    );
    this.onReady();
  }

  private pick(i: number): void {
    // A tap meant for the last line should not choose an answer by accident
    if (performance.now() - this.born < 200) return;
    const c = this.talk!.choices[i];
    if (!c?.works) return;
    this.chose = true;
    if (!c.text.startsWith('(')) this.log.push({ name: t('talk.you'), text: c.text.replace('{name}', this.l.who.name.split(' ')[0]!) });
    if (this.talk!.choose(i)) this.say();
    else this.finish();
  }

  private tap(): void {
    if (this.held) return;
    if (performance.now() - this.born < 200) return;
    if (this.shown < this.full.length) {
      this.shown = this.full.length;
      return;
    }
    if (this.talk!.choices.length) return;
    if (this.talk!.next()) this.say();
    else this.finish();
  }

  /** Skip: on to the next question, or to the end. What was passed over is still in the log. */
  hurry(): void {
    while (this.talk && !this.talk.choices.length) {
      if (!this.talk.next()) return this.finish();
      this.say();
    }
    this.shown = this.full.length;
  }
  private finish(): void {
    const { over, chose } = this;
    this.close();
    over(chose);
  }

  private showLog(): void {
    const list = h('div', { class: 'tlist scroll' }, ...this.log.map((e) => h('p', {}, e.name ? h('b', {}, `${e.name}: `) : null, e.text)));
    const el = h('div', { class: 'screen shade tlogs' }, h('div', { class: 'panel' }, h('h2', {}, t('talk.logTitle')), list, h('div', { class: 'row' }, button(t('back'), () => el.remove()))));
    this.root.append(el);
    list.scrollTop = 1e6;
  }

  private key(e: KeyboardEvent): void {
    if (!this.el || !this.el.isConnected || this.held) return;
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
