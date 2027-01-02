import type { Affliction } from '../combat/status';
import type { EnemyData, Status } from '../core/data';
import type { Point } from '../core/settings';
import { toSegment } from '../core/space';
import type { World } from '../combat/world';

/** "folk" are people who do not fight. Demons in the story leave them alone unless told otherwise. */
/** `demon` is everybody who attacks the hero, bandits and wolves too. `wild` are harmless animals. */
export type Team = 'hero' | 'demon' | 'folk' | 'wild';

/** A place on something that moves, such as a ship, a wagon or the top of a wall. */
export interface Seat {
  ship: Point;
  u: number;
  v: number;
  high: number;
  /** Set for whoever may walk about up there: how far, and what stands in the way (u, v and radius). */
  walk?: { u: readonly [number, number]; v: readonly [number, number]; round?: readonly (readonly [number, number, number])[]; /** Toward this end the deck draws in: from here on, to this v. */ bow?: { from: number; v: number } };
}

/** Decides what a creature does. It runs once per game update. */
export interface Brain {
  think(self: Actor, world: World): void;
  /** True while it winds up a blow. */
  readonly striking?: boolean;
  /** Set for simple creatures that only need to decide every other update. */
  readonly everyOther?: boolean;
  /** Called when the creature is hit, so it can flinch or notice you. */
  hurt?(self: Actor, world: World, amount: number): void;
  /** For animals: go for this one. Returns null, or the note that says why not. */
  order?(self: Actor, world: World, target: Actor | null): string | null;
  /** What a blow from this side is still worth. A shield in front makes it less than 1. */
  guard?(self: Actor, from: number): number;
  /** Drops whatever it was about to do, because it was stunned, held or frightened. */
  interrupt?(self: Actor, world: World): void;
}

/** Anyone who can move, fight and die. Distances are in metres, times in seconds. */
export class Actor {
  /** Its number in this world. The world hands these out, so the same seed always plays the same way. */
  id = 0;
  x = 0;
  y = 0;
  /** Where it was one update ago, so drawing can glide between updates. */
  px = 0;
  py = 0;
  /** Height above the ground. */
  z = 0;
  /** Speed from being knocked back. */
  kx = 0;
  ky = 0;
  /** The way it wants to walk this update, in metres per second. */
  wx = 0;
  wy = 0;
  angle = Math.PI / 2;
  hp: number;
  clip = 'idle';
  clipT = 0;
  clipSpeed = 1;
  /** How far the picture is bent right now. Only for drawing. */
  sway = 0;
  /** White flash after a hit, and red flush while winding up a big attack. */
  flash = 0;
  flush = 0;
  /** Seconds left of standing dazed. Everything hurts more. */
  stunned = 0;
  /** Everything that burns, poisons, slows or frightens it right now. */
  readonly on = new Map<Status, Affliction>();
  /** A shell of light that takes blows first. */
  shell = 0;
  shellLeft = 0;
  /** Somebody who stands where no light falls. Only the eyes can be seen. */
  eyes = false;
  /** Nobody can see it. */
  hidden = false;
  /** Flies too high to be touched, or to touch anything. */
  aloft = false;
  /** Stands on a deck: `u` metres from its left end, `v` metres in from its front edge. */
  riding: Seat | null = null;
  /** Does not fight, but the demons go for it all the same. */
  hunted = false;
  /** Which part of its fight a boss has come to, from 0. */
  phase = 0;
  /** In the air: feet and swords do not reach it, arrows and magic do. */
  high = false;
  /** Leaves no experience and no loot behind. */
  poor = false;
  /** How strong it is for its kind. 0 means: exactly as the data files say. */
  level = 0;
  /** One of a great many: it leaves only a few coins and a little life. */
  little = false;
  /** The story walks this one along a way. Its own mind and hands rest until it is there. */
  led = false;
  /** Too frightened to fight right now. Nobody bothers to hunt it. */
  shy = false;
  /** Crosses lava and water for a moment. */
  gliding = false;
  /** Has a shield to raise while waiting. */
  guards = false;
  /** Gets up again after the fight. */
  keeps = false;
  /** Has left the place. */
  gone = false;
  /** Whom it is after right now. */
  mark: Actor | null = null;
  /** Somebody shouted, and it cannot look away for a while. */
  lured: { to: Actor; left: number } | null = null;
  /** Seconds of hearing a bard's song. Everything it can do comes back twice as fast. */
  inspired = 0;
  /** While helpers live, nothing can hurt it. */
  ward: { goal: string; left: number } | null = null;
  /** Seconds since it died, or -1 while alive. */
  dead = -1;
  alert = false;
  /** Its place in the world's left-to-right list, used to find neighbours quickly. */
  order = 0;
  untouchable = false;
  /** Set while it dashes, so it passes through others. */
  ghost = false;
  brain: Brain | null = null;
  bark: { text: string; left: number } | null = null;

  constructor(
    public team: Team,
    readonly kind: string,
    readonly name: string,
    public figure: string,
    public maxHp: number,
    public r: number,
    /** Long beasts are a line, not a dot. This is the length of that line. */
    readonly length = 0,
    readonly weight = 1,
    public armour = 0,
    readonly data: EnemyData | null = null,
  ) {
    this.hp = maxHp;
  }

  get alive(): boolean {
    return this.dead < 0;
  }
  get boss(): boolean {
    return this.data?.brain === 'boss';
  }

  put(x: number, y: number): this {
    this.x = this.px = x;
    this.y = this.py = y;
    return this;
  }

  /** Starts a move from its first frame. Asking for the same move again keeps it running. */
  play(clip: string, speed = 1, restart = false): void {
    if (this.clip !== clip || restart) {
      this.clip = clip;
      this.clipT = 0;
    }
    this.clipSpeed = speed;
  }

  /** Free space between a point and this body. Negative means the point is inside. */
  gap(x: number, y: number): number {
    if (this.length === 0) return Math.hypot(x - this.x, y - this.y) - this.r;
    const ux = (Math.cos(this.angle) * this.length) / 2;
    const uy = (Math.sin(this.angle) * this.length) / 2;
    return toSegment(x, y, this.x - ux, this.y - uy, this.x + ux, this.y + uy) - this.r;
  }

  say(text: string | undefined, seconds = 2): void {
    if (!text) return;
    this.bark = { text, left: seconds };
  }
}
