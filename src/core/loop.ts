import { frameCap } from './settings';

/** Runs the game logic at a fixed 60 updates per second. Pictures come as often as the screen allows, or as often as the player wants. */
export const TICK = 1 / 60;
const MAX_TICKS_PER_FRAME = 5;

export class Loop {
  fps = 60;
  private last = 0;
  private owed = 0;
  private running = false;
  /** When the last picture was drawn, while the number of pictures is held down. */
  private shown = 0;
  /** The time between two pictures the screen could show. Worked out from the fastest ones seen lately. */
  private beat = 1 / 60;

  constructor(
    private readonly tick: () => void,
    private readonly draw: (alpha: number, dt: number) => void,
    private readonly fail: (error: unknown) => void,
  ) {}

  /** How many pictures a second there could be right now: the player's limit, or what the screen can do. */
  get target(): number {
    const cap = frameCap();
    const screen = 1 / this.beat;
    return cap ? Math.min(cap, screen) : screen;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = this.shown = performance.now();
    this.was = this.last;
    requestAnimationFrame(this.frame);
  }
  private was = 0;
  /** Something broke. Once it has been dealt with, `start` goes on. */
  get stopped(): boolean {
    return !this.running;
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    // What the screen itself can do
    const gap = (now - this.was) / 1000;
    this.was = now;
    if (gap > 0.002) this.beat = gap < this.beat ? this.beat + (gap - this.beat) * 0.2 : Math.min(1 / 24, this.beat + (gap - this.beat) * 0.002);
    const cap = frameCap();
    if (cap) {
      // A little early is on time: a screen with 60 pictures a second never hits 33.3 milliseconds exactly
      const wait = 1000 / cap;
      if (now - this.shown < wait - Math.min(4, this.beat * 500)) return;
      this.shown = Math.max(this.shown + wait, now - wait);
    }
    // A hidden tab or a slow phone must not make the game jump forward.
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (dt > 0) this.fps += (1 / dt - this.fps) * 0.05;
    this.owed += dt;
    try {
      let n = 0;
      while (this.owed >= TICK && n++ < MAX_TICKS_PER_FRAME) {
        this.tick();
        this.owed -= TICK;
      }
      if (this.owed >= TICK) this.owed = 0;
      this.draw(this.owed / TICK, dt);
    } catch (error) {
      this.running = false;
      this.fail(error);
    }
  };
}
