import { barks, bosses, enemies, need, tuning, type Element, type GearData, type SpellData } from '../core/data';
import type { Intent } from '../core/input';
import { TICK } from '../core/loop';
import { Rng } from '../core/rng';
import { settings, type Point } from '../core/settings';
import { clamp, SQUASH, turnTo } from '../core/space';
import { Actor, type Seat } from '../entities/actor';
import { fair, makeBrain } from '../entities/brains';
import '../entities/legion';
import '../entities/outlaws';
import outlaws from '../../data/outlaws.json';
import { Companion } from '../entities/allies';
import { Hero } from '../entities/hero';
import { makePet, rise } from '../entities/pets';
import type { GameMap } from '../world/map';
import { Flow } from '../world/flow';
import { afterArmour } from './stats';
import { afflict, paceOf, stun, tickStatus } from './status';
import { spill, tickDrops, type Drop } from './loot';
import { tickHazards, warning, type Hazard, type NewWarning, type Warning } from './hazards';

export interface Hit {
  amount: number;
  /** Where the blow came from, for knockback. */
  x: number;
  y: number;
  knock: number;
  by: Actor | null;
  crit?: boolean;
  /** Small repeated damage, such as standing in fire. */
  quiet?: boolean;
  kind?: Element;
  /** Goes straight through armour. */
  pierce?: boolean;
  /** Too big for any shield. Fire and magic never stop at one anyway. */
  unblockable?: boolean;
}

export interface Shot {
  kind: 'arrow' | 'bolt' | 'fire' | 'feather' | 'note';
  /** Fire bursts where it lands and burns everyone this close. */
  blast: number;
  big: boolean;
  element: Element;
  spell: SpellData | null;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  left: number;
  damage: number;
  knock: number;
  by: Actor;
  /** Shot from the top of a wall: it flies over whatever stands below. */
  high?: boolean;
  team: Actor['team'];
  /** Goes through this many more bodies. */
  through?: number;
  /** Leaves a wound that bleeds. */
  cut?: { power: number; time: number };
}
/** A piece of ground that shines for a while: holy ground, or the place something is about to fall on. */
export interface Zone {
  x: number;
  y: number;
  r: number;
  left: number;
  life: number;
  colour: number;
  kind: 'holy' | 'aim';
}

/** Things that happened this update. Drawing, sound and the interface react to them. */
export type WorldEvent =
  | { type: 'hit'; target: Actor; amount: number; crit: boolean; quiet: boolean; x: number; y: number; angle: number; mine?: boolean }
  | { type: 'swing'; actor: Actor; angle: number; dir: number; reach: number; heavy: boolean }
  | { type: 'shoot'; x: number; y: number; angle: number; kind: Shot['kind']; element?: Element }
  /** A class ability was used. */
  | { type: 'power'; id: string; actor: Actor }
  /** An ability wants its little menu. */
  | { type: 'menu'; slot: 0 | 1 }
  /** Magic that bursts, in the colours of its element. */
  | { type: 'spell'; x: number; y: number; r: number; element: Element; big: boolean }
  /** Lightning, a ray of frost, or healing light between two places. */
  | { type: 'arc'; x: number; y: number; tx: number; ty: number; element: Element; straight: boolean; wide?: number }
  | { type: 'roots'; x: number; y: number; r: number }
  | { type: 'soak'; actor: Actor; left: number }
  | { type: 'miss'; actor: Actor }
  | { type: 'rest' }
  /** Dust from the ceiling, a hole in it, and a weapon lying on the floor (or picked up, when x is not a number). */
  | { type: 'dust'; x: number; y: number }
  /** Dust as high as a house, which rolls over the ground. */
  | { type: 'cloud'; x: number; y: number; r: number; vx: number; vy: number; life: number }
  | { type: 'crash'; x: number; y: number }
  /** Somebody steps or falls into water. */
  | { type: 'splash'; x: number; y: number; power: number }
  | { type: 'weapon'; x: number; y: number }
  /** Something burning comes down from a roof and lands after `time` seconds. What is left of it stays. */
  /** Somebody throws something small, such as a flask, from one place and height to another. */
  | { type: 'toss'; x: number; y: number; z: number; tx: number; ty: number; tz: number; time: number; /** A figure that flies instead of the flask. */ what?: string }
  /** Blood from a wound that kills: how strong, and which way most of it goes. */
  | { type: 'spurt'; x: number; y: number; z: number; angle: number; power: number }
  | { type: 'fall'; x: number; y: number; time: number; stays: boolean }
  | { type: 'blast'; x: number; y: number; r: number; big: boolean }
  | { type: 'ward'; actor: Actor }
  | { type: 'fallen'; actor: Actor }
  | { type: 'level'; level: number; health: number }
  | { type: 'take'; kind: Drop['kind']; gear: GearData | null; worn: boolean; better: boolean; coins: number; spell?: string; good?: string; n?: number }
  /** There is no room in the bag for this. */
  | { type: 'full'; name: string }
  /** A map was unrolled, or somebody looked down from a tower: this much of the country is known now. */
  | { type: 'reveal'; x: number; y: number; r: number }
  /** Arrows that fall from the sky, or go up into it. */
  | { type: 'rain'; x: number; y: number; r: number; up: boolean }
  | { type: 'shotEnd'; x: number; y: number; angle: number; kind: Shot['kind']; element: Element }
  | { type: 'death'; actor: Actor }
  | { type: 'roll'; actor: Actor }
  /** A shield was in the way: where the blow came from, and whether it was turned back on whoever struck it. */
  | { type: 'block'; actor: Actor; angle: number; parry: boolean }
  /** Something no shield can stop is about to come from this one. */
  | { type: 'danger'; actor: Actor }
  | { type: 'heal'; actor: Actor; amount: number }
  /** `boom`: it is heard as well, from somewhere far above. */
  | { type: 'shake'; power: number; boom?: boolean }
  /** Something grows here that can be taken. */
  | { type: 'glint'; x: number; y: number; kind: string }
  /** One stroke of work: what it sounds like, and what flies. */
  | { type: 'work'; sound: string; kind: string; x: number; y: number }
  /** A small light that drifts in the air for a while. */
  | { type: 'mote'; x: number; y: number; tint: number }
  | { type: 'stomp'; x: number; y: number; r: number }
  | { type: 'burst'; x: number; y: number; r: number }
  | { type: 'flames'; x: number; y: number; angle: number }
  | { type: 'words'; text: string; x: number; y: number; tone: 'gold' | 'blue' | 'white' | 'red' }
  | { type: 'note'; key: string }
  | { type: 'roar'; actor: Actor };

/** Someone who lives here and does not fight. They talk when you come near. */
export interface Folk {
  kind: string;
  x: number;
  y: number;
  angle: number;
  bark: { text: string; left: number } | null;
  quiet: number;
  said: number;
}

/** The three things companions can be told. */
export const COMMANDS = ['attack', 'hold', 'follow'] as const;
export type Command = (typeof COMMANDS)[number];

/** How a demon differs from its kind. */
export interface Tough {
  /** How well it strikes at the place where its prey is going, and how much faster it runs from far away. */
  lead?: number;
  rush?: number;
  health?: number;
  speed?: number;
  damage?: number;
  cooldown?: number;
  /** In the open world everything has a level, and grows with it. */
  level?: number;
}

/** Something lying around that is picked up by walking over it. */
export interface Item {
  x: number;
  y: number;
  r: number;
  act: () => void;
}

/** Something close by that can be used. */
export interface Use {
  x: number;
  y: number;
  r: number;
  /** Key of the word on the button. */
  label: string;
  /** Follows this person around. */
  on?: Actor;
  /** The button has to be held for this many seconds. */
  hold?: number;
  act: () => void;
}
/** A place worth walking to, shown on the small map and above the ground. */
export interface Mark {
  x: number;
  y: number;
  /** `rescue` hangs over a door that can be opened to save somebody. */
  kind: 'village' | 'rescue' | 'house' | 'done' | 'column' | 'task' | 'quest' | 'questEnd' | 'questHere' | 'danger' | 'exit' | 'shop' | 'camp' | 'boss';
  /** What it is about, for the maps. */
  name?: string;
  /** The place is somewhere in this circle, in metres. */
  r?: number;
}
const NOBODY: Intent = { move: { x: 0, y: 0 }, aim: null, block: false, pressed: new Set() };

/** A step on a deck: along it, across it, and around whoever stands there. */
function stroll(a: Actor, s: Seat): void {
  const w = s.walk!;
  // Nobody runs on a deck
  s.u += a.wx * TICK * 0.68;
  s.v -= a.wy * TICK * 0.68;
  for (const [u, v, r] of w.round ?? []) {
    const d = Math.hypot(s.u - u, s.v - v);
    if (d >= r + a.r || d < 1e-4) continue;
    s.u = u + ((s.u - u) / d) * (r + a.r);
    s.v = v + ((s.v - v) / d) * (r + a.r);
  }
  s.u = clamp(s.u, w.u[0], w.u[1]);
  const tight = w.bow ? clamp((s.u - w.bow.from) / (w.u[1] - w.bow.from), 0, 1) * 0.8 : 0;
  s.v = clamp(s.v, w.v[0] + ((w.bow?.v ?? 0) - w.v[0]) * tight, w.v[1] + ((w.bow?.v ?? 0) - w.v[1]) * tight);
}

/** Everything alive in one place, and the rules between them. Knows nothing about drawing. */
export class World {
  readonly actors: Actor[] = [];
  readonly shots: Shot[] = [];
  warnings: Warning[] = [];
  hazards: Hazard[] = [];
  zones: Zone[] = [];
  drops: Drop[] = [];
  readonly folk: Folk[];
  /** True while a boss is raging. The light turns red. */
  fury = false;
  /** A dead boss blows apart over a few seconds before it lets go of its treasure. */
  finale: { actor: Actor; left: number; next: number } | null = null;
  readonly events: WorldEvent[] = [];
  readonly hero: Hero;
  readonly flow: Flow;
  readonly rng: Rng;
  time = 0;
  /** How many fighters this device can take, as a share of what the story asks for. The game lowers it when pictures come too slowly. */
  load = 1;
  /** Counts updates, so that not everybody thinks at the same moment. */
  ticks = 0;
  /** Everyone alive, from left to right. Neighbours are always close together in this list. */
  readonly row: Actor[] = [];
  /** How many demons are winding up a blow right now. */
  striking = 0;
  /** Seconds since an enemy was last near. Saving is allowed when this is long enough. */
  calm = 99;
  /** A very short freeze that makes heavy hits feel heavy. */
  private stop = 0;
  private held0 = -9;
  /** Everything holds its breath for so many updates. Not again at once, or a crowd would turn into glue. */
  /** What was pressed while everything stood still. */
  private readonly kept = new Set<Intent['pressed'] extends ReadonlySet<infer A> ? A : never>();
  get frozen(): boolean {
    return this.stop > 0;
  }
  pause(updates: number): void {
    if (updates <= this.stop || this.time - this.held0 < tuning.feel.gap) return;
    this.stop = updates;
    this.held0 = this.time;
  }
  private nextId = 1;
  god = false;
  /** The ranger's animal. */
  pet: Actor | null = null;
  /** Campfires, where you can rest. */
  readonly fires: Point[];
  /** Things and people the hero can use when close: talk, open, pick up. */
  uses: Use[] = [];
  /** Doors of houses one can go into. Anything else close by comes first. */
  doors: Use[] = [];
  /** The leaves of a pool: `up` is how far each of them has come up, `to` where it is going. Nobody can fall off them. */
  readonly pads: { x: number; y: number; r: number; up: number; to: 0 | 1 }[] = [];
  /** The water where the lady of Stillmere is at home. */
  pool: { x: number; y: number; rx: number; ry: number } | null = null;
  /** The edge of a fight that cannot be left: a thin line on the ground, in this colour. */
  ring: { x: number; y: number; rx: number; ry: number; tint: number } | null = null;
  /** A curtain of rain, from 0 to 1. It hides half of what the ground would say. */
  veil = 0;
  /** What the camera looks at instead of the hero. */
  lookAt: Point | null = null;
  /** A wall of hellfire across the whole place that creeps south. Everybody north of it burns. */
  front: { y: number; damage: number; every: number; next: number } | null = null;
  /** Where the hero has to go. An arrow shows it, wherever it is. */
  beacon: Point | null = null;
  private scorch(): void {
    const f = this.front;
    if (!f || (f.next -= TICK) > 0) return;
    f.next = f.every;
    for (const a of this.actors) if (a.alive && a.team !== 'demon' && !a.riding && !a.untouchable && a.y < f.y) this.strike(a, { amount: f.damage, x: a.x, y: a.y - 1, knock: 5, by: null, quiet: a !== this.hero, kind: 'fire' });
  }
  /** The hour of the day, from 0 (midnight) to 1. The game tells it every moment. */
  day = 0.4;
  /** What the next command to the companions will be. */
  command: Command = 'attack';
  /** Everybody who takes commands. */
  crew(): Actor[] {
    return this.actors.filter((a) => a.alive && a.brain instanceof Companion);
  }
  nextCommand(): void {
    this.command = COMMANDS[(COMMANDS.indexOf(this.command) + 1) % COMMANDS.length]!;
  }
  /** Gives the command. Returns false if it makes no sense right now. */
  giveCommand(): boolean {
    const crew = this.crew();
    const h = this.hero;
    if (!crew.length || !h.alive) return false;
    const target = this.command === 'attack' ? (this.aimed(h, h.angle, 14, 70) ?? this.nearestFoe(h, 14)) : null;
    if (this.command === 'attack' && !target) return false;
    for (const a of crew) {
      const mind = a.brain as Companion;
      mind.told = target ? { kind: 'attack', target } : this.command === 'hold' ? { kind: 'hold', at: { x: a.x, y: a.y } } : null;
    }
    return true;
  }
  /** The fight is on top of a city wall. */
  wallTop = false;
  /** In the dark the hero carries a torch: how far it shines, in metres. */
  torch: { r: number } | null = null;
  /** Seconds left of the small sun out of a scroll. */
  lanternLeft = 0;
  /** Lights the story has lit. */
  lamps: { x: number; y: number; z: number; r: number; colour: number; power: number }[] = [];
  /** During a scene the hero does only what the story says. */
  scene = false;
  /** A place where nobody fights. The story can change it, for places that are quiet by day only. */
  quietPlace = false;
  /** Peace right now: a quiet place, and no demon anywhere in it. */
  peace = false;
  /** A building, cave or ruin. Dwarves like it here. */
  readonly enclosed: boolean;

  constructor(
    readonly map: GameMap,
    seed: number,
    hero: Hero,
  ) {
    this.rng = new Rng(seed);
    this.hero = hero;
    hero.id = this.nextId++;
    this.actors.push(hero);
    this.flow = new Flow(map);
    this.fires = map.data.objects.filter((o) => o.type === 'campfire');
    this.enclosed = !map.data.grow && !map.data.outdoors;
    this.peace = this.quietPlace = map.data.peaceful === true;
    hero.sheath = this.peace ? 1 : 0;
    if (hero.who.job === 'ranger') this.callPet();
    this.folk = map.data.objects.filter((o) => o.type === 'trader').map((o) => ({ kind: o.type, x: o.x, y: o.y, angle: Math.PI / 2, bark: null, quiet: 5, said: 0 }));
  }

  /** The ranger's animal comes. If there was another one, it goes back to the woods. */
  callPet(): void {
    const { hero } = this;
    if (this.pet) this.actors.splice(this.actors.indexOf(this.pet), 1);
    this.pet = makePet(hero.who.path || 'wolf', hero.level);
    this.pet.id = this.nextId++;
    this.pet.put(hero.x + 1, hero.y + 0.6);
    this.actors.push(this.pet);
  }

  get inCombat(): boolean {
    // A boss that is awake is a fight, however far away it stands
    return this.calm < tuning.combat.calmAfter || !!this.boss();
  }
  get level(): (typeof tuning.difficulty)['normal'] {
    return tuning.difficulty[settings.difficulty];
  }
  /** Everybody demons may go for, and every demon that is up: worked out once per update, for the many who search. */
  hunted: Actor[] = [];
  hunters: Actor[] = [];
  foes(): Actor[] {
    return this.actors.filter((a) => a.team === 'demon' && a.alive);
  }
  friends(): Actor[] {
    return this.actors.filter((a) => a.team === 'hero' && a.alive);
  }
  boss(): Actor | null {
    return this.actors.find((a) => a.boss && a.alive) ?? null;
  }
  /** True beside a campfire, once the fight is over. */
  get canRest(): boolean {
    return this.calm > 1.5 && this.hero.alive && this.fires.some((f) => Math.hypot(f.x - this.hero.x, f.y - this.hero.y) < 2.4);
  }
  /** Keys, coins and other things of the story. Nobody has to press anything for them. */
  items: Item[] = [];
  private gather(): void {
    const h = this.hero;
    if (this.scene || !h.alive) return;
    for (const i of this.items) {
      if (Math.hypot(i.x - h.x, i.y - h.y) > i.r) continue;
      this.items = this.items.filter((o) => o !== i);
      i.act();
      return;
    }
  }
  /** When something was used last, so one press never counts twice. */
  usedAt = -9;
  /** A horde that is only there to be seen: it stands around this place, closer than anybody would like, and leaves a circle free. */
  horde: { x: number; y: number; from: number; to: number; n: number; south: boolean } | null = null;
  /** Parts of the city the demons hold, as rings around a middle. The maps show them in red. */
  taken: { x: number; y: number; from: number; to: number }[] = [];
  /** Places the hero may want to walk to. */
  marks: Mark[] = [];
  /** How far a button that has to be held has come, from 0 to 1. */
  held = 0;
  private holding: { use: Use; time: number } | null = null;
  /** Counts how long the button is held down beside something heavy, or somebody who is down. */
  private press(intent: Intent): void {
    const use = this.scene ? null : this.use;
    if (!use?.hold || !intent.held) {
      this.holding = null;
      this.held = 0;
      return;
    }
    if (this.holding?.use.label !== use.label || this.holding.use.on !== use.on) this.holding = { use, time: 0 };
    this.holding.time += TICK;
    this.held = Math.min(1, this.holding.time / use.hold);
    if (this.held < 1) return;
    this.holding = null;
    this.held = 0;
    use.act();
  }
  /** A friend who lies on the ground in the middle of a fight. */
  private get fallen(): Actor | null {
    return this.actors.find((a) => a.keeps && !a.alive && a.dead > 0.6 && Math.hypot(a.x - this.hero.x, a.y - this.hero.y) < 1.9) ?? null;
  }
  /** The closest thing that can be used right now. */
  get use(): Use | null {
    if (this.scene || !this.hero.alive) return null;
    let best: Use | null = null;
    let near = Infinity;
    const down = this.fallen;
    if (down) return { x: down.x, y: down.y, r: 1.9, label: 'use.revive', hold: tuning.revive.seconds, act: () => rise(down, this, tuning.revive.health, true) };
    for (const u of this.uses) {
      const d = Math.hypot((u.on?.x ?? u.x) - this.hero.x, (u.on?.y ?? u.y) - this.hero.y);
      if (d > u.r || d > near || (u.on && !u.on.alive)) continue;
      near = d;
      best = u;
    }
    if (!best) for (const u of this.doors) {
      const d = Math.hypot(u.x - this.hero.x, u.y - this.hero.y);
      if (d > u.r || d > near) continue;
      near = d;
      best = u;
    }
    return best ?? (this.canRest ? { x: 0, y: 0, r: 0, label: 'rest.prompt', act: () => this.hero.rest(this) } : null);
  }
  /** Lets a body that was made elsewhere into the world. */
  enter(a: Actor, x: number, y: number): Actor {
    a.id = this.nextId++;
    a.put(x, y);
    this.actors.push(a);
    return a;
  }
  /** Puts somebody into the world: a person of the story, on one side or another. */
  join(kind: string, name: string, team: Actor['team'], x: number, y: number, health: number, brain: Actor['brain'] = null): Actor {
    const a = new Actor(team, kind, name, kind, health, 0.32, 0, 1, 0.25);
    a.id = this.nextId++;
    a.put(x, y);
    a.brain = brain;
    this.actors.push(a);
    return a;
  }

  /** The demon closest to an aim: nearest to the line first, then nearest in distance. */
  aimed(from: Point, angle: number, reach: number, degrees: number): Actor | null {
    let best: Actor | null = null;
    let score = Infinity;
    for (const a of this.actors) {
      if (a.team !== 'demon' || !a.alive) continue;
      const d = a.gap(from.x, from.y);
      const off = Math.abs(turnTo(angle, Math.atan2(a.y - from.y, a.x - from.x)));
      if (d > reach || (off > (degrees * Math.PI) / 180 && d > 0.4)) continue;
      const s = off * 6 + d * 0.5;
      if (s < score && this.map.clearPath(from, a)) {
        score = s;
        best = a;
      }
    }
    return best;
  }
  nearestFoe(from: Point, reach: number, not = new Set<number>()): Actor | null {
    let best: Actor | null = null;
    let near = reach;
    for (const a of this.actors) {
      if (a.team !== 'demon' || !a.alive || not.has(a.id)) continue;
      const d = a.gap(from.x, from.y);
      if (d < near && this.map.clearPath(from, a)) {
        near = d;
        best = a;
      }
    }
    return best;
  }
  heal(who: Actor, amount: number): void {
    const n = Math.min(who.maxHp - who.hp, amount);
    if (!who.alive || n <= 0) return;
    who.hp += n;
    this.emit({ type: 'heal', actor: who, amount: Math.round(n) });
  }

  emit(e: WorldEvent): void {
    this.events.push(e);
  }

  /** Calls in a demon. `more` makes this one tougher or weaker than its kind: 1.5 is half as much again. */
  spawn(id: string, x: number, y: number, more: Tough = {}): Actor {
    const kind = need(enemies, id, 'enemies.csv');
    if (more.level) {
      // The demons of a rift are the ones of the story, and grow more slowly
      const [L, up] = [kind.lead === undefined ? outlaws.demonLevels : outlaws.levels, more.level - 1];
      more = { ...more, health: (more.health ?? 1) * (1 + L.health * up), damage: (more.damage ?? 1) * (1 + L.damage * up) };
    }
    const d = !Object.keys(more).length ? kind : { ...kind, xp: Math.round(kind.xp * (1 + outlaws.levels.xp * ((more.level ?? 1) - 1))), health: Math.round(kind.health * (more.health ?? 1)), speed: kind.speed * (more.speed ?? 1), damage: kind.damage * (more.damage ?? 1), cooldown: kind.cooldown * (more.cooldown ?? 1), lead: more.lead ?? kind.lead, rush: more.rush ?? kind.rush };
    const a = new Actor('demon', d.id, d.name, this.rng.pick(d.figures), d.health, d.radius, d.length, d.weight, d.armour, d);
    a.level = more.level ?? 0;
    a.id = this.nextId++;
    a.put(x, y);
    a.angle = Math.atan2(this.hero.y - y, this.hero.x - x);
    a.brain = makeBrain(d, this.rng);
    this.map.collide(a, a.r);
    this.actors.push(a);
    return a;
  }

  /** Puts somebody on top of the wall that is here. */
  lift(a: Actor): Actor {
    a.z = this.map.rise(a.x, a.y, 9);
    return a;
  }
  /** A free spot at a comfortable distance from the hero. */
  spotNear(p: Point, from: number, to: number, r: number): Point {
    for (let i = 0; i < 40; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const d = this.rng.range(from, to);
      const q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      if ((p as { z?: number }).z! > 1.9 && this.map.fort) {
        // On top of a wall: anywhere on its walk
        if (this.map.rise(q.x, q.y, 9) > 1.9) return q;
        continue;
      }
      if (this.map.blocks(q.x, q.y) || !this.map.clearPath(p, q)) continue;
      const moved = { ...q };
      if (!this.map.collide(moved, r)) return q;
    }
    return { x: p.x, y: p.y };
  }

  warn(w: NewWarning): Warning {
    const made = warning(w);
    this.warnings.push(made);
    if (made.unblockable && made.owner && made.owner.team === 'demon') this.emit({ type: 'danger', actor: made.owner });
    return made;
  }

  /** Lands a blow. Works out armour, blocking, difficulty and knockback. Returns the damage done. */
  strike(target: Actor, hit: Hit): number {
    if (!target.alive) return 0;
    // Whatever the hero helped to kill is worth something
    if (target.poor && hit.by && (hit.by === this.hero || hit.by === this.pet)) target.poor = false;
    const isHero = target === this.hero;
    if (target.untouchable) return 0;
    const kind = hit.kind ?? 'blow';
    if (target.ward) {
      if (!hit.quiet) this.emit({ type: 'ward', actor: target });
      return 0;
    }
    const angle = Math.atan2(target.y - hit.y, target.x - hit.x);
    let amount = hit.amount * this.rng.range(0.9, 1.1);
    // Whoever was mocked, or clawed in the eyes, hits softly for a while
    const weak = hit.quiet ? undefined : hit.by?.on.get('weakened');
    if (weak) {
      amount *= 1 - weak.power;
      if (--weak.count <= 0) hit.by!.on.delete('weakened');
    }
    const G = this.hero.talents;
    if (hit.by && hit.by !== this.hero && hit.by.team === 'hero') amount *= hit.by === this.pet ? G.more('pet.power') : G.more('pack');
    if (!isHero && target.team === 'hero') amount *= G.less('packguard');
    if (isHero) {
      if (!hit.quiet && this.hero.powers.slips(this)) {
        this.emit({ type: 'miss', actor: target });
        return 0;
      }
      amount *= this.hero.powers.taken(this, kind);
    }
    if (target.team === 'hero') amount *= this.level.enemyDamage * (this.hero.sheltered(target) ? 1 - tuning.sameLand.less : 1);
    if (!hit.quiet && !hit.pierce && target.brain?.guard) amount *= target.brain.guard(target, angle + Math.PI);
    if (target.stunned > 0) amount *= 1 + (bosses[target.kind]?.stunBonus ?? 0.5);
    let knock = hit.knock;
    if (isHero && !hit.quiet && !hit.pierce && !hit.unblockable && kind === 'blow') {
      const B = tuning.block;
      const how = this.hero.tryBlock(this, angle + Math.PI);
      if (how === 'block' || how === 'parry') {
        // Nothing gets through. Both of them feel it in their arms
        const parry = how === 'parry';
        target.kx += Math.cos(angle) * knock * 0.3;
        target.ky += Math.sin(angle) * knock * 0.3;
        const a = hit.by;
        if (a?.alive && !a.boss && !a.riding && a.gap(target.x, target.y) < B.reach) {
          const push = (parry ? B.parryPush : B.push) / a.weight;
          a.kx -= Math.cos(angle) * push;
          a.ky -= Math.sin(angle) * push;
          if (parry) stun(this, a, B.parryStagger);
        }
        this.emit({ type: 'block', actor: target, angle: angle + Math.PI, parry });
        target.alert = true;
        return 0;
      }
      if (how === 'dull') {
        amount *= 1 - B.reduction;
        knock *= 0.35;
      }
    }
    amount = Math.max(1, Math.round(hit.pierce ? amount : afterArmour(amount, target.armour * (1 - (hit.by?.data?.pierce ?? 0)))));
    if (isHero && this.god) amount = 0;
    if (target.shell > 0 && amount > 0) {
      const soaked = Math.min(target.shell, amount);
      target.shell -= soaked;
      amount -= soaked;
      this.emit({ type: 'soak', actor: target, left: target.shell });
    }
    target.hp -= amount;
    // In a great battle only the hero's own blows flash
    if (this.actors.length < 46 || isHero || hit.by === this.hero) target.flash = hit.quiet ? 0.08 : 0.14;
    const push = knock / target.weight;
    target.kx += Math.cos(angle) * push;
    target.ky += Math.sin(angle) * push;
    this.emit({ type: 'hit', target, amount, crit: hit.crit ?? false, quiet: hit.quiet ?? false, x: target.x, y: target.y, angle, mine: isHero || (!!hit.by && (hit.by === this.hero || hit.by === this.pet)) });
    if (!hit.quiet) {
      if (isHero) this.emit({ type: 'shake', power: clamp(amount / 9, 1.2, 5) });
      if (hit.crit && hit.by === this.hero) this.pause(tuning.feel.crit);
      else if (isHero && amount > this.hero.maxHp * tuning.feel.hard) this.pause(tuning.feel.hurt);
    }
    target.alert = true;
    if (amount > 0) target.brain?.hurt?.(target, this, amount);
    const gives = hit.quiet ? null : hit.by?.data?.gives;
    if (gives && kind === 'blow' && amount > 0 && this.rng.chance(gives.chance)) afflict(this, target, gives.status, gives.seconds, gives.power * (target.team === 'hero' ? this.level.enemyDamage : 1), hit.by);
    if (target.hp <= 0 && !(isHero && this.hero.powers.cheats(this))) this.kill(target);
    // Whoever hits the hero feels some of it as well
    if (isHero && !hit.quiet && amount > 0 && hit.by?.alive && hit.by !== target && G.gives('thorns')) this.strike(hit.by, { amount: (amount * G.gives('thorns')) / 100 + 1, x: target.x, y: target.y, knock: 1, by: target, quiet: true });
    return amount;
  }

  kill(a: Actor): void {
    if (!a.alive) return;
    a.hp = 0;
    a.dead = 0;
    a.flush = 0;
    a.bark = null;
    a.play('death', 1, true);
    a.ward = null;
    a.on.clear();
    a.stunned = 0;
    if (a.team === 'demon' && a.data && !a.poor && this.hero.alive) {
      this.hero.learn(this, a.data.xp);
      this.hero.powers.killed();
      const reap = this.hero.talents.gives('reap');
      if (reap) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + (this.hero.maxHp * reap) / 100);
    }
    if (!a.boss) {
      this.emit({ type: 'death', actor: a });
      if (a.team === 'demon' && !a.poor) spill(this, a);
      return;
    }
    this.emit({ type: 'fallen', actor: a });
    this.emit({ type: 'shake', power: 7 });
    a.say(this.rng.pick(bosses[a.kind]?.lines.death ?? ['...']), 2.6);
    this.hazards = [];
    this.warnings = [];
    this.stop = 12;
    this.fury = false;
    this.finale = { actor: a, left: 2.6, next: 0.4 };
    // Whatever followed it dies with it
    for (const b of this.foes()) this.kill(b);
  }

  tick(intent: Intent, touch: boolean): void {
    if (this.stop > 0) {
      this.stop--;
      // Button presses during the freeze are kept, not lost.
      for (const a of intent.pressed) this.kept.add(a);
      return;
    }
    if (this.kept.size) {
      intent = { ...intent, pressed: new Set([...this.kept, ...intent.pressed]) };
      this.kept.clear();
    }
    this.time += TICK;
    this.lanternLeft = Math.max(0, this.lanternLeft - TICK);
    this.ticks++;
    this.lineUp();
    for (const a of this.actors) {
      a.px = a.x;
      a.py = a.y;
      a.clipT += TICK * a.clipSpeed;
      a.flash = Math.max(0, a.flash - TICK);
      a.stunned = Math.max(0, a.stunned - TICK);
      if (a.bark && (a.bark.left -= TICK) <= 0) a.bark = null;
      a.inspired = Math.max(0, a.inspired - TICK);
      if (a.lured && (a.lured.left -= TICK) <= 0) a.lured = null;
      if ((a.shellLeft -= TICK) <= 0) a.shell = 0;
      if (!a.alive) {
        a.dead += TICK;
        // Whoever dies in the air comes down
        if (a.z > 0 && !a.riding) a.z = Math.max(0, a.z - TICK * 7);
      }
      else if (a.on.size) tickStatus(this, a);
    }
    if (this.hero.alive) this.hero.control(this, this.scene ? NOBODY : intent, touch);
    for (const a of this.actors) {
      if (!a.riding) continue;
      if (a.riding.walk && !this.scene) stroll(a, a.riding);
      a.x = a.riding.ship.x + a.riding.u;
      a.y = a.riding.ship.y - a.riding.v;
      a.z = a.riding.high;
      a.wx = a.wy = a.kx = a.ky = 0;
    }
    this.hunted.length = this.hunters.length = 0;
    for (const a of this.actors) {
      if (fair(a)) this.hunted.push(a);
      else if (a.team === 'demon' && a.dead < 0) this.hunters.push(a);
    }
    this.peace = this.quietPlace && !(this.map.data.open ? this.hunters.some((a) => a.alert || a.gap(this.hero.x, this.hero.y) < 14) : this.hunters.length);
    this.flow.aim(this.hero, this.time);
    this.striking = 0;
    for (const a of this.row) if (a.brain?.striking && a.mark === this.hero) this.striking++;
    for (const a of this.row) {
      if (!a.brain || !a.alive) continue;
      if (a.stunned > 0 && !a.boss) {
        a.wx = a.wy = 0;
        a.play('hurt');
        continue;
      }
      const fear = a.on.get('feared');
      if (fear) {
        this.flee(a, fear.from ?? this.hero, (a.data?.speed ?? 4) * 1.05);
        continue;
      }
      // Small demons decide 30 times a second and keep walking in between. Nobody can tell, and crowds cost half as much.
      if (a.brain.everyOther && (this.ticks + a.id) % 2) continue;
      a.wx = a.wy = 0;
      a.brain.think(a, this);
    }
    this.move();
    this.fly();
    for (const p of this.pads) p.up += (p.to - p.up) * 0.07;
    tickHazards(this, TICK);
    for (const z of this.zones) z.left -= TICK;
    if (this.zones.length) this.zones = this.zones.filter((z) => z.left > 0);
    tickDrops(this);
    this.finish();
    this.scorch();
    this.watch();
    this.gather();
    this.press(this.hero.alive ? intent : NOBODY);
    this.chat();
    // The dead lie there for a while, then sink away.
    for (let i = this.actors.length - 1; i >= 0; i--) if (this.actors[i]!.gone || ((this.actors[i]!.team === 'demon' || this.actors[i]!.team === 'wild') && this.actors[i]!.dead > 6)) this.actors.splice(i, 1);
  }

  /** Bursts run over the body of a dead boss, faster and faster, until it comes apart. */
  private finish(): void {
    const f = this.finale;
    if (!f) return;
    const a = f.actor;
    f.left -= TICK;
    f.next -= TICK;
    if (f.next <= 0 && f.left > 0.3) {
      f.next = 0.12 + f.left * 0.12;
      a.flash = 0.12;
      this.emit({ type: 'blast', x: a.x + this.rng.range(-2, 2), y: a.y + this.rng.range(-1.6, 1.6), r: this.rng.range(1.2, 2), big: false });
      this.emit({ type: 'shake', power: 3 });
    }
    if (f.left > 0) return;
    this.finale = null;
    a.dead = 99;
    this.emit({ type: 'blast', x: a.x, y: a.y, r: 5, big: true });
    this.emit({ type: 'death', actor: a });
    this.emit({ type: 'shake', power: 9 });
    spill(this, a);
  }

  private lineUp(): void {
    const row = this.row;
    row.length = 0;
    for (const a of this.actors) {
      if (!a.alive) {
        a.wx = a.wy = 0;
        continue;
      }
      row.push(a);
    }
    row.sort((a, b) => a.x - b.x);
    for (let i = 0; i < row.length; i++) row[i]!.order = i;
  }

  /** Up and down steps. Whatever is higher than a knee has to be walked around. */
  private climb(a: Actor, x: number, y: number): void {
    const { map } = this;
    const from = map.rise(x, y, a.z);
    // Whoever has not moved, and stands on the ground, stays there
    if (a.x === x && a.y === y && a.z === from) return;
    const steep = (px: number, py: number): boolean => Math.abs(map.rise(px, py, a.z) - from) > 0.62;
    if (steep(a.x, a.y)) {
      if (!steep(a.x, y)) a.y = y;
      else if (!steep(x, a.y)) a.x = x;
      else [a.x, a.y] = [x, y];
    }
    if (a.gliding) return;
    const to = map.rise(a.x, a.y, a.z);
    a.z = Math.abs(to - a.z) < 0.004 ? to : a.z + (to - a.z) * 0.3;
  }

  private move(): void {
    const live = this.row.filter((a) => a.alive);
    let widest = 0;
    for (const a of live) widest = Math.max(widest, a.r + a.length / 2);
    for (const a of this.actors) {
      const wades = !a.riding && !a.aloft && a.z <= 0.1 && this.map.wades(a.x, a.y);
      const pace = paceOf(a) * (wades ? 0.62 : 1);
      if (wades && Math.hypot(a.wx, a.wy) > 0.5 && (this.ticks + a.id * 7) % 17 === 0 && Math.hypot(a.x - this.hero.x, a.y - this.hero.y) < 16) this.emit({ type: 'splash', x: a.x, y: a.y, power: a.r > 0.6 ? 1.4 : 0.6 });
      const [x, y] = [a.x, a.y];
      a.x += (a.wx * pace + a.kx) * TICK;
      a.y += (a.wy * pace + a.ky) * TICK;
      if (this.map.uneven && !a.riding) this.climb(a, x, y);
      const drag = Math.exp(-9 * TICK);
      a.kx *= drag;
      a.ky *= drag;
    }
    // Bodies push each other apart, so a crowd surrounds you and never stacks up.
    for (let i = 0; i < live.length; i++) {
      const a = live[i]!;
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j]!;
        // The list runs left to right, so nobody further along can touch this one either.
        if (b.x - a.x > a.r + a.length / 2 + widest + 0.5) break;
        if (a.ghost || b.ghost || a.riding || b.riding) continue;
        const reach = a.r + b.r + (a.length + b.length) / 2;
        if (Math.abs(a.x - b.x) > reach || Math.abs(a.y - b.y) > reach) continue;
        const long = a.length >= b.length ? a : b;
        const small = long === a ? b : a;
        const over = small.r - long.gap(small.x, small.y);
        if (over <= 0) continue;
        let dx = small.x - long.x;
        let dy = small.y - long.y;
        if (long.length > 0) {
          const c = Math.cos(long.angle);
          const s = Math.sin(long.angle);
          const k = clamp(dx * c + dy * s, -long.length / 2, long.length / 2);
          dx -= c * k;
          dy -= s * k;
        }
        const d = Math.hypot(dx, dy);
        if (d < 1e-4) {
          dx = Math.cos(small.id);
          dy = Math.sin(small.id);
        } else {
          dx /= d;
          dy /= d;
        }
        const total = small.weight + long.weight;
        const push = Math.min(over, 0.14);
        // Friends step aside for the hero, who could otherwise be walled in behind a line of guards
        const lead = small === this.hero ? small : long === this.hero ? long : null;
        const friend = lead === small ? long : small;
        if (lead && friend.team !== 'demon') {
          const way = friend === small ? 0.5 : -0.5;
          friend.x += dx * push * way;
          friend.y += dy * push * way;
          continue;
        }
        small.x += dx * push * (long.weight / total);
        small.y += dy * push * (long.weight / total);
        long.x -= dx * push * (small.weight / total);
        long.y -= dy * push * (small.weight / total);
      }
    }
    for (const a of live) if (!a.aloft && !a.riding) this.map.collide(a, a.r, a.gliding);
  }

  private fly(): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!;
      s.px = s.x;
      s.py = s.y;
      s.left -= TICK;
      s.high ??= !!this.map.fort && !s.by.riding && s.by.z > 1.9;
      let gone = s.left <= 0;
      let struck: Actor | null = null;
      // Two small steps, so a fast arrow cannot jump over someone.
      for (let step = 0; step < 2 && !gone; step++) {
        s.x += (s.vx * TICK) / 2;
        s.y += (s.vy * TICK) / 2;
        if (!s.high && this.map.stopsShots(s.x, s.y)) gone = true;
        for (const a of this.actors) {
          if (gone || !a.alive || a.team === s.team || a.team === 'folk' || (a.team === 'wild' && s.by !== this.hero) || a.gap(s.x, s.y) > 0.16) continue;
          if (s.by === this.hero) this.hero.land(this, a, s.damage, s.knock, s.x - s.vx, s.y - s.vy, { element: s.element, spell: s.spell, ranged: true });
          else if (!this.strike(a, { amount: s.damage, x: s.x - s.vx, y: s.y - s.vy, knock: s.knock, by: s.by, kind: s.element })) s.cut = undefined;
          if (s.cut && a.alive) afflict(this, a, 'bleeding', s.cut.time, s.cut.power, s.by);
          struck = a;
          if (s.through) {
            // On to the next one, but not twice through the same body
            s.through--;
            s.damage *= 0.8;
            s.x += (s.vx * TICK) * 1.6 + Math.sign(s.vx) * a.r * 1.6 * Math.abs(Math.cos(Math.atan2(s.vy, s.vx)));
            s.y += (s.vy * TICK) * 1.6 + Math.sign(s.vy) * a.r * 1.6 * Math.abs(Math.sin(Math.atan2(s.vy, s.vx)));
            struck = null;
          } else gone = true;
        }
      }
      if (gone) {
        if (s.blast > 0) this.blast(s, struck);
        else this.emit({ type: 'shotEnd', x: s.x, y: s.y, angle: Math.atan2(s.vy, s.vx), kind: s.kind, element: s.element });
        this.shots.splice(i, 1);
      }
    }
  }

  /** Fire spreads where it lands. Everyone near the one who was hit burns for half as much. */
  private blast(s: Shot, struck: Actor | null): void {
    if (s.element === 'fire') this.emit({ type: 'blast', x: s.x, y: s.y, r: s.blast, big: s.big });
    else this.emit({ type: 'spell', x: s.x, y: s.y, r: s.blast, element: s.element, big: s.big });
    if (s.big) this.emit({ type: 'shake', power: 2.2 });
    for (const a of this.actors) {
      if (a === struck || !a.alive || a.team === s.team || a.team === 'folk' || a.team === 'wild' || a.gap(s.x, s.y) > s.blast) continue;
      this.hero.splash(this, a, s.damage * 0.5, s.knock * (s.big ? 1.6 : 0.7), s.x, s.y, { element: s.element, spell: s.spell, ranged: true, echo: true });
    }
  }

  /** Keeps track of whether a fight is going on, and lets demons shout. */
  private watch(): void {
    const near = this.actors.some((a) => a.team === 'demon' && a.alive && (a.boss || (a.alert && Math.hypot(a.x - this.hero.x, a.y - this.hero.y) < 16)));
    this.calm = near ? 0 : this.calm + TICK;
    // Animals and companions get up again once it is quiet
    if (this.calm > 3) for (const a of this.actors) if (!a.alive && (a === this.pet || a.keeps)) rise(a, this, 0.6);
  }

  private chat(): void {
    for (const f of this.folk) {
      f.quiet -= TICK;
      if (f.bark && (f.bark.left -= TICK) <= 0) f.bark = null;
      if (Math.hypot(f.x - this.hero.x, f.y - this.hero.y) > 4) continue;
      f.angle = Math.atan2(this.hero.y - f.y, this.hero.x - f.x);
      const lines = barks[f.kind];
      if (f.quiet > 0 || !lines || this.calm < 2) continue;
      f.bark = { text: lines[f.said++ % lines.length]!, left: 4 };
      f.quiet = 9;
    }
  }

  /** Runs away from someone, blind to everything else. */
  flee(a: Actor, from: Point, speed: number): void {
    const angle = Math.atan2(a.y - from.y, a.x - from.x) + Math.sin(this.time * 7 + a.id) * 0.5;
    a.wx = Math.cos(angle) * speed;
    a.wy = Math.sin(angle) * speed;
    a.angle = angle;
    a.ghost = false;
    a.play(a.length > 0 ? 'run' : 'walk', 1.5);
  }

  /** Demons notice someone by sight or when a friend shouts. */
  notice(a: Actor, h: Actor): boolean {
    if (a.alert) return true;
    const range = tuning.combat.noticeRange * (h === this.hero ? this.hero.powers.stealth : 1);
    if (h.alive && Math.hypot(h.x - a.x, h.y - a.y) < range && this.map.clearPath(a, h)) {
      a.alert = true;
      const lines = barks[a.kind];
      if (lines && this.rng.chance(0.35)) a.say(this.rng.pick(lines));
      for (const b of this.actors) if (b.team === a.team && Math.hypot(b.x - a.x, b.y - a.y) < 6) b.alert = true;
    }
    return a.alert;
  }

  /** Screen direction to ground direction. */
  static ground(p: Point): number {
    return Math.atan2(p.y / SQUASH, p.x);
  }
}
