# The balance of the open world

A computer player fights every band of a country with every class and every kind of gear, six times each, alone and with two potions.
Every second time its great abilities are still resting. Each cell says: **fights won / how long one takes / how much damage it takes, as a
share of all health** (more than 100% means that potions were needed).

What it should look like: with the gear of the story (first column) the strong countries are a risk. With common gear it is hard. With fine
gear it is a fair fight. With legendary gear it feels good, but it is still a fight. A demon rift is always dangerous.

To print it again: `GEARTABLE=1 npx vitest run tests/gear.test.ts --silent=false`. A `<` behind a cell means too easy, a `>` too hard.
The limits stand in `tuning.json` under `regions`. **There is no such mark in the table below.**

Where to turn the screws: `outlaws.csv` (health, damage and speed of each kind), `outlaws.json` (`levels`: how fast they grow, `lead`: how well
they aim ahead, `rush`: how fast they run), `bag.json` (`tiers`, `gear`: how strong and how dear each tier is), `open.json` (`areas`: the
level of each country, `rift`: the waves).

## Coast (level 7)

| Class | Gear of the story | Common | Fine | Masterwork | Legendary |
|---|---|---|---|---|---|
| Fighter | 100% / 14s / 45% | 100% / 12s / 31% | 100% / 11s / 23% | 100% / 11s / 19% | 100% / 10s / 13% |
| Barbarian | 100% / 11s / 25% | 100% / 10s / 22% | 100% / 10s / 19% | 100% / 9s / 14% | 100% / 8s / 7% |
| Paladin | 100% / 13s / 53% | 100% / 12s / 39% | 100% / 13s / 30% | 100% / 12s / 27% | 100% / 11s / 22% |
| Cleric | 100% / 16s / 46% | 100% / 14s / 42% | 100% / 15s / 30% | 100% / 13s / 23% | 100% / 11s / 15% |
| Rogue | 100% / 12s / 44% | 100% / 11s / 36% | 100% / 11s / 29% | 100% / 10s / 23% | 100% / 9s / 17% |
| Bard | 100% / 10s / 25% | 100% / 10s / 22% | 100% / 10s / 19% | 100% / 10s / 21% | 100% / 10s / 12% |
| Ranger | 100% / 11s / 12% | 100% / 10s / 10% | 100% / 9s / 6% | 100% / 9s / 2% | 100% / 8s / 2% |
| Wizard | 100% / 14s / 14% | 100% / 12s / 9% | 100% / 11s / 10% | 100% / 11s / 6% | 100% / 9s / 4% |
| Sorcerer | 100% / 16s / 31% | 100% / 14s / 24% | 100% / 13s / 18% | 100% / 12s / 11% | 100% / 10s / 5% |

## Valley (9)

| Class | Gear of the story | Common | Fine | Masterwork | Legendary |
|---|---|---|---|---|---|
| Fighter | 78% / 19s / 95% | 89% / 19s / 79% | 100% / 19s / 61% | 100% / 18s / 43% | 100% / 15s / 35% |
| Barbarian | 94% / 17s / 58% | 100% / 16s / 54% | 100% / 15s / 46% | 100% / 13s / 30% | 100% / 12s / 22% |
| Paladin | 83% / 21s / 109% | 83% / 20s / 96% | 100% / 20s / 70% | 94% / 17s / 61% | 100% / 16s / 33% |
| Cleric | 72% / 19s / 109% | 72% / 18s / 101% | 83% / 19s / 84% | 89% / 17s / 65% | 100% / 16s / 45% |
| Rogue | 67% / 15s / 85% | 72% / 15s / 79% | 78% / 14s / 71% | 100% / 15s / 57% | 100% / 13s / 36% |
| Bard | 78% / 15s / 78% | 72% / 14s / 73% | 89% / 15s / 63% | 94% / 14s / 57% | 100% / 13s / 35% |
| Ranger | 94% / 18s / 46% | 100% / 17s / 36% | 100% / 16s / 28% | 100% / 15s / 19% | 100% / 14s / 14% |
| Wizard | 83% / 21s / 64% | 83% / 20s / 56% | 100% / 20s / 36% | 100% / 18s / 29% | 100% / 16s / 22% |
| Sorcerer | 83% / 23s / 91% | 89% / 21s / 64% | 94% / 21s / 47% | 100% / 20s / 43% | 100% / 17s / 28% |

## The Pass (13)

| Class | Gear of the story | Common | Fine | Masterwork | Legendary |
|---|---|---|---|---|---|
| Fighter | 83% / 23s / 92% | 100% / 19s / 59% | 100% / 17s / 47% | 100% / 15s / 32% | 100% / 13s / 17% |
| Barbarian | 89% / 19s / 60% | 100% / 17s / 44% | 100% / 14s / 28% | 100% / 13s / 20% | 100% / 11s / 12% |
| Paladin | 83% / 22s / 115% | 100% / 21s / 72% | 100% / 18s / 47% | 100% / 16s / 32% | 100% / 14s / 18% |
| Cleric | 72% / 19s / 94% | 83% / 20s / 83% | 100% / 20s / 66% | 100% / 18s / 50% | 100% / 15s / 27% |
| Rogue | 67% / 14s / 67% | 78% / 13s / 56% | 89% / 13s / 46% | 100% / 13s / 45% | 100% / 11s / 27% |
| Bard | 67% / 13s / 64% | 78% / 14s / 64% | 83% / 14s / 56% | 100% / 15s / 43% | 100% / 13s / 33% |
| Ranger | 94% / 16s / 49% | 100% / 14s / 30% | 100% / 14s / 16% | 100% / 12s / 13% | 100% / 10s / 8% |
| Wizard | 83% / 21s / 44% | 94% / 20s / 29% | 100% / 19s / 20% | 100% / 16s / 14% | 100% / 13s / 12% |
| Sorcerer | 78% / 22s / 61% | 89% / 20s / 51% | 94% / 20s / 40% | 94% / 18s / 36% | 100% / 15s / 17% |

## Old Glen (18)

| Class | Gear of the story | Common | Fine | Masterwork | Legendary |
|---|---|---|---|---|---|
| Fighter | 67% / 21s / 109% | 89% / 22s / 83% | 94% / 19s / 56% | 100% / 16s / 39% | 100% / 13s / 17% |
| Barbarian | 83% / 21s / 93% | 89% / 18s / 63% | 100% / 16s / 52% | 100% / 13s / 36% | 100% / 11s / 20% |
| Paladin | 72% / 24s / 144% | 83% / 21s / 97% | 100% / 20s / 76% | 100% / 17s / 47% | 100% / 14s / 27% |
| Cleric | 67% / 20s / 107% | 72% / 17s / 77% | 83% / 19s / 74% | 100% / 18s / 56% | 100% / 14s / 37% |
| Rogue | 67% / 14s / 84% | 67% / 12s / 73% | 72% / 12s / 63% | 94% / 13s / 51% | 100% / 11s / 33% |
| Bard | 67% / 14s / 82% | 67% / 13s / 72% | 67% / 15s / 72% | 83% / 14s / 57% | 100% / 15s / 41% |
| Ranger | 78% / 19s / 63% | 100% / 18s / 41% | 100% / 16s / 31% | 100% / 15s / 24% | 100% / 13s / 12% |
| Wizard | 72% / 26s / 65% | 83% / 23s / 49% | 100% / 24s / 32% | 100% / 20s / 20% | 100% / 17s / 14% |
| Sorcerer | 83% / 30s / 70% | 94% / 25s / 61% | 94% / 23s / 47% | 100% / 20s / 24% | 100% / 16s / 17% |

## Demon rift (14)

| Class | Gear of the story | Common | Fine | Masterwork | Legendary |
|---|---|---|---|---|---|
| Fighter | 50% / 83s / 283% | 100% / 79s / 180% | 100% / 66s / 143% | 100% / 61s / 95% | 100% / 47s / 62% |
| Barbarian | 100% / 74s / 163% | 100% / 64s / 124% | 100% / 57s / 108% | 100% / 53s / 90% | 100% / 41s / 53% |
| Paladin | 100% / 88s / 353% | 100% / 69s / 201% | 100% / 65s / 162% | 100% / 56s / 124% | 100% / 50s / 79% |
| Cleric | 100% / 99s / 410% | 100% / 76s / 274% | 100% / 72s / 210% | 100% / 63s / 168% | 100% / 54s / 102% |
| Rogue | 0% / 42s / 209% | 67% / 48s / 212% | 100% / 51s / 168% | 100% / 46s / 130% | 100% / 41s / 83% |
| Bard | 67% / 51s / 206% | 83% / 54s / 184% | 83% / 53s / 166% | 100% / 46s / 114% | 100% / 43s / 72% |
| Ranger | 100% / 77s / 49% | 100% / 71s / 52% | 100% / 67s / 35% | 100% / 64s / 18% | 100% / 56s / 13% |
| Wizard | 83% / 97s / 98% | 100% / 92s / 27% | 100% / 82s / 39% | 100% / 74s / 33% | 100% / 65s / 12% |
| Sorcerer | 83% / 103s / 112% | 100% / 95s / 59% | 100% / 82s / 46% | 100% / 67s / 27% | 100% / 56s / 12% |

## Prices

A whole outfit (eleven pieces) at the smith's price, and what one camp or one pack with its chest brings in coins:

| Country | Common | Fine | Masterwork | Legendary | Coins from a band | Its chest |
|---|---|---|---|---|---|---|
| Coast (7) | 510 | 1110 | 2250 | 5020 | 0 to 50 | 120 |
| Valley (9) | 670 | 1450 | 2950 | 6570 | 50 to 215 | 145 |
| The Pass (13) | 970 | 2130 | 4350 | 9660 | 120 | 195 |
| Old Glen (18) | 1360 | 2990 | 6100 | 13550 | 330 | 260 |

Animals carry no coins, but their hides, teeth and meat can be sold. So a fine outfit is worth about six to eight camps, and a legendary
one about thirty. Most players will find some of the pieces on the way.

# Shields (Round 7)

1000 blows from each side, for every shield and quality (`TABLE=1 npx vitest run tests/shield.test.ts`):

| Shield | Front | Side | Back |
| --- | --- | --- | --- |
| The one a fighter starts with | 76.7 % | 0 | 0 |
| Any shield, common | 76.7 % | 0 | 0 |
| Any shield, fine | 79.1 % | 0 | 0 |
| Any shield, masterwork | 79.9 % | 0 | 0 |
| Any shield, legendary | 82.2 % | 0 | 0 |

What it is worth in the chapters, played five times each by the computer player ("taken" is damage taken, "low" the lowest health):

| Chapter | Class | Without a shield | With a shield |
| --- | --- | --- | --- |
| Street of Tripolis | Fighter | taken 125, low 52 % | taken 43, low 77 % |
| | Paladin | taken 114, low 49 % | taken 47, low 76 % |
| | Cleric | taken 89, low 62 % | taken 40, low 79 % |
| Docks | Fighter | taken 233, low 42 % | taken 233, low 44 % |
| | Paladin | taken 262, low 39 % | taken 238, low 41 % |
| | Cleric | taken 263, low 28 % | taken 190, low 41 % |
| March | Fighter | taken 149, low 48 % | taken 79, low 71 % |
| The Pass | Paladin | taken 205, low 64 % | taken 74, low 87 % |

At the docks most of the damage is fire and slams, and no shield stops those. Nobody gets unkillable, so the offence of these classes stays.

# Making things (Round 7)

The sum of all bonuses of a piece, made by hand and found (average of forty):

| Piece | Level | Made | Common | Fine | Masterwork | Legendary |
| --- | --- | --- | --- | --- | --- | --- |
| Sword | 6 | 16 | 11 | 19 | 30 | 43 |
| Sword | 10 | 36 | 16 | 28 | 42 | 62 |
| Scutum | 10 | 26 | 12 | 22 | 35 | 52 |
| Ring | 16 | 50 | 25 | 41 | 62 | 90 |

What goes into a piece is worth about two thirds of what a smith asks for it. Selling what was gathered brings one to eleven coins for each place.

## The three world bosses (Round 8)

Measured with automatic players who fight the real fight in the real arena, with Decimus and Ewan beside them: `LAIRS=1 npx vitest run
tests/lairs.test.ts`. "Good" reacts after 0.22 seconds and hardly ever makes a mistake, "normal" after 0.36, "new" after 0.6 and drinks too late.
Gear tier 4 is legendary, tier 3 masterwork. Difficulty normal.

| Boss | Player | Level, gear | Result | Time | Damage taken (health) | Potions |
| --- | --- | --- | --- | --- | --- | --- |
| Demon Lord, 60000 | Fighter, good | 25, tier 4 | wins | 3:57 | 584 (1214) | 0 |
|  | Ranger, good | 25, tier 4 | wins | 3:37 | 1328 (998) | 0 |
|  | Wizard, good | 25, tier 4 | wins | 6:18 | 911 (885) | 1 |
|  | Fighter, normal | 25, tier 4 | wins | 3:50 | 1431 (1214) | 2 |
|  | Rogue, new | 25, tier 4 | wins | 3:03 | 3787 (975) | 1 |
|  | Fighter, good | 20, tier 3 | wins | 6:03 | 1306 (642) | 3 |
|  | Fighter, good | 18, tier 3 | wins | 5:59 | 1704 (599) | 4 |
| Fallen Angel, 41000 | Fighter, good | 25, tier 4 | wins | 5:52 | 276 (1214) | 0 |
|  | Ranger, good | 25, tier 4 | wins | 3:11 | 250 (998) | 0 |
|  | Fighter, normal | 25, tier 4 | wins | 5:09 | 784 (1214) | 1 |
|  | Wizard, good | 25, tier 4 | wins | 5:26 | 940 (885) | 2 |
|  | Rogue, new | 25, tier 4 | falls, 13% left | 3:06 | 5826 (975) | 9 |
|  | Fighter, good | 20, tier 3 | wins | 9:00 | 720 (642) | 2 |
|  | Fighter, good | 18, tier 3 | wins | 8:47 | 909 (599) | 3 |
| Quillamere, 70000 | Fighter, good | 25, tier 4 | wins | 3:27 | 889 (1214) | 1 |
|  | Ranger, good | 25, tier 4 | wins | 3:26 | 896 (998) | 1 |
|  | Wizard, good | 25, tier 4 | wins | 6:37 | 1804 (885) | 4 |
|  | Fighter, normal | 25, tier 4 | wins | 3:25 | 1226 (1214) | 2 |
|  | Rogue, new | 25, tier 4 | wins | 3:02 | 3293 (975) | 1 |
|  | Fighter, good | 20, tier 3 | wins | 5:31 | 1860 (642) | 6 |
|  | Fighter, good | 18, tier 3 | wins | 5:33 | 2435 (599) | 7 |

Wizards take longer because the automatic player uses only part of their spells. Where to turn the screws: `power` in `data/bosses.json` for every
blow, `health` in `data/enemies.csv`.
