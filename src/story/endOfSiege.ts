import { tuning } from '../core/data';
import { TICK } from '../core/loop';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { morning, onward, type Siege } from './siege';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;

/**
 * The end of the siege. It is the same for everybody who is still standing when it comes, whether the sun rose before the
 * Demon Lord was done with them, or they were done with him first: a horn from the hills, and then the morning. This is the
 * only way out of night 50, so nothing can happen twice, and nothing that belongs to it can be missed.
 */
export function* endOfSiege(s: Story, g: Siege, lord: Actor): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const dead = !lord.alive;
  // From here on nothing counts any more: no clock, no gauge, and nobody can fall
  g.over = true;
  h.untouchable = true;
  s.gauges = [];
  s.aim('');
  w.beacon = null;
  w.warnings = [];
  w.hazards = [];
  w.shots.length = 0;
  w.fury = false;
  screen.heart(0);
  screen.music('cut');
  w.scene = true;
  screen.film(true);

  if (dead) {
    // ---- He has fallen. It takes the horde a moment to understand it
    lord.gone = false;
    s.look({ x: lord.x, y: lord.y - 1.2 });
    screen.zoom(0.8, 1.4);
    s.shake(10);
    for (let i = 0; i < 7; i++) {
      w.emit({ type: 'blast', x: lord.x + w.rng.range(-1.8, 1.8), y: lord.y + w.rng.range(-1, 1), r: 1.4 + i * 0.25, big: i > 4 });
      s.shake(5);
      yield* s.wait(0.32);
    }
    w.emit({ type: 'cloud', x: lord.x, y: lord.y, r: 3, vx: 0, vy: 0.4, life: 3 });
    screen.news(t('night50.dead'), t('night50.dead.line'));
    yield* s.wait(1.8);
    screen.zoom(1.5, 2.2);
    s.look({ x: 120, y: lord.y + 3 });
  } else s.look({ x: (lord.x + h.x) / 2, y: (lord.y + h.y) / 2 });

  // ---- Whoever of them still stands does not know what to do now
  const run: Actor[] = [];
  for (const a of w.actors) {
    if (a === lord && dead) continue;
    a.brain = null;
    a.wx = a.wy = a.kx = a.ky = 0;
    if (!a.alive) continue;
    a.play('idle', 0.4);
    if (a.team === 'demon' && a !== lord) run.push(a);
  }
  yield* s.wait(1.4);
  screen.horn(true);
  yield* s.wait(1.6);
  for (const a of w.actors) if (a.alive && a !== lord) a.angle = SOUTH;
  yield* s.wait(1.2);
  // It turns its head. For the first time tonight nobody down there is looking at them
  if (!dead) lord.angle = SOUTH;
  let flee = true;
  s.meanwhile((function* (): Script {
    while (flee) {
      for (const a of run) {
        a.wy = 3.6;
        a.wx = Math.sin(a.id + w.time) * 0.8;
        a.angle = SOUTH;
        a.play('walk', 1.6);
      }
      if (!dead) {
        lord.wy = 1.5;
        lord.play('walk', 0.9);
      }
      if (w.horde) w.horde.from = Math.min(w.horde.to - 1, w.horde.from + TICK * 1.6);
      yield;
    }
  })());
  yield* s.wait(1.8);
  yield* s.recite('night50_horn');
  w.scene = true;
  yield* s.wait(0.8);
  flee = false;
  h.untouchable = false;
  h.learn(w, tuning.demonLord.xp);
  yield* morning(s, g, 'night50.over', tuning.demonLord.coins);
  w.horde = null;
  screen.zoom(1, 0);
  yield* onward(s, 'night60', 60);
}
