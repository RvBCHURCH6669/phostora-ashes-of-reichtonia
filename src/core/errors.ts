import { DEV } from './mode';
import { t } from './strings';

const AGAIN = 'phostora.again';
const COUNT = 'phostora.falls';
/** Seconds the card stays before the game goes on by itself. */
const WAIT = 2.6;

/** An admin session is lost with the page. What comes back then is the title, and not the player's real game. */
export const restart = { toTitle: false };
/** Loads the page afresh and goes straight on from the newest save. */
export function startAgain(): void {
  try {
    if (!restart.toTitle) sessionStorage.setItem(AGAIN, '1');
  } catch {
    // Then the title screen comes first, with its Continue button
  }
  location.reload();
}
/** True once after `startAgain`. */
export function wantsAgain(): boolean {
  try {
    const yes = sessionStorage.getItem(AGAIN) === '1';
    sessionStorage.removeItem(AGAIN);
    return yes;
  } catch {
    return false;
  }
}

/** How often something broke within the last minute, also across a fresh start of the page. */
function falls(): number {
  const now = Date.now();
  let list: number[] = [];
  try {
    list = (JSON.parse(sessionStorage.getItem(COUNT) ?? '[]') as number[]).filter((x) => now - x < 60000);
    list.push(now);
    sessionStorage.setItem(COUNT, JSON.stringify(list));
  } catch {
    list.push(now);
  }
  return list.length;
}

/** Things a browser complains about that do no harm: a sound that may not start yet, a full screen that was refused. */
const HARMLESS = /ResizeObserver|^Script error|play\(\) request|interrupted by|user gesture|user activation|fullscreen|vibrat|wake ?lock/i;
const MILD = new Set(['AbortError', 'NotAllowedError', 'NotSupportedError', 'SecurityError', 'InvalidAccessError', 'QuotaExceededError']);
const harmless = (e: unknown): boolean => HARMLESS.test(e instanceof Error ? e.message : String(e)) || (e instanceof DOMException && MILD.has(e.name));

let card: HTMLElement | null = null;
let recover: (() => void) | null = null;
/** What brings the player back to the last checkpoint without loading the page anew. Set by the game. */
export const recoverWith = (f: () => void): void => void (recover = f);

/** Something broke. A friendly card, a moment to breathe, and then the last checkpoint. Never a white screen. */
export function showError(error: unknown): void {
  console.error(error);
  if (card) return;
  const times = falls();
  const el = document.createElement('div');
  card = el;
  el.className = 'error-screen';
  el.setAttribute('role', 'alert');
  const say = (tag: string, text: string): HTMLElement => {
    const e = document.createElement(tag);
    e.textContent = text;
    el.append(e);
    return e;
  };
  say('h1', t('error.title'));
  // If it happens again and again, the checkpoint itself may be the trouble: then only the player decides
  const stuck = times > 3;
  say('p', t(stuck ? 'error.stuck' : 'error.note'));
  let done = false;
  const on = (act: () => void) => (): void => {
    if (done) return;
    done = true;
    act();
  };
  const back = on(() => {
    // The first time without loading the page, because that is quicker. After that everything is made anew
    if (times > 1 || !recover) return startAgain();
    try {
      recover();
      el.remove();
      card = null;
    } catch (e) {
      console.error(e);
      startAgain();
    }
  });
  const row = document.createElement('div');
  const press = (text: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = text;
    b.onclick = act;
    row.append(b);
    return b;
  };
  press(t('error.retry'), back).dataset.a = '';
  if (stuck) press(t('fallen.title.quit'), on(() => location.reload()));
  el.append(row);
  if (DEV) say('pre', error instanceof Error ? `${error.message}\n\n${error.stack ?? ''}` : String(error));
  document.body.append(el);
  (row.firstElementChild as HTMLElement).focus();
  // Nobody has to press anything, not even somebody without a mouse
  setTimeout(stuck ? on(() => location.reload()) : back, (stuck ? 4 : 1) * WAIT * 1000);
}
/** The device cannot draw the game at all. Going back to a checkpoint would not help. */
export function cannotStart(error: unknown): void {
  console.error(error);
  const el = document.createElement('div');
  el.className = 'error-screen';
  for (const [tag, text] of [['h1', t('error.start')], ['p', t('error.start.note')]] as const) el.append(Object.assign(document.createElement(tag), { textContent: text }));
  document.body.append(el);
}
/** For the controller: the button of the card, while it shows. */
export const errorButton = (): HTMLElement | null => card?.querySelector<HTMLElement>('[data-a]') ?? null;

export function catchErrors(): void {
  addEventListener('error', (e) => {
    const what: unknown = e.error ?? e.message;
    if (!what) return;
    if (harmless(what)) console.warn(what);
    else showError(what);
  });
  addEventListener('unhandledrejection', (e) => {
    if (harmless(e.reason)) {
      e.preventDefault();
      console.warn(e.reason);
    } else showError(e.reason);
  });
}
