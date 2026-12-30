import { add, glowing, lerp3, mat, pitch, turnAxes, type Material, type Shape, type V3 } from './bake';
import { beastPose } from './demons';
import { noise3 } from './noise';

// The animals that go with a ranger. Unlike everything from the pit, they still have all their skin.

const fur = (colour: number, rough = 0.5): Material => mat(colour, { pattern: (u, v, w) => (noise3(u * 26, v * 12, w * 20, 6) - 0.5) * rough });

/** A big grey wolf with a leather collar. */
export function wolf(clip: string, t: number, frame: number): Shape[] {
  const TAU = Math.PI * 2;
  const s: Shape[] = [];
  const { bodyUp, bodyTip, headUp, headOut, jaw, paws } = beastPose(clip === 'death' ? 'idle' : clip, t, frame);
  const coat = fur(0x7e7f92);
  const back = fur(0x4c4b60, 0.6);
  const belly = fur(0xcfc8c4, 0.4);
  const leg = fur(0xa9a5ac, 0.4);
  const black = mat(0x1c1622, { shine: 0.5 });
  const mid: V3 = [0, 0, 0.66];
  const B = (p: V3): V3 => add(add(pitch(add(p, [0, 0, -0.66]), bodyTip), mid), [0, 0, bodyUp]);
  const axes = turnAxes((p) => pitch(p, bodyTip));
  s.push({ k: 'egg', c: B([0, 0.3, 0.68]), r: [0.2, 0.3, 0.25], axes, m: coat, part: 1 });
  s.push({ k: 'egg', c: B([0, -0.06, 0.68]), r: [0.165, 0.36, 0.19], axes, m: coat, part: 1 });
  s.push({ k: 'egg', c: B([0, -0.38, 0.68]), r: [0.17, 0.22, 0.205], axes, m: coat, part: 1 });
  s.push({ k: 'egg', c: B([0, 0.36, 0.54]), r: [0.13, 0.2, 0.15], axes, m: belly, part: 1 });
  s.push({ k: 'tube', a: B([0, 0.36, 0.84]), b: B([0, -0.42, 0.8]), ra: 0.13, rb: 0.1, m: back, part: 1 });
  // Ruff around the neck
  const skull = add(B([0, 0.72, 1.0]), [0, headOut, headUp]);
  s.push({ k: 'tube', a: B([0, 0.34, 0.8]), b: skull, ra: 0.21, rb: 0.135, m: coat, part: 2 });
  s.push({ k: 'tube', a: B([0, 0.44, 0.64]), b: add(skull, [0, 0.02, -0.12]), ra: 0.14, rb: 0.08, m: belly, part: 2 });
  s.push({ k: 'egg', c: lerp3(B([0, 0.34, 0.8]), skull, 0.62), r: [0.178, 0.055, 0.178], axes: turnAxes((p) => pitch(p, -0.75)), m: mat(0x7a4424, { shine: 0.3 }), part: 3 });
  s.push({ k: 'dab', c: add(lerp3(B([0, 0.34, 0.8]), skull, 0.62), [0, 0.12, -0.14]), r: 0.036, m: mat(0xf0bd4e, { shine: 0.8 }) });
  // Head
  const nod = headUp * -1.3;
  const H = (p: V3): V3 => add(skull, pitch(p, nod));
  const face = turnAxes((p) => pitch(p, nod));
  s.push({ k: 'egg', c: H([0, 0.02, 0.01]), r: [0.135, 0.15, 0.125], axes: face, m: coat, part: 10 });
  s.push({ k: 'tube', a: H([0, -0.05, 0.075]), b: H([0, 0.12, 0.055]), ra: 0.075, rb: 0.05, m: back, part: 10 });
  s.push({ k: 'tube', a: H([0, 0.1, -0.015]), b: H([0, 0.31, -0.05]), ra: 0.078, rb: 0.046, m: leg, part: 11 });
  s.push({ k: 'egg', c: H([0, 0.345, -0.035]), r: [0.032, 0.026, 0.026], axes: face, m: black, part: 12 });
  const drop = jaw * 0.2;
  s.push({ k: 'tube', a: H([0, 0.08, -0.08]), b: H([0, 0.27, -0.1 - drop]), ra: 0.052, rb: 0.032, m: belly, part: 13 });
  if (jaw > 0.3) {
    s.push({ k: 'tube', a: H([0, 0.1, -0.06 - drop * 0.3]), b: H([0, 0.27, -0.065 - drop * 0.6]), ra: 0.035, rb: 0.02, m: mat(0xb02a44), part: 14 });
    for (const x of [-1, 1]) s.push({ k: 'tube', a: H([x * 0.036, 0.27, -0.06]), b: H([x * 0.036, 0.275, -0.115]), ra: 0.013, rb: 0.004, m: mat(0xfff4e0), part: 15 });
  }
  for (const x of [-1, 1]) {
    s.push({ k: 'tube', a: H([x * 0.075, -0.045, 0.1]), b: H([x * 0.105, -0.07, 0.25]), ra: 0.05, rb: 0.008, m: back, part: 16 });
    s.push({ k: 'tube', a: H([x * 0.078, -0.015, 0.11]), b: H([x * 0.1, -0.045, 0.21]), ra: 0.024, rb: 0.006, m: mat(0xc88a8a), part: 17 });
    s.push({ k: 'egg', c: H([x * 0.115, 0.04, -0.035]), r: [0.045, 0.085, 0.06], axes: face, m: belly, part: 11 });
    s.push({ k: 'dab', c: H([x * 0.077, 0.125, 0.045]), r: 0.032, m: black });
    s.push({ k: 'dab', c: H([x * 0.074, 0.142, 0.045]), r: 0.02, m: glowing(0xffc83a) });
  }
  // Legs
  const legs: [V3, V3, V3, V3, number][] = [
    [[0.13, 0.36, 0.58], [0.15, 0.3, 0.34], [0.14, 0.35, 0.14], [0.14, 0.42, 0.05], 0.085],
    [[-0.13, 0.36, 0.58], [-0.15, 0.3, 0.34], [-0.14, 0.35, 0.14], [-0.14, 0.42, 0.05], 0.085],
    [[0.12, -0.4, 0.6], [0.16, -0.28, 0.36], [0.14, -0.5, 0.2], [0.14, -0.4, 0.05], 0.1],
    [[-0.12, -0.4, 0.6], [-0.16, -0.28, 0.36], [-0.14, -0.5, 0.2], [-0.14, -0.4, 0.05], 0.1],
  ];
  legs.forEach(([a, b, c, d, r], i) => {
    const [fwd, lift] = paws[i]!;
    const top = B(a);
    const knee = add(lerp3(B(b), b, 0.4), [0, fwd * 0.5, lift * 0.7]);
    const heel = add(c, [0, fwd * 0.9, lift]);
    const paw = add(d, [0, fwd, lift]);
    s.push({ k: 'egg', c: top, r: [r, r * 1.4, r * 1.6], axes, m: coat, part: 20 + i });
    s.push({ k: 'tube', a: top, b: knee, ra: r * 0.95, rb: r * 0.62, m: coat, part: 20 + i });
    s.push({ k: 'tube', a: knee, b: heel, ra: r * 0.58, rb: r * 0.46, m: leg, part: 20 + i });
    s.push({ k: 'tube', a: heel, b: paw, ra: r * 0.46, rb: r * 0.5, m: leg, part: 20 + i });
    s.push({ k: 'egg', c: add(paw, [0, 0.03, -0.005]), r: [r * 0.66, r * 0.9, r * 0.45], m: belly, part: 20 + i });
  });
  // A thick tail that swings
  const wag = Math.sin(t * TAU) * (clip === 'idle' ? 0.12 : 0.05);
  const up = clip === 'run' || clip === 'attack' ? 0.16 : -0.12;
  s.push({ k: 'tube', a: B([0, -0.54, 0.76]), b: B([wag * 0.5, -0.76, 0.76 + up * 0.6]), ra: 0.07, rb: 0.095, m: back, part: 30 });
  s.push({ k: 'tube', a: B([wag * 0.5, -0.76, 0.76 + up * 0.6]), b: B([wag, -0.98, 0.72 + up]), ra: 0.095, rb: 0.02, m: coat, part: 30 });
  if (clip !== 'death') return s;
  // Lies down on its side and waits for the fight to end
  const k = Math.min(1, frame / 3);
  const roll = (p: V3): V3 => {
    const a = k * 1.35;
    const z = p[2] - 0.1;
    return [p[0] * Math.cos(a) + z * Math.sin(a), p[1], -p[0] * Math.sin(a) + z * Math.cos(a) + 0.12];
  };
  return s.map((q): Shape => (q.k === 'tube' ? { ...q, a: roll(q.a), b: roll(q.b) } : q.k === 'egg' ? { ...q, c: roll(q.c), axes: undefined } : 'c' in q ? { ...q, c: roll(q.c) } : q));
}

/** A hawk in the air, seen from above and behind. Its middle is at the height it is drawn at. */
export function hawk(clip: string, t: number): Shape[] {
  const s: Shape[] = [];
  const brown = mat(0x6e4630, { pattern: (u, v) => (Math.sin(v * 60 + u * 14) > 0.5 ? -0.12 : 0.05) });
  const dark = mat(0x3e2620, { pattern: (u) => (Math.sin(u * 46) > 0.2 ? -0.1 : 0.08) });
  const pale = mat(0xe8d4b0, { pattern: (u, v) => (noise3(u * 30, v * 30, 1, 2) > 0.62 ? -0.3 : 0) });
  const gold = mat(0xf0b038, { shine: 0.5 });
  const dive = clip === 'dive';
  const beat = dive ? 0 : Math.sin(t * Math.PI * 2);
  s.push({ k: 'egg', c: [0, 0, 0], r: [0.085, 0.19, 0.08], m: brown, part: 1 });
  s.push({ k: 'egg', c: [0, 0.03, -0.035], r: [0.07, 0.15, 0.06], m: pale, part: 1 });
  s.push({ k: 'egg', c: [0, 0.2, 0.05], r: [0.062, 0.07, 0.06], m: brown, part: 2 });
  s.push({ k: 'tube', a: [0, 0.25, 0.045], b: [0, 0.3, 0.015], ra: 0.022, rb: 0.006, m: gold, part: 3 });
  for (const x of [-1, 1]) {
    s.push({ k: 'dab', c: [x * 0.04, 0.24, 0.07], r: 0.014, m: mat(0x140c14) });
    // Two bones and a hand of feathers
    const elbow: V3 = dive ? [x * 0.17, 0.02, 0.06] : [x * 0.25, 0.07, 0.05 + beat * 0.13];
    const tip: V3 = dive ? [x * 0.2, -0.36, 0.05] : [x * 0.56, -0.05, 0.05 + beat * 0.3 - Math.abs(beat) * 0.03];
    s.push({ k: 'tube', a: [x * 0.05, 0.04, 0.03], b: elbow, ra: 0.05, rb: 0.042, m: brown, part: 4 });
    s.push({ k: 'tube', a: elbow, b: tip, ra: 0.042, rb: 0.016, m: brown, part: 4 });
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const root = i < 3 ? lerp3([x * 0.07, 0.02, 0.02], elbow, (i + 1) / 3) : lerp3(elbow, tip, (i - 2) / 3);
      const long = 0.17 + 0.05 * Math.sin(k * 3);
      s.push({ k: 'tube', a: root, b: add(root, [x * k * (dive ? 0.02 : 0.11), -long, -0.015]), ra: 0.036, rb: 0.012, m: i % 2 ? dark : brown, part: 5 + (i % 2) });
    }
  }
  for (const x of [-0.05, 0, 0.05]) s.push({ k: 'tube', a: [x * 0.6, -0.15, 0], b: [x * (dive ? 0.8 : 2), -0.38, 0.0], ra: 0.036, rb: 0.022, m: x ? brown : dark, part: 8 });
  if (dive) for (const x of [-1, 1]) s.push({ k: 'tube', a: [x * 0.04, 0.08, -0.05], b: [x * 0.05, 0.2, -0.11], ra: 0.02, rb: 0.012, m: gold, part: 9 });
  return s;
}
