import { bake, type Picture } from '../art/bake';
import { person, type PersonLook } from '../art/people';
import { personPose } from '../art/skeleton';
import { bosses, levels, type GearData } from '../core/data';
import { gearPicture } from '../art/loot';
import { t } from '../core/strings';
import { keysFor, type Input } from '../core/input';

import type { World } from '../combat/world';
import type { GameMap } from '../world/map';
import { h } from './dom';
import { icon } from './icons';
import type { TouchControls } from './touch';

export function pictureCanvas(p: Picture): HTMLCanvasElement {
  const c = h('canvas', {});
  c.width = p.w;
  c.height = p.h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.px), p.w, p.h), 0, 0);
  return c;
}

const MAP_COLOURS: Record<string, [number, number, number, number]> = {
  floor: [112, 102, 150, 235], brick: [132, 72, 98, 235], wall: [38, 28, 56, 235], lava: [240, 92, 36, 255], void: [0, 0, 0, 0],
  grass: [84, 128, 84, 235], road: [176, 116, 112, 245], water: [120, 130, 214, 245], thicket: [44, 58, 62, 235],
};

interface Bar {
  el: HTMLElement;
  fill: HTMLElement;
  text: HTMLElement;
  last: string;
}

/** Health, stamina, the boss bar, the hotbar, the small map and the current goal. */
export class Hud {
  readonly el = h('div', { class: 'hud' });
  readonly vignette = h('div', { class: 'vignette' });
  private readonly bars: Record<'health' | 'stamina' | 'mana', Bar>;
  private readonly boss: Bar;
  private readonly bossName = h('div', { class: 'boss-name' });
  private readonly level = h('div', { class: 'level' });
  private readonly goal = h('div', { class: 'goal' });
  private readonly note = h('div', { class: 'note' });
  private readonly bannerEl = h('div', { class: 'banner', role: 'status' });
  private readonly xp = h('i', {});
  private readonly purse = h('span', {});
  private readonly levelEl = h('div', { class: 'levelup', role: 'status' });
  private readonly cards = h('div', { class: 'cardstack' });
  private readonly lag = h('u', {});
  private readonly waiting: { kind: string; title: string; line: string }[] = [];
  private momentLeft = 0;
  private xpText = '';
  private bossState = '';
  private goalText = '';
  private readonly potionCount = h('span', { class: 'count' });
  private readonly touchCount = h('span', { class: 'count' });
  private readonly slots = new Map<string, HTMLElement>();
  private readonly map = h('canvas', { class: 'minimap', 'aria-hidden': 'true' });
  private readonly face = h('div', { class: 'face' });
  private readonly hotbar = h('div', { class: 'hotbar' });
  private mapBase: HTMLCanvasElement | null = null;
  private mapNext = 0;
  private noteLeft = 0;
  private weapon = '';
  private place = '';

  constructor(
    private readonly input: Input,
    private readonly touch: TouchControls,
  ) {
    const bar = (cls: string): Bar => {
      const fill = h('i', {});
      const text = h('span', {});
      return { el: h('div', { class: `bar ${cls}` }, fill, text), fill, text, last: '' };
    };
    this.bars = { health: bar('health'), stamina: bar('stamina'), mana: bar('mana') };
    this.boss = bar('boss');
    this.boss.el.prepend(this.bossName, this.lag);
    for (const [id, action] of [['attack', null], ['dodge', 'dodge'], ['potion', 'potion']] as const) {
      const key = h('b', {});
      const el = h('div', { class: `slot-box ${id}` }, icon(id), key, h('em', {}), id === 'potion' ? this.potionCount : null);
      key.textContent = action ? keysFor(action)[0]!.replace(/^Key|^Digit/, '') : '';
      this.slots.set(id, el);
      this.hotbar.append(el);
    }
    this.touch.buttonElement('potion')?.append(this.touchCount);
    this.el.append(
      this.vignette,
      h('div', { class: 'status' }, h('div', { class: 'portrait' }, this.face, this.level), h('div', { class: 'bars' }, this.bars.health.el, this.bars.stamina.el, this.bars.mana.el, h('div', { class: 'xp' }, this.xp), h('div', { class: 'coins' }, icon('coin'), this.purse))),
      this.boss.el,
      h('div', { class: 'side' }, h('div', { class: 'mapbox' }, h('div', {}, this.map)), this.goal, this.cards),
      this.bannerEl,
      this.levelEl,
      this.note,
      this.hotbar,
    );
    this.boss.el.style.display = 'none';
    this.show(false);
  }

  show(on: boolean): void {
    this.el.style.display = on ? '' : 'none';
  }

  portrait(look: PersonLook): void {
    const p = bake(person(look, personPose('idle', 0, 0)), { w: 44, h: 44, ox: 22, oy: 84, ppm: 48, camera: 0.12 });
    this.face.replaceChildren(pictureCanvas(p));
  }

  drawMapBase(map: GameMap): void {
    const c = h('canvas', {});
    c.width = map.w;
    c.height = map.h;
    const g = c.getContext('2d')!;
    const d = g.createImageData(map.w, map.h);
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) d.data.set(MAP_COLOURS[map.cell(x, y)]!, (y * map.w + x) * 4);
    g.putImageData(d, 0, 0);
    this.mapBase = c;
  }

  /** Shows the name of a place in large letters for a few seconds. */
  banner(name: string, ...lines: string[]): void {
    this.place = name;
    this.goalText = '';
    this.waiting.length = 0;
    this.cards.replaceChildren();
    this.levelEl.classList.remove('show');
    this.bannerEl.replaceChildren(h('strong', {}, name), h('i', {}), ...lines.map((l) => h('span', {}, l)));
    this.bannerEl.classList.remove('show');
    void this.bannerEl.offsetWidth; // Starts the fade again from the beginning
    this.bannerEl.classList.add('show');
  }

  /** Big messages wait their turn, so two never cover each other. */
  moment(kind: 'level' | 'news', title: string, line = ''): void {
    this.waiting.push({ kind, title, line });
  }

  private nextMoment(dt: number): void {
    if ((this.momentLeft -= dt) > 0) return;
    const m = this.waiting.shift();
    if (!m) return;
    this.momentLeft = m.kind === 'level' ? 3 : 3.8;
    this.levelEl.replaceChildren(h('strong', {}, m.title), h('i', {}), h('span', {}, m.line));
    this.levelEl.className = `levelup ${m.kind}`;
    void this.levelEl.offsetWidth;
    this.levelEl.classList.add('show');
  }

  /** A card that slides in for something worth reading: gear, or a potion. */
  card(g: GearData | null, name: string, line: string, colour: string): void {
    const el = h('div', { class: 'gotcard' }, g ? pictureCanvas(gearPicture(g)) : icon('potion'), h('div', {}, h('b', {}, name), h('small', {}, line)));
    el.style.setProperty('--rare', colour);
    this.cards.append(el);
    while (this.cards.children.length > 3) this.cards.firstChild!.remove();
    setTimeout(() => el.remove(), 5200);
  }

  say(text: string): void {
    this.note.textContent = text;
    this.noteLeft = 1.4;
  }

  private set(b: Bar, value: number, max: number, text: string): void {
    const key = `${Math.round((value / max) * 500)}|${text}`;
    if (b.last === key) return;
    b.last = key;
    b.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, value / max))})`;
    b.text.textContent = text;
  }

  update(world: World, goal: string, dt: number): void {
    const hero = world.hero;
    this.set(this.bars.health, hero.hp, hero.maxHp, `${Math.ceil(hero.hp)} / ${hero.maxHp}`);
    this.set(this.bars.stamina, hero.stamina, hero.maxStamina, '');
    this.bars.mana.el.style.display = hero.maxMana ? '' : 'none';
    if (hero.maxMana) this.set(this.bars.mana, hero.mana, hero.maxMana, '');
    const lv = String(hero.level);
    if (this.level.textContent !== lv) this.level.textContent = lv;
    if (this.goalText !== goal) {
      this.goalText = goal;
      this.goal.replaceChildren(...(goal ? [h('b', {}, this.place), goal] : []));
    }
    const count = String(hero.potions);
    if (this.potionCount.textContent !== count) this.potionCount.textContent = this.touchCount.textContent = count;
    const from = levels[hero.level - 1]!;
    const to = levels[hero.level] ?? from;
    const xp = `scaleX(${to > from ? Math.min(1, (hero.xp - from) / (to - from)).toFixed(3) : 1})`;
    if (xp !== this.xpText) this.xp.style.transform = this.xpText = xp;
    const coins = String(hero.coins);
    if (this.purse.textContent !== coins) this.purse.textContent = coins;
    const boss = world.boss() ?? world.finale?.actor ?? null;
    const state = !boss ? '' : boss.ward ? 'ward' : world.fury ? 'fury' : 'open';
    if (state !== this.bossState) {
      this.bossState = state;
      this.boss.el.className = `bar boss ${state}`;
      this.boss.el.style.display = boss ? '' : 'none';
    }
    if (boss) {
      this.set(this.boss, boss.hp, boss.maxHp, boss.ward ? t('fight.left', { goal: boss.ward.goal, n: boss.ward.left }) : `${Math.ceil(boss.hp)} / ${boss.maxHp}`);
      const lag = this.boss.fill.style.transform;
      if (this.lag.style.transform !== lag) this.lag.style.transform = lag;
      const name = bosses[boss.kind]?.title ?? boss.name;
      if (this.bossName.textContent !== name) this.bossName.textContent = name;
    }
    this.cool('dodge', hero.dodgeCooldown / 0.9);
    this.cool('potion', hero.potionCooldown / 8);
    if (this.weapon !== hero.weapon.id) {
      this.weapon = hero.weapon.id;
      this.touch.setShown('block', hero.weapon.id === 'sword');
      this.slots.get('attack')?.querySelector('svg')?.replaceWith(icon(hero.weapon.id === 'sword' ? 'attack' : hero.weapon.id));
    }
    this.hotbar.style.display = this.input.device === 'touch' ? 'none' : '';
    const low = hero.alive ? Math.max(0, 1 - hero.hp / hero.maxHp / 0.35) : 1;
    this.vignette.style.setProperty('--low', low.toFixed(2));
    this.nextMoment(dt);
    this.noteLeft -= dt;
    this.note.style.opacity = this.noteLeft > 0 ? String(Math.min(1, this.noteLeft * 3)) : '0';
    if ((this.mapNext -= dt) <= 0) {
      this.mapNext = 0.12;
      this.drawMap(world);
    }
  }

  /** Darkens a button while it recovers. */
  private cool(id: string, share: number): void {
    const v = `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`;
    for (const el of [this.slots.get(id), this.touch.buttonElement(id)]) if (el && el.style.getPropertyValue('--cool') !== v) el.style.setProperty('--cool', v);
  }

  private drawMap(world: World): void {
    if (!this.mapBase) return;
    const n = 56;
    const c = this.map;
    if (c.width !== n) c.width = c.height = n;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, n, n);
    const ox = Math.round(n / 2 - world.hero.x);
    const oy = Math.round(n / 2 - world.hero.y);
    g.drawImage(this.mapBase, ox, oy);
    for (const a of world.actors) {
      if (!a.alive) continue;
      const s = a.boss ? 4 : 2;
      g.fillStyle = a === world.hero ? '#4fe0c8' : a.team === 'hero' ? '#8fd0ff' : '#ff3355';
      g.fillRect(Math.round(ox + a.x - s / 2), Math.round(oy + a.y - s / 2), s, s);
    }
  }
}

