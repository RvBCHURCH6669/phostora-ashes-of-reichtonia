import { size } from './size';
import { areaSheetSoon } from '../art/parchment';
import type { World } from '../combat/world';
import { tuning } from '../core/data';
import type { Explored } from '../core/journal';
import type { GameMap } from '../world/map';
import { h } from './dom';
import { redden, sign, Veil, MARK_SIGNS } from './mapscreen';

/** How many metres the small map shows from side to side. */
const SPANS = [24, 36, 56, 84, 124] as const;
/** Things that stay where they are and help to find the way: what they are on the ground, and their sign. */
const LANDMARKS: Record<string, string> = { waystone: 'stone', trader: 'shop', campfire: 'fire' };

/** The small map in the corner: the same drawing as the large one, and the same fog over what nobody has seen. */
export class MiniMap {
  readonly canvas = h('canvas', { class: 'minimap', 'aria-hidden': 'true' });
  private at = 2;
  private marks: { kind: string; x: number; y: number }[] = [];
  private map: GameMap | null = null;
  private veil: Veil | null = null;
  private next = 0;
  private trail: { x: number; y: number }[] = [];
  private readonly part = document.createElement('canvas');

  /** A new place. */
  show(map: GameMap, explored: Explored): void {
    this.map = map;
    this.veil = new Veil(explored);
    this.trail = [];
    this.next = 0;
    // Gates, stones and traders, once for every place
    this.marks = map.data.objects.flatMap((o) => {
      const kind = LANDMARKS[o.type] ?? (o.type === 'building' && (o.style === 'gate' || o.style === 'arch') ? 'gate' : '');
      return kind ? [{ kind, x: o.x + (o.type === 'building' ? Number(o.w) / 2 : 0), y: o.y - (o.type === 'building' ? Number(o.d) / 2 : 0) }] : [];
    });
    if (map.fort) for (const w of map.fort.walls) for (const g of w.gates) this.marks.push({ kind: 'gate', ...map.fort.at((w.from + w.to) / 2, (g * Math.PI) / 180) });
  }
  /** How near the small map looks, for the save: 0 is the nearest. */
  get level(): number {
    return this.at;
  }
  set level(n: number) {
    this.at = Math.min(SPANS.length - 1, Math.max(0, Math.round(n)));
    this.next = 0;
  }
  get span(): number {
    return SPANS[this.at]!;
  }
  /** Nearer or farther. Without a direction it goes round. */
  zoom(by = 0): void {
    this.at = by ? Math.min(SPANS.length - 1, Math.max(0, this.at + by)) : (this.at + SPANS.length - 1) % SPANS.length;
    this.next = 0;
  }

  update(world: World, dt: number): void {
    const { hero } = world;
    const last = this.trail.at(-1);
    if (!last || Math.hypot(last.x - hero.x, last.y - hero.y) > 1.6) {
      this.trail.push({ x: hero.x, y: hero.y });
      if (this.trail.length > 240) this.trail.splice(1, 1);
    }
    if ((this.next -= dt) > 0) return;
    this.next = 0.12;
    this.draw(world);
  }

  private draw(world: World): void {
    const { map, veil, canvas: c } = this;
    if (!map || !veil || !c.isConnected) return;
    const n = Math.round(Math.min(2, (devicePixelRatio || 1) * size.zoom) * (c.clientWidth || 84));
    if (c.width !== n) c.width = c.height = this.part.width = this.part.height = n;
    const { hero } = world;
    const k = n / this.span;
    // A few milliseconds in every picture until it is there. Until then only the signs are shown
    const sheet = areaSheetSoon(map, 4);
    if (!sheet) this.next = 0;
    const [x0, y0] = [hero.x - this.span / 2, hero.y - this.span / 2];
    veil.update();
    // The piece of the map around the hero, cut out by what was seen
    const p = this.part.getContext('2d')!;
    p.globalCompositeOperation = 'copy';
    p.imageSmoothingEnabled = true;
    const cell = tuning.map.cell;
    p.drawImage(veil.canvas, (0 - x0) * k, (0 - y0) * k, veil.of.w * cell * k, veil.of.h * cell * k);
    p.globalCompositeOperation = 'source-in';
    if (sheet) p.drawImage(sheet.canvas, x0 * sheet.k, y0 * sheet.k, this.span * sheet.k, this.span * sheet.k, 0, 0, n, n);
    else {
      p.fillStyle = '#c9b27f';
      p.fillRect(0, 0, n, n);
    }
    const g = c.getContext('2d')!;
    g.fillStyle = '#33241c';
    g.fillRect(0, 0, n, n);
    g.drawImage(this.part, 0, 0);
    redden(g, world.taken, (x, y) => ({ x: (x - x0) * k, y: (y - y0) * k }), k);
    const s = n / 184;
    const on = (x: number, y: number): [number, number] => [(x - x0) * k, (y - y0) * k];
    const dot = (x: number, y: number, r: number, colour: string): void => {
      const [X, Y] = on(x, y);
      if (X < -4 || Y < -4 || X > n + 4 || Y > n + 4) return;
      g.beginPath();
      g.arc(X, Y, r * s + 1.4 * s, 0, 7);
      g.fillStyle = '#1a0c14';
      g.fill();
      g.beginPath();
      g.arc(X, Y, r * s, 0, 7);
      g.fillStyle = colour;
      g.fill();
    };
    const inside = (v: number, edge: number): number => Math.min(n - edge, Math.max(edge, v));
    if (hero.who.people === 'minotaur') {
      // Never lost: the way they came, and where it began
      g.fillStyle = 'rgb(255 226 160 / 75%)';
      for (const q of this.trail) {
        const [X, Y] = on(q.x, q.y);
        g.fillRect(X - s, Y - s, 2 * s, 2 * s);
      }
      const q = this.trail[0];
      if (q) {
        const [X, Y] = on(q.x, q.y);
        g.fillStyle = '#f4c667';
        g.fillRect(inside(X, 7 * s) - 4 * s, inside(Y, 7 * s) - 4 * s, 8 * s, 8 * s);
      }
    }
    // What stands here: only where somebody has been, and only as long as it does not crowd the picture
    for (const m of this.span > 100 ? [] : this.marks) {
      const [X, Y] = on(m.x, m.y);
      if (X < 0 || Y < 0 || X > n || Y > n || !veil.of.has(Math.floor(m.x / cell), Math.floor(m.y / cell))) continue;
      if (m.kind === 'fire') dot(m.x, m.y, 2.6, '#ff9a3c');
      else sign(g, m.kind, X, Y, s * 0.72);
    }
    // Places to go to stay on the map: at its edge, if they are too far away
    for (const m of world.marks) {
      const [X, Y] = on(m.x, m.y);
      const kind = MARK_SIGNS[m.kind] ?? m.kind;
      // Far-away shops and roads do not crowd the edge
      if ((m.kind === 'exit' || m.kind === 'shop' || m.kind === 'quest') && (Math.abs(X - inside(X, 4)) > 1 || Math.abs(Y - inside(Y, 4)) > 1)) continue;
      const beat = m.kind === 'rescue' || m.kind === 'task' ? 1 + 0.18 * Math.sin(world.time * 5) : 1;
      if (m.kind !== 'done') sign(g, kind, inside(X, 11 * s), inside(Y, 11 * s), s * beat);
    }
    const b = world.beacon;
    if (b) {
      const [X, Y] = on(b.x, b.y);
      g.beginPath();
      g.arc(inside(X, 9 * s), inside(Y, 9 * s), (4.5 + Math.sin(world.time * 6)) * s, 0, 7);
      g.fillStyle = '#ffe88a';
      g.strokeStyle = '#1a0c14';
      g.lineWidth = 2 * s;
      g.fill();
      g.stroke();
    }
    const all = world.pet?.aloft || hero.powers.on('wildsight');
    for (const a of world.actors) {
      if (!a.alive || a === hero) continue;
      // Enemies show once they fight or come close. A hawk sees them all
      if (a.team === 'demon' && !all && !a.alert && !a.boss && Math.hypot(a.x - hero.x, a.y - hero.y) > 9) continue;
      dot(a.x, a.y, a.boss ? 6 : a.team === 'folk' || a.team === 'wild' ? 2.2 : 3.2, a.team === 'hero' ? '#8fd0ff' : a.team === 'folk' ? '#fff0c0' : a.team === 'wild' ? '#c8a878' : '#ff3355');
    }
    const [X, Y] = on(hero.x, hero.y);
    g.save();
    g.translate(X, Y);
    g.rotate(hero.angle + Math.PI / 2);
    g.scale(s, s);
    g.beginPath();
    g.moveTo(0, -10);
    g.lineTo(6.5, 7);
    g.lineTo(0, 3.5);
    g.lineTo(-6.5, 7);
    g.closePath();
    g.fillStyle = '#4fe0c8';
    g.strokeStyle = '#0c1a20';
    g.lineWidth = 2.6;
    g.stroke();
    g.fill();
    g.restore();
  }
}
