# The village kit

Every village in the game is built from the same pieces. The model is **Kornau**, the village at the river on the march (chapter 6).
A village is one entry in `data/villages.json`. From that one entry the game builds two villages on the same ground:

- **in the war**: houses burn or have burnt, fences are broken, trees are black, carts lie in the street
- **in peace** (the open world): every house stands, windows glow at night, chimneys smoke, there are flowers, laundry, animals and people

## How an entry is read

| Part | What it is |
| --- | --- |
| `x`, `y`, `r` | the middle of the village on its map, and how far the woods keep away |
| `land` | whose pieces are used: `reichtonia` or `brandaria` |
| `houses` | `[kind, x, y, look, war]`. `x`, `y` is the left end of the front, counted from the middle of the village. `war`: 0 nothing, 1 burns, 2 has burnt |
| `yards` | `[kind, x, y, width, height]`: `garden`, `fold` (animals), `orchard`, `vines`, `hay`, `graves`, `market` |
| `lanes` | small roads between the houses, `paved` or not |
| `worn` | ground without grass: yards and squares |
| `fences` | `rail`, `stone` or `wattle`, through a list of corners |
| `props` | single things: `[kind, x, y, "peace" or "war" or nothing, more]` |

A list like this is all a new village needs. Put its name into `villages` of a map with a `grow` plan, and it is there.

## The buildings (Reichtonia: Roman stone, German timber)

| Kind | What it is |
| --- | --- |
| `farmhouse` | stone kitchen below, timber rooms above, dormer, chimney |
| `cottage` | one room under a steep roof, tiles or thatch |
| `homestead` | rich farm: white walls, porch on round arches, tower for doves |
| `bigbarn` | the great barn with a gate for hay carts |
| `stable` | open boxes, and a horse that looks out |
| `mill` | stands at the water. Put a `millwheel` at its right side |
| `chapel` | small temple front with four columns and a bell |
| `watchtower` | guard post with a flag |
| `bakehouse` | open front with the oven, awning |
| `forge` | open front with the fire |
| `shed` | tools and hens |

Brandaria uses its own: see `docs/buildings.md`.

## Things

Water: `parapet` (stone bridge), `handrail` (footbridge), `washing` (washing stones), `rowboat`, `beached`, reeds and wet stones grow by themselves.
Yards: `trough`, `beehive`, `coop`, `handcart`, `cart`, `hay`, `haystack`, `sheaves`, `woodpile`, `laundry_0`, `laundry_1`, `scarecrow`.
Square: `well`, `board` (notices), `bench`, `stall` to `stall_3`, `memorial`, `shrine`, `flag`, `streetlight`, `flowers_0` to `flowers_2`.
Roads: `milestone`, `waysign`, `waystone` (fast travel).

## Water, wind and light

- A river is a line in the map's `grow.rivers`. It gets bridges where a road crosses it (`stone` marks the stone ones) and `fords` where one can wade. Shallow water slows you down, deep water stops you.
- The water moves with the river and with the wind. It carries foam at the banks, sparks of the sun, stars at night, and the picture of the houses and trees beside it. In the war it carries the fire. With low graphics it lies still and only glitters.
- One wind blows over the whole map (`src/render/wind.ts`). It turns slowly and comes in gusts. Trees, corn, grass, reeds, smoke, leaves and sparks all follow it. With low graphics only some of the plants move.
- Lamps and windows light up by themselves when it gets dark. At night there are fireflies, bats, moths, crickets, frogs and an owl, by day butterflies and dragonflies. None of them can be hurt.

## Settlements of the open world (Round 7)

`palisade` is a fourth kind of fence. New things: `log_pile`, `saw_horse`, `mine_mouth`, `ore_cart`, `fish_rack`, `crab_pot`, `craft_bench`,
`craft_forge`, `craft_alchemy` and `cook_pot`. Somebody works at each saw horse, mine, rack and table by themselves, and the last four are
places where the player can make things. Nothing grows within two metres of a door.

