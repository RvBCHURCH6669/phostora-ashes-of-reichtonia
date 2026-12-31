import { describe, expect, it } from 'vitest';
import crowds from '../data/crowds.json';
import raw from '../data/cast.json';
import { FIGURES } from '../src/art/defs';
import { World } from '../src/combat/world';
import { cast } from '../src/core/cast';
import { plainCharacter } from '../src/core/character';
import type { Intent } from '../src/core/input';
import { changeSettings } from '../src/core/settings';
import { story } from '../src/core/storyData';
import { Hero } from '../src/entities/hero';
import { LINES } from '../src/story/chapters';
import { Story, type Screen } from '../src/story/story';
import { populate, townsfolk } from '../src/story/townsfolk';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { SKILLS } from './bot';
import { tell } from './player';

const intent = (o: Partial<Intent> = {}): Intent => ({ move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set(), ...o });

describe('the jail', () => {
  it('sends the guard after about half of the first delay, and the number is in the data', () => {
    let crash = -1;
    let there = -1;
    tell('tripolis_jail', 'fighter', SKILLS.normal!, { limit: 50, each: (w) => {
      const imp = w.actors.find((a) => a.kind === 'imp');
      const guard = w.actors.find((a) => a.kind === 'jailer');
      if (imp && crash < 0) crash = w.time;
      if (crash >= 0 && there < 0 && imp && guard && Math.hypot(imp.x - guard.x, imp.y - guard.y) < 1.5) there = w.time;
    } });
    // It was ten seconds at first, and one second after the first fix
    expect(there - crash).toBeGreaterThan(4);
    expect(Math.abs(there - crash - story.jail.guardArrives)).toBeLessThan(0.7);
  });
  it('has nobody who speaks of the guard afterwards', () => {
    const r = tell('tripolis_jail', 'fighter', SKILLS.normal!);
    const after = r.said.slice(r.said.findIndex((x) => /let Reichtonia fall/.test(x)) + 1);
    expect(after.some((x) => /\bguard\b|his sword|he died|dead man/i.test(x))).toBe(false);
  });
});

describe('the docks', () => {
  it('have Joseph carried, and Nolan who worries about him', { timeout: 20000 }, () => {
    expect(LINES.docks![0]).toMatchObject({ who: 'nolan', text: expect.stringMatching(/^Careful with him!/) as string });
    expect(JSON.stringify(LINES)).not.toMatch(/one foot/i);
    let carried = false;
    let seated = false;
    tell('tripolis_docks', 'paladin', SKILLS.normal!, { level: 2, each: (w) => {
      const man = w.actors.find((a) => a.figure === 'joseph_carried');
      const [front, back] = ['bearer_azure', 'bearer_legion'].map((k) => w.actors.find((a) => a.figure === k));
      if (man && front && back && !man.riding) carried ||= front.clip === 'haul' && Math.abs(Math.hypot(front.x - back.x, front.y - back.y) - 2.56) < 0.2;
      seated ||= w.actors.some((a) => a.figure === 'joseph_hurt' && !!a.riding && a.clip === 'sit');
    } });
    expect(carried).toBe(true);
    expect(seated).toBe(true);
    expect(cast('joseph_hurt').dress.bandage).toBe(true);
  });
  it('leave nobody but soldiers and demons on the shore when the ship sails', () => {
    let watched = 0;
    const left = new Set<string>();
    tell('tripolis_docks', 'paladin', SKILLS.normal!, { level: 2, each: (w) => {
      if (!w.hero.riding) return;
      watched++;
      // The first moment is behind the black screen
      if (watched > 30) for (const a of w.actors) if (a.team === 'folk' && !a.gone && !a.riding) left.add(`${a.figure} ${a.x.toFixed(0)},${a.y.toFixed(0)}`);
    } });
    expect(watched).toBeGreaterThan(300);
    expect([...left]).toEqual([]);
  });
});

describe('peaceful places', () => {
  it('are marked in every map', () => {
    for (const id of ['tripolis_jail', 'tripolis_street', 'tripolis_docks', 'the_ship', 'athanor', 'old_road', 'proving_ground']) expect(typeof mapData(id).peaceful, id).toBe('boolean');
    expect(mapData('athanor').peaceful && mapData('the_ship').peaceful).toBe(true);
  });
  it('keep the weapon away until a demon comes, and put it away again', () => {
    for (const job of ['fighter', 'wizard', 'ranger']) {
      const w = new World(new GameMap(mapData('athanor')), 1, new Hero(plainCharacter(job)).put(84, 84));
      const h = w.hero;
      h.powers.learned = 2;
      expect(h.sheath).toBe(1);
      const swings = (n: number): number => {
        let acts = 0;
        for (let i = 0; i < n; i++) {
          w.tick(intent({ aim: { x: 0, y: -1 }, pressed: new Set(['attack1', 'attack2', 'attack3', 'attack4', 'attack5'] as const) }), false);
          acts += w.events.filter((e) => (e.type === 'swing' && e.actor === h) || e.type === 'shoot').length + w.shots.length;
          w.events.length = 0;
        }
        return acts;
      };
      expect(swings(90), job).toBe(0);
      // Aiming still turns the hero
      expect(Math.abs(h.angle + Math.PI / 2)).toBeLessThan(0.05);
      const imp = w.spawn('imp', 42, 36);
      imp.alert = true;
      imp.maxHp = imp.hp = 1e5;
      expect(swings(60), job).toBeGreaterThan(0);
      expect(h.sheath).toBe(0);
      w.kill(imp);
      for (const a of w.actors) if (a.team === 'demon') a.gone = true;
      for (let i = 0; i < 90; i++) w.tick(intent(), false);
      expect(h.sheath).toBe(1);
    }
  });
});

describe('the people of Athanor', () => {
  const town = (): World => {
    const w = new World(new GameMap(mapData('athanor')), 5, new Hero(plainCharacter('fighter')).put(85, 105));
    populate(new Story(w, {} as Screen, {}, 'pier', function* () { /* nothing happens */ }, LINES), 'athanor');
    return w;
  };
  it('are of every race, with no race the many, and centaurs among them', () => {
    changeSettings({ quality: 'high' });
    const w = town();
    const folk = w.actors.filter((a) => a.figure.startsWith('ath_'));
    const race = (id: string): string => (cast(id).dress.horse ? 'centaur' : ['brandari', 'sundarian', 'silvacin', 'reichtonian'].includes(cast(id).people) ? 'human' : cast(id).people);
    const count: Record<string, number> = {};
    for (const a of folk) count[race(a.figure)] = (count[race(a.figure)] ?? 0) + 1;
    expect(Object.keys(count).sort()).toEqual(['aarakocra', 'centaur', 'dragonborn', 'dwarf', 'goblin', 'half_elf', 'human', 'lowell', 'minotaur']);
    expect(Math.max(...Object.values(count)) / folk.length).toBeLessThan(0.3);
    expect(new Set(folk.filter((a) => race(a.figure) === 'dragonborn').map((a) => cast(a.figure).features.ancestry)).size).toBe(5);
    // Royal blue somewhere on everybody
    for (const id of crowds.athanor.figures) expect(JSON.stringify((raw as Record<string, unknown>)[id]), id).toContain('2c56b0');
  });
  it('are fewer on a weaker device, and nobody walks into a wall or the sea', () => {
    const n: number[] = [];
    for (const quality of ['low', 'medium', 'high'] as const) {
      changeSettings({ quality });
      const w = town();
      const folk = w.actors.filter((a) => a.figure.startsWith('ath_'));
      n.push(folk.length);
      expect(new Set(folk.map((a) => a.figure)).size).toBeLessThanOrEqual(townsfolk('athanor').length);
      const far = folk.map(() => 0);
      for (let i = 0; i < 1500; i++) {
        w.tick(intent(), false);
        for (const [n, a] of folk.entries()) far[n]! += Math.hypot(a.x - a.px, a.y - a.py);
      }
      for (const a of folk) expect(w.map.blocks(Math.floor(a.x), Math.floor(a.y)), `${a.figure} at ${a.x},${a.y}`).toBe(false);
      // More than half of them are on their way somewhere
      expect(far.filter((d) => d > 8).length, quality).toBeGreaterThan(folk.length * 0.45);
    }
    changeSettings({ quality: 'high' });
    expect(n[0]).toBeLessThan(n[1]!);
    expect(n[1]).toBeLessThan(n[2]!);
  });
  it('have no centaurs a player could be', () => {
    expect(Object.keys(FIGURES)).not.toContain('centaur');
    expect(cast('ath_centaur_a').dress.horse).toBeTruthy();
  });
});
