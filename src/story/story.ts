import { cast } from '../core/cast';
import { TICK } from '../core/loop';
import type { Point } from '../core/settings';
import { t } from '../core/strings';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import type { Flags, Line } from './talk';

export type Script = Generator<void, void, void>;

/** What the story can ask of the screen. */
export interface Screen {
  /** Opens a talk. The world waits until it is over. */
  talk(lines: readonly Line[], over: () => void): void;
  /** A black screen with a few words, or null to lift it. */
  black(words: string | null): void;
  /** Black bars above and below, as in a play. */
  film(on: boolean): void;
  hint(key: string | null): void;
  save(place: string): void;
  /** On to the next part of the story. */
  go(area: string, place: string): void;
  end(): void;
  gate(squares: Point[]): void;
  /** How far the sky has torn open, for windows and light. */
  torn(k: number): void;
  music(id: string): void;
  news(title: string, line: string): void;
  /** Moves a large thing of the scenery, such as the ship. */
  move(id: string, dx: number, dy: number): void;
  sails(id: string, set: boolean): void;
}

/** One chapter: a script that runs a step with every update of the game. `from` is the checkpoint to start at. */
export type Chapter = (s: Story) => Script;

/** Runs a chapter, and offers it everything a scene needs. */
export class Story {
  goal = '';
  finished = false;
  readonly wave = 0;
  private script: Script | null = null;
  private readonly extras: Script[] = [];
  private talking = false;
  /** The player does not want to watch: a film hurries to its end. */
  skipped = false;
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

  *wait(seconds: number, each?: (left: number) => void): Script {
    for (let left = seconds; left > 0 && !this.skipped; left -= TICK) {
      each?.(left);
      yield;
    }
  }
  *until(done: () => boolean): Script {
    while (!done()) yield;
  }
  near(x: number, y: number, r: number): boolean {
    return Math.hypot(this.world.hero.x - x, this.world.hero.y - y) < r;
  }

  // ---- Words ----

  *talk(id: string): Script {
    const lines = this.lines[id];
    if (!lines) throw new Error(`The dialogue files have no talk called "${id}".`);
    this.talking = true;
    this.world.scene = true;
    this.screen.talk(lines, () => {
      this.talking = false;
      this.world.scene = false;
    });
    yield;
  }
  /** Somebody who can be spoken to when you stand beside them. */
  chat(a: Actor, id: string, label = 'use.talk'): void {
    const use = { x: a.x, y: a.y, r: 1.7, label, on: a, act: () => this.meanwhile(this.talk(id)) };
    this.world.uses.push(use);
  }
  offer(x: number, y: number, r: number, label: string, act: () => void): { stop: () => void } {
    const use = { x, y, r, label, act };
    this.world.uses.push(use);
    return { stop: () => void (this.world.uses = this.world.uses.filter((u) => u !== use)) };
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
  *lead(a: Actor, way: readonly Point[], speed: number): Script {
    const mind = a.brain;
    a.brain = null;
    for (const p of way) {
      let patience = 12;
      if (this.skipped) a.put(p.x, p.y);
      while (a.alive && Math.hypot(p.x - a.x, p.y - a.y) > 0.25 && (patience -= TICK) > 0) {
        const angle = Math.atan2(p.y - a.y, p.x - a.x);
        const v = Math.min(speed, Math.hypot(p.x - a.x, p.y - a.y) * 8);
        a.wx = Math.cos(angle) * v;
        a.wy = Math.sin(angle) * v;
        a.angle = angle;
        a.play('walk', speed / 3.2);
        yield;
      }
    }
    a.wx = a.wy = 0;
    a.play('idle');
    a.brain = mind;
  }
  /** Turns the camera to a place for a while. */
  look(at: Point | null): void {
    this.world.lookAt = at;
  }
  shake(power: number): void {
    this.world.emit({ type: 'shake', power });
  }
}
