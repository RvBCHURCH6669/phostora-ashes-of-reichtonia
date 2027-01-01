import { t } from '../core/strings';
import { h } from './dom';

const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

/**
 * Letters and digits on the screen, for fingers and for a controller. A real keyboard works as well: as long as the
 * element is on the page, its keys go here and nowhere else, so that an M in a word does not open the map.
 */
export function keyboard(o: { type(letter: string): void; erase(): void; done(): void; label: string }): HTMLElement {
  const key = (text: string, label: string, cls: string, act: () => void): HTMLElement => h('button', { class: `btn kkey ${cls}`, type: 'button', 'aria-label': label, onclick: act }, text);
  const el = h('div', { class: 'keyboard' }, ...ROWS.map((r, i) => h('div', { class: 'krow' },
    ...[...r].map((c) => key(c, c, '', () => o.type(c))),
    i === 2 ? key('⌫', t('admin.erase'), '', o.erase) : null,
    i === 3 ? key(o.label, o.label, 'wide crimson', o.done) : null)));
  const stop = new AbortController();
  addEventListener('keydown', (e) => {
    if (!el.isConnected) return stop.abort();
    if (el.getClientRects().length === 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const letter = /^(?:Key([A-Z])|(?:Digit|Numpad)(\d))$/.exec(e.code);
    const own = letter ? () => o.type(letter[1] ?? letter[2]!) : e.code === 'Backspace' ? o.erase : e.code === 'Space' && /\S/.test(o.label) ? () => o.type(' ') : null;
    // Enter on a key that has the highlight presses that key, as everywhere else
    const enter = e.code === 'Enter' && !(document.activeElement?.closest('.keyboard') && document.body.classList.contains('usingpad'));
    if (!own && !enter) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (own) own();
    else if (!e.repeat) o.done();
  }, { capture: true, signal: stop.signal });
  return el;
}
