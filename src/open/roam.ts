import { cast } from '../core/cast';
import { folkFigure, people } from '../core/folk';
import type { Point } from '../core/settings';
import { t } from '../core/strings';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import { MIDFOLK, populate as fillMidstad, settle, WATCH } from '../story/citizens';
import type { ChapterPlan } from '../story/chapters';
import { TICK } from '../core/loop';
import { arm } from '../story/party';
import { Road } from '../story/road';
import type { Script, Story } from '../story/story';
import type { Line } from '../story/talk';
import { populate as fillTown, townsfolk } from '../story/townsfolk';
import { mapData } from '../world/maps';
import { arriveAt, OPEN } from '../world/open';
import { nodesOf } from '../world/sow';
import { VILLAGES } from '../world/village';
import { enemies } from '../core/data';
import { Errands, taskFigures, TASKS } from './errands';
import { pensOf, residents, Townsfolk, type Resident } from './folk';
import { Incursion, Threats, type Dangers } from './foes';
import { Gather, stations } from './gather';
import { lairOf, waysToLairs } from './lair';
import { openRules, OpenState } from './state';
import { WILD, Wildlife } from './wildlife';
import wildlifeJson from '../../data/wildlife.json';

interface Fixed {
  who: string;
  at: [number, number];
  face?: number;
  talk: string;
  clip?: string;
}
type Trader = [kind: 'smith' | 'healer' | 'supplies' | 'seer', at: [number, number], who: string | null];
type Land = Dangers & { traders?: Trader[]; crowd?: string; people?: Fixed[] };
export const LANDS = OPEN as unknown as Record<string, Land>;
/** Which jobs sell something. */
const SELLS: Record<string, Trader[0]> = { trader: 'supplies', smith: 'smith', priest: 'healer', baker: 'supplies' };
const CREW: Record<string, { armed: string; calm: string }> = { decimus: { armed: 'decimus_armed', calm: 'decimus_armed_calm' }, ewan: { armed: 'ewan', calm: 'ewan_calm' } };

const wildHere = (area: string): string[] => {
  const o = LANDS[area]!;
  // No animal stays where one of the three lives
  if (o.kind === 'hall' || OPEN[area]!.boss) return [];
  if (o.kind === 'city') return wildlifeJson.city;
  return mapData(area, 0, true).theme === 'pass' ? wildlifeJson.snow : WILD.filter((k) => wildlifeJson.kinds[k as 'deer'].where.length);
};
const traderFace = (o: Land, kind: Trader[0], who: string | null): string => who ?? folkFigure(o.mix, { smith: 'smith', healer: 'wife', supplies: 'trader', seer: 'granny' }[kind], 0.1, 1);

/** Who has to be drawn before a world boss can get up. */
const LAIRS: Record<string, string[]> = { lord_risen: ['demon_lord', ...['hell_thrall', 'infernal_hexer'].flatMap((id) => enemies.get(id)!.figures)], black_wing: ['angel_boss'], mire_lady: ['mire_lady', 'mire_lady_dark', 'croaker', 'lily_pad'] };
const plans = new Map<string, ChapterPlan>();
/** Every area of the open world as one chapter: who has to be drawn, and what runs there. */
export function openPlan(area: string): ChapterPlan | undefined {
  const o = LANDS[area];
  if (!o) return undefined;
  const ready = plans.get(area);
  if (ready) return ready;
  const map = mapData(area, 0, true);
  const foes = [...(o.camps ?? []), ...(o.packs ?? [])].flatMap((c) => Object.keys(c.kinds));
  for (const q of TASKS) if (q.area === area) foes.push(...Object.keys(q.foes ?? {}));
  const rift = o.rifts?.length ? openRules.rift.waves.flatMap((w) => Object.keys(w)) : [];
  const figures = (ids: string[]): string[] => ids.flatMap((id) => enemies.get(id)?.figures ?? []);
  const list = residents(map, o.mix).map((r) => r.figure);
  const plan: ChapterPlan = {
    area, run: roam,
    cast: [...new Set([...(OPEN[area]!.boss ? LAIRS[OPEN[area]!.boss!.id]! : []), 'decimus_armed', 'decimus_armed_calm', 'ewan', 'ewan_calm', 'chest', 'chest_open', ...list, ...new Set(nodesOf(map).filter((n) => n.kind !== 'fish').flatMap((n) => [`gn_${n.kind}`, `gn_${n.kind}_0`])), ...figures(foes), ...taskFigures(area), ...wildHere(area), ...pensOf(map).flatMap((p) => p.kinds), ...(map.grow ? ['owl'] : []), ...(area === 'march' ? ['wagon'] : []), ...(o.harbour ? ['sailor'] : []), ...(o.traders ?? []).map(([kind, , who]) => traderFace(o, kind, who)), ...(o.people ?? []).map((p) => p.who), ...(area === 'midstad' ? [...MIDFOLK, ...WATCH, 'highlander_calm', 'highlander_calm_f'] : [])])],
    speakers: ['decimus', 'ewan', ...(o.people ?? []).map((p) => p.who)],
    crowd: () => (o.crowd && area !== 'midstad' ? townsfolk(o.crowd) : []),
    /** Demons only come when a rift opens: their pictures are drawn when that is so. */
    late: () => figures(rift),
  };
  plans.set(area, plan);
  return plan;
}
/** The pictures depend on the graphics quality. */
export const forgetPlans = (): void => plans.clear();

/** What runs in every area once the war is over. There is no script: the world goes on, and the hero with it. */
export function* roam(s: Story): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  const id = w.map.data.id;
  const land = LANDS[id]!;
  const state = OpenState.load(flags);
  const now = (): number => state.days + w.day;
  h.unarmed = false;
  h.cap = 0;
  h.team = 'hero';
  h.riding = null;
  h.load = '';
  const came = s.place;
  const go = (p: Point): void => {
    h.put(p.x, p.y);
    w.map.collide(h, h.r);
  };
  if (came.startsWith('from:')) go(arriveAt(w.map.data, came.slice(5)));
  else if (came.startsWith('stone:')) {
    const o = w.map.data.objects.find((q) => q.type === 'waystone' && q.id === came.slice(6));
    go(o ? { x: o.x, y: o.y + 1.2 } : w.map.data.start);
  } else if (came === 'harbour' && land.harbour) go({ x: land.harbour[0] - 1.6, y: land.harbour[1] });
  else if (came === 'start') {
    const q = land.stones?.[0];
    go(q ? { x: q.x, y: q.y + 1.2 } : w.map.data.start);
  }
  h.z = w.map.rise(h.x, h.y, 9);
  h.angle = Math.PI / 2;
  s.place = 'here';
  const outside = land.kind !== 'hall';

  // ---- Those who walk with the hero
  const crew: { id: string; a: Actor }[] = [];
  for (const [i, who] of state.crew.entries()) {
    const c = CREW[who];
    if (!c) continue;
    const a = s.call(who, c.armed, 'hero', h.x + (i ? 1.2 : -1.2), h.y + 0.7, 100);
    arm(a, h.level, c.armed);
    w.map.collide(a, a.r);
    a.angle = h.angle;
    crew.push({ id: who, a });
  }

  // ---- Those who live here
  const folk = w.map.data.villages?.length ? new Townsfolk(w, residents(w.map.data, land.mix)) : null;
  const words = people.words as Record<string, string[]>;
  if (id === 'midstad') {
    fillMidstad(s, w.map.data.city!, true, words.brandaria);
    settle(w);
  } else if (land.crowd) fillTown(s, land.crowd, true, words.reichtonia);
  for (const p of land.people ?? []) {
    const q = { x: p.at[0], y: p.at[1] };
    w.map.collide(q, 0.32);
    const a = w.join(p.who, '', 'folk', q.x, q.y, 80, p.clip ? null : new Bystander(q, p.face ?? Math.PI / 2));
    a.angle = p.face ?? Math.PI / 2;
    if (p.clip) a.play(p.clip);
    s.chat(a, p.talk);
  }
  for (const [kind, at, who] of land.traders ?? []) {
    const q = { x: at[0], y: at[1] };
    w.map.collide(q, 0.32);
    const a = w.join(traderFace(land, kind, who), '', 'folk', q.x, q.y, 60, new Bystander(q, Math.PI / 2));
    a.angle = Math.PI / 2;
    s.trade(a, kind);
    w.marks.push({ x: q.x, y: q.y, kind: 'shop', name: t(`shop.open.${kind}`) });
  }
  const gather = new Gather(s, state, now);
  const threats = new Threats(s, land, state, now);
  const errands = new Errands(s, state, folk, threats, now);
  const rift = new Incursion(s, threats, state);
  const villages = (w.map.data.villages ?? []).map((v) => VILLAGES[v]!).map((v) => ({ x: v.x, y: v.y, r: v.r, name: v.name }));
  const wild = new Wildlife(w, pensOf(w.map.data), wildHere(id), villages);
  if (state.rift?.area === id) w.marks.push({ x: state.rift.at[0], y: state.rift.at[1], kind: 'danger', name: t('rift.name'), r: 5 });

  // ---- Ways out
  for (const e of land.exits) w.marks.push({ x: e.at[0], y: e.at[1], kind: 'exit', name: t('open.to', { where: OPEN[e.to]!.name }) });
  const leave = (area: string, place: string): void => {
    w.scene = true;
    state.keep(flags);
    screen.go(area, place);
  };
  if (land.harbour) {
    const q = { x: land.harbour[0], y: land.harbour[1] };
    w.map.collide(q, 0.32);
    const a = w.join('sailor', '', 'folk', q.x, q.y, 60, new Bystander(q, Math.PI / 2));
    w.marks.push({ x: q.x, y: q.y, kind: 'exit', name: t('open.ship') });
    w.uses.push({ x: q.x, y: q.y, r: 1.9, label: 'use.sail', on: a, act: () => s.meanwhile((function* (): Script {
      const ports = Object.entries(LANDS).filter(([k, o]) => o.harbour && k !== id).map(([k]) => k);
      flags.port = 0;
      yield* s.tell([{ who: 'sailor', text: t('open.sail'), mood: 'warm', choices: [...ports.map((k, i) => ({ text: OPEN[k]!.name, set: { port: i + 1 } })), { text: t('open.stay') }] }]);
      const to = ports[Number(flags.port) - 1];
      delete flags.port;
      if (to) leave(to, 'harbour');
    })()) });
  }
  things(s, state, now);
  stations(s);
  if (id === 'march') s.meanwhile(carter(s));

  yield* s.wait(0.2);
  if (id === 'midstad') settle(w);
  screen.black(null);
  w.scene = false;
  s.aim('');
  if (!flags.freed) {
    flags.freed = true;
    screen.news(t('open.begin'), t('open.begin.line'), true);
  } else screen.news(land.name, t(`open.area.${id}`));
  state.keep(flags);
  s.meanwhile(waysToLairs(s, state));
  if (OPEN[id]!.boss) s.meanwhile(lairOf(s, OPEN[id]!.boss!, state, came === 'fight'));
  s.mark('here');

  // ---- And on it goes
  let clock = w.day;
  let beat = 0;
  let near = '';
  let armed = false;
  let greet: World['uses'][number] | null = null;
  while (true) {
    if (w.day < clock - 0.5) {
      state.days++;
      state.keep(flags);
    }
    clock = w.day;
    folk?.tick();
    threats.tick();
    errands.tick();
    rift.tick();
    wild.tick();
    gather.tick();
    // Weapons stay sheathed where people live
    const home = villages.find((v) => Math.hypot(v.x - h.x, v.y - h.y) < v.r + 4);
    w.quietPlace = land.kind === 'city' || land.kind === 'hall' || !!home;
    if (home && home.name !== near) screen.place(home.name);
    near = home?.name ?? '';
    if (!w.scene && !w.boss()) for (const e of land.exits) {
      const d = Math.hypot(e.at[0] - h.x, e.at[1] - h.y);
      if (d < e.r && armed && !w.scene) {
        leave(e.to, `from:${id}`);
        yield* s.wait(99);
      }
    }
    if (armed && !w.scene) for (const [a, b] of land.gates ?? []) for (const [p, q] of [[a, b], [b, a]] as const) if (Math.hypot(p[0] - h.x, p[1] - h.y) < 1.1) {
      // Through the dark of the gate
      w.scene = true;
      screen.black('');
      yield* s.wait(0.7);
      const way = q[1] > p[1] ? 1.9 : -1.9;
      go({ x: q[0], y: q[1] + way });
      for (const [i, c] of crew.entries()) c.a.put(h.x + (i ? 1 : -1), h.y + way * 0.3);
      h.angle = way > 0 ? Math.PI / 2 : -Math.PI / 2;
      yield* s.wait(0.2);
      screen.black(null);
      w.scene = false;
    }
    if (!armed) armed = land.exits.every((e) => Math.hypot(e.at[0] - h.x, e.at[1] - h.y) > e.r + 0.8);
    if (++beat % 10 === 0) {
      for (const c of crew) {
        const f = CREW[c.id]!;
        c.a.figure = w.peace ? f.calm : f.armed;
      }
      if (folk) greet = greeting(s, folk, errands, greet);
    }
    if (beat % 300 === 0) {
      const area = outside ? Incursion.season(state, now(), LANDS, () => w.rng.next(), id) : null;
      if (area) {
        screen.alarm('up');
        screen.news(t('rift.news'), t('rift.news.line', { where: OPEN[area]!.name }), true);
        if (area === id) w.marks.push({ x: state.rift!.at[0], y: state.rift!.at[1], kind: 'danger', name: t('rift.name'), r: 5 });
        state.keep(flags);
      }
      if (!state.rift) w.marks = w.marks.filter((m) => m.kind !== 'danger');
    }
    flags.potions = h.potions;
    state.played += TICK / 60;
    if (beat % 900 === 0) state.keep(flags);
    yield;
  }
}

/** A farmer's wagon that is always on the road, from one end of the valley to the other. */
function* carter(s: Story): Script {
  const { world: w } = s;
  const road = new Road((w.map.data.grow!.roads[0]!.points as [number, number][]).map(([x, y]) => ({ x, y })));
  let at = w.rng.range(road.length * 0.2, road.length * 0.8);
  let way = 1;
  const wagon = w.join('wagon', '', 'folk', 0, 0, 400);
  wagon.r = 0.7;
  wagon.untouchable = true;
  while (true) {
    // Waits for whoever stands in the way, and does not work at night
    const p = road.at(at, 0.6 * way);
    const ahead = road.at(at + way * 2.2, 0.6 * way);
    const stands = w.actors.some((a) => a !== wagon && a.alive && !a.ghost && Math.hypot(a.x - ahead.x, a.y - ahead.y) < 1.3);
    const works = w.day > 0.26 && w.day < 0.82 && !stands && !w.inCombat;
    if (works) at += way * TICK * 1.5;
    if (at > road.length - 14 || at < 14) way = -way;
    wagon.x = p.x;
    wagon.y = p.y;
    wagon.wx = wagon.wy = 0;
    wagon.angle = p.angle + (way < 0 ? Math.PI : 0);
    wagon.play(works ? 'walk' : 'idle', 0.6);
    yield;
  }
}

/** The one resident who can be spoken to right now: the closest. */
function greeting(s: Story, folk: Townsfolk, errands: Errands, old: World['uses'][number] | null): World['uses'][number] | null {
  const { world: w } = s;
  const h = w.hero;
  let best: Resident | null = null;
  let near = 1.9;
  for (const r of folk.all) {
    if (!r.actor) continue;
    const d = Math.hypot(r.actor.x - h.x, r.actor.y - h.y);
    if (d < near) [near, best] = [d, r];
  }
  w.uses = w.uses.filter((u) => u !== old);
  if (!best?.actor) return null;
  const r = best;
  const task = errands.actFor(r.id);
  const sells = SELLS[r.job];
  const use = { x: r.actor!.x, y: r.actor!.y, r: 1.9, on: r.actor!, label: task ? 'use.talk' : sells ? `use.shop.${sells}` : 'use.greet', act: task ?? (sells ? (): void => s.shopAt(sells) : (): void => folk.greet(r)) };
  w.uses.push(use);
  return use;
}

/** Benches, wells, boards, shrines and stones: small things to do on the way. */
function things(s: Story, state: OpenState, now: () => number): void {
  const { world: w, screen } = s;
  const h = w.hero;
  const say = (text: string, choices?: Line['choices']): Line => ({ who: '', text, ...(choices ? { choices } : {}) });
  const read = (key: string): void => s.meanwhile(s.tell([say(t(key))]));
  /** Lets the hours go by. */
  const sleep = (to: number): Script => (function* (): Script {
    w.scene = true;
    screen.black('');
    yield* s.wait(1.1);
    if (to < w.day) state.days++;
    screen.hour(to);
    w.day = to;
    h.refill();
    h.powers.rest();
    yield* s.wait(0.3);
    screen.black(null);
    w.scene = false;
    state.keep(s.flags);
    s.mark('here');
  })();
  for (const o of w.map.data.objects) {
    const at = { x: o.x, y: o.y + 0.4, r: 1.6 };
    if (o.type === 'bench') w.uses.push({ ...at, label: 'use.bench', act: () => s.meanwhile((function* (): Script {
      s.flags.sit = 0;
      yield* s.tell([say(t('open.bench'), [{ text: t('open.bench.evening'), set: { sit: 1 } }, { text: t('open.bench.morning'), set: { sit: 2 } }, { text: t('open.bench.up') }])]);
      const n = Number(s.flags.sit);
      delete s.flags.sit;
      if (n) yield* sleep(n === 1 ? 0.8 : 0.3);
    })()) });
    if (o.type === 'well') w.uses.push({ ...at, r: 1.9, label: 'use.drink', act: () => {
      w.heal(h, h.maxHp * 0.25);
      w.emit({ type: 'splash', x: o.x, y: o.y + 0.5, power: 0.5 });
    } });
    if (o.type === 'shrine' || o.type === 'high_cross') w.uses.push({ ...at, label: 'use.pray', act: () => {
      h.mana = h.maxMana;
      w.heal(h, h.maxHp * 0.1);
      w.emit({ type: 'words', text: t('open.shrine'), x: o.x, y: o.y - 1, tone: 'white' });
    } });
    if (o.type === 'memorial') w.uses.push({ ...at, y: o.y + 0.8, r: 2, label: 'use.stone', act: () => read(`open.memorial.${w.map.data.id}`) });
    if (o.type === 'board') w.uses.push({ ...at, y: o.y + 0.5, r: 1.8, label: 'use.board', act: () => {
      const list = TASKS.filter((q) => q.area === w.map.data.id && (!state.tasks[q.id] || (state.tasks[q.id]!.s === 'done' && now() > state.tasks[q.id]!.day + 1.6)));
      s.meanwhile(s.tell([say(list.length ? `${t('open.board')} ${list.map((q) => `${q.giver.name}: ${q.title}`).join('. ')}.` : t('open.board.empty'))]));
    } });
  }
}
export const nameOf = (figure: string): string => cast(figure).name;
