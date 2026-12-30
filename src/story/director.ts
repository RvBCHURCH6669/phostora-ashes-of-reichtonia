import { encounters, tuning, type Encounter } from '../core/data';
import { TICK } from '../core/loop';
import { settings } from '../core/settings';
import type { World } from '../combat/world';

/** Sends in the waves listed in data/encounters.json, one after another. */
export class Director {
  wave: number;
  goal = '';
  finished = false;
  private wait: number;
  private readonly plan: Encounter | null;
  /** Runs at the start of every wave, so the game can save. */
  onWave: (n: number) => void = () => undefined;
  onDone: (text: string) => void = () => undefined;
  private fighting = false;

  constructor(area: string, wave = 0) {
    this.plan = encounters[area] ?? null;
    this.wave = wave;
    this.wait = this.plan?.waves[wave]?.wait ?? 0;
    this.finished = !this.plan || wave >= this.plan.waves.length;
  }

  tick(world: World): void {
    if (this.finished || !this.plan) return;
    const w = this.plan.waves[this.wave]!;
    if (this.fighting) {
      if (world.foes().length > 0 || world.finale) return;
      this.fighting = false;
      this.wave++;
      this.goal = '';
      const next = this.plan.waves[this.wave];
      if (!next) {
        this.finished = true;
        this.onDone(this.plan.done);
        return;
      }
      this.wait = next.wait;
      const gift = Math.ceil((next.potions ?? 0) * tuning.difficulty[settings.difficulty].potions);
      world.hero.potions += gift;
      this.onWave(this.wave);
      return;
    }
    if ((this.wait -= TICK) > 0) return;
    this.goal = w.goal;
    this.fighting = true;
    for (const s of w.spawn) {
      for (let i = 0; i < s.count; i++) {
        const p = s.at ? { x: s.at[0]!, y: s.at[1]! } : world.spotNear(world.hero, 7, 11, 0.5);
        world.emit({ type: 'burst', x: p.x, y: p.y, r: 0.9 });
        world.spawn(s.id, p.x, p.y);
      }
    }
  }
}
