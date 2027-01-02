// Writes the themes of the story, one file for each. Needs ffmpeg.
//   node tools/themes.mjs            all of them
//   node tools/themes.mjs brandari   only this one (add "keep" for a wav beside it)
// They are placeholders with the right instruments and the right mood. A recorded piece with the same name in
// music/private takes their place without a change to the code: see data/audio.json.
import { Band, CHORDS, tune } from './band.mjs';

// ---- The tune of Brandaria. Everything that has to do with that country is made of it.
const TUNE_A = tune('a3 b1 c2 e2 | d3 c1 b2 g2 | a3 b1 c2 e2 | G4 e4 | A3 G1 e2 d2 | c3 d1 e2 c2 | b3 g1 b2 d2 | a8');
const TUNE_B = tune('A4 A3 G1 | e4 G2 A2 | G3 e1 d2 c2 | e8 | A4 A3 G1 | e3 d1 c2 e2 | d3 c1 b2 g2 | a8');
const UNDER_A = ['Am', 'G', 'Am', 'Em', 'Am', 'C', 'G', 'Am'];
const UNDER_B = ['Am', 'C', 'G', 'Em', 'Am', 'C', 'G', 'Am'];
/** The same tune with a bright third: for the morning after. */
const BRIGHT = (t) => t.map(([n, l]) => [n === 3 ? 4 : n, l]);
const bars = (list, at, long, each) => list.forEach((c, i) => each(CHORDS[c], at + i * long, i));
const REEL = 'D..tD.t.';

const THEMES = {
  /** The Brandari theme in full: the first sight of Midstad from above. */
  brandari() {
    const E = 0.345;
    const BAR = E * 8;
    const lead = 3.4;
    const b = new Band(lead + BAR * 32 + 4.5, 31);
    b.wind(0.6);
    b.drones(0.4, lead + BAR * 32 + 1.6, 1, 2.4);
    let t = lead;
    // One piper alone on the hill
    b.pipe(TUNE_A, t, E, 0.95, 0.05);
    for (const k of [0, 2, 4, 6]) b.war(t + k * BAR, 0.5);
    t += BAR * 8;
    // The others hear it: whistle, fiddle, and the hand drum
    b.pipe(TUNE_A, t, E, 0.85, 0.1);
    b.blow('whistle', TUNE_A, t, E, 0.75, 0.4, 12);
    b.fiddle(TUNE_A, t, E, 0.8, -0.4);
    bars(UNDER_A, t, BAR, (c, at) => {
      b.strings(c, at, BAR, 0.8);
      b.beat(REEL, at, E, 0.9);
    });
    t += BAR * 8;
    // All of them
    for (const [l, p] of [[0.8, 0.05], [0.62, -0.45], [0.62, 0.5]]) b.pipe(TUNE_B, t + b.rnd() * 0.012, E, l, p);
    bars(UNDER_B, t, BAR, (c, at, i) => {
      b.strings(c, at, BAR, 1.3, 0.11);
      b.strings(c, at, BAR, 0.8, 0.12, 0);
      b.horns([[c[0], 8]], at, E, 0.75, -24, 3);
      b.beat(REEL, at, E, 1.1);
      b.war(at, 0.8);
      b.war(at + E * 6, 0.45, 1.12);
      for (const k of [2, 3, 6, 7]) b.snare(at + k * E, 0.55);
      if (i === 7) b.roll(at + E * 4, E * 4, 0.2, 0.8);
    });
    t += BAR * 8;
    for (const [l, p] of [[0.85, 0.05], [0.6, -0.45], [0.6, 0.5]]) b.pipe(TUNE_A, t + b.rnd() * 0.012, E, l, p);
    b.fiddle(TUNE_B.map(([n, l]) => [n, l]), t, E, 0.55, -0.5);
    bars(UNDER_A, t, BAR, (c, at, i) => {
      b.strings(c, at, BAR, 1.4, 0.12);
      b.choir(c, at, BAR, 0.55, 'a', -12, 2);
      b.horns([[c[0], 4], [c[2], 4]], at, E, 0.6, -12, 3);
      b.beat(REEL, at, E, 1);
      b.war(at, 0.9);
      if (i < 7) for (const k of [2, 3, 6, 7]) b.snare(at + k * E, 0.5);
    });
    b.finish('brandari', { room: 0.6 });
  },
  /** Fergus on the wall: the pipes swell and the drums come closer, until something cuts them off. */
  last_stand() {
    const E = 0.4;
    const BAR = E * 8;
    const b = new Band(2 + BAR * 16 + 2, 37);
    b.drones(0.1, 2 + BAR * 16, 1.1, 1.4);
    b.wind(0.7);
    let t = 1.6;
    b.pipe(TUNE_A, t, E, 0.95);
    bars(UNDER_A, t, BAR, (c, at, i) => {
      b.strings(c, at, BAR, 0.5 + i * 0.09, 0.07 + i * 0.006);
      b.war(at, 0.4 + i * 0.07);
      if (i > 3) b.war(at + E * 4, 0.3 + i * 0.05, 1.1);
    });
    t += BAR * 8;
    for (const p of [0, 0.45]) b.pipe(TUNE_B, t, E, 0.95 - p * 0.6, p);
    bars(UNDER_B, t, BAR, (c, at, i) => {
      b.strings(c, at, BAR, 1.3, 0.13);
      b.choir(c, at, BAR, 0.7, 'a', -12, 2);
      b.horns([[c[0], 8]], at, E, 0.9, -24, 3);
      for (const k of [0, 2, 4, 6, 7]) b.war(at + k * E, k ? 0.6 : 1, k ? 1.12 : 1);
      b.roll(at, BAR, 0.14 + i * 0.05, 0.2 + i * 0.05);
    });
    b.finish('last_stand', { room: 0.6, fadeOut: 1.4, loud: -17 });
  },
  /** The horde, let loose. */
  horde() {
    const E = 0.21;
    const BAR = E * 16;
    const b = new Band(BAR * 12 + 3.5, 41);
    for (let i = 0; i < 12; i++) {
      const at = i * BAR + 0.05;
      const root = [0, 0, 1, 0, -2, -2, 1, 0, 3, 1, 0, 0][i];
      b.beat('D..D..D.D..D.DtD', at, E, 1.05, (t, l, k) => b.war(t, l, k === 'D' ? 0.92 : 1.5));
      b.horns([[root, 6], [root + 1, 2], [root, 4], [root - 2, 4]], at, E, 1.1, -36, 4, 1.4);
      b.strings([root, root + 1, root + 6], at, BAR, 1.8, 0.09, -24, 0.3);
      if (i % 4 === 3) b.choir([root, root + 1], at, BAR, 0.9, 'o', -24, 3, 0.2);
      if (i % 2) b.horns([[root + 6, 1.4], [null, 0.6], [root + 7, 2]], at + E * 8, E, 0.8, -12, 3, 1.6);
    }
    b.finish('horde', { room: 0.45, fadeIn: 0.05, loud: -17 });
  },
  /** The cup for Fergus: an ocarina, a lyre, and the wind. */
  flask() {
    const E = 0.56;
    const BAR = E * 8;
    const b = new Band(3 + BAR * 16 + 5, 43);
    b.wind(0.9);
    let t = 3;
    b.blow('ocarina', TUNE_A, t, E, 0.9, 0.1);
    bars(UNDER_A, t, BAR, (c, at) => b.arpeggio('lyre', c, at, E * 2, [0, 2, 3, null], 0.5, -12));
    t += BAR * 8;
    b.blow('ocarina', TUNE_B.slice(0, 11), t, E, 0.8, 0.1);
    bars(UNDER_B, t, BAR, (c, at, i) => {
      b.arpeggio('lyre', c, at, E, [0, 1, 2, 3, 4, 3, 2, 1], 0.42, -12);
      b.strings(c, at, BAR, 0.35 + (i > 3 ? 0.15 : 0), 0.05);
    });
    b.blow('ocarina', TUNE_A.slice(-7), t + BAR * 5, E, 0.75, 0.1);
    b.finish('flask', { room: 0.8, fadeIn: 1.5, loud: -21 });
  },
  /** Midstad by day, in the siege: low, tired, and still standing. */
  midstad() {
    const E = 0.5;
    const BAR = E * 8;
    const b = new Band(2 + BAR * 20 + 5, 47);
    b.rain(0.5);
    b.rainstick(3, 5, 0.6);
    b.rainstick(2 + BAR * 10, 5, 0.6);
    let t = 2;
    for (let i = 0; i < 2; i++) b.arpeggio('lute', CHORDS.Am, t + i * BAR, E, [0, 2, 3, 4, 3, 2, 1, 2], 0.42, -12);
    t += BAR * 2;
    b.fiddle(TUNE_A, t, E, 0.85, -0.2, -12);
    bars(UNDER_A, t, BAR, (c, at) => {
      b.arpeggio('lute', c, at, E, [0, 2, 3, 2, 4, 2, 3, 1], 0.36, -12);
      b.strings(c, at, BAR, 0.4, 0.05, -24);
      b.beat('D.....t.', at, E, 0.5);
    });
    t += BAR * 8;
    b.blow('ocarina', TUNE_B, t, E, 0.62, 0.3);
    b.fiddle(tune('a8 | c8 | b8 | g8 | a8 | c8 | b4 g4 | a8'), t, E, 0.6, -0.3, -12);
    bars(UNDER_B, t, BAR, (c, at, i) => {
      b.arpeggio('lute', c, at, E, [0, 2, 3, 2, 4, 2, 3, 1], 0.36, -12);
      b.strings(c, at, BAR, 0.5, 0.055, -24);
      b.beat('D..t..D.', at, E, 0.55);
      if (i % 2) for (const k of [2, 5]) b.drop(c[k % 3], at + k * E, 0.5, 0.5);
    });
    t += BAR * 8;
    for (let i = 0; i < 2; i++) b.arpeggio('lute', i ? CHORDS.Am : CHORDS.G, t + i * BAR, E, [0, 2, 3, 4, 3, 2, 1, null], 0.36, -12);
    b.finish('midstad', { room: 0.5, fadeIn: 1, loud: -20 });
  },
  /** Night 35: no music. Somebody breathes, and a torch burns. */
  night35() {
    const b = new Band(40, 53);
    b.fire(0.8, 0.9);
    b.breathing(1.15);
    b.finish('night35', { room: 0.18, fadeIn: 2, loud: -25 });
  },
  /** Night 50: it gets darker and closer, until the horn. */
  night50() {
    const E = 0.46;
    const BAR = E * 8;
    const b = new Band(BAR * 22 + 6, 59);
    b.wind(1);
    for (let i = 0; i < 22; i++) {
      const at = i * BAR + 0.4;
      const k = i / 21;
      const c = [[0, 7], [0, 8], [1, 8], [0, 6]][(i >> 1) % 4];
      b.strings(c, at, BAR, 0.5 + k * 1.1, 0.045 + k * 0.07, -24);
      if (i > 5) b.strings([c[1] + 5, c[1] + 6], at, BAR, 0.16 + k * 0.4, 0.07 + k * 0.05, -12);
      // A heart that beats faster
      const every = i < 8 ? 8 : i < 14 ? 4 : 2;
      for (let q = 0; q < 8; q += every) {
        b.war(at + q * E, 0.42 + k * 0.6, 0.94);
        b.war(at + q * E + 0.24, 0.24 + k * 0.4, 1.02);
      }
      if (i > 3 && i % 4 === 1) b.choir([0, 1], at, BAR * 1.4, 0.5 + k * 0.6, 'u', -24, 3, 1.5);
      if (i > 13) b.roll(at, BAR, 0.05 + (i - 14) * 0.04, 0.09 + (i - 14) * 0.05);
    }
    // And there it is
    b.horns(tune('a2 e6 | z1 a2 e2 A7'), BAR * 19 + 0.4, E, 1.5, -12, 5, 1.5);
    b.finish('night50', { room: 0.6, fadeIn: 2.5, loud: -18 });
  },
  /** The charge at dawn. Horns, pipes, everybody. */
  dawn() {
    const E = 0.235;
    const BAR = E * 8;
    const b = new Band(BAR * 34 + 5, 61);
    const up = { Am: 'A', Em: 'E', C: 'D', G: 'G' };
    let t = 0.3;
    b.horns(tune('a2 a1 a1 e4 | e2 e1 e1 A4'), t, E, 1.3, -12, 5, 1.4);
    b.roll(t, BAR * 2, 0.1, 0.8);
    t += BAR * 2;
    b.drones(t - 0.4, BAR * 32, 0.8);
    for (const [part, under, full] of [[TUNE_A, UNDER_A, 0], [TUNE_A, UNDER_A, 1], [TUNE_B, UNDER_B, 1], [TUNE_A, UNDER_A, 2]]) {
      const song = BRIGHT(part);
      b.horns(song, t, E, full === 1 ? 0.9 : 1.2, -12, 4, 1.3);
      if (full) for (const p of [0.05, -0.4]) b.pipe(song, t, E, 0.8, p);
      if (full === 2) b.blow('whistle', song, t, E, 0.6, 0.4, 12);
      bars(under.map((c) => up[c]), t, BAR, (c, at, i) => {
        b.strings(c, at, BAR, 1.1, 0.14, -12, 0.15);
        b.beat('D.tDD.tD', at, E, 1, (x, l, k) => b.war(x, l * (k === 'D' ? 0.75 : 0.35), k === 'D' ? 1 : 1.5));
        for (const k of [1, 2, 3, 5, 6, 7]) b.snare(at + k * E, k % 2 ? 0.35 : 0.6);
        if (full) b.choir(c, at, BAR, 0.6, 'a', full === 2 ? 0 : -12, 2, 0.15);
        if (i % 4 === 0) b.ting(at, 1.6, 2100);
      });
      t += BAR * 8;
    }
    b.finish('dawn', { room: 0.55, fadeIn: 0.05, loud: -17 });
  },
  /**
   * The film of the last morning, cut to its pictures: every section begins with a shot. The film starts it when the banners
   * grow out of the hill, so nothing in here may become longer or shorter without a look at src/film/dawn.ts.
   */
  pincer() {
    // Seconds from the first banner: valley, horns, charge, the clash, after it, one man on a rock, powder, the mountain, the second clash, the gate, and the sun
    const AT = { valley: 7.6, sound: 10.6, charge: 11.6, hit: 21.15, after: 26.96, nolan: 29.96, pour: 35.56, hit2: 41.76, gate: 51.96, open: 52.76, last: 59.2, end: 67.2 };
    const b = new Band(AT.end + 5, 161);
    const drive = (from, to, pattern, loud, rise = 0) => {
      const n = Math.max(1, Math.round((to - from) / 1.36));
      const E = (to - from) / n / 8;
      for (let i = 0; i < n; i++) b.beat(pattern, from + i * E * 8, E, loud + (rise * i) / n, (x, l, k) => b.war(x, l * (k === 'D' ? 0.95 : 0.4), k === 'D' ? 1 : 1.5));
      return { E, n, BAR: E * 8 };
    };
    // ---- Something grows behind the hill: one long low note, voices without words, a side drum far away
    b.strings([0, 7], 0, AT.valley + 0.4, 1.1, 0.05, -24, 3);
    b.strings([0, 4, 7], 2.2, AT.valley - 2.2, 0.9, 0.09, -12, 3.4);
    b.choir([0, 7], 1.4, AT.valley - 1.2, 0.7, 'o', -12, 2, 2.6);
    b.horns(tune('a2 a1 a1 e4'), 2.4, 0.3, 0.7, -12, 2, 0.8);
    b.horns(tune('e2 e1 e1 A4 A2'), 4.9, 0.3, 1, -12, 4, 1.1);
    b.roll(0.6, AT.valley - 0.8, 0.02, 0.62, undefined, 0.075);
    for (const [t, l] of [[0, 0.5], [1.9, 0.55], [3.8, 0.7], [5.7, 0.85]]) b.war(t, l, 0.9);
    // ---- The whole army, and the valley under it
    b.ting(AT.valley, 2, 1900);
    const march = (AT.sound - AT.valley) / 8;
    for (const [n, k] of [[0, 1], [2, 0.6], [3, 0.5], [4, 1], [6, 0.7], [7, 0.8]]) b.war(AT.valley + n * march, k);
    b.strings(CHORDS.A, AT.valley, AT.sound - AT.valley, 1.4, 0.13, -12, 0.2);
    b.choir(CHORDS.A, AT.valley, AT.sound - AT.valley, 0.9, 'a', -12, 2, 0.3);
    b.horns(tune('e2 A1 A1 B2 e2'), AT.valley, march, 1.3, -12, 5, 1.3);
    b.horns([[7, 1], [12, 3]], AT.sound, 0.25, 1.5, -12, 6, 1.6);
    b.roll(AT.sound, AT.charge - AT.sound, 0.3, 1);
    // ---- The charge
    {
      const end = AT.hit - 0.3;
      const { E, n, BAR } = drive(AT.charge, end, 'DttDtDtt', 1, 0.35);
      const under = ['Am', 'C', 'G', 'D', 'Am', 'F', 'G'];
      for (let i = 0; i < n; i++) {
        const c = CHORDS[under[i % 7]];
        const at = AT.charge + i * BAR;
        for (let q = 0; q < 16; q++) b.strings([c[q % 4 === 3 ? 2 : q % 4 === 2 ? 1 : 0]], at + (q * E) / 2, E * 0.34, q % 4 ? 2.2 : 3.4, 0.17, -12, 0.02);
        b.strings(c, at, BAR, 0.9, 0.09, -24, 0.1);
        if (i > 1) b.choir(c, at, BAR, 0.5 + i * 0.08, 'a', -12, 2, 0.12);
        for (const k of [2, 6]) b.snare(at + k * E, 0.9);
      }
      b.horns(tune('a3 c1 e4 | G3 e1 d4 | A6 z2'), AT.charge, E, 1.4, -12, 5, 1.5);
      b.horns(tune('e2 G2 A2 B2 | C4 D4 | E6'), AT.charge + BAR * 4, E, 1.5, -12, 5, 1.6);
      b.roll(end - 1.6, 1.5, 0.3, 1.3);
    }
    // ---- For one breath everything stands still. Then the blow, and only voices
    b.war(AT.hit, 1.5, 0.72);
    b.war(AT.hit + 0.04, 1.3, 1);
    b.ting(AT.hit, 2.6, 1500);
    b.choir([0, 4, 7, 12], AT.hit + 0.1, AT.after - AT.hit - 0.1, 1.25, 'a', 0, 3, 0.35);
    b.strings([0, 7, 12], AT.hit + 0.1, AT.after - AT.hit, 1, 0.12, -12, 0.6);
    for (const t of [1.5, 2.9, 4.1, 5]) b.war(AT.hit + t, 0.95, 0.85);
    b.horns(tune('E4 D2 B2 A6'), AT.hit + 1.5, 0.3, 1, -12, 4, 1);
    {
      const { BAR, E } = drive(AT.after, AT.nolan - 0.1, 'D.tDD.tD', 1.15);
      b.strings(CHORDS.D, AT.after, BAR, 1.3, 0.14, -12, 0.1);
      b.strings(CHORDS.A, AT.after + BAR, BAR, 1.3, 0.14, -12, 0.1);
      b.choir(CHORDS.D, AT.after, BAR, 0.8, 'a', -12, 2, 0.1);
      b.choir(CHORDS.A, AT.after + BAR, BAR, 0.8, 'a', -12, 2, 0.1);
      b.horns(tune('F4 E2 D2 | C2 D2 E4'), AT.after, E, 1.4, -12, 5, 1.4);
    }
    // ---- One man on a rock. The wind, and something old that wakes up
    b.choir([-5, 2, 7], AT.nolan, AT.pour - AT.nolan + 0.3, 0.75, 'u', 0, 2, 1.4);
    b.strings([-5, 2], AT.nolan, AT.pour - AT.nolan, 0.9, 0.05, -12, 1.5);
    b.blow('ocarina', tune('b3 d1 e4 G2 f2 e4'), AT.nolan + 0.5, 0.3, 0.9, 0.2);
    for (const [i, t] of [1.2, 2.3, 3.2, 3.9, 4.4, 4.8, 5.1, 5.35].entries()) b.war(AT.nolan + t, 0.35 + i * 0.11, 0.8);
    // ---- And the mountain comes down
    {
      const { E, n, BAR } = drive(AT.pour, AT.hit2 - 0.12, 'DtDtDttD', 1.15, 0.2);
      const under = ['Em', 'G', 'D', 'Am', 'Bm'];
      for (let i = 0; i < n; i++) {
        const c = CHORDS[under[i % 5]];
        const at = AT.pour + i * BAR;
        b.strings(c, at, BAR, 1.3, 0.13, -12, 0.1);
        b.strings([c[0]], at, BAR, 1.3, 0.1, -36, 0.05);
        b.choir(c, at, BAR, 0.75, 'o', -24, 3, 0.1);
        for (let q = 0; q < 8; q++) b.strings([c[q % 3]], at + q * E, E * 0.4, 2.6, 0.18, 0, 0.02);
      }
      b.horns(tune('e4 b2 e2 | G4 f2 d2 | A4 G2 f2 | e6'), AT.pour, E, 1.5, -24, 6, 1.5);
      b.roll(AT.hit2 - 1.1, 1, 0.3, 1.2);
    }
    // ---- Nowhere left to go: both tunes at once
    b.war(AT.hit2, 1.5, 0.74);
    b.ting(AT.hit2, 2.4, 1500);
    {
      const { E, n, BAR } = drive(AT.hit2, AT.gate - 0.05, 'D.tDD.tD', 1.2);
      const under = ['A', 'D', 'G', 'A', 'D', 'G', 'E', 'A'];
      for (let i = 0; i < n; i++) {
        const c = CHORDS[under[i % 8]];
        const at = AT.hit2 + i * BAR;
        b.strings(c, at, BAR, 1.5, 0.15, -12, 0.1);
        b.strings(c, at, BAR, 0.9, 0.14, 0, 0.1);
        b.choir(c, at, BAR, 1, 'a', 0, 2, 0.1);
        b.choir([c[0]], at, BAR, 0.8, 'a', -24, 3, 0.1);
        for (const k of [2, 3, 6, 7]) b.snare(at + k * E, 0.75);
      }
      b.horns(BRIGHT(TUNE_B), AT.hit2, E, 1.5, -12, 6, 1.4);
    }
    // ---- A gate. A breath. And then the pipes, for the first time since the siege began
    b.strings([-5, 2], AT.gate, AT.open - AT.gate, 1, 0.08, -12, 0.1);
    b.war(AT.open, 1.5, 0.8);
    {
      const { E, n, BAR } = drive(AT.open + 0.35, AT.last, 'DttDttDt', 1.1);
      b.drones(AT.open - 0.1, AT.end - AT.open + 1, 1, 0.5);
      for (const p of [0.05, -0.45, 0.5]) b.pipe(BRIGHT(TUNE_A), AT.open + 0.35 + b.rnd() * 0.01, E, 0.9, p);
      for (let i = 0; i < n; i++) b.strings(CHORDS[['A', 'G', 'A', 'E', 'A'][i % 5]], AT.open + 0.35 + i * BAR, BAR, 1.2, 0.13, -12, 0.1);
      // ---- The sun, and everybody
      b.ting(AT.last, 2.4, 1700);
      const L = (AT.end - AT.last) / 5;
      for (const [i, c] of ['D', 'A', 'G', 'E', 'A'].entries()) {
        const at = AT.last + i * L;
        b.strings(CHORDS[c], at, L + (i > 3 ? 3 : 0), 1.7, 0.16, -12, 0.1);
        b.strings(CHORDS[c], at, L + (i > 3 ? 3 : 0), 1, 0.15, 0, 0.1);
        b.choir(CHORDS[c], at, L + (i > 3 ? 2.6 : 0), 1.2, 'a', 0, 3, 0.1);
        b.choir([CHORDS[c][0]], at, L + (i > 3 ? 2.6 : 0), 0.9, 'a', -24, 3, 0.1);
        b.horns([[CHORDS[c][0], 1], [CHORDS[c][2], 1]], at, L / 2, 1.5, -12, 6, 1.3);
        for (const k of [0, 3, 4, 6]) b.war(at + (k * L) / 8, k ? 0.6 : 1.1);
        for (let k = 0; k < 8; k++) if (i < 4) b.snare(at + (k * L) / 8, k % 2 ? 0.4 : 0.7);
      }
      b.war(AT.end - 0.3, 1.4, 0.8);
    }
    b.finish('pincer', { room: 0.6, fadeIn: 0.05, fadeOut: 2.4, loud: -16 });
  },
  /** The end: everybody who played in this story, one after the other. */
  credits() {
    const E = 0.42;
    const BAR = E * 8;
    const b = new Band(2 + BAR * 34 + 7, 67);
    let t = 2;
    b.wind(0.4);
    bars(UNDER_A, t, BAR, (c, at) => b.arpeggio('lyre', c, at, E, [0, 1, 2, 3, 4, 3, 2, 1], 0.5, -12));
    b.blow('ocarina', TUNE_A, t, E, 0.8, 0.15);
    t += BAR * 8;
    b.fiddle(TUNE_A, t, E, 0.8, -0.3);
    b.blow('whistle', TUNE_B, t, E, 0.35, 0.45, 12);
    bars(UNDER_A, t, BAR, (c, at) => {
      b.arpeggio('harp', c, at, E, [0, 2, 3, 4, 5, 4, 3, 2], 0.45, -12);
      b.strings(c, at, BAR, 0.8);
      b.beat('D..tD.t.', at, E, 0.6);
    });
    t += BAR * 8;
    b.drones(t - 0.8, BAR * 16 + 1.6, 0.8, 1.2);
    for (const [l, p] of [[0.8, 0.05], [0.5, 0.5]]) b.pipe(TUNE_B, t, E, l, p);
    b.horns(TUNE_A, t, E, 0.4, -12, 3);
    bars(UNDER_B, t, BAR, (c, at) => {
      b.strings(c, at, BAR, 1.3, 0.11);
      b.choir(c, at, BAR, 0.6, 'a', -12, 2);
      b.beat(REEL, at, E, 0.9);
      b.war(at, 0.7);
    });
    t += BAR * 8;
    for (const [l, p] of [[0.8, 0.05], [0.5, -0.5]]) b.pipe(BRIGHT(TUNE_A), t, E, l, p);
    bars(['A', 'G', 'A', 'E', 'A', 'D', 'G', 'A'], t, BAR, (c, at) => {
      b.strings(c, at, BAR, 1.4, 0.13);
      b.choir(c, at, BAR, 0.8, 'a', -12, 2);
      b.horns([[c[0], 8]], at, E, 0.7, -12, 3);
      b.beat(REEL, at, E, 1);
      b.war(at, 0.8);
    });
    t += BAR * 8;
    b.arpeggio('lyre', CHORDS.A, t, E * 1.3, [0, 1, 2, 3, 4, 5], 0.55, -12);
    b.blow('ocarina', tune('e4 a10'), t + E * 2, E, 0.7, 0.15);
    b.finish('credits', { room: 0.65, fadeIn: 1, fadeOut: 5 });
  },
  /** Tripolis burns: low voices, a bell far off, and one flute that remembers another evening. */
  tripolis() {
    const E = 0.6;
    const BAR = E * 6;
    const b = new Band(BAR * 20 + 6, 71, 440);
    b.fire(0.5, 0.5);
    const under = ['Am', 'F', 'Dm', 'Am', 'F', 'C', 'E', 'Am'];
    const song = tune("e4 d2 | c4 a2 | d3 e1 f'2 | e6 | A3 G1 h2 | G3 e1 c2 | b4 X'2 | a6".replace("f'2", 'h2').replace("X'2", 'd2'));
    let t = 0.8;
    for (let i = 0; i < 2; i++) b.strings(CHORDS.Am, t + i * BAR, BAR, 0.7, 0.045, -24);
    b.bell(t + 0.6, 0.8, -12);
    t += BAR * 2;
    b.blow('flute', song, t, E, 0.7, 0.2);
    bars(under, t, BAR, (c, at) => b.strings(c, at, BAR, 0.75, 0.05, -24));
    b.bell(t + BAR * 4, 0.6, -12);
    t += BAR * 8;
    b.fiddle(song, t, E, 0.6, -0.3, -12);
    bars(under, t, BAR, (c, at, i) => {
      b.strings(c, at, BAR, 0.8, 0.055, -24);
      b.choir(c, at, BAR, 0.45, 'u', -24, 2, 1.1);
      if (i % 2 === 0) b.pluck('harp', c[0] - 24, at, 0.6, -0.3);
    });
    b.bell(t + BAR * 6, 0.7, -12);
    b.finish('tripolis', { room: 0.85, fadeIn: 1.5, loud: -20 });
  },
  /** The last stand at the docks: a line of shields and the largest drums they have. */
  docks() {
    const E = 0.25;
    const BAR = E * 16;
    const b = new Band(BAR * 14 + 4, 73, 440);
    const under = ['Am', 'Am', 'F', 'G', 'Am', 'C', 'Dm', 'E'];
    for (let i = 0; i < 14; i++) {
      const at = 0.1 + i * BAR;
      const c = CHORDS[under[i % 8]];
      b.beat(i % 4 === 3 ? 'D..D..D.D.DDDDDD' : 'D..D..D.D..D..t.', at, E, 1, (t, l, k) => b.war(t, l, k === 'D' ? 1 : 1.4));
      b.beat('..t...t...t...tt', at, E, 0.8, (t, l) => b.snare(t, l * 0.7));
      // Low strings that saw on, twice for every beat
      for (let q = 0; q < 16; q++) if (q % 4 !== 3) b.strings([c[0]], at + q * E, E * 0.35, 3.4, 0.14, -24, 0.03);
      if (i > 1) b.choir(c, at, BAR * 0.92, i > 5 ? 1 : 0.6, 'o', -24, 2, 0.2);
      if (i > 5) b.horns([[c[0], 6], [c[1], 2], [c[2], 8]], at, E, 0.9, -12, 4, 1.1);
    }
    b.finish('docks', { room: 0.55, fadeIn: 0.1, loud: -17 });
  },
  /** On the water at night, with what is left. */
  ship() {
    const E = 0.62;
    const BAR = E * 6;
    const b = new Band(2 + BAR * 18 + 6, 79, 440);
    b.waves(0.9);
    const under = ['Am', 'C', 'G', 'Am', 'F', 'C', 'Em', 'Am'];
    const song = tune('a2 c2 e2 | G4 e2 | d3 c1 b2 | a6 | c2 e2 A2 | G3 e1 c2 | b4 g2 | a6');
    let t = 2;
    b.arpeggio('lyre', CHORDS.Am, t, E, [0, 2, 3, 4, 3, 2], 0.5, -12);
    b.arpeggio('lyre', CHORDS.Am, t + BAR, E, [0, 2, 3, 5, 3, 2], 0.5, -12);
    t += BAR * 2;
    b.blow('ocarina', song, t, E, 0.8, 0.15);
    bars(under, t, BAR, (c, at) => b.arpeggio('lyre', c, at, E, [0, 2, 3, 4, 3, 2], 0.44, -12));
    t += BAR * 8;
    b.blow('ocarina', song, t, E, 0.6, 0.15);
    b.fiddle(tune('e6 | e6 | d6 | c6 | a6 | c6 | b6 | a6'), t, E, 0.45, -0.35, -12);
    bars(under, t, BAR, (c, at, i) => {
      b.arpeggio('lyre', c, at, E, [0, 2, 3, 5, 4, 2], 0.44, -12);
      b.strings(c, at, BAR, 0.5, 0.05);
      if (i % 2) b.drop(c[1], at + E * 3, 0.5, 0.45);
    });
    b.finish('ship', { room: 0.8, fadeIn: 1.8, loud: -20 });
  },
  /** Athanor: white stone, morning light, lyres in the street. */
  athanor() {
    const E = 0.26;
    const BAR = E * 6;
    const b = new Band(1 + BAR * 36 + 4, 83, 440);
    const M = { I: [0, 4, 7], IV: [5, 9, 12], V: [-5, -1, 2], vi: [-3, 0, 4], ii: [2, 5, 9] };
    const under = ['I', 'IV', 'I', 'V', 'vi', 'IV', 'V', 'I'];
    const under2 = ['vi', 'IV', 'I', 'V', 'vi', 'ii', 'V', 'I'];
    const song = tune('e2 x1 e2 A1 | f3 e2 d1 | x2 b1 a2 x1 | b6 | x2 e1 f2 A1 | A3 f2 d1 | e2 d1 b2 x1 | a6');
    const song2 = tune("A2 B1 X2 B1 | A3 f3 | e2 f1 e2 x1 | b6 | A2 B1 X2 E1 | D3 B3 | A2 h1 B2 h1 | A6".replace(/h1/g, 'f1'));
    let t = 1;
    const lyres = (list, at, loud) => list.forEach((k, i) => {
      b.arpeggio('lyre', M[k], at + i * BAR, E, [0, 2, 3, 4, 3, 2], loud, -12, -0.4);
      b.arpeggio('harp', M[k], at + i * BAR, E * 3, [0, 2], loud * 0.6, -24, 0.3);
    });
    const step = (at, n, loud) => { for (let i = 0; i < n; i++) { b.beat('D.tt.t', at + i * BAR, E, loud); b.ting(at + i * BAR + E * 3, 0.7); } };
    lyres(['I', 'IV', 'I', 'V'], t, 0.6);
    t += BAR * 4;
    lyres(under, t, 0.55);
    b.blow('flute', song, t, E, 0.8, 0.25);
    step(t, 8, 0.45);
    t += BAR * 8;
    lyres(under2, t, 0.55);
    b.blow('flute', song2, t, E, 0.7, 0.25);
    b.strings(M.I, t, 0.1, 0.01);
    under2.forEach((k, i) => b.strings(M[k], t + i * BAR, BAR, 0.8, 0.09));
    step(t, 8, 0.55);
    t += BAR * 8;
    lyres(under, t, 0.5);
    b.fiddle(song, t, E, 0.5, -0.3);
    b.blow('flute', song.map(([n, l]) => [n === null ? n : n + 12, l]), t, E, 0.35, 0.35);
    under.forEach((k, i) => b.strings(M[k], t + i * BAR, BAR, 1, 0.1));
    step(t, 8, 0.6);
    t += BAR * 8;
    lyres(under2, t, 0.55);
    b.blow('flute', song2, t, E, 0.7, 0.25);
    under2.forEach((k, i) => {
      b.strings(M[k], t + i * BAR, BAR, 1, 0.1);
      b.choir(M[k], t + i * BAR, BAR, 0.3, 'a', 0, 1, 0.5);
    });
    step(t, 8, 0.55);
    b.finish('athanor', { room: 0.5, loud: -19 });
  },
  /** Lady Quillamere receives: a waltz for guests. The second time round something under the water dances along. */
  stillmere() {
    const E = 0.215;
    const BAR = E * 6;
    const b = new Band(0.1 + BAR * 48 + 0.1, 71, 440);
    const song = tune('e4 c1 d1 | e2 d2 c2 | b4 g1 a1 | b6 | c4 b1 a1 | d2 c2 b2 | a3 b1 c1 d1 | e6');
    const song2 = tune('A4 g1 f1 | e2 f2 g2 | f4 e1 d1 | e6 | d4 c1 b1 | c2 d2 e2 | d2 b2 g2 | a6');
    const under = ['Am', 'C', 'G', 'Em', 'F', 'G', 'Am', 'E'];
    const under2 = ['F', 'C', 'Dm', 'Am', 'G', 'C', 'G', 'Am'];
    /** One, and two small steps after it. */
    const waltz = (list, at, loud) => list.forEach((k, i) => {
      const c = CHORDS[k];
      b.pluck('harp', c[0] - 24, at + i * BAR, loud * 1.1, -0.2);
      for (const q of [2, 4]) for (const n of c) b.pluck('lyre', n - 12, at + i * BAR + q * E, loud * 0.5, 0.25);
    });
    let t = 0.1;
    waltz(under, t, 0.75);
    b.blow('flute', song, t, E, 0.75, 0.2);
    t += BAR * 8;
    waltz(under2, t, 0.75);
    b.blow('flute', song2, t, E, 0.75, 0.2);
    under2.forEach((k, i) => b.strings(CHORDS[k], t + i * BAR, BAR, 0.7, 0.08));
    t += BAR * 8;
    waltz(under, t, 0.85);
    b.fiddle(song, t, E, 0.7, -0.3);
    b.blow('ocarina', song, t + E * 0.1, E, 0.5, 0.35);
    under.forEach((k, i) => {
      b.strings(CHORDS[k], t + i * BAR, BAR, 1, 0.1);
      b.war(t + i * BAR, 0.5, 1.2);
    });
    t += BAR * 8;
    waltz(under2, t, 0.85);
    b.fiddle(song2, t, E, 0.75, -0.3);
    under2.forEach((k, i) => {
      b.strings(CHORDS[k], t + i * BAR, BAR, 1.1, 0.1);
      b.choir(CHORDS[k], t + i * BAR, BAR, 0.5, 'a', 0, 2, 0.3);
      b.war(t + i * BAR, 0.65, 1.1);
    });
    t += BAR * 8;
    // The same tune, half a tone beside itself
    waltz(under, t, 0.8);
    b.fiddle(song, t, E, 0.85, -0.3);
    b.blow('ocarina', song.map(([n, l]) => [n === null ? n : n + 1, l]), t + E * 0.16, E, 0.4, 0.45);
    b.drones(t, BAR * 16, 0.5, 2);
    under.forEach((k, i) => {
      b.strings(CHORDS[k].map((n) => n - 12), t + i * BAR, BAR, 1.3, 0.12);
      b.choir(CHORDS[k], t + i * BAR, BAR, 0.75, 'a', -12, 3, 0.2);
      for (const [q, l] of [[0, 1], [2, 0.5], [4, 0.6]]) b.war(t + i * BAR + q * E, l, q ? 1.3 : 0.9);
    });
    t += BAR * 8;
    waltz(under2, t, 0.8);
    b.fiddle(song2, t, E, 0.9, -0.3);
    b.blow('flute', song2.map(([n, l]) => [n === null ? n : n + 12, l]), t, E, 0.45, 0.4);
    under2.forEach((k, i) => {
      b.strings(CHORDS[k], t + i * BAR, BAR, 1.4, 0.12);
      b.choir(CHORDS[k], t + i * BAR, BAR, 0.8, 'a', -12, 3, 0.2);
      for (const [q, l] of [[0, 1.1], [2, 0.55], [4, 0.65], [5, 0.4]]) b.war(t + i * BAR + q * E, l, q ? 1.3 : 0.9);
    });
    b.finish('stillmere', { room: 0.6, loud: -18 });
  },
  /** The road through the lost country: eyes everywhere, and no time to rest. */
  road() {
    const E = 0.29;
    const BAR = E * 6;
    const b = new Band(0.6 + BAR * 36 + 4, 89);
    const under = ['Am', 'Am', 'G', 'Am', 'C', 'G', 'Em', 'Am'];
    const song = tune('a3 c2 d1 | e4 d2 | c2 b1 g2 b1 | a6 | e3 G2 e1 | d4 c2 | b2 g1 b2 d1 | a6');
    b.wind(0.7);
    let t = 0.6;
    for (let part = 0; part < 4; part++) {
      bars(under, t, BAR, (c, at, i) => {
        // A low string that never stops walking
        for (let q = 0; q < 6; q++) b.pluck('bass', c[q === 3 ? 2 : 0] - 24, at + q * E, q % 3 ? 0.3 : 0.62, -0.1);
        b.beat(i % 4 === 3 ? 'D.tDtt' : 'D.tD.t', at, E, 0.7);
        if (part) b.strings(c, at, BAR, 0.35 + part * 0.12, 0.05, -24);
        if (part === 2 && i % 2) b.war(at + E * 5, 0.3);
      });
      if (part === 1) b.fiddle(song, t, E, 0.75, -0.3, -12);
      if (part === 2) b.blow('ocarina', song, t, E, 0.6, 0.3);
      if (part === 3) {
        b.fiddle(song, t, E, 0.7, -0.35, -12);
        b.blow('whistle', song, t, E, 0.4, 0.35, 12);
      }
      t += BAR * 8;
    }
    b.rainstick(BAR * 7, 4, 0.7);
    b.rainstick(BAR * 23, 4, 0.7);
    b.finish('road', { room: 0.45, loud: -19 });
  },
  /** The pass: they come down from the rocks, and the carts must not stop. */
  pass() {
    const E = 0.165;
    const BAR = E * 16;
    const b = new Band(BAR * 20 + 4, 97);
    const under = ['Am', 'Am', 'C', 'G', 'Am', 'F', 'G', 'Em'];
    const call = tune('a4 z2 c2 e6 z2 | d4 c2 b2 a8 | a4 z2 c2 G6 z2 | e4 d4 e8');
    for (let i = 0; i < 20; i++) {
      const at = 0.05 + i * BAR;
      const c = CHORDS[under[i % 8]];
      b.beat(i % 4 === 3 ? 'DttDttDtDttDDDDD' : 'DttDttDtDttDttDt', at, E, 0.95, (t, l, k) => b.war(t, l * (k === 'D' ? 0.85 : 0.32), k === 'D' ? 1.02 : 1.6));
      for (const q of [4, 12]) b.snare(at + q * E, 0.9);
      for (let q = 0; q < 16; q++) b.strings([c[q % 4 === 3 ? 2 : 0]], at + q * E, E * 0.3, q % 4 ? 2.4 : 3.6, 0.17, -12, 0.02);
      if (i > 3) b.strings(c, at, BAR, 0.8, 0.08, -24, 0.2);
      if (i > 11) b.choir(c, at, BAR, 0.6, 'a', -12, 2, 0.15);
    }
    for (const n of [4, 8, 12, 16]) b.horns(call, 0.05 + n * BAR, E, n > 8 ? 1.25 : 0.9, -12, 4, 1.4);
    b.finish('pass', { room: 0.4, fadeIn: 0.05, loud: -17 });
  },
};

const want = process.argv.slice(2).filter((x) => THEMES[x]);
for (const name of want.length ? want : Object.keys(THEMES)) THEMES[name]();
