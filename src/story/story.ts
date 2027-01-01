import { cast } from '../core/cast';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import type { FilmId } from '../film/projector';
import { t } from '../core/strings';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import type { Station } from '../open/gather';
import type { Inmate } from './indoors';
import type { Flags, Line } from './talk';

export type Script = Generator<void, void, void>;

/** What the story can ask of the screen. */
export interface Screen {
  /** Opens a talk. The world waits until it is over. */
  talk(lines: readonly Line[], over: () => void, auto?: boolean): void;
  /** A black screen with a few words, or null to lift it. */
  black(words: string | null): void;
  /** Black bars above and below, as in a play. */
  film(on: boolean): void;
  hint(key: string | null): void;
  /** Saves by itself. With `area` the save goes on in the next part of the story. */
  save(place: string, area?: string): void;
  /** On to the next part of the story. */
  go(area: string, place: string, film?: boolean): void;
  end(): void;
  gate(squares: Point[]): void;
  /** How far the sky has torn open, for windows and light. */
  torn(k: number): void;
  music(id: string): void;
  /** `done`: something that was asked for is finished. */
  news(title: string, line: string, loud?: boolean, done?: boolean): void;
  /** A small card for something that was found. The words are keys in data/strings.json. */
  card(icon: string, title: string, line: string): void;
  /** Moves a large thing of the scenery, such as the ship. */
  move(id: string, dx: number, dy: number): void;
  sails(id: string, set: boolean): void;
  /** Words under the picture, spoken by somebody the camera does not show. */
  caption(key: string | null): void;
  /** Pulls back over the burning city, then brings the title. Calls back when all of it is over. */
  outro(over: () => void): void;
  /** Brings down a building that has a name in the map file, or sets it on fire (`burn` 1). */
  wreck(id: string, burn?: number): void;
  /** The camera rises until it sees `far` times as much. 1 is the usual height. */
  zoom(far: number, seconds: number): void;
  /** Shows what a people offers. Calls back with true when the hero stands with them. */
  side(id: string, over: (chosen: boolean) => void): void;
  /** Down to the great map on the table. It fills the screen until the player has seen enough. */
  atlas(at: Point, over: () => void): void;
  /** Opens a trader's table. */
  shop(kind: 'smith' | 'healer' | 'supplies' | 'seer', over: () => void): void;
  /** A workbench, a forge, a table with glasses, or a pot over a fire. */
  craft(at: Station, over: () => void): void;
  /** Something that can be gathered is there again, or has just been taken. */
  node(id: number, full: boolean): void;
  /** Draws the hero again, in what they wear now. */
  redress(): void;
  /** The old flags burn, and new ones fall down where they hung. `kind` picks the flags of one people. */
  banners(state: 'burn' | 'new', kind?: string): void;
  /** A horn, a red edge and a few words: they come from this side of the screen. */
  alarm(side: 'left' | 'right' | 'up' | 'down'): void;
  /** The hour of the day where the sun does not move by itself, and how much light is left. `slow` lets it change before everybody's eyes. */
  sky(day: number | null, dim?: number, slow?: boolean): void;
  /** Moves the sun: it is this hour now. */
  hour(day: number): void;
  /** A horn: one close by, or one from far away that changes everything. */
  horn(far?: boolean): void;
  /** The title, what comes next, and who made this. */
  finale(): void;
  /** A heart that can be heard: 0 is silence, 1 is fear. */
  heart(k: number): void;
  /** Begins to draw the next place while this one is still quiet. */
  ahead(area: string): void;
  /** The name of the part of a city the hero has just walked into. */
  place(name: string): void;
  /** Hundreds of throats at once. */
  roar(): void;
  /** Opens or shuts the gate of a great wall. */
  doors(id: string, shut: boolean, how?: 'oak' | 'taken'): void;
  /** Hooves and wheels in a hurry: 0 is silence, 1 runs for its life. */
  wheels(k: number): void;
  /** Shows one of the great films, from black to black. Calls back when it is over, or when somebody has skipped it. */
  show(film: FilmId, over: () => void): void;
}

/** One chapter: a script that runs a step with every update of the game. `from` is the checkpoint to start at. */
export type Chapter = (s: Story) => Script;

const ERRANDS = new Set(['goal.arrows', 'goal.drag', 'goal.cover', 'goal.through']);
/** Runs a chapter, and offers it everything a scene needs. */
export class Story {
  goal = '';
  /** Numbers under the goal, such as how many were saved. */
  tally: { label: string; n: number; tone: 'good' | 'bad' }[] = [];
  /** Long bars at the top of the screen, such as how near the hunt is. */
  gauges: { id: string; label: string; share: number; tone: 'hunt' | 'life'; text?: string }[] = [];
  finished = false;
  readonly wave = 0;
  private script: Script | null = null;
  private readonly extras: Script[] = [];
  private talking = false;
  /** The player does not want to watch: a film hurries to its end. */
  skipped = false;
  /** What happens to people who were found in a house and brought out of it. Without this they run off by themselves. */
  freed: ((people: readonly Inmate[], at: Point) => void) | null = null;
  /** Everybody the chapter has called in, by a name of its own. */
  readonly who = new Map<string, Actor>();

  constructor(
    readonly world: World,
    readonly screen: Screen,
    readonly flags: Flags,
    /** The checkpoint this run began at, and the last one reached. */
    public place: string,
    private readonly chapter: Chapter,
    private readonly lines: Record<string, Line[]>,
  ) {}

  tick(): void {
    // When a hard blow holds everything still for a moment, the clocks of the story stand as well
    if (this.world.frozen) return;
    if (this.finished || this.talking) return;
    this.script ??= this.chapter(this);
    if (this.script.next().done) this.finished = true;
    for (let i = this.extras.length - 1; i >= 0; i--) if (this.extras[i]!.next().done) this.extras.splice(i, 1);
  }
  /** Lets something else happen at the same time. */
  meanwhile(s: Script): void {
    this.extras.push(s);
  }

  // ---- Waiting ----

  /**
   * Always gives the turn back at least once, also when a film is skipped. Without that, a scene that goes round and
   * round in the background, such as a mason at a wall, would never let go again and the whole game would hang.
   */
  *wait(seconds: number, each?: (left: number) => void): Script {
    let left = seconds;
    do {
      each?.(this.skipped ? 0 : Math.max(0, left));
      yield;
      left -= TICK;
    } while (left > 0 && !this.skipped);
    if (this.skipped) each?.(0);
  }
  /** A great film. The story waits until it is over; the picture is black before and after it. */
  *film(id: FilmId): Script {
    let over = false;
    this.screen.show(id, () => (over = true));
    while (!over) yield;
  }
  *until(done: () => boolean): Script {
    while (!done()) yield;
  }
  near(x: number, y: number, r: number): boolean {
    return Math.hypot(this.world.hero.x - x, this.world.hero.y - y) < r;
  }

  // ---- Words ----

  /** `as` is who speaks the lines of "somebody" this time. */
  *talk(id: string, as = ''): Script {
    const lines = this.lines[id]?.map((l) => (l.who === 'somebody' ? { ...l, who: as } : l));
    if (!lines) throw new Error(`The dialogue files have no talk called "${id}".`);
    this.talking = true;
    this.world.scene = true;
    this.screen.talk(lines, () => {
      this.talking = false;
      this.world.scene = false;
    });
    yield;
  }
  /** A talk inside a film. The world goes on, and the lines follow each other by themselves. */
  *recite(id: string, each?: () => void): Script {
    const lines = this.lines[id];
    if (!lines) throw new Error(`The dialogue files have no talk called "${id}".`);
    let over = false;
    this.screen.talk(lines, () => (over = true), true);
    // Even if nobody is there to answer, a film goes on some time
    let patience = 8 + lines.length * 9;
    while (!over && (patience -= TICK) > 0) {
      each?.();
      yield;
    }
    this.world.scene = true;
  }
  /** A talk that is not in the dialogue files, such as somebody asking for a small favour. */
  *tell(lines: readonly Line[], name = ''): Script {
    this.talking = true;
    this.world.scene = true;
    this.screen.talk(lines.map((l) => (name && l.who ? { ...l, name } : l)), () => {
      this.talking = false;
      this.world.scene = false;
    });
    yield;
  }
  /** The six offers. Returns true in `chosen` when the hero stands with this people. */
  *offerOf(id: string, chosen: (yes: boolean) => void): Script {
    this.talking = true;
    this.world.scene = true;
    this.screen.side(id, (yes) => {
      this.talking = false;
      this.world.scene = false;
      chosen(yes);
    });
    yield;
  }
  /** A trader. The world waits while their table is open. */
  trade(a: Actor, kind: Parameters<Screen['shop']>[0]): void {
    this.world.uses.push({ x: a.x, y: a.y, r: 1.8, label: `use.shop.${kind}`, on: a, act: () => this.shopAt(kind) });
  }
  shopAt(kind: Parameters<Screen['shop']>[0]): void {
    this.talking = true;
    this.world.scene = true;
    this.screen.shop(kind, () => {
      this.talking = false;
      this.world.scene = false;
    });
  }
  craftAt(at: Station): void {
    this.talking = true;
    this.world.scene = true;
    this.screen.craft(at, () => {
      this.talking = false;
      this.world.scene = false;
    });
  }
  /** The map on the council's table can be looked at from here on. */
  atlasAt(at: Point, r: number): void {
    this.world.uses.push({ x: at.x, y: at.y, r, label: 'use.atlas', act: () => {
      this.talking = true;
      this.world.scene = true;
      this.screen.atlas(at, () => {
        this.talking = false;
        this.world.scene = false;
      });
    } });
  }
  /** Everything that runs beside the main thread of the story stops. */
  hush(): void {
    this.extras.length = 0;
    this.gauges = [];
    this.tally = [];
    this.quiet();
    this.world.marks = [];
    this.world.items = [];
    this.world.beacon = null;
    this.world.lookAt = null;
    for (const a of this.world.actors) if (a !== this.world.hero && a !== this.world.pet) a.gone = true;
  }
  /** Somebody who can be spoken to when you stand beside them. */
  chat(a: Actor, id: string, label = 'use.talk'): void {
    const use = { x: a.x, y: a.y, r: 1.7, label, on: a, act: () => this.meanwhile(this.talk(id)) };
    this.world.uses.push(use);
  }
  /** Like chat, but the long talk happens only once. After it there is `again`, if the dialogue files have it. */
  once(a: Actor, id: string, as = ''): void {
    const use = { x: a.x, y: a.y, r: 1.7, label: 'use.talk', on: a, act: (): void => {
      this.world.uses = this.world.uses.filter((u) => u !== use);
      const story = this;
      this.meanwhile((function* (): Script {
        yield* story.talk(id, as);
        story.told.add(id);
        if (story.lines[`${id}_again`]) story.chat(a, `${id}_again`);
      })());
    } };
    this.world.uses.push(use);
  }
  /** Every talk that was opened with `once` and is over. */
  readonly told = new Set<string>();
  offer(x: number, y: number, r: number, label: string, act: () => void): { stop: () => void } {
    const use = { x, y, r, label, act };
    this.world.uses.push(use);
    return { stop: () => void (this.world.uses = this.world.uses.filter((u) => u !== use)) };
  }
  /** Something that is picked up by walking near it. It glints until then. */
  item(x: number, y: number, r: number, act: () => void): void {
    this.world.items.push({ x, y, r, act });
  }
  quiet(): void {
    this.world.uses = [];
  }
  *black(key: string, seconds: number): Script {
    this.world.scene = true;
    this.screen.black(t(key));
    yield* this.wait(seconds);
    this.screen.black(null);
    this.world.scene = false;
    yield* this.wait(0.6);
  }
  aim(key: string): void {
    this.goal = key ? t(key) : '';
    // The quest log remembers every goal once. Small errands in the middle of a fight do not belong there
    const log = String(this.flags.log ?? '').split(',').filter(Boolean);
    if (key && !ERRANDS.has(key) && !log.includes(key)) this.flags.log = [...log, key].join();
  }
  /** A checkpoint. */
  mark(place: string): void {
    this.place = place;
    this.screen.save(place);
  }

  // ---- People ----

  /** Calls somebody in from data/cast.json. */
  call(id: string, who: string, team: Actor['team'], x: number, y: number, health = 60, brain: Actor['brain'] = null): Actor {
    const a = this.world.join(who, cast(who).name, team, x, y, health, brain);
    a.brain = brain;
    this.who.set(id, a);
    return a;
  }
  get(id: string): Actor {
    const a = this.who.get(id);
    if (!a) throw new Error(`Nobody called "${id}" is on stage.`);
    return a;
  }
  /** Walks somebody along a few places. Their own mind waits until they are there. */
  private readonly leads = new Map<Actor, number>();
  private readonly minds = new Map<Actor, NonNullable<Actor['brain']>>();
  *lead(a: Actor, way: readonly Point[], speed: number, step = 'walk'): Script {
    // Whoever is sent somewhere else forgets the way before
    const turn = (this.leads.get(a) ?? 0) + 1;
    this.leads.set(a, turn);
    const mind = this.minds.get(a) ?? a.brain;
    if (mind) this.minds.set(a, mind);
    a.brain = null;
    a.led = true;
    for (const p of way) {
      let patience = 12;
      if (this.skipped) a.put(p.x, p.y);
      while (a.alive && this.leads.get(a) === turn && Math.hypot(p.x - a.x, p.y - a.y) > 0.25 && (patience -= TICK) > 0) {
        const angle = Math.atan2(p.y - a.y, p.x - a.x);
        const v = Math.min(speed, Math.hypot(p.x - a.x, p.y - a.y) * 8);
        a.wx = Math.cos(angle) * v;
        a.wy = Math.sin(angle) * v;
        a.angle = angle;
        a.play(step, speed / (step === 'limp' ? 1.8 : 3.2));
        yield;
      }
    }
    if (this.skipped) yield;
    if (this.leads.get(a) !== turn) return;
    this.minds.delete(a);
    a.led = false;
    a.wx = a.wy = 0;
    a.play('idle');
    a.brain = mind;
  }
  /** Turns the camera to a place for a while. */
  look(at: Point | null): void {
    this.world.lookAt = at;
  }
  /** Tells the player from which side of the screen something is coming. */
  alarm(from: Point): void {
    const eye = this.world.lookAt ?? this.world.hero;
    const dx = from.x - eye.x;
    const dy = (from.y - eye.y) * 1.5;
    this.screen.alarm(Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  }
  shake(power: number): void {
    this.world.emit({ type: 'shake', power });
  }
}
