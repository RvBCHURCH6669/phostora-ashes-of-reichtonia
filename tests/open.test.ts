import { describe, expect, it } from 'vitest';
import questsJson from '../data/quests.json';
import peopleJson from '../data/people.json';
import { inCast, cast } from '../src/core/cast';
import { FIGURES } from '../src/art/defs';
import { gear } from '../src/core/data';
import { goods } from '../src/core/items';
import { LINES } from '../src/story/chapters';
import { TASKS } from '../src/open/errands';
import { hourOf, residents } from '../src/open/folk';
import { LANDS, openPlan } from '../src/open/roam';
import { KINDS } from '../src/open/wildlife';
import { Grid } from '../src/world/grid';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';
import { arriveAt, OPEN } from '../src/world/open';

const WAR = /^(rubble|wreck|blaze|smoke|barricade|bones)$/;

describe('the open world', () => {
  const maps = new Map(Object.keys(OPEN).map((id) => [id, new GameMap(mapData(id, 0, true))]));
  it('is at peace everywhere: nothing burns, and nothing lies broken', () => {
    for (const [id, m] of maps) {
      expect(m.data.open, id).toBe(true);
      // Where one of the three great ones lives there is no peace
      if (OPEN[id]!.boss) continue;
      expect(m.data.objects.filter((o) => WAR.test(o.type) || Number(o.burn ?? 0) > 0).map((o) => `${id} ${o.type} ${o.x},${o.y}`)).toEqual([]);
    }
  });
  it('hangs together: every way out has a way back, and every place can be reached on foot or by ship', () => {
    for (const [id, o] of Object.entries(OPEN)) for (const e of o.exits) expect(OPEN[e.to]?.exits.some((b) => b.to === id), `${id} to ${e.to}`).toBe(true);
    const seen = new Set(['midstad']);
    for (let n = 0; n < 12; n++) for (const [id, o] of Object.entries(OPEN)) if (seen.has(id)) {
      for (const e of o.exits) seen.add(e.to);
      if (o.harbour) for (const [k, p] of Object.entries(OPEN)) if (p.harbour) seen.add(k);
    }
    expect([...seen].sort()).toEqual(Object.keys(OPEN).sort());
  });
  it('lets the hero walk to every stone, trader, camp, chest and task', { timeout: 60000 }, () => {
    const lost: string[] = [];
    for (const [id, m] of maps) {
      const o = LANDS[id]!;
      const grid = new Grid(m);
      const from = grid.free(arriveAt(m.data, o.exits[0]?.to ?? ''));
      const reach = (name: string, x: number, y: number, r = 1.6): void => {
        const to = grid.free({ x, y });
        const ok = [from, ...(o.gates ?? []).flatMap(([a, b]) => [{ x: a[0], y: a[1] + 1.9 }, { x: b[0], y: b[1] - 1.9 }])].some((start) => {
          const end = grid.path(grid.free(start), to).at(-1);
          return !!end && Math.hypot(end.x - to.x, end.y - to.y) < 1.5;
        });
        if (Math.hypot(to.x - x, to.y - y) > r || !ok) lost.push(`${id}: ${name} at ${x},${y}`);
      };
      for (const e of o.exits) reach(`exit to ${e.to}`, e.in[0], e.in[1]), reach(`the edge to ${e.to}`, e.at[0], e.at[1], e.r);
      for (const s of o.stones ?? []) reach(`stone ${s.id}`, s.x, s.y + 1);
      for (const [k, at] of o.traders ?? []) reach(`trader ${k}`, at[0], at[1]);
      for (const p of o.people ?? []) reach(p.who, p.at[0], p.at[1]);
      if (o.harbour) reach('harbour', o.harbour[0], o.harbour[1]);
      for (const c of [...(o.camps ?? []), ...(o.packs ?? [])]) reach(c.id, c.at[0], c.at[1], 2.5);
      for (const [x, y] of o.chests ?? []) reach('chest', x, y);
      for (const [x, y] of o.rifts ?? []) reach('rift', x, y);
      for (const q of TASKS) {
        if ((q.where ?? q.area) === id && q.to) reach(`task ${q.id}`, q.to[0], q.to[1], 2);
        if (q.area === id && q.at) reach(`task ${q.id}`, q.at[0], q.at[1], 2);
        for (const g of [q.area === id ? q.giver : null, q.target?.area === id ? q.target : null]) if (g && typeof g.at !== 'string') reach(`${g.name}`, g.at[0], g.at[1]);
      }
    }
    expect(lost).toEqual([]);
  });
  it('has people for every village, who all have a way to their work', { timeout: 60000 }, () => {
    const lost: string[] = [];
    for (const [id, m] of maps) {
      if (!m.data.villages?.length) continue;
      const all = residents(m.data, OPEN[id]!.mix);
      expect(all.length, id).toBeGreaterThan(5);
      const grid = new Grid(m);
      for (const r of all) for (const [what, p] of Object.entries({ work: r.work, noon: r.noon, evening: r.evening })) {
        const [a, b] = [grid.free(r.home), grid.free(p)];
        if (Math.hypot(b.x - p.x, b.y - p.y) > 2.2) lost.push(`${r.id} ${r.job}: ${what} at ${p.x.toFixed(1)},${p.y.toFixed(1)} is inside something`);
        const end = grid.path(a, b).at(-1);
        if (!end || Math.hypot(end.x - b.x, end.y - b.y) > 1.5) lost.push(`${r.id} ${r.job}: no way to ${what}`);
      }
    }
    expect(lost).toEqual([]);
  });
  it('keeps the mix of peoples that the data file asks for', () => {
    const m = peopleJson.mix.reichtonia;
    expect(m.reichtonian).toBeGreaterThan(m.brandari);
    expect(m.wood_elf).toBeLessThan(8);
    const all = residents(maps.get('march')!.data, 'reichtonia');
    const own = all.filter((r) => /reichtonian|legionary/.test(r.figure)).length;
    expect(own / all.length).toBeGreaterThan(0.7);
    // Everybody can be drawn
    for (const r of all) expect(inCast(r.figure), r.figure).toBe(true);
    for (const r of all) expect(cast(r.figure).name.length).toBeGreaterThan(2);
  });
  it('sends people to bed at night and to work in the morning', () => {
    expect(hourOf(0.1)).toBe('sleep');
    expect(hourOf(0.95)).toBe('sleep');
    expect(hourOf(0.4)).toBe('work');
    expect(hourOf(0.5)).toBe('noon');
    expect(hourOf(0.8)).toBe('evening');
  });
  it('has tasks whose things, places and words all exist', () => {
    expect(TASKS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(TASKS.map((q) => q.id)).size).toBe(TASKS.length);
    for (const area of ['march', 'cove', 'pass', 'the_wall', 'old_road', 'tripolis_street', 'tripolis_docks', 'athanor', 'midstad']) expect(TASKS.some((q) => q.area === area), area).toBe(true);
    for (const q of TASKS) {
      if (/fetch|herbs|repair|letter/.test(q.kind)) expect(goods.has(q.what!), `${q.id}: ${q.what}`).toBe(true);
      if (q.kind === 'animal') expect(!!KINDS[q.what!] && !!FIGURES[q.what!], `${q.id}: ${q.what}`).toBe(true);
      for (const id of Object.keys(q.reward.goods ?? {})) expect(id === 'potion' || goods.has(id), `${q.id}: ${id}`).toBe(true);
      if (q.kind === 'camp') expect(LANDS[q.area]!.camps?.some((c) => c.id === q.what), q.id).toBe(true);
      // Short enough for the talk box
      for (const text of [...q.ask, ...q.done]) expect(text.length, `${q.id}: ${text}`).toBeLessThan(330);
    }
    expect(questsJson.refresh).toBeGreaterThan(0);
  });
  it('knows every figure and every talk it needs', { timeout: 40000 }, () => {
    for (const [id, o] of Object.entries(LANDS)) {
      const plan = openPlan(id)!;
      for (const f of [...plan.cast, ...(plan.late?.() ?? [])]) expect(!!FIGURES[f] || inCast(f), `${id}: ${f}`).toBe(true);
      for (const p of o.people ?? []) expect(LINES[p.talk], p.talk).toBeTruthy();
    }
    expect(gear.size).toBeGreaterThan(10);
  });
});
