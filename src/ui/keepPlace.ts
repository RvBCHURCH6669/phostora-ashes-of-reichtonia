const THINGS = 'button, input, textarea';
const things = (screen: Element): HTMLElement[] => [...screen.querySelectorAll<HTMLElement>(THINGS)];
/** The name a button keeps when its list is drawn again. */
const nameOf = (e: HTMLElement): string => e.dataset.key ?? e.dataset.slot ?? e.dataset.pad ?? '';
const words = (e: HTMLElement): string => e.getAttribute('aria-label') ?? e.textContent?.trim() ?? '';

/**
 * After a choice the highlight stays on what was chosen: by touch, by keyboard and by controller. Many lists are drawn
 * anew after a choice, which throws away the button that had the highlight and puts the list back to its top. This
 * finds the same button again and puts the list back to where it was.
 */
export function keepPlace(root: HTMLElement): void {
  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(THINGS);
    const screen = el?.closest<HTMLElement>('.screen, .creator, .debug');
    if (!el || !screen) return;
    const name = nameOf(el);
    const text = words(el);
    const at = things(screen).indexOf(el);
    const tops = [...screen.querySelectorAll('.scroll')].map((s) => s.scrollTop);
    setTimeout(() => {
      if (el.isConnected) return;
      const now = screen.isConnected ? screen : screen.matches('.debug') ? root.querySelector<HTMLElement>('.debug') : null;
      if (!now) return;
      [...now.querySelectorAll('.scroll')].forEach((s, i) => (s.scrollTop = tops[i] ?? s.scrollTop));
      if (now.contains(document.activeElement) && document.activeElement !== now) return;
      const list = things(now);
      const near = (l: HTMLElement[]): HTMLElement | undefined => l.sort((a, b) => Math.abs(list.indexOf(a) - at) - Math.abs(list.indexOf(b) - at))[0];
      const same = (name ? list.find((b) => nameOf(b) === name) : undefined) ?? (words(list[at] ?? el) === text ? list[at] : undefined) ?? near(list.filter((b) => words(b) === text)) ?? list[Math.min(at, list.length - 1)];
      same?.focus({ preventScroll: true });
      same?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }, true);
}
