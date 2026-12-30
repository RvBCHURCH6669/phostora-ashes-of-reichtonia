# Choices I made

Small things I invented or decided so the game could move forward. Tell me if any of them is wrong.

## Invented for the story
- **The Proving Ground**: a practice hall with a rune circle, lava channels and beast statues. It is only for
  testing fights and will not be part of the main story unless you want it to be.
- **Gravemaw, Mother of the Pack**: a huge hell hound with a bone mask, a collar of burning quills and a flame
  on her tail. She is the practice boss. She fits your Hellhounds and could return as one of the later bosses.
- Short shouts for imps and thralls (`data/barks.json`), and the hints shown after a defeat.
- Weapon names: Legion Sword, Hunting Bow, Ash Staff.

## Fighting
- The third swing of a sword hits harder and wider.
- You cannot be hurt from 0.03 to 0.33 seconds into a dodge (a dodge lasts 0.4).
- Block takes away 75% of a hit from the front and costs 14 stamina each time.
- Only a few small demons may strike at once: 2 on Story, 3 on Normal, 5 on Grim.
- On a phone the aim leans up to 14 degrees toward the nearest demon.
- If Gravemaw charges into a wall she is dazed for a moment. That is the best time to hit her.
- After a defeat you get up at the last checkpoint with at least 75% health.
- Small demons make decisions 30 times a second instead of 60, so big crowds stay smooth.

## Look
- One metre is 16 art pixels wide and 12 tall, so circles look like flattened ovals.
- Text uses the free fonts Pixelify Sans and Jersey 15 (numbers). Both are stored inside the game.
- Walking uses 6 frames instead of 4, because it looked smoother.

## Your defaults, kept as you wrote them
Level cap 6. Revive takes 2 seconds. Dodge 0.4 s, 0.9 s apart, 20 stamina. Potions heal 40% over 2 s, 8 s apart,
3 to start. Story is ×0.7 damage, Grim is ×1.4 with half the potions.
