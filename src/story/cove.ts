import { BOAT } from '../art/ship';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { story } from '../core/storyData';
import type { Actor } from '../entities/actor';
import { Bystander, Soldier } from '../entities/allies';
import { clansman, fighter, manyOf, pour } from './clans';
import { Guide, inSight } from './follow';
import { party } from './party';
import { threats } from './people';
import type { Script, Story } from './story';
import { t } from '../core/strings';

const NORTH = -Math.PI / 2;
const C = story.cove;

/** The landing: a dark beach, three boats, and a patrol that was not supposed to be there. */
export function* cove(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  h.unarmed = false;
  h.cap = 3;
  const won = s.place === 'won';
  h.put(30, 26.6);
  h.angle = NORTH;
  const { decimus: d, ewan } = party(s, [[-1.6, 0.6], [1.7, 0.4]]);
  const lucian = s.call('lucian', 'lucian', 'folk', 31.4, 28, 120);
  const n = manyOf(C.clans);
  const line: Actor[] = [];
  const spot = (i: number): Point => ({ x: 23.4 + (i % 7) * 2.3, y: 23.6 + Math.floor(i / 7) * 1.6 + (i % 2) * 0.7 });
  const refugees: Actor[] = [];

  if (!won) {
    // ---- Three boats come in out of the dark
    screen.film(true);
    w.scene = true;
    const boats: { id: string; at: Point; home: Point; to: Point }[] = [['boat1', 24, 44, 24.6], ['boat2', 31, 46, 30.4], ['boat3', 38, 45, 36.4]].map(([id, x, y, x2]) => ({ id: String(id), at: { x: Number(x), y: Number(y) }, home: { x: Number(x), y: Number(y) }, to: { x: Number(x2), y: 30.8 } }));
    const board = (a: Actor, b: number, i: number): Actor => {
      a.riding = { ship: boats[b]!.at, u: 0.9 + i * 0.8, v: 0.45 + (i % 2) * 0.4, high: BOAT.high };
      a.brain = null;
      a.angle = NORTH;
      a.play('sit', 0.6);
      return a;
    };
    const minds = [d, ewan].map((a) => a.brain);
    board(h, 1, 2);
    board(d, 1, 1);
    board(ewan, 1, 3);
    board(lucian, 1, 0);
    const rowers = [0, 1, 2, 3].flatMap((i) => [0, 2].map((b) => board(w.join('highlander_calm', '', 'folk', 0, 0, 60), b, i)));
    s.look({ x: 31, y: 38 });
    yield* s.black('story.cove', 2.6);
    screen.film(true);
    w.scene = true;
    s.mark('start');
    yield* s.wait(C.row, (left) => {
      const k = 1 - left / C.row;
      const e = 1 - (1 - k) ** 1.8;
      for (const [i, b] of boats.entries()) {
        b.at.x = b.home.x + (b.to.x - b.home.x) * e;
        b.at.y = b.home.y + (b.to.y - b.home.y) * e + Math.sin(w.time * 1.6 + i) * 0.08;
        screen.move(b.id, b.at.x - b.home.x, b.at.y - b.home.y);
      }
      s.look({ x: 30.5, y: 37 - 10 * e });
    });
    for (const b of boats) screen.move(b.id, b.to.x - b.home.x, b.to.y - b.home.y);
    screen.black('');
    yield* s.wait(1);
    for (const a of rowers) a.gone = true;
    for (const [i, a] of [h, d, ewan, lucian].entries()) {
      a.riding = null;
      a.z = 0;
      const [x, y] = ([[30, 26.2], [28.4, 26.8], [31.8, 26.4], [33.4, 28]] as const)[i]!;
      a.put(x, y);
      a.angle = NORTH;
      a.play('idle');
    }
    [d.brain, ewan.brain] = minds as [Actor['brain'], Actor['brain']];
  }
  lucian.brain = new Bystander({ x: 33.4, y: 28 }, NORTH);
  for (const [i, who] of ['citizen_b', 'citizen_a', 'citizen_c', 'citizen_d', 'highlander_calm'].entries()) {
    const a = w.join(who, '', 'folk', 24 + i * 2.4, 28.2, 50);
    const b = new Bystander({ x: a.x, y: a.y }, NORTH);
    b.afraid = true;
    a.brain = b;
    refugees.push(a);
  }
  for (let i = 0; i < n; i++) {
    const p = spot(i);
    line.push(fighter(w, clansman(i), p.x, p.y, NORTH, 6));
  }

  if (!won) {
    s.look({ x: 30, y: 24 });
    yield* s.wait(0.4);
    screen.black(null);
    yield* s.wait(1.2);
    screen.film(false);
    yield* s.talk('cove_land');
    s.look(null);
    w.scene = false;
    s.aim('goal.cove');
    screen.news(t('area.cove'), t('area.cove.line'));
    screen.hint('command');
    s.meanwhile((function* (): Script {
      let left = 11;
      yield* s.until(() => (left -= TICK) < 0);
      screen.hint(null);
    })());

    // ---- The patrol
    for (const [i, wave] of C.waves.entries()) {
      yield* s.wait(wave.wait);
      if ('say' in wave && wave.say) ewan.say(wave.say, 2.6);
      if (i) s.shake(2);
      pour(s, wave.from, wave.spawn, C.bold);
      // The line turns toward whatever comes
      const from = wave.from[0]!;
      for (const [k, a] of line.entries()) if (a.alive && a.brain instanceof Soldier) {
        const p = spot(k);
        a.brain.post = { x: p.x + Math.sign(from[0]! - 30) * 3.4, y: p.y + (from[1]! < 16 ? -2 : 0) };
      }
      yield* s.until(() => threats(w).length <= (i < C.waves.length - 1 ? C.left : 0));
    }
    s.aim('');
    yield* s.wait(1.6);

    // ---- One man less
    screen.film(true);
    w.scene = true;
    screen.black('');
    yield* s.wait(0.9);
    const calum = w.join('highlander_a', '', 'folk', 35.6, 24.6, 10);
    calum.play('death', 1);
    calum.clipT = 5;
    calum.brain = null;
    lucian.brain = null;
    lucian.put(34.6, 24.8);
    lucian.angle = 0;
    lucian.play('idle', 0.4);
    h.put(32.6, 26);
    ewan.brain = null;
    ewan.put(33.8, 26.4);
    h.angle = ewan.angle = Math.atan2(-1.4, 2.4);
    s.look({ x: 34, y: 24.8 });
    yield* s.wait(0.4);
    screen.black(null);
    yield* s.wait(1.6);
    yield* s.talk('cove_won');
    w.scene = true;
    yield* s.wait(0.4);
    lucian.brain = new Bystander({ x: 34.6, y: 24.8 }, Math.PI);
    screen.film(false);
    s.look(null);
    h.refill();
    s.mark('won');
    party(s);
    d.gone = ewan.gone = true;
  } else {
    yield* s.wait(0.3);
    screen.black(null);
  }

  // ---- Everybody to the foot of the cliff road. Nobody is left on the sand.
  w.scene = false;
  const G = C.gather;
  const guide = new Guide(s);
  const people = [lucian, ...line, ...refugees].filter((a) => a.alive && !a.gone);
  const spots = people.map((_, i) => ({ x: G.x + ((i % 5) - 2) * 1.35 + (Math.floor(i / 5) % 2) * 0.6, y: G.y + Math.floor(i / 5) * 1.3 }));
  s.flags.ashore = people.length;
  s.flags.inland = 0;
  let there = 0;
  people.forEach((a, i) => s.meanwhile((function* (): Script {
    yield* guide.walk(a, spots[i]!, 3.5 + (i % 3) * 0.2);
    a.angle = NORTH;
    there++;
  })()));
  s.aim('goal.gather');
  w.beacon = { x: G.x, y: G.y + 1 };
  let patience = G.patience;
  const gathered = (): void => void (s.tally = [{ label: t('tally.gathered'), n: there, tone: 'good' }]);
  yield* s.until(() => {
    gathered();
    return there >= people.length || (patience -= TICK) < 0;
  });
  s.tally = [];
  ewan.say('That\'s everybody. Up the road! And keep the little ones in the middle!', 3);

  // ---- Up the road, in one column
  s.aim('goal.inland');
  w.beacon = { x: 13, y: 12 };
  const out = { x: 3.4, y: 11.4 };
  let inland = 0;
  // Those who stand closest to the road go first
  [...people].sort((a, b) => a.y - b.y).forEach((a, i) => s.meanwhile((function* (): Script {
    yield* s.wait(0.5 + i * 0.42);
    // Whoever is stuck after all appears at the end of the column, where nobody is looking
    const behind = (): Point | null => [{ x: 28.4, y: 17 }, { x: 14, y: 12 }, { x: 30, y: 24 }, { x: 40, y: 24.6 }].find((p) => !inSight(w, p)) ?? null;
    yield* guide.walk(a, { x: out.x, y: out.y + (i % 3) * 0.7 - 0.7 }, 3.3 + (i % 3) * 0.2, behind, 1);
    a.gone = true;
    s.flags.inland = ++inland;
  })()));
  yield* s.until(() => h.x < 8 && h.y < 15);
  w.beacon = null;
  if (inland < people.length) {
    // The hero was faster. They wait at the top for the last ones.
    s.aim('goal.last');
    patience = G.last;
    yield* s.until(() => {
      s.tally = [{ label: t('tally.gathered'), n: inland, tone: 'good' }];
      return inland >= people.length || (patience -= TICK) < 0;
    });
    for (const a of people) if (a.alive && !a.gone) {
      a.gone = true;
      s.flags.inland = ++inland;
      s.flags.carried = Number(s.flags.carried ?? 0) + 1;
    }
    s.tally = [];
  }
  s.aim('');
  screen.black('');
  yield* s.wait(1);
  screen.go('march', 'start');
  yield* s.wait(99);
}
