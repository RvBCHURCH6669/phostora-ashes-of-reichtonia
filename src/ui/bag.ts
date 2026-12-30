import { gearPicture } from '../art/loot';
import { BONUSES, gear, GEAR_SLOTS, loot, need, type GearData, type GearSlot } from '../core/data';
import { t } from '../core/strings';
import type { Hero } from '../entities/hero';
import { button, h } from './dom';
import { pictureCanvas } from './hud';

export const rarityColour = (g: GearData): string => loot.rarities[g.rarity].colour;
export const gearKind = (g: GearData): string => `${loot.rarities[g.rarity].name} ${t(`slot.${g.slot}`).toLowerCase()}`;

/** "+12 health", "+8% damage" and so on. */
export function gearLines(g: GearData): string[] {
  return BONUSES.filter((b) => g.bonus[b]).map((b) => {
    const label = t(`bonus.${b}`);
    return `${g.bonus[b] > 0 ? '+' : '−'}${Math.abs(g.bonus[b])}${label.startsWith('%') ? '' : ' '}${label}`;
  });
}

/** What the hero wears on the left, everything carried in the middle, and the chosen piece on the right. */
export function bagPage(hero: Hero): HTMLElement {
  const page = h('div', { class: 'bag' });
  let chosen: string | null = hero.worn.weapon ?? hero.bag[0] ?? null;
  const cell = (id: string | undefined, slot: GearSlot | null): HTMLElement => {
    const g = id ? need(gear, id, 'gear.csv') : null;
    const el = h(
      'button',
      { class: `cell ${id && id === chosen ? 'on' : ''} ${g ? '' : 'none'}`, type: 'button', 'data-key': `${slot ?? 'bag'}-${id ?? 'none'}`, 'aria-label': g?.name ?? t('bag.nothing'), onclick: () => { if (id) { chosen = id; draw(); } } },
      g ? pictureCanvas(gearPicture(g)) : null,
      g && !slot && hero.worn[g.slot] === id ? h('i', {}, t('bag.worn')) : null,
      g && !slot && hero.worn[g.slot] !== id && hero.betters(g) ? h('i', { class: 'up' }, '▲') : null,
    );
    if (g) el.style.setProperty('--rare', rarityColour(g));
    return el;
  };
  const draw = (): void => {
    const worn = h('div', { class: 'worn' }, ...GEAR_SLOTS.map((s) => h('div', {}, cell(hero.worn[s], s), h('span', {}, t(`slot.${s}`)))));
    const grid = h('div', { class: 'grid scroll' }, ...hero.bag.map((id) => cell(id, null)), ...Array.from({ length: Math.max(0, 15 - hero.bag.length) }, () => cell(undefined, null)));
    const g = chosen ? need(gear, chosen, 'gear.csv') : null;
    const info = h('div', { class: 'info' });
    if (g) {
      const on = hero.worn[g.slot] === g.id;
      const name = h('b', {}, g.name);
      name.style.color = rarityColour(g);
      const wear = button(t(on ? 'bag.off' : 'bag.wear'), () => {
        hero.wear(on ? null : g.id, g.slot);
        draw();
      }, on ? '' : 'crimson');
      wear.dataset.key = 'wear';
      info.append(
        name,
        h('small', {}, gearKind(g)),
        ...gearLines(g).map((l) => h('p', { class: l.startsWith('−') ? 'bad' : 'good' }, l)),
        h('em', {}, g.line),
        wear,
      );
    } else info.append(h('em', {}, t('bag.empty')));
    info.append(h('div', { class: 'purse' }, t('bag.coins', { n: hero.coins })));
    page.replaceChildren(worn, grid, info);
  };
  draw();
  return page;
}
