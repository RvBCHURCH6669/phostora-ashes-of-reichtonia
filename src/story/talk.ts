import type { Character, Mood } from '../core/character';
import type { Scores, Stat } from '../core/data';

/** One thing somebody says. `if` decides whether it is said at all. */
export interface Line {
  /** Someone from data/cast.json, "you", or "" for words that nobody speaks. */
  who: string;
  /** The name over the words, when it is not the one from data/cast.json. */
  name?: string;
  text: string;
  if?: string;
  /** What the face shows: sad, tears, angry, afraid, warm or grim. */
  mood?: Mood;
  set?: Record<string, number>;
  choices?: Choice[];
}
export interface Choice {
  text: string;
  if?: string;
  /** "str 13": only possible with that much strength. Others see it, but it does not work. */
  need?: string;
  /** What this does to the hidden numbers, such as kindness. */
  set?: Record<string, number>;
  /** What follows before the talk goes on. */
  then?: Line[];
}
export type Flags = Record<string, number | string | boolean>;

export interface Listener {
  who: Character;
  scores: Scores;
  flags: Flags;
}

/** Checks things like "people=dwarf", "body=f", "job=bard", "str>=13", "freed", "!freed". Several with & must all be true, one with | is enough. */
export function holds(rule: string | undefined, l: Listener): boolean {
  if (!rule) return true;
  if (rule.includes('|')) return rule.split('|').some((r) => holds(r.trim(), l));
  if (rule.includes('&')) return rule.split('&').every((r) => holds(r.trim(), l));
  if (rule.startsWith('!')) return !holds(rule.slice(1), l);
  const more = /^(\w+)>=(\d+)$/.exec(rule);
  if (more) return Number(l.scores[more[1] as Stat] ?? l.flags[more[1]!] ?? 0) >= Number(more[2]);
  const same = /^(\w+)=(\w+)$/.exec(rule);
  if (same) return String({ people: l.who.people, body: l.who.body, job: l.who.job }[same[1]!] ?? l.flags[same[1]!] ?? '') === same[2];
  return !!l.flags[rule];
}
export function able(need: string | undefined, l: Listener): boolean {
  const m = /^(\w+) (\d+)$/.exec(need ?? '');
  return !m || Number(l.scores[m[1] as Stat] ?? 0) >= Number(m[2]);
}
export const fill = (text: string, l: Listener): string => text.replace('{name}', l.who.name.split(' ')[0] || 'friend').replace('{count}', String(l.flags.survivors ?? 0));

/** Walks through a talk: skips what does not fit this hero, and adds up what the choices do. */
export class Talk {
  private readonly queue: Line[];
  now: Line | null = null;

  constructor(
    lines: readonly Line[],
    private readonly l: Listener,
  ) {
    this.queue = [...lines];
    this.next();
  }

  private gain(set: Record<string, number> | undefined): void {
    for (const [k, v] of Object.entries(set ?? {})) this.l.flags[k] = Number(this.l.flags[k] ?? 0) + v;
  }

  /** The choices this hero sees. */
  get choices(): (Choice & { works: boolean })[] {
    return (this.now?.choices ?? []).filter((c) => holds(c.if, this.l)).map((c) => ({ ...c, works: able(c.need, this.l) }));
  }
  get text(): string {
    return this.now ? fill(this.now.text, this.l) : '';
  }

  /** On to the next line. Returns false when it is over. */
  next(): boolean {
    this.now = null;
    while (this.queue.length) {
      const line = this.queue.shift()!;
      if (!holds(line.if, this.l)) continue;
      this.gain(line.set);
      this.now = line;
      return true;
    }
    return false;
  }

  choose(i: number): boolean {
    const c = this.choices[i];
    if (!c?.works) return this.now !== null;
    this.gain(c.set);
    this.queue.unshift(...(c.then ?? []));
    return this.next();
  }
}
