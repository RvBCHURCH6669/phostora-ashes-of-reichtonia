import { talents } from '../core/data';
import { t } from '../core/strings';
import type { Hero } from '../entities/hero';
import { h } from './dom';
import { icon } from './icons';

/** Three branches side by side. Every level gives one point, and at the highest level everything is learned. */
export function talentPage(hero: Hero, again: () => void): HTMLElement {
  const T = hero.talents;
  const why = { full: 'talents.full', needs: 'talents.needs', points: 'talents.points' } as const;
  return h('div', { class: 'talents' },
    h('p', { class: 'tleft' }, h('b', {}, String(T.left)), ` ${t(T.left === 1 ? 'talents.left1' : 'talents.left')}`, h('small', {}, t('talents.note'))),
    h('div', { class: 'tcols scroll' }, ...talents.map((b) => {
      const col = h('section', { class: 'tbranch' },
        h('h3', {}, icon(b.icon), b.name, h('small', {}, `${T.inBranch(b.id)}/${b.talents.reduce((n, x) => n + x.ranks, 0)}`)),
        ...b.talents.map((x) => {
          const rank = T.rank(x.id);
          const no = T.why(x.id);
          const n = Object.values(x.gives)[0]! * Math.max(1, Math.min(x.ranks, rank + (no === 'full' ? 0 : 1)));
          const el = h('button', { class: `btn talent ${no === 'full' ? 'full' : no === 'needs' ? 'shut' : no ? '' : 'can'}`, type: 'button', 'aria-disabled': String(!!no), 'data-key': `talent-${x.id}`, onclick: () => { if (T.learn(x.id)) again(); } },
            h('b', {}, x.name),
            h('span', { class: 'pips' }, ...Array.from({ length: x.ranks }, (_, i) => h('i', { class: i < rank ? 'on' : '' }))),
            h('span', { class: 'what' }, x.text.replace('{n}', String(n))),
            no && no !== 'points' ? h('small', {}, t(why[no], { n: x.needs })) : null,
          );
          return el;
        }),
      );
      col.style.setProperty('--b', b.colour);
      return col;
    })),
  );
}
