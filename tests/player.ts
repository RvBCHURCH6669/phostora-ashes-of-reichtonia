import { FIGURES, LATE } from '../src/art/defs';
import type { Intent } from '../src/core/input';
import { SQUASH } from '../src/core/space';
import type { Point } from '../src/core/settings';
import { World } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import { abilities } from '../src/core/data';
import { t } from '../src/core/strings';
import { Hero } from '../src/entities/hero';
import { CHAPTERS, LINES } from '../src/story/chapters';
import { Story, type Screen } from '../src/story/story';
import { Talk, type Flags } from '../src/story/talk';
import { Flow } from '../src/world/flow';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import numbers from '../data/story.json';
import { placeOf, type Stop } from '../src/story/march';
import { Road } from '../src/story/road';
import { think, type Skill } from './bot';

export interface Told {
  /** Where the chapter led, or null when the hero fell or time ran out. */
  to: string | null;
  fell: boolean;
  time: number;
  taken: number;
  potions: number;
  low: number;
  level: number;
  saves: string[];
  said: string[];
  /** The peoples whose offer was shown. */
  sides: string[];
  /** Which flags burned and which were hung. */
  flown: string[];
  flags: Flags;
  world: World;
}

const passRoad = new Road(numbers.pass.road.map(([x, y]) => ({ x: x!, y: y! })));
const LEADERS = ['nolan', 'joseph_hurt', 'brunna', 'ayo', 'seluc', 'lucian'];
/** Plays a whole chapter without a screen: walks where the goal says, fights on the way, and answers with the first choice that works. */
export function tell(area: string, job: string, skill: Skill, o: { place?: string; seed?: number; people?: string; body?: 'm' | 'f'; flags?: Flags; limit?: number; pick?: number; level?: number; each?: (w: World) => void; help?: readonly string[]; watch?: (s: Story) => void } = {}): Told {
  const plan = CHAPTERS[area]!;
  const seed = o.seed ?? 1;
  const map = new GameMap(mapData(area, Number(o.flags?.siege ?? 0)));
  const who = plainCharacter(job, o.people ?? 'reichtonian', o.body ?? 'm');
  who.name = 'Tessa Vale';
  if (job === 'sorcerer') who.path = Object.keys(abilities.bloodlines)[seed % 5]!;
  const hero = new Hero(who).put(map.data.start.x, map.data.start.y);
  if (o.level) hero.setLevel(o.level);
  const w = new World(map, seed, hero);
  const flags: Flags = { ...o.flags };
  const out: Told = { to: null, fell: false, time: 0, taken: 0, potions: 0, low: 1, level: 1, saves: [], said: [], sides: [], flown: [], flags, world: w };
  let sword: Point | null = null;
  let heading = '';
  const screen: Screen = {
    talk: (lines, over) => {
      const talk = new Talk(lines, { who, scores: hero.scores, flags });
      for (let i = 0; talk.now && i < 200; i++) {
        out.said.push(`${talk.now.who}: ${talk.text}`);
        const can = talk.choices.map((c, n) => (c.works ? n : -1)).filter((n) => n >= 0);
        if (talk.choices.length) talk.choose(can[(o.pick ?? 0) % can.length]!);
        else talk.next();
      }
      over();
    },
    black: () => undefined, film: () => undefined, hint: () => undefined, gate: () => undefined, torn: () => undefined, music: () => undefined, news: () => undefined, card: () => undefined, move: () => undefined, sails: () => undefined, wreck: () => undefined, zoom: () => undefined, roar: () => void out.flown.push('roar'), ahead: () => undefined, hour: () => undefined, shop: (_kind, over) => over(), atlas: (_at, over) => over(), sky: () => undefined, heart: () => undefined, horn: () => undefined, finale: () => void (out.to = 'end'), place: (name) => void out.flown.push(`place ${name}`), caption: () => undefined, outro: (over) => over(), crumble: (id) => void out.flown.push(`crumble ${id}`), wheels: () => undefined, armies: (over) => { out.flown.push('armies'); over(); }, show: (film, over) => { out.flown.push(`film ${film}`); over(); }, heaven: () => undefined, pipes: () => undefined, redress: () => undefined, banners: (state, kind) => void out.flown.push(`${state} ${kind ?? 'all'}`), doors: () => undefined, alarm: (side) => void out.flown.push(`alarm ${side}`),
    side: (id, over) => {
      // Reads all six offers before taking one, as the story invites them to
      out.sides.push(id);
      over(id === 'brandaria' && out.sides.length > 6);
    },
    save: (place) => void out.saves.push(place),
    go: (next) => void (out.to = next),
    end: () => void (out.to = 'end'),
  };
  const story = new Story(w, screen, flags, o.place ?? 'start', plan.run, LINES);
  const flow = new Flow(map);
  const siege = area === 'midstad_hall' || (area === 'midstad' && !['start', 'city'].includes(o.place ?? 'start'));
  const way = map.data.grow ? new Road(map.data.grow.roads[0]!.points.map(([x, y]) => ({ x, y }))) : null;
  /** Where a player would go next. */
  const goal = (): Point | null => {
    if (area === 'tripolis_jail') return story.goal === t('goal.weapon') ? sword : story.goal === t('goal.out') ? { x: 40, y: 21.5 } : null;
    if (area === 'the_ship') return story.goal === t('goal.deck') ? { x: hero.riding!.ship.x + 18.6, y: hero.riding!.ship.y - 1.9 } : null;
    if (area === 'athanor') {
      if (story.goal === t('goal.sides')) {
        // From door to door: finding a way through a crowd is not what this is about
        const next = LEADERS[out.sides.length] ?? 'lucian';
        const a = w.actors.find((x) => x.kind === next)!;
        if (!w.scene && w.use?.on !== a) hero.put(a.x - 0.5, a.y + 0.7);
        return null;
      }
      return story.goal === t('goal.hall') ? (hero.y > 76.6 && hero.y < 82 ? { x: 96.8, y: 75 } : hero.y > 71 && hero.y <= 76.6 ? { x: 96.6, y: 69 } : hero.y >= 82 ? { x: 100, y: hero.y - 6 } : { x: 100, y: 66 }) : null;
    }
    if (area === 'athanor_hall') return story.goal === t('goal.outside') ? { x: 20, y: 28.8 } : null;
    if (area === 'the_crossing') return story.goal === t('goal.crossing') ? { x: hero.riding!.ship.x + 18.6, y: hero.riding!.ship.y - 1.9 } : null;
    if (area === 'cove') return story.goal === t('goal.inland') ? (hero.y > 20 ? { x: 30, y: 19 } : hero.x > 25 ? { x: 24, y: 14.8 } : { x: 5, y: 11.4 }) : { x: 30, y: 24.6 };
    if (area === 'march') {
      const foe = w.foes().filter((a) => a.alert && !a.shy).sort((a, b) => a.gap(hero.x, hero.y) - b.gap(hero.x, hero.y))[0];
      if ((story.goal === t('goal.chase') || story.goal === t('goal.river')) && foe) return foe;
      const s0 = way!.near(hero).s;
      const along = (v: Stop): number => way!.near(placeOf(map.data, v)).s;
      const stops = [...(numbers.march.stops as unknown as Stop[])].sort((a, b) => along(a) - along(b));
      const next = stops.find((v) => (o.help ?? []).includes(v.id) && !flags[v.id] && along(v) > s0 - 16);
      // Once somebody has turned off the road for a village, they see it through
      if (next) {
        const p = placeOf(map.data, next);
        if (heading === next.id || way!.near(p).s < s0 + 7) {
          heading = next.id;
          return { x: p.x, y: p.y + 0.9 };
        }
      }
      const n = way!.near(hero);
      return n.off > 3 ? way!.at(n.s) : way!.at(Math.min(way!.length - 8, n.s + 7));
    }
    if (area === 'pass') {
      if (story.goal === t('goal.gate')) return { x: 28, y: 15.4 };
      const wagons = w.actors.filter((a) => a.kind === 'wagon' && !a.gone);
      const last = wagons.at(-1) ?? { x: 28, y: 20 };
      // Whatever stands at the wagons first, then whatever comes near
      const foe = w.foes().filter((a) => a.alert && !a.high && !a.shy).sort((a, b) => a.gap(last.x, last.y) - b.gap(last.x, last.y))[0];
      if (foe && foe.gap(last.x, last.y) < 12) return foe;
      const s = passRoad.near(last).s;
      return passRoad.at(Math.max(1, s - 3));
    }
    if (siege) {
      if (!w.scene && w.beacon) return w.beacon;
      const task = w.marks.find((m) => m.kind === 'task');
      const foe = w.foes().filter((a) => !a.untouchable && !a.riding).sort((a, b) => a.gap(hero.x, hero.y) - b.gap(hero.x, hero.y))[0];
      return task && (!foe || foe.gap(hero.x, hero.y) > 5) ? task : (foe ?? null);
    }
    if (area === 'midstad') return story.goal === t('goal.midstad') ? { x: 120, y: Math.max(126.5, hero.y - 9) } : null;
    if (area === 'the_wall') return story.goal === t('goal.fergus') ? { x: 32.2, y: 24.5 } : story.goal === t('goal.wall') ? { x: 30, y: 24.4 } : null;
    if (area === 'tripolis_street') {
      if (story.goal === t('goal.stand')) return { x: 63, y: 26.5 };
      if (story.goal !== t('goal.docks')) return null;
      // One corner after the other: the way is known only forty steps ahead
      const far = flags.stood ? { x: 97, y: 22.6 } : { x: 61, y: 21 };
      return far.x - hero.x > 24 ? { x: hero.x < 62 ? 76 : hero.x + 20, y: hero.x < 58 ? 24 : 20.6 } : far;
    }
    return story.goal === t('goal.fall') ? { x: 45, y: 38.4 } : { x: 32, y: 28.6 };
  };
  const drawn = new Set([...plan.cast, ...(plan.more?.[o.place ?? 'start']?.cast ?? []), ...(plan.crowd?.() ?? []), ...Object.keys(FIGURES).filter((id) => !LATE.includes(id)), 'hero']);
  const start = hero.potions;
  let was: Point = { x: hero.x, y: hero.y };
  let still = 0;
  let detour = 0;
  let side = 1;
  let aim: Point = { x: 0, y: 0 };
  let best = 99;
  let since = 0;
  while (w.time < (o.limit ?? 260) && hero.alive && !out.to) {
    const to = goal();
    const hurry = area === 'tripolis_docks' && story.goal === t('goal.fall');
    let i: Intent = think(w, skill, to ?? hero, hurry || story.goal === t('goal.gate') ? 1.4 : area === 'tripolis_docks' ? 7 : 8);
    const fights = !!w.foes().find((a) => !a.shy && !a.untouchable && a.gap(hero.x, hero.y) < (hurry || story.goal === t('goal.gate') ? 1.4 : area === 'tripolis_docks' ? 7 : 8));
    if (!fights || (siege && w.beacon)) {
      const d = to ? Math.hypot(to.x - hero.x, to.y - hero.y) : 0;
      if (to && d > 0.6) {
        flow.aim(to, w.time);
        const a = (map.wayClear(hero, to) ? undefined : flow.way(hero)) ?? Math.atan2(to.y - hero.y, to.x - hero.x);
        // Around crates and fallen beams
        still = Math.hypot(hero.x - was.x, hero.y - was.y) < 0.03 ? still + 1 : 0;
        was = { x: hero.x, y: hero.y };
        if (still > 8 && detour <= 0) {
          detour = 40;
          side = -side;
        }
        // Walking to and fro without getting anywhere? A person would try another way
        if (Math.hypot(to.x - aim.x, to.y - aim.y) > 1.5 || d < best - 0.5) [aim, best, since] = [{ x: to.x, y: to.y }, d, w.time];
        else if (w.time - since > 4) {
          [best, since, detour] = [d, w.time, 50 + ((w.ticks * 7) % 50)];
          side = (w.ticks % 5) - 2 || 1;
        }
        const bend = detour-- > 0 ? side * 1.5 : 0;
        i = { ...i, move: { x: Math.cos(a + bend), y: Math.sin(a + bend) * SQUASH } };
      }
    }
    if (area === 'athanor' && story.goal === t('goal.sides') && w.use?.on?.kind === (LEADERS[out.sides.length] ?? 'lucian')) i = { ...i, move: { x: 0, y: 0 }, pressed: new Set(['interact']) };
    if (siege && !w.scene && w.use && !/shop|talk|sit|look/.test(w.use.label) && (w.beacon || hero.load || !w.foes().some((a) => a.gap(hero.x, hero.y) < 3))) i = { ...i, move: { x: 0, y: 0 }, held: true, pressed: w.use.hold ? new Set() : new Set(['interact']) };
    if (area === 'the_wall' && w.use) i = { ...i, move: { x: 0, y: 0 }, pressed: new Set(['interact']) };
    if (area === 'march' && w.use && w.use.label !== 'rest.prompt' && !w.foes().some((a) => a.alert && a.gap(hero.x, hero.y) < 5)) i = { ...i, move: { x: 0, y: 0 }, held: true, pressed: new Set(['interact']) };
    w.tick(i, false);
    story.tick();
    o.watch?.(story);
    for (const a of w.actors) if (!drawn.has(a.figure)) throw new Error(`${area}: "${a.figure}" is not in the chapter's list of pictures.`);
    o.each?.(w);
    for (const e of w.events) {
      if (e.type === 'hit' && e.target === hero) out.taken += e.amount;
      if (e.type === 'weapon') sword = Number.isFinite(e.x) ? { x: e.x, y: e.y } : null;
    }
    w.events.length = 0;
    out.low = Math.min(out.low, hero.hp / hero.maxHp);
  }
  out.fell = !hero.alive;
  out.time = Math.round(w.time);
  out.potions = start - hero.potions;
  out.level = hero.level;
  return out;
}
