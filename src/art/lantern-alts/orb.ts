import type { Lantern } from '../silver';

/** A round one of glass and silver, with thin engraved bands. */
export const orb: Lantern = {
  id: 'orb', name: 'Round glass with engraved bands', wide: 0.74, flame: { y: 0.77, tall: 0.34 },
  build(s) {
    s.ring(0, 0.065, 0.052, 0.02);
    s.turned(0.115, 0.15, () => 0.026, 0.55);
    s.turned(0.15, 0.28, (k) => 0.04 + 0.15 * k ** 0.6, 0.5, [0.2]);
    s.turned(0.28, 0.315, () => 0.2, 0.58);
    const globe = (k: number): number => 0.17 + 0.15 * Math.sin(Math.PI * k) ** 0.8;
    s.glass(0.315, 0.84, globe);
    for (const at of [-1, -0.56, 0.56, 1]) s.bar(0.315, 0.84, globe, at, 0.015);
    s.turned(0.555, 0.585, () => 0.318, 0.58);
    s.engrave(0.565, 0.3, 0.03);
    s.turned(0.795, 0.845, (k) => 0.06 + k * 0.05, 0.46);
    s.turned(0.84, 0.88, () => 0.2, 0.58);
    s.engrave(0.853, 0.19, 0.03);
    s.turned(0.88, 0.94, (k) => 0.17 - 0.08 * k, 0.45);
    s.turned(0.94, 0.985, (k) => 0.1 + 0.05 * k, 0.52);
  },
};
