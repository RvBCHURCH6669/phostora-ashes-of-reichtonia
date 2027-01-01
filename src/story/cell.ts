import { story } from '../core/storyData';
import { Bystander } from '../entities/allies';
import { arm } from './party';
import type { Actor } from '../entities/actor';
import type { Script, Story } from './story';

const FEAR = ['No, no, no...', 'What is that?!', 'Get it away!', 'Mother of light!'];
/** What people say who still think that it is the weather. */
const OMENS = ['Did you feel that?', 'Only thunder. Only thunder.', 'There is no RAIN.', 'The rats are gone. All of them.'];
const J = story.jail;

/** Chapter 1: the jail of Tripolis, the night before it burned. */
export function* cell(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const folk = (id: string, who: string, x: number, y: number, face: number): Actor => {
    const b = new Bystander({ x, y }, face);
    const a = s.call(id, who, 'folk', x, y, 40, b);
    a.angle = face;
    return a;
  };
  const crowd = [
    folk('fisherman', 'prisoner_a', 19.1, 8.7, 0.6), folk('washerwoman', 'prisoner_b', 20.6, 6.0, 2.4), folk('dockhand', 'prisoner_d', 21.4, 8.9, 3.4), folk('clerk', 'prisoner_e', 12.2, 8.6, 0.2),
    folk('goblin', 'prisoner_c', 3.6, 7.4, 0.4), folk('porter', 'prisoner_f', 6.8, 8.4, 2.8),
  ];
  const d = folk('decimus', 'decimus', 16.6, 6.3, 2.6);
  const later = s.place === 'armed';

  if (!later) {
    // ---- The night before
    h.unarmed = true;
    h.powers.learned = 1;
    const guard = s.call('guard', 'jailer', 'folk', 27, 12.6, 40);
    const table = [s.call('g1', 'legionary', 'folk', 37.6, 8.6, 40), s.call('g2', 'legionary', 'folk', 41.3, 8.6, 40)];
    table[0]!.angle = 0;
    table[1]!.angle = Math.PI;
    h.play('death', 1);
    h.clipT = -0.001; // The last picture of the fall: flat on the back
    screen.torn(0);
    // It has begun already. One hears it through the wall, before one has opened one's eyes
    s.meanwhile((function* (): Script {
      const blow = (power: number, red: number): Script => (function* (): Script {
        w.emit({ type: 'shake', power, boom: true });
        for (let i = 0; i < 3 + power; i++) w.emit({ type: 'dust', x: h.x + w.rng.range(-9, 9), y: h.y + w.rng.range(-2, 4) });
        for (let k = 0; k < 1 && !s.flags.torn; k += 1 / 70) {
          screen.torn(Math.sin(k * Math.PI) * red);
          yield;
        }
        if (!s.flags.torn) screen.torn(0);
      })();
      yield* s.wait(1.5);
      w.emit({ type: 'shake', power: 1.2, boom: true });
      yield* s.wait(3.2);
      yield* blow(2.4, 0.16);
      yield* s.wait(1.7);
      const talker = s.get('washerwoman');
      talker.say(OMENS[0]!, 2);
      yield* s.wait(2.3);
      yield* blow(3.4, 0.26);
      s.get('clerk').say(OMENS[1]!, 2);
      yield* s.wait(1.6);
      s.get('goblin').say(OMENS[w.rng.chance(0.5) ? 2 : 3]!, 2.2);
    })());
    s.look({ x: h.x, y: h.y });
    yield* s.black('story.opening', 3.4);
    w.scene = true;
    screen.film(true);
    yield* s.wait(1.6, () => (h.clipT = -0.001));
    h.play('idle');
    screen.film(false);
    s.look(null);
    w.scene = false;
    // The guard goes his rounds
    s.meanwhile((function* (): Script {
      while (guard.alive && !s.flags.torn) {
        yield* s.lead(guard, [{ x: 4, y: 12.6 }], 1.5);
        yield* s.wait(1.4);
        yield* s.lead(guard, [{ x: 27, y: 12.8 }], 1.5);
        yield* s.wait(1.4);
      }
    })());
    for (const id of ['fisherman', 'washerwoman', 'dockhand', 'clerk']) s.chat(s.get(id), id);
    s.aim('goal.cell');
    screen.hint('move');
    const from = { x: h.x, y: h.y };
    let bored = 7;
    yield* s.until(() => (bored -= 1 / 60) < 0 || Math.hypot(h.x - from.x, h.y - from.y) > 1.6);
    screen.hint(null);
    d.angle = Math.atan2(h.y - d.y, h.x - d.x);
    yield* s.talk('wake');
    s.aim('goal.wait');
    yield* s.wait(4);

    // ---- The sky tears open
    s.flags.torn = true;
    s.quiet();
    s.aim('');
    screen.music('silence');
    yield* s.wait(0.6);
    s.shake(5);
    yield* s.wait(0.9, () => w.rng.chance(0.4) && w.emit({ type: 'dust', x: h.x + w.rng.range(-8, 8), y: h.y + w.rng.range(-3, 5) }));
    yield* s.talk('thunder');
    guard.say('To the cells! Open the cells!', 2);
    // He is at the far end of the corridor when it happens, shouting for the others
    s.meanwhile(s.lead(guard, [{ x: 31, y: 12.6 }], J.guardRun));
    for (let k = 0; k < 1; k += 1 / 90) {
      screen.torn(k);
      if (w.rng.chance(0.2)) s.shake(3 + k * 5);
      if (w.rng.chance(0.4)) w.emit({ type: 'dust', x: w.rng.range(2, 44), y: w.rng.range(4, 14) });
      yield;
    }
    screen.torn(1);
    for (const a of crowd) {
      (a.brain as Bystander).afraid = true;
      if (w.rng.chance(0.6)) a.say(w.rng.pick(FEAR), 2);
    }
    yield* s.wait(1.1);

    // ---- Something comes through the ceiling
    const at = { x: 20, y: 7.4 };
    s.shake(9);
    w.emit({ type: 'crash', x: at.x, y: at.y });
    const imp = w.spawn('imp', at.x, at.y, J.firstImp);
    const mind = imp.brain;
    imp.brain = null;
    imp.untouchable = true;
    imp.angle = Math.PI / 2;
    (d.brain as Bystander).afraid = true;
    imp.say('Meat in a box!', 1.6);
    s.aim('goal.away');
    s.meanwhile(chase(s, imp));
    // A short beat in which nobody believes it
    guard.angle = Math.PI;
    yield* s.wait(J.guardBeat);
    d.say('MOVE! Get away from it, MOVE!', 2.4);
    for (const a of crowd) a.say(w.rng.pick(FEAR), 1.6);

    // The guard runs. `guardArrives` in data/story.json says how long after the crash he stands before the imp.
    const gate = { x: 17, y: 11.4 };
    const inside = { x: 17, y: 9.2 };
    const beside = { x: 19.5, y: 7.9 };
    const run = Math.hypot(guard.x - gate.x, guard.y - gate.y) + 2.2 + Math.hypot(beside.x - inside.x, beside.y - inside.y);
    const left = Math.max(0.6, J.guardArrives - J.guardBeat - J.guardLock);
    const pace = Math.max(J.guardRun, run / left);
    yield* s.wait(left - run / pace);
    guard.say('Hold on! HOLD ON!', 1.8);
    yield* s.lead(guard, [gate], pace);
    guard.angle = -Math.PI / 2;
    yield* s.wait(J.guardLock);
    screen.gate(w.map.openGate(16, 10));
    w.emit({ type: 'stomp', x: 17, y: 10.4, r: 0.8 });
    // Now the imp has somebody to look at
    s.flags.hunted = true;
    s.meanwhile(s.lead(imp, [{ x: beside.x + 1, y: beside.y - 0.3 }], 5.5));
    yield* s.lead(guard, [inside, beside], pace);
    s.flags.fight = true;
    guard.angle = Math.atan2(imp.y - guard.y, imp.x - guard.x);
    guard.play('attack', 1, true);
    w.emit({ type: 'swing', actor: guard, angle: guard.angle, dir: 1, reach: 1.4, heavy: false });
    yield* s.wait(J.guardFight);
    // The imp is faster
    imp.angle = Math.atan2(guard.y - imp.y, guard.x - imp.x);
    imp.play('attack', 1, true);
    yield* s.wait(0.2);
    w.emit({ type: 'hit', target: guard, amount: 40, crit: true, quiet: false, x: guard.x, y: guard.y, angle: imp.angle });
    s.shake(3);
    guard.kx = Math.cos(imp.angle) * 5;
    guard.ky = Math.sin(imp.angle) * 5;
    guard.play('hurt', 1, true);
    yield* s.wait(0.35);
    guard.dead = 0;
    guard.play('death', 1, true);
    yield* s.wait(1);
    s.look({ x: guard.x, y: guard.y });
    yield* s.talk('guard_dies');
    s.look(null);

    // ---- The weapon
    const drop = { x: Math.min(22.4, Math.max(12, guard.x - 0.9)), y: Math.min(8.8, guard.y + 0.4) };
    w.emit({ type: 'weapon', x: drop.x, y: drop.y });
    d.say(h.weapon.id === 'sword' ? 'The sword! On the floor! Take it!' : 'There! On the floor! Take it!', 3);
    s.aim('goal.weapon');
    s.meanwhile(harry(s, imp, d));
    yield* s.until(() => s.near(drop.x, drop.y, J.pickupReach));
    s.flags.taken = true;
    h.unarmed = false;
    w.emit({ type: 'weapon', x: NaN, y: 0 });
    w.emit({ type: 'words', text: h.weapon.name, x: h.x, y: h.y, tone: 'gold' });

    // ---- The first fight
    s.aim('goal.imp');
    imp.untouchable = false;
    imp.brain = mind;
    imp.alert = true;
    screen.hint('attack');
    let shown = 0;
    while (imp.alive) {
      shown += 1 / 60;
      if (shown > 5 && shown < 5.05) screen.hint('dodge');
      if (shown > 1.5 && d.team === 'folk' && imp.hp < imp.maxHp * 0.75) {
        // Decimus picks up a sword and a shield
        yield* s.lead(d, [{ x: guard.x, y: guard.y }], 5);
        arm(d, 1);
      }
      yield;
    }
    screen.hint(null);
    if (d.team === 'folk') {
      yield* s.lead(d, [{ x: guard.x, y: guard.y }], 4);
      arm(d, 1);
    }
    s.aim('');
    yield* s.wait(1.2);
    yield* s.talk('after_imp');
    screen.music('tripolis_jail');
  } else {
    // Coming back to the checkpoint: the cell stands open
    screen.torn(1);
    screen.gate(w.map.openGate(16, 10));
    for (const a of crowd) (a.brain as Bystander).afraid = true;
    d.put(17.4, 8.6);
    h.powers.learned = 1;
    arm(d, 1);
  }

  // ---- Out
  if (!later) s.mark('armed');
  s.aim('goal.out');
  const table = [s.who.get('g1'), s.who.get('g2')];
  for (const [i, at] of [[0, { x: 36.4, y: 10 }], [1, { x: 42, y: 11 }]] as const) {
    const g = table[i] ?? s.call(`g${i + 1}`, 'legionary', 'folk', at.x, at.y, 40);
    g.put(at.x, at.y);
    g.dead = 0;
    g.play('death', 1);
    g.clipT = -0.001;
  }
  for (const at of J.impSpots) w.spawn('imp', at[0]!, at[1]!, J.imps).alert = false;
  // The keys, for whoever has the heart. Walking past the desk is enough to take them, and so is walking up to the cell.
  if (!s.flags.freed) {
    s.item(19.95, 21.8, J.pickupReach + 0.5, () => {
      s.flags.keys = true;
      screen.card('keys', 'item.keys', 'item.keys.line');
      s.item(5.9, 11.6, J.pickupReach + 0.4, () => {
        screen.gate(w.map.openGate(5, 10));
        s.flags.freed = true;
        s.flags.kindness = Number(s.flags.kindness ?? 0) + 1;
        s.meanwhile((function* (): Script {
          yield* s.talk('goblin_free');
          w.hero.potions++;
          w.emit({ type: 'take', kind: 'potion', gear: null, worn: false, better: false, coins: 0 });
          for (const id of ['goblin', 'porter']) s.meanwhile(leave(s, s.get(id)));
        })());
      });
    });
  }
  s.item(39.4, 9.9, J.pickupReach, () => {
    w.hero.potions += 2;
    w.emit({ type: 'take', kind: 'potion', gear: null, worn: false, better: false, coins: 0 });
  });
  while (!s.near(40, 21.5, 2.6)) {
    // Whoever creeps in here wakes all of them, however quiet the feet
    if (h.x > 34.4 && h.y < 15) for (const i of w.foes()) i.alert = true;
    yield;
  }
  s.quiet();
  yield* s.talk('exit');
  screen.go('tripolis_street', 'start');
  yield* s.wait(99);
}

/** The imp jumps about the cell until somebody stops it. */
function* chase(s: Story, imp: Actor): Script {
  const spots = [{ x: 21.4, y: 7 }, { x: 19, y: 8.4 }, { x: 20.6, y: 6.6 }];
  for (let i = 0; !s.flags.hunted; i++) yield* s.lead(imp, [spots[i % 3]!], 4.5);
}
/** While the hero goes for the weapon, it plays with the old man. */
function* harry(s: Story, imp: Actor, d: Actor): Script {
  while (!s.flags.taken) {
    yield* s.lead(imp, [{ x: d.x + (d.x > 17 ? -0.8 : 0.8), y: d.y + 0.2 }], 3.6);
    imp.angle = Math.atan2(d.y - imp.y, d.x - imp.x);
    imp.play('attack', 1, true);
    if (!d.bark) d.say(s.world.rng.pick(['Any time you like!', 'It bit me! It BIT me!', 'The weapon! On the FLOOR!']), 1.8);
    yield* s.wait(0.9);
  }
}
/** Off they go, toward the way out. */
function* leave(s: Story, a: Actor): Script {
  a.brain = null;
  yield* s.lead(a, [{ x: 6, y: 9 }, { x: 6, y: 12.5 }, { x: 31, y: 12.6 }, { x: 40, y: 13 }, { x: 40, y: 20 }], 4.2);
  a.gone = true;
}
