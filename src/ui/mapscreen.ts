import atlasJson from '../../data/atlas.json';
import { flagSign, type FlagKind } from '../art/flags';
import { areaSheetSoon, paperTile, worldSheet, WORLD_H, WORLD_W } from '../art/parchment';
import type { World } from '../combat/world';
import { tuning } from '../core/data';
import { Explored, type Journal, type Note } from '../core/journal';
import type { Point } from '../core/settings';
import { t } from '../core/strings';
import type { GameMap } from '../world/map';
import { Chart } from './chart';
import { button, h } from './dom';
import { icon } from './icons';

export interface AtlasPlace {
  id: string;
  name: string;
  kind: string;
  flag: string;
  x: number;
  y: number;
  known: string[];
  who: string;
  text: string;
  beats: { if: string; text: string }[];
}
export interface AtlasRegion {
  id: string;
  place: string;
  name?: string;
  x?: number;
  y?: number;
  areas: string[];
  /** A world boss lives here. Everybody has heard of it, so it is on the map before anybody has been there. */
  lair?: string;
}
export const atlas = atlasJson as unknown as { seas: Label[]; lands: Label[]; mist: (Label & { rx: number; ry: number })[]; whirls: [number, number][]; places: AtlasPlace[]; routes: Record<string, string>; regions: AtlasRegion[] };
interface Label {
  name: string;
  x: number;
  y: number;
  size: number;
  turn: number;
}

export const regionOf = (area: string): AtlasRegion | undefined => atlas.regions.find((r) => r.areas.includes(area));
const placeOf = (r: AtlasRegion): AtlasPlace | undefined => atlas.places.find((p) => p.id === r.place);

/** What was seen, as a picture: white where somebody has been, with a soft edge. Put it over a map to hide the rest. */
export class Veil {
  readonly canvas = document.createElement('canvas');
  private version = -1;
  constructor(readonly of: Explored) {
    this.canvas.width = of.w;
    this.canvas.height = of.h;
  }
  update(): boolean {
    const e = this.of;
    if (e.version === this.version) return false;
    this.version = e.version;
    const g = this.canvas.getContext('2d')!;
    const d = g.createImageData(e.w, e.h);
    for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) {
      if (!e.has(x, y)) continue;
      // The last squares before the unknown are half as clear
      let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (x + dx < 0 || y + dy < 0 || x + dx >= e.w || y + dy >= e.h || e.has(x + dx, y + dy)) n++;
      d.data.set([255, 255, 255, n === 4 ? 255 : n === 3 ? 215 : 150], (y * e.w + x) * 4);
    }
    g.putImageData(d, 0, 0);
    return true;
  }
}

/** Signs on a map, drawn with a few strokes so they are sharp at every size. */
export function sign(g: CanvasRenderingContext2D, kind: string, x: number, y: number, s = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineWidth = 1.6;
  g.strokeStyle = '#2c1710';
  const fill = (c: string): void => { g.fillStyle = c; g.fill(); g.stroke(); };
  g.beginPath();
  switch (kind) {
    case 'stone':
      // A standing stone with violet light in it
      g.moveTo(-5, 8); g.lineTo(-4, -7); g.lineTo(0, -11); g.lineTo(4, -7); g.lineTo(5, 8); g.closePath(); fill('#8a86a4');
      g.beginPath(); g.arc(0, -2, 2.6, 0, 7); g.fillStyle = '#c49aff'; g.fill();
      break;
    case 'stone_off':
      g.moveTo(-5, 8); g.lineTo(-4, -7); g.lineTo(0, -11); g.lineTo(4, -7); g.lineTo(5, 8); g.closePath(); fill('#a89a84');
      break;
    case 'town': case 'village':
      for (const [dx, k] of [[-7, 0.8], [6, 0.8], [0, 1.15]] as const) {
        g.beginPath(); g.moveTo(dx - 5 * k, 6); g.lineTo(dx - 5 * k, -2 * k); g.lineTo(dx, -8 * k); g.lineTo(dx + 5 * k, -2 * k); g.lineTo(dx + 5 * k, 6); g.closePath(); fill(k > 1 ? '#c8583c' : '#d88a58');
      }
      break;
    case 'shop':
      g.moveTo(-7, 7); g.lineTo(-7, -1); g.lineTo(7, -1); g.lineTo(7, 7); g.closePath(); fill('#e8cc90');
      g.beginPath(); g.moveTo(-9, -1); g.lineTo(-7, -7); g.lineTo(7, -7); g.lineTo(9, -1); g.closePath(); fill('#b83a3a');
      break;
    case 'quest':
      g.arc(0, 0, 8.5, 0, 7); fill('#ffd24a');
      g.fillStyle = '#5a1c10'; g.fillRect(-1.6, -5.5, 3.2, 6.6); g.fillRect(-1.6, 2.6, 3.2, 3);
      break;
    case 'quest_end':
      g.arc(0, 0, 8.5, 0, 7); fill('#8fe07a');
      g.fillStyle = '#123a14'; g.font = "700 13px 'Alegreya Sans', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, 1);
      break;
    case 'goal':
      // Here is something to do: a star
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 4.2 : 10; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); fill('#ffb03a');
      break;
    case 'rescue': case 'house':
      g.moveTo(-7, 8); g.lineTo(-7, -2); g.lineTo(0, -9); g.lineTo(7, -2); g.lineTo(7, 8); g.closePath(); fill('#ffd24a');
      g.fillStyle = '#7a1c14'; g.fillRect(-2.4, 0, 4.8, 8);
      break;
    case 'danger':
      g.moveTo(0, -10); g.lineTo(10, 8); g.lineTo(-10, 8); g.closePath(); fill('#e03a2a');
      g.fillStyle = '#fff0d0'; g.fillRect(-1.4, -4, 2.8, 6.6); g.fillRect(-1.4, 4, 2.8, 2.6);
      break;
    case 'tower':
      g.rect(-5, -6, 10, 14); fill('#b8a890'); g.beginPath(); g.moveTo(-7, -6); g.lineTo(-7, -11); g.lineTo(-3, -11); g.lineTo(-3, -8); g.lineTo(3, -8); g.lineTo(3, -11); g.lineTo(7, -11); g.lineTo(7, -6); g.closePath(); fill('#cbb99a');
      break;
    case 'shrine':
      g.moveTo(-1.8, 8); g.lineTo(-1.8, -2); g.lineTo(-6, -2); g.lineTo(-6, -5.6); g.lineTo(-1.8, -5.6); g.lineTo(-1.8, -10); g.lineTo(1.8, -10); g.lineTo(1.8, -5.6); g.lineTo(6, -5.6); g.lineTo(6, -2); g.lineTo(1.8, -2); g.lineTo(1.8, 8); g.closePath(); fill('#f0e4c8');
      break;
    case 'camp':
      g.moveTo(-9, 7); g.lineTo(0, -8); g.lineTo(9, 7); g.closePath(); fill('#a8743c'); g.beginPath(); g.moveTo(-3, 7); g.lineTo(0, -1); g.lineTo(3, 7); g.closePath(); fill('#3a2018');
      break;
    case 'gate':
      g.moveTo(-8, 8); g.lineTo(-8, -8); g.lineTo(8, -8); g.lineTo(8, 8); g.lineTo(4, 8); g.lineTo(4, 0); g.arc(0, 0, 4, 0, Math.PI, true); g.lineTo(-4, 8); g.closePath(); fill('#b8a890');
      break;
    case 'exit':
      g.moveTo(-8, -4); g.lineTo(1, -4); g.lineTo(1, -9); g.lineTo(9, 0); g.lineTo(1, 9); g.lineTo(1, 4); g.lineTo(-8, 4); g.closePath(); fill('#7ac0f0');
      break;
    case 'boss':
      // A skull with horns
      g.moveTo(-6, -3); g.quadraticCurveTo(-12, -6, -10, -12); g.quadraticCurveTo(-7, -8, -3, -8); g.lineTo(3, -8); g.quadraticCurveTo(7, -8, 10, -12); g.quadraticCurveTo(12, -6, 6, -3); g.closePath(); fill('#5a2a24');
      g.beginPath(); g.arc(0, -1, 7.4, Math.PI * 0.9, Math.PI * 2.1); g.lineTo(4, 5); g.lineTo(4, 9); g.lineTo(-4, 9); g.lineTo(-4, 5); g.closePath(); fill('#f0e6d0');
      g.fillStyle = '#c01c1c'; g.beginPath(); g.arc(-3, 0, 2.1, 0, 7); g.arc(3, 0, 2.1, 0, 7); g.fill();
      g.fillStyle = '#2c1710'; g.fillRect(-2.6, 5.4, 1.2, 3.2); g.fillRect(-0.6, 5.4, 1.2, 3.2); g.fillRect(1.4, 5.4, 1.2, 3.2);
      break;
    case 'pin':
      g.moveTo(0, 10); g.lineTo(-5.5, -1); g.arc(0, -4, 6.2, Math.PI * 0.85, Math.PI * 0.15); g.closePath(); fill('#e03a4a');
      g.beginPath(); g.arc(0, -4, 2.2, 0, 7); g.fillStyle = '#fff0e0'; g.fill();
      break;
    case 'column':
      g.arc(0, 0, 6, 0, 7); fill('#5fe08a');
      break;
    default:
      g.arc(0, 0, 4, 0, 7); fill('#b8703c');
  }
  g.restore();
}
/** Words on a map: dark ink with a halo of paper, so they can be read over everything. */
function words(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, turn = 0, colour = '#3a2014', wide = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.font = `700 ${size}px 'Alegreya Sans', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  (g as { letterSpacing?: string }).letterSpacing = `${wide}px`;
  g.lineJoin = 'round';
  g.lineWidth = Math.max(3, size * 0.24);
  g.strokeStyle = 'rgb(240 222 176 / 82%)';
  g.strokeText(text, 0, 0);
  g.fillStyle = colour;
  g.fillText(text, 0, 0);
  g.restore();
}

/** What the game gives the map to show. */
export interface MapHost {
  journal: Journal;
  /** The area that is loaded right now, and who is in it. */
  world: World;
  explored: Explored;
  /** Any other area as a map. */
  load(area: string): GameMap;
  /** The names of areas. */
  name(area: string): string;
  /** Goes to a waystone. Null when nobody may travel right now, with the reason. */
  travel: ((area: string, stone: string) => void) | null;
  whyNot: string;
  /** The area where demons have broken in, if there is one. */
  danger?: string;
  /** A way out, if the map does not lie in the menu. */
  back?: () => void;
  say(text: string): void;
}
interface Spot extends Note {
  pin?: boolean;
  /** Somewhere in this circle, in metres. */
  r?: number;
}
/** Which sign on the maps belongs to which mark in the world. */
export const MARK_SIGNS: Record<string, string> = { task: 'quest', quest: 'quest', questEnd: 'quest_end', questHere: 'goal', house: 'house' };

/** Lays a red shadow with strokes through it over everything the demons hold. */
export function redden(g: CanvasRenderingContext2D, taken: World['taken'], at: (x: number, y: number) => Point, k: number): void {
  for (const q of taken) {
    const p = at(q.x, q.y);
    g.save();
    g.beginPath();
    g.arc(p.x, p.y, q.to * k, 0, Math.PI * 2);
    g.arc(p.x, p.y, q.from * k, 0, Math.PI * 2, true);
    g.clip();
    g.fillStyle = 'rgb(150 20 16 / 34%)';
    g.fillRect(p.x - q.to * k, p.y - q.to * k, q.to * k * 2, q.to * k * 2);
    g.strokeStyle = 'rgb(96 10 10 / 42%)';
    g.lineWidth = Math.max(1, k * 0.3);
    g.beginPath();
    const [R, step] = [q.to * k, Math.max(7, k * 2.6)];
    for (let d = -R * 2; d < R * 2; d += step) {
      g.moveTo(p.x + d - R, p.y + R);
      g.lineTo(p.x + d + R, p.y - R);
    }
    g.stroke();
    g.restore();
  }
}
/** The map of one area. Only what was seen is drawn. */
class AreaChart extends Chart {
  private readonly veil: Veil;
  private shown: HTMLCanvasElement | null = null;
  chosen: Spot | null = null;
  legend = false;
  private started = false;
  constructor(el: HTMLElement, private readonly host: MapHost, readonly area: string, private readonly map: GameMap, private readonly explored: Explored, private readonly pick: (s: Spot | null) => void) {
    super(el, map.w, map.h);
    this.veil = new Veil(explored);
  }
  private get here(): boolean {
    return this.host.world.map === this.map;
  }
  protected begin(): void {
    if (this.started) return this.keepIn();
    this.started = true;
    const { hero } = this.host.world;
    if (!this.here) return this.whole();
    this.zoom = Math.max(Math.min(this.w / this.wide, this.h / this.high), Math.min(13, this.w / 62));
    this.x = hero.x;
    this.y = hero.y;
    this.keepIn();
  }
  /** Map and veil in one picture. Only made again when something new was seen. */
  private picture(): { canvas: HTMLCanvasElement; k: number } | null {
    // A large city is painted bit by bit. Until it is there one sees paper, and the signs on it
    const sheet = areaSheetSoon(this.map, 14);
    if (!sheet) {
      this.wake();
      return null;
    }
    if (this.veil.update() || !this.shown) {
      const c = (this.shown ??= document.createElement('canvas'));
      c.width = sheet.canvas.width;
      c.height = sheet.canvas.height;
      const g = c.getContext('2d')!;
      const cell = tuning.map.cell * sheet.k;
      g.drawImage(this.veil.canvas, 0, 0, this.explored.w * cell, this.explored.h * cell);
      g.globalCompositeOperation = 'source-in';
      g.drawImage(sheet.canvas, 0, 0);
    }
    return { canvas: this.shown, k: sheet.k };
  }
  /** Everything that has a sign on this map. */
  spots(): Spot[] {
    const { journal, world } = this.host;
    const list: Spot[] = [...(journal.notes.get(this.area) ?? [])];
    if (this.here) for (const m of world.marks) if (m.kind !== 'done') list.push({ id: `mark-${m.x}-${m.y}`, name: m.name ?? t(`map.mark.${m.kind}`), kind: MARK_SIGNS[m.kind] ?? m.kind, x: m.x, y: m.y, r: m.r });
    for (const [i, p] of (journal.pins.get(this.area) ?? []).entries()) list.push({ id: `pin-${i}`, name: t('map.pin'), kind: 'pin', x: p.x, y: p.y, pin: true });
    return list;
  }
  protected paint(g: CanvasRenderingContext2D): void {
    const tile = paperTile();
    g.imageSmoothingEnabled = true;
    const paper = g.createPattern(tile, 'repeat')!;
    paper.setTransform(new DOMMatrix().translate(-this.x * this.zoom, -this.y * this.zoom));
    g.fillStyle = paper;
    g.fillRect(0, 0, this.w, this.h);
    const picture = this.picture();
    if (picture) this.under2(g, picture.canvas, picture.k);
    if (this.here) redden(g, this.host.world.taken, (x, y) => this.at(x, y), this.zoom);
    // A thin frame: this is where the map ends
    const [a, b] = [this.at(0, 0), this.at(this.wide, this.high)];
    g.strokeStyle = 'rgb(90 56 34 / 55%)';
    g.lineWidth = 2;
    g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    const s = Math.min(1.5, 0.85 + this.zoom * 0.045);
    const beat = 0.5 + 0.5 * Math.sin(this.time * 4);
    for (const q of this.spots().sort((p, r) => p.y - r.y)) {
      const p = this.at(q.x, q.y);
      if (p.x < -40 || p.y < -40 || p.x > this.w + 40 || p.y > this.h + 40) continue;
      if (this.chosen?.id === q.id) {
        g.beginPath();
        g.arc(p.x, p.y, 17 * s, 0, 7);
        g.strokeStyle = '#c02a3a';
        g.lineWidth = 2.5;
        g.stroke();
      }
      if (q.r) {
        // Somewhere in here
        g.beginPath();
        g.arc(p.x, p.y, q.r * this.zoom, 0, 7);
        g.fillStyle = 'rgb(224 140 32 / 22%)';
        g.strokeStyle = 'rgb(160 84 20 / 70%)';
        g.lineWidth = 2;
        g.fill();
        g.stroke();
      }
      const lit = q.kind === 'stone' && !this.host.journal.stones.has(`${this.area}/${q.id}`) ? 'stone_off' : q.kind;
      sign(g, lit, p.x, p.y, s * (q.kind === 'quest' || q.kind === 'quest_end' || q.kind === 'goal' || q.kind === 'rescue' ? 1 + beat * 0.16 : 1));
      if (!q.pin && (this.zoom > 5 || this.chosen?.id === q.id) && !q.id.startsWith('mark-')) words(g, q.name, p.x, p.y + 18 * s, 13 * Math.min(1.2, s));
    }
    if (this.here) {
      const { world } = this.host;
      const b2 = world.beacon;
      if (b2) {
        const p = this.at(b2.x, b2.y);
        g.beginPath();
        g.arc(p.x, p.y, 9 + beat * 5, 0, 7);
        g.strokeStyle = '#e0a020';
        g.lineWidth = 3;
        g.stroke();
      }
      // The hero, and the way they look
      const { hero } = world;
      const p = this.at(hero.x, hero.y);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(hero.angle + Math.PI / 2);
      g.scale(1.3, 1.3);
      g.beginPath();
      g.moveTo(0, -12);
      g.lineTo(8, 9);
      g.lineTo(0, 4.5);
      g.lineTo(-8, 9);
      g.closePath();
      g.fillStyle = '#1fb8a0';
      g.strokeStyle = '#0c2a28';
      g.lineWidth = 2.4;
      g.stroke();
      g.fill();
      g.restore();
    }
    // Where a controller or the Enter key would touch the map
    if (document.body.classList.contains('usingpad')) {
      g.strokeStyle = '#7a1c14';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(this.w / 2 - 12, this.h / 2); g.lineTo(this.w / 2 + 12, this.h / 2);
      g.moveTo(this.w / 2, this.h / 2 - 12); g.lineTo(this.w / 2, this.h / 2 + 12);
      g.stroke();
    }
  }
  protected tap(p: Point): void {
    let best: Spot | null = null;
    let near = 24 / this.zoom;
    for (const s of this.spots()) {
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < near) [near, best] = [d, s];
    }
    this.chosen = best;
    this.pick(best);
    this.wake();
  }
  /** A pin where the middle of the screen is, or where somebody has touched the map with the pin in hand. */
  pin(p: Point = { x: this.x, y: this.y }): void {
    this.host.journal.pin(this.area, p);
    this.chosen = null;
    this.pick(null);
    this.wake();
  }
  home(): void {
    const { hero } = this.host.world;
    if (this.here) this.goTo(hero.x, hero.y, Math.max(this.zoom, 9));
    else this.whole();
  }
}

/** The map of the hero: the area they are in, and behind it the whole continent as cards. */
export class MapScreen {
  readonly el = h('div', { class: 'screen mapscreen' });
  private chart: AreaChart | null = null;
  private pinning = false;
  constructor(private readonly host: MapHost) {
    this.area(host.world.map.data.id);
  }

  dispose(): void {
    this.chart?.dispose();
  }
  private bar(title: string, note: string, ...tools: (HTMLElement | null)[]): HTMLElement {
    return h('div', { class: 'mapbar' }, h('div', { class: 'mapname' }, h('b', {}, title), h('small', {}, note)), h('div', { class: 'maptools' }, ...tools, this.host.back ? h('button', { class: 'btn', type: 'button', 'data-back': '1', 'data-key': 'map-close', onclick: () => this.host.back!() }, t('close')) : null));
  }
  private tool(name: string, sign2: Node | string, act: () => void, on = false, extra: Record<string, string> = {}): HTMLElement {
    return h('button', { class: `btn icon-btn ${on ? 'on' : ''}`, type: 'button', 'aria-label': t(`map.${name}`), title: t(`map.${name}`), 'data-key': `map-${name}`, onclick: act, ...extra }, sign2);
  }

  // ---- One area ----

  area(id: string): void {
    const { host } = this;
    this.chart?.dispose();
    this.pinning = false;
    const here = host.world.map.data.id === id;
    const map = here ? host.world.map : host.load(id);
    const explored = here ? host.explored : host.journal.explored(id, map.w, map.h);
    const share = explored.share((x, y) => !map.blocks(x, y));
    host.journal.share.set(id, share);
    const info = h('div', { class: 'mapinfo' });
    const chart = (this.chart = new AreaChart(this.el, host, id, map, explored, (s) => this.info(info, id, s)));
    const region = regionOf(id);
    const siblings = region?.areas.filter((a) => host.journal.has(a)) ?? [];
    const pin = this.tool('pinTool', icon('pin'), () => {
      this.pinning = !this.pinning;
      pin.classList.toggle('on', this.pinning);
      if (this.pinning) host.say(t(document.body.classList.contains('usingpad') ? 'map.pinHow.pad' : 'map.pinHow'));
    });
    const tap = (chart as unknown as { tap: (p: Point) => void }).tap.bind(chart);
    (chart as unknown as { tap: (p: Point) => void }).tap = (p) => {
      if (!this.pinning) return tap(p);
      this.pinning = false;
      pin.classList.remove('on');
      chart.pin(p);
    };
    const legend = this.legend();
    this.el.replaceChildren(
      chart.canvas,
      this.bar(host.name(id), t('map.share', { n: Math.round(share * 100) }),
        this.tool('continent', icon('map'), () => this.continent()), this.tool('out', '−', () => chart.step(1 / 1.45)), this.tool('in', '+', () => chart.step(1.45)), this.tool('home', icon('person'), () => chart.home()), pin,
        this.tool('legend', '?', () => legend.classList.toggle('open'))),
      siblings.length > 1 ? h('div', { class: 'maptabs', role: 'tablist' }, ...siblings.map((a) => h('button', { class: `btn stab ${a === id ? 'on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(a === id), 'data-key': `area-${a}`, onclick: () => this.area(a) }, host.name(a)))) : h('span', {}),
      info, legend,
    );
    const base = chart.key.bind(chart);
    chart.key = (code) => {
      if (code === 'KeyP') return chart.pin(), true;
      if (code === 'KeyL') return legend.classList.toggle('open'), true;
      if (code === 'KeyC' || code === 'Backspace') return this.continent(), true;
      if (code === 'KeyH' || code === 'Home') return chart.home(), true;
      return base(code);
    };
    const press = chart.button.bind(chart);
    chart.button = (b) => {
      if (b === 'x') return chart.pin(), true;
      if (b === 'y') return this.continent(), true;
      if (b === 'a' && !info.classList.contains('open')) return press(b);
      if (b === 'a') {
        const go = info.querySelector<HTMLElement>('.btn.crimson');
        if (go) go.click();
        else tap({ x: chart.x, y: chart.y });
        return true;
      }
      return press(b);
    };
  }
  private info(box: HTMLElement, area: string, s: Spot | null): void {
    box.classList.toggle('open', !!s);
    if (!s) return void box.replaceChildren();
    const { host } = this;
    const lit = host.journal.stones.has(`${area}/${s.id}`);
    const act = s.pin
      ? button(t('map.pinOut'), () => this.chart?.pin(s))
      : s.kind === 'stone' && lit
        ? host.travel
          ? button(t('map.travel'), () => host.travel!(area, s.id), 'crimson')
          : h('em', {}, host.whyNot)
        : null;
    box.replaceChildren(h('b', {}, s.name), h('p', {}, t(s.kind === 'stone' && !lit ? 'map.kind.stone_off' : `map.kind.${s.kind}`)), act ?? '');
  }
  private legend(): HTMLElement {
    const box = h('div', { class: 'maplegend' }, h('b', {}, t('map.legend')));
    for (const k of ['stone', 'village', 'shop', 'quest', 'quest_end', 'rescue', 'camp', 'shrine', 'tower', 'gate', 'exit', 'boss', 'danger', 'goal', 'pin']) {
      const c = h('canvas', {});
      c.width = c.height = 52;
      const g = c.getContext('2d')!;
      sign(g, k, 26, 27, 2);
      box.append(h('div', {}, c, h('span', {}, t(`map.legend.${k}`))));
    }
    return box;
  }

  // ---- The whole continent ----

  continent(): void {
    const { host } = this;
    this.chart?.dispose();
    this.chart = null;
    const now = host.world.map.data.id;
    const found = atlas.regions.filter((r) => r.areas.some((a) => host.journal.has(a)));
    const picture = h('canvas', { class: 'landpic' });
    const card = (r: AtlasRegion): HTMLElement => {
      const p = placeOf(r);
      const seen = r.areas.filter((a) => host.journal.has(a));
      const share = r.areas.reduce((n, a) => n + (host.journal.share.get(a) ?? 0), 0) / r.areas.length;
      const here = r.areas.includes(now);
      const fill = h('i', {});
      fill.style.width = `${Math.round(share * 100)}%`;
      const el = h('button', { class: `btn landcard ${share > 0.94 ? 'whole' : ''} ${here ? 'here' : ''}`, type: 'button', 'data-key': `region-${r.id}`, onclick: () => this.area(here ? now : ([...host.journal.route].reverse().find((a) => seen.includes(a)) ?? seen[0]!)) },
        p?.flag ? crest(p.flag as FlagKind) : icon('map'),
        h('b', {}, p?.name ?? r.name ?? ''), host.danger && r.areas.includes(host.danger) ? h('em', { class: 'riftnote' }, t('rift.here')) : '',
        h('small', {}, here ? t('map.here') : t('map.areas', { n: seen.length, all: r.areas.length })),
        h('span', { class: 'sharebar' }, fill), h('em', {}, `${Math.round(share * 100)}%`));
      const light = (): void => draw(r.id);
      el.addEventListener('focus', light);
      el.addEventListener('pointerenter', light);
      return el;
    };
    const draw = (lit = ''): void => {
      const box = picture.getBoundingClientRect();
      if (!box.width) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      picture.width = box.width * dpr;
      picture.height = box.height * dpr;
      const g = picture.getContext('2d')!;
      g.scale(dpr, dpr);
      const sheet = worldSheet();
      // The part of the world where the story happens
      const [x0, y0, w0] = [28, 74, 142];
      const k = Math.max(box.width / w0, box.height / 104);
      g.imageSmoothingQuality = 'high';
      g.drawImage(sheet.canvas, -x0 * k - 0, -y0 * k, WORLD_W * k, WORLD_H * k);
      const at = (r: AtlasRegion): Point => {
        const p = placeOf(r);
        return { x: ((p?.x ?? r.x ?? 0) - x0) * k, y: ((p?.y ?? r.y ?? 0) - y0) * k };
      };
      // What nobody has told the hero about lies in the fog
      const fog = document.createElement('canvas');
      fog.width = picture.width;
      fog.height = picture.height;
      const f = fog.getContext('2d')!;
      f.scale(dpr, dpr);
      f.fillStyle = f.createPattern(paperTile(), 'repeat')!;
      f.fillRect(0, 0, box.width, box.height);
      f.globalCompositeOperation = 'destination-out';
      for (const r of found) {
        const p = at(r);
        const R = 21 * k;
        const q = f.createRadialGradient(p.x, p.y, R * 0.35, p.x, p.y, R);
        q.addColorStop(0, 'rgb(0 0 0 / 100%)');
        q.addColorStop(1, 'rgb(0 0 0 / 0%)');
        f.fillStyle = q;
        f.fillRect(p.x - R, p.y - R, R * 2, R * 2);
      }
      g.drawImage(fog, 0, 0, box.width, box.height);
      const way = route(host.journal);
      g.strokeStyle = 'rgb(150 30 24 / 75%)';
      g.lineWidth = 2.4;
      g.setLineDash([7, 6]);
      g.beginPath();
      way.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p.x - x0) * k, (p.y - y0) * k));
      g.stroke();
      g.setLineDash([]);
      for (const r of found) {
        const p = at(r);
        const on = r.id === lit || (!lit && r.areas.includes(now));
        g.beginPath();
        g.arc(p.x, p.y, on ? 9 : 5.5, 0, 7);
        g.fillStyle = r.areas.includes(now) ? '#1fb8a0' : '#c8402c';
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = '#2c1710';
        g.stroke();
        if (on && !r.lair) words(g, placeOf(r)?.name ?? r.name ?? '', p.x, p.y - 20, 17);
      }
      // The three of whom everybody has heard
      if (host.world.map.data.open) for (const r of atlas.regions.filter((q) => q.lair)) {
        const p = at(r);
        sign(g, 'boss', p.x, p.y, 1.25);
        words(g, r.name ?? '', p.x, p.y + 19, 13, 0, '#7a1c14');
      }
    };
    this.el.replaceChildren(
      this.bar(t('map.world'), t('map.found', { n: found.length, all: atlas.regions.length }), this.tool('area', icon('person'), () => this.area(now), false, { 'data-y': '1' })),
      h('div', { class: 'landview' }, picture, h('div', { class: 'landcards scroll' }, ...found.map(card), ...(found.length < atlas.regions.length ? [h('p', { class: 'cnote' }, t('map.more'))] : []))),
    );
    requestAnimationFrame(() => {
      draw();
      this.el.querySelector<HTMLElement>('.landcard.here')?.focus();
    });
  }
}

/** Where the hero has travelled, as points on the map of the world. */
export function route(journal: Journal): Point[] {
  const out: Point[] = [];
  let last = '';
  for (const a of journal.route) {
    const id = atlas.routes[a];
    if (!id || id === last) continue;
    last = id;
    const p = atlas.places.find((q) => q.id === id);
    if (p) out.push({ x: p.x, y: p.y });
  }
  return out;
}

const crests = new Map<string, HTMLCanvasElement>();
/** The sign of a people on its colours, small. */
export function crest(kind: FlagKind, size = 30): HTMLCanvasElement {
  const key = kind;
  let c = crests.get(key);
  if (!c) {
    const { w, h: hh, at } = flagSign(kind);
    c = document.createElement('canvas');
    c.width = w + 8;
    c.height = hh + 8;
    const g = c.getContext('2d')!;
    g.fillStyle = { empire: '#5c2c96', crimson: '#8a2034', aeriador: '#2c56b0', brandaria: '#186238', eagle: '#186238', dwarves: '#544a58', sundarians: '#ba8716', silvacin: '#1e1e28', knot: '#184630', demon: '#281016' }[kind];
    g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      const v = at(x, y);
      if (v < 0) continue;
      g.fillStyle = `#${v.toString(16).padStart(6, '0')}`;
      g.fillRect(x + 4, y + 4, 1, 1);
    }
    crests.set(key, c);
  }
  const copy = h('canvas', { class: 'crest' });
  copy.width = c.width;
  copy.height = c.height;
  copy.getContext('2d')!.drawImage(c, 0, 0);
  copy.style.width = `${size}px`;
  return copy;
}
export { words as mapWords };
