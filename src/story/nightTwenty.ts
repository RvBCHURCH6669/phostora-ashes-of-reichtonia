import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander } from '../entities/allies';
import type { City } from '../world/city';
import { free } from './day';
import { party } from './party';
import { arrows, morning, onward, retreat, send, Siege, stand, wounded } from './siege';
import type { Script, Story } from './story';

const SOUTH = Math.PI / 2;
const N = D.night20;
const pt = (p: readonly number[]): Point => ({ x: p[0]!, y: p[1]! });

/** Day 20. There is leather in the pot, and somebody is selling meat. */
export function hunger(s: Story, _city: City, { decimus: d }: { decimus: Actor }): void {
  const { world: w, flags, screen } = s;
  const h = w.hero;
  // ---- Two soldiers, one loaf, and a child who watches
  const at = free(s, 116, 178);
  const a = stand(s, '', 'highlander_calm', at.x - 0.8, at.y, 0);
  const b = stand(s, '', 'highlander_calm_f', at.x + 0.8, at.y, Math.PI);
  const kid = stand(s, '', 'mid_wean', at.x + 0.2, at.y + 1.8, -SOUTH);
  let shout = 0;
  let over = false;
  s.meanwhile((function* (): Script {
    while (!over) {
      if ((shout -= TICK) < 0 && !w.scene) {
        shout = 4.6;
        const [who, line] = w.rng.pick([[a, 'You had yours yesterday!'], [b, 'I had HALF of mine yesterday!'], [a, 'Give it here!'], [b, 'I\'ll break your arm for it. I will.']] as const);
        who.say(line, 2.6);
        who.play('talk');
      }
      yield;
    }
  })());
  const quarrel = { x: at.x, y: at.y + 0.8, r: 2.2, label: 'use.talk', act: () => s.meanwhile((function* (): Script {
    w.uses = w.uses.filter((u) => u !== quarrel);
    over = true;
    yield* s.talk('day20_loaf');
    if (Number(flags.loaf ?? 0) === 1) h.hp = Math.max(1, h.hp - Math.round(h.maxHp * 0.12));
    for (const x of [a, b]) x.brain = new Bystander({ x: x.x, y: x.y }, SOUTH);
    kid.say(t(Number(flags.loaf ?? 0) === 1 ? 'day20.kid.fed' : 'day20.kid'), 3);
  })()) };
  w.uses.push(quarrel);

  // ---- The alley. Nobody shows anything here. Everybody understands it all the same
  const dark = free(s, N.alley[0]!, N.alley[1]!);
  const man = stand(s, '', 'butcher', dark.x, dark.y, -SOUTH);
  w.marks.push({ x: dark.x, y: dark.y, kind: 'village' });
  for (const dx of [-1.1, 1.2]) {
    const bodies = w.join('wounded', '', 'folk', dark.x + dx, dark.y - 1.1, 60);
    bodies.ghost = true;
    bodies.brain = null;
    bodies.play('death');
    bodies.clipT = 9;
  }
  const found = { x: dark.x, y: dark.y, r: 2.4, label: 'use.look', act: () => s.meanwhile((function* (): Script {
    w.uses = w.uses.filter((u) => u !== found);
    w.marks = w.marks.filter((m) => m.kind !== 'village');
    screen.film(true);
    w.scene = true;
    d.brain = null;
    s.look({ x: dark.x, y: dark.y });
    screen.zoom(0.8, 1.6);
    s.meanwhile(s.lead(d, [{ x: h.x - 1.1, y: h.y + 0.5 }], 3));
    yield* s.wait(1.4);
    man.angle = Math.atan2(h.y - man.y, h.x - man.x);
    yield* s.talk('day20_butcher');
    w.scene = true;
    if (Number(flags.butcher ?? 0) === 1) {
      // Hanged. Nobody has to watch it
      screen.black(t('day20.hanged'));
      yield* s.wait(3.6);
      man.gone = true;
      screen.black(null);
      yield* s.wait(0.8);
    } else flags.supplies = Number(flags.supplies ?? 0) + 3;
    yield* s.talk(Number(flags.butcher ?? 0) === 1 ? 'day20_hanged' : 'day20_spared');
    screen.zoom(1, 1.2);
    s.look(null);
    party(s, [[-1.3, 0.6], [1.3, 0.6]]);
    screen.film(false);
    w.scene = false;
  })()) };
  w.uses.push(found);
}

/** Night 20: tired people against the ones who fly and the ones who whisper. */
export function* nightTwenty(s: Story, _city: City): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  screen.sky(0.92);
  w.quietPlace = false;
  h.team = 'hero';
  h.put(120.6, 181);
  h.z = 0;
  h.angle = SOUTH;
  party(s, [[-1.6, 0.3], [1.7, 0.3]]);
  const hanged = Number(flags.butcher ?? 0) === 1;
  const g = new Siege(s, { ...N.watch, wear: N.watch.wear * (hanged ? N.order : 1), posts: N.posts.map(pt), face: SOUTH, reserve: { x: 120, y: 171 } }, Number(flags.supplies ?? 0));
  // They have not eaten
  const weaken = (): void => g.line.forEach((p) => p.a.maxHp > 130 && (p.a.maxHp = p.a.hp = Math.round(p.a.maxHp * N.weak)));
  weaken();
  const aila = s.call('aila', 'captain_aila', 'folk', 116.6, 179.6, 400);
  aila.angle = SOUTH;
  s.mark('night20');
  screen.film(true);
  w.scene = true;
  s.look({ x: 120, y: 184 });
  yield* s.wait(0.5);
  screen.black(null);
  screen.news(t('siege.night', { n: 20 }), t('night20.line'));
  yield* s.wait(3);
  yield* s.talk('night20_start');
  screen.music('pass');
  s.look(null);
  screen.film(false);
  w.scene = false;
  flags.supplies = 0;
  s.aim('goal.night20');
  s.meanwhile(g.run());
  s.meanwhile(arrows(s, g, { x: 109, y: 178 }, { x: 130, y: 182 }, 14));
  s.meanwhile(wounded(s, g, [{ x: 128, y: 184.6 }, { x: 112, y: 184.4 }, { x: 121, y: 186 }], { x: 120, y: 172.6 }, 26));
  const door = [{ x: 119, y: 189 }, { x: 121, y: 189 }];
  const roofs = N.roofs.map(pt);
  for (const [i, x] of N.waves.entries()) {
    yield* s.wait(x.wait);
    aila.say(x.say, 2.8);
    if (i === 0) {
      s.shake(7);
      for (const p of door) w.emit({ type: 'blast', x: p.x, y: p.y, r: 1.8, big: true });
    }
    const all: Actor[] = [];
    s.meanwhile(send(s, door, x.gate, 0.6, (a) => all.push(a)));
    if (Object.keys(x.air).length) s.meanwhile(send(s, roofs, x.air, 1.1, (a, p) => {
      all.push(a);
      w.emit({ type: 'burst', x: p.x, y: p.y, r: 1.2 });
    }));
    yield* s.wait(7);
    let left = N.patience;
    yield* s.until(() => {
      weaken();
      return all.filter((a) => a.alive).length <= 2 || (left -= TICK) < 0 || g.spent;
    });
    if (g.spent) break;
  }
  yield* s.wait(0.8);
  yield* retreat(s, g, { way: [{ x: 120, y: 176 }, { x: 120, y: 168 }, { x: 120, y: 160 }], gate: { x: 120, y: 173.4 }, through: { x: 120, y: 164 }, from: door, spawn: N.cover, say: [aila, 'They\'re through! To the river! TO THE RIVER!'] });
  yield* morning(s, g, 'night20.over', N.coins);
  yield* onward(s, 'night35', 35);
}
