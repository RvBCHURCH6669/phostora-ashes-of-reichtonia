import { t } from '../core/strings';
import { button, h } from './dom';
import { icon } from './icons';

export interface QuestEntry {
  id: string;
  title: string;
  text: string;
  /** Who asked for it, and the name of the place it leads to. Empty in the story. */
  who: string;
  where: string;
  reward: string;
  done: boolean;
  /** The story itself comes first and has its own sign. */
  main?: boolean;
}

/** The journal: what there is to do on the left, and all about the chosen one on the right. */
export function questPage(list: readonly QuestEntry[], map: () => void): HTMLElement {
  const page = h('div', { class: 'quests' });
  const open = list.filter((q) => !q.done);
  const done = list.filter((q) => q.done);
  let chosen = open[0]?.id ?? '';
  const draw = (): void => {
    const top = page.querySelector('.qlist')?.scrollTop ?? 0;
    const row = (q: QuestEntry): HTMLElement => h('button', { class: `btn qrow ${q.id === chosen ? 'on' : ''} ${q.done ? 'done' : ''}`, type: 'button', 'data-key': `quest-${q.id}`, onclick: () => {
      chosen = q.id;
      draw();
    } }, icon(q.done ? 'tick' : q.main ? 'command' : 'quest'), h('span', {}, h('b', {}, q.title), q.where ? h('small', {}, q.where) : null));
    const q = list.find((x) => x.id === chosen);
    const show = button(t('quests.map'), map, 'crimson');
    show.dataset.key = 'quest-map';
    page.replaceChildren(
      h('div', { class: 'qlist scroll' },
        h('h3', {}, t('quests.open')), ...open.map(row), open.length ? null : h('p', { class: 'cnote' }, t('goals.none')),
        ...(done.length ? [h('h3', {}, t('quests.done', { n: done.length })), ...done.map(row)] : [])),
      h('section', { class: 'qinfo scroll' }, ...(q ? [
        h('h2', {}, q.title),
        h('p', { class: 'qkind' }, t(q.main ? 'quests.main' : 'quests.side')),
        h('p', { class: 'now' }, q.text),
        ...(q.who ? [h('p', {}, h('b', {}, t('quests.who')), q.who)] : []),
        ...(q.where ? [h('p', {}, h('b', {}, t('quests.where')), q.where)] : []),
        ...(q.reward ? [h('p', {}, h('b', {}, t('quests.reward')), q.reward)] : []),
        ...(q.done ? [] : [h('div', { class: 'row' }, show)]),
      ] : [h('p', { class: 'cnote' }, t('quests.pick'))])),
    );
    page.querySelector('.qlist')!.scrollTop = top;
  };
  draw();
  return page;
}
