import { talents, tuning, type TalentBranch, type TalentData } from '../core/data';
import type { Hero } from './hero';

const L = tuning.levels;
/** Every talent of every class by its class and name: two classes may each have a "steel_1". */
export const talentOf = (job: string, id: string): (TalentData & { branch: TalentBranch }) | undefined => {
  for (const branch of talents.classes[job] ?? []) for (const t of branch.talents) if (t.id === id) return { ...t, branch };
  return undefined;
};
/** Where the story hands out a point of its own. `reached` are the areas somebody has been to, `night` the nights they have held. */
export function momentsOf(area: string, reached: (area: string) => boolean, night: number, open: boolean): string[] {
  // Whoever is far into the story has been through everything before it, even if a jump from the debug menu brought them there
  const last = talents.moments.reduce((n, m, i) => (open || (m.area && (m.area === area || reached(m.area))) || (m.night && night >= m.night) ? i : n), -1);
  return talents.moments.slice(0, last + 1).map((m) => m.name);
}

/** What the hero has learned beyond their class: three branches of six talents, bought with points from levels and from the story. */
export class Talents {
  readonly ranks = new Map<string, number>();
  /** Points from the great moments of the story. */
  extra = 0;
  /** The sum of everything learned. */
  private sum: Record<string, number> = {};
  constructor(private readonly hero: Hero) {}

  get tree(): readonly TalentBranch[] {
    return talents.classes[this.hero.who.job] ?? [];
  }
  /** Some talents are something else for another fighting style, bloodline or animal. */
  shape(t: TalentData): TalentData {
    const own = t.byPath?.[this.hero.who.path];
    return own ? { ...t, ...own } : t;
  }
  /** How much of something all talents together give: "damage", "rage.time" and so on. */
  gives(what: string): number {
    return this.sum[what] ?? 0;
  }
  /** The same as a factor: 1.2 for 20 percent more. */
  more(what: string): number {
    return 1 + this.gives(what) / 100;
  }
  /** And 0.8 for 20 percent less. */
  less(what: string): number {
    return Math.max(0.25, 1 - this.gives(what) / 100);
  }
  rank(id: string): number {
    return this.ranks.get(id) ?? 0;
  }
  get earned(): number {
    return Math.max(0, this.hero.level - L.talentsFrom + 1) * L.talentsPerLevel + this.extra;
  }
  get spent(): number {
    return [...this.ranks.values()].reduce((n, r) => n + r, 0);
  }
  get left(): number {
    return Math.max(0, this.earned - this.spent);
  }
  inBranch(id: string): number {
    return this.tree.find((b) => b.id === id)?.talents.reduce((n, t) => n + this.rank(t.id), 0) ?? 0;
  }
  /** Why it cannot be learned right now: 'full', 'needs' (points in the branch), 'from' (the talent above it), 'points', or null when it can. */
  why(id: string): 'full' | 'needs' | 'from' | 'points' | null {
    const t = talentOf(this.hero.who.job, id);
    if (!t) return 'needs';
    if (this.rank(id) >= t.ranks) return 'full';
    if (t.from.length && !t.from.some((x) => this.rank(x) > 0)) return 'from';
    if (this.inBranch(t.branch.id) < t.needs) return 'needs';
    return this.left > 0 ? null : 'points';
  }
  learn(id: string): boolean {
    if (this.why(id)) return false;
    this.ranks.set(id, this.rank(id) + 1);
    this.count();
    this.hero.refresh();
    return true;
  }
  /** What it costs to forget everything. */
  get price(): number {
    return talents.respec.base + talents.respec.perLevel * this.hero.level;
  }
  /** Pays, and forgets everything. Every point comes back. */
  respec(): boolean {
    if (!this.spent || this.hero.coins < this.price) return false;
    this.hero.coins -= this.price;
    this.reset();
    return true;
  }
  reset(): void {
    this.ranks.clear();
    this.count();
    this.hero.refresh();
  }
  /** Adds everything up again. Also after the hero has chosen another style or animal. */
  count(): void {
    this.sum = {};
    for (const [id, r] of this.ranks) {
      const t = talentOf(this.hero.who.job, id);
      if (t) for (const [k, v] of Object.entries(this.shape(t).gives)) this.sum[k] = (this.sum[k] ?? 0) + v * r;
    }
  }
  save(): Record<string, number> {
    return Object.fromEntries(this.ranks);
  }
  load(v: unknown): void {
    this.ranks.clear();
    for (const [id, r] of Object.entries((v && typeof v === 'object' ? v : {}) as Record<string, unknown>)) {
      const t = talentOf(this.hero.who.job, id);
      if (t && Number(r) > 0) this.ranks.set(id, Math.min(t.ranks, Math.floor(Number(r))));
    }
    // More than was earned cannot be: somebody has changed the numbers
    if (this.spent > this.earned) this.ranks.clear();
    this.count();
    this.hero.refresh();
  }
}

/** Fills the numbers into the words of a talent, as they are with so many ranks. */
export function talentText(t: Pick<TalentData, 'text' | 'gives'>, ranks: number): string {
  return t.text.replace(/\{([\w.]+)\}/g, (_, k: string) => String((t.gives[k] ?? 0) * Math.max(1, ranks)));
}
