/** Colour helpers. A colour is a number such as 0xff8800. */
export const red = (c: number): number => (c >> 16) & 255;
export const green = (c: number): number => (c >> 8) & 255;
export const blue = (c: number): number => c & 255;
const byte = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
export const rgb = (r: number, g: number, b: number): number => (byte(r) << 16) | (byte(g) << 8) | byte(b);
export const mix = (a: number, b: number, k: number): number =>
  rgb(red(a) + (red(b) - red(a)) * k, green(a) + (green(b) - green(a)) * k, blue(a) + (blue(b) - blue(a)) * k);
export const dim = (c: number, k: number): number => rgb(red(c) * k, green(c) * k, blue(c) * k);

/** Steps from deep shadow to highlight. Shadows drift to violet and highlights to warm light, like the reference. */
export function ramp(base: number, steps = 7, contrast = 1): number[] {
  const out: number[] = [];
  const mid = Math.floor(steps * 0.55);
  for (let i = 0; i < steps; i++) {
    if (i <= mid) {
      const k = 1 - i / mid;
      out.push(mix(dim(base, 1 - 0.72 * k * contrast), 0x1a0c30, 0.38 * k * contrast));
    } else {
      const k = (i - mid) / (steps - 1 - mid);
      out.push(mix(base, 0xfff0d2, 0.55 * k * contrast));
    }
  }
  return out;
}
