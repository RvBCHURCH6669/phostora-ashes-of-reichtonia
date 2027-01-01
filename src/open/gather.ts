import { goods } from '../core/items';
import { TICK } from '../core/loop';
import { t } from '../core/strings';
import type { Story } from '../story/story';
import { gatherRules, NODE_KINDS, nodesOf, type GatherNode } from '../world/sow';
import type { OpenState } from './state';
import type { Use } from '../combat/world';

/** Work at one place: how many strokes are left, and when the next one falls. */
interface Work {
  node: GatherNode;
  strokes: number;
  next: number;
  pace: number;
  from: { x: number; y: number };
}

/** Everything in an area that can be picked, cut, broken and caught: where it is, when it has grown again, and how it gets into the bag. */
export class Gather {
  readonly nodes: readonly GatherNode[];
  private readonly empty = new Set<number>();
  private use: Use | null = null;
  private work: Work | null = null;
  private beat = 0;
  constructor(private readonly s: Story, private readonly state: OpenState, private readonly now: () => number) {
    this.nodes = nodesOf(s.world.map.data);
    for (const n of this.nodes) if (this.spent(n)) {
      this.empty.add(n.id);
      s.screen.node(n.id, false);
    }
  }
  private key(n: GatherNode): string {
    return `node:${this.s.world.map.data.id}:${n.id}`;
  }
  /** Still empty from the last time. */
  private spent(n: GatherNode): boolean {
    const day = this.state.gone[this.key(n)];
    if (day === undefined) return false;
    if (this.now() < day + NODE_KINDS[n.kind]!.days) return true;
    delete this.state.gone[this.key(n)];
    return false;
  }
  has(n: GatherNode): boolean {
    return !this.empty.has(n.id);
  }

  tick(): void {
    const { world: w } = this.s;
    const h = w.hero;
    if (this.work) return this.go(this.work);
    if (++this.beat % 6) return;
    // Now and then something has grown again
    if (this.beat % 240 === 0) for (const n of this.nodes) if (this.empty.has(n.id) && !this.spent(n)) {
      this.empty.delete(n.id);
      this.s.screen.node(n.id, true);
    }
    let best: GatherNode | null = null;
    let near: number = gatherRules.reach;
    for (const n of this.nodes) {
      if (this.empty.has(n.id)) continue;
      const far = Math.hypot(n.at.x - h.x, n.at.y - h.y);
      // A glint, so that one can see it from a few steps away
      if (far < gatherRules.glint && (this.beat / 6 + n.id * 5) % 22 === 0) w.emit({ type: 'glint', x: n.x, y: n.y, kind: n.kind });
      if (far < near) [near, best] = [far, n];
    }
    const id = best ? this.key(best) : '';
    if (this.id === id) return;
    this.id = id;
    w.uses = w.uses.filter((u) => u !== this.use);
    this.use = null;
    if (!best) return;
    const node = best;
    this.use = { x: node.at.x, y: node.at.y, r: gatherRules.reach, label: `use.gather.${node.kind}`, act: () => this.begin(node) };
    w.uses.push(this.use);
  }
  private id = '';

  private begin(node: GatherNode): void {
    const { world: w } = this.s;
    const h = w.hero;
    const K = NODE_KINDS[node.kind]!;
    const first = Object.keys(K.gives)[0]!;
    if (!h.pack.fits(first)) return w.emit({ type: 'full', name: goods.get(first)?.name ?? first });
    if (w.calm < 0.6) return w.emit({ type: 'note', key: 'note.fightFirst' });
    const pace = K.seconds * (K.tool && h.pack.count(K.tool) ? gatherRules.swift : 1);
    this.work = { node, strokes: K.strokes, next: 0.05, pace, from: { x: h.x, y: h.y } };
  }
  private stop(): void {
    this.work = null;
    this.id = '';
    const { world: w } = this.s;
    w.uses = w.uses.filter((u) => u !== this.use);
    this.use = null;
  }
  private go(o: Work): void {
    const { world: w } = this.s;
    const h = w.hero;
    const K = NODE_KINDS[o.node.kind]!;
    // Whoever walks on, or has to fight, leaves it
    if (!h.alive || w.calm < 0.3 || Math.hypot(h.x - o.from.x, h.y - o.from.y) > 0.4) return this.stop();
    h.angle = Math.atan2(o.node.y - h.y, o.node.x - h.x);
    if ((o.next -= TICK) > 0) return;
    o.next = o.pace;
    if (o.strokes-- > 0) {
      h.pose(K.clip, o.pace + 0.12);
      w.emit({ type: 'work', sound: K.sound, kind: o.node.kind, x: o.node.x, y: o.node.y });
      return;
    }
    this.take(o.node);
    this.stop();
  }
  private take(node: GatherNode): void {
    const { world: w, screen } = this.s;
    const h = w.hero;
    const K = NODE_KINDS[node.kind]!;
    const extra = K.tool && h.pack.count(K.tool) ? 1 : 0;
    let line = 0;
    for (const [i, [id, [a, b]]] of Object.entries(K.gives).entries()) {
      const want = w.rng.int(a, b) + (i ? 0 : extra);
      const n = h.pack.give(id, want);
      const g = goods.get(id)!;
      if (n) {
        w.emit({ type: 'take', kind: 'good', gear: null, worn: false, better: false, coins: 0, good: id, n });
        w.emit({ type: 'words', text: `+${n} ${g.name}`, x: h.x, y: h.y - 0.9 - line++ * 0.5, tone: 'gold' });
      }
      if (n < want) w.emit({ type: 'full', name: g.name });
    }
    this.empty.add(node.id);
    this.state.gone[this.key(node)] = Math.round(this.now() * 100) / 100;
    this.state.keep(this.s.flags);
    screen.node(node.id, false);
    this.s.flags.gathered = Number(this.s.flags.gathered ?? 0) + 1;
  }
}

/** Places to work at, by what stands there. */
const STATIONS: Record<string, Station> = { craft_bench: 'bench', craft_forge: 'forge', anvil: 'forge', craft_alchemy: 'alchemy', cook_pot: 'fire', campfire: 'fire' };
export type Station = 'bench' | 'forge' | 'alchemy' | 'fire';
export function stations(s: Story): void {
  const { world: w } = s;
  for (const o of w.map.data.objects) {
    const kind = STATIONS[o.type];
    if (!kind) continue;
    w.uses.push({ x: o.x, y: o.y + 0.5, r: 1.75, label: `use.craft.${kind}`, act: () => {
      if (w.calm < 0.6) return w.emit({ type: 'note', key: 'note.fightFirst' });
      s.craftAt(kind);
    } });
    if (o.type !== 'campfire' && o.type !== 'anvil') w.marks.push({ x: o.x, y: o.y, kind: kind === 'fire' ? 'camp' : 'shop', name: t(`craft.${kind}`) });
  }
}
