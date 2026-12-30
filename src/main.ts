import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import './ui/style.css';
import { catchErrors, showError } from './core/errors';
import { installFrames } from './ui/frames';
import { Game } from './game';

catchErrors();
installFrames();
const game = new Game(document.getElementById('game') as HTMLCanvasElement);
game.start().catch(showError);
// The debug menu's tests and my own browser tests look at the running game through this.
(window as unknown as { game: Game }).game = game;
