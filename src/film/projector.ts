import type { Music } from '../audio/music';
import { Score } from '../audio/score';
import type { Character } from '../core/character';
import { Athanor } from './athanor';
import { Dawn } from './dawn';
import type { Booth, Film } from './film';
import { Flask } from './flask';
import { Lens } from './lens';
import { Reveal } from './reveal';
import { Tripolis } from './tripolis';
import { Wall } from './wall';

const FILMS = { athanor: Athanor, dawn: Dawn, flask: Flask, reveal: Reveal, tripolis: Tripolis, wall: Wall } as const;
export type FilmId = keyof typeof FILMS;
/** Every great film there is. */
export const FILM_IDS = Object.keys(FILMS) as FilmId[];

/** Prepares the great films and shows them, one at a time, on a sheet that lies over the game and under all words. */
export class Projector {
  private lens: Lens | null = null;
  private ready: { id: FilmId; film: Promise<Film | null> } | null = null;
  /** Counts what was asked for. Whatever belongs to an older wish is thrown away. */
  private turn = 0;
  /** Who plays: the hero is in some of the films. */
  hero: Character | null = null;
  /** The film that runs now. */
  now: Film | null = null;
  readonly sound: Score;
  constructor(private readonly root: HTMLElement, music: Music, private readonly booth: Omit<Booth, 'sound' | 'hero'>) {
    this.sound = new Score(music);
  }

  /** Builds a film before anybody wants to see it. `moved` is called whenever another piece of it is finished. */
  prepare(id: FilmId, moved: () => void = () => undefined): Promise<Film | null> {
    if (this.ready?.id === id) return this.ready.film;
    this.drop();
    const { turn } = this;
    const film = (async (): Promise<Film | null> => {
      try {
        if (!Lens.able()) throw new Error('No WebGL 2.');
        this.lens ??= new Lens();
        Score.warm();
        moved();
        const f = new FILMS[id](this.lens, { ...this.booth, sound: this.sound, hero: this.hero });
        await f.build(moved);
        if (turn !== this.turn) return null;
        this.lens.warm();
        return f;
      } catch (error) {
        // A device that cannot show it goes on with the story
        console.warn(`[film] "${id}" cannot be shown.`, error);
        return null;
      }
    })();
    this.ready = { id, film };
    return film;
  }
  /** Shows it. Resolves to false if it could not be shown. */
  async show(id: FilmId, moved?: () => void): Promise<boolean> {
    const film = await this.prepare(id, moved);
    if (!film || this.ready?.id !== id) return false;
    this.root.before(this.lens!.el);
    this.now = film;
    return true;
  }
  draw(dt: number): void {
    this.now?.draw(dt);
  }
  /** Away with it, whether it is over or not. */
  drop(): void {
    this.turn++;
    this.now = null;
    this.ready = null;
    this.sound.close();
    this.booth.caption(null);
    this.booth.wheels(0);
    if (!this.lens) return;
    this.lens.el.remove();
    this.lens.clear();
  }
}
