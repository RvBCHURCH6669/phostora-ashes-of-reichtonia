/** A road on the map of a film: how long it is, and where one is after so many metres. */
export class Path {
  private readonly parts: { x: number; z: number; dx: number; dz: number; long: number; from: number }[] = [];
  readonly long: number = 0;
  constructor(points: readonly (readonly [number, number])[], smoothness = 8) {
    // Round corners: a curve through all points, cut into short pieces
    const fine: [number, number][] = [];
    const p = (i: number): readonly [number, number] => points[Math.max(0, Math.min(points.length - 1, i))]!;
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < smoothness; k++) {
      const t = k / smoothness;
      const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
      const at = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      fine.push([at(0), at(1)]);
    }
    fine.push([...points.at(-1)!]);
    let long = 0;
    for (let i = 1; i < fine.length; i++) {
      const [a, b] = [fine[i - 1]!, fine[i]!];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      this.parts.push({ x: a[0], z: a[1], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, long: l, from: long });
      long += l;
    }
    this.long = long;
  }
  /** `side` metres to the right of the way. */
  at(s: number, side = 0): { x: number; z: number; a: number } {
    const d = Math.max(0, Math.min(this.long - 0.01, s));
    let [low, high] = [0, this.parts.length - 1];
    while (low < high) {
      const m = (low + high + 1) >> 1;
      if (this.parts[m]!.from <= d) low = m;
      else high = m - 1;
    }
    const p = this.parts[low]!;
    const k = d - p.from;
    return { x: p.x + p.dx * k - p.dz * side, z: p.z + p.dz * k + p.dx * side, a: Math.atan2(p.dz, p.dx) };
  }
}
