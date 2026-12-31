import { settings } from '../core/settings';

export type Click = 'tap' | 'move' | 'page' | 'open' | 'close' | 'no' | 'learn' | 'forget' | 'coin';
/** Each sound is a few short notes: when, how high, how long, how loud, and what shape. */
const NOTES: Record<Click, [at: number, hz: number, to: number, long: number, loud: number, wave: OscillatorType][]> = {
  tap: [[0, 340, 190, 0.05, 0.5, 'triangle'], [0.004, 1900, 900, 0.018, 0.12, 'square']],
  move: [[0, 620, 540, 0.025, 0.16, 'triangle']],
  page: [[0, 240, 150, 0.07, 0.4, 'triangle'], [0.03, 420, 300, 0.06, 0.22, 'triangle']],
  open: [[0, 196, 200, 0.12, 0.4, 'triangle'], [0.05, 294, 300, 0.14, 0.34, 'triangle']],
  close: [[0, 294, 280, 0.09, 0.32, 'triangle'], [0.05, 196, 180, 0.12, 0.34, 'triangle']],
  no: [[0, 150, 120, 0.09, 0.5, 'square'], [0.09, 118, 95, 0.11, 0.4, 'square']],
  learn: [[0, 392, 392, 0.3, 0.4, 'triangle'], [0.07, 494, 494, 0.3, 0.36, 'triangle'], [0.14, 587, 587, 0.34, 0.36, 'triangle'], [0.21, 784, 784, 0.6, 0.42, 'sine']],
  forget: [[0, 587, 560, 0.2, 0.3, 'triangle'], [0.09, 440, 420, 0.22, 0.3, 'triangle'], [0.18, 294, 270, 0.5, 0.36, 'triangle']],
  coin: [[0, 1240, 1240, 0.05, 0.22, 'square'], [0.05, 1660, 1660, 0.16, 0.2, 'square']],
};

/** The small sounds of the menus: wood, metal and paper, made from a few notes. */
export class Clicks {
  /** How many of each were played, for the tests. */
  readonly played: Partial<Record<Click, number>> = {};
  private last = 0;
  constructor(private readonly context: () => AudioContext | null) {}

  play(id: Click): void {
    this.played[id] = (this.played[id] ?? 0) + 1;
    const c = this.context();
    const loud = settings.master * settings.effects * 0.22;
    if (!c || c.state !== 'running' || loud <= 0) return;
    // A highlight that races along a row should not rattle
    if (id === 'move' && c.currentTime - this.last < 0.045) return;
    this.last = c.currentTime;
    for (const [at, hz, to, long, k, wave] of NOTES[id]) {
      const t = c.currentTime + at;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(hz, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + long);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud * k), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + long);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + long + 0.02);
    }
  }

  /** Every button on the page makes a sound when it is pressed, and a very quiet one when the highlight reaches it by key or controller. */
  listen(root: HTMLElement): void {
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || b.dataset.quiet) return;
      this.play(b.getAttribute('aria-disabled') === 'true' ? 'no' : b.getAttribute('role') === 'tab' ? 'page' : 'tap');
    }, true);
    root.addEventListener('focusin', (e) => {
      if ((e.target as HTMLElement).matches('button:focus-visible, input[type=range]:focus-visible')) this.play('move');
    });
  }
}
