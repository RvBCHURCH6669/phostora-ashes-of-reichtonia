import type { Character } from '../core/character';
import { handheld } from '../core/settings';
import { doJob, type Done, type Job } from './jobs';

interface Wait {
  job: Job;
  /** Still wanted? A picture nobody waits for any more is not drawn. */
  wanted: () => boolean;
  give: (done: Done[Job['kind']] | null) => void;
}
interface Hand {
  worker: Worker;
  busy: Wait | null;
}

/** How long workers wait for the next order, in milliseconds. On the local server it takes them very long to come back. */
const IDLE = import.meta.env.DEV ? 120000 : 15000;

/**
 * Draws figures in the background, on a few processor cores at once, so the game never stands still for it.
 * Where workers are not allowed the same work happens on the page itself, in small bites.
 */
class Studio {
  private hands: Hand[] | null = null;
  private readonly urgent: Wait[] = [];
  private readonly later: Wait[] = [];
  private inline = false;

  figure(who: string | Character, thin: boolean): Promise<Done['figure']> {
    return this.ask({ kind: 'figure', who, thin }, () => true, false) as Promise<Done['figure']>;
  }
  portrait(who: Character, size: number, whole: boolean, wanted: () => boolean): Promise<Done['portrait'] | null> {
    return this.ask({ kind: 'portrait', who, size, whole }, wanted, false) as Promise<Done['portrait'] | null>;
  }
  stand(job: Extract<Job, { kind: 'stand' }>, wanted: () => boolean): Promise<Done['stand'] | null> {
    return this.ask(job, wanted, true) as Promise<Done['stand'] | null>;
  }

  reel(job: Omit<Extract<Job, { kind: 'reel' }>, 'kind'>, wanted: () => boolean = () => true): Promise<Done['reel'] | null> {
    return this.ask({ kind: 'reel', ...job }, wanted, false) as Promise<Done['reel'] | null>;
  }
  house(plan: Extract<Job, { kind: 'house' }>['plan']): Promise<Done['house']> {
    return this.ask({ kind: 'house', plan }, () => true, false) as Promise<Done['house']>;
  }
  country(map: string, night: number, open: boolean, x: number, y: number, w: number, h: number, coarse: number): Promise<Done['country']> {
    return this.ask({ kind: 'country', map, night, open, x, y, w, h, coarse }, () => true, false) as Promise<Done['country']>;
  }
  walls(night: number, from: number, to: number): Promise<Done['walls']> {
    return this.ask({ kind: 'walls', night, from, to }, () => true, false) as Promise<Done['walls']>;
  }
  ground(night: number, x: number, y: number, w: number, h: number, coarse: number, map?: string): Promise<Done['ground']> {
    return this.ask({ kind: 'ground', map, night, x, y, w, h, coarse }, () => true, false) as Promise<Done['ground']>;
  }

  private ask(job: Job, wanted: () => boolean, urgent: boolean): Promise<Done[Job['kind']] | null> {
    return new Promise((give) => {
      (urgent ? this.urgent : this.later).push({ job, wanted, give });
      this.next();
    });
  }

  private hire(): Hand[] {
    if (typeof Worker === 'undefined') return [];
    // One core stays free for the game itself, and a second one on a computer that has many
    const cores = navigator.hardwareConcurrency || 4;
    // On the local server every worker loads all files one by one, so there are fewer of them
    const n = Math.max(1, import.meta.env.DEV || handheld() ? Math.min(4, cores - 1) : Math.min(6, cores - (cores > 5 ? 2 : 1)));
    const hands: Hand[] = [];
    try {
      for (let i = 0; i < n; i++) {
        const hand: Hand = { worker: new Worker(new URL('./painter.ts', import.meta.url), { type: 'module' }), busy: null };
        hand.worker.onmessage = (e: MessageEvent<Done[Job['kind']]>) => {
          const w = hand.busy;
          hand.busy = null;
          w?.give(e.data);
          this.next();
        };
        hand.worker.onerror = () => {
          // This worker cannot run: do its job here and go on without it
          const w = hand.busy;
          hand.worker.terminate();
          this.hands = this.hands!.filter((x) => x !== hand);
          if (w) this.urgent.unshift(w);
          this.next();
        };
        hands.push(hand);
      }
    } catch {
      // Not allowed here
    }
    return hands;
  }

  /** Lets go of every worker and starts again with new ones. What they were drawing is drawn once more. */
  restart(): void {
    for (const hand of this.hands ?? []) {
      hand.worker.onmessage = hand.worker.onerror = null;
      hand.worker.terminate();
      if (hand.busy) this.urgent.unshift(hand.busy);
    }
    this.hands = null;
    if (this.urgent.length + this.later.length) this.next();
  }

  private take(): Wait | null {
    for (;;) {
      const w = this.urgent.shift() ?? this.later.shift();
      if (!w) return null;
      if (w.wanted()) return w;
      w.give(null);
    }
  }

  private next(): void {
    this.hands ??= this.hire();
    if (!this.hands.length) {
      if (!this.inline) void this.byHand();
      return;
    }
    for (const hand of this.hands) {
      if (hand.busy) continue;
      const w = this.take();
      if (!w) break;
      hand.busy = w;
      hand.worker.postMessage(w.job);
    }
    this.closing();
  }

  private clock = 0;
  /** Every worker keeps whole cities in its head, and together that is more than the game itself needs. When nothing has been asked for a while they go home. */
  private closing(): void {
    clearTimeout(this.clock);
    const quiet = (): boolean => !this.urgent.length && !this.later.length && !this.hands?.some((h) => h.busy);
    if (quiet()) this.clock = self.setTimeout(() => void (quiet() && this.restart()), IDLE);
  }

  private async byHand(): Promise<void> {
    this.inline = true;
    let since = performance.now();
    for (let w = this.take(); w; w = this.take()) {
      w.give(doJob(w.job));
      if (performance.now() - since > 12) {
        await new Promise((r) => setTimeout(r));
        since = performance.now();
      }
    }
    this.inline = false;
  }
}

export const studio = new Studio();
