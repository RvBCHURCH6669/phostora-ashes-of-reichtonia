/** The wind over the whole country. It turns slowly, falls asleep and comes back in gusts, and everything that is light follows it. */
class Wind {
  time = 0;
  /** Which way it blows, from -1 (to the left) to 1. */
  way = 1;
  /** From 0, still, to 1, a storm. */
  power = 0.5;
  /** More wind than usual, for a fire that feeds itself. */
  extra = 0;

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    this.way = Math.max(-1, Math.min(1, Math.sin(t * 0.021 + 0.7) * 1.6));
    this.power = Math.min(1, 0.34 + 0.22 * Math.sin(t * 0.083) + 0.16 * Math.sin(t * 0.21 + 2) + this.extra);
  }
  /** How far something bends here and now, from -1 to 1. Gusts run over the country as waves. */
  at(x: number, y: number, seed = 0): number {
    const t = this.time;
    const gust = Math.sin(x * 0.19 * this.way + y * 0.07 - t * (1.1 + this.power * 1.3)) * 0.5 + 0.5;
    const own = Math.sin(t * (1.7 + (seed % 1) * 1.1) + seed * 6.3);
    return this.way * this.power * (0.25 + 0.75 * gust) + own * 0.16 * (0.4 + this.power);
  }
}
export const wind = new Wind();
