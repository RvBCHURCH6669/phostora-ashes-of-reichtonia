import audio from '../../data/audio.json';
import { onSettings } from '../core/settings';

interface Track {
  files: string[];
  volume: number;
}
const TRACKS = audio.tracks as Record<string, Track>;
const SCENES = audio.scenes as Record<string, string | null>;
/** The music files that are really there. Whatever is not on GitHub is simply missing from this list. */
const FILES = import.meta.glob<string>('../../music/**/*.m4a', { query: '?url', import: 'default', eager: true });

/** The addresses of a track, best one first. */
export const filesOf = (track: string): string[] => (TRACKS[track]?.files ?? []).map((f) => FILES[`../../music/${f}`]).filter((f): f is string => !!f);

/** One playing copy of a track. While music loops or changes there are two for a moment. */
interface Deck {
  track: string;
  file: string;
  el: HTMLAudioElement;
  gain: GainNode;
  leaving: boolean;
}

/** Plays one track per place, with soft changes and loops that have no gap. */
export class Music {
  private ctx: AudioContext | null = null;
  private volume!: GainNode;
  private veil!: BiquadFilterNode;
  private readonly decks: Deck[] = [];
  private track: string | null = null;
  private level = 0;
  private muffled = false;
  /** Files this browser could not play. */
  private readonly broken = new Set<string>();

  constructor() {
    // Browsers allow sound only after the first tap, click or key
    const begin = (): void => {
      this.begin();
      if (this.ctx?.state === 'running') for (const e of ['pointerup', 'click', 'keydown']) removeEventListener(e, begin, true);
    };
    for (const e of ['pointerup', 'click', 'keydown']) addEventListener(e, begin, true);
    onSettings((s) => {
      this.level = s.master * s.music;
      this.mix();
      this.rest();
    });
    // Nobody wants a phone in a pocket to go on singing
    document.addEventListener('visibilitychange', () => this.rest());
    setInterval(() => this.watch(), 200);
  }

  /** Which place the player is in. Unknown places are silent. */
  scene(id: string): void {
    const track = SCENES[id] ?? null;
    if (track === this.track) return;
    this.track = track;
    for (const d of this.decks) this.leave(d);
    if (track) this.play(track);
  }

  /** Behind a menu the music sounds as if it came through a wall. */
  muffle(on: boolean): void {
    if (on === this.muffled) return;
    this.muffled = on;
    this.mix();
  }

  /** What is going on, for tests and the debug menu. */
  get state(): { track: string | null; file: string; time: number; decks: number; running: boolean; level: number } {
    const d = this.decks.find((x) => !x.leaving);
    return { track: this.track, file: d?.file ?? '', time: d?.el.currentTime ?? 0, decks: this.decks.length, running: this.ctx?.state === 'running' && !!d && !d.el.paused, level: this.level };
  }
  /** The last step before the speakers. */
  get output(): AudioNode | null {
    return this.ctx ? this.volume : null;
  }

  private begin(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.volume = this.ctx.createGain();
      this.volume.gain.value = 0;
      this.veil = this.ctx.createBiquadFilter();
      this.veil.type = 'lowpass';
      this.veil.frequency.value = 20000;
      this.veil.connect(this.volume).connect(this.ctx.destination);
      this.mix();
      if (this.track) this.play(this.track);
    }
    if (this.ctx.state === 'suspended' && !this.asleep) void this.ctx.resume();
  }

  private get asleep(): boolean {
    return document.hidden || this.level === 0;
  }

  private mix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.volume.gain.setTargetAtTime(this.level * (this.muffled ? 0.6 : 1), now, 0.15);
    this.veil.frequency.setTargetAtTime(this.muffled ? 650 : 20000, now, 0.12);
  }

  /** Stops the clock while nobody can hear it, and goes on from the same note afterwards. */
  private rest(): void {
    if (!this.ctx) return;
    if (this.asleep) {
      for (const d of this.decks) d.el.pause();
      void this.ctx.suspend();
    } else {
      void this.ctx.resume();
      for (const d of this.decks) void d.el.play().catch(() => {});
    }
  }

  private play(track: string): void {
    if (!this.ctx) return;
    const file = filesOf(track).find((f) => !this.broken.has(f));
    if (!file) return;
    const el = new Audio(file);
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(TRACKS[track]!.volume, now + audio.fade);
    this.ctx.createMediaElementSource(el).connect(gain).connect(this.veil);
    const deck: Deck = { track, file, el, gain, leaving: false };
    this.decks.push(deck);
    el.addEventListener('error', () => {
      if (deck.leaving) return;
      // This browser cannot play it: try the next file of the same track
      this.broken.add(file);
      this.drop(deck);
      if (this.track === track) this.play(track);
    });
    if (!this.asleep) void el.play().catch(() => {});
  }

  private leave(d: Deck): void {
    if (d.leaving || !this.ctx) return;
    d.leaving = true;
    const now = this.ctx.currentTime;
    const g = d.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + audio.fade);
    setTimeout(() => this.drop(d), audio.fade * 1000 + 200);
  }

  private drop(d: Deck): void {
    d.leaving = true;
    d.el.pause();
    d.el.removeAttribute('src');
    d.gain.disconnect();
    const i = this.decks.indexOf(d);
    if (i >= 0) this.decks.splice(i, 1);
  }

  /** Near the end of a track the next round already starts underneath. */
  private watch(): void {
    const d = this.decks.find((x) => !x.leaving);
    if (!d || this.asleep) return;
    const long = d.el.duration;
    if (Number.isFinite(long) && long > 0 && d.el.currentTime >= long - audio.fade - 0.3) {
      this.leave(d);
      this.play(d.track);
    }
  }
}
