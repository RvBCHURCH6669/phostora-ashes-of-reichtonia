import { describe, expect, it } from 'vitest';
import { afflict, paceOf } from '../src/combat/status';
import { World, type WorldEvent } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import { abilities as A, classes, spells } from '../src/core/data';
import type { Action, Intent } from '../src/core/input';
import { t } from '../src/core/strings';
import type { Actor } from '../src/entities/actor';
import { Hero } from '../src/entities/hero';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';

const still: Intent = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, block: false, pressed: new Set() };
const press = (...a: Action[]): Intent => ({ ...still, pressed: new Set(a) });
/** A thumb that never stops. */
const hit: Intent = { ...still, pressed: new Set(['attack1']) };
const go = (x: number, y = 0): Intent => ({ ...still, move: { x, y } });

interface Stage { w: World; h: Hero; log: WorldEvent[]; run: (seconds: number, i?: Intent) => void; foe: (id?: string, x?: number, y?: number) => Actor }
function stage(job: string, people = 'reichtonian', path = '', place = 'proving_ground'): Stage {
  const c = plainCharacter(job, people);
  if (path) c.path = path;
  c.job = job; // Tests may break the paladin rule
  const map = new GameMap(mapData(place));
  const h = new Hero(c).put(23, 17);
  const w = new World(map, 7, h);
  if (w.pet) w.pet.put(22, 17);
  const log: WorldEvent[] = [];
  const run = (seconds: number, i: Intent = still): void => {
    for (let n = Math.round(seconds * 60); n > 0; n--) {
      w.tick(i, false);
      log.push(...w.events);
      w.events.length = 0;
      if (i.pressed.size && i !== hit) i = { ...i, pressed: new Set() };
    }
  };
  /** A dummy that stands still and cannot die by accident. */
  const foe = (id = 'hell_thrall', x = 24.2, y = 17): Actor => {
    const a = w.spawn(id, x, y);
    a.brain = null;
    a.hp = a.maxHp = 5000;
    a.armour = 0;
    a.alert = true;
    Object.assign(a, { weight: 1e6 }); // Nailed to the floor
    return a;
  };
  return { w, h, log, run, foe };
}
const lost = (a: Actor): number => a.maxHp - a.hp;

describe('fighter', () => {
  it('Second Wind fills the health over two seconds, then rests three minutes', () => {
    const { h, run } = stage('fighter');
    h.hp = 10;
    run(1, press('attack3'));
    expect(h.hp).toBeGreaterThan(h.maxHp * 0.4);
    expect(h.hp).toBeLessThan(h.maxHp * 0.7);
    run(1.2);
    expect(h.hp).toBe(h.maxHp);
    expect(h.powers.cool[0]).toBeGreaterThan(175);
  });
  it('Action Surge swings faster and costs no stamina', () => {
    const plain = stage('fighter');
    const a = plain.foe();
    plain.run(4, hit);
    const wild = stage('fighter');
    const b = wild.foe();
    wild.run(1 / 60, press('attack4'));
    wild.run(4, hit);
    expect(lost(b) / lost(a)).toBeGreaterThan(1.5);
    const before = wild.h.stamina;
    wild.run(0.1, press('dodge'));
    expect(wild.h.stamina).toBeGreaterThanOrEqual(before);
  });
});

describe('barbarian', () => {
  it('Rage hits harder, takes less, and refuses potions', () => {
    const s = stage('barbarian');
    s.run(0.2, press('attack3'));
    expect(s.h.powers.damage(s.w, {})).toBeCloseTo(A.rage.damage);
    expect(s.h.powers.taken(s.w, 'blow')).toBeCloseTo(A.rage.taken);
    s.h.hp = 20;
    s.run(0.1, press('potion'));
    expect(s.h.potions).toBe(3);
    s.run(20);
    expect(s.h.powers.on('rage')).toBe(false);
  });
  it('Reckless Attack reaches behind, and hurts both ways', () => {
    const s = stage('barbarian');
    const back = s.foe('hell_thrall', 21.8, 17);
    s.run(0.4, hit);
    expect(lost(back)).toBe(0);
    s.run(1, { ...hit, pressed: new Set<Action>(['attack4']) });
    expect(lost(back)).toBeGreaterThan(20);
    expect(s.h.powers.taken(s.w, 'blow')).toBeGreaterThan(1.3);
  });
});

describe('paladin', () => {
  it('Lay on Hands heals from a pool that a fire refills', () => {
    const s = stage('paladin');
    for (let i = 0; i < 5; i++) {
      s.h.hp = 1;
      s.run(2.1, press('attack3'));
    }
    expect(s.h.powers.pool).toBeLessThan(0.01);
    expect(s.log.some((e) => e.type === 'note' && e.key === 'note.poolEmpty')).toBe(true);
    s.h.put(26, 26.6);
    s.run(1.6);
    expect(s.w.canRest).toBe(true);
    s.run(0.1, press('interact'));
    expect([s.h.powers.pool, s.h.hp]).toEqual([1, s.h.maxHp]);
  });
  it('Holy Smite needs a charge, bursts, and burns demons', () => {
    const s = stage('paladin');
    const a = s.foe();
    const b = s.foe('hell_thrall', 24.4, 18.6);
    s.run(0.1, press('attack4'));
    expect(s.h.powers.on('holy_smite')).toBe(false);
    for (let i = 0; i < 40 && !s.h.powers.charges; i++) s.run(0.2, hit);
    expect(s.h.powers.charges).toBe(1);
    s.run(1);
    const [x, y] = [lost(a), lost(b)];
    s.run(0.6, press('attack4'));
    s.run(0.25, hit);
    expect(lost(a) - x).toBeGreaterThan(55);
    expect(lost(b) - y).toBeGreaterThan(25);
    expect(s.h.powers.on('holy_smite')).toBe(false);
  });
});

describe('rogue', () => {
  it('Cutthroat is one sure critical hit straight through armour', () => {
    const s = stage('rogue');
    const a = s.foe();
    a.armour = 0.7;
    s.run(0.1, press('attack3'));
    s.run(0.2, hit);
    const first = s.log.filter((e) => e.type === 'hit' && !e.quiet);
    expect(first[0]).toMatchObject({ crit: true });
    expect(first[0]!.type === 'hit' && first[0]!.amount).toBeGreaterThan(s.h.power * 2.5);
    expect(a.on.has('bleeding')).toBe(true);
    expect(s.h.powers.on('cutthroat')).toBe(false);
  });
  it('Vanish hides from everyone, ends with a blow, and that blow surprises', () => {
    const s = stage('rogue');
    const a = s.w.spawn('hell_thrall', 25, 17);
    a.hp = a.maxHp = 5000;
    a.alert = true;
    s.run(0.3, press('attack4'));
    expect([s.h.hidden, a.alert]).toEqual([true, false]);
    const hp = s.h.hp;
    s.run(2.5);
    expect(s.h.hp).toBe(hp);
    expect(a.alert).toBe(false);
    a.put(24.2, 17);
    a.brain = null;
    s.run(0.12, hit);
    expect(s.h.hidden).toBe(false);
    const blow = s.log.find((e) => e.type === 'hit' && e.target === a);
    expect(blow?.type === 'hit' && blow.amount).toBeGreaterThan(s.h.power * 1.4);
  });
  it('Vanish does not last', () => {
    const s = stage('rogue');
    s.run(5.3, press('attack4'));
    expect(s.h.hidden).toBe(false);
  });
});

describe('ranger', () => {
  it('the wolf fights by itself, leaps when told, and gets up again', () => {
    const s = stage('ranger', 'brandari', 'wolf');
    const a = s.foe('hell_thrall', 26, 17);
    s.run(3);
    expect(lost(a)).toBeGreaterThan(20);
    const far = s.foe('hell_thrall', 29, 17);
    s.run(1, press('attack3'));
    void far;
    expect(Math.max(a.stunned, far.stunned)).toBeGreaterThan(0);
    expect(s.h.powers.cool[0]).toBeGreaterThan(10);
    s.w.strike(s.w.pet!, { amount: 9999, x: 0, y: 0, knock: 0, by: null });
    expect(s.w.pet!.alive).toBe(false);
    s.w.kill(a);
    s.w.kill(far);
    s.run(12);
    expect(s.w.pet!.alive).toBe(true);
  });
  it('the hawk cannot be touched and claws at eyes', () => {
    const s = stage('ranger', 'brandari', 'hawk');
    const a = s.foe('hell_thrall', 27, 17);
    s.w.strike(s.w.pet!, { amount: 9999, x: 0, y: 0, knock: 0, by: null });
    expect(s.w.pet!.alive).toBe(true);
    s.run(2, press('attack3'));
    expect(lost(a)).toBeGreaterThan(15);
    expect(a.on.get('weakened')?.count).toBe(A.animal_companion.hawk.hits);
  });
  it('Wildsight lasts twenty seconds', () => {
    const s = stage('ranger');
    s.run(19, press('attack4'));
    expect(s.h.powers.on('wildsight')).toBe(true);
    s.run(1.5);
    expect(s.h.powers.on('wildsight')).toBe(false);
  });
});

describe('wizard', () => {
  it('casts every spell in the book, and each does what it says', () => {
    const say: Record<string, (s: Stage, a: Actor, b: Actor) => void> = {
      fire: (_, a) => expect(a.on.has('burning')).toBe(true),
      bolt: (_, a) => expect(lost(a)).toBeGreaterThan(20),
      frost: (_, a, b) => expect([paceOf(a), paceOf(b)]).toEqual([0.6, 0.6]),
      lightning: (_, a, b) => expect(Math.min(lost(a), lost(b))).toBeGreaterThan(5),
      roots: (_, a) => expect(paceOf(a)).toBe(0),
      venom: (_, a) => expect(a.on.has('poisoned')).toBe(true),
    };
    for (const id of [...spells.values()].filter((x) => x.book && x.id !== 'ward').map((x) => x.id)) {
      const s = stage('wizard');
      s.h.powers.learn(id);
      s.h.powers.choose(s.w, 0, id);
      expect(s.h.powers.spell).toBe(id);
      const a = s.foe('hell_thrall', 26, 17);
      const b = s.foe('hell_thrall', 27.4, 17);
      s.run(1.2, hit);
      expect([id, lost(a) > 0]).toEqual([id, true]);
      say[id]!(s, a, b);
    }
  });
  it('the ward soaks up blows', () => {
    const s = stage('wizard');
    s.h.powers.choose(s.w, 0, 'ward');
    const hp = s.h.hp;
    s.w.strike(s.h, { amount: 15, x: 20, y: 17, knock: 0, by: null });
    expect(s.h.hp).toBe(hp);
    expect(s.h.shell).toBeGreaterThan(0);
    expect(s.h.powers.spell).toBe('fire');
  });
  it('Arcane Recovery works once until the next rest', () => {
    const s = stage('wizard');
    s.h.mana = 0;
    s.run(0.1, press('attack4'));
    expect(s.h.mana).toBeGreaterThan(s.h.maxMana * 0.55);
    s.h.mana = 0;
    s.run(0.1, press('attack4'));
    expect(s.h.mana).toBeLessThan(2);
  });
  it('learns from scrolls, and only wizards can', () => {
    expect(stage('wizard').h.powers.learn('lightning')).toBe(true);
    expect(stage('fighter').h.powers.learn('lightning')).toBe(false);
    expect(stage('wizard').h.powers.learn('ember')).toBe(false);
  });
});

describe('sorcerer', () => {
  it('bends spells: bigger, faster, twinned', () => {
    const count = (id: string): { hits: number; first: number; casts: number; other: number } => {
      const s = stage('sorcerer', 'lowell', 'divine');
      const a = s.foe('hell_thrall', 27, 17);
      const b = s.foe('hell_thrall', 23, 22);
      if (id) s.h.powers.choose(s.w, 0, id);
      s.run(1.5, hit);
      return { hits: lost(a), first: lost(a), casts: s.log.filter((e) => e.type === 'shoot').length, other: lost(b) };
    };
    const plain = count('');
    expect(count('faster').casts).toBeGreaterThan(plain.casts * 1.7);
    expect(count('twinned').other).toBeGreaterThan(20);
    expect(plain.other).toBe(0);
    expect(count('bigger').hits).toBeGreaterThan(plain.hits * 1.1);
  });
  it('Innate Sorcery hits harder and brings things back sooner', () => {
    const s = stage('sorcerer', 'reichtonian', 'storm');
    s.run(0.1, press('attack4'));
    expect(s.h.powers.damage(s.w, { spell: spells.get('storm')! })).toBeCloseTo(A.innate_sorcery.damage);
    expect(s.h.powers.recharge).toBeCloseTo(1.5);
  });
  it('every bloodline throws its own bolt', () => {
    for (const [path, line] of Object.entries(A.bloodlines)) {
      const s = stage('sorcerer', 'reichtonian', path);
      const a = s.foe('hell_thrall', 26, 17);
      const b = s.foe('hell_thrall', 27.8, 19);
      s.h.hp = 40;
      s.run(1.4, hit);
      expect([path, s.h.powers.spell, lost(a) > 0]).toEqual([path, line.spell, true]);
      if (path === 'storm') expect(lost(b)).toBeGreaterThan(0);
      if (path === 'shadow' || path === 'divine') expect(s.h.hp).toBeGreaterThan(40);
      if (path === 'draconic') expect(a.on.has('burning')).toBe(true);
    }
  });
});

describe('cleric', () => {
  it('Channel Divinity burns demons and makes them run', () => {
    const s = stage('cleric');
    const a = s.w.spawn('hell_thrall', 26, 17);
    a.hp = a.maxHp = 500;
    a.alert = true;
    s.run(1.5, press('attack3'));
    expect(lost(a)).toBeGreaterThan(25);
    expect(a.x).toBeGreaterThan(27.5);
  });
  it('Healing Word goes to whoever needs it most', () => {
    const s = stage('cleric');
    const friend = s.w.spawn('imp', 27, 17);
    Object.assign(friend, { team: 'hero', brain: null, hp: 5 });
    s.run(0.1, press('attack4'));
    expect(friend.hp).toBeGreaterThan(20);
    s.h.hp = 20;
    s.run(7.2);
    s.run(0.1, press('attack4'));
    expect(s.h.hp).toBeGreaterThan(40);
  });
  it('every third swing throws a bolt of light', () => {
    const s = stage('cleric');
    s.run(2, hit);
    expect(s.log.some((e) => e.type === 'shoot' && e.element === 'holy')).toBe(true);
  });
});

describe('bard', () => {
  it('Inspiring Song halves the wait, and ends when the bard moves', () => {
    const s = stage('bard');
    s.foe('hell_thrall', 26, 17);
    s.run(0.2, press('attack4'));
    const from = s.h.powers.cool[1];
    s.run(2, press('attack3'));
    expect(from - s.h.powers.cool[1]).toBeGreaterThan(3.7);
    s.run(0.2, go(1));
    expect(s.h.powers.on('inspiring_song')).toBe(false);
  });
  it('Vicious Mockery hurts, and the next blows are softer', () => {
    const s = stage('bard');
    const a = s.foe('hell_thrall', 28, 17);
    s.run(0.1, press('attack4'));
    expect(lost(a)).toBeGreaterThan(15);
    expect(s.h.bark?.text.length).toBeGreaterThan(10);
    const hp = s.h.hp;
    s.w.strike(s.h, { amount: 40, x: 24, y: 17, knock: 0, by: a });
    expect(hp - s.h.hp).toBeLessThan(18);
  });
});

describe('peoples', () => {
  it('Reichtonians block cheaply and stand better beside a friend', () => {
    const spent = (people: string): number => {
      const s = stage('fighter', people);
      s.run(0.1, { ...still, block: true });
      let spentNow = 0;
      for (let i = 0; i < 60; i++) {
        s.h.stamina = s.h.maxStamina;
        s.h.hp = s.h.maxHp;
        if (!s.w.strike(s.h, { amount: 5, x: 25, y: 17, knock: 0, by: null })) spentNow = s.h.maxStamina - s.h.stamina;
      }
      return spentNow;
    };
    expect(spent('reichtonian')).toBeLessThan(spent('brandari') * 0.5);
    const s = stage('ranger', 'reichtonian', 'wolf');
    expect(s.h.powers.taken(s.w, 'blow')).toBeLessThan(0.9);
  });
  it('Brandari speed up with every hit and hit harder when hurt', () => {
    const s = stage('fighter', 'brandari');
    s.foe();
    s.run(3, hit);
    expect(s.h.powers.pace).toBeCloseTo(1.2);
    s.h.hp = 30;
    expect(s.h.powers.damage(s.w, {})).toBeCloseTo(1.2);
  });
  it('Sundarians sometimes refuse to die, but not twice in a row', () => {
    let saved = 0;
    for (let i = 0; i < 300; i++) {
      const s = stage('fighter', 'sundarian');
      for (let k = 0; k < i % 50; k++) s.w.rng.next();
      s.w.strike(s.h, { amount: 9999, x: 0, y: 0, knock: 0, by: null });
      if (!s.h.alive) continue;
      saved++;
      expect(s.h.hp).toBe(Math.round(s.h.maxHp * 0.25));
      s.w.strike(s.h, { amount: 9999, x: 0, y: 0, knock: 0, by: null });
      expect(s.h.alive).toBe(false);
    }
    expect(saved).toBeGreaterThan(5);
    expect(saved).toBeLessThan(80);
  });
  it('Lowells gather mana fastest and heal better', () => {
    const mana = (people: string): number => {
      const s = stage('wizard', people);
      s.h.mana = 0;
      s.run(3);
      return s.h.mana;
    };
    expect(mana('lowell') / mana('brandari')).toBeCloseTo(1.7);
    expect(stage('cleric', 'lowell').h.powers.healing).toBeCloseTo(1.3);
  });
  it('Half-Elves shake off fear sooner', () => {
    const fear = (people: string): number => {
      const s = stage('fighter', people);
      afflict(s.w, s.h, 'feared', 2);
      return s.h.on.get('feared')!.left;
    };
    expect(fear('half_elf')).toBeLessThan(fear('brandari') * 0.6);
  });
  it('Dwarves shrug off poison and hit harder indoors', () => {
    const s = stage('fighter', 'dwarf');
    expect(s.h.powers.damage(s.w, {})).toBeCloseTo(1.12);
    expect(s.h.powers.taken(s.w, 'poison')).toBe(0.5);
    const out = stage('fighter', 'dwarf', '', 'old_road');
    expect(out.h.powers.damage(out.w, {})).toBe(1);
  });
  it('Dragonborn resist their own element and strike harder with it', () => {
    const s = stage('wizard', 'dragonborn');
    expect(s.h.powers.ember).toBe('red');
    expect(s.h.powers.taken(s.w, 'fire')).toBeCloseTo(0.55);
    expect(s.h.powers.taken(s.w, 'cold')).toBe(1);
    expect(s.h.powers.damage(s.w, { element: 'fire', spell: spells.get('fire')! })).toBeCloseTo(1.18);
  });
  it('Aarakocra glide over lava and never end up in it', () => {
    const s = stage('ranger', 'aarakocra');
    s.h.put(6.5, 17);
    let high = 0;
    s.run(0.02, { ...go(-1), pressed: new Set<Action>(['dodge']) });
    for (let i = 0; i < 90; i++) {
      s.run(1 / 60, go(-1));
      high = Math.max(high, s.h.z);
    }
    expect(high).toBeGreaterThan(1);
    expect(s.w.map.blocks(s.h.x, s.h.y)).toBe(false);
    expect(s.h.x).toBeLessThan(2.5); // Across the pool, on the far side
    const t2 = stage('ranger', 'aarakocra');
    t2.run(0.8, press('dodge'));
    expect(t2.h.powers.damage(t2.w, { ranged: true })).toBeCloseTo(1.25);
  });
  it('Minotaurs run people over', () => {
    const s = stage('fighter', 'minotaur');
    const a = s.foe('hell_thrall', 29, 17);
    s.run(1.4, go(1));
    expect(lost(a)).toBeGreaterThan(25);
    expect(s.log.some((e) => e.type === 'stomp')).toBe(true);
  });
  it('Goblins are hard to hit and hard to notice', () => {
    const s = stage('fighter', 'goblin');
    let missed = 0;
    for (let i = 0; i < 400; i++) {
      s.h.hp = s.h.maxHp;
      if (s.w.strike(s.h, { amount: 3, x: 0, y: 0, knock: 0, by: null }) === 0) missed++;
    }
    expect(missed).toBeGreaterThan(20);
    expect(missed).toBeLessThan(70);
    expect(s.h.powers.stealth).toBeLessThan(0.7);
  });
  it('Silvacin wait less', () => {
    expect(stage('bard', 'silvacin').h.powers.recharge).toBeCloseTo(1.18);
  });
});

describe('statuses', () => {
  it('fire and poison bite, then stop', () => {
    const s = stage('fighter');
    const a = s.foe('hell_thrall', 30, 17);
    afflict(s.w, a, 'burning', 3, 5, s.h);
    s.run(5);
    expect(lost(a)).toBeGreaterThanOrEqual(8);
    expect(lost(a)).toBeLessThan(20);
    expect(a.on.size).toBe(0);
  });
  it('a frightened hero runs, and cannot attack', () => {
    const s = stage('fighter');
    const a = s.foe('hell_thrall', 24, 17);
    afflict(s.w, s.h, 'feared', 1, 0, a);
    s.run(0.6, hit);
    expect(s.h.x).toBeLessThan(22);
    expect(lost(a)).toBe(0);
  });
  it('bosses cannot be held or frightened', () => {
    const s = stage('fighter');
    const b = s.w.spawn('gravemaw', 28, 12);
    expect([afflict(s.w, b, 'rooted', 3), afflict(s.w, b, 'feared', 3), afflict(s.w, b, 'chilled', 3)]).toEqual([false, false, true]);
    expect(paceOf(b)).toBe(0.85);
  });
});

it('every ability has its numbers, and every note its words', () => {
  for (const c of classes.values()) for (const a of c.abilities.slice(0, 2)) expect([a.id, a.id in A]).toEqual([a.id, true]);
  for (const k of ['note.unhurt', 'note.poolEmpty', 'note.noCharge', 'note.noTarget', 'note.needRest', 'note.manaFull', 'note.wardLater', 'note.raging', 'power.sun', 'surge.bolts', 'surge.heal', 'surge.frost', 'surge.burst', 'surge.mana']) expect(t(k)).not.toBe(k);
});
it('powers survive a save', () => {
  const a = stage('wizard').h.powers;
  a.learn('venom');
  a.spell = 'frost';
  a.rested = false;
  const b = stage('wizard').h.powers;
  b.load(JSON.parse(JSON.stringify(a.save())));
  expect([b.book.includes('venom'), b.spell, b.rested]).toEqual([true, 'frost', false]);
  b.load({ cool: 'x', pool: 'y', book: ['ember', 4], spell: 'nothing' });
  expect(b.spell).toBe('frost');
});
