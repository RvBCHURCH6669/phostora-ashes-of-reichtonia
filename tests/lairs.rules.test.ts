import { describe, expect, it } from 'vitest';
import { bosses, enemies, gear } from '../src/core/data';
import { goods } from '../src/core/items';
import { inside, warning } from '../src/combat/hazards';
import { back, LAIR } from '../src/open/lair';
import { OpenState } from '../src/open/state';
import { TITANS } from '../src/entities/titans';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { OPEN } from '../src/world/open';
import { ARENAS, enterLair } from './lairs';

const KNOWN = ['bite', 'sweep', 'charge', 'rain', 'breath', 'ring', 'doubleRing', 'wall', 'beam', 'summon', ...Object.keys(TITANS)];
const NOBODY = { move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set<never>() };
const run = (q: ReturnType<typeof enterLair>, seconds: number, until: () => boolean = () => false): void => {
  for (let i = 0; i < seconds * 60 && !until(); i++) {
    q.world.tick(NOBODY, false);
    q.story.tick();
    q.world.events.length = 0;
  }
};

describe('the three lairs', () => {
  it('have a boss with three parts, real attacks, and a reward that exists', () => {
    for (const area of ARENAS) {
      const id = OPEN[area]!.boss!.id;
      const b = bosses[id]!;
      expect(enemies.get(id), id).toBeTruthy();
      expect(b.phases.length).toBeGreaterThanOrEqual(3);
      for (const p of b.phases) for (const a of p.attacks) {
        expect(b.attacks[a], `${id} ${a}`).toBeTruthy();
        expect(KNOWN).toContain(String(b.attacks[a]!.kind ?? a));
        // Nobody can answer a blow that comes without a warning
        expect(b.attacks[a]!.warning, `${id} ${a}`).toBeGreaterThanOrEqual(0.5);
      }
      const r = b.reward!;
      expect(gear.get(r.item)?.boss).toBe(true);
      expect(gear.get(r.item)?.name).toMatch(/\(Boss\)$/);
      for (const g of [...Object.keys(r.first.goods), ...Object.keys(r.again.goods)]) expect(goods.has(g), g).toBe(true);
      expect(r.again.coins).toBeLessThan(r.first.coins / 2);
    }
  });
  it('can be walked into from an ordinary area, and out again', () => {
    for (const area of ARENAS) {
      const to = OPEN[area]!.exits[0]!.to;
      const way = OPEN[to]!.exits.find((e) => e.to === area)!;
      expect(way, area).toBeTruthy();
      for (const [land, e] of [[to, way], [area, OPEN[area]!.exits[0]!]] as const) {
        const map = new GameMap(mapData(land, 0, true));
        for (const [x, y] of [e.at, e.in]) expect(map.blocks(x, Math.min(map.h - 1, y)), `${land} ${x},${y}`).toBe(false);
      }
      const map = new GameMap(mapData(area, 0, true));
      const lair = OPEN[area]!.boss!;
      expect(map.blocks(...lair.gate)).toBe(false);
      expect(map.blocks(...lair.waits)).toBe(false);
      // The fighting ground itself has no holes in it
      let shut = 0;
      for (let a = 0; a < 6.28; a += 0.2) for (const k of [0.2, 0.5, 0.8]) if (map.blocks(lair.ring.x + Math.cos(a) * lair.ring.rx * k, lair.ring.y + Math.sin(a) * lair.ring.ry * k)) shut++;
      expect(shut, area).toBe(0);
    }
  });
  it('give the boss back after twenty minutes of play, not earlier', () => {
    const s = new OpenState();
    expect(back(s, 'mire_lady')).toBe(0);
    s.played = 50;
    s.fell.mire_lady = { at: 50, n: 1, best: 200 };
    expect(back(s, 'mire_lady')).toBe(LAIR.cooldown);
    s.played = 50 + LAIR.cooldown - 1;
    expect(back(s, 'mire_lady')).toBe(1);
    s.played = 50 + LAIR.cooldown;
    expect(back(s, 'mire_lady')).toBe(0);
    const flags = {};
    s.keep(flags);
    const t = OpenState.load(flags);
    expect(t.fell.mire_lady!.n).toBe(1);
    expect(t.played).toBe(70);
  });
  it('ask before they begin, and take no for an answer', () => {
    const q = enterLair('mire', 'fighter', { place: 'start', choose: () => 1 });
    run(q, 1);
    const { ring, gate } = OPEN.mire!.boss!;
    q.world.hero.put(ring.x, ring.y + 4);
    run(q, 1);
    expect(q.world.boss()).toBeNull();
    expect(Math.hypot(q.world.hero.x - gate[0], q.world.hero.y - gate[1])).toBeLessThan(1);
  });
  it('save in front of the line before the fight begins', () => {
    const q = enterLair('crater', 'fighter');
    run(q, 12, () => !!q.world.boss());
    expect(q.world.boss()).toBeTruthy();
    expect(q.saves.length).toBeGreaterThan(0);
    expect(q.world.inCombat).toBe(true);
  });
});

describe('the rising water', () => {
  it('spares whoever stands on an open leaf', () => {
    const w = warning({ shape: 'pool', x: 0, y: 0, r: 13, width: 9, windup: 1, damage: 10, safe: [{ x: 4, y: 0, r: 1.3 }] });
    expect(inside(w, 0, 0, 0.3)).toBe(true);
    expect(inside(w, 4, 0.5, 0.3)).toBe(false);
    expect(inside(w, 0, 9.5, 0.3)).toBe(false);
  });
  it('always leaves a leaf open, also when she takes one back', () => {
    const q = enterLair('mire', 'fighter', { seed: 3 });
    run(q, 12, () => !!q.world.boss());
    const b = q.world.boss()!;
    b.hp = b.maxHp * 0.3;
    q.world.hero.maxHp = q.world.hero.hp = 1e7;
    let seen = 0;
    for (let i = 0; i < 60 * 40 && seen < 2; i++) {
      run(q, 1 / 60);
      for (const w of q.world.warnings) if (w.shape === 'pool' && w.time + 1 / 60 >= w.windup && w.time < w.windup) {
        seen++;
        expect(w.safe!.length).toBe(3);
        for (const p of w.safe!) expect(q.world.pads.find((x) => x.x === p.x && x.y === p.y)!.to).toBe(1);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
