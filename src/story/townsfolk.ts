import crowds from '../../data/crowds.json';
import { cast } from '../core/cast';
import { folkFigure } from '../core/folk';
import { TICK } from '../core/loop';
import { settings } from '../core/settings';
import type { Actor } from '../entities/actor';
import { Chatter, Stroller } from '../entities/allies';
import type { Scene } from '../world/city';
import { Work, type Troupe } from './citizens';
import type { Script, Story } from './story';

interface Crowd {
  people: Record<'low' | 'medium' | 'high', number>;
  kinds: Record<'low' | 'medium' | 'high', number>;
  speed: number[];
  pause: number[];
  wordsEvery: number[];
  figures: string[];
  walks: { way: number[][]; wide: number }[];
  groups: { x: number; y: number; n: number }[];
  words: string[];
  /** Instead of a list of figures: which peoples live here, and what they do. */
  mix?: string;
  jobs?: string[];
  /** What they say when the war is over. */
  peace?: string[];
  /** People at work, and who plays which part. */
  acts?: { troupe: Troupe; scenes: Scene[] };
}
const CROWDS = crowds as Record<string, Crowd>;

/** Different people, picked by the mix of the region. */
const figuresOf = (c: Crowd): string[] => {
  const n = c.kinds[settings.quality];
  if (!c.mix) return c.figures.slice(0, n);
  return [...new Set(Array.from({ length: n }, (_, i) => folkFigure(c.mix!, c.jobs![i % c.jobs!.length]!, ((i * 7 + 3) % n) / n, Math.floor(i / c.jobs!.length))))];
};

/** The people of a town who have to be drawn, as many different ones as this device can take. */
export const townsfolk = (area: string): string[] => {
  const c = CROWDS[area];
  const t = c?.acts?.troupe;
  return c ? [...figuresOf(c), ...(t ? new Set([...t.drill, t.sergeant, ...t.children, t.player, ...t.listeners, ...t.gardener]) : [])] : [];
};

/** Fills a town with everybody who lives there: some walk about, some stand together and talk. */
export function populate(s: Story, area: string, peace = false, own: readonly string[] = []): void {
  const c = CROWDS[area];
  if (!c) return;
  const { world: w } = s;
  const { rng } = w;
  const kinds = figuresOf(c);
  const words = peace ? (c.peace ?? own) : c.words;
  const works = (c.acts?.scenes ?? []).map((x) => new Work(s, x, c.acts!.troupe));
  const most = c.people[settings.quality];
  // Everybody comes up once before anybody comes up twice, so no people is ever the many
  let bag: string[] = [];
  const next = (standing: boolean): string => {
    if (!bag.length) bag = [...kinds].sort(() => rng.next() - 0.5);
    // Four legs are for walking
    const i = standing ? bag.findIndex((k) => !cast(k).dress.horse) : 0;
    return bag.splice(Math.max(0, i), 1)[0]!;
  };
  const everybody: Actor[] = [];
  const add = (who: string, x: number, y: number, brain: Actor['brain']): Actor => {
    const a = w.join(who, '', 'folk', x, y, 60, brain);
    a.brain = brain;
    if (cast(who).dress.horse) a.r = 0.5;
    everybody.push(a);
    return a;
  };
  let walks = 0;
  let groups = 0;
  while (everybody.length < most) {
    // Three walkers for every little group
    const g = walks >= groups * 3 + 3 ? c.groups[groups++] : undefined;
    if (g) {
      const turn = rng.range(0, 6);
      for (let i = 0; i < g.n && everybody.length < most; i++) {
        const a = turn + (i / g.n) * Math.PI * 2;
        const at = { x: g.x + Math.cos(a) * 0.72, y: g.y + Math.sin(a) * 0.72 };
        add(next(true), at.x, at.y, new Chatter(at, a + Math.PI, i, g.n));
      }
      continue;
    }
    const walk = c.walks[walks++ % c.walks.length]!;
    const side = rng.range(-walk.wide, walk.wide);
    const way = walk.way.map(([x, y], i) => {
      // Beside the middle of the road, all the way
      const [p, q] = [walk.way[Math.max(0, i - 1)]!, walk.way[Math.min(walk.way.length - 1, i + 1)]!];
      const a = Math.atan2(q[1]! - p[1]!, q[0]! - p[0]!);
      return { x: x! - Math.sin(a) * side, y: y! + Math.cos(a) * side };
    });
    const from = rng.int(0, way.length - 2);
    const k = rng.next();
    const [p, q] = [way[from]!, way[from + 1]!];
    add(next(false), p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, new Stroller(way, from, rng.range(c.speed[0]!, c.speed[1]!), [c.pause[0]!, c.pause[1]!]));
  }
  // Now and then one of them says something as the hero goes by
  s.meanwhile((function* (): Script {
    let quiet = 4;
    while (true) {
      const eye = w.lookAt ?? w.hero;
      for (const x of works) x.tick(eye);
      if (!w.scene && (quiet -= TICK) < 0) {
        const near = everybody.filter((a) => !a.gone && !a.bark && Math.hypot(a.x - w.hero.x, a.y - w.hero.y) < 5.5);
        if (near.length) {
          rng.pick(near).say(rng.pick(words), 3);
          quiet = rng.range(c.wordsEvery[0]!, c.wordsEvery[1]!);
        }
      }
      yield;
    }
  })());
}
