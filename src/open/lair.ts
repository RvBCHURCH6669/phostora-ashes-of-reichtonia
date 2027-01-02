import openJson from '../../data/open.json';
import { bosses, gear, type BossReward } from '../core/data';
import { TICK } from '../core/loop';
import { settings } from '../core/settings';
import { t } from '../core/strings';
import type { World } from '../combat/world';
import type { Actor } from '../entities/actor';
import type { Script, Story } from '../story/story';
import { OPEN, type Lair } from '../world/open';
import type { OpenState } from './state';

export const LAIR = openJson.bosses;
/** Minutes of play until this one has come back. 0 means: it is there. */
export const back = (state: OpenState, id: string): number => Math.max(0, (state.fell[id]?.at ?? -1e9) + LAIR.cooldown - state.played);
const colour = (s: string): number => parseInt(s, 16);
const R = bosses;

/** A way out of an ordinary area that leads to one of the three. It can be seen from far away that nobody should go there lightly. */
export function* waysToLairs(s: Story, state: OpenState): Script {
  const { world: w, screen } = s;
  const h = w.hero;
  const ways = (OPEN[w.map.data.id]?.exits ?? []).filter((e) => OPEN[e.to]?.boss).map((e) => ({ e, lair: OPEN[e.to]!.boss!, name: OPEN[e.to]!.name, told: false }));
  if (!ways.length) return;
  for (const q of ways) {
    for (const m of w.marks) if (m.kind === 'exit' && m.x === q.e.at[0] && m.y === q.e.at[1]) Object.assign(m, { kind: 'boss', name: t('lair.mark', { where: q.name, who: R[q.lair.id]!.title, n: LAIR.level }) });
    const post = w.map.data.objects.filter((o) => o.type === 'signpost').sort((a, b) => Math.hypot(a.x - q.e.at[0], a.y - q.e.at[1]) - Math.hypot(b.x - q.e.at[0], b.y - q.e.at[1]))[0];
    if (post) w.uses.push({ x: post.x, y: post.y + 0.5, r: 1.8, label: 'use.read', act: () => s.meanwhile(s.tell([{ who: '', text: `${t('lair.sign', { where: q.name, n: LAIR.level })} ${t(`lair.${q.lair.id}.lore`)}` }])) });
  }
  for (;;) {
    for (const q of ways) {
      const d = Math.hypot(q.e.at[0] - h.x, q.e.at[1] - h.y);
      if (d < LAIR.warnAt && !q.told && !w.scene) {
        q.told = true;
        const left = back(state, q.lair.id);
        screen.news(q.name, left ? t('lair.away', { n: Math.ceil(left) }) : t('lair.danger', { n: LAIR.level, own: h.level }), true);
      }
      if (d > LAIR.warnAt * 2.5) q.told = false;
    }
    yield* s.wait(0.3);
  }
}

/** Everything the hero gets, where the great one fell. What does not fit into the bag stays on the ground. */
function treasure(w: World, at: Actor, r: BossReward, item: string | null): void {
  const put = (kind: 'coin' | 'potion' | 'good' | 'gear', more: Partial<World['drops'][number]>): void => {
    const a = w.rng.range(0, Math.PI * 2);
    const v = w.rng.range(1.2, 3);
    w.drops.push({ kind, gear: null, x: at.x, y: at.y, z: 1, px: at.x, py: at.y, pz: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: w.rng.range(4, 7), age: 0, ...more });
  };
  for (let i = 0; i < 12; i++) put('coin', { n: Math.ceil(r.coins / 12) });
  for (let i = 0; i < (r.potions ?? 0); i++) put('potion', {});
  for (const [good, n] of Object.entries(r.goods)) put('good', { good, n });
  if (item && gear.has(item) && !w.hero.bag.includes(item)) put('gear', { gear: gear.get(item)! });
}

/**
 * The arena of a world boss. It waits there, and looks at whoever comes. Nothing happens until somebody steps over the line
 * and says yes. Then nobody leaves until one of them has fallen. Whoever falls gets up in front of the line, and it has
 * forgotten everything.
 */
export function* lairOf(s: Story, lair: Lair, state: OpenState, atOnce: boolean): Script {
  const { world: w, screen, flags } = s;
  const h = w.hero;
  const data = R[lair.id]!;
  const { ring } = lair;
  const [gx, gy] = lair.gate;
  const far = (p: { x: number; y: number }, k = 1): number => Math.hypot((p.x - ring.x) / (ring.rx * k), (p.y - ring.y) / (ring.ry * k));
  w.ring = { ...ring, tint: colour(lair.tint) };
  if (lair.pool) w.pool = ring;
  for (const [x, y] of lair.pads ?? []) w.pads.push({ x, y, r: 1.35, up: 0, to: 0 });
  w.uses.push({ x: lair.sign[0], y: lair.sign[1] + 0.5, r: 1.9, label: 'use.read', act: () => s.meanwhile(s.tell([{ who: '', text: `${t(`lair.${lair.id}.lore`)} ${back(state, lair.id) ? t('lair.away', { n: Math.ceil(back(state, lair.id)) }) : t('lair.level', { n: LAIR.level, own: h.level })}` }])) });
  w.marks.push({ x: lair.waits[0], y: lair.waits[1], kind: 'boss', name: `${data.title}. ${t('lair.level', { n: LAIR.level, own: h.level })}` });

  // ---- Small lights in the air. They change with the fight
  let part = 0;
  let foe: Actor | null = null;
  s.meanwhile((function* (): Script {
    const many = { low: 0, medium: 0.16, high: 0.34 }[settings.quality];
    for (;;) {
      if (many && w.rng.chance(many)) w.emit({ type: 'mote', x: ring.x + w.rng.range(-1, 1) * ring.rx, y: ring.y + w.rng.range(-1, 1) * ring.ry, tint: colour(lair.motes[Math.min(part, lair.motes.length - 1)]!) });
      if (w.pool && many && w.rng.chance(many * 0.5)) w.emit({ type: 'mote', x: lair.waits[0] + w.rng.range(-3, 3), y: ring.y - ring.ry + w.rng.range(0, 3), tint: 0xffffff });
      // Nobody leaves the ring while it lasts, and nobody is thrown out of it
      if (foe) for (const a of [foe, h, ...w.crew()]) {
        const d = far(a);
        if (d > 0.985 && !a.aloft) {
          const k = 0.98 / d;
          a.x += (ring.x + (a.x - ring.x) * k - a.x) * 0.45;
          a.y += (ring.y + (a.y - ring.y) * k - a.y) * 0.45;
        }
      }
      yield;
    }
  })());
  if (atOnce) {
    h.put(gx, gy);
    h.angle = -Math.PI / 2;
  }

  for (let now = atOnce; ; now = false) {
    // ---- It is not there yet
    while (back(state, lair.id) > 0) {
      screen.sky(null);
      yield* s.wait(1);
    }
    // ---- It waits
    const kind = { lord_risen: 'demon_lord', black_wing: 'angel_boss', mire_lady: 'mire_lady' }[lair.id] ?? lair.id;
    const still = w.join(kind, '', 'folk', lair.waits[0], lair.waits[1], 100);
    still.untouchable = still.ghost = true;
    // As large as it will be: its words stand above its head
    still.r = kind === 'mire_lady' ? 2 : 1.6;
    still.angle = Math.PI / 2;
    if (kind === 'angel_boss') still.play('stand');
    yield* s.until(() => now || (far(h) < 1 && !w.scene && !w.inCombat));
    if (!now) {
      flags.dare = 0;
      yield* s.tell([{ who: '', text: `${t(`lair.${lair.id}.ask`)} ${t('lair.level', { n: LAIR.level, own: h.level })}`, choices: [{ text: t('lair.fight'), set: { dare: 1 } }, { text: t('lair.leave') }] }]);
      const dare = Number(flags.dare) === 1;
      delete flags.dare;
      if (!dare) {
        // Back over the line, and nothing has happened
        h.put(gx, gy);
        w.actors.splice(w.actors.indexOf(still), 1);
        yield* s.until(() => far(h) > 1.04);
        continue;
      }
    }
    // Whoever falls gets up here
    h.put(gx, gy);
    h.angle = -Math.PI / 2;
    for (const [i, a] of w.crew().entries()) a.put(gx + (i ? 1.3 : -1.3), gy + 0.8);
    state.keep(flags);
    s.mark('here');

    // ---- It gets up
    w.scene = true;
    screen.film(true);
    part = 0;
    screen.sky(...lair.sky[0]!, true);
    // High enough for its head, and for what it says
    s.look({ x: still.x, y: still.y - ({ demon_lord: 4.4, mire_lady: 4.5 }[kind] ?? 2.8) });
    screen.music(`boss_${lair.id}`);
    for (let k = 0; k < 1; k += TICK / 1.3) {
      h.wy = -3.2;
      h.angle = -Math.PI / 2;
      h.play('walk');
      for (const a of w.crew()) a.wy = -3.2;
      yield;
    }
    h.wy = 0;
    h.play('idle');
    still.play('cast');
    still.say(t(`lair.${lair.id}.hello`), 3.2);
    screen.roar();
    s.shake(4);
    yield* s.wait(1.2);
    screen.news(data.title, t('lair.level', { n: LAIR.level, own: h.level }), true);
    yield* s.wait(2.2);
    w.actors.splice(w.actors.indexOf(still), 1);
    const boss = (foe = w.spawn(lair.id, still.x, still.y));
    boss.alert = true;
    boss.level = LAIR.level;
    s.look(null);
    screen.zoom(1.3, 1.4);
    screen.film(false);
    w.scene = false;
    s.aim('goal.lair');

    // ---- The fight
    const began = w.time;
    yield* s.until(() => {
      if (boss.phase !== part) {
        part = boss.phase;
        screen.sky(...lair.sky[Math.min(part, lair.sky.length - 1)]!, true);
        for (let i = 0; i < 30; i++) w.emit({ type: 'mote', x: boss.x + w.rng.range(-3, 3), y: boss.y + w.rng.range(-2, 2), tint: colour(lair.motes[Math.min(part, lair.motes.length - 1)]!) });
      }
      return !boss.alive;
    });

    // ---- It is over
    foe = null;
    w.veil = 0;
    w.fury = false;
    w.warnings = [];
    w.hazards = [];
    for (const p of w.pads) p.to = 0;
    for (const a of w.foes()) w.kill(a);
    s.aim('');
    const first = !state.fell[lair.id];
    state.fell[lair.id] = { at: state.played, n: (state.fell[lair.id]?.n ?? 0) + 1, best: Math.min(state.fell[lair.id]?.best ?? 9999, Math.round(w.time - began)) };
    yield* s.until(() => !w.finale);
    treasure(w, boss, first ? data.reward!.first : data.reward!.again, first ? data.reward!.item : null);
    screen.news(t('lair.won', { who: data.title }), t(first ? 'lair.won.first' : 'lair.won.again', { n: LAIR.cooldown }), true, true);
    screen.sky(null);
    screen.zoom(1, 2);
    screen.music(`open_${w.map.data.id}`);
    yield* s.wait(3);
    state.keep(flags);
    s.mark('here');
  }
}
