import type { Point } from '../core/settings';
import { h } from './dom';

/** Which screen belongs to which chart, so that keys and the controller find it. */
export const charts = new WeakMap<Element, Chart>();

/**
 * A map that fills the screen: it can be pushed about and looked at from near and from far, with fingers, with a mouse,
 * with keys and with a controller. What is on it is painted by whoever builds on this.
 */
export abstract class Chart {
  readonly canvas = h('canvas', { class: 'chart' });
  /** Screen pixels for one unit of the map, and the place in the middle of the screen. */
  zoom = 6;
  x = 0;
  y = 0;
  private aim: { zoom: number; x: number; y: number } | null = null;
  protected w = 1;
  protected h = 1;
  protected dpr = 1;
  private stale = true;
  private last = 0;
  private gone = false;
  /** It was on the page once. When it is taken off again, nobody needs it any more. */
  private there = false;
  private readonly fingers = new Map<number, Point>();
  private moved = 0;
  protected time = 0;

  constructor(readonly el: HTMLElement, protected readonly wide: number, protected readonly high: number) {
    charts.set(el, this);
    const { canvas } = this;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.fingers.size === 1) this.moved = 0;
      this.aim = null;
    });
    canvas.addEventListener('pointermove', (e) => {
      const was = this.fingers.get(e.pointerId);
      if (!was) return;
      const now = { x: e.clientX, y: e.clientY };
      const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        // Two fingers: the ground stays under them
        const [a, b] = [Math.hypot(was.x - other.x, was.y - other.y), Math.hypot(now.x - other.x, now.y - other.y)];
        if (a > 8) this.zoomAt(b / a, { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
        this.moved = 99;
      }
      this.moved += Math.hypot(now.x - was.x, now.y - was.y);
      const part = other ? 0.5 : 1;
      this.x -= ((now.x - was.x) * part) / this.zoom;
      this.y -= ((now.y - was.y) * part) / this.zoom;
      this.keepIn();
      this.fingers.set(e.pointerId, now);
      this.wake();
    });
    const up = (e: PointerEvent): void => {
      if (!this.fingers.delete(e.pointerId)) return;
      if (e.type === 'pointerup' && this.moved < 9 && !this.fingers.size) this.tap(this.under({ x: e.clientX, y: e.clientY }));
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomAt(Math.exp(-Math.sign(e.deltaY) * 0.18), { x: e.clientX, y: e.clientY });
    }, { passive: false });
    requestAnimationFrame((t) => this.frame(t));
  }

  /** The closest and the farthest look. */
  protected get limits(): [number, number] {
    const fit = Math.min(this.w / this.wide, this.h / this.high);
    return [fit * 0.7, Math.max(26, fit * 3)];
  }
  protected keepIn(): void {
    const [a, b] = this.limits;
    this.zoom = Math.min(b, Math.max(a, this.zoom));
    this.x = Math.min(this.wide, Math.max(0, this.x));
    this.y = Math.min(this.high, Math.max(0, this.y));
  }
  /** The place on the map under a place on the page. */
  under(p: Point): Point {
    const r = this.canvas.getBoundingClientRect();
    return { x: this.x + (p.x - r.left - this.w / 2) / this.zoom, y: this.y + (p.y - r.top - this.h / 2) / this.zoom };
  }
  zoomAt(by: number, at?: Point): void {
    this.aim = null;
    const p = at ? this.under(at) : { x: this.x, y: this.y };
    const was = this.zoom;
    this.zoom *= by;
    this.keepIn();
    const k = was / this.zoom;
    this.x = p.x + (this.x - p.x) * k;
    this.y = p.y + (this.y - p.y) * k;
    this.keepIn();
    this.wake();
  }
  /** One quiet step nearer or farther. */
  step(by: number): void {
    const now = this.aim ?? this;
    const [a, b] = this.limits;
    this.aim = { x: now.x, y: now.y, zoom: Math.min(b, Math.max(a, now.zoom * by)) };
    this.wake();
  }
  push(dx: number, dy: number): void {
    this.aim = null;
    this.x += dx / this.zoom;
    this.y += dy / this.zoom;
    this.keepIn();
    this.wake();
  }
  goTo(x: number, y: number, zoom = this.zoom): void {
    this.aim = { x, y, zoom };
    this.wake();
  }
  wake(): void {
    this.stale = true;
  }
  /** Everything fits on the screen. */
  whole(): void {
    this.zoom = Math.min(this.w / this.wide, this.h / this.high) * 0.98;
    this.x = this.wide / 2;
    this.y = this.high / 2;
    this.wake();
  }

  private frame(now: number): void {
    if (this.gone || (this.there && !this.canvas.isConnected)) return;
    requestAnimationFrame((t) => this.frame(t));
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016;
    this.last = now;
    // While it only flies, nothing is asked and nothing is painted
    if (this.calm && this.there && !this.stale && !this.aim && this.w > 1) return;
    this.there ||= this.canvas.isConnected;
    if (!this.canvas.isConnected || !this.canvas.getClientRects().length) return;
    // Its own size, whatever it looks like while it flies through the room
    const [wide, tall] = [this.canvas.offsetWidth, this.canvas.offsetHeight];
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (wide !== this.w || tall !== this.h || dpr !== this.dpr) {
      [this.w, this.h, this.dpr] = [wide, tall, dpr];
      this.canvas.width = Math.round(wide * dpr);
      this.canvas.height = Math.round(tall * dpr);
      this.begin();
      this.stale = true;
    }
    if (this.aim) {
      const k = 1 - Math.exp(-dt * 11);
      this.zoom *= (this.aim.zoom / this.zoom) ** k;
      this.x += (this.aim.x - this.x) * k;
      this.y += (this.aim.y - this.y) * k;
      if (Math.abs(this.aim.zoom / this.zoom - 1) < 0.004 && Math.hypot(this.aim.x - this.x, this.aim.y - this.y) * this.zoom < 0.6) this.aim = null;
      this.keepIn();
      this.stale = true;
    }
    // What moves by itself does so ten times a second. That is enough for a map
    const beat = Math.floor((this.time + dt) * 10) !== Math.floor(this.time * 10);
    this.time += dt;
    if (!this.stale && !(beat && this.lively && !this.calm)) return;
    this.paintNow();
  }
  protected paintNow(): void {
    this.stale = false;
    const g = this.canvas.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.paint(g);
  }
  /** At another place at once, without a way there. */
  protected jump(x: number, y: number, zoom: number): void {
    this.aim = null;
    Object.assign(this, { x, y, zoom });
    this.paintNow();
  }
  /** Puts a picture of the map under everything. `k` is how many of its pixels one unit of the map has. */
  protected under2(g: CanvasRenderingContext2D, picture: CanvasImageSource, k: number, dx = 0, dy = 0): void {
    g.imageSmoothingEnabled = this.zoom / k < 1.6;
    g.imageSmoothingQuality = 'high';
    const w = (picture as HTMLCanvasElement).width / k;
    const h2 = (picture as HTMLCanvasElement).height / k;
    g.drawImage(picture, (dx - this.x) * this.zoom + this.w / 2, (dy - this.y) * this.zoom + this.h / 2, w * this.zoom, h2 * this.zoom);
  }
  protected at(x: number, y: number): Point {
    return { x: (x - this.x) * this.zoom + this.w / 2, y: (y - this.y) * this.zoom + this.h / 2 };
  }
  protected readonly lively: boolean = true;
  /** Nothing on it moves by itself for a while. */
  calm = false;
  dispose(): void {
    this.gone = true;
  }

  /** The size of the screen is known: choose what to look at first. Called again when the size changes. */
  protected abstract begin(): void;
  protected abstract paint(g: CanvasRenderingContext2D): void;
  /** Somebody touched this place of the map. */
  protected abstract tap(p: Point): void;
  /** A key. Returns true when the chart has used it. */
  key(code: string): boolean {
    const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }[code];
    if (go) {
      const now = this.aim ?? this;
      this.aim = { zoom: now.zoom, x: Math.min(this.wide, Math.max(0, now.x + (go[0]! * 90) / this.zoom)), y: Math.min(this.high, Math.max(0, now.y + (go[1]! * 90) / this.zoom)) };
      this.wake();
      return true;
    }
    if (code === 'Equal' || code === 'NumpadAdd' || code === 'BracketRight') return this.step(1.4), true;
    if (code === 'Minus' || code === 'NumpadSubtract' || code === 'Slash' || code === 'BracketLeft') return this.step(1 / 1.4), true;
    if (code === 'Enter' || code === 'Space') return this.tap({ x: this.x, y: this.y }), true;
    return false;
  }
  /** The two sticks of a controller, every picture. */
  sticks(left: Point, right: Point, dt: number): void {
    if (Math.hypot(left.x, left.y) > 0.05) this.push(left.x * 620 * dt, left.y * 620 * dt);
    if (Math.abs(right.y) > 0.2) this.zoomAt(Math.exp(-right.y * dt * 1.7));
  }
  /** A button of the controller. Returns true when the chart has used it. */
  button(b: string): boolean {
    if (b === 'lb') return this.step(1 / 1.45), true;
    if (b === 'rb') return this.step(1.45), true;
    if (b === 'a') return this.tap({ x: this.x, y: this.y }), true;
    return false;
  }
}
