import { handheld, settings } from '../core/settings';

/** How much larger than drawn everything on the page is. Whoever works with places on the page has to divide by it. */
export const size = { zoom: 1 };
const STEP = { s: 0.86, m: 1, l: 1.2 } as const;
/** All menus are laid out for a screen of this size. On a larger one they grow with it. */
const WIDE = 1280;
const TALL = 720;

/** Works out how large the menus and the display are: by the screen, by the player's wish, and by who sits on a couch with a controller. */
export function fitPage(pad: boolean): void {
  const hand = handheld();
  const room = Math.min(innerWidth / WIDE, innerHeight / TALL);
  const base = hand ? 1 : Math.max(1, room);
  const small = hand || room < 0.9;
  const wish = small ? { s: 0.92, m: 1, l: 1.08 }[settings.uiScale] : STEP[settings.uiScale];
  const couch = pad && !small ? 1.1 : 1;
  const zoom = Math.round(base * wish * couch * 1000) / 1000;
  size.zoom = zoom;
  const css = document.documentElement.style;
  css.setProperty('--zoom', String(zoom));
  css.setProperty('--hud', String(settings.hudScale));
  css.setProperty('--text', String(settings.textScale));
  css.setProperty('--btn', String(settings.buttonSize));
}
/** The size of the page as the menus count it. */
export const pageSize = (): { w: number; h: number } => ({ w: innerWidth / size.zoom, h: innerHeight / size.zoom });
