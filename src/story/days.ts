import type { City } from '../world/city';
import { day, free, plan } from './day';
import { nightOne } from './nightOne';
import { nightTen } from './nightTen';
import { hunger, nightTwenty } from './nightTwenty';
import { stand } from './siege';
import type { Script, Story } from './story';

/** Day 1. The last one on which anybody complains about the soup. */
export function* dayOne(s: Story, city: City): Script {
  yield* day(s, city, plan(1));
  yield* nightOne(s, city);
}

/** Day 10. There is an onion stall in the market, and somebody has to go there. */
export function* dayTen(s: Story, city: City): Script {
  yield* day(s, city, plan(10), (s2) => {
    const p = free(s2, 130.4, 181);
    const isla = stand(s2, '', 'mother_kerr', p.x, p.y);
    s2.world.marks.push({ x: p.x, y: p.y, kind: 'task' });
    const use = { x: p.x, y: p.y, r: 1.8, label: 'use.talk', on: isla, act: () => s2.meanwhile((function* (): Script {
      s2.world.uses = s2.world.uses.filter((u) => u !== use);
      s2.world.marks = s2.world.marks.filter((m) => m.kind !== 'task');
      yield* s2.talk('day10_isla');
      isla.play('pray');
      isla.brain = null;
    })()) };
    s2.world.uses.push(use);
  });
  yield* nightTen(s, city);
}

/** Day 20. Hunger. */
export function* dayTwenty(s: Story, city: City): Script {
  yield* day(s, city, plan(20), hunger);
  yield* nightTwenty(s, city);
}
