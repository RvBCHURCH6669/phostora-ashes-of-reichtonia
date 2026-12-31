import { describe, expect, it } from 'vitest';
import attacks from '../data/attacks.json';
import { World } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import { classes } from '../src/core/data';
import { ATTACKS, keysFor, type Action, type Intent } from '../src/core/input';
import { PAD_DEFAULTS } from '../src/core/gamepad';
import { Hero } from '../src/entities/hero';
import { SPECIALS } from '../src/entities/specials';
import type { Actor } from '../src/entities/actor';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';

const idle: Intent = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, block: false, pressed: new Set() };
const press = (...a: Action[]): Intent => ({ ...idle, pressed: new Set(a) });

function stage(job: string, level = 6, place = 'proving_ground') {
  const c = plainCharacter(job);
  c.job = job;
  if (job === 'sorcerer') c.path = 'storm';
  const h = new Hero(c).put(23, 17);
  h.setLevel(level);
  const w = new World(new GameMap(mapData(place)), 3, h);
  if (w.pet) w.actors.splice(w.actors.indexOf(w.pet), 1);
  let blows = 0;
  let powers = 0;
  const run = (seconds: number, i: Intent = idle, sticks = false): void => {
    for (let n = Math.max(1, Math.round(seconds * 60)); n > 0; n--) {
      w.tick(i, sticks);
      for (const e of w.events) {
        if ((e.type === 'swing' && e.actor === h) || e.type === 'shoot' || e.type === 'arc') blows++;
        if (e.type === 'power') powers++;
      }
      w.events.length = 0;
      i = { ...i, pressed: new Set() };
    }
  };
  const foe = (x = 24.3, y = 17, id = 'hell_thrall'): Actor => {
    const a = w.spawn(id, x, y);
    a.brain = null;
    a.hp = a.maxHp = 9000;
    a.alert = true;
    Object.assign(a, { weight: 1e6 });
    return a;
  };
  return { w, h, run, foe, blows: () => blows, powers: () => powers };
}

describe('one press is one blow', () => {
  for (const job of classes.keys()) it(`${job}: nothing strikes by itself, whatever is aimed at or held`, () => {
    const s = stage(job);
    s.foe();
    s.run(3, { ...idle, held: true });
    s.run(3, { ...idle, held: true, move: { x: 0.2, y: 0 } }, true);
    expect(s.blows()).toBe(0);
  });
  it('strikes once for the light and once for the heavy button', () => {
    for (const job of ['fighter', 'ranger', 'wizard']) {
      const s = stage(job);
      s.foe();
      s.run(1.5, press('attack1'));
      expect([job, s.blows()]).toEqual([job, 1]);
      s.run(1.5, press('attack2'));
      expect([job, s.blows()]).toEqual([job, 2]);
    }
  });
  it('makes the heavy blow wait: it is slower, harder, and needs a pause', () => {
    const a = stage('fighter');
    const f = a.foe();
    a.run(1, press('attack1'));
    const light = 9000 - f.hp;
    const b = stage('fighter');
    const g = b.foe();
    b.run(0.1, press('attack2'));
    expect(g.hp).toBe(9000);
    b.run(0.6);
    expect(9000 - g.hp).toBeGreaterThan(light * 1.6);
    const now = g.hp;
    b.run(0.8, press('attack2'));
    expect(g.hp).toBe(now);
    expect(b.h.powers.denied[3]).toBe(1);
  });
  it('remembers a press that comes a moment too early', () => {
    const s = stage('fighter');
    s.foe();
    s.run(0.25, press('attack1'));
    s.run(0.6, press('attack1'));
    expect(s.blows()).toBe(2);
  });
  it('does nothing where nobody fights', () => {
    const s = stage('fighter', 6, 'athanor');
    s.h.put(84, 84);
    for (const a of ATTACKS) s.run(0.5, press(a));
    expect(s.blows() + s.powers()).toBe(0);
  });
});

describe('the special of a class', () => {
  it('has one for each of the nine, with a name, a text and a pause', () => {
    for (const job of classes.keys()) {
      const sp = attacks.specials[job as 'bard'];
      expect(sp.text.length, job).toBeGreaterThan(20);
      expect(sp.cooldown, job).toBeGreaterThan(10);
      expect(SPECIALS[sp.id], job).toBeTruthy();
    }
  });
  for (const job of classes.keys()) it(`${job}: hurts what is near, once, and only from level ${attacks.special} on`, () => {
    const young = stage(job, attacks.special - 1);
    const q = young.foe();
    young.run(3, press('attack5'));
    expect(q.hp).toBe(9000);
    const s = stage(job, 6);
    const near = s.foe(25.4, 17);
    s.run(3.4, press('attack5'));
    expect(9000 - near.hp, job).toBeGreaterThan(s.h.power * 1.2);
    expect(s.h.powers.cool[2], job).toBeGreaterThan(5);
    // A second press changes nothing but the button
    const before = s.powers();
    s.run(0.2, press('attack5'));
    expect(s.powers()).toBe(before);
    expect(s.h.alive && s.h.z).toBe(0);
  });
});

describe('locking on', () => {
  it('keeps one enemy in sight, and goes on to the next when it falls', () => {
    const s = stage('fighter');
    const a = s.foe(26, 17);
    const b = s.foe(27, 19);
    s.run(0.1, press('lock'));
    expect(s.h.lock).toBe(a);
    // Walking away does not turn the eyes
    s.run(0.5, { ...idle, aim: null, move: { x: -1, y: 0 } }, true);
    expect(Math.cos(s.h.angle)).toBeGreaterThan(0.9);
    s.w.kill(a);
    s.run(0.1);
    expect(s.h.lock).toBe(b);
    s.run(0.1, press('lock'));
    expect(s.h.lock).toBe(null);
  });
  it('turns a blow toward whoever is meant when there is only a stick', () => {
    const s = stage('fighter');
    const f = s.foe(23.6, 18.1);
    s.run(0.4, { ...press('attack1'), aim: null, move: { x: 1, y: 0.1 } }, true);
    expect(f.hp).toBeLessThan(9000);
  });
});

describe('the standard layout', () => {
  it('is the one of the big role-playing games', () => {
    expect(ATTACKS.map((a) => keysFor(a)[0])).toEqual(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);
    expect(Object.fromEntries((['dodge', 'interact', 'potion', 'sheet', 'inventory', 'map', 'journal', 'talents', 'lock', 'commandCycle', 'commandUse', 'pause'] as const).map((a) => [a, keysFor(a)[0]]))).toEqual({ dodge: 'Space', interact: 'KeyE', potion: 'KeyR', sheet: 'KeyC', inventory: 'KeyI', map: 'KeyM', journal: 'KeyJ', talents: 'KeyT', lock: 'Tab', commandCycle: 'KeyZ', commandUse: 'KeyX', pause: 'Escape' });
    expect(PAD_DEFAULTS).toMatchObject({ attack1: 'rb', attack2: 'rt', attack3: 'lb', attack4: 'lt', attack5: 'y', dodge: 'b', potion: 'x', interact: 'a', lock: 'rs', pause: 'start', map: 'back' });
  });
});
