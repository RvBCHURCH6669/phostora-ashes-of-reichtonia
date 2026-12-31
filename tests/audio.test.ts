import { describe, expect, it } from 'vitest';
import audio from '../data/audio.json';
import { mapData } from '../src/world/maps';

/** Only what lies directly in the music folder is on GitHub. */
const shared = Object.keys(import.meta.glob('../music/*.m4a'));
const tracks = audio.tracks as Record<string, { files: string[]; volume: number; then?: string }>;

describe('music list', () => {
  it('gives every place a track that exists', () => {
    for (const [scene, music] of Object.entries(audio.scenes)) {
      for (const track of Object.values(music)) expect([scene, track in tracks]).toEqual([scene, true]);
      if (!['title', 'farewell', 'empire', 'last_stand', 'horde', 'flask', 'midstad_reveal', 'midstad_siege', 'night35', 'night50', 'dawn', 'credits'].includes(scene)) expect(mapData(scene.replace(/^open_/, '')).id).toBe(scene.replace(/^open_/, ''));
    }
  });
  it('always ends with music that belongs to the game and is on GitHub', () => {
    for (const t of Object.values(tracks)) {
      const last = t.files.at(-1)!;
      expect([last, last.startsWith('private/'), shared.includes(`../music/${last}`)]).toEqual([last, false, true]);
      expect(t.volume).toBeLessThanOrEqual(1);
      if (t.then) expect(t.then in tracks).toBe(true);
    }
  });
});
