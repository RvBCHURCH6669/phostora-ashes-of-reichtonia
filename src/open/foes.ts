import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { t } from '../core/strings';
import { finds } from '../combat/loot';
import type { Actor } from '../entities/actor';
import type { Story } from '../story/story';
import type { OpenArea } from '../world/open';
import { openRules, type OpenState } from './state';

export interface Camp {
  id: string;
  at: [number, number];
  kinds: Record<string, number>;
  /** Has a chest: how many tiers better than usual its content is. */
  chest?: number;
  r?: number;
}
export type Dangers = Omit<OpenArea, 'camps' | 'packs'> & { level: [number, number]; camps?: Camp[]; packs?: Camp[]; chests?: [number, number, number][]; rifts?: [number, number][] };

interface Band {
  camp: Camp;
  kind: 'camp' | 'pack';
  here: Actor[];
  out: boolean;
  chest: Actor | null;
}

/** Everything in an area that may attack: camps, packs, chests that wait for somebody, and now and then a rift. */
export class Threats {
  private readonly bands: Band[];
  private wait = 0;
  /** Called when a camp or a pack is no more. */
  onCleared: (id: string) => void = () => undefined;
  constructor(private readonly s: Story, readonly area: Dangers, private readonly state: OpenState, private readonly now: () => number) {
    this.bands = [...(area.camps ?? []).map((camp): Band => ({ camp, kind: 'camp', here: [], out: false, chest: null })), ...(area.packs ?? []).map((camp): Band => ({ camp, kind: 'pack', here: [], out: false, chest: null }))];
    for (const [i, [x, y, luck]] of (area.chests ?? []).entries()) this.chest(`${this.id}-chest${i}`, { x, y }, luck);
  }
  private get id(): string {
    return this.s.world.map.data.id;
  }
  /** As strong as the hero, but never stronger or weaker than this place is. */
  level(more = 0): number {
    const [low, high] = this.area.level;
    return Math.max(low, Math.min(high, this.s.world.hero.level + more));
  }
  private empty(id: string, days: number): boolean {
    const day = this.state.gone[id];
    return day !== undefined && this.now() < day + days;
  }
  /** Is this camp still there? */
  stands(id: string): boolean {
    return !this.empty(`${this.id}-${id}`, openRules.days.camp);
  }
  /** Lets a camp that was emptied fill again: somebody has asked for help against it. */
  refill(id: string): void {
    delete this.state.gone[`${this.id}-${id}`];
    const b = this.bands.find((q) => q.camp.id === id);
    if (b && !b.here.some((a) => a.alive)) b.out = false;
  }
  /** A chest to open. The better ones wait in camps and in corners nobody goes to. */
  chest(id: string, p: Point, luck: number, once = false, opened?: () => void): Actor {
    const { world: w } = this.s;
    const a = w.join('chest', '', 'folk', p.x, p.y, 99);
    a.untouchable = true;
    a.ghost = true;
    a.angle = Math.PI / 2;
    if (!once && this.empty(id, openRules.days.chest)) {
      a.figure = 'chest_open';
      return a;
    }
    const use = { x: p.x, y: p.y, r: 1.7, label: 'use.open', act: (): void => {
      // Nobody opens a chest with an axe over their head
      if (w.foes().some((f) => f.alert && f.gap(p.x, p.y) < 9)) return w.emit({ type: 'note', key: 'note.fightFirst' });
      w.uses = w.uses.filter((u) => u !== use);
      a.figure = 'chest_open';
      this.state.gone[id] = this.now();
      this.state.keep(this.s.flags);
      this.pour(p, luck);
      opened?.();
    } };
    w.uses.push(use);
    return a;
  }
  /** Coins, and one to three pieces of gear. */
  pour(p: Point, luck: number, pieces = 1 + (luck > 0 ? 1 : 0)): void {
    const { world: w } = this.s;
    const level = this.level();
    const throwOut = (what: Partial<(typeof w.drops)[number]>, n: number): void => {
      const a = w.rng.range(0.3, 2.84);
      const v = w.rng.range(1.2, 2.6);
      w.drops.push({ kind: 'coin', gear: null, x: p.x, y: p.y + 0.3, z: 0.6, px: p.x, py: p.y, pz: 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 4 + n * 0.2, age: 0, ...what });
    };
    const coins = Math.round((18 + level * 7) * (1 + luck * 0.8) * w.rng.range(0.8, 1.25));
    for (let i = 0; i < 6; i++) throwOut({ kind: 'coin', n: Math.ceil(coins / 6) }, i);
    if (w.rng.chance(0.6)) throwOut({ kind: 'potion' }, 1);
    for (let i = 0; i < pieces; i++) {
      const g = finds(w, level, luck);
      if (g) throwOut({ kind: 'gear', gear: g }, i);
    }
    w.emit({ type: 'words', text: t('open.chest'), x: p.x, y: p.y - 0.6, tone: 'gold' });
  }

  tick(): void {
    if ((this.wait -= TICK) > 0) return;
    this.wait = 0.4;
    const { world: w } = this.s;
    const h = w.hero;
    for (const b of this.bands) {
      const [x, y] = b.camp.at;
      const far = Math.hypot(h.x - x, h.y - y);
      const id = `${this.id}-${b.camp.id}`;
      const days = b.kind === 'camp' ? openRules.days.camp : openRules.days.pack;
      if (!b.out) {
        if (far < 34 && far > 14 && !this.empty(id, days)) this.send(b);
        continue;
      }
      b.here = b.here.filter((a) => a.alive && !a.gone);
      if (!b.here.length) {
        b.out = false;
        if (!this.empty(id, days)) {
          this.state.gone[id] = this.now();
          this.state.keep(this.s.flags);
          this.onCleared(b.camp.id);
          if (b.kind === 'camp') this.s.screen.news(t('open.camp'), t('open.camp.line'));
        }
      } else if (far > 60) {
        // They are still there when somebody comes back, and have slept well
        for (const a of b.here) a.gone = true;
        b.here = [];
        b.out = false;
        if (b.chest) b.chest.gone = true;
        b.chest = null;
      } else for (const a of b.here) {
        // Whoever has chased somebody too far goes home
        if (a.alert && Math.hypot(a.x - x, a.y - y) > 30 && a.gap(h.x, h.y) > 9) {
          a.alert = false;
          a.hp = a.maxHp;
        }
      }
    }
  }
  private send(b: Band): void {
    const { world: w } = this.s;
    const [x, y] = b.camp.at;
    b.out = true;
    let i = 0;
    const n = Object.values(b.camp.kinds).reduce((k, v) => k + v, 0);
    for (const [kind, many] of Object.entries(b.camp.kinds)) for (let k = 0; k < many; k++) {
      const a = (i++ / n) * 6.283;
      const r = b.camp.r ? b.camp.r * 0.4 : 2.4;
      const f = w.spawn(kind, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, { level: this.level(kind === 'bandit_captain' || kind === 'wolf_alpha' ? 1 : 0) });
      f.alert = false;
      f.angle = a + Math.PI;
      b.here.push(f);
    }
    const id = `${this.id}-${b.camp.id}-chest`;
    if (b.camp.chest !== undefined && !b.chest) b.chest = this.chest(id, { x: x + 2.6, y: y - 1.4 }, b.camp.chest);
  }
  /** Names and places of all camps that stand, for the map. */
  get camps(): { x: number; y: number }[] {
    return this.bands.filter((b) => b.kind === 'camp' && this.stands(b.camp.id)).map((b) => ({ x: b.camp.at[0], y: b.camp.at[1] }));
  }
}

/** Once in a while the ground opens somewhere, and what comes out is not a wolf. */
export class Incursion {
  private wave: Actor[] = [];
  private begun = false;
  private over = false;
  private rest = 0;
  constructor(private readonly s: Story, private readonly threats: Threats, private readonly state: OpenState) {}
  get here(): boolean {
    return this.state.rift?.area === this.s.world.map.data.id && !this.over;
  }
  /** The waves of demons, one after the other. */
  tick(): void {
    const r = this.state.rift;
    const { world: w, screen } = this.s;
    if (!r || !this.here) return;
    const R = openRules.rift;
    const [x, y] = r.at;
    const far = Math.hypot(w.hero.x - x, w.hero.y - y);
    w.lamps = [{ x, y, z: 0.4, r: 9, colour: 0xff2a48, power: 1 }, { x, y, z: 2, r: 4, colour: 0xff8a5a, power: 1 }];
    if (w.ticks % 14 === 0 && far < 30) w.emit({ type: 'spell', x: x + w.rng.range(-1.2, 1.2), y: y + w.rng.range(-0.9, 0.9), r: 0.7, element: 'fire', big: false });
    this.s.gauges = this.begun ? [{ id: 'rift', label: t('gauge.rift'), share: Math.max(0, 1 - r.wave / R.waves.length), tone: 'hunt', text: `${Math.min(R.waves.length, r.wave + 1)}/${R.waves.length}` }] : [];
    if (!this.begun) {
      if (far > 13) return;
      this.begun = true;
      screen.horn(false);
      screen.roar();
      screen.news(t('rift.begin'), t('rift.begin.line'), true);
      this.rest = 1.2;
    }
    this.wave = this.wave.filter((a) => a.alive && !a.gone);
    if (this.wave.length) {
      this.rest = 2.2;
      // Nobody walks away from it for long
      if (far > 40) {
        for (const a of this.wave) a.gone = true;
        this.wave = [];
        this.begun = false;
        this.s.gauges = [];
      }
      return;
    }
    if ((this.rest -= TICK) > 0) return;
    const now = R.waves[r.wave];
    if (!now) return this.close(true);
    r.wave++;
    w.emit({ type: 'blast', x, y, r: 2.6, big: true });
    w.emit({ type: 'shake', power: 5 });
    const level = Math.max(R.level[0]!, Math.min(R.level[1]!, w.hero.level + R.over));
    let i = 0;
    for (const [kind, n] of Object.entries(now)) for (let k = 0; k < (n as number); k++) {
      const a = i++ * 2.4;
      const d = w.spawn(kind, x + Math.cos(a) * (1 + (i % 4) * 0.8), y + Math.sin(a) * (0.8 + (i % 4) * 0.6), { level, health: R.strong, lead: R.lead, rush: R.rush });
      d.alert = true;
      this.wave.push(d);
    }
  }
  private close(won: boolean): void {
    const { world: w, screen } = this.s;
    const r = this.state.rift!;
    this.over = true;
    this.s.gauges = [];
    w.lamps = [];
    this.state.rift = null;
    if (!won) return;
    this.state.closed++;
    w.emit({ type: 'spell', x: r.at[0], y: r.at[1], r: 4, element: 'holy', big: true });
    screen.news(t('rift.end'), t('rift.end.line'), true);
    const p = { x: r.at[0], y: r.at[1] };
    this.threats.chest(`rift-${this.state.closed}`, p, 2, true);
    w.marks = w.marks.filter((m) => m.kind !== 'danger');
    this.state.keep(this.s.flags);
  }
  /** Opens a new one somewhere when it is time, and closes the old one. Returns the area of a new one. */
  static season(state: OpenState, now: number, areas: Record<string, Dangers>, roll: () => number, here: string): string | null {
    const R = openRules.rift;
    if (state.rift && now > state.rift.until) state.rift = null;
    if (state.rift || now < state.nextRift) return null;
    const list = Object.entries(areas).filter(([, a]) => a.rifts?.length);
    // Never under the feet of the hero
    const other = list.filter(([id]) => id !== here);
    const [area, a] = (other.length ? other : list)[Math.floor(roll() * (other.length || list.length))]!;
    state.rift = { area, at: a.rifts![Math.floor(roll() * a.rifts!.length)]!, until: now + R.lasts, wave: 0 };
    state.nextRift = now + R.every[0]! + roll() * (R.every[1]! - R.every[0]!);
    return area;
  }
}
