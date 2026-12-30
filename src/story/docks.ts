import { SHIP, BOAT } from '../art/ship';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander, Runner, Soldier } from '../entities/allies';
import { arm } from './cell';
import { AZURE, CITIZENS, drop, LEGION, siege, soldier, steady } from './people';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
/** How long the gate has to hold, in seconds. */
export const HOLD = 60;
const GATE = { x: 32, y: 24 };

/** Chapter 3: the last gate, and the last ship. */
export function* docks(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  if (s.place === 'after') {
    // The ship has already left. What comes next is not written yet.
    screen.end();
    yield* s.wait(99);
    return;
  }
  h.unarmed = false;
  const ship: Point = { x: 38.4, y: 44.6 };
  const boats: Record<string, Point> = { boat1: { x: 9, y: 42.4 }, boat2: { x: 23.4, y: 42.4 } };
  const board = (a: Actor, deck: Point, u: number, v: number, big = true): void => {
    a.riding = { ship: deck, u, v, high: big ? SHIP.high : BOAT.high };
    a.brain = null;
    a.angle = NORTH;
    a.bark = null;
    a.play('idle', 0.8);
  };

  // ---- Everybody at the last gate
  const line = [
    soldier(s, 'a1', 'azure', 29.7, 27.4, NORTH), soldier(s, 'a2', 'azure_woman', 31.2, 27.9, NORTH), soldier(s, 'a3', 'azure', 32.9, 27.9, NORTH), soldier(s, 'a4', 'azure', 34.4, 27.4, NORTH),
    soldier(s, 'l1', 'legionary', 40.2, 30.4, Math.PI), soldier(s, 'l2', 'legionary', 41.2, 31.4, Math.PI), soldier(s, 'l3', 'legionary', 40.4, 32.4, Math.PI), soldier(s, 'falk', 'centurion', 39.4, 31.2, Math.PI),
  ];
  const folk: Actor[] = [];
  const wait = (who: string, x: number, y: number): Actor => {
    const b = new Bystander({ x, y }, NORTH + w.rng.range(-0.5, 0.5));
    b.afraid = true;
    const a = s.world.join(who, '', 'folk', x, y, 40, b);
    folk.push(a);
    return a;
  };
  const first = [[10, 37.6], [11.4, 36.9], [12.6, 38.4], [9.2, 38.6]].map(([x, y], i) => wait(CITIZENS[i]!, x!, y!));
  const second = [[24.4, 37.8], [25.8, 38.5], [26.8, 37], [23.6, 38.6]].map(([x, y], i) => wait(CITIZENS[(i + 2) % 5]!, x!, y!));
  const third = [[43.4, 36.8], [44.8, 37.4], [46.2, 36.8], [42.8, 38.2], [47, 38], [45.6, 35.6]].map(([x, y], i) => wait(CITIZENS[(i + 1) % 5]!, x!, y!));
  const sailors = [[12.4, 2.6], [20, 2.1]].map(([u, v]) => {
    const a = s.world.join('sailor', '', 'folk', ship.x + u!, ship.y, 40);
    board(a, ship, u!, v!);
    a.angle = Math.PI / 2;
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
  const nolan = s.call('nolan', 'nolan', 'folk', 31.8, 20.4, 90);
  const joseph = s.call('joseph', 'joseph', 'folk', 32.4, 18.4, 90);
  const lead = s.call('guide', 'azure_woman', 'folk', 33.4, 18.4, 90);
  const lucian = s.call('lucian', 'lucian', 'folk', 31.6, 16.6, 90);
  let here = 0;
  for (const [a, way, v] of [[nolan, [{ x: 31.2, y: 25.6 }, { x: 30.6, y: 29 }], 2.7], [joseph, [{ x: 32, y: 24 }, { x: 31.9, y: 26.2 }], 1.9], [lead, [{ x: 33, y: 24 }, { x: 32.9, y: 26.3 }], 1.9], [lucian, [{ x: 31, y: 23 }, { x: 34.8, y: 29 }], 2.5]] as const)
    s.meanwhile((function* (): Script {
      yield* s.lead(a, way, v);
      here++;
    })());
  yield* s.wait(0.9);
  screen.black(null);
  yield* s.until(() => here === 4);
  nolan.angle = Math.atan2(joseph.y - nolan.y, joseph.x - nolan.x);
  joseph.angle = Math.PI / 2;
  lucian.angle = Math.PI / 2;
  yield* s.wait(0.4);
  screen.film(false);
  s.look({ x: 32, y: 28.4 });
  if (s.place !== 'start') s.place = 'start';
  s.mark('start');
  yield* s.talk('docks');
  s.look(null);
  w.scene = false;
  d.brain = mind;

  // The kings go aboard, and the legion joins the line
  const go = (a: Actor, way: readonly Point[], speed: number, u: number, v: number): void => s.meanwhile((function* (): Script {
    yield* s.lead(a, way, speed);
    board(a, ship, u, v);
  })());
  const quay = [{ x: 39.6, y: 35.4 }, { x: 45, y: 39.4 }];
  go(joseph, quay, 2.6, 10.4, 1.7);
  go(lead, quay, 2.6, 11.5, 1.5);
  go(lucian, [{ x: 38, y: 33.6 }, ...quay], 3, 16.6, 1.2);
  go(nolan, [{ x: 36, y: 33 }, ...quay], 3, 18.6, 1.9);
  for (const [i, x, y] of [[4, 30.4, 29.1], [5, 32, 29.5], [6, 33.7, 29.1], [7, 32.1, 26.6]] as const) line[i]!.brain = new Soldier(LEGION, { x, y }, 3.2, NORTH);

  // ---- Hold the gate
  const most = { low: 9, medium: 12, high: 14 }[settings.quality];
  let left = HOLD;
  let open = true;
  const from = (): Point => ({ x: w.rng.range(30.4, 33.8), y: w.rng.range(15, 18) });
  s.meanwhile(siege(s, from, () => (open ? Math.min(most, 7 + (HOLD - left) / 5) : 0), ['imp', 'imp', 'hell_thrall'], [0.35, 1], 0.5));
  const load = function* (people: Actor[], id: string, at: number, away: number, side: number): Script {
    const deck = boats[id]!;
    yield* s.until(() => HOLD - left > at);
    people.forEach((a, i) => s.meanwhile((function* (): Script {
      yield* s.wait(i * 0.7);
      yield* s.lead(a, [{ x: deck.x + 1.2 + i * 0.8, y: 39.6 }], 3.4);
      board(a, deck, 0.9 + i * 0.85, 0.5 + (i % 2) * 0.35, false);
    })()));
    yield* s.until(() => HOLD - left > away);
    yield* sail(s, id, deck, side, 1.5, 26);
    for (const a of people) a.gone = true;
  };
  s.meanwhile(load(first, 'boat1', 4, 17, -0.35));
  s.meanwhile(load(second, 'boat2', 20, 36, -0.15));
  third.forEach((a, i) => s.meanwhile((function* (): Script {
    yield* s.until(() => HOLD - left > 8 + i * 7);
    yield* s.lead(a, [{ x: 45, y: 38.4 }, { x: 45, y: 39.6 }], 3.2);
    board(a, ship, [7, 12.7, 13.4, 14.4, 15.4, 5.6][i]!, [2.7, 3.1, 2.9, 1.6, 2.7, 1.3][i]!);
  })()));
  const events: [number, () => void][] = [
    [9, () => climb(s, 16, 26, ['imp', 'imp', 'hell_thrall', 'imp', 'imp', 'imp'])],
    [10, () => void s.get('falk').say('The wall! They are over the WALL!', 2.4)],
    [17, () => hound(s)],
    [21, () => climb(s, 38.5, 48, ['imp', 'hell_thrall', 'imp', 'imp', 'hell_thrall', 'imp', 'imp'])],
    [30, () => void s.get('falk').say('They are paying for every stone!', 2.4)],
    [32, () => climb(s, 15, 26, ['hell_thrall', 'imp', 'imp', 'hell_thrall', 'imp', 'imp', 'hell_thrall'])],
    [34, () => hound(s)],
    [37, () => hound(s)],
    [42, () => climb(s, 38.5, 50, ['imp', 'hell_thrall', 'imp', 'hell_thrall', 'imp', 'hell_thrall', 'imp', 'imp'])],
    [49, () => hound(s)],
    [51, () => climb(s, 16, 26, ['imp', 'hell_thrall', 'imp', 'hell_thrall', 'imp', 'imp'])],
    [54, () => hound(s)],
    [48, () => void d.say('Almost! ALMOST!', 2)],
  ];
  // Out there is nothing to win: the fight is on this side of the arch
  const stay = (): void => {
    for (const a of [h, d]) a.y = Math.max(a.y, 24.5);
  };
  // Burning stones fly over the wall, one after another
  let stone = 6;
  while (left > 0) {
    left -= TICK;
    stay();
    if ((stone -= TICK) < 0) {
      stone = w.rng.range(2.6, 4.6);
      const p = w.spotNear(h, 0, 2.6, 0.6);
      drop(w, p.x, Math.max(25, p.y), false, 1.25);
    }
    s.goal = t('goal.hold', { n: `${Math.max(0, Math.ceil(left))}` });
    if (events[0] && HOLD - left > events[0][0]) events.shift()![1]();
    steady(line);
    yield;
  }

  // ---- The last two places on the ship
  s.aim('goal.ship');
  d.say(`That's the last boat! ${h.who.name.split(' ')[0]}! COME ON!`, 3);
  d.brain = new Runner([{ x: 39.6, y: 35.6 }, { x: 45, y: 38.4 }], 5, [], (a) => void (a.brain = new Bystander({ x: 45, y: 38.4 }, NORTH)));
  let call = 5;
  while (!s.near(45, 38.6, 2.2)) {
    stay();
    steady(line);
    if ((call -= TICK) < 0) {
      call = 5;
      d.say(w.rng.pick(['The ship! NOW!', 'They bought us this! Don\'t waste it!', 'Give me your hand!']), 2.4);
    }
    yield;
  }
  open = false;
  yield* farewell(s, ship, d, sailors, [nolan, joseph, lead, lucian, ...third], line, board);
}

/** A pack comes down from the wall, away from the line, and goes for the hero. */
function climb(s: Story, x0: number, x1: number, pack: readonly string[]): void {
  const w = s.world;
  for (const [i, kind] of pack.entries()) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / pack.length + w.rng.range(-0.4, 0.4);
    const a = w.spawn(kind, x, 24.6 + w.rng.range(0, 0.8));
    a.alert = true;
    a.lured = { to: w.hero, left: 40 };
    w.emit({ type: 'stomp', x: a.x, y: a.y, r: 0.8 });
  }
  s.shake(2.5);
}

/** A hound leaps through the arch. */
function hound(s: Story): void {
  const a = s.world.spawn('hellhound', 32, 17);
  a.alert = true;
  a.lured = { to: s.world.hero, left: 30 };
  s.shake(3);
  s.world.emit({ type: 'roar', actor: a });
}

/** Casts off: slowly at first, then with the wind. */
function* sail(s: Story, id: string, deck: Point, side: number, fast: number, far: number): Script {
  const home = { ...deck };
  let v = 0;
  while (deck.y - home.y < far) {
    v = Math.min(fast, v + TICK * fast * 0.16);
    deck.y += v * TICK;
    deck.x += v * side * TICK;
    s.screen.move(id, deck.x - home.x, deck.y - home.y);
    yield;
  }
}

/** The ship leaves. Nobody speaks. The line at the gate stands until its last man falls. */
function* farewell(s: Story, ship: Point, d: Actor, sailors: Actor[], people: Actor[], line: Actor[], board: (a: Actor, deck: Point, u: number, v: number) => void): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  w.scene = true;
  s.aim('');
  s.quiet();
  screen.black('');
  screen.music('farewell');
  yield* s.wait(1.2);
  screen.film(true);
  screen.sails('ship', true);
  w.warnings = [];
  w.hazards = [];
  for (const a of w.foes()) a.gone = true;
  if (w.pet) w.pet.gone = true;
  h.team = d.team = 'folk';
  h.hp = h.maxHp;
  h.on.clear();
  board(h, ship, 10.4, 3.4);
  board(d, ship, 11.5, 3.3);
  people.forEach((a, i) => {
    if (!a.riding) board(a, ship, 5.4 + i * 0.9, 2.4);
  });
  for (const a of sailors) a.angle = 0;
  // Those who stay
  line.forEach((a, i) => {
    a.dead = -1;
    a.maxHp = a.hp = 1e6;
    a.put(29.6 + (i % 4) * 1.6, 27.2 + Math.floor(i / 4) * 1.5);
    a.brain = new Soldier(i < 4 ? AZURE : LEGION, { x: a.x, y: a.y }, 2.6, NORTH);
    a.play('idle');
  });
  let flood = 10;
  const foes = siege(s, () => ({ x: w.rng.range(30.2, 34), y: w.rng.range(14, 19) }), () => flood, ['imp', 'imp', 'hell_thrall', 'hell_thrall', 'hellhound'], [0.25, 0.9]);
  s.meanwhile(foes);
  s.meanwhile(sail(s, 'ship', ship, 0.3, 0.72, 21));
  const deck = (): Point => ({ x: ship.x + 9.5, y: ship.y - 5.4 });
  s.look(deck());
  yield* s.wait(0.5);
  screen.black(null);
  yield* s.wait(8, () => s.look(deck()));

  // ---- One after the other
  s.look({ x: GATE.x, y: 27.2 });
  yield* s.wait(3);
  flood = { low: 12, medium: 15, high: 18 }[settings.quality];
  const order = [4, 0, 6, 3, 1, 5];
  for (const [i, k] of order.entries()) {
    yield* fall(s, line[k]!);
    yield* s.wait(3.1 - i * 0.18);
  }
  // Two are left: one in blue, one in red. They stand back to back.
  const blue = line[2]!;
  const red = line[7]!;
  blue.brain = new Soldier(AZURE, { x: 31.5, y: 28.4 }, 1.2, NORTH - 0.9);
  red.brain = new Soldier(LEGION, { x: 32.4, y: 28.5 }, 1.2, NORTH + 0.9);
  s.look({ x: 32, y: 27.8 });
  yield* s.wait(5);
  yield* fall(s, red);
  yield* s.wait(4.2);
  yield* fall(s, blue);
  yield* s.wait(2.6);

  // ---- The city burns
  flood = 22;
  for (const a of w.foes()) a.brain = new Runner([{ x: w.rng.range(20, 44), y: 33 + w.rng.range(0, 3) }, { x: w.rng.range(14, 50), y: 38.6 }], (a.data?.speed ?? 3) * 0.7, [], (b) => {
    b.brain = null;
    b.angle = Math.PI / 2;
    b.wx = b.wy = 0;
    b.play('idle');
  });
  yield* s.wait(6.5, () => s.look(deck()));
  // High above the roofs
  s.look({ x: GATE.x, y: 14.5 });
  yield* s.wait(8.5);
  s.mark('after');
  screen.end();
  yield* s.wait(99);
}
/** One of them goes down, under the last blow of many. */
function* fall(s: Story, a: Actor): Script {
  const { world: w } = s;
  w.emit({ type: 'hit', target: a, amount: 1, crit: true, quiet: false, x: a.x, y: a.y, angle: Math.PI / 2 });
  a.ky = 3;
  a.play('hurt', 1, true);
  yield* s.wait(0.25);
  a.brain = null;
  w.kill(a);
}
