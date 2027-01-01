/** Timers that stand still while the game is paused. Unlike the ones of the page, they can never fire into a menu. */
export class Later {
  private list: { left: number; act: () => void }[] = [];

  /** Runs `act` after so many seconds of the game. Returns a way to call it off. */
  in(seconds: number, act: () => void): () => void {
    const one = { left: seconds, act };
    this.list.push(one);
    return () => void (this.list = this.list.filter((x) => x !== one));
  }
  tick(dt: number): void {
    for (const one of [...this.list]) {
      if ((one.left -= dt) > 0 || !this.list.includes(one)) continue;
      this.list = this.list.filter((x) => x !== one);
      one.act();
    }
  }
  clear(): void {
    this.list = [];
  }
}
