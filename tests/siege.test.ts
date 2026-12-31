import { describe, expect, it } from 'vitest';
import { t } from '../src/core/strings';
import { SAVED_ALL } from '../src/story/chapters';
import type { Story } from '../src/story/story';
import { SKILLS } from './bot';
import { tell, type Told } from './player';

const seen: Record<string, number> = {};
const part = (area: string, place: string, siege: number, limit = 420, more = {}): Told & { least: number; helps: number } => {
  let least = 999;
  let helps = 0;
  const r = tell(area, 'fighter', SKILLS.normal!, { place, level: 5, limit, flags: { ...SAVED_ALL, flask: true, siege }, watch: (s: Story) => {
    const g = s.gauges.find((q) => q.id === 'defenders');
    if (g) least = Math.min(least, Number(g.text));
  }, each: (w) => { helps += w.events.filter((e) => e.type === 'words').length; }, ...more });
  if (import.meta.env.VITE_TALE) console.log(place, r.to, r.fell ? 'FELL' : 'stands', `${r.time}s`, `taken ${Math.round(r.taken)}`, `potions ${r.potions}`, `low ${r.low.toFixed(2)}`, `least ${least}`, `helps ${helps}`, `level ${r.level}`, r.saves.join());
  seen[place] = r.time;
  return Object.assign(r, { least, helps });
};

describe('the siege of Midstad', () => {
  it('begins at a table', { timeout: 60000 }, () => {
    const r = part('midstad_hall', 'start', 0, 120);
    expect(r.to).toBe('midstad');
    expect(r.said.some((x) => /^lucian: .*SLOW/.test(x))).toBe(true);
  });
  it.each([['day1', 0], ['day10', 1], ['day20', 10]] as const)('%s leads into its night', { timeout: 90000 }, (place, siege) => {
    const night = place.replace('day', 'night');
    const r = tell('midstad', 'fighter', SKILLS.normal!, { place, level: 5, limit: 130, flags: { ...SAVED_ALL, flask: true, siege } });
    expect(r.saves).toContain(night);
  });
  it.each([['night1', 0, 'midstad'], ['night10', 1, 'midstad'], ['night20', 10, 'midstad'], ['night35', 35, 'midstad_hall']] as const)('%s can be survived', { timeout: 120000 }, (place, siege, to) => {
    const r = part('midstad', place, siege, 700);
    expect(r.fell).toBe(false);
    expect(r.to).toBe(to);
  });
  it('leads everybody back to the next ring, down the stairs and round the corners', { timeout: 60000 }, () => {
    for (const [place, siege] of [['night1b', 0], ['night10b', 1], ['night20', 10]] as const) {
      let way = 0;
      const r = tell('midstad', 'fighter', SKILLS.normal!, { place, level: 5, limit: 500, flags: { ...SAVED_ALL, flask: true, siege, rory: 1 }, watch: (s) => void (s.goal === t('goal.through') && way++) });
      expect(r.fell, place).toBe(false);
      expect(way / 60, place).toBeLessThan(20);
    }
  });
  it('keeps a quest log without the small errands', { timeout: 60000 }, () => {
    const r = tell('midstad', 'fighter', SKILLS.normal!, { place: 'night10b', level: 5, limit: 500, flags: { ...SAVED_ALL, flask: true, siege: 1, log: 'goal.midstad' } });
    const log = String(r.flags.log).split(',');
    expect(log.slice(0, 2)).toEqual(['goal.midstad', 'goal.night10']);
    expect(log.filter((k) => /arrows|drag|cover|through/.test(k))).toEqual([]);
    expect(new Set(log).size).toBe(log.length);
    for (const k of log) expect(t(k), k).not.toBe(k);
  });
  it('writes a name on the wall on the fiftieth day', { timeout: 60000 }, () => {
    const r = part('midstad_hall', 'day50', 50, 160);
    expect(r.to).toBe('midstad');
    expect(r.said).toContain("decimus: 'Decimus Varro. Not dead yet. Ask me tomorrow.'");
    expect(r.said).toContain("ewan: 'Tell them I was bonny.'");
  });
  it('holds until the horn, and the Demon Lord never dies', { timeout: 120000 }, () => {
    let low = 1;
    const r = part('midstad', 'night50b', 50, 420, { level: 6, each: (w: Told['world']) => {
      const lord = w.actors.find((a) => a.kind === 'demon_lord');
      if (lord) low = Math.min(low, lord.hp / lord.maxHp);
    } });
    expect(low).toBeGreaterThan(0);
    expect(r.fell).toBe(false);
    expect(r.said.at(-1)).toBe("captain_aila: No. No, it's not.");
  });
  it('ends with the flask, and then with the title', { timeout: 120000 }, () => {
    const r = part('midstad', 'night60', 60, 420, { level: 6 });
    expect(r.fell).toBe(false);
    expect(r.said.at(-1)).toBe("lucian: He'd have asked for more.");
    expect(r.to).toBe('end');
  });
});
