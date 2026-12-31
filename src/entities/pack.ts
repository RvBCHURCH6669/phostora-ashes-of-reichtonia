import { gear, type GearData } from '../core/data';
import { bagRules, goods, POTION, type GoodData } from '../core/items';
import { GEAR_SLOTS } from '../core/data';
import type { Hero } from './hero';

/** What the player has said about a thing, and what the bag remembers by itself. */
export interface Marks {
  star?: boolean;
  junk?: boolean;
  lock?: boolean;
  /** Not looked at yet. */
  fresh?: boolean;
  /** Counts up, so that the newest things can come first. */
  at: number;
}
/** One line of the bag: a piece of gear, or a stack of something. */
export interface Held {
  id: string;
  n: number;
  gear: GearData | null;
  good: GoodData | null;
}

/** Letters and keys of a task never take up room: nobody should lose a task to a full bag. */
const FREE = new Set(['quest', 'key']);

/** The bag: how much fits, what lies in it, and what the player thinks of each thing. The gear itself is in `hero.bag`. */
export class Pack {
  readonly goods = new Map<string, number>();
  readonly marks = new Map<string, Marks>();
  private clock = 0;
  constructor(private readonly hero: Hero) {}

  get size(): number {
    return bagRules.slots + this.hero.powers.trait('bagSlots', 0);
  }
  private static slots(good: GoodData, n: number): number {
    return FREE.has(good.category) ? 0 : Math.ceil(n / good.stack);
  }
  /** What is worn takes no room. */
  get used(): number {
    const worn = new Set(Object.values(this.hero.worn));
    let n = this.hero.bag.reduce((k, id) => k + (worn.has(id) ? 0 : 1), 0) + Pack.slots(POTION, this.hero.potions);
    for (const [id, many] of this.goods) n += Pack.slots(goods.get(id)!, many);
    return n;
  }
  get room(): number {
    return Math.max(0, this.size - this.used);
  }
  get full(): boolean {
    return this.used >= this.size;
  }

  count(id: string): number {
    return id === POTION.id ? this.hero.potions : (this.goods.get(id) ?? 0);
  }
  /** How many more of these would fit. */
  fits(id: string): number {
    const g = id === POTION.id ? POTION : goods.get(id);
    if (!g) return 0;
    if (FREE.has(g.category)) return 9999;
    const now = this.count(id);
    return Pack.slots(g, now) * g.stack - now + this.room * g.stack;
  }
  /** Puts in as many as fit. Returns how many that were. */
  give(id: string, n = 1): number {
    const k = Math.min(n, this.fits(id));
    if (k <= 0) return 0;
    if (id === POTION.id) this.hero.potions += k;
    else this.goods.set(id, this.count(id) + k);
    this.note(id);
    return k;
  }
  /** Takes some out. Returns false, and takes nothing, when there are not enough. */
  spend(id: string, n = 1): boolean {
    const now = this.count(id);
    if (now < n) return false;
    if (id === POTION.id) this.hero.potions -= n;
    else if (now === n) {
      this.goods.delete(id);
      this.marks.delete(id);
    } else this.goods.set(id, now - n);
    return true;
  }
  /** A new piece of gear. Returns false when there is no room for it. */
  store(id: string, free = false): boolean {
    if (this.hero.bag.includes(id)) return true;
    if (this.full && !free) return false;
    this.hero.bag.push(id);
    this.note(id);
    return true;
  }
  /** Lets go of a piece of gear, wherever it is. */
  lose(id: string): void {
    this.hero.bag = this.hero.bag.filter((x) => x !== id);
    for (const s of GEAR_SLOTS) if (this.hero.worn[s] === id) this.hero.wear(null, s);
    this.marks.delete(id);
  }

  mark(id: string): Marks {
    let m = this.marks.get(id);
    if (!m) this.marks.set(id, (m = { at: ++this.clock }));
    return m;
  }
  private note(id: string): void {
    const m = this.mark(id);
    m.fresh = true;
    m.at = ++this.clock;
  }
  /** A favourite cannot be rubbish, and rubbish cannot be a favourite. */
  turn(id: string, what: 'star' | 'junk' | 'lock'): void {
    const m = this.mark(id);
    m[what] = !m[what];
    if (what === 'star' && m.star) m.junk = false;
    if (what === 'junk' && m.junk) m.star = m.lock = false;
    if (what === 'lock' && m.lock) m.junk = false;
  }
  /** Locked things, and whatever a task needs, stay. */
  mayGo(h: Held): boolean {
    return !this.marks.get(h.id)?.lock && h.good?.category !== 'quest';
  }

  /** Everything in the bag, one line each. */
  list(): Held[] {
    const out: Held[] = [];
    for (const id of this.hero.bag) {
      const g = gear.get(id);
      if (g) out.push({ id, n: 1, gear: g, good: null });
    }
    const stacks = (good: GoodData, n: number): void => {
      for (let left = n; left > 0; left -= good.stack) out.push({ id: good.id, n: Math.min(good.stack, left), gear: null, good });
    };
    stacks(POTION, this.hero.potions);
    for (const [id, n] of this.goods) stacks(goods.get(id)!, n);
    return out;
  }

  save(): Record<string, unknown> {
    const marks: Record<string, Marks> = {};
    for (const [id, m] of this.marks) if (this.hero.bag.includes(id) || this.count(id)) marks[id] = m;
    return { goods: Object.fromEntries(this.goods), marks };
  }
  load(v: unknown): void {
    const d = (v && typeof v === 'object' ? v : {}) as { goods?: Record<string, unknown>; marks?: Record<string, Marks> };
    this.goods.clear();
    this.marks.clear();
    // Things that no longer exist in the data folder are left behind quietly
    for (const [id, n] of Object.entries(d.goods ?? {})) if (goods.has(id) && Number(n) > 0) this.goods.set(id, Math.floor(Number(n)));
    for (const [id, m] of Object.entries(d.marks ?? {})) this.marks.set(id, { ...m, at: Number(m.at) || 0 });
    this.clock = Math.max(0, ...[...this.marks.values()].map((m) => m.at));
  }
}
