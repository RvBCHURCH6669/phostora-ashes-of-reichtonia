import '@fontsource/alegreya-sans/latin-500.css';
import { BLUE_FRAMES, forge, type Lantern } from './art/silver';
import { cage } from './art/lantern-alts/cage';
import { crescent } from './art/lantern';
import { cathedral } from './art/lantern-alts/cathedral';
import { orb } from './art/lantern-alts/orb';
import { traveller } from './art/lantern-alts/traveller';

/** A hidden page that shows the five lanterns side by side, at the size of a sign and at the size of the loading screen. */
const all: Lantern[] = [cage, orb, cathedral, crescent, traveller];
const root = document.getElementById('lanterns')!;
root.style.cssText = "display:flex;gap:26px;justify-content:center;align-items:flex-end;min-height:100vh;box-sizing:border-box;padding:20px;flex-wrap:wrap;font:500 17px 'Alegreya Sans',sans-serif;text-align:center";
const canvas = (l: Lantern, h: number, k: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  const draw = (f: number): void => {
    const p = forge(l, h, f);
    if (c.width !== p.w) [c.width, c.height] = [p.w, p.h];
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.px), p.w, p.h), 0, 0);
  };
  draw(0);
  c.style.cssText = `image-rendering:pixelated;width:${c.width * k}px;filter:drop-shadow(0 0 ${h / 3}px rgb(70 140 255 / 45%))`;
  let f = 0;
  setInterval(() => draw((f = (f + 1) % BLUE_FRAMES)), 110);
  return c;
};
for (const l of all) {
  const box = document.createElement('div');
  const small = document.createElement('div');
  small.style.cssText = 'display:flex;gap:16px;justify-content:center;align-items:flex-end;margin:22px 0 10px';
  small.append(canvas(l, 30, 1), canvas(l, 30, 1.5), canvas(l, 30, 2));
  const name = document.createElement('p');
  name.textContent = l.name;
  box.append(canvas(l, 96, 3), small, name);
  root.append(box);
}
