import { hanging, type FlagKind } from '../art/flags';
import { portrait } from '../art/hero';
import { gearPicture } from '../art/loot';
import { cast } from '../core/cast';
import { dressed } from '../core/character';
import { gear, need, type GearData } from '../core/data';
import { STATS } from '../core/data';
import { numbersOf, SIDES, type Family } from '../core/sides';
import { t } from '../core/strings';
import type { Hero } from '../entities/hero';
import { gearLines } from './bag';
import { button, h, moveFocus } from './dom';
import { pictureCanvas } from './hud';
import { icon } from './icons';

const banner = (kind: string): HTMLElement => {
  const c = pictureCanvas(hanging(0.1, kind as FlagKind));
  c.className = 'rflag';
  return c;
};

/** What one of the six peoples offers: a companion, gear and a lasting gift. `over(true)` means the hero stands with them. */
export class Rewards {
  private el: HTMLElement | null = null;
  private over: (chosen: boolean) => void = () => undefined;

  constructor(private readonly root: HTMLElement) {
    addEventListener('keydown', (e) => this.key(e), true);
  }
  get open(): boolean {
    return !!this.el;
  }

  show(id: string, hero: Hero, over: (chosen: boolean) => void): void {
    this.close();
    this.over = over;
    const side = SIDES[id];
    if (!side) throw new Error(`data/rewards.json has nothing for "${id}".`);
    const family = hero.weapon.family as Family;
    const own = side.gear[family] ?? side.gear.sword;
    const pieces: GearData[] = 'ids' in own ? own.ids.map((g) => need(gear, g, 'gear.csv')) : [];
    const teaser = 'ids' in own ? null : own;
    const friend = cast(side.companion.who);
    const card = (title: string, head: HTMLElement, name: string, ...more: (HTMLElement | null)[]): HTMLElement => h('section', { class: 'rcard' }, h('h3', {}, title), h('div', { class: 'rtop' }, head, h('b', {}, name)), ...more);
    const face = pictureCanvas(portrait(friend, 64));
    face.className = 'rface';
    // The gear is shown on the hero's own body, when it can really be worn
    const look = pieces.length ? pictureCanvas(portrait(dressed(hero.who, { chest: pieces[0]!.id, cloak: pieces[1]?.id }), 64, { whole: true })) : pictureCanvas(gearPicture({ id: '', slot: 'chest', picture: teaser!.picture, colour: parseInt(teaser!.colour, 16), rarity: 'legendary' } as unknown as GearData));
    look.className = pieces.length ? 'rlook' : 'rpiece';
    const n = numbersOf(side.companion, Math.max(3, hero.level));
    const numbers = h('div', { class: 'rstats' },
      ...STATS.map((s) => h('div', { title: t(`stat.${s}`) }, h('span', {}, t(`stat.${s}`).slice(0, 3).toUpperCase()), h('b', {}, String(n.scores[s])))),
      ...([['sheet.health', n.health], ['sheet.damage', n.damage], ['sheet.armour', `${n.armour}%`], ['sheet.reach', `${n.reach} m`]] as const).map(([k, v]) => h('div', { class: 'wide' }, h('span', {}, t(k)), h('b', {}, String(v)))),
    );
    const note = h('p', { class: 'rnote', role: 'status' });
    const stand = button(t('reward.stand'), () => {
      if (side.playable) return this.finish(true);
      note.textContent = t('reward.later');
      note.classList.remove('on');
      void note.offsetWidth;
      note.classList.add('on');
    }, 'crimson');
    this.el = h('div', { class: 'screen shade reward' }, h('div', { class: 'panel rpanel' },
      h('div', { class: 'rhead' }, banner(side.flag), h('div', {}, h('h2', {}, side.name), h('p', {}, side.motto)), banner(side.flag)),
      h('div', { class: 'rcards scroll' },
        card(t('reward.companion'), face, friend.name, h('small', {}, side.companion.title), numbers),
        card(t('reward.gear'), look, teaser?.name ?? side.gear.title, ...(teaser ? [h('p', {}, teaser.line)] : pieces.map((g) => h('p', { class: 'rgood' }, h('b', {}, `${g.name}: `), gearLines(g).join(', '))))),
        card(t('reward.gift'), h('div', { class: 'rgift' }, icon(`gift_${side.perk.id}`)), side.perk.name, h('p', {}, side.perk.text)),
      ),
      note,
      h('div', { class: 'row' }, stand, h('button', { class: 'btn', type: 'button', 'data-back': '1', onclick: () => this.finish(false) }, t('reward.back'))),
    ));
    this.root.append(this.el);
    stand.focus();
  }

  back(): void {
    if (this.el) this.finish(false);
  }
  private finish(chosen: boolean): void {
    const { over } = this;
    this.close();
    over(chosen);
  }
  close(): void {
    this.el?.remove();
    this.el = null;
  }

  private key(e: KeyboardEvent): void {
    if (!this.el?.isConnected) return;
    if (e.code === 'Escape') {
      e.stopPropagation();
      if (!e.repeat) this.finish(false);
      return;
    }
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (!dir) return;
    e.stopPropagation();
    e.preventDefault();
    moveFocus(this.el, dir[0]!, dir[1]!);
  }
}
