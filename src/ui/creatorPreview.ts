import type { Bytes } from '../art/defs';
import { mix } from '../art/colour';
import { bloodOf, measure } from '../art/hero';
import { studio } from '../art/studio';
import type { Character } from '../core/character';
import { copyCharacter, looksOf } from '../core/character';
import { h } from './dom';

const TAU = Math.PI * 2;
const css = (c: number, a = 1): string => `rgb(${c >> 16} ${(c >> 8) & 255} ${c & 255} / ${a})`;

export function toCanvas(p: Bytes): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = p.w;
  c.height = p.h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.px), p.w, p.h), 0, 0);
  return c;
}

/**
 * The large figure in the creator. It turns slowly on a stone. Every angle is baked once and then remembered,
 * so turning costs almost nothing after the first round.
 */
export class Preview {
  readonly canvas = h('canvas', { class: 'figure', 'aria-hidden': 'true' });
  private who!: Character;
  /** Finished angles. `asked` holds the ones being drawn in the background right now. */
  private cache = new Map<number, HTMLCanvasElement>();
  private asked = new Set<number>();
  private version = 0;
  private last: HTMLCanvasElement | null = null;
  private steps = 48;
  private angle = 0.35;
  private before = 0;
  private goal: number | null = null;
  private hold = 0;
  private time = 0;
  private zoom: 'body' | 'head' = 'body';
  private spin = true;
  private stone: HTMLCanvasElement | null = null;
  private moved = 0;

  constructor(weak: boolean) {
    if (weak) this.steps = 24;
    const el = this.canvas;
    let x = 0;
    let down = false;
    el.addEventListener('pointerdown', (e) => {
      down = true;
      x = e.clientX;
      this.moved = 0;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      const d = e.clientX - x;
      x = e.clientX;
      this.moved += Math.abs(d);
      if (this.moved < 6) return;
      this.goal = null;
      this.angle += d * 0.018;
      this.hold = 4;
    });
    const up = (): void => {
      if (down && this.moved < 6) this.turn(1);
      down = false;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => (down = false));
  }

  /** Turns to the next of the four sides and stays there for a while. */
  turn(way: 1 | -1): void {
    const now = Math.round((this.goal ?? this.angle) / (Math.PI / 2));
    this.goal = (now + way) * (Math.PI / 2);
    this.hold = 6;
  }

  show(c: Character): void {
    this.who = copyCharacter(c);
    this.forget();
  }

  private forget(): void {
    this.cache.clear();
    this.asked.clear();
    this.version++;
  }

  /** Asks for the figure from one side, unless it is there or on its way. */
  private want(n: number, w: number, h2: number, f: { ppm: number; oy: number }): void {
    if (this.cache.has(n) || this.asked.has(n)) return;
    this.asked.add(n);
    const now = this.version;
    const job = { kind: 'stand', who: this.who, armed: this.zoom === 'body', w, h: h2, ox: Math.round(w / 2), oy: f.oy, ppm: f.ppm, facing: (n / this.steps) * TAU } as const;
    void studio.stand(job, () => now === this.version).then((p) => {
      if (p && now === this.version) this.cache.set(n, toCanvas(p));
    });
  }

  /** What to look at: the whole figure or the head. `spin` lets it turn all the way around. */
  look(zoom: 'body' | 'head', spin: boolean): void {
    this.spin = spin;
    if (zoom === this.zoom) return;
    this.zoom = zoom;
    this.forget();
    this.last = null;
    this.goal = null;
    this.face();
  }
  /** Turns toward us, so a change can be seen at once. */
  face(): void {
    const round = Math.round(this.angle / TAU) * TAU;
    this.goal = round + 0.35;
    this.hold = 2.5;
  }

  /** Where the figure stands and how large it is, in picture pixels. */
  private frame(w: number, tall: number): { ppm: number; oy: number } {
    const m = measure(this.who);
    if (this.zoom === 'head') {
      const ppm = Math.min(w, tall) * 0.38 / Math.max(m.wide, m.top - m.head);
      return { ppm, oy: Math.round(tall * 0.53 + m.head * ppm * 0.99) };
    }
    const base = 1.95;
    const high = Math.min((tall * 0.86) / (base * 0.6 + m.top * 0.4), (tall * 0.9) / m.top);
    // In a narrow place cloak and sword must not be cut off either: the figure gets smaller and stands in the middle
    const ppm = Math.min(high, w / (m.top * 0.64));
    return { ppm, oy: Math.round(ppm < high * 0.98 ? tall * 0.5 + m.top * ppm * 0.52 : tall * 0.94) };
  }

  draw(dt: number): void {
    const box = this.canvas.getBoundingClientRect();
    if (box.width < 20 || box.height < 20) return;
    const dot = Math.max(2, Math.round(box.height / 190));
    const w = Math.round(box.width / dot);
    const tall = Math.round(box.height / dot);
    if (this.canvas.width !== w || this.canvas.height !== tall) {
      this.canvas.width = w;
      this.canvas.height = tall;
      this.forget();
      this.stone = null;
    }
    this.time += dt;
    if (this.goal !== null) {
      const d = this.goal - this.angle;
      this.angle += d * Math.min(1, dt * 9);
      if (Math.abs(d) < 0.02) {
        this.angle = this.goal;
        this.goal = null;
      }
    } else if ((this.hold -= dt) <= 0) {
      if (this.spin) this.angle += dt * 0.55;
      else this.angle += (0.15 + 0.62 * Math.sin(this.time * 0.55) - this.angle) * Math.min(1, dt * 1.5);
    }
    // Keep the number small, so it never runs away
    if (this.goal === null && Math.abs(this.angle) > TAU * 2) this.angle -= Math.round(this.angle / TAU) * TAU;

    const n = ((Math.round((this.angle / TAU) * this.steps) % this.steps) + this.steps) % this.steps;
    const f = this.frame(w, tall);
    // Where the figure is heading comes first, then the angle it passes now, then the ones just ahead
    const step = (a: number): number => ((Math.round((a / TAU) * this.steps) % this.steps) + this.steps) % this.steps;
    if (this.goal !== null) this.want(step(this.goal), w, tall, f);
    this.want(n, w, tall, f);
    const way = this.angle >= this.before ? 1 : -1;
    this.before = this.angle;
    for (const k of [1, 2]) this.want((n + way * k + this.steps) % this.steps, w, tall, f);
    this.last = this.cache.get(n) ?? this.last;
    this.paint(w, tall, f.oy);
  }

  private paint(w: number, tall: number, oy: number): void {
    const g = this.canvas.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, w, tall);
    const blood = bloodOf(this.who);
    const mid = Math.round(w / 2);
    // Light behind the figure, in the colours of its home or its blood
    const home = parseInt(looksOf(this.who).wear.trim, 16);
    const cy = Math.round(tall * (this.zoom === 'head' ? 0.52 : 0.5));
    const rings = 7;
    const reach = tall * 0.5;
    for (let i = rings; i > 0; i--) {
      const c = blood ? blood[i % blood.length]! : home;
      const pulse = blood ? 0.75 + 0.25 * Math.sin(this.time * 3 - i * 0.7) : 0.4;
      disc(g, mid, cy, (reach * i) / rings, css(c, 0.075 * pulse));
    }
    if (this.zoom === 'body') {
      this.stone ??= stone(Math.round(Math.min(w * 0.78, tall * 0.56)));
      g.drawImage(this.stone, mid - (this.stone.width >> 1), oy - Math.round(this.stone.height * 0.36));
    }
    if (this.last) g.drawImage(this.last, 0, 0);
    // Sparks: slow dust for most, a storm of light for sorcerers
    const n = blood ? 26 : 10;
    for (let i = 0; i < n; i++) {
      const life = (this.time * (blood ? 0.32 : 0.1) + i * 0.381) % 1;
      const a = i * 2.4 + life * (blood ? 2.2 : 0.5);
      const r = (blood ? 0.2 : 0.3) * tall + ((i * 37) % 11) * 0.012 * tall;
      const x = Math.round(mid + Math.cos(a) * r);
      const y = Math.round(oy - life * tall * 0.85 + Math.sin(a) * 4);
      const c = blood ? blood[i % blood.length]! : mix(home, 0xffffff, 0.4);
      const size = blood && i % 3 === 0 ? 2 : 1;
      g.fillStyle = css(c, Math.sin(life * Math.PI) * (blood ? 0.95 : 0.5));
      g.fillRect(x, y, size, size);
    }
  }
}

function disc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, colour: string): void {
  g.fillStyle = colour;
  for (let y = -Math.floor(r); y <= r; y += 2) {
    const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
    g.fillRect(cx - half, Math.round(cy + y), half * 2, 2);
  }
}

/** The round stone the hero stands on. */
function stone(w: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const rx = w / 2;
  const ry = Math.round(w * 0.14);
  const deep = Math.max(4, Math.round(w * 0.055));
  c.width = w;
  c.height = ry * 2 + deep + 2;
  const g = c.getContext('2d')!;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - rx) / rx;
      const top = Math.hypot(u, (y + 0.5 - ry) / ry);
      const side = Math.abs(u) < 1 && y > ry && y < ry + Math.sqrt(1 - u * u) * ry + deep;
      if (top > 1 && !side) continue;
      let v = 0.5;
      if (top <= 1) {
        const a = Math.atan2((y + 0.5 - ry) / ry, u);
        const ring = (top > 0.9 && top < 0.95) || (top > 0.6 && top < 0.64);
        const spoke = top > 0.64 && top < 0.9 && Math.abs((((a / TAU) * 16) % 1 + 1) % 1 - 0.5) < 0.05;
        v = 0.62 - u * 0.12 - (ring || spoke ? 0.24 : 0) + (((x * 7 + y * 13) % 5) - 2) * 0.015;
      } else v = 0.3 - u * 0.12;
      g.fillStyle = css(mix(0x150c22, 0xa79cc4, Math.max(0, Math.min(1, v))));
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
