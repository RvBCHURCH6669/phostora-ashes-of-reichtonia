import companions from '../../data/companions.json';
import { gearPicture } from '../art/loot';
import { cast, inCast } from '../core/cast';
import { peopleOf, scoresOf } from '../core/character';
import { classes, gear, levels, need, placesFor, STATS, tuning, type Element, type GearData, type GearSlot, type Scores } from '../core/data';
import { t } from '../core/strings';
import { modifier } from '../combat/stats';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import { Companion } from '../entities/allies';
import { DOLL, gearKind, gearLines, rarityColour, thingPicture, thingTip } from './bag';
import { tip } from './tip';
import { Preview } from './creatorPreview';
import { button, h } from './dom';
import { pictureCanvas } from './hud';
import { icon } from './icons';

const [LEFT, RIGHT] = DOLL;
const KINDS: readonly Element[] = ['fire', 'cold', 'poison', 'acid', 'lightning', 'magic'];

interface CompanionSheet {
  title: string;
  scores: Scores;
  gear: Partial<Record<GearSlot, [string, string, string, string]>>;
  abilities: [string, string][];
  passive: [string, string];
}
const SHEETS = companions as unknown as Record<string, CompanionSheet>;
const percent = (v: number): string => `${Math.round(v * 100)}%`;
const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);

/** Everything about the hero on one page: the figure with its gear, the numbers, and what they can do. With `crew` it is about those who travel along, one page each. */
export class Sheet {
  readonly el = h('div', { class: 'sheet' });
  private readonly tabs = h('div', { class: 'stabs', role: 'tablist' });
  private readonly body = h('div', { class: 'sbody' });
  private readonly doll = new Preview(false);
  private who: Actor;
  private chosen: GearSlot = 'weapon';
  private clock = 0;

  constructor(private readonly world: World, private readonly crew = false) {
    this.who = world.hero;
    const first = crew ? Sheet.party(world)[1] : world.hero;
    if (crew) this.el.append(this.tabs);
    this.el.append(this.body);
    if (!first) {
      this.body.replaceWith(h('p', { class: 'alone' }, icon('person'), t('crew.none')));
      return;
    }
    this.open(first);
    requestAnimationFrame((n) => this.frame(n));
  }

  /** The hero first, then everybody who travels along. */
  static party(world: World): Actor[] {
    return [world.hero, ...world.actors.filter((a) => a.brain instanceof Companion || (a.keeps && a !== world.hero && a !== world.pet && !!SHEETS[a.figure]))];
  }

  private frame(now: number): void {
    if (this.clock && !this.el.isConnected) return;
    const dt = this.clock ? Math.min(0.1, (now - this.clock) / 1000) : 0.016;
    this.clock = now;
    if (this.el.getClientRects().length) this.doll.draw(dt);
    requestAnimationFrame((n) => this.frame(n));
  }

  private open(a: Actor): void {
    this.who = a;
    if (this.crew) this.tabs.replaceChildren(...Sheet.party(this.world).slice(1).map((p) => h('button', { class: `btn stab ${p === a ? 'on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(p === a), 'data-key': `who-${p.figure}`, onclick: () => this.open(p) }, p.name.split(' ')[0] || p.name)));
    this.doll.show(a === this.world.hero ? this.world.hero.who : inCast(a.figure) ? cast(a.figure) : this.world.hero.who);
    this.draw();
  }

  private slot(place: GearSlot, piece: { picture: HTMLCanvasElement; colour: string; name: string } | null, pick: (() => void) | null, g: GearData | null = null): HTMLElement {
    const el = h('button', { class: `cell ${piece ? '' : 'none'} ${pick && this.chosen === place ? 'on' : ''}`, type: 'button', 'data-slot': place, 'aria-label': `${t(`slot.${place}`)}: ${piece?.name ?? t('bag.nothing')}`, title: piece?.name ?? '', onclick: () => pick?.() }, piece?.picture ?? null);
    if (piece) el.style.setProperty('--rare', piece.colour);
    if (g) {
      el.removeAttribute('title');
      tip(el, () => thingTip(this.world.hero, { gear: g }, place));
    }
    return h('div', { class: 'sslot' }, el, h('span', {}, t(`slot.${place}`)));
  }

  private rows(list: [string, string][]): HTMLElement {
    return h('dl', { class: 'srows' }, ...list.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  }

  private scores(total: Scores, base: Scores | null, bonus: Scores | null): HTMLElement {
    return h('div', { class: 'sscores' }, ...STATS.map((s) => h('div', { title: t(`stat.${s}`) }, h('span', {}, t(`stat.${s}`).slice(0, 3).toUpperCase()), h('b', {}, String(total[s])), h('i', {}, signed(modifier(total[s]))), h('small', {}, base && bonus && bonus[s] ? `${base[s]} ${signed(bonus[s]).replace(/^([+−])/, '$1 ')}` : ''))));
  }

  private draw(): void {
    const hero = this.who === this.world.hero;
    this.body.replaceChildren(...(hero ? this.hero() : this.companion(this.who)));
  }

  // ---- You ----

  private hero(): HTMLElement[] {
    const w = this.world;
    const x = w.hero;
    const people = peopleOf(x.who);
    const own = (place: GearSlot): HTMLElement => {
      const id = x.worn[place];
      const g = id ? need(gear, id, 'gear.csv') : null;
      return this.slot(place, g ? { picture: thingPicture({ gear: g }), colour: rarityColour(g), name: g.name } : null, () => {
        this.chosen = place;
        this.draw();
        this.el.querySelector<HTMLElement>(`[data-slot="${place}"]`)?.focus();
      }, g);
    };
    const from = levels[x.level - 1]!;
    const to = levels[x.level];
    const bar = h('i', {});
    bar.style.transform = `scaleX(${to ? Math.min(1, (x.xp - from) / (to - from)).toFixed(3) : 1})`;
    const head = h('div', { class: 'shead' },
      h('b', {}, x.name || t('trial.name')),
      h('span', {}, `${people.name} ${x.job.name}, ${t('sheet.level', { n: x.level })}`),
      h('div', { class: 'sxp' }, bar),
      h('small', {}, to ? t('sheet.xp', { n: Math.round(x.xp), max: to }) : t('sheet.xpMax')),
    );
    const wide = x.weapon;
    const damage = Math.round(x.power);
    const numbers = this.rows([
      [t('sheet.health'), `${Math.ceil(x.hp)} / ${x.maxHp}`],
      [t('sheet.stamina'), `${Math.round(x.stamina)} / ${x.maxStamina}`],
      ...(x.maxMana ? [[t('sheet.mana'), `${Math.round(x.mana)} / ${x.maxMana}`] as [string, string]] : []),
      [t('sheet.armour'), percent(Math.min(tuning.hero.armourCap, x.armour))],
      [t('sheet.damage'), String(damage)],
      ...(x.blockChance ? ([[t('sheet.block'), t('sheet.blockWhen', { n: Math.round(x.blockChance * 1000) / 10 })]] as [string, string][]) : []),
      [t('sheet.crit'), percent(tuning.hero.critChance + x.bonus.crit / 100)],
      [t('sheet.reach'), `${wide.reach} m`],
      [t('sheet.speed'), percent(1 + (x.bonus.speed + people.speed) / 100)],
    ]);
    // What bites less than it should
    const plain = x.powers.taken(w, 'blow') || 1;
    const resists = KINDS.map((k) => [t(`resist.${k}`), 1 - x.powers.taken(w, k) / plain] as const).filter(([, v]) => v > 0.005).map(([k, v]) => `${k} ${percent(v)}`);
    const fear = 1 - x.powers.shrugs(w, 'feared');
    if (fear > 0.005) resists.push(`${t('resist.fear')} ${percent(Math.min(1, fear))}`);
    const stats = h('section', { class: 'sstats scroll' }, head, h('h3', {}, t('sheet.scores')), this.scores(x.scores, x.who.points, people.bonus), h('h3', {}, t('sheet.combat')), numbers, h('p', { class: 'sresist' }, h('b', {}, `${t('sheet.resist')}: `), resists.join(', ') || t('sheet.noResist')));
    const doll = h('section', { class: 'sdoll' }, h('div', { class: 'scol' }, ...LEFT.map(own)), this.doll.canvas, h('div', { class: 'scol' }, ...RIGHT.map(own)));

    // The piece in the chosen place, and what else would fit there
    const place = this.chosen;
    const worn = x.worn[place] ? need(gear, x.worn[place]!, 'gear.csv') : null;
    const fits = x.bag.map((id) => need(gear, id, 'gear.csv')).filter((g) => placesFor(g).includes(place) && x.worn[place] !== g.id && x.canWear(g)).sort((a, b) => b.power - a.power);
    const line = (g: GearData, on: boolean): HTMLElement => {
      const name = h('b', {}, g.name);
      name.style.color = rarityColour(g);
      const wear = button(t(on ? 'sheet.take' : 'bag.wear'), () => {
        x.wear(on ? null : g.id, place);
        this.draw();
      }, on ? '' : 'crimson');
      wear.dataset.key = `gear-${g.id}`;
      return h('div', { class: 'sitem' }, thingPicture({ gear: g }), h('div', {}, name, h('small', {}, gearKind(g)), h('span', {}, gearLines(g).join(', ')), h('em', {}, g.line)), wear);
    };
    const pieces = h('div', { class: 'sgear' }, h('h3', {}, t(`slot.${place}`)), worn ? line(worn, true) : null, ...fits.map((g) => line(g, false)), !worn && !fits.length ? h('p', { class: 'cnote' }, t('sheet.pick')) : null);
    const can = h('div', {}, h('h3', {}, t('sheet.powers')), ...x.job.abilities.map((a, i) => ({ ...a, on: i < 2 ? i < x.powers.learned : !!x.powers.special })).map((a) => h('div', { class: `spower ${a.on ? '' : 'locked'}` }, icon(a.id), h('div', {}, h('b', {}, a.name), h('p', {}, a.on ? a.text : t('sheet.locked'))))), h('h3', {}, t('sheet.passive')), h('div', { class: 'spower' }, h('div', {}, h('b', {}, people.passive), h('p', {}, people.passiveText))), h('h3', {}, t('sheet.perk')), h('p', { class: 'cnote' }, t('sheet.noPerk')));
    return [stats, doll, h('section', { class: 'sside scroll' }, pieces, can)];
  }

  // ---- Those who travel along ----

  private companion(a: Actor): HTMLElement[] {
    const S = SHEETS[a.figure];
    const who = inCast(a.figure) ? cast(a.figure) : null;
    const brain = a.brain instanceof Companion ? a.brain : null;
    const total = S?.scores ?? (who ? scoresOf(who) : null);
    const own = (place: GearSlot): HTMLElement => {
      const g = S?.gear[place];
      if (!g) return this.slot(place, null, null);
      const piece = { id: g[0], name: g[0], slot: place, picture: g[1], colour: parseInt(g[2], 16), rarity: 'common' } as unknown as GearData;
      return this.slot(place, { picture: pictureCanvas(gearPicture(piece)), colour: '#e8e0f4', name: g[0] }, null);
    };
    const f = brain?.fighter;
    const stats = h('section', { class: 'sstats scroll' },
      h('div', { class: 'shead' }, h('b', {}, a.name), h('span', {}, S?.title ?? (who ? (classes.get(who.job)?.name ?? '') : ''))),
      total ? h('h3', {}, t('sheet.scores')) : null,
      total ? this.scores(total, null, null) : null,
      h('h3', {}, t('sheet.combat')),
      this.rows([[t('sheet.health'), a.alive ? `${Math.ceil(a.hp)} / ${a.maxHp}` : t('sheet.down')], [t('sheet.armour'), percent(a.armour)], ...(f ? ([[t('sheet.damage'), String(f.damage)], [t('sheet.reach'), `${f.reach} m`]] as [string, string][]) : [])]),
    );
    const doll = h('section', { class: 'sdoll' }, h('div', { class: 'scol' }, ...LEFT.map(own)), this.doll.canvas, h('div', { class: 'scol' }, ...RIGHT.map(own)));
    const side = h('section', { class: 'sside scroll' }, h('h3', {}, t('sheet.gear')), ...Object.values(S?.gear ?? {}).map((g) => h('p', { class: 'cnote' }, h('b', {}, g[0]), ` ${g[3]}`)), h('p', { class: 'cnote' }, t('sheet.fixed')), h('h3', {}, t('sheet.powers')), ...(S?.abilities ?? []).map(([n, text]) => h('div', { class: 'spower' }, h('div', {}, h('b', {}, n), h('p', {}, text)))), S ? h('div', { class: 'spower' }, h('div', {}, h('b', {}, S.passive[0]), h('p', {}, S.passive[1]))) : null);
    return [stats, doll, side];
  }
}
