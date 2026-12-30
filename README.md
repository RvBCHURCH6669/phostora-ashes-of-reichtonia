# Phostora: Ashes of Reichtonia

A 2D top-down action RPG for the browser, made for phones first. Designed by Nick, built with Claude.

**Play:** https://rvbchurch6669.github.io/phostora-ashes-of-reichtonia/

## Controls
| | Phone | PC | Controller (Xbox names) |
|---|---|---|---|
| Move | left thumb | W A S D | left stick |
| Aim and attack | right thumb | mouse, left click | right stick |
| Abilities | two big buttons | 1 and 2 (or Q and E) | RT and LT |
| Dodge roll | runner button | Space | X |
| Block | shield button | right click or Shift | B |
| Health potion | flask button | R | Y |
| Talk and open | hand button | F | A |
| Character menu | person button | C | Back |
| Bag | bag button | Tab or I | right stick click |
| Companion command: next, give | two small buttons | Z, X | RB, LB |
| Zoom the map | | M | left stick click |
| Pause | menu button | Esc | Start |
| Debug menu | hold the title for a second | ` or F1 | |

Every key and controller button can be changed in Settings.

## Changing numbers and text
Everything lives in the [data](data) folder. See [data/README.md](data/README.md).

## For developers
`npm ci`, then `npm run dev`, `npm test`, `npm run build`. Browser tests are in `tests/browser`: start the
game with `npm run dev`, then run for example `node tests/browser/foundation.mjs phone`.
Vite cannot build inside a folder whose path contains `#`, so clone to a plain path.
