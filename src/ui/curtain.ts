import films from '../../data/films.json';
import { t } from '../core/strings';
import type { Later } from '../core/later';
import { DEV } from '../core/mode';
import { settings } from '../core/settings';
import { story } from '../core/storyData';
import { button, h } from './dom';
import { lanternSign } from './lantern';
import { logo } from './logo';

/** Black screens, black bars and small hints that the story puts over the picture. */
export class Curtain {
  private readonly dark = h('div', { class: 'dark' }, h('p', {}));
  private readonly top = h('div', { class: 'filmbar top' });
  private readonly bottom = h('div', { class: 'filmbar bottom' });
  private readonly tip = h('div', { class: 'tip', role: 'status' });

  private readonly words = h('p', { class: 'caption', role: 'status' });
  private title: HTMLElement | null = null;
  /** Only with `?debug`, for whoever tests the game. Players see every film to its end. */
  private readonly skip: HTMLElement | null = DEV ? h('button', { class: 'filmskip', type: 'button' }) : null;
  private readonly saving = h('div', { class: 'saving', 'aria-label': t('save.auto') }, lanternSign(), h('span', {}, t('save.auto')));
  /** The message that something takes too long, while it shows. */
  slow: HTMLElement | null = null;
  /** True while the picture is black. */
  isDark = false;

  /** A finger or the mouse is on Skip. */
  private finger = false;
  /** How long it has been held, and whether this hold has already done its work. */
  private held = 0;
  private spent = false;
  private readonly hold = h('span', {}, t('story.hold.touch'));

  constructor(private readonly root: HTMLElement, private readonly onSkip: () => void, private readonly later: Later) {
    root.append(this.eyelid, this.top, this.bottom, this.tip, this.dark, this.words, this.saving);
    const { skip } = this;
    if (!skip) return;
    skip.append(this.hold, h('i', {}));
    const off = (): void => void (this.finger = false);
    skip.addEventListener('pointerdown', (e) => {
      this.finger = true;
      // A finger that slips a little is still on the button
      if (e.isTrusted) skip.setPointerCapture(e.pointerId);
    });
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) skip.addEventListener(e, off);
    skip.addEventListener('contextmenu', (e) => e.preventDefault());
    this.words.after(skip);
  }

  black(words: string | null): void {
    if (words !== null) this.dark.querySelector('p')!.textContent = words;
    this.dark.classList.toggle('on', words !== null);
    this.isDark = words !== null;
  }
  /** A dark moment on the way through a door: a third of a second there, and as long back. */
  blink(on: boolean): void {
    this.eyelid.classList.toggle('on', on);
  }
  private readonly eyelid = h('div', { class: 'eyelid' });
  /** The small sign that something was saved. It shows over everything, also over black. */
  saved(): void {
    this.saving.classList.remove('on');
    void this.saving.offsetWidth;
    this.saving.classList.add('on');
  }
  /** The next part does not come. Or, with null, it came after all. */
  late(retry: (() => void) | null): void {
    this.slow?.remove();
    this.slow = null;
    if (!retry) return;
    const again = button(t('slow.retry'), retry, 'crimson');
    this.slow = h('div', { class: 'screen slow', role: 'alert' }, h('div', { class: 'panel' }, h('h2', {}, t('slow.title')), h('p', {}, t('slow.note')), h('div', { class: 'row' }, again)));
    this.root.append(this.slow);
    again.focus();
  }
  /** Black at once, without a fade. */
  shut(): void {
    this.dark.querySelector('p')!.textContent = '';
    this.dark.style.transition = 'none';
    this.dark.classList.add('on');
    this.isDark = true;
    void this.dark.offsetWidth;
    this.dark.style.transition = '';
  }
  /** The hidden fast-forward for testing. It has to be held for a moment. `also` is a key or a button that is down. */
  holding(dt: number, also: boolean, words: string): void {
    if (!this.skip) return;
    const on = this.skip.classList.contains('on') && !this.isDark && (this.finger || also);
    if (!on) this.spent = false;
    if (on && !this.spent) this.held += dt;
    else this.held = Math.max(0, this.held - dt * 3);
    if (this.hold.textContent !== words) this.hold.textContent = words;
    this.skip.style.setProperty('--held', String(Math.min(1, this.held / films.hold)));
    if (this.held < films.hold) return;
    this.held = 0;
    this.spent = true;
    this.onSkip();
  }
  film(on: boolean): void {
    document.body.classList.toggle('filming', on);
    if (!on) this.finger = false;
    this.top.classList.toggle('on', on);
    this.bottom.classList.toggle('on', on);
    this.skip?.classList.toggle('on', on);
  }
  get hinting(): boolean {
    return this.tip.classList.contains('on');
  }
  hint(text: string | null): void {
    // The words stay while the box fades away
    if (text) this.tip.textContent = text;
    this.tip.classList.toggle('on', !!text);
  }
  /** One or two lines under the picture, for people the camera does not show. */
  caption(text: string | null): void {
    if (text) this.words.textContent = text;
    this.words.classList.toggle('on', !!text);
  }
  /** The title rushes out of the dark and strikes. `hit` runs at the moment it lands. */
  slam(hit: () => void, over: () => void): () => void {
    const S = story.slam;
    const el = h('div', { class: `slam${settings.shake ? ' shakes' : ''}` }, h('i', {}), h('i', { class: 'ring' }), logo());
    el.style.setProperty('--rush', `${S.rush}s`);
    el.style.setProperty('--fade', `${S.fade}s`);
    this.title?.remove();
    this.title = el;
    this.dark.after(el);
    const times = [
      this.later.in(S.rush, () => {
        el.classList.add('hit');
        hit();
      }),
      this.later.in(S.rush + S.hold, () => el.classList.add('leaving')),
      this.later.in(S.rush + S.hold + S.fade, () => end()),
    ];
    const end = (): void => {
      for (const stop of times) stop();
      if (this.title !== el) return;
      el.remove();
      this.title = null;
      over();
    };
    return end;
  }
  clear(): void {
    this.blink(false);
    this.caption(null);
    this.title?.remove();
    this.title = null;
    this.black(null);
    this.film(false);
    this.hint(null);
  }
}
