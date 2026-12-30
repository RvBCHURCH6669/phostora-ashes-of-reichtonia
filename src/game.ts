import { Graphics } from 'pixi.js';
import { Input, type Action, type Intent } from './core/input';
import { Loop, TICK } from './core/loop';
import { SAVE_VERSION, Saves, type SaveData, type Slot } from './core/save';
import { onSettings, settings, type Point } from './core/settings';
import { t } from './core/strings';
import { showError } from './core/errors';
import { PPM, SQUASH, Stage, toPicture } from './render/stage';
import { debug, DebugMenu } from './ui/debug';
import { h, toast } from './ui/dom';
import { icon } from './ui/icons';
import { Menus } from './ui/menus';
import { TouchControls } from './ui/touch';
import { GameMap, mapData } from './world/map';

/** Holds everything together: the title, the menus and the place the player is in. */
export class Game {
  readonly saves = new Saves(localStorage);
  readonly input = new Input();
  readonly stage = new Stage();
  readonly root = document.getElementById('ui')!;
  mode: 'title' | 'playing' | 'paused' = 'title';

  private readonly touch: TouchControls;
  private readonly menus: Menus;
  private readonly debugMenu: DebugMenu;
  private readonly loop: Loop;
  private readonly corner: HTMLElement;
  private readonly fps = h('div', { class: 'fps' });

  private map: GameMap | null = null;
  private readonly hero = { x: 0, y: 0, px: 0, py: 0, aim: { x: 0, y: 1 } as Point };
  private square = new Graphics();
  private level = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.touch = new TouchControls(this.input);
    this.corner = h('div', { class: 'corner' }, h('button', { class: 'btn icon-btn', 'aria-label': t('pause.title'), onclick: () => this.pause() }, icon('menu')));
    this.root.append(this.touch.el, this.corner, this.fps, h('div', { class: 'rotate' }, t('rotate')));
    this.menus = new Menus({
      root: this.root,
      saves: this.saves,
      newGame: () => this.enter('proving_ground'),
      load: (d) => this.load(d),
      save: (slot) => this.save(slot),
      resume: () => this.resume(),
      quit: () => this.toTitle(),
      toggleDebug: () => this.debugMenu.toggle(),
      editTouch: (done) => this.touch.edit(done),
    });
    this.debugMenu = new DebugMenu(this.root, {
      spawn: () => this.say(t('debug.later')),
      spawnList: () => [],
      clearEnemies: () => undefined,
      heal: () => undefined,
      givePotions: () => undefined,
      setLevel: (n) => (this.level = n),
      level: () => this.level,
      places: () => [{ id: 'proving_ground', name: t('area.proving_ground'), ready: true }],
      goTo: (id) => this.enter(id),
      say: (text) => this.say(text),
    });
    this.loop = new Loop(() => this.tick(), (a) => this.draw(a), showError);
  }

  async start(): Promise<void> {
    await this.stage.init(this.canvas);
    this.input.attach(this.canvas);
    this.input.onPress((a) => this.onPress(a));
    onSettings((s) => {
      const css = document.documentElement.style;
      css.setProperty('--hud', String(s.hudScale));
      css.setProperty('--text', String(s.textScale));
      css.setProperty('--btn', String(s.buttonSize));
      this.stage.resize();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing') this.pause();
    });
    this.toTitle();
    this.loop.start();
  }

  say(text: string): void {
    toast(this.root, text);
  }

  private setMode(mode: Game['mode']): void {
    this.mode = mode;
    this.input.release();
    this.input.enabled = mode === 'playing';
    this.touch.setActive(mode === 'playing');
    this.corner.style.display = mode === 'playing' ? '' : 'none';
  }

  private toTitle(): void {
    this.setMode('title');
    this.menus.title();
  }

  private onPress(a: Action): void {
    if (a === 'debug') this.debugMenu.toggle();
    if (a !== 'pause') return;
    if (this.mode === 'playing') this.pause();
    else if (!this.menus.back() && this.mode === 'paused') this.resume();
  }

  private pause(): void {
    this.setMode('paused');
    this.menus.pause();
  }

  private resume(): void {
    this.menus.closeAll();
    this.setMode('playing');
  }

  private enter(id: string, at?: Point): void {
    this.stage.clear();
    this.map = new GameMap(mapData(id));
    const colours = { void: 0, floor: 0x3a3358, brick: 0x4a2a3e, wall: 0x1b1328, lava: 0xc83a1a };
    const tiles = new Graphics();
    for (let y = 0; y < this.map.h; y++) {
      for (let x = 0; x < this.map.w; x++) {
        const c = this.map.cell(x, y);
        if (c !== 'void') tiles.rect(x * PPM, y * PPM * SQUASH, PPM - 1, PPM * SQUASH - 1).fill(colours[c]);
      }
    }
    this.stage.ground.addChild(tiles);
    this.square = new Graphics();
    this.stage.sorted.addChild(this.square);
    const p = at ?? this.map.data.start;
    Object.assign(this.hero, { x: p.x, y: p.y, px: p.x, py: p.y });
    this.menus.closeAll();
    this.setMode('playing');
  }

  private save(slot: Slot): string | null {
    if (!this.map) return t('save.failed');
    const data: SaveData = {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      title: { name: 'Hero', place: t(`area.${this.map.data.id}`), level: this.level },
      area: this.map.data.id,
      checkpoint: 'start',
      seed: 1,
      player: { x: this.hero.x, y: this.hero.y, level: this.level },
      flags: {},
    };
    try {
      this.saves.write(slot, data);
      return null;
    } catch {
      return t('save.failed');
    }
  }

  private load(d: SaveData): void {
    this.level = d.title.level;
    this.enter(d.area, { x: Number(d.player.x), y: Number(d.player.y) });
  }

  private tick(): void {
    if (this.mode !== 'playing' || !this.map) return;
    const go: Intent = this.input.sample();
    this.hero.px = this.hero.x;
    this.hero.py = this.hero.y;
    this.hero.x += go.move.x * 5 * TICK;
    this.hero.y += (go.move.y / SQUASH) * 5 * TICK;
    if (go.aim) this.hero.aim = go.aim;
    this.map.collide(this.hero, 0.35);
  }

  private draw(alpha: number): void {
    const x = this.hero.px + (this.hero.x - this.hero.px) * alpha;
    const y = this.hero.py + (this.hero.y - this.hero.py) * alpha;
    const p = toPicture(x, y);
    this.stage.cam.x = p.x;
    this.stage.cam.y = p.y;
    this.input.aimOrigin = this.stage.toPage(x, y, 0.8);
    if (this.map && !this.square.destroyed) {
      const a = Math.atan2(this.hero.aim.y, this.hero.aim.x);
      this.square.clear().rect(p.x - 8, p.y - 22, 16, 24).fill(0x4fe0c8);
      this.square.moveTo(p.x, p.y - 10).lineTo(p.x + Math.cos(a) * 22, p.y - 10 + Math.sin(a) * 22).stroke({ width: 2, color: 0xffffff });
    }
    this.fps.textContent = debug.fps ? `${Math.round(this.loop.fps)} fps  ${settings.quality}  x${this.stage.scale}` : '';
    this.stage.render();
  }
}
