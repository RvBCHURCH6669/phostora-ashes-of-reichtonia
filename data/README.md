# The data folder

Change numbers and words here. No code needed. Push to GitHub and the game updates itself.
CSV files open in any spreadsheet program. Keep the first row (the column names) and the `id` column as they are.

| File | What is in it |
|---|---|
| `strings.json` | Every word in the menus and buttons. |
| `maps/` | One file per place. Each letter in `rows` is one square metre: `.` stone floor, `b` brick floor, `#` wall, `~` lava, space is nothing. `objects` lists what stands there (x is across, y is down, in metres). |
| `tuning.json` | The main rules: running speed, dodge, block, potions, difficulty. |
| `classes.csv` | Health, armour and starting scores of each class. |
| `items.csv` | Weapons: damage, speed, reach. `cooldown` is the seconds between attacks. |
| `enemies.csv` | Demons: health, damage, speed. `windup` is the warning time before a blow, in seconds. |
| `bosses.json` | Boss phases and attacks. `warning` is how long the red mark shows. `below` 0.66 means "under 66% health". |
| `encounters.json` | Which demons come in which wave, and where. |
| `barks.json` | Short shouts over a demon's head, and the hints after a defeat. |
| `art.json` | Swap a code-drawn figure for your own picture file. Empty for now. |
