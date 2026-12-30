type Child = Node | string | null | undefined | false;
type Props = Partial<{
  class: string;
  onclick: (e: MouseEvent) => void;
  [key: string]: unknown;
}>;

/** Builds one page element. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k.startsWith('on')) (el as unknown as Record<string, unknown>)[k] = v;
    else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

export function button(label: string, onclick: () => void, cls = ''): HTMLButtonElement {
  return h('button', { class: `btn ${cls}`, type: 'button', onclick }, label);
}

/** Moves the highlight to the nearest button in a direction. Used by the arrow keys and, later, the controller. */
export function moveFocus(root: HTMLElement, dx: number, dy: number): void {
  const items = [...root.querySelectorAll<HTMLElement>('button, input, textarea')].filter(
    (e) => e.offsetParent !== null && !(e as HTMLButtonElement).disabled,
  );
  const now = document.activeElement as HTMLElement | null;
  if (!now || !items.includes(now)) {
    items[0]?.focus();
    return;
  }
  const a = now.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === now) continue;
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2 - ax;
    const y = b.top + b.height / 2 - ay;
    const along = x * dx + y * dy;
    if (along <= 2) continue;
    const score = along + Math.abs(x * dy + y * dx) * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  best?.focus();
  best?.scrollIntoView({ block: 'nearest' });
}

/** A message that fades away on its own. */
export function toast(root: HTMLElement, text: string): void {
  root.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, text);
  root.append(el);
  setTimeout(() => el.remove(), 2600);
}
