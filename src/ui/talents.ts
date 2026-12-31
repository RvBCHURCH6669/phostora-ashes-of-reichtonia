import { classChoices, type TalentData } from '../core/data';
import { t } from '../core/strings';
import type { World } from '../combat/world';
import { talentText } from '../entities/talents';
import { button, h } from './dom';
import { steers, type Steer } from './focusRows';
import { icon } from './icons';

export interface TalentHost {
  world: World;
  say(text: string): void;
  sound(id: 'learn' | 'forget' | 'no' | 'coin'): void;
}

/** The talent tree of the hero's class: three branches side by side, five tiers down, and beside them what the marked talent does. */
export function talentPage(host: TalentHost): HTMLElement {
  const { hero } = host.world;
  const T = hero.talents;
  const page = h('div', { class: 'talents' });
  const info = h('aside', { class: 'tinfo', 'aria-live': 'polite' });
  let marked = T.tree[0]?.talents.find((x) => !T.why(x.id))?.id ?? T.tree[0]?.talents[0]?.id ?? '';
  /** On a touch screen the first touch only shows a talent, the second one takes it. */
  let armed = '';

  const find = (id: string): TalentData | undefined => T.tree.flatMap((b) => b.talents).find((x) => x.id === id);
  const node = (id: string): HTMLElement | null => page.querySelector(`[data-key="talent-${id}"]`);
  const state = (id: string): string => {
    const no = T.why(id);
    return `${T.rank(id) ? 'got' : ''} ${no === 'full' ? 'full' : no === 'needs' || no === 'from' ? 'shut' : no ? 'poor' : 'can'}`;
  };

  const learn = (id: string): void => {
    if (!T.learn(id)) return host.sound('no');
    host.sound('learn');
    armed = '';
    draw();
    const el = node(id);
    el?.classList.add('fresh');
    el?.focus({ preventScroll: true });
  };
  const mark = (id: string): void => {
    marked = id;
    for (const el of page.querySelectorAll('.tnode')) el.classList.toggle('marked', el.getAttribute('data-key') === `talent-${id}`);
    describe();
  };

  const describe = (): void => {
    const raw = find(marked);
    if (!raw) return info.replaceChildren();
    const x = T.shape(raw);
    const rank = T.rank(x.id);
    const no = T.why(x.id);
    const branch = T.tree.find((b) => b.talents.some((y) => y.id === x.id))!;
    const why = no === 'full' ? t('talents.full') : no === 'from' ? t('talents.from', { what: x.from.map((f) => T.shape(find(f)!).name).join(t('talents.or')) }) : no === 'needs' ? t('talents.needs', { n: x.needs, k: T.inBranch(branch.id) }) : no === 'points' ? t('talents.points') : '';
    const take = button(t('talents.learn'), () => learn(x.id), no ? '' : 'crimson');
    take.dataset.key = 'talent-learn';
    take.dataset.quiet = '1';
    take.toggleAttribute('disabled', !!no);
    info.style.setProperty('--b', branch.colour);
    info.replaceChildren(
      h('div', { class: 'thead' }, icon(x.icon), h('div', {}, h('b', {}, x.name), h('small', {}, `${branch.name}${x.capstone ? ` · ${t('talents.capstone')}` : ''}`))),
      h('div', { class: 'pips' }, ...Array.from({ length: x.ranks }, (_, i) => h('i', { class: i < rank ? 'on' : '' })), h('span', {}, `${rank}/${x.ranks}`)),
      ...(rank ? [h('p', { class: 'now' }, h('small', {}, t('talents.now')), talentText(x, rank))] : []),
      ...(rank < x.ranks ? [h('p', {}, h('small', {}, t(rank ? 'talents.next' : 'talents.first')), talentText(x, rank + 1))] : []),
      why ? h('p', { class: no === 'full' ? 'good' : 'bad' }, why) : h('p', { class: 'good' }, t('talents.ready')),
      take,
    );
  };

  /** Fighting style, bloodline or animal: the choice from the beginning, and the way to another one. */
  const path = (): HTMLElement | null => {
    const C = classChoices[hero.who.job];
    if (!C) return null;
    const now = C.options.find((o) => o.id === hero.who.path) ?? C.options[0]!;
    return h('button', { class: 'btn tpath', type: 'button', 'data-key': 'talent-path', onclick: () => choosePath() }, icon(pathIcon(hero.who.job, now.id)), h('span', {}, h('small', {}, t(`talents.path.${hero.who.job}`)), now.name));
  };
  const choosePath = (): void => {
    const C = classChoices[hero.who.job]!;
    const { price } = T;
    const close = (): void => {
      cover.remove();
      page.querySelector<HTMLElement>('[data-key="talent-path"]')?.focus();
    };
    const cover = h('div', { class: 'screen shade cover' }, h('div', { class: 'panel tchoose' }, h('h2', {}, C.title), h('p', {}, t('talents.path.cost', { n: price })), ...C.options.map((o) => {
      const own = o.id === hero.who.path;
      const b = h('button', { class: `btn tpathrow ${own ? 'on' : ''}`, type: 'button', 'data-key': `path-${o.id}`, 'aria-disabled': String(!own && hero.coins < price), onclick: () => {
        if (own) return close();
        if (hero.coins < price) return host.say(t('talents.poor', { n: price }));
        hero.coins -= price;
        hero.repath(host.world, o.id);
        host.sound('learn');
        close();
        draw();
      } }, icon(pathIcon(hero.who.job, o.id)), h('span', {}, h('b', {}, o.name), h('small', {}, o.text)));
      return b;
    }), h('div', { class: 'row' }, button(t('back'), close))));
    (page.closest('.screen') ?? page).append(cover);
    cover.querySelector<HTMLElement>('.on')?.focus();
  };

  const forget = (): void => {
    const { price } = T;
    const close = (): void => {
      cover.remove();
      page.querySelector<HTMLElement>('[data-key="talent-forget"]')?.focus();
    };
    const go = button(t('talents.forgetGo', { n: price }), () => {
      if (!T.respec()) return host.sound('no');
      host.sound('forget');
      close();
      draw();
      node(marked)?.focus({ preventScroll: true });
    }, 'crimson');
    go.dataset.key = 'forget-yes';
    go.dataset.quiet = '1';
    const cover = h('div', { class: 'screen shade cover' }, h('div', { class: 'panel tchoose' }, h('h2', {}, t('talents.forget')), h('p', {}, t('talents.forgetText', { n: T.spent, price, have: hero.coins })), h('div', { class: 'row' }, button(t('back'), close), go)));
    (page.closest('.screen') ?? page).append(cover);
    go.focus();
  };

  const draw = (): void => {
    const top = page.querySelector('.tcols')?.scrollTop ?? 0;
    const cols = T.tree.map((b) => {
      const deep = Math.max(...b.talents.map((x) => x.tier));
      const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      lines.setAttribute('class', 'tlines');
      lines.setAttribute('viewBox', `0 0 100 ${(deep + 1) * 100}`);
      lines.setAttribute('preserveAspectRatio', 'none');
      const place = (x: TalentData): [number, number] => [[25, 50, 75][x.side]!, x.tier * 100 + 38];
      for (const x of b.talents) for (const f of x.from) {
        const [x0, y0] = place(b.talents.find((y) => y.id === f)!);
        const [x1, y1] = place(x);
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', `M${x0} ${y0}L${x0} ${(y0 + y1) / 2}L${x1} ${(y0 + y1) / 2}L${x1} ${y1}`);
        p.setAttribute('class', T.rank(f) > 0 && T.rank(x.id) > 0 ? 'lit' : T.rank(f) > 0 ? 'open' : '');
        p.setAttribute('vector-effect', 'non-scaling-stroke');
        lines.append(p);
      }
      const tiers = h('div', { class: 'ttiers' });
      tiers.append(lines);
      for (const raw of b.talents) {
        const x = T.shape(raw);
        const rank = T.rank(x.id);
        const el = h('button', { class: `tnode ${state(x.id)} ${x.capstone ? 'cap' : ''} ${x.id === marked ? 'marked' : ''}`, type: 'button', 'data-key': `talent-${x.id}`, 'data-quiet': '1', 'aria-label': `${x.name}, ${rank}/${x.ranks}`, 'aria-disabled': String(!!T.why(x.id)) },
          h('span', { class: 'tpic' }, icon(x.icon)), h('b', { class: 'trank' }, `${rank}/${x.ranks}`), h('span', { class: 'tname' }, x.name));
        el.style.gridRow = String(x.tier + 1);
        el.style.gridColumn = ['1 / 3', '2 / 4', '3 / 5'][x.side]!;
        el.addEventListener('focus', () => mark(x.id));
        el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && mark(x.id));
        el.addEventListener('click', (e) => {
          // A finger looks first and takes with the second touch
          const finger = (e as PointerEvent).pointerType === 'touch';
          mark(x.id);
          if (finger && armed !== x.id) {
            armed = x.id;
            return;
          }
          learn(x.id);
        });
        tiers.append(el);
      }
      const col = h('section', { class: 'tbranch' }, h('h3', {}, icon(b.icon), h('span', {}, b.name), h('small', {}, `${T.inBranch(b.id)}/${b.talents.reduce((n, x) => n + x.ranks, 0)}`)), tiers);
      col.style.setProperty('--b', b.colour);
      return col;
    });
    const back = h('button', { class: 'btn', type: 'button', 'data-key': 'talent-forget', 'aria-disabled': String(!T.spent || hero.coins < T.price), onclick: () => (!T.spent ? host.say(t('talents.nothing')) : hero.coins < T.price ? host.say(t('talents.poor', { n: T.price })) : forget()) }, t('talents.forget'), h('small', {}, icon('coin'), String(T.price)));
    page.replaceChildren(
      h('div', { class: 'tbar' }, h('div', { class: `tleft ${T.left ? 'some' : ''}` }, h('b', {}, String(T.left)), h('span', {}, t(T.left === 1 ? 'talents.left1' : 'talents.left'))), h('p', {}, t('talents.note')), path(), back),
      h('div', { class: 'tcols scroll' }, ...cols),
      info,
    );
    page.querySelector('.tcols')!.scrollTop = top;
    describe();
  };
  draw();
  steers.set(page, new TreeSteer(page));
  return page;
}

const pathIcon = (job: string, id: string): string => ({ shield: 'block', two: 'heavy', dual: 'attack', wolf: 'wolf', hawk: 'hawk', draconic: 'spell_fire', wild: 'dice', storm: 'spell_lightning', divine: 'healing_word', shadow: 'vanish' })[id] ?? (job === 'ranger' ? 'wolf' : 'talents');

/** The tree, tier by tier: left and right stay in a tier, through all three branches; up and down follow the branch. */
class TreeSteer implements Steer {
  constructor(private readonly page: HTMLElement) {}
  private nodes(): { el: HTMLElement; x: number; y: number; tier: number }[] {
    return [...this.page.querySelectorAll<HTMLElement>('.tnode')].map((el) => {
      const r = el.getBoundingClientRect();
      return { el, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, tier: Number(el.style.gridRowStart) };
    });
  }
  private bar(): HTMLElement[] {
    return [...this.page.querySelectorAll<HTMLElement>('.tbar button')];
  }
  private go(el: HTMLElement | undefined): boolean {
    if (!el) return false;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }
  /** Returns false when the highlight should leave the tree upward. */
  move(dx: number, dy: number): boolean {
    const now = document.activeElement as HTMLElement | null;
    const all = this.nodes();
    const bar = this.bar();
    const at = now ? bar.indexOf(now) : -1;
    if (at >= 0) {
      if (dx) return this.go(bar[at + dx]) || true;
      if (dy < 0) return false;
      const x = now!.getBoundingClientRect().left;
      return this.go(all.filter((n) => n.tier === 1).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]?.el);
    }
    const here = all.find((n) => n.el === now);
    if (!here) return now?.dataset.key === 'talent-learn' && dx < 0 ? (this.settle(), true) : (this.settle(), true);
    if (dx) {
      const row = all.filter((n) => n.tier === here.tier).sort((a, b) => a.x - b.x);
      return this.go(row[row.indexOf(here) + dx]?.el) || true;
    }
    const next = all.filter((n) => n.tier === here.tier + dy).sort((a, b) => Math.abs(a.x - here.x) - Math.abs(b.x - here.x))[0];
    if (next) return this.go(next.el);
    return dy > 0 || this.go(bar[0]);
  }
  settle(): void {
    this.go(this.page.querySelector<HTMLElement>('.tnode.marked') ?? this.page.querySelector<HTMLElement>('.tnode.can') ?? this.page.querySelector<HTMLElement>('.tnode') ?? undefined);
  }
}
