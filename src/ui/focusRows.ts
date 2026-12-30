/** A page that says itself where the highlight goes. Pages without one use the distance between buttons (see `moveFocus`). */
export interface Steer {
  /** `pad` is true for a controller, which changes tabs with its bumpers and needs no way down to them. */
  move(dx: number, dy: number, pad: boolean): boolean;
  /** Puts the highlight where somebody would begin. */
  settle(): void;
}
export const steers = new WeakMap<Element, Steer>();

type Row = HTMLElement[];
interface Block {
  /** The element that holds the buttons, and its rows from top to bottom. */
  id: string;
  rows: Row[];
}
const BLOCKS = '.cgrid, .csexes, .cshapes, .cswatches, .cblood, .cstattop, .cstats, .chome';
const seen = (e: HTMLElement): boolean => e.getClientRects().length > 0;
const things = (root: Element | null): HTMLElement[] => (root ? [...root.querySelectorAll<HTMLElement>('button, input')].filter((e) => seen(e) && !(e as HTMLButtonElement).disabled) : []);
const middle = (e: HTMLElement): { x: number; y: number; h: number } => {
  const r = e.getBoundingClientRect();
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, h: r.height };
};
const chosen = (row: Row): HTMLElement | undefined => row.find((e) => e.matches('.on') || e.closest('.swatch.on'));
const nearest = (row: Row, x: number): HTMLElement => row.reduce((best, e) => (Math.abs(middle(e).x - x) < Math.abs(middle(best).x - x) ? e : best));

/**
 * The character creator, row by row. Left and right stay inside a row, up and down go from row to row, and every row
 * remembers where the highlight was. Rows that belong to one choice (homelands, fighting styles, bloodlines, animals)
 * stand beside the list and are reached by going right.
 */
export class CreatorRows implements Steer {
  private readonly memory = new Map<string, string>();
  /** The column somebody went down in, so that a short last row does not lose it. */
  private column: { at: HTMLElement; x: number } | null = null;

  constructor(private readonly root: HTMLElement, private readonly tab: () => string) {
    steers.set(root, this);
  }

  private blocks(where: Element | null, aside: boolean): Block[] {
    const map = new Map<Element, HTMLElement[]>();
    for (const e of things(where)) {
      if (!!e.closest('.cinfo') !== aside) continue;
      const box = e.closest(BLOCKS) ?? where!;
      map.set(box, [...(map.get(box) ?? []), e]);
    }
    return [...map.values()].map((list, i) => {
      const rows: Row[] = [];
      for (const e of list) {
        const m = middle(e);
        const row = rows.at(-1);
        if (row && Math.abs(middle(row[0]!).y - m.y) < Math.max(12, m.h * 0.5)) row.push(e);
        else rows.push([e]);
      }
      return { id: `${this.tab()}/${aside ? 'side' : 'main'}${i}`, rows };
    });
  }
  private get body(): Element | null {
    return this.root.querySelector('.cbody');
  }

  private go(e: HTMLElement | undefined, id: string): boolean {
    if (!e) return false;
    e.focus({ preventScroll: true });
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (e.dataset.key) this.memory.set(id, e.dataset.key);
    return true;
  }
  /** Into a row from somewhere else: where the highlight was last time, or what is chosen, or whatever is nearest. */
  private enter(b: Block, row: Row, i: number, x: number): boolean {
    const id = `${b.id}/${i}`;
    const last = row.find((e) => e.dataset.key && e.dataset.key === this.memory.get(id));
    return this.go(last ?? chosen(row) ?? nearest(row, x), id);
  }

  move(dx: number, dy: number, pad: boolean): boolean {
    const now = document.activeElement as HTMLElement | null;
    const main = this.blocks(this.body, false);
    const side = this.blocks(this.body, true);
    const flat = main.flatMap((b) => b.rows.map((row, i) => ({ b, row, i })));
    const top = things(this.root.querySelector('.ctop'));
    const tabs = things(this.root.querySelector('.ctabs'));
    if (!now || !this.root.contains(now)) return this.settle(), true;
    const x = middle(now).x;

    if (top.includes(now)) {
      if (dx) return this.go(top[top.indexOf(now) + dx], 'top');
      const first = flat[0];
      return dy > 0 && !!first && this.enter(first.b, first.row, first.i, x);
    }
    if (tabs.includes(now)) {
      if (dx && !pad) return this.go(tabs[tabs.indexOf(now) + dx], 'tabs');
      const last = flat.at(-1);
      if (dy < 0) return last ? this.enter(last.b, last.row, last.i, x) : this.bar(top);
      return false;
    }
    for (const b of side) for (const [i, row] of b.rows.entries()) {
      const at = row.indexOf(now);
      if (at < 0) continue;
      if (dy) {
        const next = b.rows[i + dy];
        return !!next && this.go(nearest(next, x), `${b.id}/${i + dy}`);
      }
      if (dx > 0) return this.go(row[at + 1] ?? b.rows[i + 1]?.[0], `${b.id}/${i}`);
      if (at > 0) return this.go(row[at - 1], `${b.id}/${i}`);
      // Back to the list, to the one these belong to
      const home = flat.find(({ row: r }) => chosen(r));
      return !!home && this.go(chosen(home.row), `${home.b.id}/${home.i}`);
    }
    const here = flat.findIndex(({ row }) => row.includes(now));
    if (here < 0) return this.settle(), true;
    const { b, row, i } = flat[here]!;
    if (dx) {
      const at = row.indexOf(now);
      const beside = side[0]?.rows[0];
      // On the class page only the chosen class opens its own row. On the race page it lies behind the last column.
      if (dx > 0 && beside && (this.tab() === 'class' ? now.matches('.on') : at === row.length - 1)) return this.enter(side[0]!, beside, 0, x);
      return this.go(row[at + dx], `${b.id}/${i}`);
    }
    const next = flat[here + dy];
    if (next?.b.id === b.id) {
      const lane = this.column?.at === now ? this.column.x : x;
      const to = nearest(next.row, lane);
      this.column = { at: to, x: lane };
      return this.go(to, `${b.id}/${next.i}`);
    }
    if (next) return this.enter(next.b, next.row, next.i, x);
    if (dy < 0) return this.bar(top);
    return !pad && this.go(tabs.find((t) => t.getAttribute('aria-selected') === 'true'), 'tabs');
  }
  /** The bar at the top: never straight onto Done, and never into the name field, where a keyboard would pop up. */
  private bar(top: HTMLElement[]): boolean {
    return this.go(top.find((e) => e.dataset.key && e.dataset.key === this.memory.get('top') && !e.matches('.cdone')) ?? top.find((e) => e.matches('.crandom')) ?? top[0], 'top');
  }

  settle(): void {
    const main = this.blocks(this.body, false);
    if (this.tab() === 'stats') {
      const plus = this.root.querySelector<HTMLElement>('[data-key="str1"]');
      if (plus) return void this.go(plus, '');
    }
    for (const b of main) for (const [i, row] of b.rows.entries()) if (chosen(row)) return void this.go(chosen(row), `${b.id}/${i}`);
    const first = main[0]?.rows[0]?.[0];
    if (first) return void this.go(first, `${main[0]!.id}/0`);
    this.root.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true });
  }

  /** After a choice the highlight goes on to what somebody would choose next. Where nothing follows, it stays. */
  picked(key: string): void {
    const main = this.blocks(this.body, false);
    const side = this.blocks(this.body, true);
    const start = (b: Block | undefined): boolean => {
      if (!b) return false;
      for (const [i, row] of b.rows.entries()) if (chosen(row)) return this.go(chosen(row), `${b.id}/${i}`);
      return this.go(b.rows[0]?.[0], `${b.id}/0`);
    };
    const stay = (): void => void this.go(this.root.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`) ?? undefined, '');
    if (key === 'race-human' || key.startsWith('job-')) {
      if (!start(side[0])) stay();
      return;
    }
    // Points, scars, places and natural hair colours are things people try one after the other
    if (/^(race|home|path|scar|hc|hf|name)-?/.test(key) || this.tab() === 'stats') return stay();
    const at = main.findIndex((b) => b.rows.some((r) => r.some((e) => e.dataset.key === key)));
    const skip = key === 'mark-' ? 2 : 1;
    if (at < 0 || !start(main[at + skip])) stay();
  }
}
