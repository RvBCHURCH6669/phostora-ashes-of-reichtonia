import { frameCap, settings, type Point } from '../core/settings';
import { h } from './dom';

const smooth = (k: number): number => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * c * (c * (c * 6 - 15) + 10);
};

/** The picture of the room, and where a thing in it is on the page. The picture itself is moved, so nothing has to be drawn again for it. */
export interface Eye {
  el: HTMLElement;
  page(x: number, y: number, z: number): Point;
}
/** The map on the table, in metres, and the sheet of paper that takes its place. */
export interface Sheet {
  el: HTMLElement;
  /** The size of the whole world on the page when the sheet fills the screen, and where its middle is, seen from the middle of the screen. */
  size(): { w: number; h: number; x: number; y: number } | null;
}
const TABLE = { half: 2.1, z: 0.835 };
/** Seconds for the way in, for the way out, and for somebody in a hurry. */
const TIME = { in: 3, out: 2, hurry: 0.45 };

/**
 * One single move from the room into the map: the camera falls toward the table, and on the way the painted table turns
 * into the sheet of paper that lies on it. Both are only pushed about by the browser, which costs next to nothing. Both follow the same curve, so nobody can say when it happened. Backwards it is the way out.
 */
export class Dive {
  /** 0 is the room, 1 is the map. */
  k = 0;
  private way: 1 | -1 = 1;
  private time = TIME.in;
  private e = 0;
  private full = 0;
  /** The middle of the page. Asked for once, because every question costs a little. */
  private mid: Point | null = null;
  constructor(private readonly eye: Eye, private readonly at: Point, private readonly sheet: Sheet, private readonly layers: { dusk: HTMLElement; gleam: HTMLElement }, private readonly motes: Motes) {}

  turn(way: 1 | -1): void {
    this.way = way;
    this.mid = null;
    this.time = way > 0 ? TIME.in : TIME.out;
  }
  hurry(): void {
    this.time = TIME.hurry;
  }
  /** Seconds between two pictures of the room. A weak device holds its breath for this one move, and keeps the move smooth. */
  get pace(): number {
    if (settings.quality !== 'high') return Infinity;
    return this.e < 0.4 ? 0.03 : 0.1;
  }
  /** Everything stands where it stood. */
  clear(): void {
    Object.assign(this.eye.el.style, { transform: '', imageRendering: '' });
  }
  /** One picture further. True when it has arrived. */
  step(dt: number): boolean {
    const size = this.sheet.size();
    if (!size) return false;
    const { eye, at } = this;
    const spot = (): { x: number; y: number; w: number; h: number } => {
      const [l, r] = [eye.page(at.x - TABLE.half, at.y, TABLE.z), eye.page(at.x + TABLE.half, at.y, TABLE.z)];
      const [t, b] = [eye.page(at.x, at.y - TABLE.half, TABLE.z), eye.page(at.x, at.y + TABLE.half, TABLE.z)];
      return { x: (l.x + r.x) / 2, y: (t.y + b.y) / 2, w: r.x - l.x, h: b.y - t.y };
    };
    // How near one has to go until the map on the table is as large as the one on the paper
    const on = spot();
    this.full ||= Math.max(1.1, size.w / on.w);
    this.k = Math.max(0, Math.min(1, this.k + (this.way * Math.min(dt, 0.1)) / this.time));
    const was = this.e;
    const e = (this.e = smooth(this.k));
    const grown = this.full ** e;
    const { x: mx, y: my } = (this.mid ??= { x: innerWidth / 2, y: innerHeight / 2 });
    // The table comes to the middle of the picture as it grows
    const pull = 1 - 1 / grown;
    const s = { x: on.x + (mx - on.x) * pull, y: on.y + (my - on.y) * pull, w: on.w * grown, h: on.h * grown };
    const room = eye.el.style;
    room.transformOrigin = '0 0';
    room.imageRendering = 'pixelated';
    room.transform = e <= 0 ? '' : `translate3d(${(s.x - on.x * grown).toFixed(2)}px, ${(s.y - on.y * grown).toFixed(2)}px, 0) scale(${grown.toFixed(5)})`;
    const flat = smooth((e - 0.52) / 0.48);
    const sx = s.w / size.w;
    const sy = (s.h / size.h) * (1 - flat) + sx * flat;
    const x = (s.x - mx) * (1 - flat) - size.x * sx * (1 - flat);
    const y = (s.y - my) * (1 - flat) - size.y * sy * (1 - flat);
    const { style } = this.sheet.el;
    const there = this.k >= 1;
    style.transform = there ? '' : `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(5)}, ${sy.toFixed(5)})`;
    style.opacity = String(smooth((e - 0.3) / 0.3));
    // Round like the table at first. The edge opens until all of the sheet is there
    const open = there ? '' : `${(100 + 90 * smooth((e - 0.6) / 0.38)).toFixed(1)}% ${(100 + 90 * smooth((e - 0.6) / 0.38)).toFixed(1)}%`;
    style.setProperty('-webkit-mask-size', open);
    style.setProperty('mask-size', open);
    this.layers.dusk.style.opacity = String(smooth(e / 0.7));
    this.layers.gleam.style.opacity = (Math.sin(Math.PI * Math.min(1, e * 0.94)) ** 2 * 0.85 + (e > 0.5 ? 0.16 : 0) * smooth((e - 0.5) * 2)).toFixed(3);
    this.motes.k = smooth(e * 1.6);
    this.motes.rush += (e - was) * 2.4;
    return this.way > 0 ? there : this.k <= 0;
  }
}

/** Dust in the light of the candles. It hangs in the air, and when the camera moves, it flies past. */
export class Motes {
  readonly el = h('canvas', { class: 'motes' });
  /** How much of it one sees. */
  k = 0;
  /** How far the camera has just moved forward, or backward. */
  rush = 0;
  private readonly all: { x: number; y: number; z: number; a: number; s: number }[] = [];
  private readonly dot = document.createElement('canvas');
  private last = 0;
  private there = false;
  private time = 0;
  private asked = 0;
  constructor() {
    const d = this.dot;
    d.width = d.height = 32;
    const g = d.getContext('2d')!;
    const soft = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    soft.addColorStop(0, 'rgb(255 240 200 / 95%)');
    soft.addColorStop(0.3, 'rgb(255 222 160 / 55%)');
    soft.addColorStop(1, 'rgb(255 200 120 / 0%)');
    g.fillStyle = soft;
    g.fillRect(0, 0, 32, 32);
    const many = { low: 24, medium: 44, high: 80 }[settings.quality];
    for (let i = 0; i < many; i++) this.all.push({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: 0.25 + Math.random() * 1.5, a: Math.random() * 7, s: 0.6 + Math.random() * 0.8 });
    requestAnimationFrame((t) => this.frame(t));
  }
  private frame(now: number): void {
    const { el } = this;
    if (this.there && !el.isConnected) return;
    requestAnimationFrame((t) => this.frame(t));
    if (!el.isConnected) return;
    this.there = true;
    // No faster than the game itself
    const cap = frameCap();
    if (cap && now - this.last < 1000 / cap - 4) return;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016;
    this.last = now;
    this.time += dt;
    // A third as fine as the screen: dust has no edges. Its size is asked for now and then, not for every picture
    if (this.asked-- <= 0) {
      this.asked = 40;
      const [w, tall] = [Math.ceil(el.offsetWidth / 3), Math.ceil(el.offsetHeight / 3)];
      if (el.width !== w || el.height !== tall) [el.width, el.height] = [w, tall];
    }
    const { width: w, height: tall } = el;
    const g = el.getContext('2d')!;
    g.clearRect(0, 0, w, tall);
    const gone = this.rush;
    this.rush = 0;
    if (this.k <= 0.01) return;
    for (const m of this.all) {
      m.a += dt * 0.5;
      m.x += (Math.sin(m.a * 1.3) * 0.016 + 0.01) * dt * m.s * 2;
      m.y += (Math.cos(m.a) * 0.014 - 0.012) * dt * m.s * 2;
      m.z -= gone;
      // Whatever has flown past comes again from far away, or the other way round
      if (m.z < 0.12 || m.z > 1.8) {
        m.z = m.z < 0.12 ? m.z + 1.6 : m.z - 1.6;
        m.x = Math.random() * 2 - 1;
        m.y = Math.random() * 2 - 1;
      }
      if (m.x > 1.1) m.x = -1.1;
      if (m.y < -1.1) m.y = 1.1;
      const [x, y] = [w * (0.5 + (m.x * 0.62) / m.z), tall * (0.5 + (m.y * 0.62) / m.z)];
      const r = (Math.min(5, 1.1 / m.z) * m.s * tall) / 110;
      if (x < -r || y < -r || x > w + r || y > tall + r) continue;
      // The larger it is, the fainter: it is too near to be sharp
      g.globalAlpha = this.k * Math.min(0.8, 0.7 * Math.min(1, m.z * 1.3)) * (0.55 + 0.45 * Math.sin(this.time * 0.9 + m.a * 3)) * Math.min(1, (1.8 - m.z) * 3);
      g.drawImage(this.dot, x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }
}
