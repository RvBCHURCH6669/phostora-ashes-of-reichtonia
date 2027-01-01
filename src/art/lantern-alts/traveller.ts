import type { Lantern } from '../silver';

/** A plain, sturdy one for the road, with a handle that hooks over a belt or a branch. */
export const traveller: Lantern = {
  id: 'traveller', name: 'Travelling lantern with a hooked handle', wide: 0.66, flame: { y: 0.8, tall: 0.31 },
  build(s) {
    // The handle: a wide bow with a hook at its top
    s.ring(0, 0.34, 0.245, 0.024, 0.6, (a) => Math.sin(a) < 0.12);
    s.ring(0.035, 0.06, 0.04, 0.022, 0.62, (a) => !(a > 1.7 && a < 3));
    s.turned(0.2, 0.235, () => 0.05, 0.56);
    s.turned(0.235, 0.345, (k) => 0.09 + 0.09 * k, 0.5, [0.29]);
    s.ball(-0.245, 0.37, 0.022);
    s.ball(0.245, 0.37, 0.022);
    s.turned(0.345, 0.395, () => 0.225, 0.56);
    const body = (): number => 0.175;
    s.glass(0.395, 0.84, body);
    for (const at of [-1, 1]) s.bar(0.395, 0.84, body, at, 0.034);
    s.rod(0.17, 0.41, 0, 0.62, 0.014, 0.46);
    s.rod(0, 0.62, 0.17, 0.83, 0.014, 0.4);
    s.turned(0.8, 0.845, (k) => 0.05 + k * 0.05, 0.46);
    s.turned(0.84, 0.9, () => 0.225, 0.56);
    s.turned(0.9, 0.985, () => 0.2, 0.44, [0.94]);
  },
};
