import { talents, tuning } from '../core/data';
import type { Hero } from './hero';

const L = tuning.levels;
export const TALENTS = new Map(talents.flatMap((b) => b.talents.map((t) => [t.id, { ...t, branch: b }] as const)));

/** What the hero has learned beyond their class: one point for every level, three branches, and all of it at the highest level. */
export class Talents {
  readonly ranks = new Map<string, number>();
  /** The sum of everything learned. */
  private sum: Record<string, number> = {};
  constructor(private readonly hero: Hero) {}

  /** How much of something all talents together give: "damage", "haste" and so on. */
  gives(what: string): number {
    return this.sum[what] ?? 0;
  }
  rank(id: string): number {
    return this.ranks.get(id) ?? 0;
  }
  get earned(): number {
    return Math.max(0, this.hero.level - L.talentsFrom + 1) * L.talentsPerLevel;
  }
  get spent(): number {
    return [...this.ranks.values()].reduce((n, r) => n + r, 0);
  }
  get left(): number {
    return Math.max(0, this.earned - this.spent);
  }
  inBranch(id: string): number {
    return talents.find((b) => b.id === id)?.talents.reduce((n, t) => n + this.rank(t.id), 0) ?? 0;
  }
  /** Why it cannot be learned right now: 'full', 'needs', 'points', or null when it can. */
  why(id: string): 'full' | 'needs' | 'points' | null {
    const t = TALENTS.get(id);
    if (!t) return 'needs';
    if (this.rank(id) >= t.ranks) return 'full';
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
  reset(): void {
    this.ranks.clear();
    this.count();
    this.hero.refresh();
  }
  private count(): void {
    this.sum = {};
    for (const [id, r] of this.ranks) for (const [k, v] of Object.entries(TALENTS.get(id)!.gives)) this.sum[k] = (this.sum[k] ?? 0) + v * r;
  }
  save(): Record<string, number> {
    return Object.fromEntries(this.ranks);
  }
  load(v: unknown): void {
    this.ranks.clear();
    for (const [id, r] of Object.entries((v && typeof v === 'object' ? v : {}) as Record<string, unknown>)) {
      const t = TALENTS.get(id);
      if (t && Number(r) > 0) this.ranks.set(id, Math.min(t.ranks, Math.floor(Number(r))));
    }
    // More than was earned cannot be: somebody has changed the numbers
    if (this.spent > this.earned) this.ranks.clear();
    this.count();
    this.hero.refresh();
  }
}
