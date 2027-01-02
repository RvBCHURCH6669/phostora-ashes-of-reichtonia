# The data folder

Change numbers and words here. No code needed. Push to GitHub and the game updates itself.
CSV files open in any spreadsheet program. Keep the first row (the column names) and the `id` column as they are.

| File | What is in it |
|---|---|
| `abilities.json` | Every number behind the 18 class abilities, the bloodlines, the gifts of each people and the status effects. |
| `spells.csv` | The spells. `book` is 1 if wizards can learn it. `power` is the damage as a share of what the hero hits for. |
| `audio.json` | Which music plays where: `calm` while it is quiet, `fight` when demons come. `then` names the next piece. `files` are looked for in the `music` folder and the first one that is there is played. `volume` goes from 0 to 1, `fade` is in seconds. `peak` is the second of the last great swell, where the title lands after the ship scene. `duck` is how far the music steps back while people talk. The whole list is in `docs/music.md`. |
| `strings.json` | Every word in the menus and buttons. |
| `houses.json` | Houses one can go into: which kinds open, the three plans, what stands in them in each country, who hides there, what is in the cupboards. |
| `gather.json` | What can be gathered: how much it gives, how long it takes, when it grows again, and how many of each there are in every region. |
| `recipes.json` | What can be made, where, out of what, and how long a meal helps. |
| `moods.json` | Light and colour of every place. |
| `tips.json`, `credits.json` | The lines under the lantern while something loads, and the credits. |
| `maps/` | One file per place. Each letter in `rows` is one square metre: `.` stone floor, `b` brick floor, `#` wall, `~` lava, space is nothing. In the story also `s` straw, `c` carpet, `B` bars, `G` a gate, `p` paving, `o` cobbles, `q` planks, `f` fence, `S` sea, `H` houses, `d` sand, `n` snow, `y` field, `k` rock, `a` a ravine. `objects` lists what stands there (x is across, y is down, in metres). `peaceful` is `true` where nobody fights: weapons stay sheathed until a demon comes. |
| `dialogue/` | Everything people say, one file per chapter. `who` is somebody from `cast.json`, `you`, or empty for the storyteller. `{name}` becomes the hero's first name. `if` decides whether a line is said (`people=dwarf`, `body=f`, `saved`, `!saved`). `choices` are up to four answers: `need` asks for a score (`str 13`), `set` adds to the hidden numbers, `then` is the reply. `mood` is the face somebody makes: calm, sad, tears, angry, afraid, warm, grim. `who` can also be `somebody`, any stranger in the crowd. |
| `rewards.json` | The six offers: flag, motto, companion with numbers, gear and gift of each people. `playable` says whose path is built. |
| `story.json` | Every number of the story: `peoples` says who stands at which door in Athanor, `march` holds the villages, the hunt and the bridge, `pass` holds the road, the waves and how strong the column is, `wall` holds the fight on top of the old wall. Besides that: how many seconds after the crash the guard arrives (`guardArrives`), how many demons, soldiers and civilians each graphics quality allows, when the gate falls, the waves, how long the films last, and the crowd on the main menu. |
| `demons.json` | What the Burning Legion, the Winged Fiend, the Infernal Hexer and the Pit Brute can do: reach, warning times and pauses, in metres and seconds. |
| `companions.json` | What the character menu shows about companions, and under `fight` how strong they are and what they shout. |
| `crowds.json` | The people of a town: how many for each graphics quality, who they are, the streets they walk, the places where they stand and talk, and what they say. `acts` says who works where. |
| `cast.json` | Everybody in the story: name, people, face, hair and clothes. `like` starts from somebody else and changes only what is written. In `dress`, `bandage` is a bandage, and `horse` makes a centaur with a coat of that colour. |
| `tuning.json` | The main rules: running speed, dodge, block, potions, how fast a weapon is put away and drawn (`sheathe`), difficulty, the lost rings of Midstad (`fallen`), **the Demon Lord** (`demonLord`: health, damage, time, phases), the size of the armies (`armies`), and the levels of the cap. |
| `classes.csv` | Health, armour, recommended scores, first weapon and the two abilities of each class. |
| `class_choices.json` | Fighting styles, ranger animals and sorcerer bloodlines. |
| `races.csv` | The eight races and four homelands: score bonuses, health and speed in percent, size, sign and texts. |
| `looks.json` | Skin, hair, eye and paint colours, the features and marks of each people, and how each one looks at first. |
| `names.json` | The names behind the Random button. |
| `items.csv` | Weapons: damage, speed, reach. `cooldown` is the seconds between attacks. `blast` is how wide a fireball bursts, in metres (0 for none). `family` is sword, bow or staff and decides which found gear fits; `shield` is 1 if you can block with it. |
| `gear.csv` | Everything that can drop and be worn. `slot` is weapon, offhand, head, chest, hands, legs, boots, cloak, ring or trinket. `fits` is `any`, `sword`, `bow` or `staff`. The number columns are bonuses: health, mana and stamina in points, the rest in percent. `line` is the short text shown in the bag. |
| `loot.json` | What each demon leaves behind. A number under 1 is a chance (0.1 is one in ten). `gearOdds` says how often a piece is uncommon, rare or epic. `always` is a promised piece. `crowd` is for the many demons at the docks. |
| `levels.csv` | How much experience each level needs in total. |
| `sky.json` | Day and night outdoors: how many real minutes a day lasts, and the light at each time (0 is midnight, 0.5 is noon). |
| `enemies.csv` | Demons: health, damage, speed. `windup` is the warning time before a blow, in seconds. `pierce` is the share of your armour that it ignores (0.6 is 60%). `leap` is how far it can pounce, in metres. |
| `outlaws.csv` | The people and the beasts of the open world. Same columns as `enemies.csv`. |
| `outlaws.json` | How they fight. `levels`: how much stronger they are with each level. `lead`: how well they aim ahead of somebody who moves (0 to 1). `rush`: how much faster they run from far away. |
| `open.json` | The open world: how the maps hang together, the level of each country, camps, packs, chests, shops and their prices (`market`), and the demon rifts (`rift`: how often, how long, which waves). |
| `armoury.csv` | The plain things all other gear is made from. A tier, a level and a small difference are added by the game. |
| `bag.json` | Slots of the bag, how strong and how dear each tier is (`tiers`, `gear`), what each class may wear, and every filter and sort. |
| `goods.csv` | Potions, food, scrolls, herbs, letters and everything else that comes in stacks. |
| `villages.json` | Every village: where it is, who lives there, which houses it has. See `docs/villages.md`. |
| `people.json` | How many of a hundred people in a region belong to which people, how they look, what they do all day, and what they say. |
| `quests.json` | The small tasks of the open world, with their words and rewards. |
| `wildlife.json` | The harmless animals: how many, where, and how close you may come. |
| `atlas.json`, `worldland.json` | The great map in the council chamber: places, stories, routes, and the land itself. |
| `films.json` | The great films: how long Skip has to be held (`hold`), and how many people, demons, houses, trees and fires there are in each, for Low (`low`), phones (`phone`), Medium and High. Fewer is faster. |
| `admin.json` | The admin menu: the whole story as one line of checkpoints, each with what is new there (flags, night, hour, level, gear). |
| `bosses.json` | Boss phases and attacks. `at` is where the fight is, for the admin menu. `power` multiplies every blow, `reward` is what a world boss leaves behind. `kind` is which attack of `src/entities/titans.ts` a row uses. (The phases of the Demon Lord are in `tuning.json`.) `warning` is how long the red mark shows. `below` 0.66 means "under 66% health". `guard` is a helper pack that shields the boss until it is dead. `fury` turns the light red. `stunBonus` 0.5 means half as much damage again while stunned. `lines` is what the boss says. |
| `encounters.json` | Which demons come in which wave, and where. |
| `barks.json` | Short shouts over a demon's head, and the hints after a defeat. |
| `midstad.json` | The whole city: rings, their parts with names, walls, gates, stairs, the river, and how much is broken after each night (`nights`). Numbers are metres from the palace and degrees, 90 is south. |
| `siege.json` | The siege. `days`: where the traders and talkers stand. `shop`: prices. `deed`: what helping is worth. For each night: `watch` (defenders, when the horn sounds, how many are lost a minute), the waves, what is shouted, and the coins. `night35` holds the torch, lamps, oil and voices, `night50` the words and the posts. How hard the Demon Lord is stands in `tuning.json`. |
| `maps/athanor.json` | Written by `tools/maps/athanor.py`. `decor` is what is laid out on the ground: mosaics, pools, gardens. |
| `art.json` | Swap a code-drawn figure for your own picture file. Empty for now. |

- `talents.json`: the talent trees. For every talent: how often it can be bought (`ranks`), what each rank gives (`gives`), and its words. The note at the top explains the rest. Keep the numbers in the words as `{name}`: they are filled in by themselves.
- `attacks.json`: the five attacks, the specials of the nine classes and the lock-on.
