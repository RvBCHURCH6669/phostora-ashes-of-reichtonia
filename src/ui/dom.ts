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

/** Moves the highlight to the nearest button in a direction. Used by the arrow keys and the controller. */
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
  const down = dy !== 0;
  const way = down ? dy : dx;
  // The nearest thing in the same column or row, and the nearest thing anywhere in that direction
  let same: HTMLElement | null = null;
  let sameFar = Infinity;
  let any: HTMLElement | null = null;
  let anyScore = Infinity;
  let anyFar = Infinity;
  for (const el of items) {
    if (el === now) continue;
    const b = el.getBoundingClientRect();
    const [a0, a1, b0, b1] = down ? [a.top, a.bottom, b.top, b.bottom] : [a.left, a.right, b.left, b.right];
    const [c0, c1, d0, d1] = down ? [a.left, a.right, b.left, b.right] : [a.top, a.bottom, b.top, b.bottom];
    const far = ((b0 + b1) / 2 - (a0 + a1) / 2) * way;
    // It has to lie clearly on that side
    if (far <= 2 || (way > 0 ? b0 < a0 + 3 : b1 > a1 - 3)) continue;
    const beside = Math.max(0, Math.max(c0, d0) - Math.min(c1, d1));
    if (beside === 0) {
      const near = far + Math.abs((c0 + c1) / 2 - (d0 + d1) / 2) * 0.2;
      if (near < sameFar) {
        sameFar = near;
        same = el;
      }
    }
    // Sideways only things at about the same height count
    if (!down && beside > a.height * 1.5) continue;
    const score = far + beside * (down ? 0.35 : 1.5);
    if (score < anyScore) {
      anyScore = score;
      anyFar = far;
      any = el;
    }
  }
  // Sideways the same row always wins, however close a button in the next row may be
  const best = same && (!down || sameFar <= anyFar * 1.6) ? same : (any ?? same);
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
