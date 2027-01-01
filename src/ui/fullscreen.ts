import { touchDevice } from '../core/settings';

export const canFill = (): boolean => document.fullscreenEnabled === true;
export const isFull = (): boolean => !!document.fullscreenElement || (!touchDevice() && innerHeight >= screen.height - 1 && innerWidth >= screen.width - 1);
/** Into full screen, or out of it. Returns false when the browser does not allow it. */
export async function toggleFull(): Promise<boolean> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      if (touchDevice() && innerWidth < 1000) await o.lock?.('landscape').catch(() => undefined);
    }
    return true;
  } catch {
    // Some phones do not allow it. The game works fine without it.
    return false;
  }
}
