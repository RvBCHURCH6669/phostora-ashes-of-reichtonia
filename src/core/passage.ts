/** From here on the player is told that something is slow, and may try again. In seconds. */
export const SLOW = 16;

/**
 * Times the way from one part of the story to the next: the fade to black, the drawing of the figures, building the
 * map, and the first picture. Every passage is written to the console, so a slow or stuck one can be found again.
 */
export class Passage {
  private from = '';
  private began = 0;
  private last = 0;
  private steps: string[] = [];
  /** Seconds without a picture. Time in a hidden tab does not count. */
  private dark = 0;
  private told = false;
  running = false;

  constructor(private readonly slow: (what: string) => void) {}

  begin(what: string): void {
    this.from = what;
    this.began = this.last = performance.now();
    this.steps = [];
    this.dark = 0;
    this.told = false;
    this.running = true;
  }
  /** Something is done. Its time goes on the list. */
  step(name: string): void {
    if (!this.running) return;
    const now = performance.now();
    this.steps.push(`${name} ${Math.round(now - this.last)} ms`);
    this.last = now;
  }
  /** Something large is being drawn, piece by piece. That is slow, but it is not stuck. */
  moved(): void {
    if (this.dark < SLOW) this.dark = Math.max(0, this.dark - 1);
  }
  /** With every picture that is drawn. */
  tick(dt: number): void {
    if (!this.running) return;
    this.dark += dt;
    if (this.told || this.dark < SLOW) return;
    this.told = true;
    console.warn(`[passage] ${this.from}: no picture after ${SLOW} s. So far: ${this.steps.join(', ') || 'nothing'}`);
    this.slow(this.from);
  }
  /** The player sees the new place. */
  done(): void {
    if (!this.running) return;
    this.running = false;
    const all = Math.round(performance.now() - this.began);
    console.info(`[passage] ${this.from}: ${this.steps.join(', ')}. ${(all / 1000).toFixed(1)} s in all`);
  }
  /** Given up, for example because the player went back to the title. */
  stop(): void {
    this.running = false;
  }
}
