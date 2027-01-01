import type { Inmate } from './indoors';
import { SHIP, BOAT } from '../art/ship';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { pair, story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Runner, Soldier } from '../entities/allies';
import { Rush, type BruteBrain } from '../entities/legion';
import { arm } from './party';
import { AZURE, CITIZENS, LEGION, soldier } from './people';
import { bear, litter, type Litter } from './litter';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const D = story.docks;
const PLANK = { x: 45, y: 38.6 };
/** The last seconds of a wave are the first of the next. */
type Wave = (typeof D.waves)[number];

interface Boat {
  id: string;
  /** The left end of its waterline, and where that is when it lies at the quay. */
  at: Point;
  home: Point;
  state: 'here' | 'away' | 'back';
  coming: number;
  aboard: Actor[];
  waited: number;
}

/** Chapter 3: the last gate, and the last ship. It cannot be held. It can only be held for a while. */
export function* docks(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  if (s.place === 'after') {
    // An older save, from when the story ended here: it goes on aboard the ship
    screen.go('the_ship', 'start');
    yield* s.wait(99);
    return;
  }
  h.unarmed = false;
  h.cap = 3;
  const q = settings.quality;
  const ship: Point = { x: 38.4, y: 44.6 };
  const board = (a: Actor, deck: Point, u: number, v: number, big = true): void => {
    a.riding = { ship: deck, u, v, high: big ? SHIP.high : BOAT.high };
    a.brain = null;
    a.hunted = false;
    a.angle = NORTH;
    a.bark = null;
    a.play('idle', 0.8);
  };

  // ---- Everybody at the last gate
  const line = [
    // They stand aside, so that the stretcher can pass
    soldier(s, 'a1', 'azure', 27.6, 26.2, -0.4), soldier(s, 'a2', 'azure_woman', 28.6, 27.6, -0.5), soldier(s, 'a3', 'azure', 36.4, 27.6, Math.PI + 0.5), soldier(s, 'a4', 'azure', 37.4, 26.2, Math.PI + 0.4),
    soldier(s, 'l1', 'legionary', 40.2, 30.4, Math.PI), soldier(s, 'l2', 'legionary', 41.2, 31.4, Math.PI), soldier(s, 'l3', 'legionary', 40.4, 32.4, Math.PI), soldier(s, 'falk', 'centurion', 39.4, 31.2, Math.PI),
  ];
  const sailors = [[12.4, 2.6], [20, 2.1]].map(([u, v]) => {
    const a = w.join('sailor', '', 'folk', ship.x + u!, ship.y, 40);
    board(a, ship, u!, v!);
    a.angle = SOUTH;
    return a;
  });
  h.put(32.4, 29.6);
  h.angle = NORTH;
  const d = s.call('decimus', 'decimus_armed', 'hero', 33.8, 30.2, 100);
  arm(d, h.level);
  const mind = d.brain;
  d.brain = null;
  d.angle = NORTH;

  // ---- The kings arrive
  screen.film(true);
  w.scene = true;
  s.look({ x: 32, y: 25.6 });
  const nolan = s.call('nolan', 'nolan', 'folk', 30.6, 20.4, 90);
  // The Emperor lies on a stretcher. An Azure Guard and a legionary carry him together.
  const joseph = litter(s, { x: 32.2, y: 16.6 }, SOUTH);
  const lucian = s.call('lucian', 'lucian', 'folk', 33.8, 14.6, 90);
  let here = 0;
  s.meanwhile((function* (): Script {
    yield* bear(s, joseph, [{ x: 32, y: 24 }, { x: 31.4, y: 26 }, { x: 33, y: 26.7 }], 2.9);
    here++;
  })());
  for (const [a, way, v] of [[nolan, [{ x: 30.4, y: 25.6 }, { x: 30.2, y: 28.4 }], 3.3], [lucian, [{ x: 34, y: 23 }, { x: 34.8, y: 29 }], 3.3]] as const)
    s.meanwhile((function* (): Script {
      yield* s.lead(a, way, v);
      here++;
    })());
  yield* s.wait(0.9);
  screen.black(null);
  yield* s.wait(1.2);
  nolan.say('Careful with him! This way!', 2.4);
  yield* s.until(() => here === 3);
  nolan.angle = Math.atan2(joseph.man.y - nolan.y, joseph.man.x - nolan.x);
  lucian.angle = SOUTH;
  yield* s.wait(0.4);
  screen.film(false);
  s.look({ x: 32, y: 28.4 });
  if (s.place !== 'start') s.place = 'start';
  s.mark('start');
  yield* s.talk('docks');
  s.look(null);
  w.scene = false;
  d.brain = mind;

  // The kings go aboard, and the legion runs to stand beside the Guard
  const go = (a: Actor, way: readonly Point[], speed: number, u: number, v: number): void => s.meanwhile((function* (): Script {
    yield* s.lead(a, way, speed);
    yield* embark(a, ship, 6.6, u, v);
  })());
  const quay = [{ x: 39.6, y: 34.6 }, { x: 45, y: 39.4 }];
  // They run with him, and Nolan runs beside them
  s.meanwhile((function* (): Script {
    yield* bear(s, joseph, [{ x: 34.6, y: 30.6 }, ...quay], 3.7);
    for (const [i, a] of [joseph.front, joseph.man, joseph.back].entries()) s.meanwhile((function* (): Script {
      yield* s.wait(i * 0.45);
      yield* embark(a, ship, 6.6, [13.4, 12.1, 10.8][i]!, 1.6, i === 1 ? 'walk' : 'haul', 0);
    })());
  })());
  go(lucian, [{ x: 38, y: 33.6 }, ...quay], 3.2, 16.6, 1.2);
  go(nolan, [{ x: 36, y: 33 }, ...quay], 3.9, 18.6, 1.9);
  for (const [i, x, y] of [[0, 29.7, 27.4], [1, 31.2, 27.9], [2, 32.9, 27.9], [3, 34.4, 27.4], [4, 36.2, 27.6], [5, 37.6, 28.2], [6, 39, 27.8], [7, 33.4, 29.4]] as const) line[i]!.brain = new Soldier(i < 4 ? AZURE : LEGION, { x, y }, 3.2, NORTH);

  // ---- The blocks: Azure Guard on the left, the legion on the right
  const ranks = D.soldiers[q];
  let men: Actor[] = [...line];
  const post = (i: number): Point & { blue: boolean } => {
    const blue = i % 2 === 0;
    const n = i >> 1;
    const row = n % 3;
    const col = Math.floor(n / 3);
    return { blue, x: blue ? 28.6 - col * 1.25 - row * 0.35 : 35.6 + col * 1.25 + row * 0.35, y: 26.4 + row * 1.35 + col * 0.12 };
  };
  const enlist = (i: number, x: number, y: number): void => {
    const p = post(i);
    const who = p.blue ? (i % 6 === 0 ? 'azure_woman' : 'azure') : 'legionary';
    const a = w.join(who, '', 'hero', x, y, D.soldierHealth, new Soldier({ ...(p.blue ? AZURE : LEGION), damage: D.soldierDamage }, p, 3.4, NORTH));
    a.guards = true;
    a.armour = 0.25;
    a.angle = NORTH;
    men.push(a);
  };
  for (let i = 0; i < ranks; i++) {
    const p = post(i);
    enlist(i, p.x, p.y + 0.2);
  }
  for (const a of line) a.maxHp = a.hp = D.soldierHealth * 1.6;

  // ---- The people behind them
  let time = 0;
  let saved = 0;
  let lost = 0;
  let fallen = false;
  /** True once the ship casts off. After that nobody comes through the gate any more. */
  let left = false;
  const boats: Boat[] = D.boats.map(([id, x]) => ({ id: String(id), at: { x: Number(x), y: 42.4 }, home: { x: Number(x), y: 42.4 }, state: 'here', coming: 0, aboard: [], waited: 0 }));
  for (const b of boats) s.meanwhile(ferry(s, b, () => time));
  const seats: [number, number][] = [[7, 2.7], [14.2, 3.2], [15, 2.9], [14, 1.4], [19.4, 2.2], [5.6, 1.3], [7.5, 1.3], [17.6, 3.1]];
  const passengers: Actor[] = [];
  const folk = new Set<Actor>();
  const flee = (y: number, known?: Inmate, from?: Point): void => {
    const hurt = known ? known.hurt : w.rng.chance(D.wounded);
    const who = known?.who ?? (hurt ? 'wounded' : w.rng.pick(CITIZENS));
    const speed = w.rng.range(...pair(D.civilianSpeed)) * (hurt ? 0.62 : 1);
    const x = from?.x ?? w.rng.range(30, 34);
    const open = boats.filter((b) => b.state === 'here' && b.coming < D.boatSeats);
    const boat = w.rng.chance(0.25) || !open.length ? null : w.rng.pick(open);
    if (boat) boat.coming++;
    const seat = boat ? boat.coming - 1 : 0;
    const edge = boat ? { x: boat.home.x + 0.8 + seat * 0.68, y: 39.6 } : { x: PLANK.x + w.rng.range(-0.3, 0.3), y: 39.4 };
    const way = [...(from ? [] : [{ x: w.rng.range(30.6, 33.4), y: 24.6 }]), { x: (x + 32) / 2 + (edge.x < 32 ? -0.8 : 0.8), y: 29.5 }, { x: edge.x + (32 - edge.x) * 0.3, y: 35.4 }, { x: edge.x, y: 37.8 }, edge];
    const a = w.join(who, '', 'folk', x, y, D.civilianHealth, null);
    folk.add(a);
    a.brain = new Runner(way, speed, ['Danke! Danke!', 'Gott schütze euch!', 'Don\'t look back!', 'Hilfe!'], () => {
      folk.delete(a);
      saved++;
      if (boat) s.meanwhile(climbIn(a, boat, seat));
      else {
        // Eight find a place on deck. Everybody after them goes below.
        const place = seats[passengers.length];
        if (place) passengers.push(a);
        s.meanwhile((function* (): Script {
          yield* embark(a, ship, 6.6, place?.[0] ?? 11, place?.[1] ?? 2.6);
          if (!place) a.gone = true;
        })());
      }
    }, null, hurt ? 'limp' : 'walk');
  };
  // Whoever is brought out of a house runs for the ship like everybody else
  s.freed = (people, at) => people.forEach((m, i) => flee(at.y + 0.5 + (i % 2) * 0.5, m, { x: at.x + (i - people.length / 2) * 0.7, y: at.y }));
  for (let i = 0; i < D.civilians[q] * 0.6; i++) flee(w.rng.range(14, 23));
  s.meanwhile((function* (): Script {
    let next = 0.4;
    while (true) {
      for (const a of folk) {
        // On the road everybody only runs. Out here the hunt begins.
        if (a.alive && !a.hunted && a.y > 25) a.hunted = true;
        if (a.alive) continue;
        folk.delete(a);
        lost++;
        a.brain = null;
      }
      s.tally = [{ label: t('tally.saved'), n: saved, tone: 'good' }, { label: t('tally.lost'), n: lost, tone: 'bad' }];
      if (left) return;
      if ((next -= TICK) < 0 && time < D.civiliansUntil && folk.size < D.civilians[q] * w.load) {
        next = w.rng.range(...pair(D.civilianEvery));
        flee(w.rng.range(8, 12));
      }
      yield;
    }
  })());

  // ---- The Legion: every wave larger than the last
  const crowd: Actor[] = [];
  const call = (kind: string, y = w.rng.range(7.5, 12)): Actor => {
    const a = w.spawn(kind, w.rng.range(30, 34), y, { health: kind === 'pit_brute' ? 1 : D.demonHealth, damage: D.demonDamage[settings.difficulty] });
    a.poor = a.little = true;
    a.alert = true;
    a.angle = SOUTH;
    if (w.rng.chance(D.boldShare)) a.lured = { to: h, left: 60 };
    // Out of the gate and across the whole quay
    if (kind !== 'pit_brute' && kind !== 'winged_fiend') a.brain = new Rush(a.brain!, [{ x: w.rng.range(30.3, 33.7), y: 25.2 }, { x: w.rng.range(...pair(D.spread.x)), y: w.rng.range(...pair(D.spread.y)) }], (a.data?.speed ?? 3) * D.rush);
    crowd.push(a);
    return a;
  };
  const waves: Wave[] = [...D.waves];
  let wave = waves.shift()!;
  let flood = true;
  s.meanwhile((function* (): Script {
    let next = 0;
    while (true) {
      for (let i = crowd.length - 1; i >= 0; i--) if (!crowd[i]!.alive || crowd[i]!.gone) crowd.splice(i, 1);
      if (flood && (next -= TICK) < 0 && crowd.length < D.demons[q] * wave.share * w.load) {
        next = w.rng.range(...pair(wave.every));
        call(w.rng.pick(wave.kinds));
      }
      yield;
    }
  })());
  s.aim('goal.protect');
  const calls = [...D.calls];
  let reserve = 1;
  let turnUp = ranks;
  let brute: Actor | null = null;
  const events = (): void => {
    time += TICK;
    if (waves[0] && time >= waves[0].at) {
      wave = waves.shift()!;
      const falk = s.get('falk');
      if (wave.say && falk.alive) falk.say(wave.say, 2.6);
    }
    while (calls[0] && time >= calls[0].at) {
      const c = calls.shift()!;
      for (let i = 0; i < c.n; i++) call(c.kind);
    }
    // Men run up from both sides to close the holes, as long as there are any
    if (time < D.reserveUntil && (reserve -= TICK) < 0) {
      reserve = w.rng.range(...pair(D.reserveEvery));
      men = men.filter((a) => a.alive);
      if (men.length < (ranks + line.length) * w.load) {
        const i = turnUp++ % ranks;
        enlist(i, i % 2 ? 62 : 3, 33 + w.rng.range(-2, 2));
      }
    }
    for (const a of w.actors) if (!a.alive && a.team !== 'demon' && a.dead > 12 && !a.keeps && a !== h) a.gone = true;
  };
  // Out there is nothing to win: the fight is on this side of the arch
  const stay = (): void => {
    for (const a of [h, d]) a.y = Math.max(a.y, 24.5);
  };
  while (time < D.gateFalls) {
    events();
    stay();
    if (!brute && time >= D.bruteComes) {
      // The ground shakes long before anybody sees it
      brute = call('pit_brute', 9);
      const giant = brute;
      giant.lured = null;
      const own = giant.brain as BruteBrain;
      giant.brain = null;
      s.meanwhile((function* (): Script {
        let shake = 0;
        while (giant.alive && giant.y < 20.6 && !fallen) {
          giant.wx = (32 - giant.x) * 2;
          giant.wy = 2.2;
          giant.angle = SOUTH;
          giant.play('walk', 1);
          if ((shake -= TICK) < 0) {
            shake = 0.55;
            s.shake(2.4);
          }
          yield;
        }
        giant.play('windup', 1, true);
        w.emit({ type: 'roar', actor: giant });
        yield* s.until(() => fallen || !giant.alive);
        giant.brain = own;
      })());
    }
    yield;
  }

  // ---- The gate falls, and with it the whole line
  fallen = true;
  screen.wreck('gate');
  s.shake(9);
  for (const [x, y, r] of [[29.6, 24, 2.4], [32, 23.6, 3.2], [34.4, 24, 2.4], [32, 25.4, 2]] as const) w.emit({ type: 'blast', x, y, r, big: true });
  for (const a of [...men, h, d]) {
    // Whoever stood close is thrown back
    const far = Math.hypot(a.x - 32, a.y - 24.4);
    if (!a.alive || far > 6) continue;
    a.kx = ((a.x - 32) / (far || 1)) * 9;
    a.ky = 9;
    if (a !== h) a.stunned = 0.9;
  }
  if (brute?.alive) brute.play('attack', 1, true);
  screen.news(t('docks.gate'), t('docks.gate.line'));
  s.aim('goal.fall');
  w.beacon = PLANK;
  const falk = s.get('falk');
  if (falk.alive) falk.say('THE GATE IS DOWN! BACK! BACK TO THE BOATS!', 3);
  d.say(`${h.who.name.split(' ')[0]}! To the ship!`, 2.6);
  const front = (w.front = { y: D.front.from, damage: D.front.damage, every: D.front.every, next: 1 });
  let shout = 5;
  while (Math.hypot(h.x - PLANK.x, h.y - PLANK.y) > 2.2) {
    events();
    stay();
    front.y = Math.min(D.front.to, front.y + D.front.speed * TICK);
    // The line gives way step by step. Those who can still walk stay in front of the people.
    for (const a of men) {
      const b = a.brain;
      if (a.alive && b instanceof Soldier) b.post = { x: b.post.x, y: Math.max(b.post.y, front.y + 1.6) };
    }
    if ((shout -= TICK) < 0) {
      shout = 6;
      d.say(w.rng.pick(['The ship! NOW!', 'They bought us this. Don\'t waste it!']), 2.2);
    }
    // Decimus does not leave without the hero. When it gets too close, he pulls.
    if (front.y >= D.front.to - 0.6 && h.y < front.y + 1.4 && h.alive) h.ky = Math.max(h.ky, 2);
    yield;
  }
  yield* farewell(s, { ship, d, sailors, kings: [nolan, joseph.front, joseph.back, lucian], joseph, passengers, men, board, stop: () => void ((flood = false), (left = true)), boats, folk, count: () => [saved, lost] });
}

/** Up the gangway and along the deck to a place. */
function* embark(a: Actor, ship: Point, u: number, toU: number, toV: number, clip = 'walk', facing?: number): Script {
  const seat = { ship, u, v: SHIP.wide + 2, high: 0 };
  a.riding = seat;
  a.brain = null;
  a.hunted = false;
  a.angle = SOUTH;
  for (let k = 0; k < 1; k += TICK / 1.1) {
    seat.v = SHIP.wide + 2 - k * 2.2;
    seat.high = Math.min(1, k * 1.15) * SHIP.high;
    a.play(clip, 0.9);
    yield;
  }
  seat.high = SHIP.high;
  while (Math.hypot(toU - seat.u, toV - seat.v) > 0.06) {
    const far = Math.hypot(toU - seat.u, toV - seat.v);
    const step = Math.min(far, TICK * 2.6);
    a.angle = facing ?? Math.atan2(-(toV - seat.v), toU - seat.u);
    seat.u += ((toU - seat.u) / far) * step;
    seat.v += ((toV - seat.v) / far) * step;
    a.play(clip, 0.9);
    yield;
  }
  a.angle = facing ?? NORTH;
  a.play(clip === 'haul' ? 'hold' : 'idle', 0.8);
}
/** Over the edge of the quay, and down into the boat. */
function* climbIn(a: Actor, b: Boat, seat: number): Script {
  const u = 0.8 + seat * 0.68;
  const v = 0.45 + (seat % 2) * 0.4;
  const place = { ship: b.at, u, v: BOAT.wide + 1.2, high: 1 };
  a.riding = place;
  a.brain = null;
  a.hunted = false;
  a.angle = SOUTH;
  for (let k = 0; k < 1; k += TICK / 0.85) {
    place.v = BOAT.wide + 1.2 - (BOAT.wide + 1.2 - v) * k;
    place.high = 1 - (1 - BOAT.high) * k + Math.sin(k * Math.PI) * 0.35;
    a.play('climb', 1.2);
    yield;
  }
  place.v = v;
  place.high = BOAT.high;
  // They sit close together, facing the city
  a.angle = NORTH;
  a.play('pray', 0.4);
  b.aboard.push(a);
}
/** One boat: fills, pushes off, and comes back empty for the next ones. */
function* ferry(s: Story, b: Boat, time: () => number): Script {
  const move = (): void => s.screen.move(b.id, b.at.x - b.home.x, b.at.y - b.home.y);
  while (true) {
    b.waited = 0;
    while (b.aboard.length < D.boatSeats && !(b.aboard.length >= 2 && b.waited > D.boatWaits)) {
      if (b.aboard.length) b.waited += TICK;
      yield;
    }
    b.state = 'away';
    const side = (b.home.x - 32) * 0.012;
    for (let v = 0; b.at.y - b.home.y < D.boatAway; ) {
      v = Math.min(2.3, v + TICK * 0.9);
      b.at.y += v * TICK;
      b.at.x += v * side * TICK;
      move();
      yield;
    }
    for (const a of b.aboard) a.gone = true;
    b.aboard = [];
    if (time() > D.gateFalls) return;
    yield* s.wait(D.boatBack);
    b.coming = 0;
    b.state = 'back';
    while (b.at.y > b.home.y + 0.02) {
      const v = Math.min(2.6, 0.4 + (b.at.y - b.home.y) * 0.8);
      b.at.y -= v * TICK;
      b.at.x += (b.home.x - b.at.x) * TICK * 0.8;
      move();
      yield;
    }
    b.at.y = b.home.y;
    b.at.x = b.home.x;
    move();
    b.state = 'here';
  }
}

interface Leaving {
  ship: Point;
  d: Actor;
  sailors: Actor[];
  kings: Actor[];
  joseph: Litter;
  passengers: Actor[];
  men: Actor[];
  boats: Boat[];
  folk: Set<Actor>;
  board: (a: Actor, deck: Point, u: number, v: number) => void;
  stop: () => void;
  count: () => [number, number];
}

/** The ship leaves. The last of the line do not wait for the end. They walk toward it. */
function* farewell(s: Story, o: Leaving): Script {
  const { world: w, screen } = s;
  const { ship, d, sailors, board } = o;
  const h = w.hero;
  w.scene = true;
  s.aim('');
  s.tally = [];
  w.beacon = null;
  [s.flags.rescued, s.flags.lost] = o.count();
  h.untouchable = d.untouchable = true;
  screen.black('');
  screen.music('farewell');
  yield* s.wait(1.1);
  screen.film(true);
  screen.sails('ship', true);
  o.stop();
  w.warnings = [];
  w.hazards = [];
  w.front = null;
  w.drops = [];
  // Whoever could be saved is out on the water by now. Nobody but soldiers and demons is left on the quay.
  for (const b of o.boats) if (b.at.y - b.home.y < 5) {
    for (const a of b.aboard) a.gone = true;
    b.aboard = [];
    b.at.y = b.home.y + 40;
    screen.move(b.id, 0, 40);
  }
  o.folk.clear();
  const aboard = new Set<Actor>([h, d, ...sailors, ...o.kings, ...o.passengers, o.joseph.man, ...o.boats.flatMap((b) => b.aboard)]);
  for (const a of w.actors) if (a.team === 'folk' && !aboard.has(a)) a.gone = true;
  if (w.pet) w.pet.gone = true;
  h.team = d.team = 'folk';
  h.hp = h.maxHp;
  h.on.clear();
  board(h, ship, 11.6, 3.4);
  board(d, ship, 12.8, 3.3);
  const places: [number, number][] = [[16, 1.7], [11.8, 2.2], [8.9, 1.4], [18.3, 1.5]];
  o.kings.forEach((a, i) => board(a, ship, ...places[i]!));
  // They have set him down against the mast, and wrapped up what they could
  o.joseph.man.gone = true;
  const joseph = s.call('joseph', 'joseph_hurt', 'folk', 0, 0, 90);
  board(joseph, ship, 9.5, 1.7);
  joseph.angle = SOUTH;
  joseph.play('sit', 1);
  for (const a of sailors) a.angle = 0;
  // Whatever ran after the hero is brought back into one dark mass before the last of the line
  for (const a of w.actors) if (a.team === 'demon') a.gone = true;
  for (const a of o.men) if (!a.alive && !a.keeps) a.gone = true;
  const last: Actor[] = [];
  for (let i = 0; i < D.lastLine; i++) {
    const blue = i % 2 === 0;
    const a = i === 4 ? s.get('falk') : w.join(i === 2 ? 'azure_woman' : blue ? 'azure' : 'legionary', '', 'hero', 0, 0, 1e6);
    a.gone = false;
    a.dead = -1;
    a.stunned = 0;
    a.team = 'hero';
    a.maxHp = a.hp = 1e6;
    a.guards = true;
    a.on.clear();
    a.brain = null;
    a.put(27.6 + i * 1.12, 35.6 + Math.abs(i - 4) * 0.22);
    a.angle = NORTH;
    a.play('guard', 1);
    if (!w.actors.includes(a)) w.actors.push(a);
    last.push(a);
  }
  for (const a of o.men) if (!last.includes(a)) a.gone = true;
  const horde: Actor[] = [];
  const n = { low: 20, medium: 32, high: 46 }[settings.quality];
  for (let i = 0; i < n; i++) {
    const a = w.spawn(w.rng.pick(['imp', 'hell_thrall', 'hell_thrall', 'burning_legion', 'hellhound']), 24 + w.rng.range(0, 16.4), 25.4 + w.rng.range(0, 6));
    a.poor = a.alert = true;
    a.brain = null;
    a.untouchable = true;
    a.angle = SOUTH;
    a.play('idle', w.rng.range(0.7, 1.6));
    horde.push(a);
  }
  s.meanwhile(sail(s, ship));
  s.look({ x: ship.x + 6, y: ship.y - 6 });
  yield* s.wait(0.5);
  screen.black(null);
  yield* s.wait(D.lastLook, () => s.look({ x: ship.x + 6, y: ship.y - 6 }));

  // ---- They lift their shields, and go to meet it
  s.look({ x: 32, y: 33 });
  yield* s.wait(1.5);
  w.emit({ type: 'swing', actor: s.get('falk'), angle: NORTH, dir: 1, reach: 1.6, heavy: true });
  s.get('falk').play('attack', 1, true);
  yield* s.wait(0.5);
  let time = 0;
  const falls = last.map((_, i) => 1.1 + ((i * 7) % last.length) * 0.42);
  while (time < D.lastCharge) {
    time += TICK;
    for (const [i, a] of last.entries()) {
      if (!a.alive) continue;
      const foe = horde.reduce<Actor | null>((b, f) => (f.alive && (!b || Math.hypot(f.x - a.x, f.y - a.y) < Math.hypot(b.x - a.x, b.y - a.y)) ? f : b), null);
      const far = foe ? Math.hypot(foe.x - a.x, foe.y - a.y) : 99;
      if (foe && far > 1) {
        a.angle = Math.atan2(foe.y - a.y, foe.x - a.x);
        a.wx = Math.cos(a.angle) * 4.4;
        a.wy = Math.sin(a.angle) * 4.4;
        a.play('walk', 1.6);
      } else if (foe && (time * 60 + i * 9) % 34 < 1) {
        a.wx = a.wy = 0;
        a.play('attack', 1, true);
        w.emit({ type: 'swing', actor: a, angle: a.angle, dir: i % 2 ? 1 : -1, reach: 1.7, heavy: true });
        w.kill(foe);
      } else a.wx = a.wy = 0;
      // Nobody can count how many it takes
      if (time > falls[i]!) {
        w.emit({ type: 'hit', target: a, amount: 1, crit: true, quiet: false, x: a.x, y: a.y, angle: SOUTH });
        a.wx = a.wy = 0;
        w.kill(a);
      }
    }
    for (const f of horde) {
      if (!f.alive) continue;
      const prey = last.reduce<Actor | null>((b, a) => (a.alive && (!b || Math.hypot(a.x - f.x, a.y - f.y) < Math.hypot(b.x - f.x, b.y - f.y)) ? a : b), null);
      const to = prey ?? { x: f.x, y: 38.4 };
      const far = Math.hypot(to.x - f.x, to.y - f.y);
      f.angle = Math.atan2(to.y - f.y, to.x - f.x);
      const v = far > 0.9 ? (f.data?.speed ?? 3) * (prey ? 1.1 : 0.7) : 0;
      f.wx = Math.cos(f.angle) * v;
      f.wy = Math.sin(f.angle) * v;
      if (v) f.play('walk', 1.2);
      else if ((time * 60 + f.id * 5) % 40 < 1) f.play('attack', 1, true);
    }
    yield;
  }
  for (const f of horde) f.wx = f.wy = 0;
  screen.black('');
  yield* s.wait(1.1);
  s.flags.sailed = true;
  screen.go('the_ship', 'start');
  yield* s.wait(99);
}

/** Casts off: slowly at first, then with the wind. */
function* sail(s: Story, ship: Point): Script {
  const home = { ...ship };
  let v = 0;
  while (ship.y - home.y < 21) {
    v = Math.min(1.05, v + TICK * 0.2);
    ship.y += v * TICK;
    ship.x += v * 0.3 * TICK;
    s.screen.move('ship', ship.x - home.x, ship.y - home.y);
    yield;
  }
}
