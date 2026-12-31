import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { story } from '../core/storyData';
import type { Actor } from '../entities/actor';
import type { Script, Story } from './story';

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const W = story.wall;
const L = story.lastStand;

/** Puts somebody at a place and a height, whatever is under them. */
function hang(a: Actor, x: number, y: number, z: number): void {
  a.riding ??= { ship: { x: 0, y: 0 }, u: 0, v: 0, high: 0 };
  a.riding.u = x;
  a.riding.v = -y;
  a.riding.high = z;
}

/**
 * What the carts leave behind: the village burns, the road is black with demons, and the Highlanders are the last line
 * there is. Then something with black wings comes down for the man who commands them. Nothing is hidden.
 */
export function* lastStand(s: Story, line: Actor[], fergus: Actor, cart: () => Point, unseen: () => void): Script {
  const { world: w, screen } = s;
  const { rng } = w;
  const top = W.top;
  const north = W.north;
  const south = top + 2.4;
  const mine: Actor[] = [];
  let over = false;
  const extra = (kind: string, x: number, y: number): Actor => {
    const a = w.join(kind, '', 'folk', x, y, 40);
    a.brain = null;
    a.ghost = true;
    a.hunted = false;
    mine.push(a);
    return a;
  };
  const many = { low: 0.4, medium: 0.7, high: 1 }[settings.quality];

  // ---- The carts pull away, and the camera rises behind them
  screen.film(true);
  w.scene = true;
  screen.music('last_stand');
  w.drops = [];
  // Room for what is going to happen beside him
  for (const a of line) {
    a.angle = NORTH;
    const dx = a.x - fergus.x;
    if (Math.abs(dx) < 3.4) s.meanwhile(s.lead(a, [{ x: fergus.x + (dx < 0 ? -3.6 : 7), y: a.y }], 2));
  }
  fergus.brain = null;
  fergus.angle = NORTH;
  yield* s.wait(1.5, () => s.look(cart()));
  screen.zoom(L.high, L.rise);
  // One house after the other, from the road inward
  s.meanwhile((function* (): Script {
    for (const [i, id] of ['v5', 'v1', 'v4', 'v0', 'v7', 'v3', 'v2', 'v6'].entries()) {
      yield* s.wait(i ? L.rise / 7 : 0.6);
      screen.wreck(id, 1);
      s.shake(2.4);
    }
  })());
  // Those on foot fill the road and the snow beside it
  s.meanwhile((function* (): Script {
    while (!over) {
      yield* s.wait(0.13 / many);
      if (over || mine.filter((a) => !a.gone && !a.high).length > 70 * many) continue;
      const x = rng.chance(0.4) ? 26 + rng.range(-3, 2.4) : rng.range(9, 51);
      const a = extra(rng.pick(['imp', 'hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'burning_legion', 'hell_thrall']), x, rng.range(-1, 2));
      // Nobody stands right behind the one man everybody should look at
      const goal = north - (Math.abs(x - fergus.x) < 4.5 ? rng.range(4.4, 7) : rng.range(0.6, 3.6));
      s.meanwhile((function* (): Script {
        while (!over && !a.gone && a.y < goal) {
          a.wy = 3.4;
          a.wx = (rng.next() - 0.5) * 1.2;
          a.angle = SOUTH;
          a.play('walk', 1.2);
          yield;
        }
        a.wx = a.wy = 0;
        a.play('idle', 1.6);
      })());
    }
  })());
  // And those with wings come over the burning roofs
  s.meanwhile((function* (): Script {
    while (!over) {
      yield* s.wait(0.42 / many);
      if (over) return;
      const from = { x: rng.range(-4, 64), y: rng.range(-8, 1) };
      const to = { x: rng.range(6, 54), y: rng.range(14, 21) };
      const a = extra('winged_fiend', from.x, from.y);
      a.high = true;
      const high = rng.range(4.5, 9);
      const long = rng.range(3.4, 5.4);
      s.meanwhile((function* (): Script {
        for (let k = 0; k < 1 && !over; k += TICK / long) {
          hang(a, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + Math.sin(k * 9 + a.id) * 0.6, high + Math.sin(k * 7 + a.id) * 0.8 - k * 2);
          a.angle = Math.atan2(to.y - from.y, to.x - from.x);
          a.play('walk', 1.1);
          yield;
        }
        a.gone = true;
      })());
    }
  })());
  // Arrows and swords along the wall
  s.meanwhile((function* (): Script {
    while (!over) {
      yield* s.wait(0.2);
      const a = rng.pick(line);
      if (a.alive && a.team === 'folk') a.play('attack', 1, true);
      if (rng.chance(0.3)) w.emit({ type: 'blast', x: rng.range(10, 50), y: rng.range(6, 19), r: rng.range(1, 1.8), big: rng.chance(0.25) });
    }
  })());
  const start = cart();
  yield* s.wait(L.rise, (left) => {
    const k = 1 - left / L.rise;
    const e = k * k * (3 - 2 * k);
    const c = cart();
    s.look({ x: c.x + (28 - c.x) * e, y: c.y + (19 - c.y) * e });
  });
  void start;
  yield* s.wait(L.see);

  // ---- One man, and one sentence
  screen.zoom(L.close, 2.2);
  s.look({ x: fergus.x, y: top - 1.3 });
  yield* s.wait(2.3);
  fergus.angle = SOUTH;
  fergus.play('cheer', 0.8, true);
  fergus.say(L.cry, 4.6);
  s.shake(1.5);
  yield* s.wait(1.4);
  for (const a of line) if (a.alive) a.play('attack', 0.9, true);
  yield* s.wait(2.6);
  fergus.angle = NORTH;
  fergus.play('idle', 0.8);
  yield* s.wait(0.9);

  // ---- Black wings
  const angel = extra('fallen_angel', fergus.x + 8, top - 16);
  angel.high = true;
  angel.r = 0.75;
  hang(angel, fergus.x + 8.5, top - 13, 11);
  angel.angle = Math.PI;
  angel.play('idle');
  screen.zoom(1, 0.9);
  s.look({ x: fergus.x + 3, y: top - 4 });
  yield* s.wait(1.3, () => {
    hang(angel, angel.riding!.u - 0.012, -angel.riding!.v + 0.03, angel.riding!.high - 0.012);
  });
  angel.play('dive');
  screen.zoom(L.close, L.dive);
  const from = { x: angel.riding!.u, y: -angel.riding!.v, z: angel.riding!.high };
  const to = { x: fergus.x + 1.25, y: top + 0.05, z: 0.1 };
  fergus.angle = 0;
  yield* s.wait(L.dive, (left) => {
    const k = 1 - left / L.dive;
    const e = k * k;
    hang(angel, from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, from.z + (to.z - from.z) * e);
    s.look({ x: fergus.x + 0.8 * (1 - k), y: top - 1 + k * 0.8 });
  });
  hang(angel, to.x, to.y, 0);
  angel.angle = Math.PI;
  angel.play('strike', 1.25, true);
  yield* s.wait(0.17);

  // ---- The blow. Everything goes quiet with it.
  screen.music('cut');
  s.shake(6);
  const spot = { x: fergus.x, y: fergus.y };
  fergus.gone = true;
  const body = extra('fergus_headless', spot.x, spot.y);
  body.angle = SOUTH;
  body.play('hurt', 0.5, true);
  const lies = { x: spot.x - 1.5, y: spot.y + 0.55 };
  w.emit({ type: 'swing', actor: angel, angle: Math.PI, dir: -1, reach: 2.2, heavy: true });
  w.emit({ type: 'spurt', x: spot.x, y: spot.y, z: 1.75, angle: Math.PI, power: 1.6 });
  w.emit({ type: 'toss', x: spot.x, y: spot.y, z: 1.75, tx: lies.x, ty: lies.y, tz: 0.12, time: 0.85, what: 'fergus_head' });
  yield* s.wait(0.2);
  w.emit({ type: 'spurt', x: spot.x, y: spot.y, z: 1.7, angle: -1.2, power: 1.2 });
  yield* s.wait(0.65);
  const head = extra('fergus_head', lies.x, lies.y);
  head.play('idle', 0.0001, true);
  w.emit({ type: 'spurt', x: lies.x, y: lies.y, z: 0.1, angle: Math.PI, power: 0.5 });
  angel.play('stand');
  for (let i = 0; i < 3; i++) {
    w.emit({ type: 'spurt', x: spot.x, y: spot.y, z: 1.6, angle: rng.range(-3, 3), power: 0.9 - i * 0.2 });
    yield* s.wait(0.3);
  }
  // Those beside him have seen it. Nobody moves.
  for (const a of line) if (a.alive) {
    a.angle = Math.atan2(spot.y - a.y, spot.x - a.x);
    a.play('idle', 0.3);
  }
  body.play('death', 0.8, true);
  yield* s.wait(1.5);
  w.emit({ type: 'spurt', x: spot.x, y: spot.y + 0.3, z: 0.3, angle: SOUTH, power: 0.6 });

  // ---- It takes what it came for
  const step = { x: lies.x + 0.75, y: lies.y - 0.1 };
  yield* s.wait(1, (left) => hang(angel, to.x + (step.x - to.x) * (1 - left), to.y + (step.y - to.y) * (1 - left), 0));
  angel.angle = SOUTH;
  angel.play('stoop', 0.9, true);
  yield* s.wait(0.62);
  head.gone = true;
  yield* s.wait(0.55);
  angel.play('raise');
  s.look({ x: step.x, y: top - 1 });
  // Nobody looks at the road now
  unseen();
  yield* s.wait(L.raise);

  // ---- That was the signal
  screen.music('horde');
  s.shake(9);
  screen.roar();
  yield* s.wait(0.35);
  screen.zoom(L.flood, 2.4);
  s.look({ x: 28, y: top + 1 });
  const crest = Math.round(L.horde * many);
  let sent = 0;
  s.meanwhile((function* (): Script {
    for (; sent < crest && !over; sent++) {
      yield* s.wait(L.flow / crest);
      s.meanwhile(climb(sent));
    }
  })());
  function* climb(i: number): Script {
    // They come over the edge everywhere at once, and nothing on this wall slows them down
    const x = i % 3 ? rng.range(9, 51) : 28 + rng.range(-9, 9);
    const a = extra(rng.pick(['imp', 'hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'burning_legion', 'imp']), x, north - 1);
    a.angle = SOUTH;
    a.play('walk', 1.7);
    const drift = rng.range(-1.5, 1.5);
    for (let k = 0; k < 1 && !over; k += TICK / 0.55) {
      hang(a, x, north - 1 + 1.6 * k, Math.sin(Math.min(1, k * 1.1) * Math.PI) * 1.1);
      yield;
    }
    for (let k = 0; k < 1 && !over; k += TICK / 0.75) {
      hang(a, x + drift * k, north + 0.6 + (south - north) * k, 0);
      const near = line.find((b) => b.alive && b.team === 'folk' && Math.hypot(b.x - a.x, b.y - a.y) < 0.9);
      if (near) {
        near.dead = 0;
        near.play('death', 1, true);
        w.emit({ type: 'spurt', x: near.x, y: near.y, z: 1, angle: SOUTH, power: 0.9 });
      }
      yield;
    }
    // Down on this side, and on after the carts
    for (let k = 0; k < 1 && !over; k += TICK / 0.6) {
      hang(a, x + drift, south + (W.front + 0.6 - south) * k, 0.4 + Math.sin(k * Math.PI) * 1.4 * (1 - k));
      a.play('roll', 1);
      yield;
    }
    for (let k = 0; !over && k < 9; k += TICK * 4.6) {
      hang(a, x + drift, W.front + 0.6 + k, 0);
      a.play('walk', 1.8);
      yield;
    }
    if (!over) a.gone = true;
  }
  yield* s.wait(L.flow + 0.6);

  // ---- Nobody comes back from there. Whoever stands on the wall goes down with it
  over = true;
  const falls = story.wall.flee;
  for (const a of line) a.gone = true;
  fergus.gone = true;
  for (const a of mine) {
    if (a.gone) continue;
    if (!a.riding || a.y < north || a.high) {
      if (a.high || a.y > north - 2) a.gone = true;
      continue;
    }
    if (a.y > W.front) {
      a.gone = true;
      continue;
    }
    s.meanwhile((function* (): Script {
      const [x, y] = [a.riding!.u, -a.riding!.v];
      yield* s.wait(falls.tremble + (Math.abs(x - W.gate) / 24) * falls.fall * 0.7);
      a.play('roll', 1);
      for (let k = 0; k < 1; k += TICK / 0.7) {
        hang(a, x, y + k * k * 5, 0);
        yield;
      }
      a.gone = true;
      w.emit({ type: 'dust', x, y: y + 5 });
    })());
  }
}
