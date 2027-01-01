import { inCast } from '../core/cast';
import { people } from '../core/folk';
import { Rng } from '../core/rng';
import { t } from '../core/strings';
import type { Mark, World } from '../combat/world';
import { houses, type Door } from '../world/home';
import type { Household, Inmate } from './indoors';
import type { Flags } from './talk';
import { TICK } from '../core/loop';

const R = houses.rescue;
/** Where the houses are open during the war, and whether anybody has to be saved there. In the open world every house is. */
const WAR: Record<string, 'rescue' | 'peace'> = { tripolis_street: 'rescue', tripolis_docks: 'rescue', march: 'rescue', cove: 'rescue', athanor: 'peace', midstad: 'peace' };
export const housesIn = (area: string, open: boolean, siege: number): 'rescue' | 'peace' | null => (open ? 'peace' : area === 'midstad' && siege ? null : (WAR[area] ?? null));

const number = (id: string, k: number): number => [...id].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) | 0, k) >>> 0;
interface Known {
  /** Somebody was there, and is out now. */
  out: boolean;
  stores: number;
  day: number;
}

/** What waits behind the doors of a place. It is the same every time, and the save file remembers what was taken and who was brought out. */
export class Households {
  private readonly known = new Map<string, Known>();
  private next = 2;
  private readonly calling: { door: Door; house: Household; mark: Mark }[] = [];
  /** The houses where somebody hides: one in three, always the same ones. */
  private readonly hiding: ReadonlySet<string>;
  constructor(private readonly flags: Flags, private readonly world: World, readonly doors: readonly Door[], private readonly mode: 'rescue' | 'peace', private readonly drawn: (who: string) => boolean, private readonly day: () => number) {
    for (const line of String(flags.homes ?? '').split(';')) {
      const [id, out, stores, day] = line.split(':');
      if (id) this.known.set(id, { out: out === '1', stores: Number(stores), day: Number(day) });
    }
    const drawn3 = [...doors].sort((a, b) => number(a.id, 11) - number(b.id, 11));
    this.hiding = new Set(drawn3.slice(0, Math.ceil(doors.length * R.share)).map((d) => d.id));
    if (mode === 'rescue') for (const door of doors) {
      const house = this.of(door);
      if (house.inmates.length) this.calling.push({ door, house, mark: { x: door.x, y: door.y, kind: 'rescue', name: t('indoors.mark') } });
    }
  }

  of(door: Door): Household {
    const rng = new Rng(number(door.id, 5));
    const old = this.known.get(door.id);
    const [a, b] = houses.loot.stores as [number, number];
    const full = rng.int(a, b);
    // In peace people fill their cupboards again
    const stores = old && !(this.mode === 'peace' && this.day() - old.day > houses.home.refill) ? old.stores : full;
    if (this.mode === 'peace') {
      const here = [...new Set(this.world.actors.filter((x) => x.team === 'folk' && inCast(x.figure) && this.drawn(x.figure)).map((x) => x.figure))].sort();
      const n = here.length && rng.chance(houses.home.share) ? rng.int(1, houses.home.most) : 0;
      const words = (people.words as Record<string, string[]>)[door.land] ?? (people.words as Record<string, string[]>).reichtonia ?? [];
      return { inmates: Array.from({ length: n }, () => ({ who: rng.pick(here), hides: false, hurt: false })), foes: [], stores, peace: true, words };
    }
    let inmates: Inmate[] = [];
    if (this.hiding.has(door.id) && !old?.out) {
      const list = houses.parties.filter((p) => p.who.every((w) => this.drawn(w)));
      const p = list.length ? rng.pick(list) : { who: [rng.pick(houses.fallback.filter((w) => this.drawn(w)).concat('citizen_a'))], hides: true, hurt: false };
      inmates = p.who.map((who) => ({ who, hides: !!p.hides, hurt: !!p.hurt }));
    }
    const foes = !old && rng.chance(R.foes) ? Array.from({ length: rng.int(1, R.most) }, () => rng.pick(R.kinds)) : [];
    return { inmates, foes, stores, peace: false, words: [] };
  }

  /** The hero has come out again. */
  keep(door: Door, house: Household): void {
    this.known.set(door.id, { out: !house.inmates.length, stores: house.stores, day: Math.round(this.day() * 10) / 10 });
    this.flags.homes = [...this.known].map(([id, k]) => `${id}:${k.out ? 1 : 0}:${k.stores}:${k.day}`).join(';');
    if (!house.inmates.length) for (let i = this.calling.length - 1; i >= 0; i--) if (this.calling[i]!.door.id === door.id) {
      const { mark } = this.calling.splice(i, 1)[0]!;
      this.world.marks = this.world.marks.filter((m) => m !== mark);
    }
  }

  /** In how many houses somebody still waits. */
  get waiting(): number {
    return this.calling.length;
  }
  /** Is there somebody behind one of these doors? Whoever walks past can hear them. */
  tick(): void {
    const { world: w } = this;
    // A hand over the door, as soon as somebody is close enough to have heard them
    for (const { door, mark } of this.calling) {
      const near = Math.hypot(door.x - w.hero.x, door.y - w.hero.y) < R.hear * 1.6;
      if (near && !w.marks.includes(mark)) w.marks.push(mark);
    }
    if (w.scene || (this.next -= TICK) > 0) return;
    this.next = w.rng.range(...(R.cryEvery as [number, number]));
    const near = this.calling.filter(({ door }) => Math.hypot(door.x - w.hero.x, door.y - w.hero.y) < R.hear);
    if (!near.length) return;
    const { door, house } = w.rng.pick(near);
    w.emit({ type: 'words', text: t(`indoors.${house.inmates.some((m) => m.hides) ? 'knock' : 'shout'}.${w.rng.int(1, 3)}`), x: door.x, y: door.y - 1.4, tone: 'white' });
  }
}
