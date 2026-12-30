# Choices I made

Small things I invented or decided so the game could move forward. Tell me if any of them is wrong.

## Invented for the story
- **The Proving Ground**: a practice hall with a rune circle, lava channels and beast statues. It is only for
  testing fights and will not be part of the main story unless you want it to be.
- **Gravemaw, Mother of the Pack**: a huge hell hound with a bone mask, a collar of burning quills and a flame
  on her tail. She is the practice boss. She fits your Hellhounds and could return as one of the later bosses.
- Short shouts for imps and thralls (`data/barks.json`), and the hints shown after a defeat.
- Weapon names: Legion Sword, Hunting Bow, Ash Staff.
- **The Old Road**: a stretch of countryside with a camp, to try the outdoors.
- **The lantern-lighter**: a goblin pedlar at that camp. For now they only talk. Selling comes with the shops.
- The names and short lines of the 18 pieces of gear (`data/gear.csv`), and what Gravemaw says.

## Fighting
- The third swing of a sword hits harder and wider.
- You cannot be hurt from 0.03 to 0.33 seconds into a dodge (a dodge lasts 0.4).
- Block takes away 75% of a hit from the front and costs 14 stamina each time.
- Only a few small demons may strike at once: 2 on Story, 3 on Normal, 5 on Grim.
- On a phone the aim leans up to 14 degrees toward the nearest demon.
- Gravemaw charges up to 19 metres. If she runs into a wall she is dazed for 3 seconds. That is the best time to hit her.
- Gravemaw has 2200 health. She had 3000 while a mistake stopped every charge after one step.
- After a defeat you get up at the last checkpoint with at least 75% health.
- Small demons make decisions 30 times a second instead of 60, so big crowds stay smooth.

- Every third cast of a staff is a great ball of fire: more damage and a wider burst. Fire also burns everyone close
  to the one it hits, for half as much.
- Gravemaw has three stages. At 66% health she calls three hounds and cannot be hurt until they are dead, then she is
  stunned and takes half as much damage again. At 33% she goes furious, the light turns red and she is faster.
- When a boss dies, everything that followed it dies too, and the treasure falls after a few seconds of bursts.

## Levels and loot
- **Levels**: your story gives levels at certain moments. Until those chapters exist, experience from demons gives
  them (60, 240, 600, 1200 and 2200 in total). The story moments will take over later.
- A new level closes every wound.
- Coins and small red vials (6% health) fly to you. Gear stays on the floor until you walk over it.
- An empty place on your body is filled at once. If you already wear something there, you choose in the bag.
- A piece you already own becomes 25 coins.
- Coins cannot be spent yet.

## The menu picture
- The city is my picture of Tripolis: marble temples, domes, an arena, a victory arch and an aqueduct from the Roman
  side; steep timber houses, needle spires, round towers and fir woods from the Germanic side.
- The sign of Reichtonia is a golden phoenix with raised wings on purple. It is on the flags, banners, columns and shields.
- Two giant statues of legionaries guard the wall while the legion marches past.
- The camera shake when a great fireball lands follows the Screen shake setting.

## Look
- A full day lasts 6 real minutes outdoors, and the time of day is saved.
- One metre is 16 art pixels wide and 12 tall, so circles look like flattened ovals.
- Text uses the free fonts Pixelify Sans and Jersey 15 (numbers). Both are stored inside the game.
- Walking uses 6 frames instead of 4, because it looked smoother.

## Your defaults, kept as you wrote them
Level cap 6. Revive takes 2 seconds. Dodge 0.4 s, 0.9 s apart, 20 stamina. Potions heal 40% over 2 s, 8 s apart,
3 to start. Story is ×0.7 damage, Grim is ×1.4 with half the potions.
