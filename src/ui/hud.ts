import type { Picture } from '../art/bake';
import { portrait } from '../art/hero';
import type { Character } from '../core/character';
import { bosses, levels, type GearData } from '../core/data';
import { gearPicture } from '../art/loot';
import { t } from '../core/strings';
import type { Action, Input } from '../core/input';
import type { Pad } from '../core/gamepad';
import { glyph, glyphEl } from './controls';

import type { World } from '../combat/world';
import { bloodColours } from '../entities/powers';
import type { GameMap } from '../world/map';
import { h } from './dom';
import { icon } from './icons';
import type { TouchControls } from './touch';

export function pictureCanvas(p: Picture): HTMLCanvasElement {
  const c = h('canvas', {});
  // Without the empty edges, so that small things fill their box too
  let [x0, y0, x1, y1] = [p.w, p.h, -1, -1];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (p.px[(y * p.w + x) * 4 + 3]! < 24) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) [x0, y0, x1, y1] = [0, 0, p.w - 1, p.h - 1];
  const w = (c.width = x1 - x0 + 1);
  const tall = (c.height = y1 - y0 + 1);
  // Swords and staffs lie across a small box, so more of them can be seen
  if (w > tall * 1.8 || tall > w * 1.8) c.className = w > tall ? 'long' : 'tall';
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.px), p.w, p.h), -x0, -y0);
  return c;
}

const MAP_COLOURS: Record<string, [number, number, number, number]> = {
  floor: [112, 102, 150, 235], brick: [132, 72, 98, 235], wall: [38, 28, 56, 235], lava: [240, 92, 36, 255], void: [0, 0, 0, 0],
  grass: [84, 128, 84, 235], road: [176, 116, 112, 245], water: [120, 130, 214, 245], thicket: [44, 58, 62, 235],
  straw: [150, 122, 96, 235], carpet: [150, 50, 70, 235], bars: [120, 160, 200, 255], gate: [230, 190, 110, 255], paving: [140, 126, 132, 240], cobble: [112, 100, 112, 235], planks: [140, 100, 76, 240], fence: [70, 80, 104, 240], sea: [44, 60, 110, 240], building: [58, 34, 44, 240],
  sand: [196, 172, 128, 235], snow: [208, 216, 232, 235], field: [120, 92, 66, 235], rock: [116, 112, 130, 235], abyss: [24, 28, 48, 235], rampart: [226, 214, 190, 255],
};

/** One long bar the story shows: how full it is, from 0 to 1. */
export interface Gauge {
  id: string;
  label: string;
  share: number;
  /** `hunt` is bad when it is full, `life` when it is empty. */
  tone: 'hunt' | 'life';
  text?: string;
}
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
  /** The edges of the screen while a power runs. */
  private readonly edge = h('div', { class: 'edge' });
  private readonly prompt = h('div', { class: 'prompt' });
  /** Where the next demons come from. */
  private readonly alarmEl = h('div', { class: 'alarm', role: 'status' });
  private trail: { x: number; y: number }[] = [];
  private readonly shown = new Map<string, string>();
  private denied: [number, number] = [0, 0];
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
  private readonly tallyEl = h('div', { class: 'tally' });
  private tallyText = '';
  /** Long bars of the story: how near the hunt is, how the column is doing. */
  private readonly gauges = h('div', { class: 'gauges' });
  private readonly gauge = new Map<string, Bar>();
  private readonly potionCount = h('span', { class: 'count' });
  private readonly touchCount = h('span', { class: 'count' });
  private readonly slots = new Map<string, HTMLElement>();
  private readonly map = h('canvas', { class: 'minimap', 'aria-hidden': 'true' });
  private readonly face = h('div', { class: 'face' });
  private readonly hotbar = h('div', { class: 'hotbar' });
  /** The small signs on the hotbar, and what each is for. */
  private readonly keys: [HTMLElement, Action | null][] = [];
  private readonly commandName = h('span', { class: 'cmdname' });
  private commandShown = '?';
  /** How many metres the small map shows. */
  private span = 56;
  private mapBase: HTMLCanvasElement | null = null;
  private mapNext = 0;
  private noteLeft = 0;
  private weapon = '';
  private place = '';

  constructor(
    private readonly input: Input,
    private readonly touch: TouchControls,
    private readonly pad: Pad,
  ) {
    const bar = (cls: string): Bar => {
      const fill = h('i', {});
      const text = h('span', {});
      return { el: h('div', { class: `bar ${cls}` }, fill, text), fill, text, last: '' };
    };
    this.bars = { health: bar('health'), stamina: bar('stamina'), mana: bar('mana') };
    this.boss = bar('boss');
    this.boss.el.prepend(this.bossName, this.lag);
    for (const [id, action] of [['attack', null], ['ability1', 'ability1'], ['ability2', 'ability2'], ['dodge', 'dodge'], ['potion', 'potion'], ['command', 'commandUse']] as const) {
      const key = h('b', {});
      const el = h('div', { class: `slot-box ${id}` }, icon(id), key, h('em', {}), id === 'potion' ? this.potionCount : null, action?.startsWith('ability') ? h('span', { class: 'count' }) : null, action?.startsWith('ability') ? h('s', {}) : null);
      this.keys.push([key, action]);
      this.slots.set(id, el);
      this.hotbar.append(el);
    }
    this.slots.get('command')!.append(this.commandName);
    this.relabel();
    input.onDevice(() => this.relabel());
    pad.onChange(() => this.relabel());
    this.touch.buttonElement('potion')?.append(this.touchCount);
    for (const id of ['ability1', 'ability2']) this.touch.buttonElement(id)?.append(h('span', { class: 'count' }), h('s', {}));
    this.el.append(
      this.vignette,
      this.edge,
      this.alarmEl,
      h('div', { class: 'status' }, h('div', { class: 'portrait' }, this.face, this.level), h('div', { class: 'bars' }, this.bars.health.el, this.bars.stamina.el, this.bars.mana.el, h('div', { class: 'xp' }, this.xp), h('div', { class: 'coins' }, icon('coin'), this.purse))),
      this.boss.el,
      this.gauges,
      h('div', { class: 'side' }, h('div', { class: 'mapbox' }, h('div', {}, this.map)), this.goal, this.cards),
      this.bannerEl,
      this.levelEl,
      this.note,
      this.prompt,
      this.hotbar,
    );
    this.boss.el.style.display = 'none';
    this.show(false);
  }

  show(on: boolean): void {
    this.el.style.display = on ? '' : 'none';
  }

  portrait(who: Character): void {
    this.trail = [];
    this.shown.clear();
    this.face.replaceChildren(pictureCanvas(portrait(who, 44)));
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

  /** Writes the keys or buttons of whatever the player is holding right now. */
  relabel(): void {
    for (const [el, action] of this.keys) el.replaceChildren(...(action ? (this.input.device === 'gamepad' ? [glyphEl(action, this.input, this.pad)] : [glyph(action, this.input, this.pad)]) : []));
    this.shown.delete('prompt');
  }
  zoomMap(): void {
    this.span = this.span === 56 ? 104 : 56;
    this.mapNext = 0;
    this.map.parentElement!.parentElement!.classList.toggle('wide', this.span > 56);
  }
  /** Shows a command for a moment, so it can be read. */
  private command(world: World): void {
    const has = !world.peace && world.crew().length > 0 && !world.hero.unarmed;
    const key = has ? world.command : '';
    if (key === this.commandShown) return;
    this.commandShown = key;
    const box = this.slots.get('command')!;
    box.style.display = has ? '' : 'none';
    for (const id of ['command', 'commandCycle']) this.touch.setShown(id, has);
    if (!has) return;
    box.querySelector('svg')?.replaceWith(icon(`command_${key}`));
    this.touch.setIcon('command', icon(`command_${key}`));
    this.commandName.textContent = t(`command.${key}`);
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
  moment(kind: 'level' | 'news' | 'news loud', title: string, line = ''): void {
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
  card(g: GearData | null, name: string, line: string, colour: string, picture: string | Picture = 'potion'): void {
    const el = h('div', { class: 'gotcard' }, g ? pictureCanvas(gearPicture(g)) : typeof picture === 'string' ? icon(picture) : pictureCanvas(picture), h('div', {}, h('b', {}, name), h('small', {}, line)));
    el.style.setProperty('--rare', colour);
    this.cards.append(el);
    while (this.cards.children.length > 3) this.cards.firstChild!.remove();
    setTimeout(() => el.remove(), 5200);
  }

  /** A new place begins without the shouts of the last one. */
  fresh(): void {
    this.alarmEl.className = 'alarm';
    this.waiting.length = 0;
    this.momentLeft = 0;
    this.levelEl.className = 'levelup';
  }
  /** Red light at one edge of the screen, with arrows that point inward. */
  alarm(side: 'left' | 'right' | 'up' | 'down'): void {
    this.alarmEl.className = `alarm ${side}`;
    this.alarmEl.replaceChildren(h('b', {}, '▶▶▶'), h('span', {}, t(`alarm.${side}`)));
    void this.alarmEl.offsetWidth;
    this.alarmEl.classList.add('on');
  }

  /** The part of the city the hero is in. It stands over the goal. */
  where(name: string): void {
    this.place = name;
    this.goalText = '';
  }

  say(text: string, seconds = 1.4): void {
    this.note.textContent = text;
    this.noteLeft = seconds;
  }

  private set(b: Bar, value: number, max: number, text: string): void {
    const key = `${Math.round((value / max) * 500)}|${text}`;
    if (b.last === key) return;
    b.last = key;
    b.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, value / max))})`;
    b.text.textContent = text;
  }

  /** Shows the bars the story asks for, and takes away the others. */
  private measure(list: readonly Gauge[]): void {
    for (const [id, b] of this.gauge) if (!list.some((g) => g.id === id)) {
      b.el.parentElement!.remove();
      this.gauge.delete(id);
    }
    for (const g of list) {
      let b = this.gauge.get(g.id);
      if (!b) {
        const fill = h('i', {});
        const text = h('span', {});
        b = { el: h('div', { class: `bar gauge ${g.tone}` }, fill, text), fill, text, last: '' };
        this.gauge.set(g.id, b);
        this.gauges.append(h('div', {}, h('b', {}, g.label), b.el));
      }
      this.set(b, g.share, 1, g.text ?? '');
      const near = g.tone === 'hunt' ? g.share > 0.75 : g.share < 0.35;
      b.el.classList.toggle('near', near);
    }
  }

  update(world: World, goal: string, dt: number, tally: readonly { label: string; n: number; tone: string }[] = [], gauges: readonly Gauge[] = []): void {
    this.measure(gauges);
    const hero = world.hero;
    this.set(this.bars.health, hero.hp, hero.maxHp, `${Math.ceil(hero.hp)} / ${hero.maxHp}`);
    this.set(this.bars.stamina, hero.stamina, hero.maxStamina, '');
    this.bars.mana.el.style.display = hero.maxMana ? '' : 'none';
    if (hero.maxMana) this.set(this.bars.mana, hero.mana, hero.maxMana, '');
    const lv = String(hero.level);
    if (this.level.textContent !== lv) this.level.textContent = lv;
    if (this.goalText !== goal) {
      this.goalText = goal;
      this.goal.replaceChildren(...(goal ? [h('b', {}, this.place), goal, this.tallyEl] : []));
    }
    const sums = tally.map((x) => `${x.label}|${x.n}`).join();
    if (this.tallyText !== sums) {
      this.tallyText = sums;
      this.tallyEl.replaceChildren(...tally.map((x) => h('span', { class: x.tone }, `${x.label} `, h('b', {}, String(x.n)))));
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
    this.powers(world);
    this.command(world);
    // Buttons that do nothing in a peaceful place rest as well
    const peace = world.peace && !hero.unarmed ? 'yes' : '';
    if (this.shown.get('peace') !== peace) {
      this.shown.set('peace', peace);
      document.body.classList.toggle('atpeace', !!peace);
    }
    this.cool('dodge', hero.dodgeCooldown / 0.9);
    this.cool('potion', hero.potionCooldown / 8);
    if (this.weapon !== hero.weapon.id) {
      this.weapon = hero.weapon.id;
      this.touch.setShown('block', hero.weapon.shield);
      this.slots.get('attack')?.querySelector('svg')?.replaceWith(icon(hero.weapon.family === 'sword' ? 'attack' : hero.weapon.family));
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

  /** Where the little menu of an ability should point. */
  anchor(slot: 0 | 1): DOMRect {
    const id = `ability${slot + 1}`;
    return ((this.input.device === 'touch' ? this.touch.buttonElement(id) : this.slots.get(id)) ?? this.hotbar).getBoundingClientRect();
  }

  /** The two ability buttons, the edges of the screen, and the words beside a campfire. */
  private powers(world: World): void {
    const { hero } = world;
    const P = hero.powers;
    for (const slot of [0, 1] as const) {
      const id = `ability${slot + 1}`;
      const ready = !hero.unarmed && slot < P.learned;
      const gone = ready ? '' : 'none';
      const box = this.slots.get(id);
      if (box && box.style.display !== gone) box.style.display = gone;
      this.touch.setShown(id, ready);
      if (!ready) continue;
      const v = P.view(slot);
      this.cool(id, v.cool);
      const text = v.left > 0.05 && !v.live ? String(Math.ceil(v.left / P.recharge)) : '';
      const key = `${v.icon}|${v.live}|${v.count}|${text}`;
      const shake = this.denied[slot] !== P.denied[slot];
      if (this.shown.get(id) === key && !shake) continue;
      const fresh = !this.shown.get(id)?.startsWith(`${v.icon}|`);
      this.shown.set(id, key);
      this.denied[slot] = P.denied[slot];
      for (const el of [this.slots.get(id), this.touch.buttonElement(id)]) {
        if (!el) continue;
        if (fresh) el.querySelector('svg')?.replaceWith(icon(v.icon));
        el.classList.toggle('live', v.live);
        el.querySelector('.count')!.textContent = v.count;
        el.querySelector('s')!.textContent = text;
        if (shake) {
          el.classList.remove('no');
          void el.offsetWidth;
          el.classList.add('no');
        }
      }
    }
    const mood = hero.on.has('feared') ? 'fear' : P.on('rage') ? 'rage' : P.on('reckless_attack') ? 'reckless' : P.on('action_surge') ? 'surge' : hero.hidden ? 'vanish' : P.on('innate_sorcery') ? 'innate' : P.on('wildsight') ? 'sight' : '';
    if (this.shown.get('edge') !== mood) {
      this.shown.set('edge', mood);
      this.edge.className = `edge ${mood}`;
      if (mood === 'innate') this.edge.style.setProperty('--c', `#${(bloodColours(hero.who.path)[0] ?? 0xb07aff).toString(16).padStart(6, '0')}`);
    }
    const use = world.use;
    const rest = use?.label ?? '';
    const held = use?.hold ? `${Math.round(world.held * 100)}%` : '';
    if (this.shown.get('held') !== held) {
      this.shown.set('held', held);
      for (const el of [this.prompt, this.touch.buttonElement('interact')]) el?.style.setProperty('--held', held || '0%');
    }
    if (this.shown.get('prompt') !== rest) {
      this.shown.set('prompt', rest);
      const rescue = rest === 'use.rescue';
      this.prompt.classList.toggle('rescue', rescue);
      this.touch.buttonElement('interact')?.classList.toggle('calls', !!rest);
      this.touch.setIcon('interact', icon(rest === 'rest.prompt' ? 'fire' : rest === 'use.talk' ? 'healing_word' : rest === 'use.revive' ? 'second_wind' : 'interact'));
      this.touch.setShown('interact', !!rest);
      const sign = (): Node => (this.input.device === 'touch' ? icon('interact') : this.input.device === 'gamepad' ? glyphEl('interact', this.input, this.pad) : h('b', {}, glyph('interact', this.input, this.pad)));
      if (rescue) this.prompt.replaceChildren(t(this.input.device === 'touch' ? 'prompt.tap' : 'prompt.press'), sign(), t(rest));
      else this.prompt.replaceChildren(...(rest ? [this.input.device === 'gamepad' ? glyphEl('interact', this.input, this.pad) : h('b', {}, glyph('interact', this.input, this.pad)), use?.hold ? t('use.hold', { what: t(rest) }) : t(rest)] : []));
    }
    const last = this.trail.at(-1);
    if (!last || Math.hypot(last.x - hero.x, last.y - hero.y) > 1.6) {
      this.trail.push({ x: hero.x, y: hero.y });
      if (this.trail.length > 240) this.trail.splice(1, 1);
    }
  }

  /** Darkens a button while it recovers. */
  private cool(id: string, share: number): void {
    const v = `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`;
    for (const el of [this.slots.get(id), this.touch.buttonElement(id)]) if (el && el.style.getPropertyValue('--cool') !== v) el.style.setProperty('--cool', v);
  }

  private drawMap(world: World): void {
    if (!this.mapBase) return;
    const n = this.span;
    const c = this.map;
    if (c.width !== n) c.width = c.height = n;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, n, n);
    const ox = Math.round(n / 2 - world.hero.x);
    const oy = Math.round(n / 2 - world.hero.y);
    g.drawImage(this.mapBase, ox, oy);
    const { hero } = world;
    const mark = (x: number, y: number, s: number, c: string): void => {
      g.fillStyle = c;
      g.fillRect(Math.round(ox + x - s / 2), Math.round(oy + y - s / 2), s, s);
    };
    if (hero.who.people === 'minotaur') {
      // Never lost: the way you came, and where it began
      for (const p of this.trail) mark(p.x, p.y, 1, 'rgb(255 226 160 / 75%)');
      const s = this.trail[0]!;
      const inside = (v: number, o: number): number => Math.min(n - 3 - o, Math.max(3 - o, v));
      mark(inside(s.x, ox), inside(s.y, oy), 3, '#f4c667');
    }
    // Places to go to stay on the map: at its edge, if they are too far away
    for (const k of world.marks) {
      const x = Math.min(n - 4, Math.max(4, ox + k.x));
      const y = Math.min(n - 4, Math.max(4, oy + k.y));
      g.fillStyle = '#1a0c14';
      g.fillRect(Math.round(x) - 3, Math.round(y) - 3, 7, 7);
      g.fillStyle = k.kind === 'village' || k.kind === 'house' || k.kind === 'rescue' || k.kind === 'task' ? '#ffd24a' : k.kind === 'column' ? '#5fe08a' : '#8a8098';
      g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      if (k.kind === 'rescue' && Math.floor(world.time * 2.4) % 2) {
        g.strokeStyle = '#ffd24a';
        g.strokeRect(Math.round(x) - 4.5, Math.round(y) - 4.5, 10, 10);
      }
      if (k.kind === 'village' || k.kind === 'rescue') {
        g.fillStyle = '#7a1c14';
        g.fillRect(Math.round(x), Math.round(y) - 1, 1, 2);
        g.fillRect(Math.round(x), Math.round(y) + 2, 1, 1);
      }
    }
    const b = world.beacon;
    if (b) mark(Math.min(n - 4 - ox, Math.max(3 - ox, b.x)), Math.min(n - 4 - oy, Math.max(3 - oy, b.y)), Math.floor(world.time * 3) % 2 ? 4 : 3, '#ffe88a');
    const all = world.pet?.aloft || hero.powers.on('wildsight');
    for (const a of world.actors) {
      if (!a.alive) continue;
      // Demons show once they fight or come close. A hawk sees them all.
      if (a.team === 'demon' && !all && !a.alert && !a.boss && Math.hypot(a.x - hero.x, a.y - hero.y) > 9) continue;
      const s = a.boss ? 4 : 2;
      g.fillStyle = a === world.hero ? '#4fe0c8' : a.team === 'hero' ? '#8fd0ff' : a.team === 'folk' ? '#f0e0b0' : '#ff3355';
      g.fillRect(Math.round(ox + a.x - s / 2), Math.round(oy + a.y - s / 2), s, s);
    }
  }
}

