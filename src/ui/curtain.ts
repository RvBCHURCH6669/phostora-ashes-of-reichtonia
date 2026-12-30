import { t } from '../core/strings';
import { h } from './dom';

/** Black screens, black bars and small hints that the story puts over the picture. */
export class Curtain {
  private readonly dark = h('div', { class: 'dark' }, h('p', {}));
  private readonly top = h('div', { class: 'filmbar top' });
  private readonly bottom = h('div', { class: 'filmbar bottom' });
  private readonly tip = h('div', { class: 'tip', role: 'status' });

  private readonly skip: HTMLElement;

  constructor(root: HTMLElement, onSkip: () => void) {
    this.skip = h('button', { class: 'filmskip', type: 'button', onclick: onSkip }, t('story.skip'));
    root.append(this.top, this.bottom, this.tip, this.dark, this.skip);
  }

  black(words: string | null): void {
    if (words !== null) this.dark.querySelector('p')!.textContent = words;
    this.dark.classList.toggle('on', words !== null);
  }
  /** Black at once, without a fade. */
  shut(): void {
    this.dark.querySelector('p')!.textContent = '';
    this.dark.style.transition = 'none';
    this.dark.classList.add('on');
    void this.dark.offsetWidth;
    this.dark.style.transition = '';
  }
  film(on: boolean): void {
    document.body.classList.toggle('filming', on);
    this.top.classList.toggle('on', on);
    this.bottom.classList.toggle('on', on);
    this.skip.classList.toggle('on', on);
  }
  hint(text: string | null): void {
    // The words stay while the box fades away
    if (text) this.tip.textContent = text;
    this.tip.classList.toggle('on', !!text);
  }
  clear(): void {
    this.black(null);
    this.film(false);
    this.hint(null);
  }
}
