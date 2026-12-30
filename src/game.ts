import { glowOf, pack } from './art/atlas';
import type { Bytes } from './art/atlas';
import { makeEffects, type EffectArt } from './art/effects';
import { FIGURES, makeFigure, personDef, type Figure } from './art/figures';
import { bake } from './art/bake';
import { HERO_LOOK, person, WEAPON_IDS, weaponPicture, type PersonLook } from './art/people';
import { personPose } from './art/skeleton';
import { World } from './combat/world';
import { weapon } from './combat/stats';
import { barks, enemies } from './core/data';
import { showError } from './core/errors';
import { Input, type Action } from './core/input';
import { Loop } from './core/loop';
import { SAVE_VERSION, Saves, type SaveData, type Slot } from './core/save';
import { onSettings, settings } from './core/settings';
import { t } from './core/strings';
import { Hero } from './entities/hero';
import { Scenery } from './render/scenery';
import { Stage } from './render/stage';
import { TitleScene } from './render/title';
import { View, type WeaponArt } from './render/view';
import { Director } from './story/director';
import { debug, DebugMenu } from './ui/debug';
import { button, h, toast } from './ui/dom';
import { Hud, pictureCanvas } from './ui/hud';
import { icon } from './ui/icons';
import { Menus } from './ui/menus';
import { TouchControls } from './ui/touch';
import { GameMap } from './world/map';
import { mapData } from './world/maps';

type Mode = 'title' | 'loading' | 'playing' | 'paused' | 'fallen';

/** The three practice heroes, until the character creator arrives. */
const LOOKS: Record<string, PersonLook> = {
  fighter: HERO_LOOK,
  ranger: { ...HERO_LOOK, body: 'f', hair: 0xc25a2e, hairStyle: 'long', cloak: 0x1fb58a, cloth: 0x4a4a38, armour: 0x6d4a34, metal: false, weight: 'light' },
  wizard: { ...HERO_LOOK, skin: 0xb57a55, hair: 0x2a2036, beard: true, cloth: 0x2c4f8f, trim: 0xf0c45c, cloak: 0x28c4d8, metal: false, weight: 'robe' },
};

/** Places that can be visited from the title screen and the debug menu. */
const PLACES = [
  { id: 'proving_ground', area: 'proving_ground', wave: 0 },
  { id: 'gravemaw', area: 'proving_ground', wave: 3 },
  { id: 'old_road', area: 'old_road', wave: 0 },
];

/** Holds everything together: the title, the menus and the place the player is in. */
export class Game {
  readonly saves = new Saves(localStorage);
  readonly input = new Input();
  readonly stage = new Stage();
  readonly root = document.getElementById('ui')!;
  mode: Mode = 'title';
  world: World | null = null;
  director: Director | null = null;

  private readonly touch: TouchControls;
  private readonly menus: Menus;
  private readonly debugMenu: DebugMenu;
  private readonly loop: Loop;
  private readonly hud: Hud;
  private readonly corner: HTMLElement;
  private readonly fps = h('div', { class: 'fps' });
  private view: View | null = null;
  private titleScene: TitleScene | null = null;
  private effects!: EffectArt;
  private weaponArt: Record<string, WeaponArt> = {};
  private readonly figures: Record<string, Figure> = {};
  private checkpoint: SaveData | null = null;
  private fallenIn = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.touch = new TouchControls(this.input);
    this.hud = new Hud(this.input, this.touch);
    this.corner = h('div', { class: 'corner' }, h('button', { class: 'btn icon-btn', 'aria-label': t('pause.title'), onclick: () => this.pause() }, icon('menu')));
    this.root.append(this.hud.el, this.touch.el, this.corner, this.fps, h('div', { class: 'rotate' }, t('rotate')));
    this.menus = new Menus({
      root: this.root,
      saves: this.saves,
      newGame: () => this.chooseWeapon('proving_ground'),
      places: () => PLACES.map((p) => ({ name: t(`area.${p.id}`), go: () => this.chooseWeapon(p.id) })),
      load: (d) => this.go(d),
      save: (slot) => this.save(slot),
      resume: () => this.resume(),
      quit: () => this.toTitle(),
      toggleDebug: () => this.debugMenu.toggle(),
      editTouch: (done) => this.touch.edit(done),
    });
    this.debugMenu = new DebugMenu(this.root, {
      spawn: (id, n) => {
        for (let i = 0; i < n && this.world; i++) {
          const p = this.world.spotNear(this.world.hero, 4, 10, 0.5);
          this.world.spawn(id, p.x, p.y);
        }
      },
      spawnList: () => [...enemies.values()].map((e) => ({ id: e.id, name: e.name })),
      clearEnemies: () => this.world?.foes().forEach((a) => this.world!.kill(a)),
      heal: () => this.world?.hero.refill(),
      givePotions: (n) => this.world && (this.world.hero.potions += n),
      setLevel: (n) => this.world?.hero.setLevel(n),
      level: () => this.world?.hero.level ?? 1,
      places: () => PLACES.map((p) => ({ id: p.id, name: t(`area.${p.id}`), ready: true })),
      goTo: (id) => this.go(this.fresh(this.world?.hero.job.id ?? 'fighter', id)),
      say: (text) => toast(this.root, text),
    });
    this.loop = new Loop(() => this.tick(), (a, dt) => this.draw(a, dt), showError);
  }

  async start(): Promise<void> {
    await this.stage.init(this.canvas);
    this.effects = makeEffects();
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

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.input.release();
    this.input.enabled = mode === 'playing';
    this.touch.setActive(mode === 'playing');
    this.corner.style.display = mode === 'playing' ? '' : 'none';
    this.hud.show(mode === 'playing' || mode === 'paused' || mode === 'fallen');
  }

  private toTitle(): void {
    this.world = this.view = null;
    this.stage.clear();
    this.titleScene = new TitleScene(this.stage, this.effects);
    this.setMode('title');
    this.menus.title();
  }

  /** A stand-in for the character creator: three ready-made heroes. */
  private chooseWeapon(place: string): void {
    const card = (job: string): HTMLElement => {
      const look = LOOKS[job]!;
      const el = h('button', { class: 'btn card', type: 'button', onclick: () => this.go(this.fresh(job, place)) });
      // The card needs one still picture, not a whole figure.
      const picture = bake(person(look, personPose('idle', 0, 0)), { w: 34, h: 40, ox: 17, oy: 36, ppm: 18.5 });
      el.append(pictureCanvas(picture), h('b', {}, weapon(HERO_WEAPON[job]!).name), h('small', {}, t(`trial.${job}`)));
      return el;
    };
    this.menus.custom(t('trial.title'), h('p', { style: 'margin:0;text-align:center;max-width:560px;color:var(--dim)' }, t('trial.note')), h('div', { class: 'cards' }, ...Object.keys(LOOKS).map(card)));
  }

  /** A brand new save at the start of a place. */
  private fresh(job: string, place: string): SaveData {
    const p = PLACES.find((x) => x.id === place) ?? PLACES[0]!;
    return { version: SAVE_VERSION, savedAt: Date.now(), title: { name: 'Hero', place: t(`area.${p.area}`), level: 1 }, area: p.area, checkpoint: String(p.wave), seed: Math.floor(Math.random() * 1e9), player: { job }, flags: {} };
  }

  private go(d: SaveData): void {
    this.enter(d).catch(showError);
  }

  /** Loads the pictures a place needs, builds it, and puts the hero there. */
  private async enter(d: SaveData): Promise<void> {
    this.menus.closeAll();
    this.setMode('loading');
    const fill = h('i', {});
    const cover = h('div', { class: 'loading' }, h('p', {}, t('loading.title')), h('div', { class: 'track' }, fill), h('p', { style: 'color:var(--gold)' }, `“${t('loading.line')}”`));
    this.root.append(cover);
    try {
      const job = String(d.player.job ?? 'fighter');
      const look = LOOKS[job] ?? HERO_LOOK;
      const jobs: [string, () => Promise<Figure>][] = Object.values(FIGURES).filter((f) => !this.figures[f.id]).map((f) => [f.id, () => makeFigure(f)]);
      jobs.push(['hero', () => makeFigure(personDef('hero', look))]);
      for (const [i, [id, make]] of jobs.entries()) {
        this.figures[id] = await make();
        fill.style.transform = `scaleX(${(i + 1) / jobs.length})`;
      }
      if (!Object.keys(this.weaponArt).length) this.weaponArt = makeWeapons();

      const map = new GameMap(mapData(d.area));
      const hero = Hero.make(job, d.title.name);
      const p = d.player;
      hero.setLevel(d.title.level);
      if (typeof p.hp === 'number') hero.hp = Math.min(hero.maxHp, Math.max(1, p.hp));
      if (typeof p.potions === 'number') hero.potions = p.potions;
      hero.put(typeof p.x === 'number' ? p.x : map.data.start.x, typeof p.y === 'number' ? p.y : map.data.start.y);
      hero.angle = -Math.PI / 2;
      this.titleScene = null;
      this.stage.clear();
      const scenery = new Scenery(this.stage, map, this.effects, this.figures, 3);
      this.world = new World(map, d.seed, hero);
      this.view = new View(this.stage, scenery, this.effects, this.figures, this.weaponArt);
      this.director = new Director(d.area, Number(d.checkpoint) || 0);
      this.director.onWave = (n) => this.reach(n);
      this.director.onDone = (text) => {
        this.reach(0);
        toast(this.root, text);
      };
      this.checkpoint = d;
      this.fallenIn = 0;
      // The ability buttons appear once there are abilities (Milestone 5).
      for (const id of ['ability1', 'ability2', 'interact', 'command']) this.touch.setShown(id, false);
      this.hud.portrait(look);
      this.hud.drawMapBase(map);
      this.setMode('playing');
      this.hud.banner(t(`area.${map.data.id}`), t(`area.${map.data.id}.line`), t('banner.checkpoint'));
    } finally {
      cover.remove();
    }
  }

  private snapshot(wave: number): SaveData {
    const hero = this.world!.hero;
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      title: { name: hero.name, place: t(`area.${this.world!.map.data.id}`), level: hero.level },
      area: this.world!.map.data.id,
      checkpoint: String(wave),
      seed: this.world!.rng.int(0, 1e9),
      player: { job: hero.job.id, x: hero.x, y: hero.y, hp: Math.round(hero.hp), potions: hero.potions },
      flags: {},
    };
  }

  /** A checkpoint: saves by itself and becomes the place to get up after a defeat. */
  private reach(wave: number): void {
    const save = this.snapshot(wave);
    // Waking up at a checkpoint should never mean waking up nearly dead.
    save.player.hp = Math.max(Number(save.player.hp), Math.round(this.world!.hero.maxHp * 0.75));
    this.checkpoint = save;
    try {
      this.saves.write('auto', save);
      this.hud.say(t('save.auto'));
    } catch {
      this.hud.say(t('save.failed'));
    }
  }

  private save(slot: Slot): string | null {
    if (!this.world) return t('save.failed');
    if (this.world.inCombat) return t('save.blocked');
    try {
      this.saves.write(slot, this.snapshot(this.director?.finished ? 0 : (this.director?.wave ?? 0)));
      return null;
    } catch {
      return t('save.failed');
    }
  }

  private onPress(a: Action): void {
    if (a === 'debug') this.debugMenu.toggle();
    if (a !== 'pause') return;
    if (this.mode === 'playing') this.pause();
    else if (!this.menus.back() && this.mode === 'paused') this.resume();
  }

  private pause(): void {
    if (this.mode !== 'playing') return;
    this.setMode('paused');
    this.menus.pause();
  }

  private resume(): void {
    this.menus.closeAll();
    this.setMode('playing');
  }

  private fall(): void {
    this.setMode('fallen');
    const hints = barks.death_hints!;
    this.menus.closeAll();
    this.menus.plain(
      'fallen',
      h('h2', {}, t('fallen.title')),
      h('p', { style: 'margin:0;text-align:center;max-width:460px' }, hints[Math.floor(Math.random() * hints.length)]!),
      h('div', { class: 'row' }, button(t('fallen.again'), () => this.go(this.checkpoint!), 'crimson'), button(t('fallen.title.quit'), () => this.toTitle(), 'blood')),
    );
  }

  private tick(): void {
    const w = this.world;
    if (!w || (this.mode !== 'playing' && this.mode !== 'fallen')) return;
    w.god = debug.god;
    w.tick(this.input.sample(), this.input.device === 'touch');
    if (this.mode === 'playing') this.director?.tick(w);
    for (const e of w.events) {
      this.view?.react(e);
      if (e.type === 'note') this.hud.say(t(e.key));
    }
    w.events.length = 0;
    if (!w.hero.alive && this.mode === 'playing') {
      this.fallenIn += 1 / 60;
      if (this.fallenIn > 1.5) this.fall();
    }
  }

  private draw(alpha: number, dt: number): void {
    if (this.world && this.view) {
      const still = this.mode === 'paused';
      this.view.draw(this.world, still ? 1 : alpha, still ? 0 : dt);
      const hero = this.world.hero;
      this.input.aimOrigin = this.stage.toPage(hero.px + (hero.x - hero.px) * alpha, hero.py + (hero.y - hero.py) * alpha, 0.75);
      this.hud.update(this.world, this.director?.goal ?? '', dt);
    } else this.titleScene?.draw(dt);
    this.fps.textContent = debug.fps ? `${Math.round(this.loop.fps)} fps  ${settings.quality}  x${this.stage.scale}  ${this.world?.actors.length ?? 0} alive` : '';
    this.stage.render();
  }
}

const HERO_WEAPON: Record<string, string> = { fighter: 'sword', ranger: 'bow', wizard: 'staff' };

/** Packs the weapon pictures and remembers where the hand holds each one. */
function makeWeapons(): Record<string, WeaponArt> {
  const pics = WEAPON_IDS.map((id) => weaponPicture(id, 17));
  const list: Bytes[] = [];
  const at: { body: number; glow: number | null }[] = [];
  for (const p of pics) {
    const glow = glowOf(p);
    at.push({ body: list.push(p) - 1, glow: glow ? list.push(glow) - 1 : null });
  }
  const textures = pack(list);
  return Object.fromEntries(
    WEAPON_IDS.map((id, i) => {
      const g = at[i]!.glow;
      return [id, { picture: textures[at[i]!.body]!, glow: g === null ? null : textures[g]!, ax: pics[i]!.ox / pics[i]!.w, ay: pics[i]!.oy / pics[i]!.h }];
    }),
  );
}
