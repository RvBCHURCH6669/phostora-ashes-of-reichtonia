import page from '../../docs/buildings.md?raw';

/** One kind of street house, as docs/buildings.md describes it. */
export interface HouseKind {
  id: string;
  ring: string;
  odds: number;
  w: number[];
  d: number;
  h: number[];
  /** Colours of its walls. */
  walls: number[];
  /** Its roofs: slate, stone, pantile, thatch or turf, each with a colour if one is given. */
  roofs: { kind: string; colour?: number }[];
  place: string;
}

const numbers = (text: string): number[] => text.split(/\s+/).map(Number).filter((n) => !Number.isNaN(n));
const colours = (text: string): number[] => [...text.matchAll(/#([0-9a-f]{6})/gi)].map((m) => parseInt(m[1]!, 16));

/** The table of street houses in the style guide. Every house in the streets of Midstad comes from a row of it. */
export const GUIDE: Record<string, HouseKind> = Object.fromEntries(
  page.split('## Street houses')[1]!.split('\n## ')[0]!.split('\n').filter((l) => /^\| [a-z]/.test(l)).map((l) => {
    const c = l.split('|').map((x) => x.trim());
    return [c[1]!, {
      id: c[1]!, ring: c[2]!, odds: Number(c[3]), w: numbers(c[4]!), d: Number(c[5]), h: numbers(c[6]!), walls: colours(c[7]!),
      roofs: c[8]!.split(',').map((r) => ({ kind: r.trim().split(' ')[0]!, colour: colours(r)[0] })), place: c[9]!,
    }];
  }),
);
export const kindsOf = (ring: string): HouseKind[] => Object.values(GUIDE).filter((k) => k.ring === ring);
