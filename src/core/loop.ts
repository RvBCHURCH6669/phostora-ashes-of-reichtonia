/** Runs the game logic at a fixed 60 updates per second, and draws as often as the screen allows. */
export const TICK = 1 / 60;
const MAX_TICKS_PER_FRAME = 5;

export class Loop {
  fps = 60;
  private last = 0;
  private owed = 0;
  private running = false;

  constructor(
    private readonly tick: () => void,
    private readonly draw: (alpha: number, dt: number) => void,
    private readonly fail: (error: unknown) => void,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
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
      return;
    }
    requestAnimationFrame(this.frame);
  };
}
