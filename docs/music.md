# Music

Which scene plays what. A file with the same name in `music/private/` always wins over the one in `music/`, so a
better recording only has to be put there (as `.m4a`). `music/private/` stays off GitHub; a file that may be public goes
into `music/`. The list the game reads is `data/audio.json`.

## Nick's own songs

Public since 31 December 2026, on Nick's word that all of them are for public use.

| File | Where it plays |
| --- | --- |
| `menu_title.mp3` | The title, as soon as the file is there. Until then `menu.m4a` plays |
| `menu.m4a` | Main menu, and the cheer in Latin in the council |
| `places.m4a` | Every ordinary fight: prison, streets, cove, march, the old wall |
| `calm-1.m4a`, `calm-2.m4a` | Prison while it is quiet, the old road, the Proving Ground, the council hall |

## Made for the game (calculated by `tools/themes.mjs`, instruments in `tools/band.mjs`)

| File | Scene | What one hears |
| --- | --- | --- |
| `tripolis` | Tripolis burning, no enemies near | flute, low strings, a far bell, fire |
| `docks` | Last stand at the docks | war drums, men's choir, low brass |
| `ship` | Both voyages and the farewell | ocarina, lyre, rain drum, waves |
| `athanor` | Athanor | lyres, flute, strings, finger cymbals |
| `road` | The cove and the march | walking bass, frame drum, fiddle, ocarina, rainstick |
| `pass` | The pass | fast war drums, sawing strings, horns |
| `last_stand` | Fergus before the kill | bagpipes over drones, rolling drums that come closer |
| `horde` | Right after the kill | the horde: heavy drums, growling brass |
| `flask` | The cup for Fergus | ocarina, lyre, wind: the Brandari theme, very quiet |
| `brandari` | Midstad seen from above | the Brandari theme: pipes, drones, whistle, fiddle, bodhran, choir |
| `midstad` | Midstad by day | low fiddle and lute, ocarina, rain drum, rain |
| `night35` | Night 35 | no music: breathing and a torch |
| `night50` | Night 50 | dark, a heart that beats faster, then the horn |
| `dawn` | The charge at dawn | horns and pipes, the theme in major |
| `pincer` | The film of the last morning | cut to its pictures: low voices, the whole army, the charge, one breath, the mountain, both tunes at once, and the pipes when the gate opens |
| `stillmere` | The fight with Lady Quillamere | a waltz with harp, lyre and flute. The second time round drums and a low choir dance along, half a tone beside it |
| `credits` | The end of what is built so far | the theme once through every instrument |

While people talk the music goes down to 42 percent (`duck` in `data/audio.json`). Changes fade into each other; the
kill on the wall is a hard cut.

## Tracks worth having as real recordings

The calculated ones have the right instruments and mood, but a recording will always sound better. One line each for Suno:

1. `brandari`: Highland war pipes solo over drones, then tin whistle, fiddle, bodhran and full pipe band, minor key, slow and grand, instrumental
2. `last_stand`: lone Highland bagpipe lament, rolling war drums that grow louder and closer, minor key, no ending
3. `horde`: demonic war drums, low growling brass, dissonant, fast, brutal, no melody
4. `flask`: solo ocarina and lyre, very quiet Celtic lament, wind, minor key
5. `midstad`: weary Celtic folk, low fiddle, lute, soft bodhran, rain, slow, minor key
6. `night50`: dark orchestral build, heartbeat drums, dissonant strings, low choir, ends with one huge war horn call
7. `dawn`: triumphant horns, Highland pipes, pipe band snares, choir, heroic charge, major key
8. `athanor`: bright Mediterranean lyre and flute, light strings, hand percussion, sunny harbour city, 6/8
9. `docks`: heavy taiko and war drums, male choir, low brass, desperate last stand, minor key
10. `pass`: urgent war drums, fast low strings, battle horns, mountain ambush, minor key
11. `tripolis`: quiet lament for a burning city, solo flute, low strings, distant church bell, minor key
12. `ship`: quiet sad sea voyage at night, ocarina, lyre, soft waves, minor key
13. `road`: tense travelling music, frame drum, walking bass, Celtic fiddle, minor key, 6/8
14. `credits`: Celtic orchestral end credits, starts with solo lyre, builds to full pipe band and choir, hopeful
