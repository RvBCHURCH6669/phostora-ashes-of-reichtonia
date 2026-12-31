import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Soldier } from '../entities/allies';
import type { City } from '../world/city';
import { clansman, fighter } from './clans';
import { party } from './party';
import { send } from './siege';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const N = D.night60;

/** Night 60 is over before it begins. Down the King's Mile, out of the gate, and into the morning. */
export function* dawn(s: Story, city: City): Script {
  const { world: w, screen } = s;
  if (s.place === 'ending') return yield* ending(s, city);
  const h = w.hero;
  screen.sky(0.2);
  w.quietPlace = false;
  w.wallTop = false;
  h.team = 'hero';
  h.riding = null;
  h.put(120, 143.6);
  h.z = 0;
  h.angle = SOUTH;
  h.cap = 0;
  if (h.level < 6) h.learn(w, 99999);
  h.refill();
  h.powers.rest();
  const { decimus: d, ewan } = party(s, [[-1.5, 0.3], [1.5, 0.3]]);
  const many = Math.max(8, Math.round((10 + Math.min(8, Number(s.flags.held ?? 0) / 3)) * w.load));
  const line = Array.from({ length: many }, (_, i) => {
    const at = { x: 120 + ((i % 6) - 2.5) * 0.9, y: 141.6 - Math.floor(i / 6) * 1.2 };
    const a = fighter(w, clansman(i), at.x, at.y, SOUTH, 7);
    a.maxHp = a.hp = 320;
    return { a, dx: ((i % 6) - 2.5) * 1.05, back: 1.5 + Math.floor(i / 6) * 1.5 };
  });
  const aila = s.call('aila', 'captain_aila', 'folk', 122.4, 145, 400);
  aila.angle = SOUTH;
  s.mark('night60');
  screen.film(true);
  w.scene = true;
  s.look({ x: 120, y: 145 });
  screen.music('silence');
  yield* s.wait(0.6);
  screen.black(null);
  screen.news(t('siege.day', { n: 60 }), t('night60.line'));
  yield* s.wait(3.4);
  yield* s.talk('night60_start');
  w.scene = true;
  screen.sky(0.3, 1, true);
  screen.horn(true);
  yield* s.wait(3);
  ewan.say('...That\'s OUTSIDE.', 2.4);
  yield* s.wait(1.8);
  screen.music('dawn');
  yield* s.talk('night60_charge');
  s.look(null);
  screen.film(false);
  w.scene = false;
  s.aim('goal.night60');
  s.shake(3);
  for (const c of [d, ewan]) c.maxHp = c.hp = c.maxHp * 1.6;

  // ---- The charge. The front moves as long as nobody stands in its way for long
  let front = 147;
  const foes: Actor[] = [];
  const groups = [...N.groups];
  s.meanwhile((function* (): Script {
    while (front < 236) {
      const near = foes.filter((a) => a.alive && Math.abs(a.y - front) < 7).length;
      front += TICK * Math.max(0.5, 4.2 - near * 0.36);
      front = Math.min(front, Math.max(h.y + 6, 150));
      for (const p of line) {
        const mind = p.a.brain;
        if (mind instanceof Soldier) mind.post = { x: 120 + p.dx * (front < 192 || front > 226 ? 1.3 : 1.8), y: front - p.back };
        p.a.hp = Math.max(p.a.hp, 40);
      }
      // Nobody falls this morning
      h.hp = Math.max(h.hp, h.maxHp * 0.25);
      if (groups[0] && front > groups[0].at - 13) {
        const q = groups.shift()!;
        s.meanwhile(send(s, [{ x: 117.6, y: q.at }, { x: 120, y: q.at + 1 }, { x: 122.4, y: q.at }], q.spawn, 0.12, (a) => foes.push(a), { health: N.weak }));
        if (q.say) (q.who === 'd' ? d : ewan).say(q.say, 2.6);
        if (q.blast) for (const x of [118, 122]) w.emit({ type: 'blast', x, y: q.at - 2, r: 2, big: true });
      }
      yield;
    }
  })());
  s.meanwhile(s.lead(aila, [{ x: 120, y: 190 }, { x: 120, y: 224 }], 3.6));
  w.beacon = { x: 120, y: 232 };
  yield* s.until(() => h.y > 229.5 && front > 226);
  w.beacon = null;
  s.aim('');
  w.scene = true;
  screen.film(true);
  screen.black('');
  yield* s.wait(1.2);
  s.hush();
  s.mark('ending');
  yield* ending(s, city);
}

/** What the sun sees when it comes up over Midstad on the sixtieth day. */
function* ending(s: Story, city: City): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  const { fort } = city;
  screen.sky(0.26, 1.25);
  screen.music('dawn');
  screen.film(true);
  w.scene = true;
  h.team = 'folk';
  h.riding = null;
  h.put(120, 231);
  h.z = 0;
  h.angle = SOUTH;
  const extra = (who: string, x: number, y: number, a = SOUTH): Actor => {
    const p = w.join(who, '', 'folk', x, y, 60);
    p.brain = null;
    p.ghost = true;
    p.angle = a;
    return p;
  };
  const d = extra('decimus_armed', 118.4, 230.6);
  const ewan = extra('ewan', 121.7, 230.6);
  for (let i = 0; i < 8; i++) extra(clansman(i), 114 + i * 1.7, 229 - (i % 2) * 1.1);
  // ---- The field, and everything that is still on it
  const horde: Actor[] = [];
  for (let i = 0; i < Math.round(N.horde * w.load); i++) horde.push(extra(w.rng.pick(['hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'imp', 'burning_legion', 'burning_legion']), 120 + w.rng.range(-27, 27), 240 + w.rng.range(0, 24), NORTH));
  const fall = (a: Actor, from: Point): void => {
    if (a.clip === 'death') return;
    a.play('death', 1, true);
    a.wx = a.wy = 0;
    const away = Math.atan2(a.y - from.y, a.x - from.x);
    a.kx = Math.cos(away) * 7;
    a.ky = Math.sin(away) * 7;
    w.emit({ type: 'spurt', x: a.x, y: a.y, z: 0.9, angle: away, power: 0.7 });
  };
  const host: { a: Actor; vx: number; vy: number; r: number }[] = [];
  let rout = false;
  let run = true;
  s.meanwhile((function* (): Script {
    while (run) {
      for (const a of horde) if (a.clip !== 'death') {
        a.wx = rout ? Math.sign(a.x - 120 || 1) * 0.8 : 0;
        a.wy = rout ? 3.4 : -0.5;
        a.angle = rout ? SOUTH : NORTH;
        a.play('walk', rout ? 1.8 : 0.6);
      }
      for (const m of host) {
        m.a.wx = m.vx;
        m.a.wy = m.vy;
        if (m.vx || m.vy) {
          m.a.angle = Math.atan2(m.vy, m.vx);
          m.a.play('walk', 1.3);
        } else m.a.play('idle');
        if (m.r) for (const a of horde) if (a.clip !== 'death' && Math.hypot(a.x - m.a.x, a.y - m.a.y) < m.r) fall(a, m.a);
      }
      yield;
    }
  })());
  screen.sky(0.38, 1.6, true);
  s.look({ x: 120, y: 236 });
  screen.zoom(1.5, 0);
  yield* s.wait(0.5);
  screen.black(null);
  yield* s.wait(1.6);
  d.say('That\'s... more than I hoped for.', 2.6);
  yield* s.wait(2.8);

  // ---- From the mountains: Reichtonia
  screen.horn(false);
  s.look({ x: 78, y: 250 });
  yield* s.wait(1.6);
  for (let i = 0; i < Math.round(N.riders * w.load); i++) {
    const a = extra(i % 4 === 1 ? 'rider_b' : 'rider_a', 56 - Math.floor(i / 5) * 3.4 - (i % 5) * 0.8, 243 + (i % 5) * 4 + w.rng.range(-0.6, 0.6), 0);
    host.push({ a, vx: w.rng.range(8.4, 9.4), vy: 0, r: 1.5 });
  }
  screen.caption('caption.riders');
  let k = 0;
  yield* s.wait(6, () => {
    k += TICK;
    s.shake(1.1);
    const first = host[0]!.a;
    s.look({ x: Math.min(126, Math.max(74, first.x + 3)), y: 249 });
    if (k > 3) screen.caption(null);
  });
  ewan.say('REICHTONIA! LOOK AT THEM!', 2.6);

  // ---- And from below: the dwarves, with everything they had left to blow up
  s.look({ x: 152, y: 250 });
  yield* s.wait(1.3);
  for (const [i, [x, y]] of ([[158, 246], [162, 252], [157, 257], [165, 248], [161, 260]] as const).entries()) {
    w.emit({ type: 'blast', x, y, r: 3.2, big: true });
    w.emit({ type: 'stomp', x, y, r: 3 });
    s.shake(7);
    yield* s.wait(0.22 + i * 0.03);
  }
  const foot = ['nolan', 'thane', 'dwarf_guard', 'azure', 'dwarf_guard_f', 'azure_woman', 'dwarf_guard', 'azure', 'reich_smith', 'farmer_spear', 'dwarf_guard', 'azure_woman', 'legionary', 'dwarf_guard_f', 'azure'];
  foot.slice(0, Math.max(9, Math.round(foot.length * w.load))).forEach((who, i) => {
    const a = extra(who, 158 + Math.floor(i / 5) * 2.4 + w.rng.range(0, 1), 245 + (i % 5) * 3.4, Math.PI);
    host.push({ a, vx: -w.rng.range(3.6, 4.4), vy: 0, r: 1.3 });
  });
  const nolan = host.find((m) => m.a.kind === 'nolan')!.a;
  yield* s.wait(0.8);
  nolan.say('FOR MIDSTAD! FOR ALL OF THEM!', 3);
  screen.caption('caption.dwarves');
  yield* s.wait(5, (left) => {
    s.look({ x: Math.max(134, nolan.x - 4), y: 250 });
    if (left < 1.6) rout = true;
  });
  screen.caption(null);
  screen.zoom(2.1, 3);
  s.look({ x: 120, y: 246 });
  yield* s.wait(4.6);
  // The largest of them looks back once, and goes
  screen.black('');
  yield* s.wait(1.3);
  run = false;
  for (const a of w.actors) if (a !== h) a.gone = true;

  // ---- Bread
  screen.music('brandari');
  screen.sky(0.34);
  screen.zoom(1.25, 0);
  const cart = extra('wagon', 120, 214, NORTH);
  const second = extra('wagon', 120, 221, NORTH);
  const helpers = [['azure', 118, 212.6], ['azure_woman', 122.2, 213], ['dwarf_guard', 117.8, 219], ['azure', 122.4, 220]].map(([who, x, y]) => extra(String(who), Number(x), Number(y), NORTH));
  const hungry = [['mother_kerr', 115, 204, 0.6], ['mid_wean', 116.2, 205.4, 0.4], ['mid_girl', 124.6, 205, 2.6], ['mid_old', 125.6, 203.6, 2.4], ['mid_weaver', 114, 207, 0.2], ['quartermaster', 126, 207.4, 3], ['mid_nurse', 125, 209.4, 3]].map(([who, x, y, a]) => extra(String(who), Number(x), Number(y), Number(a)));
  s.look({ x: 120, y: 208 });
  yield* s.wait(0.6);
  screen.black(null);
  screen.caption('caption.bread');
  yield* s.wait(7, () => {
    for (const a of [cart, second, ...helpers]) {
      a.wy = a.y > (a === cart ? 206 : a === second ? 214 : a.x < 120 ? 206 : 207) ? -1.7 : 0;
      a.play(a.wy ? 'walk' : 'idle', 0.7);
    }
  });
  screen.caption(null);
  hungry[1]!.say('Is that BREAD?', 2.4);
  yield* s.wait(3);
  screen.black('');
  yield* s.wait(1.3);
  for (const a of w.actors) if (a !== h) a.gone = true;

  // ---- One for Fergus
  screen.music('flask');
  w.wallTop = true;
  const high = fort.walls[0]!.high;
  const top = fort.at(105, SOUTH);
  const lucian = extra('lucian', top.x - 0.4, top.y + 0.5, SOUTH);
  lucian.z = high;
  h.put(top.x + 1.6, top.y - 0.4);
  h.z = high;
  h.angle = SOUTH;
  screen.zoom(0.9, 0);
  s.look({ x: top.x, y: top.y });
  yield* s.wait(0.9);
  s.look({ x: top.x, y: top.y });
  screen.black(null);
  yield* s.wait(3.2);
  s.meanwhile(s.lead(h, [{ x: top.x + 0.9, y: top.y + 0.4 }], 1.2));
  yield* s.wait(2.4);
  h.angle = SOUTH;
  lucian.angle = SOUTH;
  screen.card('flask', 'card.flask', 'card.flask.end');
  yield* s.wait(1.8);
  // He holds it out over the edge, and turns it over
  lucian.play('talk', 0.2);
  for (let i = 0; i < 46; i++) {
    w.emit({ type: 'toss', x: lucian.x + 0.1, y: lucian.y + 0.4, z: high + 1.1, tx: lucian.x + 0.15 + w.rng.range(-0.1, 0.1), ty: lucian.y + 1.7, tz: 0, time: 0.8, what: 'drop' });
    yield* s.wait(0.07);
  }
  yield* s.wait(4.4);
  yield* s.talk('ending_flask');
  w.scene = true;
  yield* s.wait(2.6);
  flags.finished = true;
  s.mark('ending');
  screen.black('');
  yield* s.wait(1.8);
  screen.finale();
  yield* s.wait(9999);
}
