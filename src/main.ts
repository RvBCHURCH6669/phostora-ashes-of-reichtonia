import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-ext-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-ext-700.css';
import '@fontsource/cinzel/latin-500.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/cinzel/latin-ext-700.css';
import './ui/style.css';
import { cannotStart, catchErrors } from './core/errors';
import { installFrames } from './ui/frames';
import { Game } from './game';
import { gear, talents } from './core/data';
import { bagRules } from './core/items';
import { changeSettings } from './core/settings';
import * as sorting from './core/sorting';
import { plainCharacter } from './core/character';
import { charts } from './ui/chart';
import { atlas } from './ui/mapscreen';

catchErrors();
installFrames();
const game = new Game(document.getElementById('game') as HTMLCanvasElement);
const boot = document.getElementById('boot');
void game.start().catch(cannotStart).finally(() => {
  boot?.classList.add('off');
  setTimeout(() => boot?.remove(), 700);
});
// The debug menu's tests and my own browser tests look at the running game through this.
Object.assign(window, { charts, atlas, plain: plainCharacter, game, gear, changeSettings, sorting: { ...sorting, rules: bagRules }, talents });
