import type { FlagKind } from '../art/flags';
import { worldSheet, WORLD_H, WORLD_W } from '../art/parchment';
import type { Journal } from '../core/journal';
import type { Point } from '../core/settings';
import { t } from '../core/strings';
import { Chart } from './chart';
import { Dive, Motes, type Eye } from './dive';
import { h } from './dom';
import { icon } from './icons';
import { atlas, crest, mapWords as words, route, type AtlasPlace } from './mapscreen';

export interface AtlasHost {
  journal: Journal;
  flags: Record<string, unknown>;
  back(): void;
}

const flags = new Map<string, HTMLCanvasElement>();
/** A small flag on a pin, as generals put them on a table. */
function pennant(g: CanvasRenderingContext2D, kind: string, x: number, y: number, s: number, lift: number): void {
  let c = flags.get(kind);
  if (!c) flags.set(kind, (c = crest(kind as FlagKind)));
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgb(40 20 10 / 35%)';
  g.beginPath();
  g.ellipse(5, 1, 9, 3, 0, 0, 7);
  g.fill();
  g.strokeStyle = '#3a2014';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -34 - lift);
  g.stroke();
  g.fillStyle = '#e8c060';
  g.beginPath();
  g.arc(0, -35 - lift, 2.6, 0, 7);
  g.fill();
  g.imageSmoothingEnabled = false;
  g.drawImage(c, 1, -33 - lift, 24, 22);
  g.strokeRect(1, -33 - lift, 24, 22);
  g.restore();
}

/** The great map on the table of the council: the whole known world, to be walked over with a finger. */
class WorldChart extends Chart {
  chosen: AtlasPlace | null = null;
  private started = false;
  constructor(el: HTMLElement, private readonly host: AtlasHost, private readonly pick: (p: AtlasPlace | null) => void) {
    super(el, WORLD_W, WORLD_H);
  }
  known(p: AtlasPlace): boolean {
    return p.known.some((k) => k === 'always' || this.host.journal.has(k));
  }
  protected override get limits(): [number, number] {
    // Never so far away that the table shows
    const fill = Math.max(this.w / this.wide, this.h / this.high);
    return [fill, fill * 6];
  }
  protected override keepIn(): void {
    super.keepIn();
    const [hw, hh] = [this.w / 2 / this.zoom, this.h / 2 / this.zoom];
    this.x = Math.min(this.wide - hw, Math.max(hw, this.x));
    this.y = Math.min(this.high - hh, Math.max(hh, this.y));
  }
  protected begin(): void {
    if (this.started) return this.keepIn();
    this.started = true;
    Object.assign(this, this.home);
  }
  /** The whole world, as large as the screen. */
  private get home(): { zoom: number; x: number; y: number } {
    const zoom = this.limits[0];
    const half = this.h / 2 / zoom;
    return { zoom, x: this.wide / 2, y: Math.min(this.high - half, Math.max(half, this.high * 0.55)) };
  }
  /** Back to the whole world. It is painted once, and the browser moves it there from wherever one was. */
  goHome(): void {
    this.chosen = null;
    const { x, y, zoom } = this.home;
    const { style } = this.canvas;
    const from = `translate(${((x - this.x) * this.zoom).toFixed(1)}px, ${((y - this.y) * this.zoom).toFixed(1)}px) scale(${(this.zoom / zoom).toFixed(4)})`;
    this.jump(x, y, zoom);
    style.transform = from;
    void this.canvas.offsetWidth;
    style.transition = 'transform 0.7s ease-in-out';
    style.transform = 'none';
  }
  /** How large the world is on the page then, and where its middle is. Nothing before the first picture of it is painted. */
  get span(): { w: number; h: number; x: number; y: number } | null {
    if (!this.started) return null;
    const { x, y, zoom } = this.home;
    return { w: this.wide * zoom, h: this.high * zoom, x: (this.wide / 2 - x) * zoom, y: (this.high / 2 - y) * zoom };
  }
  /** What does not move: the land, the sea and their names. Kept as long as nobody moves the map, and for the next time. */
  private static readonly still = h('canvas');
  private static kept = '';
  private soft: CanvasGradient | null = null;
  private before = '';
  private ground(g: CanvasRenderingContext2D): void {
    const sheet = worldSheet();
    this.under2(g, sheet.canvas, sheet.k);
    const k = this.zoom;
    for (const l of atlas.lands) words(g, l.name, ...this.pair(l.x, l.y), k * 3.6 * l.size, l.turn, 'rgb(74 36 20 / 82%)', k * 0.7 * l.size);
    for (const l of atlas.seas) words(g, l.name, ...this.pair(l.x, l.y), k * 3.1 * l.size, l.turn, '#1f4c5c', k * 0.25);
  }
  /** Fog is soft, so a quarter of the points is enough for it. */
  private readonly fog = h('canvas');
  private readonly puff = h('canvas', { width: 64, height: 64 });
  /** Paints everything once before anybody wants to see it, so that the way to the table begins at once. */
  warm(): void {
    [this.w, this.h, this.dpr] = [innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1)];
    [this.canvas.width, this.canvas.height] = [Math.round(this.w * this.dpr), Math.round(this.h * this.dpr)];
    this.begin();
    for (let i = 0; i < 2; i++) this.paintNow();
    this.dispose();
  }
  /** Where the names stand depends on how near one looks. */
  protected paint(g: CanvasRenderingContext2D): void {
    const k = this.zoom;
    const now = [this.x, this.y, k, this.w, this.h, this.dpr].join(' ');
    const own = WorldChart;
    const { still } = own;
    if (own.kept !== now && this.before === now) {
      // Twice at the same place: from now on it is worth keeping
      [still.width, still.height] = [this.canvas.width, this.canvas.height];
      const s = still.getContext('2d')!;
      s.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ground(s);
      own.kept = now;
    }
    this.before = now;
    if (own.kept === now) g.drawImage(still, 0, 0, this.w, this.h);
    else this.ground(g);
    for (const [x, y] of atlas.whirls) {
      const p = this.at(x, y);
      g.strokeStyle = 'rgb(30 70 86 / 75%)';
      g.lineWidth = Math.max(1, k * 0.22);
      g.beginPath();
      for (let i = 0; i < 40; i++) {
        const a = i * 0.42 - this.time * 0.7;
        const r = i * 0.085 * k;
        g.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.62);
      }
      g.stroke();
    }
    // The way that was travelled, dot by dot
    const way = route(this.host.journal);
    if (way.length > 1) {
      g.strokeStyle = 'rgb(170 30 24 / 85%)';
      g.lineWidth = Math.max(2, k * 0.42);
      g.setLineDash([k * 1.4, k * 1.1]);
      g.lineDashOffset = -this.time * k * 1.2;
      g.beginPath();
      way.forEach((q, i) => {
        const p = this.at(q.x, q.y);
        if (!i) return g.moveTo(p.x, p.y);
        const o = this.at(way[i - 1]!.x, way[i - 1]!.y);
        // Over the sea nobody sails in a straight line
        g.quadraticCurveTo((o.x + p.x) / 2 + (p.y - o.y) * 0.16, (o.y + p.y) / 2 - (p.x - o.x) * 0.16, p.x, p.y);
      });
      g.stroke();
      g.setLineDash([]);
    }
    // Fog over what nobody may know. The coast shows through it, and no more
    const { fog, puff } = this;
    const [fw, fh] = [Math.ceil(this.w / 3), Math.ceil(this.h / 3)];
    if (fog.width !== fw || fog.height !== fh) [fog.width, fog.height] = [fw, fh];
    const f = fog.getContext('2d')!;
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, fw, fh);
    f.scale(fw / this.w, fh / this.h);
    if (!this.soft) {
      const p = puff.getContext('2d')!;
      this.soft = p.createRadialGradient(32, 32, 0, 32, 32, 32);
      this.soft.addColorStop(0, 'rgb(250 246 236 / 46%)');
      this.soft.addColorStop(1, 'rgb(250 246 236 / 0%)');
      p.fillStyle = this.soft;
      p.fillRect(0, 0, 64, 64);
    }
    for (const m of atlas.mist) {
      const [X, Y] = this.pair(m.x, m.y);
      const veil = f.createRadialGradient(0, 0, 0.2, 0, 0, 1);
      veil.addColorStop(0, 'rgb(238 232 216 / 78%)');
      veil.addColorStop(0.72, 'rgb(232 226 210 / 74%)');
      veil.addColorStop(1, 'rgb(228 220 200 / 0%)');
      f.save();
      f.translate(X, Y);
      f.scale(m.rx * k * 1.16, m.ry * k * 1.16);
      f.fillStyle = veil;
      f.fillRect(-1, -1, 2, 2);
      f.restore();
      for (let i = 0; i < 26; i++) {
        // Banks that drift slowly round, each at its own pace
        const a = i * 2.4 + this.time * (0.018 + (i % 5) * 0.005);
        const r = Math.sqrt((i + 0.5) / 26) * 1.02;
        const [x, y] = [X + Math.cos(a) * r * m.rx * k, Y + Math.sin(a) * r * m.ry * k];
        const s = (9 + (i % 4) * 3.4) * k;
        f.drawImage(puff, x - s, y - s, s * 2, s * 2);
      }
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(fog, 0, 0, this.w, this.h);
    for (const m of atlas.mist) words(g, m.name, ...this.pair(m.x, m.y), k * 5 * m.size, m.turn, 'rgb(84 74 96 / 88%)', k * 0.8);
    const near = k > 7.5;
    const s = Math.min(1.5, 0.55 + k * 0.05);
    for (const q of [...atlas.places].sort((a, b) => a.y - b.y)) {
      const p = this.at(q.x, q.y);
      if (p.x < -60 || p.y < -60 || p.x > this.w + 60 || p.y > this.h + 80) continue;
      const on = this.chosen?.id === q.id;
      if (q.kind === 'mist') continue;
      if (!this.known(q)) {
        g.beginPath();
        g.arc(p.x, p.y, 9 * s, 0, 7);
        g.fillStyle = on ? '#c8a878' : 'rgb(200 172 124 / 80%)';
        g.strokeStyle = 'rgb(74 46 28 / 70%)';
        g.lineWidth = 1.6;
        g.fill();
        g.stroke();
        words(g, '?', p.x, p.y + 1, 14 * s);
        continue;
      }
      if (on) {
        g.beginPath();
        g.arc(p.x, p.y, 15 * s + Math.sin(this.time * 4) * 2, 0, 7);
        g.strokeStyle = '#c02a3a';
        g.lineWidth = 3;
        g.stroke();
      }
      if (q.kind !== 'land') this.town(g, q.kind, p, s);
      else if (!q.flag) continue;
      if (q.flag) pennant(g, q.flag, p.x + (q.kind === 'land' ? 0 : 10 * s), p.y, s * (on ? 1.18 : 1), on ? 3 : 0);
      if (q.kind !== 'land' && (near || q.kind === 'capital' || on)) words(g, q.name, p.x, p.y + 17 * s, 14 * Math.min(1.5, s * 1.05), 0, '#2c1710');
    }
  }
  private pair(x: number, y: number): [number, number] {
    const p = this.at(x, y);
    return [p.x, p.y];
  }
  private town(g: CanvasRenderingContext2D, kind: string, p: Point, s: number): void {
    g.save();
    g.translate(p.x, p.y);
    g.scale(s, s);
    g.strokeStyle = '#2c1710';
    g.lineWidth = 1.5;
    const house = (x: number, w: number, tall: number, roof: string): void => {
      g.fillStyle = '#e8d4a8';
      g.fillRect(x - w / 2, -tall, w, tall);
      g.strokeRect(x - w / 2, -tall, w, tall);
      g.beginPath();
      g.moveTo(x - w / 2 - 1.5, -tall);
      g.lineTo(x, -tall - w * 0.8);
      g.lineTo(x + w / 2 + 1.5, -tall);
      g.closePath();
      g.fillStyle = roof;
      g.fill();
      g.stroke();
    };
    const red = '#b8462c';
    if (kind === 'capital') { house(-8, 6, 6, red); house(8, 6, 6, red); house(0, 7, 12, '#7a3420'); }
    else if (kind === 'keep' || kind === 'tower') { house(0, kind === 'keep' ? 11 : 6, 10, '#7a7482'); }
    else if (kind === 'isle') { g.beginPath(); g.arc(0, 0, 4.5, 0, 7); g.fillStyle = '#c8d8c0'; g.fill(); g.stroke(); }
    else { house(-4, 6, 5, red); if (kind === 'city') house(4, 6, 8, red); }
    g.restore();
  }
  protected tap(p: Point): void {
    let best: AtlasPlace | null = null;
    let near = 30 / this.zoom;
    for (const q of atlas.places) {
      // The flag can be touched as well as the town under it
      const d = Math.min(Math.hypot(q.x - p.x, q.y - p.y), q.flag ? Math.hypot(q.x + 14 / this.zoom - p.x, q.y - 24 / this.zoom - p.y) : 99) - (q.kind === 'mist' ? 30 : 0);
      if (d < near) [near, best] = [d, q];
    }
    this.choose(best);
  }
  choose(p: AtlasPlace | null): void {
    this.chosen = p;
    this.pick(p);
    if (p) {
      // Beside the words about it, not under them
      const zoom = Math.max(this.zoom, Math.min(this.limits[1], this.limits[0] * 1.9));
      this.goTo(p.x - (this.w * 0.2) / zoom, p.y, zoom);
    }
    this.wake();
  }
  /** From one place to the next, for keys and shoulder buttons that do not want to search. */
  next(by: number): void {
    const list = atlas.places;
    const at = this.chosen ? list.indexOf(this.chosen) : -1;
    this.choose(list[(at + by + list.length) % list.length]!);
  }
}

/** Paints the map while the council chamber is being loaded. */
export function warmAtlas(host: AtlasHost): void {
  new WorldChart(h('div'), host, () => undefined).warm();
}

/** The map in the council chamber, filling the screen. */
export class AtlasScreen {
  readonly el = h('div', { class: 'screen mapscreen atlas' });
  private readonly chart: WorldChart;
  readonly dive: Dive;
  constructor(private readonly host: AtlasHost, eye: Eye, at: Point) {
    const info = (this.words = h('div', { class: 'mapinfo' }));
    const chart = (this.chart = new WorldChart(this.el, host, (p) => this.info(info, p)));
    const tool = (name: string, sign: Node | string, act: () => void): HTMLElement => h('button', { class: 'btn icon-btn', type: 'button', 'aria-label': t(`map.${name}`), title: t(`map.${name}`), onclick: act }, sign);
    const [sheet, dusk, gleam, motes] = [h('div', { class: 'sheet' }, chart.canvas), h('div', { class: 'dusk' }), h('div', { class: 'gleam' }), new Motes()];
    sheet.style.opacity = '0';
    chart.calm = true;
    this.dive = new Dive(eye, at, { el: sheet, size: () => chart.span }, { dusk, gleam }, motes);
    this.el.append(dusk, sheet, gleam, motes.el, h('div', { class: 'mapbar' }, h('div', { class: 'mapname' }, h('b', {}, t('atlas.title')), h('small', {}, t('atlas.line'))), h('div', { class: 'maptools' }, tool('out', '−', () => chart.step(1 / 1.5)), tool('in', '+', () => chart.step(1.5)), tool('nextPlace', icon('command_next'), () => chart.next(1)), h('button', { class: 'btn', type: 'button', 'data-back': '1', onclick: () => host.back() }, t('close')))), info);
    const key = chart.key.bind(chart);
    chart.key = (code) => (code === 'KeyN' || code === 'Tab' ? (chart.next(1), true) : key(code));
    const press = chart.button.bind(chart);
    chart.button = (b) => (b === 'y' ? (chart.next(1), true) : b === 'x' ? (chart.next(-1), true) : press(b));
  }
  private info(box: HTMLElement, p: AtlasPlace | null): void {
    box.classList.toggle('open', !!p);
    if (!p) return void box.replaceChildren();
    if (!this.chart.known(p)) return void box.replaceChildren(h('b', {}, t('atlas.unknown')), h('p', {}, t('atlas.unknown.line')));
    const { journal, flags: told } = this.host;
    const beats = p.beats.filter((b) => journal.has(b.if) || !!told[b.if]);
    box.replaceChildren(...[p.flag ? crest(p.flag as FlagKind, 38) : null, h('b', {}, p.name), h('p', {}, p.text), h('p', { class: 'who' }, h('i', {}, `${t('atlas.who')} `), p.who), ...beats.map((b) => h('p', { class: 'beat' }, b.text))].filter((e) => e !== null));
  }
  private readonly words: HTMLElement;
  /** The camera has arrived: now it can be used. */
  arrive(): void {
    this.el.classList.add('there');
    this.chart.calm = false;
  }
  /** Out of the picture, back up from the table. */
  leave(): void {
    this.el.classList.remove('there');
    this.words.classList.remove('open');
    this.chart.goHome();
    this.chart.calm = true;
    this.dive.turn(-1);
  }
  dispose(): void {
    this.chart.dispose();
  }
}
