# The houses of Midstad

This page is the style guide **and** the plan the game builds from. The table is read when the city is made: change a number,
a colour or a share here and every street changes with it. (`src/world/guide.ts` reads it, `src/art/oldTown.ts` and
`src/art/midstad.ts` paint it.)

Rules for everything in Midstad:

- Medieval only. No brick terraces, no painted doors with a fan of glass, no large panes, no glass shop fronts.
- Windows are small and deep. The upper half is leaded glass, the lower half a wooden shutter.
- Materials are weathered: grey and brown stone, dark oak, lime wash and ochre, slate, stone tiles, clay pantiles, thatch, turf.
- Celtic work only as an accent: knotwork over a door, a symbol stone, a high cross, green and dark gold banners.
- Houses stand close, and no two neighbours have the same width, height or roof.

## Street houses

`Share` says how often a kind is chosen among the houses of its ring. Widths, depth and heights are in metres.

| Kind | Ring | Share | Width | Depth | Height | Walls | Roof | Real place | What it looks like |
|---|---|---|---|---|---|---|---|---|---|
| blackhouse | outer | 5 | 6 7 8 | 5 | 1.9 | #8a8894 | thatch, turf | Arnol, Isle of Lewis | Long and low, double walls of dry stone, round corners, thatch held down with ropes and stones |
| croft | outer | 5 | 4 5 | 5 | 1.7 1.9 | #c8bca8 #b8a890 #8c8a92 | thatch, turf, slate | Highland villages near Inverness | A small gabled cottage, half of them lime-washed, small deep windows |
| towerhouse | outer | 1 | 5 | 5 | 6.4 7.2 | #9a9294 #8a8a98 | slate | Braemar and Castle Fraser | A lord's tower of field stone with crow steps and hanging turrets |
| store | outer | 1 | 8 | 5 | 2.9 | #8c8a96 | slate, turf | Highland barns | Stone below, oak boards above, wide doors |
| land | old | 4 | 4 5 6 | 5 | 5.4 6.4 7.4 | #8c8688 #a08c70 #7e7a84 #94867a | slate #4e586c, slate #5a5a68 | Lawnmarket and Gladstone's Land, Edinburgh | A tall narrow tower of a house, crow-stepped, the upper floors faced with dark boards that lean out over the street, wooden booths below |
| forestair | old | 3 | 5 6 7 | 5 | 4.6 5.4 | #d8c08c #cfc4ac #c8a468 #b8b0a4 | pantile #a8583c, stone #7a6c5c | Culross and Stirling Old Town | Lime-washed in ochre and cream, a stone stair outside to the first floor, red pantiles or stone tiles |
| closehouse | old | 2 | 6 7 | 5 | 5.4 6.4 | #8a7e78 #9c8a74 | slate #465462, stone #6e6458 | Advocate's Close and the Grassmarket, Edinburgh | Two gables over a dark covered close, and a corbelled stair turret on the corner |
| arcade | inner | 3 | 5 6 7 | 5 | 4.6 5.2 | #a4a29c #98989a #b0a898 | slate #4e586c, stone #7a7468 | Rothe House, Kilkenny | Grey limestone over an arcade of round arches, windows in pairs under carved hoods, a plain steep gable with a stone finial |
| cagework | inner | 3 | 4 5 6 | 5 | 4.6 5.2 | #d8ccb0 #cbb98e #c8c0b0 | slate #5a5a68, stone #6e6458 | The cagework houses of medieval Dublin, Castle Street | Stone below, two floors of black oak and lime above, each leaning a little further out than the one beneath it |
| towncastle | inner | 1 | 5 6 | 5 | 5.4 6.2 | #9c9a94 #a89f90 | slate #465462 | Lynch's Castle, Galway | A merchant who trusts nobody: flat front, battlements, string courses, carved panels, small barred windows |
| slip | inner | 2 | 5 6 | 5 | 4.4 5 | #c9bd9f #b4a88e | stone #7a6c5c, slate #5c5464 | The Butter Slip, Kilkenny | A narrow arched passage runs right through the house; above it lime wash and a small oriel |

## Great buildings

| Kind | Ring | Walls | Roof | Real place |
|---|---|---|---|---|
| broch | outer | dry stone without a window | open | Mousa and Dun Carloway |
| barracks | outer, middle | field stone, a row of doors | slate | Ruthven Barracks, in older stone |
| granary | outer | field stone, a hoist under the roof | slate | Tithe barns of the Borders |
| smithy | outer | field stone, open to the street | turf or slate | Highland smithies |
| kirk | outer, middle | pale stone, a bell gable, a carved lintel | slate | St Ninian's Chapel and Culross Abbey |
| tenement | middle | as `land` | slate | The White Hart Inn, Grassmarket |
| tolbooth | middle | brown ashlar, a bell tower with turrets, an outside stair | slate | Canongate and Stirling Tolbooths |
| cathedral | inner | grey stone, pointed arches, a rose window | slate | Christ Church, Dublin, and St Canice's, Kilkenny |
| roundtower | inner | dressed stone, a door high above the ground | stone cone | Glendalough and St Canice's round tower |
| castle | palace | rubble on a rock, a keep, round towers, a great hall | slate and copper | Edinburgh Castle and Stirling's Great Hall |
| gatetower, bastion | walls | the stone of their own wall | slate or open | The town walls of Conwy and Caernarfon |
