import { tuning } from '../core/data';
import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { t } from '../core/strings';
import type { Actor, Brain } from '../entities/actor';
import type { World } from '../combat/world';
import type { City } from '../world/city';
import { lostAfter } from '../world/lost';
import type { Script, Story } from './story';

// What falls stays fallen. Rings the demons have taken are shut off from the rest of the city: their gates are blocked, their
// walls cannot be walked on, and what lives behind them is much stronger than anything the hero has fought. Only a mission
// opens a way in, and after it the way is shut again. Which rings are lost after which night stands in tuning.json.

const F = tuning.fallen;
const RAD = Math.PI / 180;

export interface Gate { id: string; wall: string; bearing: number; x: number; y: number; ring: string }

/** Walks to and fro behind the wall, where everybody can see it. It is only there to be seen. */
class Prowl implements Brain {
  private way = 1;
  private wait = 0;
  constructor(private readonly path: readonly Point[], private at: number) {}
  think(self: Actor, world: World): void {
    if ((this.wait -= TICK) > 0) return self.play('idle');
    const to = this.path[this.at]!;
    const d = Math.hypot(to.x - self.x, to.y - self.y);
    if (d < 0.4) {
      if (!this.path[this.at + this.way]) this.way = -this.way;
      this.at += this.way;
      if (world.rng.chance(0.4)) this.wait = world.rng.range(0.6, 2.4);
      return;
    }
    self.angle = Math.atan2(to.y - self.y, to.x - self.x);
    self.wx = Math.cos(self.angle) * 1.5;
    self.wy = Math.sin(self.angle) * 1.5;
    self.play('walk', 0.8);
  }
}

/** The lost part of the city, and the line that divides it from what is left. */
export class Fallen {
  readonly rings: string[];
  readonly gates: Gate[] = [];
  /** A mission is on: the gate it uses is open, and nobody is pulled back. */
  mission = false;
  private readonly seen: Actor[] = [];
  private stay = 0;

  constructor(private readonly s: Story, private readonly city: City) {
    const { fort } = city;
    this.rings = lostAfter(city.night);
    fort.shut.clear();
    fort.lost.clear();
    for (const id of this.rings) {
      fort.lost.add(id);
      const ring = fort.rings.find((r) => r.id === id)!;
      const wall = fort.walls.find((w) => w.to === ring.from);
      // Between two lost rings nobody has to block anything
      const behind = fort.rings.find((r) => wall && r.to === wall.from);
      if (!wall || (behind && this.rings.includes(behind.id))) continue;
      for (const g of wall.gates) this.gates.push({ id: `${wall.id}:${g}`, wall: wall.id, bearing: g, ring: id, ...fort.at((wall.from + wall.to) / 2, g * RAD) });
    }
    // Everybody can see on the map what is gone
    s.world.taken = this.rings.map((id) => fort.rings.find((r) => r.id === id)!).map((r) => ({ x: fort.cx, y: fort.cy, from: r.from, to: r.to }));
  }

  private lock(g: Gate, shut: boolean): void {
    const { fort } = this.city;
    const wall = fort.walls.find((w) => w.id === g.wall)!;
    if (shut) fort.shut.add(g.id);
    else fort.shut.delete(g.id);
    // The squares in the passage are stone now, for everybody who looks for a way
    const half = fort.plan.gate / 2 + 0.5;
    for (let y = Math.floor(g.y - 5); y <= g.y + 5; y++) for (let x = Math.floor(g.x - 5); x <= g.x + 5; x++) {
      const q = fort.polar(x + 0.5, y + 0.5);
      if (q.r < wall.from || q.r > wall.to || Math.abs(Math.atan2(Math.sin(q.a - g.bearing * RAD), Math.cos(q.a - g.bearing * RAD))) * q.r > half) continue;
      this.s.world.map.setCell(x, y, shut ? 'rampart' : 'road');
    }
    this.s.screen.doors(g.id, shut, 'taken');
  }

  /** Shuts every way into the lost rings, and puts up the warnings. */
  close(): void {
    const { s } = this;
    const { world: w } = s;
    if (!F.locked) return;
    for (const g of this.gates) {
      this.lock(g, true);
      if (!w.marks.some((m) => m.kind === 'danger' && m.x === g.x)) w.marks.push({ x: g.x, y: g.y, kind: 'danger', name: t('fallen.mark') });
    }
  }
  /** One gate opens for a mission. */
  open(id: string): void {
    const g = this.gates.find((q) => q.id === id);
    if (g) this.lock(g, false);
    this.mission = true;
  }
  /** Is this place in the hands of the demons? */
  taken(x: number, y: number): boolean {
    const r = this.city.fort.section(x, y)?.ring.id;
    return !!r && this.rings.includes(r);
  }

  /** A pack of them, as strong as they are out there. */
  pack(at: Point, n: number, spread = 2.4): Actor[] {
    const { world: w } = this.s;
    return Array.from({ length: n }, () => {
      const p = w.spotNear(at, 0.4, spread, 0.4);
      return w.spawn(w.rng.pick(F.kinds), p.x, p.y, { health: F.health, damage: F.damage, speed: F.speed });
    });
  }

  /** Runs along with the day: warnings at the gates, shapes behind them, and a hand on the collar of whoever got through. */
  *watch(home: Point): Script {
    const { s, city } = this;
    const { world: w, screen } = s;
    const h = w.hero;
    const { fort } = city;
    const most = F.seen[settings.quality];
    let told = '';
    let next = 0;
    if (!this.rings.length || !F.locked) return;
    while (true) {
      yield;
      if (this.mission || w.scene) {
        for (const a of this.seen.splice(0)) a.gone = true;
        continue;
      }
      if (this.taken(h.x, h.y)) {
        // Nobody belongs here without a reason
        if ((this.stay += TICK) < F.grace) continue;
        this.stay = 0;
        w.scene = true;
        screen.black(t('fallen.back'));
        yield* s.wait(2);
        h.put(home.x, home.y);
        h.z = 0;
        screen.black(null);
        w.scene = false;
        continue;
      }
      this.stay = 0;
      if ((next -= TICK) > 0) continue;
      next = 0.4;
      const near = this.gates.reduce<Gate | null>((best, g) => (Math.hypot(g.x - h.x, g.y - h.y) < Math.hypot((best?.x ?? 1e6) - h.x, (best?.y ?? 1e6) - h.y) ? g : best), null)!;
      const far = Math.hypot(near.x - h.x, near.y - h.y);
      if (far < 6.5 && told !== near.id) {
        told = near.id;
        screen.news(t('fallen.title'), t('fallen.line'), true);
      } else if (far > 16) told = '';
      if (far > F.near) {
        for (const a of this.seen.splice(0)) a.gone = true;
      } else if (!this.seen.length) {
        const ring = fort.rings.find((r) => r.id === near.ring)!;
        const r = ring.from + 5;
        for (let i = 0; i < most; i++) {
          const path = Array.from({ length: 5 }, (_, k) => fort.at(r + (i % 3) * 1.6, near.bearing * RAD + ((k - 2) * 3.4 + (i - most / 2) * 2.1) / r)).filter((p) => !w.map.blocks(p.x, p.y));
          if (path.length < 2) continue;
          const at = Math.floor(w.rng.next() * path.length);
          const a = w.join(F.kinds[i % F.kinds.length]!, '', 'folk', path[at]!.x, path[at]!.y, 60, new Prowl(path, at));
          a.ghost = a.untouchable = true;
          this.seen.push(a);
        }
      }
    }
  }
}

/** Day 20: four sacks of barley lie in the lost ring, and the people behind the wall are boiling leather. */
export function barley(s: Story, fallen: Fallen, sergeant: Actor, home: Point): void {
  const { world: w, flags } = s;
  const B = F.barley;
  const gate = fallen.gates.find((g) => g.bearing === 90);
  if (!gate || flags.barley === 2) return;
  const mark = { x: sergeant.x, y: sergeant.y, kind: 'task' as const };
  w.marks.push(mark);
  const use = { x: sergeant.x, y: sergeant.y, r: 1.8, label: 'use.talk', on: sergeant, act: () => s.meanwhile((function* (): Script {
    yield* s.talk('day20_barley');
    if (flags.barley !== 1) return;
    w.uses = w.uses.filter((u) => u !== use);
    w.marks = w.marks.filter((m) => m !== mark);
    yield* fetch(s, fallen, gate, home, B);
    s.chat(sergeant, 'day20_barley_after');
  })()) };
  w.uses.push(use);
}

function* fetch(s: Story, fallen: Fallen, gate: Gate, home: Point, B: typeof F.barley): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  const goal = s.goal;
  const { beacon } = w;
  const uses = w.uses;
  const out = { x: gate.x, y: gate.y + 5 };
  // ---- Out through the gate
  w.scene = true;
  screen.black('');
  yield* s.wait(1);
  fallen.open(gate.id);
  w.uses = [];
  w.beacon = null;
  w.quietPlace = false;
  h.put(out.x, out.y);
  h.z = 0;
  h.angle = Math.PI / 2;
  if (w.pet) w.pet.put(out.x + 1, out.y);
  const packs = B.packs.flatMap(([x, y, n]) => fallen.pack({ x: x!, y: y! }, Math.max(1, Math.round(n! * F.each[settings.quality]))));
  let got = 0;
  const signs = B.sacks.map(([x, y]) => {
    const p = w.map.blocks(x!, y!) ? w.spotNear({ x: x!, y: y! }, 0.5, 4, 0.4) : { x: x!, y: y! };
    const m = { x: p.x, y: p.y, kind: 'house' as const, name: t('fallen.sack') };
    w.marks.push(m);
    s.item(p.x, p.y, 1.3, () => {
      got++;
      w.marks = w.marks.filter((q) => q !== m);
      w.emit({ type: 'words', text: t('fallen.got', { n: got, all: B.sacks.length }), x: h.x, y: h.y, tone: 'gold' });
    });
    return m;
  });
  screen.music('midstad_siege');
  s.aim('goal.barley');
  yield* s.wait(0.2);
  screen.black(null);
  w.scene = false;
  screen.news(t('fallen.title'), t('fallen.go'), true);
  // ---- Everything out here is stronger than you. The way back is always open
  let left = B.seconds;
  let warned = false;
  let away = false;
  yield* s.until(() => {
    left -= TICK;
    away ||= h.y > gate.y + 7.5;
    if (got === B.sacks.length) w.beacon = { x: gate.x, y: gate.y + 1.6 };
    if (left < 14 && !warned) {
      warned = true;
      screen.horn();
      screen.news(t('fallen.horn'), t('fallen.horn.line'));
      w.beacon = { x: gate.x, y: gate.y + 1.6 };
    }
    return (away && h.y < gate.y + 2.4 && Math.abs(h.x - gate.x) < 3.4) || left <= 0 || !h.alive;
  });
  if (!h.alive) return;
  // ---- And back in. Behind the hero the gate is blocked again
  const late = left <= 0;
  w.scene = true;
  screen.black(late ? t('fallen.dragged') : '');
  yield* s.wait(late ? 2.6 : 1);
  for (const a of packs) a.gone = true;
  w.items = [];
  w.marks = w.marks.filter((m) => !signs.includes(m as (typeof signs)[number]));
  w.hazards = [];
  w.warnings = [];
  w.shots.length = 0;
  h.put(home.x, home.y);
  h.on.clear();
  h.angle = -Math.PI / 2;
  if (w.pet) w.pet.put(home.x + 1, home.y);
  fallen.mission = false;
  fallen.close();
  w.quietPlace = true;
  w.uses = uses;
  w.beacon = beacon;
  s.goal = goal;
  flags.barley = 2;
  flags.supplies = Number(flags.supplies ?? 0) + got * B.supplies;
  h.coins += got * B.coins;
  h.learn(w, got * B.xp);
  screen.music('midstad');
  s.mark(s.place);
  yield* s.wait(0.3);
  screen.black(null);
  w.scene = false;
  screen.news(t(got ? 'fallen.done' : 'fallen.none'), t('fallen.done.line', { n: got, all: B.sacks.length }));
}
