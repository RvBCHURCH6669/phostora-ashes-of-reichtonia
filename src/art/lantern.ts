import type { Lantern } from './silver';

/**
 * THE lantern: the sign of a save and of every journey. A small, rich one that hangs in a new moon, with a dagger below it, as
 * they make them in Aeriador. Four others wait in `lantern-alts`; to use one of them, change the import in `src/ui/lantern.ts`.
 */
export const crescent: Lantern = {
  id: 'crescent', name: 'Hanging lantern in a crescent', wide: 0.78, flame: { y: 0.755, tall: 0.29 },
  build(s) {
    s.ring(0, 0.05, 0.04, 0.018);
    s.turned(0.09, 0.15, () => 0.012, 0.6);
    // The great moon, open at the top, with the lantern between its points
    s.moon(0, 0.56, 0.375, [0, -0.3]);
    s.turned(0.15, 0.3, (k) => 0.02 + 0.13 * k ** 1.7, 0.52, [0.225, 0.265]);
    s.turned(0.3, 0.335, () => 0.165, 0.6);
    const body = (k: number): number => 0.115 + 0.045 * Math.sin(Math.PI * k);
    s.glass(0.335, 0.79, body);
    for (const at of [-1, 1]) s.bar(0.335, 0.79, body, at, 0.02);
    s.turned(0.755, 0.795, (k) => 0.035 + k * 0.04, 0.46);
    s.turned(0.79, 0.825, () => 0.16, 0.6);
    s.engrave(0.8, 0.15, 0.03);
    s.turned(0.825, 0.9, (k) => 0.13 - 0.1 * k, 0.46);
    // A dagger points down from it
    s.turned(0.9, 0.915, () => 0.045, 0.62);
    s.turned(0.915, 1, (k) => 0.018 * (1 - k) + 0.004, 0.7);
  },
};
