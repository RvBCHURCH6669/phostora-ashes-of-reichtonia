# The data folder

Change numbers and words here. No code needed. Push to GitHub and the game updates itself.
CSV files open in any spreadsheet program. Keep the first row (the column names) and the `id` column as they are.

| File | What is in it |
|---|---|
| `abilities.json` | Every number behind the 18 class abilities, the bloodlines, the gifts of each people and the status effects. |
| `spells.csv` | The spells. `book` is 1 if wizards can learn it. `power` is the damage as a share of what the hero hits for. |
| `audio.json` | Which music plays where: `calm` while it is quiet, `fight` when demons come. `then` names the next piece. `files` are looked for in the `music` folder and the first one that is there is played. `volume` goes from 0 to 1, `fade` is in seconds. |
| `strings.json` | Every word in the menus and buttons. |
| `maps/` | One file per place. Each letter in `rows` is one square metre: `.` stone floor, `b` brick floor, `#` wall, `~` lava, space is nothing. In the story also `s` straw, `c` carpet, `B` bars, `G` a gate, `p` paving, `o` cobbles, `q` planks, `f` fence, `S` sea, `H` houses. `objects` lists what stands there (x is across, y is down, in metres). |
| `dialogue/` | Everything people say, one file per chapter. `who` is somebody from `cast.json`, `you`, or empty for the storyteller. `{name}` becomes the hero's first name. `if` decides whether a line is said (`people=dwarf`, `body=f`, `saved`, `!saved`). `choices` are up to four answers: `need` asks for a score (`str 13`), `set` adds to the hidden numbers, `then` is the reply. |
| `cast.json` | Everybody in the story: name, people, face, hair and clothes. `like` starts from somebody else and changes only what is written. |
| `tuning.json` | The main rules: running speed, dodge, block, potions, difficulty. |
| `classes.csv` | Health, armour, recommended scores, first weapon and the two abilities of each class. |
| `class_choices.json` | Fighting styles, ranger animals and sorcerer bloodlines. |
| `races.csv` | The eight races and four homelands: score bonuses, health and speed in percent, size, sign and texts. |
| `looks.json` | Skin, hair, eye and paint colours, the features and marks of each people, and how each one looks at first. |
| `names.json` | The names behind the Random button. |
| `items.csv` | Weapons: damage, speed, reach. `cooldown` is the seconds between attacks. `blast` is how wide a fireball bursts, in metres (0 for none). `family` is sword, bow or staff and decides which found gear fits; `shield` is 1 if you can block with it. |
| `gear.csv` | Everything that can drop and be worn. `slot` is weapon, armour, ring or trinket. `fits` is `any`, `sword`, `bow` or `staff`. The number columns are bonuses: health, mana and stamina in points, the rest in percent. `line` is the short text shown in the bag. |
| `loot.json` | What each demon leaves behind. A number under 1 is a chance (0.1 is one in ten). `gearOdds` says how often a piece is uncommon, rare or epic. `always` is a promised piece. |
| `levels.csv` | How much experience each level needs in total. |
| `sky.json` | Day and night outdoors: how many real minutes a day lasts, and the light at each time (0 is midnight, 0.5 is noon). |
| `enemies.csv` | Demons: health, damage, speed. `windup` is the warning time before a blow, in seconds. |
| `bosses.json` | Boss phases and attacks. `warning` is how long the red mark shows. `below` 0.66 means "under 66% health". `guard` is a helper pack that shields the boss until it is dead. `fury` turns the light red. `stunBonus` 0.5 means half as much damage again while stunned. `lines` is what the boss says. |
| `encounters.json` | Which demons come in which wave, and where. |
| `barks.json` | Short shouts over a demon's head, and the hints after a defeat. |
| `art.json` | Swap a code-drawn figure for your own picture file. Empty for now. |
