import { hash2 } from '../core/rng';

/**
 * Face paint and tattoos. Every pattern is a question about one point of the face: is there paint here?
 * x runs from -1 (the right cheek) to 1 (the left), z from -1 (the chin) to 1 (the top of the brow).
 */
type Ask = (x: number, z: number) => boolean;
const line = (x: number, z: number, x0: number, z0: number, x1: number, z1: number, r: number): boolean => {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const k = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - x0 - dx * k, z - z0 - dz * k) < r;
};
const map = (rows: readonly string[], cx: number, cz: number, size: number): Ask => (x, z) => {
  const w = rows[0]!.length;
  const cell = size / w;
  return rows[Math.floor((cz - z) / cell + rows.length / 2)]?.[Math.floor((x - cx) / cell + w / 2)] === '#';
};
const PHOENIX = map(['#.....#', '##.#.##', '.#####.', '..###..', '.#.#.#.'], 0, 0.66, 0.62);
const RUNES = [['#.#', '##.', '#.#'], ['###', '.#.', '#.#'], ['#..', '###', '..#'], ['.#.', '###', '#.#']];

const MARKS: Record<string, Ask> = {
  // Reichtonian legion marks
  band: (x, z) => Math.abs(z + 0.14) < 0.09 && Math.abs(x) < 0.95,
  bars: (x, z) => x > 0.3 && z > -0.55 && z < -0.2 && (x * 9) % 2 < 1.05,
  phoenix: PHOENIX,
  // Brandari war paint
  half: (x, z) => x > 0.02 + 0.05 * Math.sin(z * 9),
  claws: (x, z) => [0, 0.26, 0.52].some((d) => line(x, z, 0.02 + d, 0.6 - d * 0.4, 0.3 + d, -0.62 + d * 0.3, 0.055)),
  swirl: (x, z) => {
    const r = Math.hypot(x - 0.52, z + 0.32);
    return (r < 0.36 && (r * 7 + Math.atan2(z + 0.32, x - 0.52) / Math.PI) % 2 < 0.95) || line(x, z, 0.4, 0.42, 0.72, 0.1, 0.05);
  },
  // Sundarian sun marks
  sun: (x, z) => {
    const r = Math.hypot(x, z - 0.6);
    return r < 0.13 || (r > 0.2 && r < 0.42 && z > 0.42 && Math.abs(Math.sin(Math.atan2(z - 0.6, x) * 5)) > 0.62);
  },
  dots: (x, z) => [0.28, 0.46, 0.64].some((d, i) => Math.hypot(Math.abs(x) - d, z + 0.24 - i * 0.05) < 0.062) || Math.hypot(x, z - 0.55) < 0.07,
  rays: (x, z) => Math.abs(x) > 0.3 && [-0.12, -0.32, -0.52].some((d) => line(Math.abs(x), z, 0.34, -0.3 + (d + 0.3) * 0.3, 0.9, d, 0.045)),
  // Silvacin
  vine: (x, z) => x > 0 && (Math.abs(x - 0.62 - Math.sin(z * 6) * 0.1) < 0.045 || [-0.5, -0.15, 0.2, 0.5].some((k, i) => Math.hypot((x - 0.62 - (i % 2 ? 0.17 : -0.17)) / 1.5, z - k) < 0.075)),
  moon: (x, z) => Math.hypot(x, z - 0.6) < 0.2 && Math.hypot(x - 0.09, z - 0.66) > 0.17,
  // Lowell and Half-Elf
  tear: (x, z) => Math.abs(Math.abs(x) - 0.42) < 0.075 - (z + 0.3) * 0.12 && z < -0.18 && z > -0.62,
  star: (x, z) => {
    const u = Math.abs(x - 0.5);
    const v = Math.abs(z + 0.32);
    return Math.sqrt(u) + Math.sqrt(v) < 0.5;
  },
  lantern: map(['..#..', '.###.', '#...#', '#.#.#', '#.#.#', '.###.'], 0, 0.62, 0.36),
  tide: (x, z) => Math.abs(x) > 0.24 && [-0.2, -0.42].some((d) => Math.abs(z - d - Math.sin(x * 11) * 0.05) < 0.048),
  // Dwarven runes
  runes: (x, z) => RUNES.some((r, i) => map(r, -0.54 + i * 0.36, 0.6, 0.24)(x, z)),
  runeline: (x, z) => Math.abs(Math.abs(x) - 0.62) < 0.1 && RUNES.some((r, i) => map(r, 0, 0.32 - i * 0.24, 0.2)(Math.abs(x) - 0.62, z)),
  // Beasts and dragons
  stripes: (x, z) => Math.abs(x) > 0.16 && Math.sin(z * 11 + Math.abs(x) * 3.4) > 0.55,
  mask: (x, z) => z > -0.2 && z < 0.24 + Math.abs(x) * 0.16,
  blaze: (x, z) => Math.abs(x) < 0.17 + 0.05 * Math.sin(z * 8),
  maze: (x, z) => {
    const u = Math.max(Math.abs(x), Math.abs(z - 0.58) * 1.05);
    return u < 0.42 && Math.floor(u * 14) % 2 === 1 && !(x > 0 && Math.abs(z - 0.58) < 0.06);
  },
  skull: (x, z) => (Math.hypot((Math.abs(x) - 0.42) / 1.2, z + 0.04) < 0.24) || (Math.abs(x) < 0.09 && z < -0.12 && z > -0.34) || (z < -0.46 && z > -0.74 && Math.abs(x) < 0.5 && (Math.abs(x) * 12) % 2 < 1.1),
};
export const MARK_IDS = Object.keys(MARKS);
export const marked = (id: string, x: number, z: number): boolean => MARKS[id]?.(x, z) ?? false;

/** Scars as short cuts across the face. */
const SCARS: Record<string, [number, number, number, number][]> = {
  eye: [[0.36, 0.56, 0.56, -0.36]],
  cheek: [[-0.78, -0.16, -0.24, -0.42], [-0.7, -0.34, -0.36, -0.5]],
  lip: [[0.1, -0.38, 0.22, -0.88]],
  nose: [[-0.36, 0.0, 0.34, -0.12]],
};
export const SCAR_IDS = Object.keys(SCARS);
export const scarred = (ids: readonly string[], x: number, z: number): boolean =>
  ids.some((id) => SCARS[id]?.some((s) => line(x, z, ...s, 0.042 + hash2(Math.floor(z * 9), 2, 5) * 0.012)));

/** Signs of each people, for shields, tabards and buttons. */
export const EMBLEMS: Record<string, readonly string[]> = {
  phoenix: ['#...#...#', '##..#..##', '###.#.###', '.#######.', '..#####..', '...###...', '..#.#.#..', '.#..#..#.'],
  eagle: ['#..#.#..#', '##..#..##', '###.#.###', '.#######.', '..#####..', '...###...', '.#.###.#.', '...#.#...'],
  knot: ['..##.##..', '.#..#..#.', '#..#.#..#', '#.#...#.#', '.#.....#.', '#.#...#.#', '#..#.#..#', '.#..#..#.', '..##.##..'],
  lion: ['.#.###.#.', '#########', '##.....##', '#..#.#..#', '##.###.##', '.##.#.##.', '.#######.', '..#####..'],
  sun: ['#...#...#', '.#..#..#.', '...###...', '..#####..', '###.#.###', '..#####..', '...###...', '.#..#..#.', '#...#...#'],
  leaf: ['.......##', '....####.', '..####.#.', '.###.###.', '.##.####.', '##.####..', '#.###....', '.#.......', '#........'],
  crescent: ['...###...', '..##...#.', '.##...#..', '.#....#..', '.#...###.', '.#....#..', '.##...#..', '..##..#..', '...###...'],
  lantern: ['...###...', '..#...#..', '.#######.', '.#..#..#.', '.#.###.#.', '.#.###.#.', '.#..#..#.', '.#######.', '..#####..'],
  anvil: ['.........', '#########', '.########', '...#####.', '....###..', '....###..', '...#####.', '..#######', '.........'],
  flame: ['....#....', '...##....', '...###...', '.#.####..', '.######.#', '#######.#', '###..####', '.##...##.', '..##.##..'],
  wing: ['........#', '......###', '....####.', '..#####.#', '.####.##.', '####.##..', '##.###...', '.###.....', '#........'],
  maze: ['#########', '#.......#', '#.#####.#', '#.#...#.#', '#.#.#.#.#', '#.#.###.#', '#.#.....#', '#.#######', '#........'],
  cog: ['...#.#...', '.#######.', '.##...##.', '##.###.##', '.#.#.#.#.', '##.###.##', '.##...##.', '.#######.', '...#.#...'],
};
/** The same signs with room for detail, for the large pictures. */
const FINE: Record<string, readonly string[]> = {
  phoenix: [
    '...#.........#...',
    '..##....#....##..',
    '#.###..##...###.#',
    '#.####.###.####.#',
    '##.###########.##',
    '#..###########..#',
    '##..#########..##',
    '.#...#######...#.',
    '.##...#####...##.',
    '..#....###....#..',
    '..##...###...##..',
    '...#..#.#.#..#...',
    '...##.#.#.#.##...',
    '....##.....##....',
    '......##.##......',
  ],
  crescent: [
    '........#........',
    '........#........',
    '....###.#.##.....',
    '..#####.#...#....',
    '.####...#........',
    '.###..#####......',
    '###.....#....#...',
    '###....###...#...',
    '###....###.#####.',
    '###....###...#...',
    '###....###...#...',
    '.###....#........',
    '.####...#.....#..',
    '..#####.#...##...',
    '....###.#.##.....',
    '........#........',
    '........#........',
  ],
  eagle: [
    '......#.#.#......',
    '#...#.#.#.#.#...#',
    '##...#.....#...##',
    '###....###....###',
    '####..####...####',
    '.####.#####.####.',
    '#####..####.#####',
    '.#####.####.####.',
    '..#############..',
    '...###########...',
    '....#########....',
    '......#####......',
    '....#.#####.#....',
    '...##..###..##...',
    '.....#.###.#.....',
    '......#.#.#......',
    '........#........',
  ],
  lion: [
    '....#.#.#.#......',
    '..#.#######.#....',
    '.#############...',
    '..####...####.#..',
    '.###..###..####..',
    '####.#####.####..',
    '.##.#.###.#.###..',
    '###.#######.####.',
    '.###.#...#.####..',
    '####.##.##.###...',
    '.###..###..####..',
    '..###.#.#.###....',
    '.####.....####...',
    '...####.####.....',
    '....#######......',
    '.....#.#.#.......',
  ],
};
/** True where the sign is painted. The sign is `size` wide and centred on 0, 0. */
export const inEmblem = (id: string, x: number, z: number, size: number, fine = false): boolean => {
  const rows = (fine && FINE[id]) || EMBLEMS[id];
  if (!rows) return false;
  const n = rows[0]!.length;
  const cell = size / n;
  return rows[Math.floor(rows.length / 2 - z / cell)]?.[Math.floor(x / cell + n / 2)] === '#';
};
