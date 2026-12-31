import { t } from '../src/core/strings';
import { describe, expect, it } from 'vitest';
import raw from '../data/cast.json';
import { FIGURES } from '../src/art/defs';
import { cast, inCast } from '../src/core/cast';
import { plainCharacter } from '../src/core/character';
import { World } from '../src/combat/world';
import { Actor } from '../src/entities/actor';
import { Soldier } from '../src/entities/allies';
import { AZURE } from '../src/story/people';
import type { Intent } from '../src/core/input';
import { Hero } from '../src/entities/hero';
import { CHAPTERS, LINES } from '../src/story/chapters';
import { Story } from '../src/story/story';
import { Talk, able, holds, type Flags, type Line, type Listener } from '../src/story/talk';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { looks, peoples, tuning } from '../src/core/data';
import { SKILLS } from './bot';
import numbers from '../data/story.json';
import { tell } from './player';

const files = import.meta.glob<Record<string, Line[]>>('/data/dialogue/*.json', { eager: true, import: 'default' });
const listener = (people = 'dwarf', body: 'm' | 'f' = 'f', flags: Flags = {}): Listener => {
  const who = plainCharacter('fighter', people, body);
  who.name = 'Tessa Vale';
  return { who, scores: { str: 15, dex: 10, con: 12, int: 9, wis: 11, cha: 13 }, flags };
};
const every = (lines: readonly Line[]): Line[] => lines.flatMap((l) => [l, ...(l.choices ?? []).flatMap((c) => every(c.then ?? []))]);

describe('talks', () => {
  it('checks people, body, scores and what has happened', () => {
    const l = listener('dwarf', 'f', { saved: true });
    expect(holds('people=dwarf', l)).toBe(true);
    expect(holds('body=m', l)).toBe(false);
    expect(holds('str>=15 & saved', l)).toBe(true);
    expect(holds('!saved | people=goblin', l)).toBe(false);
    expect(able('str 13', l)).toBe(true);
    expect(able('int 13', l)).toBe(false);
  });
  it('skips what does not fit, fills in the name, and adds up hidden numbers', () => {
    const l = listener();
    const talk = new Talk([{ who: 'decimus', if: 'people=goblin', text: 'no' }, { who: 'decimus', text: 'Hello, {name}.', choices: [{ text: 'a', need: 'int 18' }, { text: 'b', set: { kindness: 2 }, then: [{ who: 'decimus', text: 'then' }] }] }, { who: '', text: 'end' }], l);
    expect(talk.text).toBe('Hello, Tessa.');
    talk.choose(0);
    expect(talk.text).toBe('Hello, Tessa.');
    talk.choose(1);
    expect(l.flags.kindness).toBe(2);
    expect(talk.text).toBe('then');
    expect(talk.next()).toBe(true);
    expect(talk.next()).toBe(false);
  });
  it('only lets people speak who exist, with at most four answers and no banned words', () => {
    for (const [id, lines] of Object.entries(LINES)) {
      for (const line of every(lines)) {
        expect(['', 'you', 'somebody'].includes(line.who) || inCast(line.who), `${id}: ${line.who}`).toBe(true);
        expect(line.choices?.length ?? 0).toBeLessThanOrEqual(4);
        expect(line.text.length, `${id}: ${line.text}`).toBeLessThan(210);
        const all = [line.text, ...(line.choices ?? []).map((c) => c.text)].join(' ');
        expect(all).not.toMatch(/ashvole|ashfall|aeridor|coalition|\b(damn|hell|shit|bastard|bitch)\b/i);
      }
    }
  });
  it('leaves nobody without an answer that works', () => {
    const weak: Listener = { ...listener(), scores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 } };
    for (const [id, lines] of Object.entries(LINES)) for (const line of every(lines)) if (line.choices) expect(line.choices.some((c) => !c.if && able(c.need, weak)), id).toBe(true);
  });
});

describe('the cast', () => {
  it('can all be read', () => {
    for (const id of Object.keys(raw)) expect(cast(id).name.length).toBeGreaterThan(0);
  });
  it('is ready for every chapter that needs it', () => {
    for (const c of Object.values(CHAPTERS)) {
      for (const id of c.cast) expect(inCast(id) || id in FIGURES, id).toBe(true);
      for (const id of c.speakers) expect(inCast(id), id).toBe(true);
      const map = new GameMap(mapData(c.area));
      // On the ship everybody stands on the deck, not on the map
      if (c.area !== 'the_ship' && c.area !== 'the_crossing') expect(map.collide({ ...map.data.start }, 0.34), c.area).toBe(false);
    }
  });
});

describe('chapters', () => {
  // Three different ways to fight, on every road of the story. The table for all classes is in balance.test.ts.
  for (const [job, people, body] of [['fighter', 'reichtonian', 'm'], ['wizard', 'silvacin', 'f'], ['rogue', 'goblin', 'f']] as const) {
    it(`the jail lets a ${job} out`, { timeout: 30000 }, () => {
      const r = tell('tripolis_jail', job, SKILLS.normal!, { people, body });
      expect(r.said.join('\n')).toContain("don't let Reichtonia fall.");
      expect(r.to).toBe('tripolis_street');
      expect(r.saves).toEqual(['armed']);
      expect(r.world.hero.unarmed).toBe(false);
      expect(r.world.actors.find((a) => a.name === 'Decimus Varro')?.team).toBe('hero');
      expect(r.level).toBe(1);
    });
    it(`the streets lead a ${job} to the docks`, { timeout: 30000 }, () => {
      const r = tell('tripolis_street', job, SKILLS.normal!, { people, body });
      expect(r.to).toBe('tripolis_docks');
      expect(r.saves).toEqual(['start', 'plaza', 'plaza']);
      expect(r.level).toBe(2);
      expect(r.world.hero.powers.learned).toBe(2);
      // Only Reichtonians worry about women who fight, and they say it kindly
      expect(r.said.some((x) => /You shouldn't be out here/.test(x))).toBe(body === 'f');
    });
    it(`the last gate falls behind a ${job}, and the ship leaves`, { timeout: 30000 }, () => {
      // Some fall there. Then they try again, as a player would.
      let r = tell('tripolis_docks', job, SKILLS.normal!, { people, body, level: 2 });
      for (let seed = 2; r.fell && seed < 6; seed++) r = tell('tripolis_docks', job, SKILLS.normal!, { people, body, level: 2, seed });
      expect(r.to).toBe('the_ship');
      expect(r.saves).toEqual(['start']);
      // It is a fall-back, not a victory: the demons are still coming, and it is over in a minute and a half
      expect(r.time).toBeLessThan(110);
      expect(Number(r.flags.rescued)).toBeGreaterThan(20);
      expect(Number(r.flags.lost)).toBeGreaterThan(0);
      expect(r.world.actors.filter((a) => a.maxHp === 1e6 && a.alive)).toHaveLength(0);
    });
  }
  it('can go on from every checkpoint', { timeout: 30000 }, () => {
    expect(tell('tripolis_jail', 'cleric', SKILLS.good!, { place: 'armed', flags: { torn: true, fight: true, taken: true } }).to).toBe('tripolis_street');
    expect(tell('tripolis_street', 'cleric', SKILLS.good!, { place: 'plaza' }).level).toBe(2);
    const late = tell('tripolis_street', 'cleric', SKILLS.good!, { place: 'plaza', level: 2, flags: { stirred: true, stood: true } });
    expect(late.to).toBe('tripolis_docks');
    expect(late.time).toBeLessThan(40);
    expect(tell('tripolis_docks', 'cleric', SKILLS.good!, { place: 'after' }).to).toBe('the_ship');
    expect(tell('athanor', 'cleric', SKILLS.good!, { place: 'pier', level: 2 }).to).toBe('athanor_hall');
  });
  it('asks its question on the ship, and Nolan answers', { timeout: 30000 }, () => {
    const r = tell('the_ship', 'bard', SKILLS.normal!, { level: 2 });
    const last = r.said.slice(-2);
    // Anybody but Decimus or a soldier
    expect(last[0]).toMatch(/^citizen_[a-e]: What does this mean\?$/);
    expect(last[1]).toBe('nolan: Tripolis and Reichtonia have fallen.');
    expect(r.to).toBe('athanor');
  });
  it('arrives in Athanor and walks up to the hall', { timeout: 30000 }, () => {
    const r = tell('athanor', 'fighter', SKILLS.normal!, { level: 2 });
    expect(r.to).toBe('athanor_hall');
    expect(r.saves).toEqual(['pier', 'hall']);
  });
  it('frees Reichtonia in the hall, and every Reichtonian but Joseph cheers in Latin', { timeout: 30000 }, () => {
    const cheers = new Map<string, Set<string>>();
    const r = tell('athanor_hall', 'fighter', SKILLS.normal!, { level: 2, each: (w) => {
      for (const a of w.actors) if (a.bark && /REICHTONIA/.test(a.bark.text)) cheers.set(a.kind, (cheers.get(a.kind) ?? new Set()).add(a.bark.text));
    } });
    const all = r.said.join('\n');
    expect(all).toContain("I can't give you Tripolis back. But I can at least give your men a place to sleep.");
    expect(all).toContain('We will never live under another banner again.');
    // The Queen opens the session, and every race of Aeriador sits in the ring
    expect(r.said[0]).toMatch(/^alexandria: The Azure Sanctum is open/);
    for (const people of ['lowell', 'half_elf', 'dwarf', 'dragonborn', 'aarakocra', 'minotaur', 'goblin']) expect(r.world.actors.some((a) => a.kind.startsWith('sen_') && cast(a.kind).people === people), people).toBe(true);
    expect(r.world.actors.filter((a) => a.kind === 'sen_centaur')).toHaveLength(1);
    expect([...cheers.keys()].sort()).toEqual(['centurion_cheers', 'decimus_cheers', 'legionary_cheers', 'reich_baker', 'reich_elder', 'reich_girl', 'reich_mother', 'reich_old', 'reich_smith']);
    expect(new Set([...cheers.values()].flatMap((c) => [...c]))).toEqual(new Set(['PRO REICHTONIA!', 'VICTORIA REICHTONIAE!']));
    // The leaders go out into the city, and so does the hero
    for (const a of r.world.actors) expect(['nolan', 'joseph_hurt', 'lucian', 'thane', 'sunspeaker', 'envoy']).not.toContain(a.kind);
    expect(r.saves).toEqual(['start', 'after']);
    expect(r.to).toBe('athanor');
    expect(tell('athanor_hall', 'fighter', SKILLS.normal!, { level: 2, place: 'after' }).to).toBe('athanor');
  });
  it('changes the flag of Brandaria in the city, reads six offers at six doors, and stands with Lucian', { timeout: 30000 }, () => {
    for (const [job, gearId, place] of [['fighter', 'highland_warmail', 'peoples'], ['ranger', 'highland_leathers', 'peoples'], ['wizard', 'highland_robe', 'houses']] as const) {
      const r = tell('athanor', job, SKILLS.normal!, { level: 2, place, flags: { cloak: 1, respect: 3 } });
      const all = r.said.join('\n');
      expect(r.flown).toEqual(place === 'peoples' ? ['new crimson', 'burn eagle', 'new eagle'] : ['new crimson', 'new eagle']);
      expect(all).toContain('somebody put a cloak over me');
      expect(new Set(r.sides).size).toBe(6);
      expect(r.to).toBe('the_crossing');
      const { hero } = r.world;
      expect(hero.level).toBe(3);
      expect(hero.worn.chest).toBe(gearId);
      expect(hero.worn.cloak).toBe('highland_warcloak');
      expect(hero.gift).toBe('same_land');
      expect(r.flags).toMatchObject({ side: 'brandaria', ewan: true });
      expect(r.saves).toEqual(place === 'peoples' ? ['peoples', 'houses', 'start'] : ['start']);
    }
  });
  const HOME = { side: 'brandaria', ewan: true };
  const ALL = numbers.march.stops.map((v) => v.id);
  const EVERYBODY = numbers.march.stops.reduce((n, v) => n + v.people, 0);
  it('sails home and lands in the cove at night', { timeout: 30000 }, () => {
    expect(tell('the_crossing', 'fighter', SKILLS.normal!, { level: 3, flags: { ...HOME } }).to).toBe('cove');
    const r = tell('cove', 'fighter', SKILLS.normal!, { level: 3, flags: { ...HOME } });
    expect(r.to).toBe('march');
    // Everybody who stood on the sand goes inland on their own feet
    for (const [seed, place] of [[2, 'start'], [3, 'start'], [4, 'won'], [5, 'won']] as const) {
      const late = tell('cove', 'fighter', SKILLS.good!, { level: 3, seed, place, flags: { ...HOME }, limit: 320 });
      expect(late.to).toBe('march');
      expect(Number(late.flags.ashore)).toBeGreaterThanOrEqual(10);
      expect(late.flags.inland, `seed ${seed}`).toBe(late.flags.ashore);
      expect(Number(late.flags.carried ?? 0), `seed ${seed}`).toBe(0);
    }
    expect(r.saves[0]).toBe('start');
  });
  it('marches along the winding road, and everybody who is saved comes along', { timeout: 60000 }, () => {
    const r = tell('march', 'fighter', SKILLS.good!, { level: 3, limit: 900, help: ALL, flags: { ...HOME } });
    expect(r.to).toBe('pass');
    expect(r.level).toBe(4);
    expect(r.flags.survivors).toBe(EVERYBODY);
    for (const v of ALL) expect(r.flags[v], v).toBe(1);
    // Whoever goes on from halfway still has them all
    const late = tell('march', 'fighter', SKILLS.good!, { level: 3, limit: 420, place: 'middle', flags: { ...HOME, survivors: 15, erlen: 1, kornau: 1, konrad: 1, pursuit: 20 } });
    expect(late.to).toBe('pass');
    expect(Number(late.flags.survivors)).toBeGreaterThanOrEqual(15);
  });
  it('lets the hunt catch up with whoever stands still, and that is never the end', { timeout: 30000 }, () => {
    let chased = 0;
    const r = tell('march', 'fighter', SKILLS.good!, { level: 3, limit: 420, flags: { ...HOME, pursuit: 96 }, place: 'middle', each: (w) => { if (w.time < 14) w.hero.put(86, 112); }, watch: (s) => void (chased += s.goal === t('goal.chase') ? 1 : 0) });
    expect(chased).toBeGreaterThan(0);
    expect(r.to).toBe('pass');
  });
  it('brings the column through the pass, and more people make it easier', { timeout: 60000 }, () => {
    const low = { all: 1, none: 1 };
    for (const [key, flags] of [['all', { ...HOME, survivors: EVERYBODY, ...Object.fromEntries(ALL.map((v) => [v, 1])) }], ['none', { ...HOME, survivors: 0 }]] as const) for (const seed of [1, 2]) {
      const r = tell('pass', 'fighter', SKILLS.normal!, { level: 4, seed, limit: 300, flags: { ...flags }, watch: (s) => void (low[key] = Math.min(low[key], s.gauges[0]?.share ?? 1)) });
      expect(r.to, key).toBe('the_wall');
      expect(r.saves).toEqual(['start', 'middle', 'wall']);
      expect(r.level).toBe(5);
    }
    expect(low.all).toBeGreaterThan(low.none);
    expect(tell('pass', 'cleric', SKILLS.good!, { level: 4, place: 'wall', flags: { ...HOME } }).to).toBe('the_wall');
  });
  it('never lets a demon appear on or near the column', { timeout: 60000 }, () => {
    for (const [seed, place] of [[1, 'start'], [2, 'start'], [3, 'wall']] as const) {
      const known = new Set<number>();
      let near = Infinity;
      let count = 0;
      const r = tell('pass', 'fighter', SKILLS.normal!, { level: 4, seed, place, limit: 300, flags: { ...HOME, survivors: 12, erlen: 1, kornau: 1 }, each: (w) => {
        const column = w.actors.filter((a) => a.alive && !a.gone && (a.kind === 'wagon' || (a.team !== 'demon' && !a.riding && a !== w.hero && !a.keeps && a.kind !== 'barricade')));
        for (const a of w.actors) if (a.team === 'demon' && !known.has(a.id)) {
          known.add(a.id);
          count++;
          for (const b of column) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y));
        }
      } });
      expect(count).toBeGreaterThan(20);
      // They may land a step or two beside the spot that was chosen
      expect(near, `seed ${seed} from ${place}`).toBeGreaterThan(tuning.convoy.spawnDistance - 2.5);
      expect(r.flown.filter((x) => x.startsWith('alarm')).length).toBeGreaterThanOrEqual(place === 'start' ? 10 : 3);
    }
  });
  it('is lost when nobody defends the column', { timeout: 30000 }, () => {
    const r = tell('pass', 'fighter', SKILLS.normal!, { level: 4, limit: 200, flags: { ...HOME }, each: (w) => { if (w.hero.alive && w.hero.x > 60) w.hero.put(130, 42); w.hero.hp = Math.max(w.hero.hp, 1); } });
    expect(r.fell).toBe(true);
  });
  it('lets Lucian answer for himself, everywhere but on the cart with the flask', () => {
    for (const [id, list] of Object.entries(LINES)) for (const l of every(list)) if (l.who === 'lucian') expect(l.text, id).not.toBe('...');
    for (const id of ['deck_lucian', 'deck_lucian_again', 'cross_lucian', 'cross_lucian_again', 'hall_open', 'hall_lucian', 'choose_brandaria']) expect(every(LINES[id]!).some((l) => l.who === 'lucian'), id).toBe(true);
    for (const id of ['flask_give', 'flask_after']) expect(every(LINES[id]!).some((l) => l.who === 'lucian'), id).toBe(false);
    for (const id of ['lead_lucian', 'lead_lucian_again']) {
      const all = every(LINES[id]!);
      expect(all.some((l) => l.who === 'lucian' && /more creative than Nolan/.test(l.text))).toBe(true);
      expect(LINES[id]!.at(-1)!.choices!.some((c) => c.text === 'So why did you change your flag?')).toBe(true);
    }
  });
  it('meets Fergus, hands on his flask, and rides to Midstad', { timeout: 30000 }, () => {
    const r = tell('the_wall', 'fighter', SKILLS.normal!, { level: 5, flags: { ...HOME, survivors: 30 } });
    expect(r.said).toContain('fergus: Save me a drink in Midstad.');
    expect(r.said.some((x) => x.startsWith('fergus: Thank you for your service.') && x.endsWith('But you are needed elsewhere.'))).toBe(true);
    expect(r.said.some((x) => x.startsWith('lucian:'))).toBe(false);
    expect(r.flags.flask).toBe(true);
    expect(r.saves).toEqual(['start', 'held', 'flask']);
    expect(tell('the_wall', 'wizard', SKILLS.normal!, { level: 5, place: 'held', flags: { ...HOME } }).to).toBe('midstad');
    expect(r.to).toBe('midstad');
    expect(tell('the_wall', 'fighter', SKILLS.normal!, { level: 5, place: 'flask', flags: { ...HOME } }).to).toBe('midstad');
    const city = tell('midstad', 'fighter', SKILLS.normal!, { level: 5, flags: { ...HOME } });
    expect(city.to).toBe('midstad_hall');
    expect(city.saves).toEqual(['start', 'city']);
    // Up the King's Mile, through a part of every ring
    expect(city.flown.filter((x) => x.startsWith('place'))).toEqual(['place Gatewatch', 'place Mercat Cross', 'place The Quays', 'place The Palace']);
    expect(city.said.some((x) => /^decimus: Wow/.test(x))).toBe(true);
  });
  it('knows wood elves, whom nobody can play', () => {
    expect(peoples.has('wood_elf')).toBe(false);
    const elf = cast('farmer_bow');
    expect(elf.name).toBe('Hunter');
    expect(elf.features.ears).toBe(4);
    expect(looks.npc.wood_elf!.skins.map((x) => parseInt(x, 16))).toContain(elf.skin);
  });
  it('lets some people kneel and pray, but not all of them', { timeout: 30000 }, () => {
    let kneeling = 0;
    let running = 0;
    const r = tell('tripolis_street', 'fighter', SKILLS.good!, { limit: 26, each: (w) => {
      const folk = w.actors.filter((a) => a.team === 'folk' && a.alive);
      kneeling = Math.max(kneeling, folk.filter((a) => a.clip === 'pray').length);
      running = Math.max(running, folk.filter((a) => a.clip === 'walk').length);
    } });
    expect(kneeling).toBeGreaterThan(0);
    expect(kneeling).toBeLessThanOrEqual(4);
    expect(running).toBeGreaterThan(5);
    void r;
  });
  it('calls Joseph an emperor only from Athanor on, and Decimus does not like him before that', () => {
    for (const n of [1, 2, 3, 4]) for (const [id, list] of Object.entries(files[`/data/dialogue/ch${n}.json`]!)) for (const l of every(list)) if (/\bemperor\b/i.test(l.text)) expect(l.text, id).toMatch(/Brandari Emperor's man/);
    const docks = every(LINES.docks!).filter((l) => l.who === 'decimus');
    expect(docks.map((l) => l.text).join(' ')).toMatch(/Right man. Wrong master./);
    expect(docks.every((l) => l.mood === 'grim')).toBe(true);
  });
  it('gives the background loops of a skipped film their turn', () => {
    // Without this the game hung for good when somebody pressed Skip in Athanor
    const s = new Story(new World(new GameMap(mapData('proving_ground')), 1, new Hero(plainCharacter('fighter')).put(20, 17)), {} as never, {}, 'start', function* () { yield; }, {});
    s.skipped = true;
    expect(s.wait(5).next().done).toBe(false);
    const a = new Actor('hero', 'guard', '', 'azure', 10, 0.4);
    expect(s.lead(a, [{ x: 3, y: 3 }], 2).next().done).toBe(false);
  });
  it('never lets Decimus speak of the guard who died, or call the city a girl', () => {
    const his = Object.values(LINES).flatMap((l) => every(l)).filter((l) => l.who === 'decimus').map((l) => l.text).join(' ');
    expect(his).not.toMatch(/marcus|guard|his name was|poor old girl|parade ground/i);
  });
  it('leaves strays in the side streets alone while the hero stays with the crowd', { timeout: 30000 }, () => {
    const r = tell('tripolis_street', 'fighter', SKILLS.good!, { limit: 14 });
    const shy = r.world.foes().filter((a) => a.shy);
    expect(shy.length).toBeGreaterThan(6);
    expect(shy.every((a) => a.hp === a.maxHp)).toBe(true);
  });
  it('never walls the hero in behind a line of guards', () => {
    const w = new World(new GameMap(mapData('tripolis_street')), 3, new Hero(plainCharacter('fighter')));
    const still = (y: number): Intent => ({ move: { x: 0, y }, aim: null, attack: false, block: false, pressed: new Set() });
    const wall = [70, 71, 72, 73, 74, 75, 76].map((x) => {
      const a = new Actor('hero', 'guard', '', 'azure', 220, 0.42);
      a.x = a.px = x;
      a.y = a.py = 16.4;
      a.brain = new Soldier(AZURE, { x, y: 16.4 }, 3.2, -Math.PI / 2);
      w.actors.push(a);
      return a;
    });
    w.hero.put(73.4, 14.6);
    for (let i = 0; i < 180; i++) w.tick(still(1), false);
    expect(w.hero.y).toBeGreaterThan(17.5);
    for (let i = 0; i < 240; i++) w.tick(still(0), false);
    for (const [i, a] of wall.entries()) expect(Math.hypot(a.x - 70 - i, a.y - 16.4)).toBeLessThan(0.8);
  });
  it('holds back level 2 until its moment', () => {
    const w = new World(new GameMap(mapData('proving_ground')), 1, new Hero(plainCharacter('fighter')).put(20, 17));
    w.hero.cap = 1;
    w.hero.learn(w, 5000);
    expect(w.hero.level).toBe(1);
    w.hero.cap = 0;
    w.hero.learn(w, 1);
    expect(w.hero.level).toBe(2);
  });
});
