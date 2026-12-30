import { ACTIONS, keysFor, type Action, type Input } from '../core/input';
import { bindPad, PAD_ACTIONS, padFor, type Pad, type PadButton } from '../core/gamepad';
import { changeSettings, settings } from '../core/settings';
import { t } from '../core/strings';
import { button, h } from './dom';

const nice = (code: string): string => code.replace(/^Key|^Digit/, '').replace(/^Backquote$/, '`').replace(/([a-z])([A-Z])/g, '$1 $2');
/** What a key or a button is called on the device that is in use. */
export function glyph(action: Action, input: Input, pad: Pad): string {
  if (input.device === 'gamepad') {
    const b = padFor(action);
    return b ? pad.label(b) : '';
  }
  return nice(keysFor(action)[0]!);
}
/** The same as a small drawn button. Round for the four on the right, square for all others. */
export function glyphEl(action: Action, input: Input, pad: Pad): HTMLElement {
  const b = input.device === 'gamepad' ? padFor(action) : undefined;
  return h('kbd', { class: b ? `glyph ${pad.kind} ${b}` : 'glyph key' }, glyph(action, input, pad));
}

/** The page where every key and every button can be seen and changed. */
export function controlsPage(input: Input, pad: Pad, bindKey: (a: Action, code: string) => void): HTMLElement {
  const page = h('div', { class: 'controls' });
  let tab: 'pad' | 'keys' = input.device === 'gamepad' || pad.connected ? 'pad' : 'keys';
  const row = (label: string, value: HTMLElement): HTMLElement => h('div', { class: 'key' }, h('span', {}, label), value);

  const keys = (): HTMLElement => {
    const list = h('div', { class: 'keys' }, ...ACTIONS.map((a) => {
      const b = button(keysFor(a).map(nice).join(' / '), () => {
        b.textContent = t('settings.press');
        addEventListener('keydown', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.code !== 'Escape') bindKey(a, e.code);
          draw();
        }, { capture: true, once: true });
      });
      return row(t(`key.${a}`), b);
    }), button(t('settings.keysReset'), () => {
      changeSettings({ keys: {} });
      draw();
    }));
    return h('div', { class: 'scroll' }, h('p', { class: 'cnote' }, t('controls.mouse')), list);
  };

  const slider = (key: 'padDead' | 'padSense', min: number, max: number): HTMLElement => {
    const i = h('input', { type: 'range', min: String(min), max: String(max), step: '0.01', 'aria-label': t(`settings.${key}`) });
    i.value = String(settings[key]);
    i.oninput = () => changeSettings({ [key]: Number(i.value) });
    return h('div', { class: 'setting' }, h('span', {}, t(`settings.${key}`)), i);
  };
  const sticks = (): HTMLElement => {
    const mark = (b: PadButton): HTMLElement => h('kbd', { class: `glyph ${pad.kind} ${b}` }, pad.label(b));
    const does = (b: PadButton): string => {
      const a = PAD_ACTIONS.find((x) => padFor(x) === b);
      return a ? t(`pad.${a}`) : '';
    };
    const at = (b: PadButton, place: string): HTMLElement => h('div', { class: `pmark ${place}` }, mark(b), h('span', {}, does(b)));
    // The controller from the front, with a word beside every button
    const picture = h('div', { class: 'padpic' },
      h('div', { class: 'pcol left' }, at('lt', ''), at('lb', ''), h('div', { class: 'pmark' }, h('kbd', { class: 'glyph round' }, 'L'), h('span', {}, t('pad.move'))), at('ls', ''), h('div', { class: 'pmark' }, h('kbd', { class: 'glyph' }, '✚'), h('span', {}, t('pad.cross'))), at('back', '')),
      h('div', { class: 'pbody', 'aria-hidden': 'true' }, h('i', { class: 'grip l' }), h('i', { class: 'grip r' }), h('i', { class: 'st l' }), h('i', { class: 'st r' }), h('i', { class: 'cross' }), ...(['y', 'x', 'b', 'a'] as const).map((b) => h('i', { class: `f ${b} ${pad.kind}` }, pad.label(b)))),
      h('div', { class: 'pcol right' }, at('rt', ''), at('rb', ''), at('y', ''), at('x', ''), at('b', ''), at('a', ''), h('div', { class: 'pmark' }, h('kbd', { class: 'glyph round' }, 'R'), h('span', {}, t('pad.aim'))), at('rs', ''), at('start', '')),
    );
    const list = h('div', { class: 'keys' }, ...PAD_ACTIONS.map((a) => {
      const b = button(pad.label(padFor(a)!), () => {
        b.textContent = t('controls.press');
        // The press that chose this line must be over before the next one counts
        setTimeout(() => pad.catch((x) => {
          bindPad(a, x);
          draw();
          page.querySelector<HTMLElement>(`[data-pad="${a}"]`)?.focus();
        }), 150);
      });
      b.dataset.pad = a;
      return row(t(`pad.${a}`), b);
    }), button(t('controls.reset'), () => {
      changeSettings({ pad: {}, padDead: 0.18, padSense: 1 });
      draw();
    }));
    const rumble = h('div', { class: 'choices' });
    const paint = (): void => rumble.replaceChildren(...[true, false].map((v) => button(t(v ? 'opt.on' : 'opt.off'), () => {
      changeSettings({ rumble: v });
      paint();
      if (v) pad.rumble(0.8, 250);
    }, settings.rumble === v ? 'on' : '')));
    paint();
    return h('div', { class: 'scroll' }, h('p', { class: 'cnote' }, t(pad.connected ? 'controls.found' : 'controls.none', { kind: t(`controls.${pad.kind}`) })), picture, slider('padDead', 0.05, 0.45), slider('padSense', 0.5, 2), h('div', { class: 'setting' }, h('span', {}, t('settings.rumble')), rumble), h('h3', {}, t('controls.change')), list);
  };

  const draw = (): void => {
    page.replaceChildren(
      h('div', { class: 'stabs', role: 'tablist' }, ...(['pad', 'keys'] as const).map((id) => h('button', { class: `btn stab ${id === tab ? 'on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(id === tab), onclick: () => {
        tab = id;
        draw();
      } }, t(`controls.${id}`)))),
      tab === 'pad' ? sticks() : keys(),
    );
  };
  draw();
  pad.onChange(() => page.isConnected && draw());
  return page;
}
