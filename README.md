# Ashes of Reichtonia

A 2D top-down action RPG for the browser, set in the world of Phostora. Designed by Nick, built with Claude.
Best on a laptop or desktop with a controller. It also runs on phones and tablets.

**Play:** https://rvbchurch6669.github.io/phostora-ashes-of-reichtonia/

## Controls
Every attack is one press. Nothing attacks by itself.

| | Phone | PC | Controller (Xbox names) |
|---|---|---|---|
| Move | left thumb | W A S D | left stick |
| Aim | drag on the right | mouse | right stick |
| Attack 1, light | big sword button | 1 or left click | RB |
| Attack 2, heavy | hammer button | 2 or right click | RT |
| Attacks 3 and 4, abilities | two round buttons | 3 and 4 | LB and LT |
| Attack 5, special (from level 4) | star button | 5 | Y |
| Dodge roll | runner button | Space | B |
| Block with a shield | by itself, three of four blows from the front; the shield button helps | the same; Shift helps | the same |
| Keep an enemy in sight | target button | Tab | right stick click |
| Health potion | flask button | R | X |
| Talk, open doors, gather, craft | hand button | E | A |
| Character, bag, talents, quests, map | buttons at the top right | C, I, T, J, M | D-pad down: bag, up: talents, Back: map |
| Companions: next command, give it | two small buttons | Z, X | D-pad left, right |
| Zoom the minimap | + and - | mouse wheel over it | left stick click |
| Menu | menu button | Esc | Start |
| Admin menu (jump anywhere) | small lantern in the corner of the title or the pause menu, then the password from `src/admin/password.ts` | the same | the same |
| Debug menu (only with `?debug` or in an admin session) | hold the title for a second | ` or F1 | |

Every key and controller button can be changed under Options, Controls.

## Changing numbers and text
Everything lives in the [data](data) folder. See [data/README.md](data/README.md).

## For developers
`npm ci`, then `npm run dev`, `npm test`, `npm run build`. Browser tests are in `tests/browser`: start the
game with `npm run dev`, then run for example `node tests/browser/foundation.mjs phone`.
Vite cannot build inside a folder whose path contains `#`, so clone to a plain path.
