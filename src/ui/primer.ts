import type { Input, Action } from '../core/input';
import type { Pad } from '../core/gamepad';
import { t } from '../core/strings';
import { glyph, glyphEl } from './controls';
import { button, h } from './dom';
import { icon } from './icons';

/** What a beginner has to know, in the order they will need it. The sign is what stands on the touch button. */
const LINES: readonly (readonly [string, Action | 'move', string])[] = [
  ['primer.move', 'move', ''],
  ['primer.attack1', 'attack1', 'attack'],
  ['primer.attack2', 'attack2', 'heavy'],
  ['primer.dodge', 'dodge', 'dodge'],
  ['primer.interact', 'interact', 'interact'],
  ['primer.potion', 'potion', 'potion'],
  ['primer.pause', 'pause', 'menu'],
];

/** The card of the first minutes: every button that matters, as it is called on whatever the player holds right now. */
export function primer(input: Input, pad: Pad, close: () => void): HTMLElement {
  const rows = h('div', { class: 'primerrows' });
  const draw = (): void => {
    rows.replaceChildren(...LINES.map(([words, action, sign]) => {
      const key = action !== 'move' ? (input.device === 'touch' ? icon(sign) : input.device === 'gamepad' ? glyphEl(action, input, pad) : h('kbd', { class: 'glyph key' }, glyph(action, input, pad)))
        : input.device === 'gamepad' ? h('kbd', { class: 'glyph round' }, 'L') : h('kbd', { class: 'glyph key' }, input.device === 'touch' ? '◄►' : 'W A S D');
      return h('div', { class: 'primerrow' }, h('i', {}, key), h('span', {}, t(words === 'primer.move' ? `primer.move.${input.device}` : words)));
    }));
  };
  draw();
  const el = h('div', { class: 'screen shade cover notice primer' }, h('div', { class: 'panel' }, h('h2', {}, t('primer.title')), rows, h('p', { class: 'dimmed' }, t('primer.note')), h('div', { class: 'row' }, button(t('primer.close'), close, 'crimson'))));
  // Whoever picks up the controller while reading sees the other signs
  input.onDevice(() => el.isConnected && draw());
  pad.onChange(() => el.isConnected && draw());
  return el;
}
