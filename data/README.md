# The data folder

Change numbers and words here. No code needed. Push to GitHub and the game updates itself.
CSV files open in any spreadsheet program. Keep the first row (the column names) and the `id` column as they are.

| File | What is in it |
|---|---|
| `strings.json` | Every word in the menus and buttons. |
| `maps/` | One file per place. Each letter in `rows` is one square metre: `.` stone floor, `b` brick floor, `#` wall, `~` lava, space is nothing. `objects` lists what stands there (x is across, y is down, in metres). |
