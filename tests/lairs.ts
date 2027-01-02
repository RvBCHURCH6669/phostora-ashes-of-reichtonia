import { kit } from '../src/admin/kit';
import { stateAt } from '../src/admin/state';
import { World } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import { abilities, type GearSlot } from '../src/core/data';
import { Hero } from '../src/entities/hero';
import { openPlan } from '../src/open/roam';
import { LINES } from '../src/story/chapters';
import { Story, type Screen } from '../src/story/story';
import { Talk, type Flags } from '../src/story/talk';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { OPEN } from '../src/world/open';
import { think, type Skill } from './bot';

export const ARENAS = ['crater', 'choir', 'mire'] as const;
export interface Fight {
  won: boolean;
  time: number;
  taken: number;
  potions: number;
  /** How much of the boss was left, from 0 to 1. */
  left: number;
  /** When each part of the fight began. */
  parts: number[];
  by: Record<string, number>;
  flags: Flags;
  world: World;
  story: Story;
  saves: string[];
}
/** A screen on which nothing is to be seen. */
export function blind(o: { hero: () => Hero; flags: Flags; choose?: (n: number) => number; saves?: string[]; news?: string[] }): Screen {
  const nothing = (): void => undefined;
  const base: Partial<Screen> = {
    talk: (lines, over) => {
      const talk = new Talk(lines, { who: o.hero().who, scores: o.hero().scores, flags: o.flags });
      for (let i = 0; talk.now && i < 50; i++) talk.choices.length ? talk.choose(o.choose?.(talk.choices.length) ?? 0) : talk.next();
      over();
    },
    save: (place) => void o.saves?.push(place),
    news: (title) => void o.news?.push(title),
    shop: (_k, over) => over(), craft: (_k, over) => over(), atlas: (_k, over) => over(), outro: (over) => over(), show: (_f, over) => over(), side: (_i, over) => over(false),
  };
  return new Proxy(base, { get: (b, k) => (b as Record<string | symbol, unknown>)[k] ?? nothing }) as Screen;
}

export function enterLair(area: string, job: string, o: { seed?: number; level?: number; tier?: number; place?: string; alone?: boolean; choose?: (n: number) => number; flags?: Flags } = {}): { world: World; story: Story; flags: Flags; saves: string[]; news: string[] } {
  const who = plainCharacter(job);
  if (job === 'sorcerer') who.path = Object.keys(abilities.bloodlines)[(o.seed ?? 1) % 5]!;
  const level = o.level ?? 25;
  const save = stateAt({ area, place: 'fight', open: true }, who, { level, tier: o.tier ?? 4 });
  const map = new GameMap(mapData(area, 0, true));
  const hero = new Hero(who).put(map.data.start.x, map.data.start.y);
  const k = kit(who, level, o.tier ?? 4, Number(save.player.moments));
  hero.bag = [...(k.bag as string[])];
  Object.assign(hero.worn, k.worn as Record<GearSlot, string>);
  hero.setLevel(level);
  hero.talents.extra = Number(k.moments);
  hero.talents.load(k.talents);
  hero.powers.load(k.powers);
  hero.hp = hero.maxHp;
  hero.mana = hero.maxMana;
  hero.potions = Number(k.potions);
  const world = new World(map, o.seed ?? 1, hero);
  const flags: Flags = { ...save.flags, ...o.flags };
  if (o.alone) flags.world = JSON.stringify({ crew: [] });
  const saves: string[] = [];
  const news: string[] = [];
  const story = new Story(world, blind({ hero: () => hero, flags, choose: o.choose, saves, news }), flags, o.place ?? 'fight', openPlan(area)!.run, LINES);
  return { world, story, flags, saves, news };
}

export function fightLair(area: string, job: string, skill: Skill, o: Parameters<typeof enterLair>[2] & { limit?: number; each?: (w: World) => void } = {}): Fight {
  const { world: w, story, flags, saves } = enterLair(area, job, o);
  const lair = OPEN[area]!.boss!;
  const parts: number[] = [];
  const by: Record<string, number> = {};
  const limit = o.limit ?? 900;
  let taken = 0;
  let began = -1;
  let left = 1;
  const potions = w.hero.potions;
  const used = { n: potions };
  for (let i = 0; i < limit * 60 && w.hero.alive; i++) {
    w.tick(w.scene ? { move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set() } : think(w, skill, lair.ring), false);
    story.tick();
    const boss = w.boss();
    if (boss) {
      if (began < 0) began = w.time;
      left = boss.hp / boss.maxHp;
      if (parts.length <= boss.phase) parts.push(Math.round(w.time - began));
    } else if (began >= 0) {
      left = 0;
      break;
    }
    for (const e of w.events) if (e.type === 'hit' && e.target === w.hero) {
      taken += e.amount;
    }
    used.n = w.hero.potions;
    o.each?.(w);
    w.events.length = 0;
  }
  return { won: left === 0 && w.hero.alive, time: Math.round(w.time - Math.max(0, began)), taken: Math.round(taken), potions: potions - used.n, left, parts, by, flags, world: w, story, saves };
}
