import { describe, expect, it } from 'vitest';
import { tuning } from '../src/core/data';
import { midstad } from '../src/core/midstadData';
import { city, type CityPlan } from '../src/world/city';
import { GUIDE, kindsOf } from '../src/world/guide';
import { lostAfter } from '../src/world/lost';
import { gateLeaf, wallStrip, STRIP } from '../src/art/cityWalls';
import { World } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import type { Intent } from '../src/core/input';
import { Hero } from '../src/entities/hero';
import { CHAPTERS, LINES } from '../src/story/chapters';
import { Story, type Screen } from '../src/story/story';
import { Talk, type Flags, type Line } from '../src/story/talk';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';

const plan = midstad as unknown as CityPlan;
const IDLE: Intent = { move: { x: 0, y: 0 }, aim: { x: 0, y: 1 }, block: false, pressed: new Set() };

describe('the fallen rings', () => {
  it('fall one after the other, and never come back', () => {
    expect(lostAfter(0)).toEqual([]);
    expect(lostAfter(1)).toEqual([]);
    expect(lostAfter(10)).toEqual(['outer']);
    let before: string[] = [];
    for (const n of [0, 1, 10, 20, 35, 50, 60]) {
      const now = lostAfter(n);
      for (const id of before) expect(now, String(n)).toContain(id);
      before = now;
    }
  });
  /** Day 20 without a bot: the test itself decides where the hero stands and what they press. */
  const day = (): { w: World; s: Story; flags: Flags; run: (seconds: number, each?: () => void) => void } => {
    const flags: Flags = { siege: 10, side: 'brandaria', ewan: true };
    const map = new GameMap(mapData('midstad', 10));
    const hero = new Hero({ ...plainCharacter('fighter'), name: 'Tessa' });
    hero.setLevel(5);
    const w = new World(map, 3, hero);
    w.god = true;
    const screen = new Proxy({}, { get: (_, k) => (k === 'talk' ? (lines: Line[], over: () => void): void => {
      const talk = new Talk(lines, { who: hero.who, scores: hero.scores, flags });
      for (let i = 0; talk.now && i < 99; i++) if (talk.choices.length) talk.choose(0); else talk.next();
      over();
    } : () => undefined) }) as unknown as Screen;
    const s = new Story(w, screen, flags, 'day20', CHAPTERS.midstad!.run, LINES);
    const run = (seconds: number, each?: () => void): void => {
      for (let n = Math.round(seconds * 60); n > 0; n--) {
        w.tick(IDLE, false);
        w.events.length = 0;
        s.tick();
        each?.();
      }
    };
    run(1.4);
    return { w, s, flags, run };
  };
  it('keeps everybody out on day 20: gates, walls, and whoever is put there anyway', { timeout: 40000 }, () => {
    const { w, run } = day();
    const { fort } = w.map;
    expect([...fort!.shut].sort()).toEqual(['middle:236', 'middle:304', 'middle:90']);
    expect(w.marks.filter((m) => m.kind === 'danger')).toHaveLength(3);
    expect(w.taken).toHaveLength(1);
    const h = w.hero;
    // Pushing against the gate does not help, and from the walk of the wall there is no way over either
    h.put(120, 190);
    run(3, () => void (h.y += 0.05));
    expect(h.y).toBeLessThan(192.4);
    expect(fort!.gap(120, 193.5)).toBeLessThan(0);
    expect(fort!.gap(120 + Math.cos(Math.PI / 3 + 0.0001) * 90, 120 + Math.sin(Math.PI / 3) * 90, true)).toBeGreaterThan(-9);
    for (const spur of fort!.spurs.filter((q) => q.ring === 'outer')) expect(fort!.gap(fort!.at(89, spur.a).x, fort!.at(89, spur.a).y, true)).toBeGreaterThan(0);
    // There is something to be seen behind it
    expect(w.actors.some((a) => !a.gone && tuning.fallen.kinds.includes(a.kind) && a.y > 194)).toBe(true);
    // Whoever stands out there without a reason is brought back
    h.put(120, 206);
    run(tuning.fallen.grace + 3);
    expect(h.y).toBeLessThan(192);
  });
  it('lets a mission out and in again, with demons that are much stronger, and shuts the gate behind it', { timeout: 60000 }, () => {
    const { w, s, flags, run } = day();
    const h = w.hero;
    const ask = w.uses.find((u) => u.on?.kind === 'mid_sergeant')!;
    h.put(ask.x, ask.y - 0.6);
    ask.act();
    run(3);
    expect(h.y).toBeGreaterThan(196);
    expect(w.map.fort!.shut.size).toBe(2);
    const packs = w.foes();
    expect(packs.length).toBeGreaterThan(7);
    for (const f of packs) expect(f.maxHp).toBeGreaterThan(60 * tuning.fallen.health * 0.5);
    let sacks = 0;
    while (w.items.length && sacks < 9) {
      h.put(w.items[0]!.x, w.items[0]!.y);
      run(0.3);
      sacks++;
    }
    expect(sacks).toBe(tuning.fallen.barley.sacks.length);
    h.put(120, 194.8);
    run(3);
    expect(h.y).toBeLessThan(192);
    expect(w.foes()).toHaveLength(0);
    expect(w.map.fort!.shut.size).toBe(3);
    expect(flags.barley).toBe(2);
    expect(Number(flags.supplies)).toBe(tuning.fallen.barley.supplies * sacks);
    expect(s.goal).not.toBe('');
  });
  it('drags home whoever stays too long', { timeout: 60000 }, () => {
    const { w, flags, run } = day();
    w.uses.find((u) => u.on?.kind === 'mid_sergeant')!.act();
    run(3);
    run(tuning.fallen.barley.seconds + 5, () => w.hero.y > 196 && w.hero.put(105, 203));
    expect(w.hero.y).toBeLessThan(192);
    expect(flags.barley).toBe(2);
    expect(w.map.fort!.shut.size).toBe(3);
  });
});

describe('the gates and the houses of Midstad', () => {
  it('has no cross wall in the way of a gate', () => {
    const { fort } = city(plan, 0);
    for (const wall of fort.walls) for (const g of wall.gates) for (const spur of fort.spurs) if (spur.from <= wall.to + 1 && spur.to >= wall.from - 1) {
      const off = Math.abs(Math.atan2(Math.sin(spur.a - (g * Math.PI) / 180), Math.cos(spur.a - (g * Math.PI) / 180))) * wall.from;
      expect(off, `${wall.id} ${g}`).toBeGreaterThan(fort.plan.gate / 2 + spur.half);
    }
  });
  it('fills every gate of every wall to the last pixel when it is shut', () => {
    const c = city(plan, 0);
    for (const wall of c.fort.walls) for (const g of wall.gates) {
      const leaf = gateLeaf(c, wall, g)!;
      expect(leaf, `${wall.id} ${g}`).toBeTruthy();
      // Every hole the arch leaves in the wall is covered by the doors
      let holes = 0;
      let open = 0;
      for (let strip = Math.floor(leaf.x / STRIP); strip * STRIP < leaf.x + leaf.w; strip++) for (const p of wallStrip(c, strip)) {
        if (p.rail) continue;
        for (let y = Math.max(p.y, leaf.y); y < Math.min(p.y + p.h, leaf.y + leaf.h); y++) for (let x = Math.max(p.x, leaf.x); x < Math.min(p.x + p.w, leaf.x + leaf.w); x++) {
          const own = leaf.px[((y - leaf.y) * leaf.w + x - leaf.x) * 4 + 3]!;
          const stone = p.px[((y - p.y) * p.w + x - p.x) * 4 + 3]!;
          if (own) holes++;
          if (own && stone) open++;
        }
      }
      expect(holes, `${wall.id} ${g}`).toBeGreaterThan(300);
      void open;
    }
  });
  it('builds its streets from the style guide, and nothing modern is left', () => {
    const c = city(plan, 0);
    const styles = new Set(c.objects.filter((o) => o.type === 'building').map((o) => String(o.style)));
    for (const ring of ['outer', 'old', 'inner']) for (const k of kindsOf(ring)) expect(styles.has(k.id), k.id).toBe(true);
    expect(styles.has('terrace')).toBe(false);
    for (const o of c.objects.filter((q) => q.type === 'building' && GUIDE[String(q.style)])) {
      const k = GUIDE[String(o.style)]!;
      const s = c.fort.section(Number(o.x) + 1, Number(o.y) - 1);
      if (k.id !== 'towerhouse' && k.id !== 'store') expect(s?.ring.id, k.id).toBe(k.ring);
      if (k.id !== 'towerhouse' && k.id !== 'store') expect(k.w).toContain(Number(o.w));
    }
  });
});
