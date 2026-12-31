import { t } from '../core/strings';
import { settings } from '../core/settings';
import { story } from '../core/storyData';
import { button, h } from './dom';
import { icon } from './icons';
import { logo } from './logo';

/** Black screens, black bars and small hints that the story puts over the picture. */
export class Curtain {
  private readonly dark = h('div', { class: 'dark' }, h('p', {}));
  private readonly top = h('div', { class: 'filmbar top' });
  private readonly bottom = h('div', { class: 'filmbar bottom' });
  private readonly tip = h('div', { class: 'tip', role: 'status' });

  private readonly words = h('p', { class: 'caption', role: 'status' });
  private title: HTMLElement | null = null;
  private readonly skip: HTMLElement;
  private readonly saving = h('div', { class: 'saving', 'aria-label': t('save.auto') }, icon('save'), h('span', {}, t('save.auto')));
  /** The message that something takes too long, while it shows. */
  slow: HTMLElement | null = null;
  /** True while the picture is black. */
  isDark = false;

  constructor(private readonly root: HTMLElement, onSkip: () => void) {
    this.skip = h('button', { class: 'filmskip', type: 'button', onclick: onSkip }, t('story.skip'));
    root.append(this.top, this.bottom, this.tip, this.dark, this.words, this.skip, this.saving);
  }

  black(words: string | null): void {
    if (words !== null) this.dark.querySelector('p')!.textContent = words;
    this.dark.classList.toggle('on', words !== null);
    this.isDark = words !== null;
  }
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
  film(on: boolean): void {
    document.body.classList.toggle('filming', on);
    this.top.classList.toggle('on', on);
    this.bottom.classList.toggle('on', on);
    this.skip.classList.toggle('on', on);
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
      setTimeout(() => {
        el.classList.add('hit');
        hit();
      }, S.rush * 1000),
      setTimeout(() => el.classList.add('leaving'), (S.rush + S.hold) * 1000),
      setTimeout(() => end(), (S.rush + S.hold + S.fade) * 1000),
    ];
    const end = (): void => {
      for (const t of times) clearTimeout(t);
      if (this.title !== el) return;
      el.remove();
      this.title = null;
      over();
    };
    return end;
  }
  clear(): void {
    this.caption(null);
    this.title?.remove();
    this.title = null;
    this.black(null);
    this.film(false);
    this.hint(null);
  }
}
