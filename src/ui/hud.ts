import { bake, type Picture } from '../art/bake';
import { person, type PersonLook } from '../art/people';
import { personPose } from '../art/skeleton';
import { bosses } from '../core/data';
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
    this.boss.el.prepend(this.bossName);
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
      h('div', { class: 'status' }, h('div', { class: 'portrait' }, this.face, this.level), h('div', { class: 'bars' }, this.bars.health.el, this.bars.stamina.el, this.bars.mana.el)),
      this.boss.el,
      h('div', { class: 'side' }, h('div', { class: 'mapbox' }, h('div', {}, this.map)), this.goal),
      this.bannerEl,
      this.note,
      this.hotbar,
    );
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
    this.bannerEl.replaceChildren(h('strong', {}, name), h('i', {}), ...lines.map((l) => h('span', {}, l)));
    this.bannerEl.classList.remove('show');
    void this.bannerEl.offsetWidth; // Starts the fade again from the beginning
    this.bannerEl.classList.add('show');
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
    const boss = world.boss();
    this.boss.el.style.display = boss ? '' : 'none';
    if (boss) {
      this.set(this.boss, boss.hp, boss.maxHp, `${Math.ceil(boss.hp)} / ${boss.maxHp}`);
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

