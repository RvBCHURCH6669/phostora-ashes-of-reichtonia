import type { Lantern } from '../silver';

/** A pointed one, built like the spire of a cathedral. */
export const cathedral: Lantern = {
  id: 'cathedral', name: 'Gothic spire', wide: 0.58, flame: { y: 0.8, tall: 0.33 },
  build(s) {
    s.ring(0, 0.045, 0.036, 0.018);
    s.ball(0, 0.095, 0.02);
    s.turned(0.1, 0.37, (k) => 0.01 + 0.16 * k ** 1.35, 0.5, [0.2, 0.27, 0.33]);
    // Small spires on the corners
    s.rod(0.185, 0.25, 0.185, 0.4, 0.026, 0.56);
    s.ball(-0.185, 0.24, 0.015);
    s.ball(0.185, 0.24, 0.015);
    s.rod(0.02, 0.24, 0.185, 0.37, 0.018, 0.5);
    s.turned(0.37, 0.41, () => 0.21, 0.58);
    s.engrave(0.383, 0.195, 0.034);
    const body = (): number => 0.165;
    s.glass(0.41, 0.85, body);
    // Pointed windows: two arches that meet in the middle of each side
    for (const at of [-1, 1]) s.bar(0.41, 0.85, body, at, 0.028);
    s.rod(0.165, 0.56, 0.09, 0.44, 0.018, 0.56);
    s.rod(0.09, 0.44, 0, 0.415, 0.018, 0.56);
    s.rod(0, 0.415, 0, 0.5, 0.016, 0.6, false);
    s.rod(0, 0.5, 0.085, 0.6, 0.014, 0.5);
    s.turned(0.81, 0.855, (k) => 0.05 + k * 0.05, 0.46);
    s.turned(0.85, 0.895, () => 0.215, 0.58);
    s.engrave(0.865, 0.2, 0.034);
    s.turned(0.895, 0.93, () => 0.18, 0.42);
    s.turned(0.93, 0.985, (k) => 0.2 + k * 0.02, 0.52);
  },
};
