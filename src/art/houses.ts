import { hash2 } from '../core/rng';
import type { Athanor } from './athanor';
import type { BuildingPlan, Site } from './buildings';
import { dim, mix } from './colour';
import { flagSign } from './flags';
import { clouds } from './noise';

// The houses of the peoples in Athanor. Each is built the way its people build at home, so nobody has to read a sign
// to know whose door they stand at.

type Paint = (x: number, y: number) => number;

/** A picture of the sign over a door, painted with the threads of the flag. */
function crest(s: Site, kind: Parameters<typeof flagSign>[0], cx: number, y0: number, scale: number): void {
  const { w, h, at } = flagSign(kind);
  for (let y = 0; y < h * scale; y++) for (let x = 0; x < w * scale; x++) {
    const c = at(Math.floor(x / scale), Math.floor(y / scale));
    if (c >= 0) s.put(Math.round(cx - (w * scale) / 2 + x), Math.round(y0 + h * scale - y), c);
  }
}
/** A round-topped opening. `inside` paints what is seen through it, `frame` the stones around it. */
function arch(s: Site, x: number, y: number, w: number, h: number, inside: Paint, frame: number, rim = 3): void {
  const r = w / 2;
  for (let j = 0; j < h + rim; j++) for (let i = -rim; i < w + rim; i++) {
    const u = i + 0.5 - r;
    const up = Math.max(0, j - (h - r));
    const d = Math.hypot(u, up);
    if (d <= r) s.put(x + i, y + j, inside(i, j));
    else if (d <= r + rim) s.put(x + i, y + j, dim(frame, (up ? Math.floor(Math.atan2(up, u) * 5) : Math.floor(j / 6)) & 1 ? 0.92 : 1.08));
  }
}
const planks = (wood: number, band: number): Paint => (i, j) => (j % 14 > 10 ? band : i % 5 === 0 ? dim(wood, 0.55) : dim(wood, 0.86 + hash2(i, j >> 3, 4) * 0.24));
/** Light from inside, on a window or a fire. */
function lamp(s: Site, x: number, y: number, w: number, h: number, c: number, a = 150): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) s.shine(x + i, y + j, c, a);
}

/** Brandaria: a tower house of the highlands. Grey stone, gables that go up in steps, a round turret, thatch, and antlers over the door. */
export const clanhall: Athanor = (s) => {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 11);
  const stone = s.stone(0x9a958e, 13, 8);
  const moss: Paint = (x, y) => (clouds(x * 0.07, y * 0.1, s.plan.look + 5, 3) > 0.63 && y < wall * 0.75 ? mix(stone(x, y), 0x5a8a48, 0.45) : stone(x, y));
  const body = Math.round(wide * 0.74);
  const mid = body / 2;
  const slope = 0.95;
  // Thatch behind the gable, in soft layers
  for (let x = -3; x < body + 3; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let t = 0; t < deep; t++) {
      const straw = 0.74 + hash2(x, Math.floor(t / 5), 5) * 0.2 + (t % 9 === 0 ? -0.2 : 0) + (x < mid ? 0.16 : -0.06);
      s.put(x, edge + t, t > deep - 4 ? (((x >> 2) + t) & 1 ? 0x6a4c24 : 0xd8b060) : dim(0xc09a50, straw));
    }
  }
  // The front, and the steps of its gable
  for (let x = 0; x < body; x++) {
    const step = Math.floor((mid - Math.abs(x + 0.5 - mid)) / 7) * 7 * slope + 8;
    const top = Math.round(wall + step);
    for (let y = 0; y < top; y++) s.put(x, y, moss(x, y));
    for (let k = 0; k < 3; k++) s.put(x, top + k, k === 2 ? 0xe0dcd2 : 0xc4beb4);
  }
  // The great door, and a hall with a fire behind it
  const cx = Math.round(mid);
  arch(s, cx - 11, 0, 22, 33, planks(0x6a4428, 0x3a3436), 0xc8c0b4, 4);
  for (const y of [9, 23]) s.put(cx + 7, y, 0xf0c050);
  crest(s, 'brandaria', cx, wall * 0.62, 0.86);
  for (const x of [body * 0.16, body * 0.84]) {
    for (const y of [12, Math.round(wall * 0.62)]) {
      s.box(Math.round(x) - 5, y - 1, 11, 18, () => 0xc8c0b4);
      s.box(Math.round(x) - 3, y, 7, 15, (i, j) => (i === 3 || j === 7 ? 0x4a3a30 : mix(0xffb85a, 0xffe0a0, j / 15)));
      lamp(s, Math.round(x) - 3, y, 7, 15, 0xffb050, 130);
    }
  }
  // The round turret on the right, with a cone of slate and a green pennon
  const r = (wide - body) / 2 + 5;
  const tx = body + r - 7;
  const high = Math.round(wall * 1.36);
  for (let y = 0; y < high; y++) for (let x = -r; x <= r; x++) {
    const k = x / r;
    const low = Math.round((1 - Math.sqrt(Math.max(0, 1 - k * k))) * 4);
    if (y >= low) s.put(tx + x, y, dim(moss(Math.round(Math.asin(Math.max(-1, Math.min(1, k))) * r + 200), y - low), 0.62 + 0.52 * Math.max(0, Math.cos((k + 0.4) * 1.3))));
  }
  for (const [u, y] of [[-3, 20], [2, 48], [-4, 74]] as const) if (y < high - 14) {
    s.box(Math.round(tx + u), y, 5, 14, (i, j) => (i === 0 || i === 4 || j === 0 ? 0x5a5450 : 0xffc870));
    lamp(s, Math.round(tx + u) + 1, y + 1, 3, 13, 0xffb050, 140);
  }
  for (let y = 0; y < 7; y++) for (let x = -r - 3; x <= r + 3; x++) s.put(tx + x, high + y - 2, y > 4 ? 0xe0dcd2 : (Math.floor(x / 5) & 1) === 0 && y < 3 ? 0x6a6460 : 0xb4aea4);
  const cone = Math.round(r * 2.5);
  for (let y = 0; y < cone; y++) {
    const w = (r + 4) * (1 - y / cone);
    for (let x = -w; x <= w; x++) s.put(tx + x, high + 5 + y, dim(0x56606e, (0.7 + 0.5 * Math.max(0, Math.cos((x / (w || 1) + 0.4) * 1.3))) * (y % 5 === 0 ? 0.72 : 1) * (0.92 + hash2(Math.round(x) >> 2, y >> 2, 6) * 0.14)));
  }
  for (let y = 0; y < 16; y++) s.put(tx, high + 4 + cone + y, 0x5a3a28);
  for (let x = 1; x < 15; x++) for (let y = 0; y < 8 - x * 0.45; y++) s.put(tx + x, high + 19 + cone - y + Math.round(Math.sin(x * 0.6) * 1.2), x % 5 === 0 ? 0xeeb550 : 0x1f7a3c);
  // A chimney with smoke-black lips
  s.box(8, wall + deep - 6, 11, 24, (x, y) => (y > 20 ? 0x3a3436 : stone(x, y)));
  return s.outline();
};

/** The dwarves: one block of dark rock with sloping sides, a door like a vault, copper, and a forge that glows through the grates. */
export const deephall: Athanor = (s) => {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 11);
  const rock = s.stone(0x7a7482, 24, 14);
  const lean = 9;
  const copper = (k: number): number => dim(0xc87844, k);
  const mid = wide / 2;
  // A flat roof with a rim of teeth and a great chimney
  s.box(lean, wall, wide - lean * 2, deep, (x, y) => (x < 4 || y > deep - 5 || x > wide - lean * 2 - 5 ? 0xa49cac : dim(0x5c5666, (x % 22 === 0 || y % 15 === 0 ? 0.76 : 0.94) + hash2(Math.floor(x / 22), Math.floor(y / 15), 4) * 0.16)));
  for (const [x, h] of [[wide * 0.2, 34], [wide * 0.74, 46]] as const) {
    s.box(Math.round(x), wall + deep * 0.45, 20, h, (i, j) => (j > h - 7 ? copper(j > h - 3 ? 1.2 : 0.8) : dim(rock(i, j), i < 4 ? 1.15 : i > 14 ? 0.7 : 0.95)));
    s.box(Math.round(x) + 4, wall + deep * 0.45 + h, 12, 3, () => 0xff8a30);
    lamp(s, Math.round(x) + 4, wall + deep * 0.45 + h, 12, 3, 0xff7a20, 255);
  }
  for (let y = 0; y < wall; y++) {
    const inset = Math.round((y / wall) * lean);
    for (let x = inset; x < wide - inset; x++) s.put(x, y, dim(rock(x, y), x - inset < 7 ? 1.12 : wide - inset - x < 7 ? 0.74 : 0.95));
  }
  // Two bands of copper, with runes cut into the upper one
  for (const [y, h] of [[Math.round(wall * 0.72), 10], [6, 5]] as const) {
    const inset = Math.round((y / wall) * lean);
    s.box(inset - 1, y, wide - inset * 2 + 2, h, (i, j) => {
      if (j === 0 || j === h - 1) return copper(1.25);
      const cell = Math.floor(i / 8);
      const u = i % 8;
      const rune = h > 6 && j > 1 && j < 8 && (u === 2 || (u - 2 === Math.floor(hash2(cell, 3, 8) * 5) - (j >> 1) + 2 && u > 2 && u < 6) || (hash2(cell, 5, 8) > 0.5 && u - 2 === j - 4 && u < 6 && u > 2));
      return rune ? 0x3a1a14 : copper(0.78 + hash2(i >> 2, j, 6) * 0.12);
    });
  }
  // The door: eight corners, two leaves of iron, and copper bolts
  const [dw, dh] = [40, Math.round(wall * 0.6)];
  for (let j = 0; j < dh + 6; j++) for (let i = -dw / 2 - 6; i <= dw / 2 + 6; i++) {
    const cut = Math.abs(i) + Math.max(0, j - dh + 14);
    const inner = Math.abs(i) <= dw / 2 && j < dh && cut < dw / 2 + 5;
    const outer = cut < dw / 2 + 12 && Math.abs(i) <= dw / 2 + 6;
    if (inner) {
      const bolt = (Math.abs(i) === 5 || Math.abs(i) === 15) && j % 11 === 6;
      s.put(mid + i, j, i === 0 ? 0x1a141c : bolt ? 0xffc894 : j % 11 === 0 ? 0x4a4450 : dim(0x5e5866, 0.84 + (i < 0 ? 0.12 : 0) + hash2(i >> 1, j >> 2, 3) * 0.12));
    } else if (outer) s.put(mid + i, j, dim(0xb0a8b8, Math.floor(j / 9) & 1 ? 0.88 : 1.02));
  }
  crest(s, 'dwarves', mid, Math.round(wall * 0.24), 0.62);
  // Grates on both sides, and the forge behind them
  for (const x of [wide * 0.15, wide * 0.85]) {
    const X = Math.round(x) - 9;
    s.box(X - 3, 15, 24, 25, () => 0xa49cac);
    s.box(X, 18, 18, 19, (i, j) => (i % 5 === 2 || j % 7 === 6 ? 0x2a1c20 : mix(0xffd070, 0xd8481c, (j / 19) * 0.9 + hash2(i, j, 4) * 0.2)));
    for (let j = 0; j < 19; j++) for (let i = 0; i < 18; i++) if (i % 5 !== 2 && j % 7 !== 6) s.shine(X + i, 18 + j, 0xff8a30, 220);
  }
  return s.outline();
};

/** The Sundarians: walls of warm clay, beams that stick out, a golden dome, awnings, and a dark arch full of shade. */
export const sunhouse: Athanor = (s) => {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 11);
  const mid = wide / 2;
  const clay: Paint = (x, y) => {
    const v = clouds(x * 0.06, y * 0.09, s.plan.look + 2, 3);
    return dim(0xe0b070, 0.86 + v * 0.24 - (v > 0.66 ? 0.1 : 0) - (hash2(x, y, 7) > 0.96 ? 0.1 : 0));
  };
  s.box(0, wall, wide, deep, (x, y) => (x < 5 || x > wide - 6 || y > deep - 6 ? 0xf0cc90 : dim(0xc89458, 0.9 + hash2(x >> 2, y >> 1, 5) * 0.14)));
  // The dome of beaten gold, over a ring of small windows
  const R = Math.round(wide * 0.23);
  const base = wall + Math.round(deep * 0.36);
  s.box(Math.round(mid - R - 2), base - 8, R * 2 + 4, 16, (x, y) => (y < 2 || y > 13 ? 0xf6dca8 : x % 11 > 3 && x % 11 < 8 && y > 4 && y < 12 ? 0x4a2a1c : clay(x, y)));
  for (let y = 0; y < R * 1.16; y++) {
    const w = R * Math.sqrt(Math.max(0, 1 - (y / (R * 1.16)) ** 2));
    for (let x = -w; x <= w; x++) {
      const k = x / R;
      const rib = Math.abs(((Math.asin(Math.max(-1, Math.min(1, x / (w || 1)))) / Math.PI) * 9 + 9.5) % 1) < 0.13;
      s.put(mid + x, base + 8 + y, dim(0xeeb040, (0.62 + 0.62 * Math.max(0, Math.cos((k + 0.42) * 1.25)) + (y / R) * 0.1) * (rib ? 0.76 : 1)));
    }
  }
  for (let y = 0; y < 11; y++) s.put(mid, base + 8 + Math.round(R * 1.16) + y, 0xffe08a);
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (Math.hypot(x, y) < 3.4) s.put(mid + x, base + 20 + Math.round(R * 1.16) + y, 0xffd060);
  // Two square corner towers, the front between them, and beams that throw short shadows
  s.box(0, 0, wide, wall + 5, clay);
  for (const x0 of [-4, wide - 28]) {
    s.box(x0, 0, 32, wall + 20, (x, y) => dim(clay(x + x0 + 40, y), x < 4 ? 1.12 : x > 26 ? 0.78 : 1));
    for (let i = 0; i < 4; i++) s.box(x0 + 1 + i * 8, wall + 20, 5, 6, (_x, y) => (y > 3 ? 0xf6dca8 : 0xdcae6c));
    arch(s, x0 + 11, Math.round(wall * 0.6), 10, 20, () => 0x3a2018, 0xf6dca8, 2);
  }
  for (let i = 0; i < 9; i++) {
    const x = Math.round(36 + ((wide - 76) / 8) * i);
    s.box(x, wall - 8, 4, 4, (_x, y) => (y > 1 ? 0x9a6034 : 0x6a3c22));
    s.box(x + 1, wall - 14, 3, 6, (a, y) => dim(clay(x + a, wall + y), 0.66));
  }
  // A great arch in black and yellow stones, and lamplight deep inside
  const [aw, ah] = [34, Math.round(wall * 0.66)];
  arch(s, Math.round(mid - aw / 2), 0, aw, ah, (i, j) => mix(0x2a1510, 0xc87830, Math.max(0, 1 - Math.hypot((i - aw / 2) / 9, (j - 13) / 12)) * 0.9), 0xf2c860, 5);
  for (let k = 0; k < 11; k += 2) {
    const a = (k / 10) * Math.PI;
    for (let t = 1; t < 5; t++) for (let e = -2; e <= 2; e++) s.put(mid + Math.cos(a + e * 0.05) * (aw / 2 + t), ah - aw / 2 + Math.sin(a + e * 0.05) * (aw / 2 + t), 0x241a14);
  }
  s.box(Math.round(mid) - 2, 12, 4, 6, () => 0xffe08a);
  lamp(s, Math.round(mid) - 8, 6, 16, 18, 0xff9a40, 90);
  // Awnings with stripes over two shady windows
  for (const x of [wide * 0.29, wide * 0.71]) {
    const X = Math.round(x) - 9;
    arch(s, X + 3, 14, 12, 19, () => 0x3a2018, 0xf6dca8, 2);
    for (let t = 0; t < 10; t++) for (let i = -3 - (t >> 2); i < 21 + (t >> 2); i++) s.put(X + i, 40 - t, (Math.floor((i + 30) / 5) & 1) === 0 ? dim(0x241a14, 1.2) : dim(0xd8a62c, 1.1 - t * 0.03));
  }
  // Drawings of the sun, all along the wall
  for (let x = 34; x < wide - 34; x++) for (let y = 0; y < 5; y++) if ((x + y) % 8 < 2 || (x - y + 80) % 8 < 2) s.put(x, wall - 24 + y, 0x7a3420);
  return s.outline();
};

/** Silvacin: black wood and glass. Tall leaves of pale green panes between ribs that grow like branches, with a living tree on either side. */
export const glasshouse: Athanor = (s) => {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 11);
  const mid = wide / 2;
  const bark: Paint = (x, y) => dim(0x332c3a, 0.8 + clouds(x * 0.24, y * 0.06, 6, 2) * 0.6);
  // Three pointed leaves of a roof, the middle one tallest
  const leaf = (cx: number, r: number, base: number, high: number): void => {
    for (let y = 0; y < high; y++) {
      const k = y / high;
      const w = r * Math.cos(k * Math.PI * 0.5) ** 0.72;
      for (let x = -w; x <= w; x++) {
        const u = x / (w || 1);
        const rib = Math.abs(x) < 1 || Math.abs(Math.abs(u) - 0.52) < 1.1 / (w || 1) || w - Math.abs(x) < 2.2 || Math.abs((y + Math.abs(x) * 0.8) % 17) < 1.2;
        const glass = mix(mix(0x2a5a5c, 0xc8f4e4, 0.25 + k * 0.5 + (u < 0 ? 0.16 : 0)), 0x9a8ad8, clouds(x * 0.08 + cx, y * 0.08, 5, 2) * 0.35);
        s.put(cx + x, base + y, rib ? (u < 0 ? 0xc8d4ea : 0x7a86a4) : glass);
        if (!rib) s.shine(cx + x, base + y, 0x6ad8c0, 34);
      }
    }
    for (let y = 0; y < 9; y++) s.put(cx, base + high + y, 0xe8f0ff);
  };
  s.box(4, wall - 4, wide - 8, Math.round(deep * 0.5), (x, y) => dim(0x2c2634, 0.9 + hash2(x >> 3, y >> 2, 3) * 0.2));
  leaf(Math.round(wide * 0.2), wide * 0.19, wall - 2, deep + 22);
  leaf(Math.round(wide * 0.8), wide * 0.19, wall - 2, deep + 22);
  leaf(Math.round(mid), wide * 0.26, wall - 2, deep + 52);
  // The front: panes between trunks
  s.box(0, 0, wide, wall, (x, y) => {
    const cell = 23;
    const k = Math.abs(((x - mid) % cell + cell * 1.5) % cell - cell / 2);
    const bend = y > wall - 20 ? (y - wall + 20) * 0.45 : 0;
    if (k > cell / 2 - 2.4 - bend) return bark(x, y);
    if (k < 0.8 || y % 19 === 0) return 0x8a96b4;
    const v = clouds(x * 0.05, y * 0.06, s.plan.look + 9, 2);
    return mix(mix(0x1c4444, 0x9ae0cc, v * 0.8), 0xe8fff4, (x + y) % 37 < 4 ? 0.4 : 0);
  });
  for (let y = 4; y < wall - 20; y += 1) for (let x = 6; x < wide - 6; x++) if (clouds(x * 0.05, y * 0.06, s.plan.look + 9, 2) > 0.5) s.shine(x, y, 0x58c8b0, 44);
  s.box(-3, wall - 5, wide + 6, 6, (x, y) => (y === 0 || y === 5 ? 0xc8d4ea : x % 12 < 2 ? 0x8a96b4 : 0x14121a));
  // A door like a leaf, with silver veins
  for (let j = 0; j < 44; j++) {
    const w = 15 * Math.cos(((j - 8) / 38) * Math.PI * 0.5) ** 0.8 || 0;
    const half = j < 8 ? 15 : w;
    for (let i = -Math.ceil(half) - 2; i <= half + 2; i++) s.put(mid + i, j, Math.abs(i) > half ? 0xc8d4ea : Math.abs(i) < 1 ? 0xdce6fa : Math.abs((j + Math.abs(i) * 0.9) % 11) < 1 ? 0x8a96b4 : dim(0x17141f, 1 + (i < 0 ? 0.4 : 0)));
  }
  crest(s, 'silvacin', mid, wall + 8, 0.72);
  // Living trees that hold the house up, black bark and silver leaves
  for (const e of [-1, 1]) {
    const x0 = e < 0 ? 0 : wide - 1;
    for (let y = 0; y < wall + 22; y++) {
      const w = 7 - (y / wall) * 3 + (y < 8 ? (8 - y) * 0.8 : 0);
      const off = Math.sin(y * 0.06) * 3 * e;
      for (let x = -w; x <= w; x++) s.put(x0 + off + x, y, bark(Math.round(x) + 50, y));
    }
    for (let n = 0; n < 150; n++) {
      const a = hash2(n, 2, e + 3) * Math.PI * 2;
      const q = Math.sqrt(hash2(n, 3, e + 3));
      const [px, py] = [x0 + Math.cos(a) * q * 22 - e * 4, wall + 26 + Math.sin(a) * q * 17];
      const c = [0x3a5a58, 0x5a8a80, 0x9ac0b4, 0xdcecea][Math.min(3, Math.floor((Math.sin(a) * q * 0.5 + 0.5 + hash2(n, 5) * 0.4) * 3))]!;
      for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [1, 1], [0, 1], [1, -1]] as const) s.put(px + dx, py + dy, c);
    }
  }
  return s.outline();
};

/** Reichtonia: Roman columns below, the steep dark roof of the north above, and the phoenix in the gable. */
export const legate: Athanor = (s) => {
  const wide = s.plan.w * 16;
  const wall = s.plan.h * 16;
  const deep = Math.round(s.plan.d * 11);
  const mid = wide / 2;
  const slope = 0.92;
  const pale = 0xe8dcd0;
  const over = 7;
  for (let x = -over; x < wide + over; x++) {
    const edge = wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let t = 0; t < deep; t++) s.put(x, edge + t, t > deep - 3 ? 0xf0bd5e : s.tile(0x5e4478, t, (over + mid - Math.abs(x + 0.5 - mid)) * 1.2, x < mid ? 1.2 : 0.82));
  }
  // The gable: plaster between dark beams, as at home
  const wood = (x: number, y: number): number => dim(0x4e2e26, 0.8 + hash2(x >> 1, y >> 2, 3) * 0.4);
  const plaster = s.plaster(0xeadcc0);
  for (let x = 0; x < wide; x++) {
    const top = wall + (mid - Math.abs(x + 0.5 - mid)) * slope;
    for (let y = wall; y < top; y++) {
      const u = Math.abs(x + 0.5 - mid);
      const beam = (Math.round(u) % 24 < 3 && u > 20) || (y - wall) % 28 < 3 || Math.abs(((u + (y - wall)) % 28) - 14) < 1.3;
      s.put(x, y, top - y < 5 ? (top - y < 2 ? 0xf0bd5e : wood(x, y)) : beam ? wood(x, y) : plaster(x, y));
    }
  }
  const r = 21;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.hypot(x, y) <= r) s.put(mid + x, wall + 29 + y, Math.hypot(x, y) > r - 2.4 ? 0xf0bd5e : dim(0x5c2c96, 1.04 - y * 0.008));
  crest(s, 'empire', mid, wall + 13, 0.94);
  // Steps, the dark porch, a door with light in it, and the columns
  for (let k = 0; k < 4; k++) s.box(-over + k * 2, k * 4, wide + over * 2 - k * 4, 4, (x, y) => dim(pale, y > 2 ? 1.03 : 0.74 + hash2(x >> 3, k, 3) * 0.1));
  s.box(2, 16, wide - 4, wall - 28, (x, y) => dim(0x7a6470, 0.62 + (y / wall) * 0.2 + (x % 18 === 0 || y % 10 === 0 ? -0.1 : 0)));
  arch(s, Math.round(mid) - 12, 16, 24, Math.round(wall * 0.52), (i, j) => mix(0xffe0a0, 0x9a5a34, Math.min(1, j / (wall * 0.5) + Math.abs(i - 12) * 0.02)), 0x5c2c96, 4);
  lamp(s, Math.round(mid) - 9, 18, 18, 20, 0xffb050, 90);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const x = Math.round(3 + ((wide - 17) / (n - 1)) * i);
    if (Math.abs(x + 5 - mid) < 14) continue;
    for (let y = 16; y < wall - 12; y++) for (let k = 0; k < 11; k++) {
      const cap = y < 20 || y > wall - 17;
      if (!cap && (k < 1 || k > 9)) continue;
      s.put(x + k, y, dim(pale, cap ? 1.02 : [0.64, 0.88, 1.06, 0.86, 1.02, 0.82, 0.94, 0.72, 0.62, 0.56, 0.5][k]!));
    }
  }
  s.box(-4, wall - 12, wide + 8, 12, (x, y) => (y < 2 || y > 9 ? dim(pale, y > 9 ? 1.06 : 0.66) : x % 12 < 2 ? 0xf0bd5e : 0x5c2c96));
  return s.outline();
};

const tall = (roof: (p: BuildingPlan) => number) => (p: BuildingPlan): number => p.h * 16 + p.d * 11 + roof(p);
export const HOUSES: Partial<Record<BuildingPlan['style'], { make: Athanor; tall: (p: BuildingPlan) => number }>> = {
  clanhall: { make: clanhall, tall: tall((p) => p.w * 8 + p.h * 6 + 60) },
  deephall: { make: deephall, tall: tall(() => 60) },
  sunhouse: { make: sunhouse, tall: tall((p) => p.w * 5 + 40) },
  glasshouse: { make: glasshouse, tall: tall(() => 90) },
  legate: { make: legate, tall: tall((p) => p.w * 8 + 20) },
};
