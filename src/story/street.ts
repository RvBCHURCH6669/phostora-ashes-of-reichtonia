import { levels } from '../core/data';
import { TICK } from '../core/loop';
import { story } from '../core/storyData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import { Bystander, Runner } from '../entities/allies';
import { arm } from './party';
import { drop, siege, soldier, steady, stray, stream, threats } from './people';
import type { Script, Story } from './story';

/** Chapter 2: the run through burning Tripolis, from the jail to the gate of the docks. */
export function* street(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const later = s.place === 'plaza';
  h.unarmed = false;
  if (!s.flags.stirred) {
    h.powers.learned = 1;
    h.cap = 1;
  }
  if (later) h.put(61, 22);
  h.angle = 0;
  const d = s.call('decimus', 'decimus_armed', 'hero', h.x - 1, h.y + 0.8, 100);
  arm(d, h.level);
  if (!s.flags.stirred) d.hp = d.maxHp;

  // ---- Whoever is brought out of a house runs with the others
  let saved = Number(s.flags.rescued ?? 0);
  const tell = (): void => void (s.tally = saved ? [{ label: t('tally.saved'), n: saved, tone: 'good' }] : []);
  tell();
  s.freed = (people, at) => {
    saved += people.length;
    s.flags.rescued = saved;
    tell();
    people.forEach((m, i) => {
      const a = w.join(m.who, '', 'folk', at.x + i * 0.6 - 0.5, at.y + 0.5, 30, new Runner([{ x: at.x + 1, y: Math.min(25, Math.max(20, at.y + 3)) }, ...[62.5, 80, 98, 103.4].filter((x) => x > at.x + 2).map((x) => ({ x, y: 22.6 }))], m.hurt ? 2.2 : 4.2, [], undefined, null, m.hurt ? 'limp' : 'walk'));
      w.map.collide(a, a.r);
    });
  };

  // ---- Everybody who is here
  const road = (y: number): { x: number; y: number }[] => {
    const past = y < 22.4 ? 20.1 : 25.5;
    return [{ x: 24, y }, { x: 58, y: (y + past) / 2 }, { x: 62.5, y: past }, { x: 69.8, y: past }, { x: 80, y }, { x: 98, y: 22.9 }, { x: 103.4, y: 22.9 }];
  };
  let running = true;
  s.meanwhile(stream(s, road, [19.8, 24.8], () => running));
  const line = [
    soldier(s, 'z1', 'azure', 71.3, 14.9, -Math.PI / 2), soldier(s, 'z2', 'azure_woman', 72.8, 15.2, -Math.PI / 2), soldier(s, 'z3', 'azure', 74.3, 14.9, -Math.PI / 2),
    soldier(s, 'z4', 'azure', 75.3, 15.8, -Math.PI / 2), soldier(s, 'l1', 'legionary', 70.4, 16.2, -Math.PI / 2), soldier(s, 'captain', 'azure_captain', 73.3, 16.9, -Math.PI / 2, 2.4),
  ];
  const last = [soldier(s, 'g1', 'azure', 99.4, 20.9, Math.PI), soldier(s, 'g2', 'legionary', 99.6, 24.9, Math.PI), soldier(s, 'g3', 'azure_woman', 99.9, 23.9, Math.PI), soldier(s, 'falk', 'centurion', 98.9, 22, Math.PI)];
  s.meanwhile(siege(s, () => ({ x: w.rng.range(71.6, 74.6), y: 2.6 }), () => (h.x > 44 && h.x < 88 ? 5 : 0), ['imp', 'imp', 'imp', 'hell_thrall']));
  s.meanwhile((function* (): Script {
    while (true) {
      steady(line);
      steady(last);
      yield;
    }
  })());
  // Side streets
  for (const [x, y] of [[42, 34.6], [44.2, 36.4], [41.2, 31.8]] as const) stray(s, 'imp', { x, y }, [39.5, 29.5, 61, 39]);
  for (const [k, x, y] of [['imp', 50, 35.4], ['hell_thrall', 54, 36.4], ['imp', 57.4, 34.8]] as const) stray(s, k, { x, y }, [39.5, 29.5, 58.4, 39]);
  for (const [x, y] of [[82, 33], [81.2, 35.4], [83.8, 34.4], [82.6, 31]] as const) stray(s, 'imp', { x, y }, [79.5, 28.6, 85.5, 38]);
  const search = (x: number, y: number, coins: number, potions: number): void => {
    s.item(x, y, story.street.pickupReach, () => {
      h.coins += coins;
      h.potions += potions;
      if (coins) w.emit({ type: 'words', text: `+${coins}`, x: h.x, y: h.y, tone: 'gold' });
      if (potions) w.emit({ type: 'take', kind: 'potion', gear: null, worn: false, better: false, coins: 0 });
    });
  };
  search(56, 37.4, 35, 0);
  search(83.4, 36, 20, 1);
  if (!later) s.meanwhile(cornered(s));

  // Now and then something comes down from the roofs
  s.meanwhile((function* (): Script {
    let next = 5;
    while (true) {
      if (!w.scene && (next -= TICK) < 0) {
        next = w.rng.range(5, 9);
        const p = w.spotNear(h, 1.5, 5, 0.8);
        drop(w, p.x, p.y, false, 1.3);
      }
      yield;
    }
  })());

  if (!later) {
    // ---- Out of the jail
    screen.film(true);
    w.scene = true;
    s.look({ x: 34, y: 20 });
    yield* s.wait(0.7);
    screen.black(null);
    s.shake(4);
    yield* s.wait(2.2);
    s.shake(3);
    s.look({ x: 20, y: 19 });
    yield* s.wait(1.6);
    s.look(null);
    yield* s.wait(0.8);
    screen.film(false);
    w.scene = false;
    s.mark('start');
    screen.news(t('area.tripolis_street'), t('area.tripolis_street.line'));
    yield* s.talk('street');
    s.aim('goal.docks');
    screen.hint('house');
    s.meanwhile((function* (): Script {
      yield* s.wait(9);
      screen.hint(null);
    })());

    // ---- A roof comes down on the road
    yield* s.until(() => h.x > 32 && h.y > 14);
    d.say('The roof! Mind the ROOF!', 2.4);
    s.shake(6);
    for (const [x, y, stays] of [[38, 18.2, true], [40.2, 21, false], [41.2, 18.8, true], [37, 20.4, false], [43.8, 18, true], [42.6, 22.4, false]] as const) {
      drop(w, x, y, stays, 1.35);
      yield* s.wait(0.28);
    }
    yield* s.until(() => h.x > 59 && h.y > 14 && h.y < 32);

    // ---- The square: the Azure Guard holds the road
    s.quiet();
    screen.film(true);
    w.scene = true;
    s.look({ x: 73, y: 13.5 });
    yield* s.wait(1);
    s.get('captain').say('HOLD! Hold the line!', 2);
    yield* s.wait(2);
    screen.film(false);
    yield* s.talk('stand');
    s.look(null);
    w.scene = false;
    s.mark('plaza');
  } else {
    yield* s.wait(0.3);
    screen.black(null);
  }

  // ---- Stand with them
  if (!s.flags.stood) {
    s.aim('goal.stand');
    const come = (kind: string, x: number, y: number): void => {
      const a = w.spawn(kind, x, y);
      a.alert = true;
      w.emit({ type: 'stomp', x, y, r: 0.7 });
    };
    yield* s.wait(0.8);
    d.say('Behind us! They are coming round!', 2.2);
    for (const [x, y] of [[59.4, 32], [60.6, 33.6], [61.8, 32.4], [62.6, 34], [58.8, 30.4], [64.4, 33.4], [58.4, 28.6], [66, 32.8]] as const) come('imp', x, y);
    let patience = 9;
    yield* s.until(() => (patience -= TICK) < 0 || threats(w).length <= 3);
    if (!s.flags.stirred) yield* stirs(s);
    for (const [k, x, y] of [['hell_thrall', 59.4, 32.6], ['hell_thrall', 61.4, 33.4], ['hell_thrall', 64, 33], ['imp', 60.4, 31.4], ['imp', 62.6, 32.8], ['imp', 73, 27.6], ['imp', 74, 28.4], ['imp', 73.4, 30], ['hell_thrall', 74.4, 27]] as const) come(k, x, y);
    yield* s.wait(4);
    s.get('captain').say('Hound! HOUND over the wall!', 2.2);
    s.shake(4);
    come('hellhound', 69.4, 13);
    yield* s.until(() => threats(w).length === 0);
    s.flags.stood = true;
    s.aim('');
    yield* s.wait(1);
    yield* s.talk('stand_won');
    s.mark('plaza');
  }

  // ---- On to the docks
  s.aim('goal.docks');
  let fell = false;
  while (!(h.x > 95.6 && h.y > 18.5 && h.y < 27)) {
    if (!fell && h.x > 83) {
      fell = true;
      s.meanwhile((function* (): Script {
        s.shake(5);
        for (const [x, y, stays] of [[88, 20, false], [90.4, 19.2, true], [87, 23.4, false], [92, 24.6, true], [93.4, 20.6, false]] as const) {
          drop(w, x, y, stays, 1.3);
          yield* s.wait(0.32);
        }
      })());
    }
    yield;
  }
  running = false;
  w.warnings = [];
  yield* s.talk('gate');
  screen.go('tripolis_docks', 'start');
  yield* s.wait(99);
}

/** A mother and her child in a dead end, with three imps who take their time. */
function* cornered(s: Story): Script {
  const { world: w } = s;
  const h = w.hero;
  const alley = [25.6, 2.5, 31.4, 16.8] as const;
  const m = s.call('mother', 'citizen_b', 'folk', 28, 5.6, 40);
  const b = new Bystander({ x: 28, y: 5.6 }, Math.PI / 2);
  b.afraid = true;
  m.brain = b;
  const pack: Actor[] = [[26.9, 8.2], [29.3, 8], [28.2, 9.4]].map(([x, y]) => stray(s, 'imp', { x: x!, y: y! }, alley));
  let cry = 0;
  while (pack.some((a) => a.alive)) {
    cry -= TICK;
    if (cry < 0 && Math.hypot(h.x - 28, h.y - 12) < 17) {
      cry = 3.4;
      m.say(w.rng.pick(['Hilfe! Hilfe!', 'Somebody! Please!']), 2);
    }
    if (h.x > 52) {
      m.gone = true;
      return;
    }
    yield;
  }
  m.bark = null;
  yield* s.until(() => Math.hypot(h.x - m.x, h.y - m.y) < 3.4 || h.x > 52);
  if (h.x > 52) return void (m.gone = true);
  s.flags.saved = true;
  yield* s.talk('rescue');
  h.potions++;
  w.emit({ type: 'take', kind: 'potion', gear: null, worn: false, better: false, coins: 0 });
  m.brain = new Runner([{ x: 28, y: 12 }, { x: 29, y: 18 }, { x: 34, y: 23 }, { x: 58, y: 24 }], 4.6);
}

/** Level 2, and the second power of the class. */
function* stirs(s: Story): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  s.flags.stirred = true;
  w.scene = true;
  s.aim('');
  for (const a of w.actors) a.bark = null;
  for (const a of w.foes()) if (!a.shy) a.stunned = Math.max(a.stunned, 2.4);
  w.emit({ type: 'stomp', x: h.x, y: h.y, r: 3 });
  s.shake(4);
  screen.news(t('story.stirs'), h.job.abilities[1]!.name);
  yield* s.wait(1.5);
  h.powers.learned = 2;
  h.cap = 0;
  h.learn(w, Math.max(0, levels[1]! - h.xp));
  yield* s.wait(0.5);
  w.scene = false;
  s.aim('goal.stand');
  screen.hint('second');
  s.meanwhile((function* (): Script {
    let left = 14;
    yield* s.until(() => (left -= TICK) < 0 || h.powers.cool[1]! > 0);
    screen.hint(null);
  })());
}
