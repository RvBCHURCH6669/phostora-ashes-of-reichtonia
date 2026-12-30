# Phostora: Ashes of Reichtonia

A 2D top-down action RPG for the browser, made for phones first. Designed by Nick, built with Claude.

**Play:** https://rvbchurch6669.github.io/phostora-ashes-of-reichtonia/

## Controls
| | Phone | PC |
|---|---|---|
| Move | left thumb | W A S D |
| Aim and attack | right thumb | mouse, left click |
| Abilities | star and ring buttons | 1 and 2 (or Q and E) |
| Dodge roll | runner button | Space |
| Health potion | flask button | R |
| Pause | menu button | Esc |
| Debug menu | hold the title for a second | ` or F1 |

## Changing numbers and text
Everything lives in the [data](data) folder. See [data/README.md](data/README.md).

## For developers
`npm ci`, then `npm run dev`, `npm test`, `npm run build`. Browser tests are in `tests/browser`: start the
game with `npm run dev`, then run for example `node tests/browser/foundation.mjs phone`.
Vite cannot build inside a folder whose path contains `#`, so clone to a plain path.
