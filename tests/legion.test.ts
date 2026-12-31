import { describe, expect, it } from 'vitest';
import { World } from '../src/combat/world';
import { Pad, padFor, kindOf, bindPad } from '../src/core/gamepad';
import { keysFor } from '../src/core/input';
import { plainCharacter } from '../src/core/character';
import { gear, GEAR_SLOTS, placesFor } from '../src/core/data';
import { changeSettings } from '../src/core/settings';
import { Companion } from '../src/entities/allies';
import { arm } from '../src/story/party';
import { Hero } from '../src/entities/hero';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import type { Intent } from '../src/core/input';

const STAND: Intent = { move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set() };
const field = (job = 'fighter', seed = 1): World => new World(new GameMap(mapData('proving_ground')), seed, new Hero(plainCharacter(job)).put(23, 17));
const run = (w: World, seconds: number, each: () => void = () => undefined): void => {
  for (let i = 0; i < seconds * 60; i++) {
    w.tick(STAND, false);
    each();
    w.events.length = 0;
  }
};

describe('imps', () => {
  it('find the gaps in heavy armour', () => {
    const hurt = (kind: string): number => {
      const w = field('paladin');
      const a = w.spawn(kind, 24, 17);
      w.hero.armour = 0.5;
      return Array.from({ length: 40 }, () => w.strike(w.hero, { amount: 100, x: 24, y: 17, knock: 0, by: a }) || ((w.hero.hp = w.hero.maxHp), 0)).reduce((n, v) => ((w.hero.hp = w.hero.maxHp = 1e6), Math.max(n, v)), 0);
    };
    expect(hurt('imp')).toBeGreaterThan(hurt('hell_thrall') * 1.2);
  });
  it('pounce from a distance', () => {
    const w = field();
    const a = w.spawn('imp', 26, 17);
    a.alert = true;
    let far = 0;
    let was = a.x;
    run(w, 6, () => {
      far = Math.max(far, Math.abs(a.x - was));
      was = a.x;
    });
    // Faster in one step than any imp can walk
    expect(far * 60).toBeGreaterThan(10);
    expect(w.hero.hp).toBeLessThan(w.hero.maxHp);
  });
});

describe('the Burning Legion', () => {
  it('burns whoever stands beside a soldier, and stops blows with the shield', () => {
    const w = field();
    const a = w.spawn('burning_legion', 24.2, 17);
    a.angle = Math.PI;
    const front = w.strike(a, { amount: 40, x: 22, y: 17, knock: 0, by: w.hero });
    const back = w.strike(a, { amount: 40, x: 27, y: 17, knock: 0, by: w.hero });
    expect(front).toBeLessThan(back * 0.75);
    a.stunned = 0;
    let fire = 0;
    for (let i = 0; i < 120; i++) {
      w.tick(STAND, false);
      fire += w.events.filter((e) => e.type === 'hit' && e.target === w.hero && e.quiet).length;
      w.events.length = 0;
    }
    expect(fire).toBeGreaterThan(1);
  });
  it('sends fliers that warn, dive and stand on the ground for a while', () => {
    const w = field('wizard');
    w.god = true;
    const a = w.spawn('winged_fiend', 28, 17);
    a.alert = true;
    let warned = false;
    let high = 0;
    let low = 0;
    run(w, 12, () => {
      warned ||= w.warnings.some((x) => x.owner === a);
      if (a.high) high++;
      else if (a.z === 0) low++;
    });
    expect(warned).toBe(true);
    expect(high).toBeGreaterThan(60);
    expect(low).toBeGreaterThan(30);
  });
  it('has witches that throw fire and frighten, and wisdom helps', () => {
    const fear = (wis: number): number => {
      const w = field();
      w.hero.maxHp = w.hero.hp = 1e6;
      w.hero.scores = { ...w.hero.scores, wis };
      const a = w.spawn('infernal_hexer', 27, 17);
      a.alert = true;
      let longest = 0;
      run(w, 24, () => (longest = Math.max(longest, w.hero.on.get('feared')?.left ?? 0)));
      return longest;
    };
    expect(fear(8)).toBeGreaterThan(1.5);
    expect(fear(18)).toBeLessThan(fear(8));
  });
  it('has giants that show every blow before it lands', () => {
    const w = field();
    w.hero.maxHp = w.hero.hp = 1e6;
    const a = w.spawn('pit_brute', 27, 17);
    a.alert = true;
    let blows = 0;
    let warned = 0;
    for (let i = 0; i < 900; i++) {
      const before = w.warnings.length;
      w.tick(STAND, false);
      if (w.warnings.length > before) warned++;
      blows += w.events.filter((e) => e.type === 'hit' && e.target === w.hero && !e.quiet).length;
      w.events.length = 0;
    }
    expect(blows).toBeGreaterThan(1);
    expect(warned).toBeGreaterThanOrEqual(blows);
  });
});

describe('companion commands', () => {
  it('attack, hold and follow', () => {
    const w = field();
    const d = w.join('decimus_armed', 'Decimus', 'hero', 22, 17, 150);
    arm(d, 1);
    const foe = w.spawn('hell_thrall', 28, 17);
    w.hero.angle = 0;
    expect(w.giveCommand()).toBe(true);
    expect((d.brain as unknown as Companion).told).toEqual({ kind: 'attack', target: foe });
    run(w, 6);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    w.nextCommand();
    expect(w.command).toBe('hold');
    w.giveCommand();
    const at = { x: d.x, y: d.y };
    for (const f of w.foes()) f.gone = true;
    w.hero.put(16, 12);
    run(w, 3);
    expect(Math.hypot(d.x - at.x, d.y - at.y)).toBeLessThan(1);
    w.nextCommand();
    w.giveCommand();
    run(w, 4);
    expect(Math.hypot(d.x - w.hero.x, d.y - w.hero.y)).toBeLessThan(3.5);
  });
});

describe('gear', () => {
  it('has something for every place on the body', () => {
    for (const s of GEAR_SLOTS) expect([...gear.values()].some((g) => placesFor(g).includes(s)), s).toBe(true);
  });
  it('puts two rings on two hands, and never one ring on both', () => {
    const h = new Hero(plainCharacter('fighter'));
    h.wear('iron_oath', 'ring');
    h.wear('phoenix_ring', 'ring2');
    expect([h.worn.ring, h.worn.ring2]).toEqual(['iron_oath', 'phoenix_ring']);
    h.wear('iron_oath', 'ring2');
    expect([h.worn.ring, h.worn.ring2]).toEqual([undefined, 'iron_oath']);
  });
});

describe('controls', () => {
  it('have the character menu on C and the commands on Z and X', () => {
    expect([keysFor('sheet'), keysFor('commandCycle'), keysFor('commandUse'), keysFor('inventory'), keysFor('lock'), keysFor('interact'), keysFor('potion')]).toEqual([['KeyC'], ['KeyZ'], ['KeyX'], ['KeyI'], ['Tab'], ['KeyE'], ['KeyR']]);
  });
  it('know the makers of controllers', () => {
    expect(kindOf('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')).toBe('xbox');
    expect(kindOf('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)')).toBe('playstation');
    expect(kindOf('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')).toBe('switch');
    expect(kindOf('Some Bluetooth Phone Pad')).toBe('xbox');
  });
  it('ignore a trembling stick and answer as quickly as asked', () => {
    changeSettings({ padDead: 0.2, padSense: 1 });
    expect(Pad.stick(0.15, 0.1)).toEqual({ x: 0, y: 0 });
    expect(Pad.stick(1, 0).x).toBeCloseTo(1);
    const plain = Pad.stick(0.5, 0).x;
    changeSettings({ padSense: 2 });
    expect(Pad.stick(0.5, 0).x).toBeGreaterThan(plain);
    changeSettings({ padDead: 0.18, padSense: 1 });
  });
  it('swap two actions when one button is asked for twice', () => {
    bindPad('potion', 'b');
    expect([padFor('potion'), padFor('dodge')]).toEqual(['b', 'x']);
    changeSettings({ pad: {} });
  });
});
