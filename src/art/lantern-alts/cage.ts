import type { Lantern } from '../silver';

/** A tall classic cage lantern with a ring on top. */
export const cage: Lantern = {
  id: 'cage', name: 'Tall cage with a ring', wide: 0.56, flame: { y: 0.77, tall: 0.34 },
  build(s) {
    s.ring(0, 0.075, 0.062, 0.022);
    s.turned(0.135, 0.17, () => 0.03, 0.55);
    s.turned(0.17, 0.3, (k) => 0.045 + 0.155 * k ** 1.5, 0.5, [0.25]);
    s.turned(0.3, 0.345, () => 0.215, 0.56);
    s.engrave(0.315, 0.2, 0.032);
    const body = (): number => 0.165;
    s.glass(0.345, 0.82, body);
    for (const at of [-1, -0.5, 0.5, 1]) s.bar(0.345, 0.82, body, at, 0.022);
    s.ring(0, 0.58, 0.165, 0.014, 0.5, (a) => Math.abs(Math.sin(a)) < 0.16);
    s.turned(0.79, 0.825, (k) => 0.05 + k * 0.05, 0.46);
    s.turned(0.82, 0.87, () => 0.215, 0.56);
    s.engrave(0.838, 0.2, 0.032);
    s.turned(0.87, 0.93, (k) => 0.2 - 0.05 * k, 0.44);
    s.turned(0.93, 0.975, (k) => 0.17 + 0.03 * k, 0.5);
    s.ball(-0.15, 0.985, 0.016);
    s.ball(0.15, 0.985, 0.016);
  },
};
