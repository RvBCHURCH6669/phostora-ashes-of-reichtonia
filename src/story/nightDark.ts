import { TICK } from '../core/loop';
import { settings, type Point } from '../core/settings';
import { siege as D } from '../core/siegeData';
import { t } from '../core/strings';
import type { Actor } from '../entities/actor';
import type { City } from '../world/city';
import { free } from './day';
import { arm } from './party';
import { along, morning, onward } from './siege';
import type { Script, Story } from './story';

const RAD = Math.PI / 180;
const N = D.night35;

/** Night 35, the hunt. Nothing here fights fair, and nothing here is in a hurry. Only the torch is. */
export function* nightDark(s: Story, city: City): Script {
  const { world: w, screen, flags } = s;
  const { fort } = city;
  const h = w.hero;
  const road = fort.rings[0]!.road;
  const on = (deg: number, r = road): Point => {
    const p = fort.at(r, deg * RAD);
    return free(s, p.x, p.y);
  };
  screen.sky(0.02, N.dark);
  screen.music('night35');
  w.wallTop = false;
  w.quietPlace = false;
  h.team = 'hero';
  h.riding = null;
  const from = Number(flags.lamp35 ?? -1);
  const begin = from >= 0 ? on(N.lamps[from]!) : on(N.start);
  h.put(begin.x, begin.y + 0.8);
  h.z = 0;
  h.angle = Math.PI / 2;
  const d = s.call('decimus', 'decimus_armed', 'hero', h.x - 1.1, h.y - 0.3, 100);
  arm(d, h.level);
  s.mark('night35');

  // ---- The torch
  let left = 1;
  const most = N.seconds + Number(flags.oil ?? 0) * N.perOil;
  const torch = { r: 0 };
  w.torch = torch;
  h.load = 'torch';
  let safe: Point | null = null;
  let hunt = false;
  let done = false;
  const lit: { x: number; y: number; left: number }[] = [];
  s.meanwhile((function* (): Script {
    while (!done) {
      safe = lit.find((l) => l.left > 0 && Math.hypot(l.x - h.x, l.y - h.y) < N.lamp.r * 0.8) ?? null;
      if (!w.scene && !safe && !hunt) left = Math.max(0, left - TICK / most);
      for (const l of lit) if (l.left > 0 && !w.scene) l.left -= TICK;
      w.lamps = lit.filter((l) => l.left > 0).map((l) => ({ x: l.x, y: l.y + 0.2, z: 1.2, r: N.lamp.r * Math.min(1, 0.5 + l.left / 12), colour: 0xffc070, power: 1 }));
      torch.r = N.torch[0]! + (N.torch[1]! - N.torch[0]!) * left ** 0.7 + (left < 0.2 ? Math.sin(w.time * 17) * 0.12 : 0);
      s.gauges = [{ id: 'torch', label: t('gauge.torch'), share: left, tone: 'life' }];
      screen.heart(hunt ? 1 : safe ? 0 : Math.max(0, 0.75 - left) * 1.1);
      yield;
    }
  })());

  // ---- Oil, and lamps that could burn again
  for (const [deg, r] of N.oil) {
    const p = on(deg!, r!);
    const m = { x: p.x, y: p.y };
    const small = { x: p.x, y: p.y, z: 0.3, r: 1.1, colour: 0xc89048, power: 0.5 };
    const glint = w.join('pots', '', 'folk', p.x, p.y, 60);
    glint.ghost = true;
    glint.brain = null;
    s.item(m.x, m.y, 1.2, () => {
      left = Math.min(1, left + N.oilGives);
      glint.gone = true;
      w.emit({ type: 'words', text: t('night35.oil'), x: h.x, y: h.y, tone: 'gold' });
    });
    void small;
  }
  for (const [i, deg] of N.lamps.entries()) {
    const p = on(deg);
    const post = w.join('lamp_out', '', 'folk', p.x + 0.9, p.y - 0.4, 60);
    post.ghost = true;
    post.brain = null;
    const use = { x: p.x + 0.9, y: p.y, r: 2, label: 'use.lamp', hold: 1.2, act: (): void => {
      w.uses = w.uses.filter((u) => u !== use);
      post.gone = true;
      const now = w.join('lamp', '', 'folk', post.x, post.y, 60);
      now.ghost = true;
      now.brain = null;
      lit.push({ x: post.x, y: post.y, left: N.lamp.seconds });
      left = Math.min(1, left + N.lamp.gives);
      if (i <= from) return;
      flags.lamp35 = i;
      s.mark('night35');
      if (i === 1) d.say('I preferred the cell. It had a door.', 3.4);
    } };
    if (i === from) use.act();
    else w.uses.push(use);
  }

  // ---- Those who wait where the light ends
  const kinds = ['hell_thrall', 'hell_thrall_2', 'hell_thrall_3', 'imp'];
  const pack = { low: 5, medium: 7, high: 9 }[settings.quality];
  const shades = Array.from({ length: pack }, (_, i) => {
    const a = w.join(kinds[i % 4]!, '', 'folk', h.x, h.y - 9, 60);
    a.ghost = true;
    a.brain = null;
    a.eyes = true;
    return { a, at: (i / pack) * Math.PI * 2, far: w.rng.range(1.1, 3.2), turn: w.rng.range(-0.16, 0.16), still: 0 };
  });
  const voices = (N.voices as string[][]).filter(([rule]) => !rule || (rule.includes('=') ? Number(flags[rule.split('=')[0]!] ?? 0) === Number(rule.split('=')[1]) : !!flags[rule])).map((v) => v[1]!);
  let word = 9;
  let said = 0;
  s.meanwhile((function* (): Script {
    while (!done) {
      const edge = safe ? N.lamp.r * 1.02 : torch.r * N.edge;
      const mid = safe ?? h;
      for (const q of shades) {
        const { a } = q;
        if (hunt || w.scene) {
          a.riding = null;
          a.gone = a.gone || false;
        }
        q.at += q.turn * TICK;
        if (w.rng.chance(0.004)) q.turn = w.rng.range(-0.3, 0.3);
        const r = edge + q.far * (safe ? 1 : 0.55 + left * 0.6);
        const to = { x: mid.x + Math.cos(q.at) * r, y: mid.y + Math.sin(q.at) * r };
        const dx = to.x - a.x;
        const dy = to.y - a.y;
        const far = Math.hypot(dx, dy);
        const v = Math.min(6.4, far * 2.4);
        a.wx = far > 0.2 ? (dx / far) * v : 0;
        a.wy = far > 0.2 ? (dy / far) * v : 0;
        a.angle = Math.atan2(h.y - a.y, h.x - a.x);
        a.play(v > 0.6 ? 'walk' : 'idle', v > 0.6 ? 1.2 : 0.4);
        // Never inside the light
        const near = Math.hypot(a.x - mid.x, a.y - mid.y);
        if (near < edge) a.put(mid.x + ((a.x - mid.x) / (near || 1)) * edge, mid.y + ((a.y - mid.y) / (near || 1)) * edge);
      }
      if (!w.scene && !hunt && (word -= TICK) < 0) {
        word = w.rng.range(N.wordsEvery[0]!, N.wordsEvery[1]!) * (0.55 + left * 0.5);
        const q = w.rng.pick(shades);
        q.a.say(voices[said++ % voices.length]!, 4.2);
      }
      yield;
    }
  })());

  // ---- One window with a light in it
  const window = on(N.window[0]!, N.window[1]!);
  let looked = false;
  const candle = { x: window.x, y: window.y - 0.8, z: 1.1, r: 1.7, colour: 0xffb060, power: 0.8 };
  s.meanwhile((function* (): Script {
    while (!done) {
      w.lamps.push(candle);
      yield;
    }
  })());
  s.offer(window.x, window.y, 2, 'use.window', () => {
    if (looked) return;
    looked = true;
    w.uses = w.uses.filter((u) => u.label !== 'use.window');
    s.meanwhile(family(s, d));
  });

  // ---- Down the dead street
  screen.film(true);
  w.scene = true;
  yield* s.wait(0.5);
  if (from < 0) {
    screen.black(t('night35.why'));
    yield* s.wait(7);
    screen.black(null);
    screen.news(t('siege.night', { n: 35 }), t('night35.line'));
    yield* s.wait(3.2);
    yield* s.talk('night35_start');
  } else screen.black(null);
  screen.film(false);
  w.scene = false;
  flags.oil = 0;
  s.aim('goal.night35');
  screen.hint('torch');
  let hinted = 7;
  const gate = { x: 120, y: 196.6 };
  // The arrow follows the street
  const way: Point[] = [];
  for (let deg = N.start + 6; deg < 86; deg += 7) way.push(fort.at(road, deg * RAD));
  const next = along(w, [...way, { x: 120, y: 206 }, gate]);
  const hounds: Actor[] = [];
  let gust = from >= 3;
  yield* s.until(() => {
    if ((hinted -= TICK) < 0) screen.hint(null);
    w.beacon = next();
    // Halfway down the street something breathes out
    if (!gust && Math.atan2(h.y - fort.cy, h.x - fort.cx) / RAD > N.gust.at) {
      gust = true;
      if (left > N.gust.left && !safe) {
        left = N.gust.left;
        s.shake(2);
        screen.heart(1);
        for (const q of shades) q.a.say(w.rng.pick(['Ssshhh.', 'Dark now.', 'Closer.']), 2.2);
        d.say('That wasn\'t the wind.', 3);
      }
    }
    // The light goes out
    if (left <= 0 && !hunt) {
      hunt = true;
      screen.alarm('up');
      s.shake(3);
      for (let i = 0; i < N.hounds; i++) {
        const q = shades[i % shades.length]!.a;
        const a = w.spawn('hellhound', q.x, q.y, {});
        a.alert = true;
        hounds.push(a);
      }
      for (const q of shades) q.far += 5;
      d.say('RUN! No. Don\'t run. HIT them!', 2.6);
    }
    if (hunt && hounds.every((a) => !a.alive)) {
      hunt = false;
      hounds.length = 0;
      left = N.stub;
      for (const q of shades) q.far -= 5;
      d.say('Give me the torch. There. There\'s a bit left in it.', 3);
    }
    return Math.hypot(h.x - gate.x, h.y - gate.y) < 2.4;
  });

  // ---- The gate, and the people behind it, who have heard every voice there is
  w.beacon = null;
  s.quiet();
  s.aim('');
  screen.film(true);
  w.scene = true;
  s.look({ x: gate.x, y: gate.y });
  h.angle = -Math.PI / 2;
  yield* s.wait(1);
  let tries = 0;
  do {
    flags.word = 0;
    yield* s.talk(tries ? 'night35_again' : 'night35_gate');
    w.scene = true;
    for (const q of shades) q.far *= 0.6;
    screen.heart(0.5 + tries * 0.2);
    yield* s.wait(1.2);
  } while (Number(flags.word) !== 1 && ++tries < 3);
  yield* s.talk('night35_open');
  w.scene = true;
  done = true;
  screen.heart(0);
  s.gauges = [];
  s.shake(3);
  w.lamps = [{ x: 120, y: 194.6, z: 1, r: 8, colour: 0xffd090, power: 1 }];
  yield* s.lead(h, [{ x: 120, y: 193 }], 3);
  w.torch = null;
  h.load = '';
  w.lamps = [];
  delete flags.lamp35;
  yield* morning(s, null, 'night35.over', N.coins);
  yield* onward(s, 'day50', 50, 'midstad_hall');
}

/** They had set the table. Nobody has to say what happened. */
function* family(s: Story, d: Actor): Script {
  const { world: w, screen } = s;
  screen.hint(null);
  screen.film(true);
  w.scene = true;
  screen.black('');
  yield* s.wait(1);
  const torch = w.torch;
  w.torch = { r: 0.1 };
  const at = { x: N.room[0]!, y: N.room[1]! };
  const all: Actor[] = [];
  const put = (who: string, x: number, y: number, z: number, a: number): void => {
    const p = w.join(who, '', 'folk', at.x + x, at.y + y, 60);
    p.ghost = true;
    p.brain = null;
    p.angle = a;
    p.riding = { ship: at, u: x, v: -y, high: z };
    p.play('idle', 0);
    all.push(p);
  };
  put('family_room', 0, -2.1, 0, 0);
  put('mid_old', -1.2, -0.7, -0.42, 1.9);
  put('mid_weaver', 0, -0.75, -0.42, 1.5);
  put('mid_girl', 1.1, -0.7, -0.1, 1.2);
  put('long_table_bare', 0, 0, 0, 0);
  put('mid_boy', -0.6, 0.85, -0.1, -1.7);
  let on = true;
  s.meanwhile((function* (): Script {
    while (on) {
      w.lamps.push({ x: at.x + 0.6, y: at.y, z: 1, r: 3.6, colour: 0xffb060, power: 0.95 });
      yield;
    }
  })());
  s.look(at);
  screen.zoom(0.7, 0);
  yield* s.wait(0.9);
  s.look(at);
  screen.black(null);
  yield* s.wait(2.6);
  screen.caption('caption.table');
  yield* s.wait(5.4);
  screen.caption(null);
  yield* s.wait(1);
  screen.black('');
  yield* s.wait(1);
  on = false;
  for (const a of all) a.gone = true;
  screen.zoom(1, 0);
  w.torch = torch;
  s.look(null);
  yield* s.wait(0.6);
  screen.black(null);
  screen.film(false);
  w.scene = false;
  yield* s.wait(1.2);
  d.say('...Leave the candle.', 3);
}
