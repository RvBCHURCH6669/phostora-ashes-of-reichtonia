import { tuning } from './data';

const M = tuning.map;

/** What has been seen of one area: one bit for every square of two metres. */
export class Explored {
  readonly w: number;
  readonly h: number;
  private readonly bits: Uint8Array;
  /** Goes up whenever something new was seen, so that pictures know when they are old. */
  version = 0;
  constructor(readonly wide: number, readonly high: number, text = '') {
    this.w = Math.ceil(wide / M.cell);
    this.h = Math.ceil(high / M.cell);
    this.bits = new Uint8Array(Math.ceil((this.w * this.h) / 8));
    if (text) this.read(text);
  }
  has(cx: number, cy: number): boolean {
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return false;
    const i = cy * this.w + cx;
    return !!(this.bits[i >> 3]! & (1 << (i & 7)));
  }
  /** Whether this place, in metres, was seen. */
  seen(x: number, y: number): boolean {
    return this.has(Math.floor(x / M.cell), Math.floor(y / M.cell));
  }
  /** Uncovers everything within `r` metres. Returns true if there was anything new. */
  reveal(x: number, y: number, r: number): boolean {
    const c = M.cell;
    let fresh = false;
    for (let cy = Math.max(0, Math.floor((y - r) / c)); cy <= Math.min(this.h - 1, (y + r) / c); cy++) for (let cx = Math.max(0, Math.floor((x - r) / c)); cx <= Math.min(this.w - 1, (x + r) / c); cx++) {
      if (Math.hypot((cx + 0.5) * c - x, (cy + 0.5) * c - y) > r || this.has(cx, cy)) continue;
      const i = cy * this.w + cx;
      this.bits[i >> 3]! |= 1 << (i & 7);
      fresh = true;
    }
    if (fresh) this.version++;
    return fresh;
  }
  /** How much of what can be walked on was seen, from 0 to 1. */
  share(open: (x: number, y: number) => boolean): number {
    let [all, seen] = [0, 0];
    for (let cy = 0; cy < this.h; cy++) for (let cx = 0; cx < this.w; cx++) {
      if (!open((cx + 0.5) * M.cell, (cy + 0.5) * M.cell)) continue;
      all++;
      if (this.has(cx, cy)) seen++;
    }
    return all ? seen / all : 0;
  }
  /** As short text: how long each stretch of seen and unseen squares is. */
  toString(): string {
    const out: string[] = [];
    let run = 0;
    let on = false;
    for (let i = 0; i < this.w * this.h; i++) {
      const v = !!(this.bits[i >> 3]! & (1 << (i & 7)));
      if (v === on) run++;
      else {
        out.push(run.toString(36));
        on = v;
        run = 1;
      }
    }
    out.push(run.toString(36));
    return `${this.w}x${this.h}:${out.join(' ')}`;
  }
  private read(text: string): void {
    const [size, runs] = text.split(':');
    // The map has changed its size since then: what was seen no longer fits
    if (size !== `${this.w}x${this.h}` || !runs) return;
    let i = 0;
    let on = false;
    for (const r of runs.split(' ')) {
      const n = parseInt(r, 36) || 0;
      if (on) for (let k = i; k < Math.min(this.w * this.h, i + n); k++) this.bits[k >> 3]! |= 1 << (k & 7);
      i += n;
      on = !on;
    }
  }
}

export interface Pin {
  x: number;
  y: number;
}
/** A place that was visited and has a name: a village, a shop, a shrine. */
export interface Note {
  id: string;
  name: string;
  kind: string;
  x: number;
  y: number;
}

/** Everything the hero remembers of the world: what was seen, where they have been, and what they wrote on the map. */
export class Journal {
  private readonly seen = new Map<string, Explored | string>();
  /** How much of each area is known, from 0 to 1. Worked out while the area is loaded. */
  readonly share = new Map<string, number>();
  readonly pins = new Map<string, Pin[]>();
  readonly notes = new Map<string, Note[]>();
  /** Waystones that answer, as "area/id". */
  readonly stones = new Set<string>();
  /** The areas in the order in which they were visited. */
  readonly route: string[] = [];

  has(area: string): boolean {
    return this.route.includes(area);
  }
  visit(area: string): void {
    if (this.route.at(-1) !== area) this.route.push(area);
    // Going to and fro does not make the story longer
    if (this.route.length > 60) this.route.splice(1, 1);
  }
  explored(area: string, wide: number, high: number): Explored {
    const now = this.seen.get(area);
    if (now instanceof Explored && now.wide === wide && now.high === high) return now;
    const e = new Explored(wide, high, typeof now === 'string' ? now : (now?.toString() ?? ''));
    this.seen.set(area, e);
    return e;
  }
  /** Writes a place down once. Returns false when it is there already. */
  note(area: string, n: Note): boolean {
    const list = this.notes.get(area) ?? [];
    if (list.some((o) => o.id === n.id)) return false;
    this.notes.set(area, [...list, n]);
    return true;
  }
  /** Puts a pin into the map, or takes out the one that is there. */
  pin(area: string, p: Pin): void {
    const list = this.pins.get(area) ?? [];
    const near = list.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 3);
    this.pins.set(area, near ? list.filter((q) => q !== near) : [...list, { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }].slice(-M.pinsPerArea));
  }

  save(): Record<string, unknown> {
    return {
      seen: Object.fromEntries([...this.seen].map(([k, v]) => [k, String(v)])), share: Object.fromEntries([...this.share].map(([k, v]) => [k, Number(v.toFixed(3))])),
      pins: Object.fromEntries(this.pins), notes: Object.fromEntries(this.notes), stones: [...this.stones], route: [...this.route],
    };
  }
  static load(v: unknown): Journal {
    const j = new Journal();
    const d = (v && typeof v === 'object' ? v : {}) as { seen?: Record<string, string>; share?: Record<string, number>; pins?: Record<string, Pin[]>; notes?: Record<string, Note[]>; stones?: string[]; route?: string[] };
    for (const [k, s] of Object.entries(d.seen ?? {})) if (typeof s === 'string') j.seen.set(k, s);
    for (const [k, n] of Object.entries(d.share ?? {})) j.share.set(k, Number(n) || 0);
    for (const [k, l] of Object.entries(d.pins ?? {})) if (Array.isArray(l)) j.pins.set(k, l);
    for (const [k, l] of Object.entries(d.notes ?? {})) if (Array.isArray(l)) j.notes.set(k, l);
    for (const s of d.stones ?? []) j.stones.add(String(s));
    j.route.push(...(d.route ?? []).map(String));
    return j;
  }
}
