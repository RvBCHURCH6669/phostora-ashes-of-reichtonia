import { throwPotion } from '../combat/loot';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { tuning } from '../core/data';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import type { City } from '../world/city';
import { party } from './party';
import { endOfSiege } from './endOfSiege';
import { Siege } from './siege';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;
const N = D.night50;
/** How hard it is: data/tuning.json. */
const L = tuning.demonLord;
/** Half the width and half the depth of the square in front of the last gate. South of it there are roofs in the way. */
const SQUARE = { x: 15, y: 9.4 };
const pt = (p: readonly number[]): Point => ({ x: p[0]!, y: p[1]! });

/** Night 50. He can be killed, but it is hard. Whoever is still there when the sun comes up has won as well. */
export function* nightLord(s: Story, _city: City): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  screen.sky(0.98, 0.9);
  screen.music('night50');
  w.wallTop = false;
  w.quietPlace = false;
  w.torch = null;
  h.team = 'hero';
  h.riding = null;
  h.cap = 0;
  h.put(120, 149);
  h.z = 0;
  h.angle = SOUTH;
  h.atLeast(w, 6);
  h.refill();
  const { decimus: d, ewan } = party(s, [[-2.2, 0.2], [2.2, 0.2]]);
  for (const c of [d, ewan]) c.maxHp = c.hp = Math.round(c.maxHp * L.tough);
  const g = new Siege(s, { ...N.watch, posts: N.posts.map(pt), face: SOUTH, reserve: { x: 120, y: 143.6 } }, Number(flags.supplies ?? 0));
  const aila = s.call('aila', 'captain_aila', 'folk', 117, 145.4, 900);
  aila.angle = SOUTH;
  const lucian = s.call('lucian', 'lucian', 'folk', 123, 145.2, 900);
  lucian.angle = SOUTH;
  const again = s.place === 'night50b';
  s.mark(again ? 'night50b' : 'night50');
  const gate = pt(N.from);
  if (!again) {
    screen.film(true);
    w.scene = true;
    s.look({ x: 120, y: 152 });
    yield* s.wait(0.5);
    screen.black(null);
    screen.news(t('siege.night', { n: 50 }), t('night50.line'));
    yield* s.wait(3.4);
    yield* s.talk('night50_start');
    w.scene = true;
    // Steps. Everybody hears them. The stones hear them too
    for (let i = 0; i < 4; i++) {
      s.shake(3 + i * 1.6);
      w.emit({ type: 'dust', x: 120 + (i % 2 ? 6 : -6), y: 156 });
      screen.heart(0.3 + i * 0.2);
      yield* s.wait(1.15 - i * 0.12);
    }
    s.look({ x: gate.x, y: gate.y - 2 });
    screen.zoom(1.35, 2);
    yield* s.wait(1.5);
    for (const x of [-3, 0, 3]) w.emit({ type: 'blast', x: gate.x + x, y: gate.y, r: 3, big: true });
    s.shake(9);
  }
  const lord = w.spawn('demon_lord', gate.x, gate.y, { health: (L.health / 18000) * L.difficulty[settings.difficulty] });
  // There is no end to them. They stand around the last gate and wait for their share
  w.horde = { x: 120, y: 152, from: 12.6, to: 34, n: tuning.armies.siege[settings.quality], south: true };
  const mind = lord.brain;
  if (!again) {
    lord.brain = null;
    lord.untouchable = true;
    for (let k = 0; k < 1; k += TICK / 3.2) {
      lord.wx = 0;
      lord.wy = -1.5;
      lord.angle = -SOUTH;
      lord.play('walk', 0.9);
      s.look({ x: 120, y: lord.y - 2.5 });
      yield;
    }
    lord.angle = -SOUTH;
    lord.play('cast');
    screen.roar();
    s.shake(8);
    yield* s.wait(2.2);
    yield* s.talk('night50_lord');
    lord.untouchable = false;
    screen.zoom(1.18, 1.4);
    s.look(null);
    screen.film(false);
    w.scene = false;
    s.mark('night50b');
  } else {
    screen.zoom(1.18, 0);
    screen.black(null);
    screen.film(false);
    w.scene = false;
  }
  lord.brain = mind;
  lord.alert = true;
  flags.supplies = 0;
  s.aim('goal.night50');
  s.meanwhile((function* (): Script {
    while (true) {
      g.tick();
      // Tonight only one number counts
      g.hide();
      yield;
    }
  })());

  // ---- Until the horn
  const long = L.seconds[settings.difficulty];
  let left = long;
  let down = 0;
  const words = [...N.words];
  let next = 26;
  let gifts = L.gifts.most[settings.difficulty];
  let wait = 0;
  let broken = false;
  yield* s.until(() => {
    if (!h.alive) return false;
    left -= TICK;
    g.left = Math.max(g.left, 3);
    screen.heart(left < 40 ? 0.7 : 0);
    s.gauges = [{ id: 'horn', label: t('gauge.horn'), share: 1 - left / long, tone: 'hunt', text: `${Math.floor(Math.max(0, left) / 60)}:${String(Math.floor(Math.max(0, left)) % 60).padStart(2, '0')}` }];
    const fallen = [d, ewan].find((a) => !a.alive);
    if (fallen) {
      if (!down) s.goal = t('goal.raise', { who: fallen === d ? 'Decimus' : 'Ewan' });
      w.beacon = { x: fallen.x, y: fallen.y };
      down += TICK;
    } else if (down) {
      down = 0;
      w.beacon = null;
      s.aim('goal.night50');
    }
    if (down > L.bleed && !broken) {
      broken = true;
      aila.say('The line\'s broken! THE LINE\'S BROKEN!', 3);
      w.kill(h);
    }
    if ((next -= TICK) < 0 && words.length) {
      next = 34;
      const [who, line] = words.shift()!;
      ({ aila, ewan, d, lucian } as Record<string, Actor>)[who!]!.say(line!, 3.4);
    }
    // Those behind the gate have little left, and they throw it over
    if ((wait -= TICK) < 0 && gifts > 0 && h.potions < 1 && h.hp < h.maxHp * L.gifts.below) {
      wait = L.gifts.every;
      gifts--;
      const [who, line] = N.gifts.words[gifts % N.gifts.words.length]!;
      const from = who === 'aila' ? aila : lucian;
      from.say(line!, 3);
      throwPotion(w, from);
    }
    // Leaving is not an option: the horde stands shoulder to shoulder around the square
    for (const a of [lord, h, d, ewan]) {
      const [dx, dy] = [(a.x - 120) / SQUARE.x, (a.y - 152) / SQUARE.y];
      const far = Math.hypot(dx, dy);
      if (far > 1.01 && dy > -0.2 && (a !== lord || lord.brain)) a.put(a.x + (120 + (dx / far) * SQUARE.x - a.x) * 0.2, a.y + (152 + (dy / far) * SQUARE.y - a.y) * 0.2);
    }
    // Whichever comes first
    return left <= 0 || !lord.alive;
  });

  yield* endOfSiege(s, g, lord);
}
