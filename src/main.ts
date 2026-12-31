import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import './ui/style.css';
import { catchErrors, showError } from './core/errors';
import { installFrames } from './ui/frames';
import { Game } from './game';
import { gear } from './core/data';
import { bagRules } from './core/items';
import { changeSettings } from './core/settings';
import * as sorting from './core/sorting';
import { TALENTS } from './entities/talents';
import { plainCharacter } from './core/character';
import { charts } from './ui/chart';
import { atlas } from './ui/mapscreen';

catchErrors();
installFrames();
const game = new Game(document.getElementById('game') as HTMLCanvasElement);
game.start().catch(showError);
// The debug menu's tests and my own browser tests look at the running game through this.
Object.assign(window, { charts, atlas, plain: plainCharacter, game, gear, changeSettings, sorting: { ...sorting, rules: bagRules }, talents: [...TALENTS.values()].reduce((n, t) => n + t.ranks, 0) });
