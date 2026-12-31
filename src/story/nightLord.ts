import { throwPotion } from '../combat/loot';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import type { City } from '../world/city';
import { party } from './party';
import { morning, onward, Siege } from './siege';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;
const N = D.night50;
const pt = (p: readonly number[]): Point => ({ x: p[0]!, y: p[1]! });

/** Night 50. Nobody is meant to win this one. Only to be there when the horn sounds. */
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
  if (h.level < 6) h.learn(w, 99999);
  h.refill();
  const { decimus: d, ewan } = party(s, [[-2.2, 0.2], [2.2, 0.2]]);
  for (const c of [d, ewan]) c.maxHp = c.hp = Math.round(c.maxHp * N.tough);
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
  const lord = w.spawn('demon_lord', gate.x, gate.y, { health: { story: 0.8, normal: 1, grim: 1.2 }[settings.difficulty] });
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
  const long = N.seconds[settings.difficulty];
  let left = long;
  let down = 0;
  const words = [...N.words];
  let next = 26;
  let gifts = N.gifts.most[settings.difficulty];
  let wait = 0;
  let broken = false;
  yield* s.until(() => {
    if (!h.alive) return false;
    left -= TICK;
    g.left = Math.max(g.left, 3);
    // It bleeds. It does not die. Not tonight
    lord.hp = Math.max(lord.hp, lord.maxHp * N.floor);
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
    if (down > N.bleed && !broken) {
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
    if ((wait -= TICK) < 0 && gifts > 0 && h.potions < 1 && h.hp < h.maxHp * N.gifts.below) {
      wait = N.gifts.every;
      gifts--;
      const [who, line] = N.gifts.words[gifts % N.gifts.words.length]!;
      const from = who === 'aila' ? aila : lucian;
      from.say(line!, 3);
      throwPotion(w, from);
    }
    // Leaving is not an option
    if (Math.hypot(lord.x - 120, lord.y - 156) > 24) lord.put(120, 160);
    return left <= 0;
  });

  // ---- And there it is
  g.over = true;
  w.scene = true;
  screen.film(true);
  w.warnings = [];
  w.hazards = [];
  screen.heart(0);
  screen.music('cut');
  for (const a of w.actors) {
    a.brain = null;
    a.wx = a.wy = a.kx = a.ky = 0;
    if (a.alive) a.play('idle', 0.4);
  }
  w.fury = false;
  s.gauges = [];
  s.aim('');
  w.beacon = null;
  s.look({ x: (lord.x + h.x) / 2, y: (lord.y + h.y) / 2 });
  yield* s.wait(1.4);
  screen.horn(true);
  yield* s.wait(1.6);
  for (const a of w.actors) if (a.alive && a !== lord) a.angle = SOUTH;
  yield* s.wait(1.6);
  // It turns its head. For the first time tonight it is not looking at them
  lord.angle = SOUTH;
  yield* s.wait(2.6);
  yield* s.talk('night50_horn');
  w.scene = true;
  yield* s.wait(0.8);
  yield* morning(s, g, 'night50.over', N.coins);
  yield* onward(s, 'night60', 60);
}
