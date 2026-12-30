import type { Script, Story } from './story';

export function* march(s: Story): Script {
  s.screen.black(null);
  yield* s.wait(99);
}
