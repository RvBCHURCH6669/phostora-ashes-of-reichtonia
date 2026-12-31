import { TICK } from '../core/loop';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Soldier } from '../entities/allies';
import type { City } from '../world/city';
import { clansman, fighter } from './clans';
import { party } from './party';
import { onward, send } from './siege';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const N = D.night60;

/** The morning after the last night. First what is coming, then down the King's Mile, out of the gate, and into the light. */
export function* dawn(s: Story, city: City): Script {
  const { world: w, screen } = s;
  if (s.place === 'ending') return yield* ending(s, city);
  const h = w.hero;
  if (s.place === 'night60') {
    // ---- Nobody in the city has sent for them. Saved first, because this is long
    h.team = 'folk';
    h.put(120, 143.6);
    s.mark('night60');
    screen.film(true);
    w.scene = true;
    screen.music('silence');
    yield* s.wait(0.3);
    let seen = false;
    screen.armies(() => (seen = true));
    yield* s.until(() => seen);
    screen.black('');
    yield* s.wait(1);
  }
  screen.sky(0.2);
  w.quietPlace = false;
  w.wallTop = false;
  h.team = 'hero';
  h.riding = null;
  h.put(120, 143.6);
  h.z = 0;
  h.angle = SOUTH;
  h.cap = 0;
  h.atLeast(w, 6);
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
  s.mark('night60b');
  screen.film(true);
  w.scene = true;
  s.look({ x: 120, y: 145 });
  screen.music('dawn');
  yield* s.wait(0.6);
  screen.black(null);
  screen.news(t('night60.title'), t('night60.line'));
  yield* s.wait(2.4);
  yield* s.talk('night60_start');
  w.scene = true;
  screen.sky(0.3, 1, true);
  yield* s.wait(0.6);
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
  // The city is theirs again, down to the last gate: their own banners, and no more demons in it
  yield* onward(s, 'ending', 61, 'midstad', true);
}

/** What the sun sees when it comes up over Midstad. */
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
  // ---- The field: what is left of the horde, and those who came for nobody they knew
  for (let i = 0; i < Math.round(56 * w.load); i++) {
    const a = extra(w.rng.pick(['hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'imp', 'burning_legion']), 120 + w.rng.range(-21, 21), 242.6 + w.rng.range(0, 14), w.rng.range(-3, 3));
    if (Math.abs(a.x - 120) < 4.5) a.x += Math.sign(a.x - 120 || 1) * 4.5;
    a.play('death', 1, true);
  }
  // Reichtonia on the left, and on the right the mountain, with everybody who came down from it
  const files = Math.max(4, Math.round(8 * w.load));
  for (let i = 0; i < files * 6; i++) {
    const [r2, c] = [i % 6, Math.floor(i / 6)];
    extra(r2 === 0 ? (c % 2 ? 'rider_b' : 'rider_a') : 'legionary_cheers', 108 - c * 1.5 - (r2 === 0 ? c * 0.7 : 0), 231.6 + r2 * 1.7, -0.25);
    extra(['dwarf_guard', 'azure', 'dwarf_guard_f', 'azure_woman', 'reich_smith'][(i + c) % 5]!, 132.6 + c * 1.6, 233 + r2 * 1.7, Math.PI + 0.25);
  }
  const nolan = extra('nolan', 129.4, 239, Math.PI);
  const brunna = extra('brunna', 130.6, 240.6, Math.PI);
  screen.sky(0.38, 1.6, true);
  s.look({ x: 120, y: 235 });
  screen.zoom(1.45, 0);
  yield* s.wait(1.1);
  screen.black(null);
  s.look({ x: 120, y: 235 });
  yield* s.wait(1.4);
  screen.horn(false);
  s.meanwhile(s.lead(brunna, [{ x: 124.8, y: 235.4 }], 2.4));
  screen.zoom(1.05, 4.5);
  yield* s.lead(nolan, [{ x: 121.4, y: 233.6 }], 2.8);
  nolan.angle = -2.2;
  for (const a of [d, ewan, h]) a.angle = Math.atan2(nolan.y - a.y, nolan.x - a.x);
  yield* s.wait(0.5);
  yield* s.talk('ending_field');
  w.scene = true;
  for (const a of w.actors) if (a.brain === null && a !== h && a.clip !== 'death' && !['rider_a', 'rider_b'].includes(a.kind)) a.play(a.kind === 'legionary_cheers' ? 'cheer' : 'cast', 0.8, true);
  screen.roar();
  screen.zoom(1.5, 3.4);
  yield* s.wait(3.6);
  screen.black('');
  yield* s.wait(1.3);
  for (const a of w.actors) if (a !== h) a.gone = true;

  // ---- Bread
  // Nobody needs a blade any more
  w.quietPlace = true;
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
  screen.heaven(0);
  w.wallTop = true;
  const high = fort.walls[0]!.high;
  const top = fort.at(105, SOUTH);
  const lucian = extra('lucian_flask', top.x - 0.6, top.y + 0.62, 0.3);
  lucian.z = high;
  lucian.play('keep');
  h.put(top.x - 2.6, top.y - 0.2);
  h.z = high;
  h.angle = 0.2;
  screen.zoom(0.72, 0);
  const eye = { x: top.x + 0.5, y: top.y - 0.4 };
  s.look(eye);
  yield* s.wait(0.9);
  s.look(eye);
  screen.black(null);
  screen.pipes();
  yield* s.wait(2.6);
  s.meanwhile(s.lead(h, [{ x: top.x - 2, y: top.y + 0.2 }], 1.1));
  screen.card('flask', 'card.flask', 'card.flask.end');
  yield* s.wait(2);
  // Up, as high as his arm goes, against the sky. And there it stays for a moment
  lucian.play('toast', 0.8, true);
  yield* s.wait(2.6);
  // Then he tips it, at arm's length, and lets it go over the edge
  lucian.play('pour', 0.8, true);
  yield* s.wait(1.1);
  const mouth = { x: lucian.x + 0.98, y: lucian.y + 0.2, z: high + 1.12 };
  for (let left = 2.9; left > 0; left -= 0.062) {
    const thin = Math.min(1, left / 0.8);
    if (thin > 0.4 || w.rng.chance(0.5)) w.emit({ type: 'toss', x: mouth.x, y: mouth.y, z: mouth.z, tx: mouth.x + 1.5 * thin + w.rng.range(-0.07, 0.07), ty: lucian.y + 1.1 + w.rng.range(0, 0.35), tz: Math.max(0, high - 3.4), time: 0.85, what: 'drop' });
    yield* s.wait(0.062);
  }
  yield* s.wait(0.9);
  // A fist on the heart, and the head goes down
  lucian.play('heart', 0.8, true);
  yield* s.wait(1.2);
  yield* s.wait(2.4);
  yield* s.recite('ending_flask', () => s.look(eye));
  screen.heaven(9);
  yield* s.wait(9.4);
  flags.finished = true;
  s.mark('ending');
  screen.black('');
  yield* s.wait(1.6);
  screen.finale();
  yield* s.wait(9999);
}
