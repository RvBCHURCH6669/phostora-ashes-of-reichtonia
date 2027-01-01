import audio from '../../data/audio.json';
import { onSettings, settings } from '../core/settings';

interface Track {
  files: string[];
  volume: number;
  /** Seconds to fade in and out, if not the usual. */
  fade?: number;
  /** Seconds to make room for the next track, if that should be different. */
  out?: number;
  /** Where in each file the last great swell is, in seconds. */
  peak?: Record<string, number>;
  /** What follows when it is over. Without this it starts again. */
  then?: string;
}
/** What a place sounds like while it is quiet, and in a fight. */
interface Scene {
  calm: string;
  fight?: string;
}
const TRACKS = audio.tracks as Record<string, Track>;
const SCENES = audio.scenes as Record<string, Scene>;
/** The music files that are really there. Whatever is not on GitHub is simply missing from this list. */
const FILES = import.meta.glob<string>('../../music/**/*.{m4a,mp3,ogg}', { query: '?url', import: 'default', eager: true });

/** The addresses of a track, best one first. */
export const filesOf = (track: string): string[] => (TRACKS[track]?.files ?? []).map((f) => FILES[`../../music/${f}`]).filter((f): f is string => !!f);

/** One playing copy of a track. While music loops or changes there are two for a moment. */
interface Deck {
  track: string;
  file: string;
  el: HTMLAudioElement;
  gain: GainNode;
  leaving: boolean;
  /** Plays only its end, and nothing after it. */
  last?: boolean;
}

/** Plays one track per place, with soft changes and loops that have no gap. */
export class Music {
  private ctx: AudioContext | null = null;
  private volume!: GainNode;
  private veil!: BiquadFilterNode;
  private readonly decks: Deck[] = [];
  private track: string | null = null;
  private place: Scene | null = null;
  private fighting = false;
  /** Where each file was when it had to make room, so it goes on from there later. */
  private readonly places = new Map<string, number>();
  private level = 0;
  private muffled = false;
  /** Somebody is talking: the music steps back. */
  private ducked = false;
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
    this.beat = 0;
    if (id === 'cut') {
      // Not a fade: one moment there is music, the next there is none
      this.place = null;
      this.track = null;
      // Also whatever was still fading away
      for (const d of [...this.decks]) {
        d.leaving = false;
        this.leave(d, 0.06);
      }
      return;
    }
    this.place = SCENES[id] ?? null;
    this.fighting = false;
    this.change();
  }

  /** The heavy music comes with the demons and leaves with them. */
  fight(on: boolean): void {
    if (on === this.fighting) return;
    this.fighting = on;
    this.change();
  }

  private change(): void {
    const p = this.place;
    const track = p ? ((this.fighting && p.fight) || p.calm) : null;
    // A calm piece may already have moved on to the one after it
    const same = track === this.track || (this.track !== null && track !== null && TRACKS[track]?.then === this.track);
    if (same) return;
    this.track = track;
    for (const d of this.decks) this.leave(d, TRACKS[d.track]?.out ?? (track ? TRACKS[track]!.fade : undefined));
    if (track) this.play(track);
  }

  /** Plays the end of a track so that its last swell comes in exactly `seconds`. After that it dies away. */
  ending(track: string, seconds: number): void {
    this.place = null;
    this.track = null;
    for (const d of this.decks) this.leave(d, 0.5);
    if (!this.ctx) return;
    const url = filesOf(track).find((f) => !this.broken.has(f));
    if (!url) return;
    // The address has the name of the file in it, with or without the number that Vite adds
    const peak = Object.entries(TRACKS[track]!.peak ?? {}).find(([name]) => url.includes(name.split('/').pop()!.replace('.m4a', '')))?.[1];
    this.places.set(url, Math.max(0.01, (peak ?? 60) - seconds));
    this.play(track, 0.8);
    const deck = this.decks.at(-1);
    if (deck) {
      deck.last = true;
      setTimeout(() => this.leave(deck, 3.2), (seconds + 0.6) * 1000);
    }
  }

  /** A blow on the largest drum there is, felt more than heard. */
  boom(power = 1): void {
    const c = this.ctx;
    if (!c || this.asleep) return;
    const now = c.currentTime;
    const out = c.createGain();
    out.gain.value = Math.min(1, settings.master * settings.effects * power);
    const press = c.createDynamicsCompressor();
    out.connect(press).connect(c.destination);
    const tone = (from: number, to: number, long: number, loud: number, type: OscillatorType = 'sine'): void => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, now);
      o.frequency.exponentialRampToValueAtTime(to, now + long * 0.5);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(loud, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + long);
      o.connect(g).connect(out);
      o.start(now);
      o.stop(now + long + 0.05);
    };
    tone(118, 27, 2.6, 1.1);
    tone(62, 31, 3.4, 0.8);
    tone(190, 44, 0.5, 0.5, 'triangle');
    // Stone and air
    const n = c.createBufferSource();
    const b = c.createBuffer(1, c.sampleRate * 1.6, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    n.buffer = b;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, now);
    f.frequency.exponentialRampToValueAtTime(90, now + 1.1);
    const g = c.createGain();
    g.gain.value = 0.55;
    n.connect(f).connect(g).connect(out);
    n.start(now);
  }

  private bag: GainNode | null = null;
  stopPipes(): void {
    if (this.bag && this.ctx) this.bag.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    this.bag = null;
  }
  /** One set of pipes on a wall in the wind: a drone, and a slow tune that nobody has written down. */
  pipes(): void {
    const c = this.ctx;
    if (!c || this.asleep) return;
    const now = c.currentTime + 0.2;
    const out = c.createGain();
    out.gain.value = Math.min(1, settings.master * settings.music * 1.2);
    this.stopPipes();
    this.bag = out;
    const soft = c.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 2100;
    const echo = c.createDelay(1);
    echo.delayTime.value = 0.34;
    const back = c.createGain();
    back.gain.value = 0.3;
    out.connect(soft).connect(c.destination);
    soft.connect(echo).connect(back).connect(echo);
    back.connect(c.destination);
    // In A, the way the pipes are tuned: note, and how many beats it lasts
    const tune: readonly (readonly [number, number])[] = [[440, 2], [554.4, 1], [659.3, 3], [587.3, 1], [554.4, 1], [493.9, 2], [440, 2], [493.9, 1], [554.4, 1], [740, 3], [659.3, 1], [554.4, 2], [493.9, 1], [392, 1], [440, 4.5]];
    const beat = 0.62;
    const long = tune.reduce((n, [, b]) => n + b, 0) * beat;
    for (const [hz, loud] of [[110, 0.1], [220.6, 0.06], [165.2, 0.035]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(loud, now + 1.6);
      g.gain.setValueAtTime(loud, now + long);
      g.gain.linearRampToValueAtTime(0.0001, now + long + 2.6);
      o.connect(g).connect(out);
      o.start(now);
      o.stop(now + long + 2.8);
    }
    let at = now + 1.4;
    for (const [hz, beats] of tune) {
      const o = c.createOscillator();
      const high = c.createOscillator();
      const g = c.createGain();
      const end = at + beats * beat;
      o.type = 'sawtooth';
      high.type = 'square';
      // A short grace note before every tone: pipes cannot play the same note twice without one
      for (const [x, k] of [[o, 1], [high, 2]] as const) {
        x.frequency.setValueAtTime(hz * k * 1.122, at);
        x.frequency.setValueAtTime(hz * k, at + 0.055);
      }
      const quiet = c.createGain();
      quiet.gain.value = 0.16;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.15, at + 0.05);
      g.gain.setValueAtTime(0.14, Math.max(at + 0.06, end - 0.07));
      g.gain.linearRampToValueAtTime(0.0001, end + 0.02);
      o.connect(g);
      high.connect(quiet).connect(g);
      g.connect(out);
      for (const x of [o, high]) {
        x.start(at);
        x.stop(end + 0.05);
      }
      at = end;
    }
  }
  /** A horn from very far away. It is the most beautiful sound anybody has ever heard. */
  farHorn(): void {
    const c = this.ctx;
    if (!c || this.asleep) return;
    const out = c.createGain();
    out.gain.value = Math.min(1, settings.master * settings.effects * 0.7);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    // The mountains answer
    const echo = c.createDelay(2);
    echo.delayTime.value = 0.62;
    const back = c.createGain();
    back.gain.value = 0.42;
    out.connect(f).connect(c.destination);
    f.connect(echo).connect(back).connect(echo);
    back.connect(c.destination);
    const blow = (at: number, long: number, hz: number): void => {
      const t = c.currentTime + at;
      for (const [k, detune, loud] of [[1, -5, 0.24], [1, 5, 0.24], [2, 2, 0.07], [0.5, 0, 0.16]] as const) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sawtooth';
        o.detune.value = detune;
        o.frequency.setValueAtTime(hz * k * 0.97, t);
        o.frequency.linearRampToValueAtTime(hz * k, t + 0.4);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(loud, t + long * 0.45);
        g.gain.linearRampToValueAtTime(0.0001, t + long);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + long + 0.05);
      }
    };
    blow(0, 2.2, 174.6);
    blow(1.9, 2.4, 233.1);
    blow(4, 4.4, 349.2);
  }

  private beat = 0;
  private nextBeat = 0;
  /** A heart in the dark. 0 is silence, 1 beats fast and loud. */
  heart(k: number): void {
    this.beat = k;
  }
  private thump(): void {
    const c = this.ctx;
    if (!c || this.asleep || this.beat <= 0.02) return;
    const now = c.currentTime;
    if (now < this.nextBeat - 0.25) return;
    const at = Math.max(now + 0.02, this.nextBeat);
    this.nextBeat = at + 1.15 - 0.62 * this.beat;
    for (const [late, hz, loud] of [[0, 62, 1], [0.24 - 0.08 * this.beat, 50, 0.7]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(hz, at + late);
      o.frequency.exponentialRampToValueAtTime(hz * 0.55, at + late + 0.16);
      g.gain.setValueAtTime(0.0001, at + late);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, settings.master * settings.effects * loud * (0.25 + 0.6 * this.beat)), at + late + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + late + 0.26);
      o.connect(g).connect(c.destination);
      o.start(at + late);
      o.stop(at + late + 0.3);
    }
  }

  private rush: { gain: GainNode; stop: () => void } | null = null;
  private gallop = 0;
  private nextHoof = 0;
  /** Wheels that jump over stones, and horses that run for their lives. 0 is silence, 1 is as loud and as fast as it gets. */
  wheels(k: number): void {
    const c = this.ctx;
    this.gallop = k;
    if (!c) return;
    const loud = settings.master * settings.effects * 0.5 * k;
    if (k <= 0) {
      if (!this.rush) return;
      const old = this.rush;
      this.rush = null;
      old.gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.35);
      setTimeout(old.stop, 1800);
      return;
    }
    if (!this.rush) {
      // A low rumble that never holds still, with wood creaking on top of it
      const n = c.sampleRate * 2;
      const b = c.createBuffer(1, n, c.sampleRate);
      const d = b.getChannelData(0);
      let low = 0;
      for (let i = 0; i < n; i++) {
        low += (Math.random() * 2 - 1 - low) * 0.05;
        const bump = Math.max(0, Math.sin((i / n) * Math.PI * 22)) ** 8;
        d[i] = low * (2.4 + bump * 4) + (Math.random() * 2 - 1) * bump * 0.12;
      }
      const src = c.createBufferSource();
      src.buffer = b;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 520;
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      src.connect(f).connect(gain).connect(c.destination);
      src.start();
      this.rush = { gain, stop: () => src.stop() };
    }
    this.rush.gain.gain.setTargetAtTime(Math.max(0.0001, loud), c.currentTime, 0.2);
  }
  private hooves(): void {
    const c = this.ctx;
    if (!c || this.asleep || this.gallop <= 0.02) return;
    const now = c.currentTime;
    if (now < this.nextHoof - 0.2) return;
    const at = Math.max(now + 0.02, this.nextHoof);
    this.nextHoof = at + 0.44 - 0.12 * this.gallop;
    // Three beats and a gap, twice, because there are two horses
    for (const [late, hz, k] of [[0, 190, 0.8], [0.09, 150, 0.6], [0.17, 120, 1], [0.05, 210, 0.4], [0.14, 170, 0.35], [0.23, 130, 0.5]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      const t = at + late + Math.random() * 0.012;
      o.type = 'triangle';
      o.frequency.setValueAtTime(hz * (0.94 + Math.random() * 0.12), t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.07);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, settings.master * settings.effects * 0.42 * k * this.gallop), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.12);
    }
  }

  /** A war horn, somewhere close: two rough notes, a fifth apart. */
  horn(power = 0.5): void {
    const c = this.ctx;
    if (!c || this.asleep) return;
    const out = c.createGain();
    out.gain.value = Math.min(1, settings.master * settings.effects * power);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.2;
    out.connect(f).connect(c.destination);
    const blow = (at: number, long: number, hz: number): void => {
      const t = c.currentTime + at;
      f.frequency.setValueAtTime(320, t);
      f.frequency.linearRampToValueAtTime(1500, t + 0.16);
      f.frequency.linearRampToValueAtTime(700, t + long);
      for (const [k, detune, loud] of [[1, -7, 0.32], [1, 6, 0.32], [0.5, 0, 0.3], [2, 3, 0.1]] as const) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sawtooth';
        o.detune.value = detune;
        o.frequency.setValueAtTime(hz * k * 0.94, t);
        o.frequency.exponentialRampToValueAtTime(hz * k, t + 0.12);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(loud, t + 0.09);
        g.gain.setValueAtTime(loud, t + long * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + long);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + long + 0.05);
      }
    };
    blow(0, 0.42, 146.8);
    blow(0.4, 1.15, 220);
  }

  /** Old paper that is rolled out, and air that rushes past the ears. */
  unroll(power = 1): void {
    const c = this.ctx;
    if (!c || this.asleep) return;
    const now = c.currentTime;
    const long = 1.5;
    const loud = Math.max(0.001, settings.master * settings.effects * 0.5 * power);
    const n = c.sampleRate * long;
    const noise = c.createBuffer(1, n, c.sampleRate);
    const d = noise.getChannelData(0);
    let crackle = 0;
    for (let i = 0; i < n; i++) {
      // Every now and then a fibre gives way
      if (Math.random() < 0.0016) crackle = 1;
      crackle *= 0.992;
      d[i] = (Math.random() * 2 - 1) * (0.35 + crackle);
    }
    const src = c.createBufferSource();
    src.buffer = noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(500, now);
    f.frequency.exponentialRampToValueAtTime(3200, now + long * 0.55);
    f.frequency.exponentialRampToValueAtTime(700, now + long);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(loud, now + long * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, now + long);
    src.connect(f).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + long);
  }
  /** A horde that has just been let loose: a wall of voices and feet that swells and rolls over everything. */
  roar(power = 0.9): void {
    const c = this.ctx;
    if (!c || this.asleep) return;
    const now = c.currentTime;
    const long = 5.5;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(Math.max(0.001, settings.master * settings.effects * power), now + 0.35);
    out.gain.setValueAtTime(Math.max(0.001, settings.master * settings.effects * power), now + 2.4);
    out.gain.exponentialRampToValueAtTime(0.0001, now + long);
    const press = c.createDynamicsCompressor();
    out.connect(press).connect(c.destination);
    // Throats: rough saws that slide and shake, each a little different
    for (let i = 0; i < 9; i++) {
      const o = c.createOscillator();
      const g = c.createGain();
      const f = c.createBiquadFilter();
      const shake = c.createOscillator();
      const depth = c.createGain();
      o.type = 'sawtooth';
      const hz = 58 + i * 17 + Math.random() * 14;
      o.frequency.setValueAtTime(hz * 0.7, now);
      o.frequency.linearRampToValueAtTime(hz * 1.35, now + 0.6 + Math.random() * 0.5);
      o.frequency.linearRampToValueAtTime(hz * 0.8, now + long);
      shake.frequency.value = 17 + Math.random() * 16;
      depth.gain.value = hz * 0.16;
      shake.connect(depth).connect(o.frequency);
      f.type = 'bandpass';
      f.frequency.value = 280 + i * 130;
      f.Q.value = 1.4;
      g.gain.value = 0.34;
      o.connect(f).connect(g).connect(out);
      o.start(now + Math.random() * 0.2);
      shake.start(now);
      o.stop(now + long);
      shake.stop(now + long);
    }
    const n = c.createBufferSource();
    const b = c.createBuffer(1, c.sampleRate * long, c.sampleRate);
    const d = b.getChannelData(0);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      low += ((Math.random() * 2 - 1) - low) * 0.09;
      d[i] = low * (1.4 + Math.sin(i / 900) * 0.5);
    }
    n.buffer = b;
    const g = c.createGain();
    g.gain.value = 1.3;
    n.connect(g).connect(out);
    n.start(now);
  }

  /** Behind a menu the music sounds as if it came through a wall. */
  muffle(on: boolean): void {
    if (on === this.muffled) return;
    this.muffled = on;
    this.mix();
  }

  /** While people talk the music makes room for them, and comes back when they are done. */
  duck(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    this.mix(on ? 0.18 : 0.6);
  }

  /** What is going on, for tests and the debug menu. */
  get state(): { track: string | null; file: string; time: number; decks: number; running: boolean; level: number; ducked: boolean } {
    const d = this.decks.find((x) => !x.leaving);
    return { track: this.track, file: d?.file ?? '', time: d?.el.currentTime ?? 0, decks: this.decks.length, running: this.ctx?.state === 'running' && !!d && !d.el.paused, level: this.level, ducked: this.ducked };
  }
  /** The clock and the speakers, for everything that is not music. Null until the first tap. */
  get context(): AudioContext | null {
    return this.ctx;
  }
  /** The last step before the speakers. */
  get output(): AudioNode | null {
    return this.ctx ? this.volume : null;
  }

  /** A press that the page itself hears nothing of: a button of a controller. */
  wake(): void {
    if (this.ctx?.state !== 'running') this.begin();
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
    return document.hidden || (this.level === 0 && settings.master * settings.effects === 0);
  }

  private mix(time = 0.15): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.volume.gain.setTargetAtTime(this.level * (this.muffled ? 0.6 : 1) * (this.ducked ? audio.duck : 1), now, time);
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

  private play(track: string, fade = TRACKS[track]!.fade ?? audio.fade): void {
    if (!this.ctx) return;
    const file = filesOf(track).find((f) => !this.broken.has(f));
    if (!file) return;
    const el = new Audio(file);
    const before = this.places.get(file);
    if (before) el.currentTime = before;
    this.places.delete(file);
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(TRACKS[track]!.volume, now + fade);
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

  private leave(d: Deck, fade: number = audio.fade): void {
    if (d.leaving || !this.ctx) return;
    d.leaving = true;
    const left = d.el.duration - d.el.currentTime;
    if (left > 12) this.places.set(d.file, d.el.currentTime);
    else this.places.delete(d.file);
    const now = this.ctx.currentTime;
    const g = d.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => this.drop(d), fade * 1000 + 200);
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
    this.thump();
    this.hooves();
    const d = this.decks.find((x) => !x.leaving && !x.last);
    if (!d || this.asleep) return;
    const long = d.el.duration;
    if (Number.isFinite(long) && long > 0 && d.el.currentTime >= long - audio.fade - 0.3) {
      this.leave(d);
      const next = TRACKS[d.track]!.then ?? d.track;
      if (this.track === d.track) this.track = next;
      this.play(next);
    }
  }
}
