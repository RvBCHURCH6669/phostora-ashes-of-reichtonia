import { glowOf, pack } from './art/atlas';
import type { Bytes } from './art/atlas';
import { makeEffects, type EffectArt } from './art/effects';
import { HOME_THINGS, LATE } from './art/defs';
import { FIGURES, makeFigure, type Figure } from './art/figures';
import { measure, portrait } from './art/hero';
import { bakeAhead, bakeMap } from './art/bakery';
import { studio } from './art/studio';
import { Score } from './audio/score';
import { Foley, type Ground, type Noise } from './audio/foley';
import { Music } from './audio/music';
import { Chime } from './audio/chime';
import { Clicks } from './audio/clicks';
import { Nature } from './audio/nature';
import { WEAPON_IDS, weaponPicture } from './art/people';
import { World } from './combat/world';
import { weapon } from './combat/stats';
import { copyCharacter, dressed, plainCharacter, readCharacter, weaponOf, type Character } from './core/character';
import { barks, bosses, enemies, gear, spells, tuning, type GearSlot } from './core/data';
import { coin, gearPicture, goodPicture, scrollPicture, vial } from './art/loot';
import { bagRules, goods } from './core/items';
import { recoverWith, restart, showError, startAgain, wantsAgain } from './core/errors';
import { Pad } from './core/gamepad';
import { Input, type Action } from './core/input';
import { Journal, type Explored } from './core/journal';
import { Later } from './core/later';
import { Loop } from './core/loop';
import { Passage } from './core/passage';
import { SAVE_VERSION, Saves, type SaveData, type Slot } from './core/save';
import { handheld, changeSettings, frameCap, onSettings, settings } from './core/settings';
import { SIDES } from './core/sides';
import { midstad } from './core/midstadData';
import { story } from './core/storyData';
import { t } from './core/strings';
import { Hero } from './entities/hero';
import { momentsOf } from './entities/talents';
import type { Film } from './film/film';
import { Projector, type FilmId } from './film/projector';
import { Scenery } from './render/scenery';
import { Stage } from './render/stage';
import { TitleScene } from './render/title';
import { wind } from './render/wind';
import { View, type LootArt, type WeaponArt } from './render/view';
import { PRACTICE, type Entry, type Version } from './admin/entries';
import { stateAt, type Jump, type Wishes } from './admin/state';
import { AdminLantern } from './ui/admin';
import { CHAPTERS, LINES, type ChapterPlan } from './story/chapters';
import { PARADE } from './story/parade';
import { openPlan } from './open/roam';
import { journalOf } from './open/errands';
import { freed } from './open/free';
import { OpenState } from './open/state';
import { OPEN } from './world/open';
import { Director } from './story/director';
import { Households, housesIn } from './story/households';
import { indoors, type Household, type Inmate } from './story/indoors';
import { DEV } from './core/mode';
import films from '../data/films.json';
import { Story, type Screen } from './story/story';
import type { Flags } from './story/talk';
import { debug, DebugMenu } from './ui/debug';
import { Sections } from './ui/sections';
import { bagPage, gearKind, rarityColour } from './ui/bag';
import { controlsPage, glyph } from './ui/controls';
import { Creator } from './ui/creator';
import { Curtain } from './ui/curtain';
import { button, h, toast } from './ui/dom';
import { Hud, pictureCanvas } from './ui/hud';
import { icon } from './ui/icons';
import { keepPlace } from './ui/keepPlace';
import { LanternScreen, warmLantern } from './ui/lantern';
import { AtlasScreen, warmAtlas } from './ui/atlas';
import { MapScreen } from './ui/mapscreen';
import { Menus } from './ui/menus';
import type { Tab } from './ui/book';
import { questPage, type QuestEntry } from './ui/quests';
import { talentPage } from './ui/talents';
import { PadMenu } from './ui/padmenus';
import { primer } from './ui/primer';
import { toggleFull } from './ui/fullscreen';
import { fitPage } from './ui/size';
import { Rewards } from './ui/rewards';
import { Craft } from './ui/craft';
import { Shop } from './ui/shop';
import { Picker } from './ui/picker';
import { Sheet } from './ui/sheet';
import { TalkBox } from './ui/talkbox';
import { TouchControls } from './ui/touch';
import { GameMap } from './world/map';
import { furnish, houses, type Door, type Home } from './world/home';
import { mapData, sparse } from './world/maps';

type Mode = 'title' | 'loading' | 'playing' | 'paused' | 'fallen';

/** Ready-made heroes for a quick look at one place from the title screen. */
const READY: [string, string, 'm' | 'f'][] = [['fighter', 'reichtonian', 'm'], ['ranger', 'brandari', 'f'], ['wizard', 'lowell', 'm']];

/** Places that can be visited from the title screen and the debug menu. */
const PLACES = PRACTICE;

/** The nights of the siege after which Midstad looks different. */
const NIGHTS = Object.keys(midstad.nights).map(Number).filter((n) => n > 0);

/** The parts of the siege, and how many nights the city has seen when each of them begins. */
const SIEGE_PARTS: [string, number][] = [['day1', 0], ['night1', 0], ['day10', 1], ['night10', 1], ['day20', 10], ['night20', 10], ['night35', 35], ['night50', 50], ['night60', 60], ['ending', 61]];

/** Holds everything together: the title, the menus and the place the player is in. */
export class Game {
  readonly saves = new Saves(localStorage);
  readonly input = new Input();
  readonly stage = new Stage();
  readonly music = new Music();
  readonly root = document.getElementById('ui')!;
  mode: Mode = 'title';
  world: World | null = null;
  /** Sends in the waves of a practice place, or tells the story. */
  director: Director | Story | null = null;

  readonly pad: Pad;
  private readonly padMenu: PadMenu;
  private readonly touch: TouchControls;
  private readonly menus: Menus;
  private readonly debugMenu: DebugMenu;
  /** The test picture of the parts of Midstad, while it is shown. */
  private parts: Sections | null = null;
  private readonly loop: Loop;
  private readonly hud: Hud;
  private readonly corner: HTMLElement;
  private readonly picker = new Picker(document.getElementById('ui')!);
  /** Timers of the story. They stand still while the game is paused. */
  readonly later = new Later();
  private readonly curtain = new Curtain(document.getElementById('ui')!, () => this.skipFilm(), this.later);
  readonly talk = new TalkBox(document.getElementById('ui')!);
  readonly rewards = new Rewards(document.getElementById('ui')!);
  readonly shop = new Shop(document.getElementById('ui')!);
  readonly craft = new Craft(document.getElementById('ui')!, () => this.foley.play('craft'));
  /** A page of the story lies over the game: an offer, or a trader's table. */
  private get covered(): boolean {
    return this.rewards.open || this.shop.open || this.craft.open;
  }
  private flags: Flags = {};
  private readonly fps = h('div', { class: 'fps' });
  private view: View | null = null;
  /** The great films: a stage of their own, with a horizon. */
  private readonly projector = new Projector(this.root, this.music, {
    music: (id) => this.music.scene(id),
    wheels: (k) => this.music.wheels(k),
    pipes: () => this.music.pipes(),
    caption: (words) => this.curtain.caption(words),
    news: (title, line) => this.hud.moment('news', title, line),
    buzz: (power, ms) => this.input.rumble?.(power, ms),
  });
  /** Ends the film that runs, or that is about to. Somebody did not want to see it, or it has come to its end. */
  private endFilm: ((skipped: boolean) => void) | null = null;
  /** The great film that is on the screen now. */
  get film(): Film | null {
    return this.projector.now;
  }
  /** Clocks that still run for such a film. */
  private filmClocks: (() => void)[] = [];
  /** Somebody leaves in the middle of a film: nothing of it may turn up later, in another place. */
  private dropFilm(): void {
    for (const stop of this.filmClocks) stop();
    this.filmClocks = [];
    this.endFilm = null;
    this.projector.drop();
  }
  private titleScene: TitleScene | null = null;
  private effects!: EffectArt;
  private weaponArt: Record<string, WeaponArt> = {};
  private lootArt: LootArt | null = null;
  private readonly figures: Record<string, Figure> = {};
  private checkpoint: SaveData | null = null;
  private creator: Creator | null = null;
  private fallenIn = 0;
  private bossDied = '';
  /** Watches every way from one part of the story to the next. */
  private readonly passage = new Passage(() => this.curtain.late(() => this.retry()));
  /** Counts the journeys. Whatever belongs to an older one is thrown away when it finally arrives. */
  private turn = 0;
  private retried = 0;
  /** The journey for which the old place is being left right now. */
  private leaving = -1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.touch = new TouchControls(this.input);
    this.padMenu = new PadMenu({
      root: this.root,
      talk: this.talk,
      picker: this.picker,
      playing: () => this.mode === 'playing' && !this.root.querySelector('.debug') && !this.covered && !this.curtain.slow,
      talking: () => this.talk.open && !this.talk.held,
      back: () => {
        if (this.notice) return this.notice.close();
        if (this.rewards.open) return this.rewards.back();
        if (this.shop.open) return this.shop.back();
        if (this.craft.open) return this.craft.back();
        if (this.mode === 'title' || this.mode === 'paused') this.menus.back() || (this.mode === 'paused' && this.resume());
      },
      start: () => {
        // In the character creator Start means: done
        if (this.mode === 'title' && this.creator?.el.isConnected) return this.creator.confirm();
        this.onPress('pause');
      },
      select: () => this.onPress('map'),
      film: () => document.body.classList.contains('filming'),
    });
    this.pad = new Pad(this.input, this.padMenu);
    this.pad.onAny = () => {
      // A browser lets a game make sounds after the first press, and a controller's buttons count as well
      this.music.wake();
      if (!this.gate) return false;
      this.gate.go();
      return true;
    };
    this.pad.onLost = () => this.unplugged();
    this.pad.onFound = () => {
      this.gate?.redraw();
      if (this.notice?.kind === 'lost') this.notice.close();
    };
    this.talk.onLetter = (voice) => this.foley.letter(voice);
    this.talk.onReady = () => this.input.device === 'gamepad' && this.padMenu.settle();
    this.input.onDevice(() => {
      const pad = this.input.device === 'gamepad';
      document.body.classList.toggle('usingpad', pad);
      this.padTime = 0;
      document.body.classList.remove('nocursor');
      fitPage(pad);
      this.gate?.redraw();
      if (pad) this.padMenu.settle();
    });
    this.hud = new Hud(this.input, this.touch, this.pad);
    this.corner = h('div', { class: 'corner' }, h('button', { class: 'btn icon-btn', 'aria-label': t('sheet.title'), onclick: () => this.openMenu('sheet') }, icon('person')), h('button', { class: 'btn icon-btn', 'aria-label': t('bag.title'), onclick: () => this.openMenu('bag') }, icon('bag')), h('button', { class: 'btn icon-btn', 'aria-label': t('pause.title'), onclick: () => this.pause() }, icon('menu')), h('button', { class: 'btn icon-btn', 'aria-label': t('map.open'), onclick: () => this.openMenu('map') }, icon('map')));
    this.hud.onMap = () => this.openMenu('map');
    this.hud.onTalents = () => this.openMenu('talents');
    keepPlace(this.root);
    this.clicks.listen(this.root);
    this.root.append(this.hud.el, this.touch.el, this.corner, this.fps, h('div', { class: 'rotate' }, t('rotate')));
    this.menus = new Menus({
      root: this.root,
      saves: this.saves,
      newGame: () => this.create(),
      places: () => PLACES.map((p) => ({ name: t(`area.${p.id}`), go: () => this.chooseWeapon(p.id) })),
      load: (d) => this.go(d),
      save: (slot) => this.save(slot),
      resume: () => this.resume(),
      page: (tab) => this.page(tab),
      badge: (tab) => (tab === 'talents' && this.world?.hero.talents.left ? String(this.world.hero.talents.left) : ''),
      bumpers: () => [this.pad.label('lb'), this.pad.label('rb')],
      only: () => this.acted,
      last: () => this.go(this.saves.read('auto') ?? this.checkpoint!),
      opened: () => this.input.device === 'gamepad' && requestAnimationFrame(() => this.padMenu.settle()),
      controls: (bind) => controlsPage(this.input, this.pad, bind),
      quit: () => this.toTitle(),
      lantern: () => this.lantern.button(),
      session: () => (this.saves.admin ? t('admin.session') : ''),
      toggleDebug: () => this.toggleDebug(),
      editTouch: (done) => this.touch.edit(done),
    });
    this.debugMenu = new DebugMenu(this.root, {
      spawn: async (id, n) => {
        // Some demons are only drawn once somebody asks for them
        for (const f of enemies.get(id)?.figures ?? []) this.figures[f] ??= await makeFigure(f);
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
      places: () => [{ id: 'parade', name: t('debug.parade'), ready: true }, ...Object.values(CHAPTERS).map((c) => ({ id: c.area, name: t(`area.${c.area}`), ready: true })), ...SIEGE_PARTS.map(([place, night]) => ({ id: `midstad/${night}/${place}`, name: t('midstad.part', { part: place === 'night60' ? t('night60.title') : place === 'ending' ? t('midstad.ending') : t(place.startsWith('night') ? 'siege.night' : 'siege.day', { n: place.replace(/\D/g, '') }) }), ready: true })), ...NIGHTS.map((n) => ({ id: `midstad/${n}`, name: t('midstad.after', { n }), ready: true })), { id: 'midstad/0', name: t('midstad.inside'), ready: true }, { id: 'midstad_hall/50/day50', name: t('midstad.part', { part: t('siege.day', { n: 50 }) }), ready: true }, ...PLACES.map((p) => ({ id: p.id, name: t(`area.${p.id}`), ready: true })), ...Object.keys(OPEN).map((id) => ({ id: `open/${id}`, name: t('debug.open', { where: OPEN[id]!.name }), ready: true }))],
      goTo: (id) => {
        const [area, night, place] = id.split('/');
        this.show = id === 'parade';
        if (this.show) return this.go({ ...this.fresh(this.world?.hero.who ?? plainCharacter(), 'proving_ground'), checkpoint: 'start' });
        if (area === 'open') {
          const d = this.fresh(this.world?.hero.who ?? plainCharacter(), 'midstad');
          const save = this.setFree({ ...d, title: { ...d.title, level: Math.max(6, this.world?.hero.level ?? 6) } });
          return this.go({ ...save, area: night!, checkpoint: 'start' });
        }
        const d = this.fresh(this.world?.hero.who ?? plainCharacter(), area!);
        if (night !== undefined) {
          // Midstad as it stands after some nights of the siege, straight inside the gate
          d.checkpoint = place ?? 'city';
          if (Number(night)) Object.assign(d.flags, { siege: Number(night), day: 0.8 });
          if (place) d.player.potions = 5;
        }
        this.go(d);
      },
      say: (text) => toast(this.root, text),
      weaken: () => {
        const boss = this.world?.boss();
        if (!boss) return toast(this.root, t('debug.noBoss'));
        boss.hp = Math.min(boss.hp, boss.maxHp * 0.01);
        toast(this.root, t('debug.weak', { who: boss.name }));
      },
    });
    this.loop = new Loop(() => this.tick(), (a, dt) => this.draw(a, dt), showError);
  }

  async start(): Promise<void> {
    await this.stage.init(this.canvas);
    warmLantern();
    this.effects = makeEffects();
    this.input.attach(this.canvas);
    this.input.onPress((a) => this.onPress(a));
    onSettings(() => {
      fitPage(this.input.device === 'gamepad');
      this.stage.resize();
    });
    addEventListener('resize', () => fitPage(this.input.device === 'gamepad'));
    addEventListener('keydown', (e) => {
      if (e.code !== 'F11') return;
      e.preventDefault();
      void toggleFull();
    });
    recoverWith(() => this.recover());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing') this.pause();
    });
    // A phone that runs out of memory takes the picture away. Then a fresh start is the only way back.
    this.canvas.addEventListener('webglcontextlost', () => {
      console.warn('[picture] The graphics were taken away by the device.');
      setTimeout(() => (this.stage.renderer as { context?: { isLost: boolean } }).context?.isLost && this.curtain.late(startAgain), 2500);
    });
    const newest = wantsAgain() ? (this.saves.read('auto') ? 'auto' : this.saves.latest()) : null;
    // Whoever comes back from an accident has already begun
    this.begun ||= !!newest;
    this.toTitle();
    this.loop.start();
    if (newest) this.go(this.saves.read(newest)!);
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    const live = mode === 'playing';
    this.talk.held = !live;
    document.body.classList.toggle('halted', mode === 'paused');
    this.picker.close();
    this.music.muffle(mode === 'paused' || mode === 'fallen');
    this.input.release();
    this.input.enabled = mode === 'playing';
    this.touch.setActive(live && !this.talk.open && !document.body.classList.contains('filming'));
    this.corner.style.display = mode === 'playing' ? '' : 'none';
    this.hud.show(mode === 'playing' || mode === 'paused' || mode === 'fallen');
  }

  // ---- Houses ----

  /** The world outside, which holds its breath while the hero is in a house. */
  private outside: { world: World; view: View; director: Director | Story | null; back: (keep: boolean) => void; home: Home; house: Household; saved: Inmate[] } | null = null;
  private households: Households | null = null;
  /** On the way through a door. */
  private crossing = false;
  /** The place on the map, wherever the hero is right now. */
  private get land(): World | null {
    return this.outside?.world ?? this.world;
  }
  /** Every door of this place that opens. */
  private openDoors(w: World, v: View): void {
    const open = this.flags.open === true;
    const mode = this.director instanceof Story ? housesIn(w.map.data.id, open, Number(this.flags.siege ?? 0)) : null;
    this.households = null;
    if (!mode) return;
    // Houses that have a part in the story open when the story says so
    const doors = v.scenery.entries.filter((d) => mode === 'peace' || !d.name);
    this.households = new Households(this.flags, w, doors, mode, (who) => !!this.figures[who], () => (open ? OpenState.load(this.flags).days : 0) + (this.view?.sky.day ?? 0));
    w.doors = doors.map((d) => ({ x: d.x, y: d.y, r: houses.reach, label: 'use.enter', act: () => void this.goIn(d) }));
    // The furniture is made while nobody needs it yet
    const { turn } = this;
    void (async () => {
      for (const id of [...HOME_THINGS, 'sacks', 'woodpile', 'peat', 'chest', 'flowers_0', 'flowers_1']) {
        if (turn !== this.turn) return;
        this.figures[id] ??= await makeFigure(id);
      }
    })();
  }
  /** Through the door: a short dark moment, and the hero stands inside. */
  private async goIn(door: Door): Promise<void> {
    const w = this.world;
    const v = this.view;
    if (!w || !v || this.crossing || this.outside || !this.households || this.mode !== 'playing') return;
    this.crossing = true;
    const { turn } = this;
    w.scene = true;
    this.input.release();
    this.foley.play('door');
    this.curtain.blink(true);
    const house = this.households.of(door);
    const home = furnish(door, door.burning ? 'fire' : v.scenery.dark > 0.55 ? 'night' : 'day');
    const need = new Set([...home.map.objects.map((o) => o.type).filter((t) => t in FIGURES), ...house.inmates.map((m) => m.who), ...house.foes.flatMap((k) => enemies.get(k)?.figures ?? [])]);
    // Only if it takes really long does the lantern come
    let cover: LanternScreen | null = null;
    const slow = window.setTimeout(() => {
      cover = new LanternScreen();
      this.root.append(cover.el);
    }, 1100);
    try {
      await Promise.all([new Promise((r) => setTimeout(r, houses.fade * 1000)), ...[...need].filter((id) => !this.figures[id]).map(async (id) => (this.figures[id] = await makeFigure(id)))]);
    } finally {
      clearTimeout(slow);
      (cover as LanternScreen | null)?.finish();
    }
    this.crossing = false;
    if (turn !== this.turn || this.world !== w) return;
    const h = w.hero;
    const map = new GameMap(home.map);
    const back = this.stage.aside();
    const inner = new World(map, Math.round(door.x * 100 + door.y), h);
    const view = new View(this.stage, new Scenery(this.stage, map, this.effects, this.figures, 3, null), this.effects, this.figures, this.weaponArt, this.lootArt!);
    view.gripUp = v.gripUp;
    view.missing = this.fetchFigure;
    view.onStep = (x, y, power) => this.hear('step', x, y, power);
    h.lock = null;
    h.put(home.sill.x, home.sill.y - 0.75);
    h.angle = -Math.PI / 2;
    for (const [i, a] of w.crew().entries()) {
      a.put(h.x + (i % 2 ? 0.8 : -0.8), h.y - 0.35);
      inner.actors.push(a);
    }
    inner.pet?.put(h.x + 0.5, h.y - 0.9);
    const saved: Inmate[] = [];
    this.outside = { world: w, view: v, director: this.director, back, home, house, saved };
    this.world = inner;
    this.view = view;
    inner.usedAt = 0;
    this.director = new Story(inner, this.screen(), this.flags, 'home', indoors(home, house, saved, () => this.goOut()), LINES);
    // As near as the whole room allows, in whole steps
    const s = this.stage.scale;
    const r = this.stage.renderer;
    const near = Math.max(s, Math.min(s * 2, Math.floor(Math.min(r.width / (map.w * 16 + 20), r.height / (map.h * 12 + 68)))));
    this.stage.zoom(s / near);
    document.body.classList.add('indoors');
    this.hud.say(t(`area.home.${door.land}`), 1.8);
    this.curtain.blink(false);
  }
  /** Out into the street again, in front of the same door. `up`: somebody has fallen in there, and wakes up outside. */
  private goOut(up = false): void {
    const o = this.outside;
    if (!o || (this.crossing && !up)) return;
    this.crossing = true;
    const { turn } = this;
    const inner = this.world!;
    inner.scene = true;
    this.input.release();
    this.foley.play('door');
    this.curtain.blink(true);
    setTimeout(() => {
      this.crossing = false;
      if (turn !== this.turn || this.outside !== o) return;
      const { world: w, home, house, saved } = o;
      const { door } = home;
      const h = w.hero;
      this.outside = null;
      this.view?.scenery.dispose();
      this.stage.clear();
      this.stage.zoom(1);
      o.back(true);
      document.body.classList.remove('indoors');
      this.world = w;
      this.view = o.view;
      this.director = o.director;
      h.lock = null;
      h.put(door.x, door.y + 0.35);
      h.angle = Math.PI / 2;
      if (up) {
        h.dead = -1;
        h.hp = Math.round(h.maxHp * 0.75);
        h.on.clear();
        h.play('idle', 1, true);
        this.fallenIn = 0;
      }
      w.map.collide(h, h.r);
      for (const [i, a] of w.crew().entries()) {
        a.put(door.x + (i % 2 ? 0.9 : -0.9), door.y + 0.9);
        w.map.collide(a, a.r);
      }
      if (w.pet) w.pet.put(door.x + 0.5, door.y + 1.1);
      this.households?.keep(door, house);
      w.scene = false;
      w.usedAt = w.time;
      if (up) this.setMode('playing');
      if (saved.length) {
        const s = this.director;
        if (s instanceof Story && s.freed) s.freed(saved, door);
        this.foley.play('quest');
        this.hud.moment('news done', t(saved.length === 1 ? 'indoors.out.one' : 'indoors.out', { n: saved.length }), t('indoors.out.line'));
      }
      this.curtain.blink(false);
    }, houses.fade * 1000);
  }
  /** The hero is taken somewhere else from inside a house: nothing of the street is needed any more. */
  private forgetHouse(): void {
    const o = this.outside;
    this.crossing = false;
    document.body.classList.remove('indoors');
    if (!o) return;
    this.outside = null;
    this.stage.zoom(1);
    o.view.scenery.dispose();
    o.back(false);
  }

  /** The very first screen waits for one press, because without it no browser lets a game make a sound. */
  private begun = false;
  private gate: { redraw(): void; go(): void } | null = null;
  /** Seconds since the mouse was last moved, while a controller is in use. */
  private padTime = 0;
  /** A scene is running, a talk or a film: whoever pauses now gets the options and nothing else. */
  private get acted(): boolean {
    return !!this.world && (this.talk.open || this.covered || !!this.projector.now || this.curtain.isDark || this.world.scene || document.body.classList.contains('filming'));
  }

  /** A card that wants to be read before anything goes on. The game waits behind it. */
  private notice: { kind: 'lost' | 'primer'; close: () => void } | null = null;
  private tell(kind: 'lost' | 'primer', make: (close: () => void) => HTMLElement, over: () => void = () => undefined): void {
    this.notice?.close();
    const held = this.mode === 'playing';
    const before = document.activeElement as HTMLElement | null;
    const close = (): void => {
      if (this.notice?.close !== close) return;
      this.notice = null;
      el.remove();
      if (held && this.mode === 'paused') this.setMode('playing');
      else if (before?.isConnected) before.focus({ preventScroll: true });
      over();
    };
    const el = make(close);
    if (held) this.setMode('paused');
    this.root.append(el);
    this.notice = { kind, close };
    el.querySelector('button')?.focus({ preventScroll: true });
  }
  /** The controller went to sleep, or its cable came out. Nobody should die of that. */
  private unplugged(): void {
    if (this.mode !== 'playing' && this.mode !== 'paused') return;
    this.tell('lost', (close) => h('div', { class: 'screen shade cover notice', role: 'alert' }, h('div', { class: 'panel' }, h('h2', {}, t('pad.lost')), h('p', { class: 'dimmed' }, t('pad.lost.note')), h('div', { class: 'row' }, button(t('pad.lost.go'), close)))));
  }
  /** The buttons that matter, once in a lifetime, as soon as the hero can be moved. */
  private teachControls(): void {
    if (settings.taught || this.notice) return;
    this.tell('primer', (close) => primer(this.input, this.pad, close), () => changeSettings({ taught: true }));
  }

  /** Something broke. Everything that was going on is thrown away, and the last autosave is loaded. */
  private recover(): void {
    const save = this.saves.read('auto') ?? this.checkpoint;
    if (!save || this.mode === 'title') return startAgain();
    studio.restart();
    this.notice = null;
    for (const el of this.root.querySelectorAll('.notice, .cover')) el.remove();
    this.passage.stop();
    this.closing = this.dive = null;
    if (this.loop.stopped) this.loop.start();
    this.go(save);
  }

  private toTitle(): void {
    this.show = false;
    this.alone = false;
    this.arriving = null;
    this.later.clear();
    this.cover?.drop();
    this.notice?.close();
    this.turn++;
    this.closing = this.dive = null;
    this.hidden = false;
    this.music.heart(0);
    this.music.wheels(0);
    this.passage.stop();
    this.curtain.late(null);
    this.dropFilm();
    this.forgetHouse();
    this.world = this.view = null;
    this.director = null;
    this.talk.close();
    document.body.classList.remove('talking');
    this.rewards.close();
    this.shop.close();
    this.craft.close();
    this.curtain.clear();
    // The world is gone, so nothing can save any more: now the real slots may come back
    if (this.saves.admin) this.checkpoint = null;
    this.saves.endAdmin();
    restart.toTitle = false;
    this.stage.zoom(1);
    this.stage.clear();
    this.titleScene = new TitleScene(this.stage, this.effects);
    this.setMode('title');
    this.music.scene('title');
    if (this.begun) return this.menus.title();
    const words = (): (Node | string)[] => {
      if (this.input.device === 'gamepad' || this.pad.connected) return [t('gate.press'), h('kbd', { class: `glyph ${this.pad.kind} a` }, this.pad.label('a')), t('gate.begin')];
      return [t(this.input.device === 'touch' ? 'gate.touch' : 'gate.any')];
    };
    this.gate = this.menus.gate(words, () => {
      this.gate = null;
      this.begun = true;
      this.music.wake();
      this.menus.title(true);
    });
  }

  /** The small sounds of buttons and pages. */
  readonly clicks = new Clicks(() => this.music.context);
  /** Straight from the game into one page of the menu. Only a film or a talk is in the way. */
  private openMenu(tab: Tab, keys = this.input.device !== 'touch'): void {
    if (this.notice) return;
    if (this.mode === 'paused' && this.menus.tab) {
      // The same key again closes the menu, another one turns to its page
      if (this.menus.tab === tab) this.resume();
      else this.menus.open(tab, keys);
      return;
    }
    if (this.mode !== 'playing' || !this.world || this.covered || this.talk.open || document.body.classList.contains('filming') || this.curtain.isDark) return;
    this.setMode('paused');
    this.clicks.play('open');
    this.menus.closeAll();
    this.menus.open(tab, keys);
  }
  private page(tab: Exclude<Tab, 'options'>): HTMLElement {
    const w = this.world!;
    const say = (text: string): void => toast(this.root, text);
    if (tab !== 'map') this.chartPage?.dispose();
    switch (tab) {
      case 'sheet': return new Sheet(w).el;
      case 'crew': return new Sheet(w, true).el;
      case 'talents': return talentPage({ world: w, say, sound: (id) => this.clicks.play(id) });
      case 'quests': return questPage(this.quests(), () => this.menus.open('map', this.input.device !== 'touch'));
      case 'map': return this.mapPage(this.land!, say);
      case 'bag': return bagPage({
        world: w,
        say,
        read: (id) => {
          const k = `read_${id}`;
          if (this.flags[k]) return false;
          return (this.flags[k] = true);
        },
      });
    }
  }
  /** Everything there is to do: the story first, then what people have asked for, then what is done. */
  private quests(): QuestEntry[] {
    const now = (this.outside?.director ?? this.director)?.goal ?? '';
    const here = this.land ? this.nameOf(this.land.map.data.id) : '';
    const list: QuestEntry[] = [];
    const plain = { who: '', where: '', reward: '', done: false };
    if (now) list.push({ ...plain, id: 'story', title: this.flags.open ? t('quests.world') : here, text: now, main: true });
    if (this.flags.open) {
      const state = OpenState.load(this.flags);
      if (state.rift) list.push({ ...plain, id: 'rift', title: t('quests.rift'), text: t('quests.rift.text'), where: this.nameOf(state.rift.area), main: true });
      for (const q of journalOf(state)) list.push({ id: q.id, title: q.title, text: q.text, who: q.who, where: this.nameOf(q.area), reward: q.reward, done: q.done });
    }
    const log = String(this.flags.log ?? '').split(',').filter(Boolean);
    log.map((k) => t(k)).filter((g) => g !== now).reverse().forEach((g, i) => list.push({ ...plain, id: `log-${log.length - i}`, title: g, text: t('quests.over'), done: true, main: true }));
    return list;
  }

  /** What the hero remembers of the world. */
  journal = new Journal();
  private explored: Explored | null = null;
  private chartPage: MapScreen | null = null;
  private mapPage(w: World, say: (text: string) => void): HTMLElement {
    this.chartPage?.dispose();
    const page = (this.chartPage = new MapScreen({
      journal: this.journal,
      world: w,
      explored: this.explored!,
      load: (area) => this.areaMap(area),
      name: (area) => this.nameOf(area),
      travel: this.mayTravel(w) ? (area, stone) => {
        this.resume();
        this.leaveFor(area, `stone:${stone}`);
      } : null,
      whyNot: t(this.flags.open ? 'map.noTravel.now' : 'map.noTravel'),
      danger: this.flags.open ? OpenState.load(this.flags).rift?.area : undefined,
      say,
    }));
    return page.el;
  }
  /** Other areas as maps, made once and kept as long as the page is open. */
  private readonly otherMaps = new Map<string, GameMap>();
  private areaMap(area: string): GameMap {
    let m = this.otherMaps.get(area);
    if (!m) this.otherMaps.set(area, (m = new GameMap(mapData(area, area === 'midstad' ? Number(this.flags.siege ?? 0) : 0, this.flags.open === true && area in OPEN))));
    return m;
  }
  /** Nobody travels out of a fight, or out of the middle of a talk. */
  private mayTravel(w: World): boolean {
    return this.flags.open === true && !this.outside && w.calm > 3 && !w.scene && w.hero.alive;
  }
  private leaveFor(area: string, place: string): void {
    if (this.world) this.world.scene = true;
    this.screen().go(area, place);
  }
  /** Uncovers the map around the hero, and writes down the places they come to. */
  private seenAt = { x: -99, y: -99 };
  private look(w: World): void {
    const h = w.hero;
    if (this.outside) return;
    if (!this.explored || !h.alive || w.scene || Math.hypot(h.x - this.seenAt.x, h.y - this.seenAt.y) < 0.8) return;
    this.seenAt = { x: h.x, y: h.y };
    this.explored.reveal(h.x, h.y, w.map.data.city ? tuning.map.city : tuning.map.reveal);
    const area = w.map.data.id;
    for (const p of w.map.data.places ?? []) if (Math.hypot(p.x - h.x, p.y - h.y) < (p.r ?? 9)) this.journal.note(area, { id: p.id, name: p.name, kind: p.kind, x: p.x, y: p.y });
    for (const o of w.map.data.objects) if (o.type === 'waystone' && o.id && Math.hypot(o.x - h.x, o.y - h.y) < 3 && !this.journal.stones.has(`${area}/${String(o.id)}`)) {
      this.journal.stones.add(`${area}/${String(o.id)}`);
      this.hud.say(t('note.stone'), 3);
      w.emit({ type: 'spell', x: o.x, y: o.y, r: 1.6, element: 'magic', big: false });
    }
    for (const o of w.map.data.objects) if (o.type === 'waystone' && Math.hypot(o.x - h.x, o.y - h.y) < 9) this.journal.note(area, { id: String(o.id ?? `stone-${Math.round(o.x)}-${Math.round(o.y)}`), name: String(o.name ?? t('map.stone')), kind: 'stone', x: o.x, y: o.y });
  }

  /** What has to happen before the game goes on: the camera comes back up from the table. */
  private closing: (() => void) | null = null;
  /** One move of the camera between a table and the map on it. Returns how long the room can wait for its next picture. */
  private dive: ((dt: number) => number) | null = null;
  /** The map lies over everything: what is under it does not have to be drawn. */
  private hidden = false;
  private owed = 0;
  /** Down to the table and into the map, without a cut, and the same way back. */
  private openAtlas(at: { x: number; y: number }, over: () => void): void {
    const view = this.view!;
    const { turn } = this;
    const { sound } = this.projector;
    const page = new AtlasScreen({ journal: this.journal, flags: this.flags, back: () => this.resume() }, { el: this.stage.renderer.canvas, page: (x, y, z) => this.stage.toPage(x, y, z) }, at);
    const hurry = (): void => void (DEV && page.dive.hurry());
    const quick = (on: boolean): void => {
      for (const e of ['keydown', 'pointerdown'] as const) (on ? addEventListener : removeEventListener)(e, hurry, true);
    };
    const step = (done: () => void) => (dt: number): number => {
      const gone = turn !== this.turn;
      if (!gone && !page.dive.step(dt)) return page.dive.pace;
      this.dive = null;
      quick(false);
      if (gone) page.dive.clear();
      else done();
      return 0;
    };
    this.setMode('paused');
    this.hud.show(false);
    this.menus.closeAll();
    this.menus.whole(page.el);
    // No arrows and no marks in the picture on the way
    view.film = true;
    this.music.unroll();
    sound.mute(false);
    sound.bed('wind', 0.5, 1.5);
    sound.bed('fire', 0.3, 2.5);
    sound.choir([0, 7, 12], 5, 0.4);
    // The press that opened it is not yet somebody in a hurry
    window.setTimeout(() => this.dive && quick(true), 250);
    this.dive = step(() => {
      page.arrive();
      this.hidden = true;
      sound.bed('wind', 0.1, 1.6);
      sound.bell(0.16, 588);
    });
    const leave = (): void => {
      // Whoever asks twice only wants it to be quicker
      this.closing = hurry2;
      this.hidden = false;
      this.music.unroll(0.5);
      sound.bed('wind', 0.4, 0.6);
      sound.choir([7, 0], 2.6, 0.26);
      page.leave();
      this.dive = step(() => {
        this.closing = null;
        page.dive.clear();
        view.film = false;
        sound.close();
        page.dispose();
        this.menus.closeAll();
        this.setMode('playing');
        over();
      });
    };
    const hurry2 = (): void => {
      this.closing = hurry2;
      hurry();
    };
    this.closing = leave;
  }

  /** How long the scene that runs now has been on without anybody saying a word, in seconds of play. */
  private sceneFor = 0;
  /** No scene may hold the game forever. Three times as long as planned is long enough: then it ends, and the story goes on. */
  private guard(dt: number): void {
    const film = this.projector.now;
    const on = this.mode === 'playing' && (!!film || document.body.classList.contains('filming')) && !this.talk.open;
    if (!on) return void (this.mode === 'playing' && (this.sceneFor = 0));
    this.sceneFor += dt;
    const most = (film ? film.seconds : films.scene) * 3;
    if (this.sceneFor < most) return;
    console.warn(`[cutscene] "${film ? 'film' : this.place()}" in ${this.world?.map.data.id} ran for ${Math.round(this.sceneFor)} s and was ended.`);
    this.sceneFor = 0;
    this.skipFilm();
  }
  /** Saves right before a scene that cannot be skipped, so that nobody has to play up to it again. */
  private beforeScene(): void {
    const w = this.world;
    if (!w || this.outside || !w.hero.alive || w.inCombat || !(this.director instanceof Story) || this.leaving === this.turn) return;
    if (this.checkpoint && Date.now() - this.checkpoint.savedAt < 8000) return;
    this.reach(this.place());
  }
  private skipFilm(): void {
    if (this.director instanceof Story) this.director.skipped = true;
    this.endFilm?.(true);
    if (this.talk.open) this.talk.hurry();
  }

  /** The list of test tools. Without `?debug` in the address only an admin session has it, so that no player finds it by accident. */
  private toggleDebug(): void {
    if (DEV || this.saves.admin) this.debugMenu.toggle();
  }

  // ---- The admin lantern ----

  private readonly lantern = new AdminLantern({
    push: (el) => this.menus.whole(el),
    back: () => void this.menus.back(),
    pad: () => this.input.device === 'gamepad',
    bumpers: () => [this.pad.label('lb'), this.pad.label('rb')],
    go: (entry, version, wish) => this.jump(entry, version, wish),
    note: () => {
      const real = this.saves.admin ? null : this.saves.read('auto');
      return t('admin.note', { save: real ? t('admin.note.save', { place: real.title.place, n: real.title.level }) : '' });
    },
  });
  /** A great film that was chosen in the admin menu. There is no world behind it. */
  private alone = false;
  /** What is still to do when a jump has arrived: to walk to a village, or through a door. Returns true when it is done. */
  private arriving: ((w: World) => boolean) | null = null;

  /**
   * Jumps to any part of the game. FROM HERE UNTIL THE TITLE COMES BACK NOTHING IS WRITTEN INTO THE PLAYER'S REAL SAVES:
   * `beginAdmin` puts a scratch store in the place of all slots before anything else happens, and `toTitle` ends it.
   */
  private jump(entry: Entry, version: Version, wish: Wishes): void {
    // The player's own hero, if there is one. Their save is only read for it
    const own = this.world?.hero.who ?? (() => {
      const slot = this.saves.latest();
      const p = slot && this.saves.read(slot)?.player;
      return p ? readCharacter(p.character, String(p.job ?? 'fighter')) : null;
    })();
    const who = own ? copyCharacter(own) : plainCharacter();
    who.name ||= t('trial.name');
    this.saves.beginAdmin();
    restart.toTitle = true;
    if (entry.film) return this.playAlone(entry.film, who);
    const to = entry.to[version];
    if (!to) return;
    this.show = false;
    this.go(stateAt(to, who, wish));
    this.arriving = this.arrival(to);
  }
  private arrival(to: Jump): ((w: World) => boolean) | null {
    const { at, house } = to;
    if (at) return (w) => {
      if (w.scene || this.curtain.isDark) return false;
      const p = w.spotNear({ x: at[0], y: at[1] }, 0.5, 7, 0.6);
      for (const a of [w.hero, ...w.crew()]) {
        a.put(p.x + (a === w.hero ? 0 : w.rng.range(-1, 1)), p.y + (a === w.hero ? 0 : w.rng.range(0.4, 1.2)));
        a.z = w.map.rise(a.x, a.y);
        w.map.collide(a, a.r);
      }
      return true;
    };
    if (house) return (w) => {
      if (w.scene || this.curtain.isDark || !this.households) return false;
      // The nearest house with this plan, or the nearest of all
      const near = [...this.households.doors].sort((a, b) => Math.hypot(a.x - w.hero.x, a.y - w.hero.y) - Math.hypot(b.x - w.hero.x, b.y - w.hero.y));
      const door = near.find((d) => furnish(d, 'day').plan === house) ?? near[0];
      if (!door) return true;
      w.hero.put(door.x, door.y + 0.35);
      for (const a of w.crew()) a.put(door.x, door.y + 0.9);
      void this.goIn(door);
      return true;
    };
    return null;
  }
  /** One of the great films, with nothing around it. Then the title comes back, and with it the lock on the lantern. */
  private playAlone(film: FilmId, who: Character): void {
    this.toTitle();
    this.saves.beginAdmin();
    restart.toTitle = true;
    this.menus.closeAll();
    this.setMode('loading');
    this.music.scene('silence');
    this.alone = true;
    this.cover?.drop();
    const cover = (this.cover = new LanternScreen(false, () => this.chime.out()));
    this.root.append(cover.el);
    const { turn } = this;
    this.projector.hero = who;
    void this.projector.prepare(film).then(() => {
      if (turn !== this.turn) return;
      cover.finish();
      this.showFilm(film, () => this.toTitle());
    });
  }

  /** Opens the character creator. Going back to the title and returning keeps the hero as it was. */
  private create(): void {
    this.creator ??= new Creator({
      root: this.root,
      store: localStorage,
      start: (who) => {
        this.creator = null;
        this.go(this.fresh(who, 'tripolis_jail'));
      },
      back: () => void this.menus.back(),
    });
    this.menus.whole(this.creator.el);
    this.creator.wake();
  }

  private chooseWeapon(place: string): void {
    const card = ([job, people, body]: (typeof READY)[number]): HTMLElement => {
      const who = plainCharacter(job, people, body);
      const el = h('button', { class: 'btn card', type: 'button', onclick: () => this.go(this.fresh(who, place)) });
      el.append(pictureCanvas(portrait(who, 48, { whole: true, armed: true })), h('b', {}, weapon(weaponOf(who)).name), h('small', {}, t(`trial.${job}`)));
      return el;
    };
    this.menus.custom(t('trial.title'), h('p', { style: 'margin:0;text-align:center;max-width:560px;color:var(--dim)' }, t('trial.note')), h('div', { class: 'cards' }, ...READY.map(card)));
  }

  /** A brand new save at the start of a place. */
  private fresh(who: Character, place: string): SaveData {
    const p = CHAPTERS[place] ? { area: place, wave: 'start' } : (PLACES.find((x) => x.id === place) ?? PLACES[0]!);
    // Whoever jumps into the middle of the story gets what they would have by then
    const ready = CHAPTERS[place]?.ready;
    const player: Record<string, unknown> = { job: who.job, character: copyCharacter(who) };
    const side = ready?.side ? SIDES[ready.side] : undefined;
    const own = side?.gear[(weapon(weaponOf(who)).family as 'sword')];
    if (side && own && 'ids' in own) Object.assign(player, { bag: [...own.ids], worn: Object.fromEntries(own.ids.map((id) => [gear.get(id)!.slot, id])), gift: side.perk.id });
    return { version: SAVE_VERSION, savedAt: Date.now(), title: { name: who.name || t('trial.name'), place: t(`area.${p.area}`), level: ready?.level ?? 1 }, area: p.area, checkpoint: String(p.wave), seed: Math.floor(Math.random() * 1e9), player, flags: { ...ready?.flags } };
  }

  /** `film`: a film goes on in the next place, so the way there stays black and quiet. */
  private go(d: SaveData, film = false): void {
    this.turn++;
    this.arriving = null;
    this.later.clear();
    this.forgetHouse();
    this.hidden = false;
    this.music.heart(0);
    this.dropFilm();
    if (!film) this.music.wheels(0);
    if (!this.passage.running) this.passage.begin(`to ${d.area}/${d.checkpoint}`);
    const turn = this.turn;
    this.enter(d, turn, film).catch((error) => {
      // An old journey may fail as it likes: the player is somewhere else by now
      if (turn === this.turn) showError(error);
      else console.warn(error);
    });
  }
  /** Nothing came. The newest autosave is loaded once more, with new workers. If that is not enough, the whole page starts again. */
  private retry(): void {
    console.warn('[passage] Trying again from the last autosave.');
    this.curtain.late(null);
    if (this.retried++ > 0) return startAgain();
    studio.restart();
    this.dropFilm();
    this.passage.stop();
    const save = this.saves.read('auto') ?? this.checkpoint;
    if (save) this.go(save);
    else this.toTitle();
  }

  /** Loads the pictures a place needs, builds it, and puts the hero there. */
  /** Draws the people and the houses of the next place in the background. Whatever is not ready in time is drawn on the way. */
  /** The stage of the debug menu, where everybody shows how they move. */
  private show = false;
  /** The name of an area. After the war some of them have a better one. */
  private nameOf(area: string): string {
    return (this.flags.open && OPEN[area]?.name) || t(`area.${area}`);
  }
  /** What runs in an area: a chapter of the story, or the open world. */
  /** In which entry each figure was needed last. */
  private readonly seenIn = new Map<string, number>();
  private entries = 0;
  /** Pictures of people and things that were only needed long ago make room. They are kept in the browser, so they are back in a moment. */
  private tidy(needed: ReadonlySet<string>): void {
    this.entries++;
    for (const id of Object.keys(this.figures)) if (needed.has(id) || !this.seenIn.has(id)) this.seenIn.set(id, this.entries);
    const most = handheld() ? 110 : 190;
    const spare = Object.keys(this.figures).filter((id) => id !== 'hero' && !needed.has(id) && (LATE.includes(id) || !(id in FIGURES))).sort((a, b) => this.seenIn.get(a)! - this.seenIn.get(b)!);
    for (let left = Object.keys(this.figures).length - most; left > 0 && spare.length; left--) {
      const id = spare.shift()!;
      this.figures[id]!.release();
      delete this.figures[id];
      this.seenIn.delete(id);
    }
  }
  private readonly fetching = new Set<string>();
  /** Somebody stands there without a picture. That should not happen, but it is no reason to stop the game. */
  private readonly fetchFigure = (id: string): void => {
    if (this.fetching.has(id)) return;
    this.fetching.add(id);
    console.error(`[picture] There is no picture for "${id}" in ${this.world?.map.data.id}. It is drawn now.`);
    void makeFigure(id).then((f) => (this.figures[id] ??= f), () => undefined);
  };
  private plan(area: string, open: boolean): ChapterPlan | undefined {
    return this.show ? PARADE : open ? openPlan(area) : CHAPTERS[area];
  }
  private async ahead(area: string): Promise<void> {
    const { turn } = this;
    bakeAhead(mapData(area));
    for (const id of new Set([...(CHAPTERS[area]?.cast ?? []), ...(CHAPTERS[area]?.crowd?.() ?? [])])) {
      if (this.figures[id]) continue;
      const f = await makeFigure(id);
      if (turn !== this.turn) return;
      this.figures[id] ??= f;
    }
  }

  /** The lantern in the dark, while a place is being made ready. */
  private cover: LanternScreen | null = null;
  private readonly chime = new Chime(() => this.music.context);
  private async enter(d: SaveData, turn: number, film = false): Promise<void> {
    this.menus.closeAll();
    this.cover?.drop();
    this.setMode('loading');
    const cover = (this.cover = new LanternScreen(film, () => this.chime.out()));
    this.root.append(cover.el);
    if (!film) this.chime.light();
    try {
      const who = readCharacter(d.player.character, String(d.player.job ?? 'fighter'));
      who.name ||= d.title.name;
      const jobs: [string, () => Promise<Figure>][] = Object.values(FIGURES).filter((f) => !this.figures[f.id] && !LATE.includes(f.id) && !((d.area in CHAPTERS || d.flags.open) && f.id === 'gravemaw')).map((f) => [f.id, () => makeFigure(f.id)]);
      const worn = (d.player.worn ?? {}) as Record<string, string>;
      jobs.push(['hero', () => makeFigure(dressed(who, worn))]);
      const chapter = this.plan(d.area, d.flags.open === true);
      // A rift is open here: its demons have to be drawn as well
      const rift = d.flags.open === true && OpenState.load(d.flags).rift?.area === d.area ? (chapter?.late?.() ?? []) : [];
      const whole = mapData(d.area, Number(d.flags.siege ?? 0), d.flags.open === true);
      // The two great cities are thinned out on a weak device
      const land = settings.quality === 'low' && (whole.city || whole.decor || whole.grow) ? sparse(whole) : whole;
      const things = new Set(land.objects.map((o) => o.type).filter((t) => LATE.includes(t)));
      for (const id of new Set([...things, ...(chapter?.cast ?? []), ...(chapter?.more?.[d.checkpoint]?.cast ?? []), ...(chapter?.crowd?.() ?? []), ...rift])) if (!this.figures[id]) jobs.push([id, () => makeFigure(id)]);
      this.talk.prepare([...(chapter?.speakers ?? []), ...(chapter?.more?.[d.checkpoint]?.speakers ?? [])], LINES);
      await Promise.all(
        jobs.map(async ([id, make]) => {
          const f = await make();
          // The hero of a journey that was given up must not replace the one who is here now
          if (turn !== this.turn && id === 'hero') return;
          this.figures[id] = f;
          this.passage.moved();
        }),
      );
      if (turn !== this.turn) return;
      this.passage.step(`${jobs.length} figures`);
      if (!Object.keys(this.weaponArt).length) this.weaponArt = makeWeapons();
      this.lootArt ??= makeLoot();
      // A great film that belongs to this part is built now, while nobody waits for it
      const reel = !d.flags.open && chapter?.films?.[d.checkpoint];
      if (reel) {
        this.projector.hero = dressed(who, worn);
        await this.projector.prepare(reel, () => this.passage.moved());
        if (turn !== this.turn) return;
        this.passage.step(`the film "${reel}"`);
      }

      // The map on the table is painted before anybody bends over it
      if (d.area === 'athanor_hall') Score.warm(['wind', 'fire']);
      if (d.area === 'athanor_hall') warmAtlas({ journal: this.journal, flags: this.flags, back: () => undefined });
      const large = !!land.city || !!land.decor || !!land.grow;
      const baked = large ? await bakeMap(land, () => this.passage.moved()) : null;
      if (turn !== this.turn) return;
      if (baked) this.passage.step(`${baked.houses.size} houses, ${baked.walls.length} pieces of wall, ${baked.ground.length} of ground`);
      const map = new GameMap(land);
      const hero = new Hero(who);
      const p = d.player;
      hero.xp = Number(p.xp) || 0;
      hero.coins = Number(p.coins) || 0;
      // Gear that no longer exists in the data folder is left behind quietly
      hero.bag = (Array.isArray(p.bag) ? p.bag.map(String) : []).filter((id) => gear.has(id));
      for (const [slot, id] of Object.entries((p.worn ?? {}) as Record<string, string>)) if (hero.bag.includes(id)) hero.worn[(slot === 'armour' ? 'chest' : slot) as GearSlot] = id;
      hero.setLevel(d.title.level);
      hero.talents.extra = this.moments(d).length;
      hero.talents.load(p.talents);
      hero.unarmed = p.unarmed === true;
      hero.gift = String(p.gift ?? '');
      this.clothes = this.outfit(hero);
      hero.powers.load(p.powers);
      if (typeof p.mana === 'number' && hero.maxMana) hero.mana = Math.min(hero.maxMana, Math.max(0, p.mana));
      if (typeof p.hp === 'number') hero.hp = Math.min(hero.maxHp, Math.max(1, p.hp));
      if (typeof p.potions === 'number') hero.potions = p.potions;
      hero.pack.load(p.pack);
      hero.put(typeof p.x === 'number' ? p.x : map.data.start.x, typeof p.y === 'number' ? p.y : map.data.start.y);
      hero.angle = -Math.PI / 2;
      this.titleScene = null;
      this.stage.zoom(1);
      this.stage.clear();
      this.view?.scenery.dispose();
      const scenery = new Scenery(this.stage, map, this.effects, this.figures, 3, baked);
      this.world = new World(map, d.seed, hero);
      this.view = new View(this.stage, scenery, this.effects, this.figures, this.weaponArt, this.lootArt);
      this.view.onStep = (x, y, power) => this.hear('step', x, y, power);
      if (chapter?.day !== undefined && d.checkpoint === 'start') this.view.sky.day = chapter.day;
      else this.view.sky.day = typeof d.flags.day === 'number' ? d.flags.day : this.view.sky.day;
      const { day: _day, ...told } = d.flags;
      this.flags = { ...told };
      this.talk.close();
      document.body.classList.remove('talking');
      this.rewards.close();
      this.shop.close();
      this.craft.close();
      this.curtain.clear();
      if (chapter) this.director = new Story(this.world, this.screen(), this.flags, d.checkpoint, chapter.run, LINES);
      else {
        const waves = (this.director = new Director(d.area, Number(d.checkpoint) || 0));
        waves.onWave = (n) => this.reach(String(n));
        waves.onDone = (text) => {
          this.reach('0');
          this.hud.moment('news', this.bossDied || t('fight.over'), text);
          this.bossDied = '';
        };
      }
      this.view.missing = this.fetchFigure;
      this.fetching.clear();
      this.tidy(new Set([...things, ...(chapter?.cast ?? []), ...Object.values(chapter?.more ?? {}).flatMap((m) => m?.cast ?? []), ...(chapter?.crowd?.() ?? []), ...(chapter?.late?.() ?? []), ...map.data.objects.map((o) => o.type)]));
      this.openDoors(this.world, this.view);
      this.checkpoint = d;
      // The start of a chapter and of every new area is a checkpoint as well
      if (chapter && !this.show) this.keep('auto', { ...d, savedAt: Date.now() });
      this.fallenIn = 0;
      for (const id of ['interact']) this.touch.setShown(id, false);
      this.hud.portrait(who);
      this.hud.fresh();
      this.view.gripUp = Math.round((13 * measure(who, false).grip) / 0.95);
      this.journal = Journal.load(d.journal);
      this.journal.visit(map.data.id);
      this.explored = this.journal.explored(map.data.id, map.w, map.h);
      this.seenAt = { x: -99, y: -99 };
      this.hud.map.show(map, this.explored);
      const small = p.map as { size?: string; near?: number } | undefined;
      if (small?.size && small.size !== settings.minimap && ['small', 'medium', 'large', 'off'].includes(small.size)) changeSettings({ minimap: small.size as 'medium' });
      if (typeof small?.near === 'number') this.hud.map.level = small.near;
      this.award(d, typeof p.moments === 'number' ? p.moments : hero.talents.extra);
      this.setMode('playing');
      this.music.wheels(0);
      this.music.scene(d.flags.open ? `open_${map.data.id}` : map.data.id);
      if (chapter && d.checkpoint === 'start') this.curtain.shut();
      this.passage.step('map');
      if (!chapter) this.hud.banner(t(`area.${map.data.id}`), t(`area.${map.data.id}.line`), t('banner.checkpoint'));
    } finally {
      if (this.cover === cover) cover.finish();
      else cover.drop();
    }
  }

  /** The great moments behind the hero: each of them gave a talent point. */
  private moments(d: SaveData): string[] {
    const journal = Journal.load(d.journal);
    return momentsOf(d.area, (a) => journal.has(a), Number(d.flags.siege ?? 0), d.flags.open === true);
  }
  /** Gives the point for a moment that has just come, and says so. */
  private award(d: SaveData, before: number): void {
    const T = this.world?.hero.talents;
    const all = this.moments(d);
    if (T) T.extra = all.length;
    for (const name of all.slice(before)) this.hud.moment('news', t('talents.moment'), name);
  }

  /** What the hero was last drawn in. */
  private clothes = '';
  private outfit(hero: Hero): string {
    return JSON.stringify([(dressed(hero.who, hero.worn) as { dress?: unknown }).dress ?? '', hero.who.path]);
  }
  /** Another people's clothes change the hero's figure. It is drawn in the background and swapped when it is ready. */
  private redress(): void {
    const { world: w } = this;
    if (!w || this.outfit(w.hero) === this.clothes) return;
    this.clothes = this.outfit(w.hero);
    void makeFigure(dressed(w.hero.who, w.hero.worn)).then((f) => {
      if (this.world === w) this.figures.hero = f;
    }, showError);
  }

  private hintText(key: string): string {
    const how = { touch: 'touch', keyboard: 'pc', gamepad: 'pad' }[this.input.device];
    return t(`hint.${key}.${how}`, Object.fromEntries((['dodge', 'attack1', 'attack2', 'attack3', 'attack4', 'attack5', 'interact', 'lock', 'potion', 'commandCycle', 'commandUse'] as const).map((a) => [a, glyph(a, this.input, this.pad)])));
  }
  /** Seconds left of a small lesson that comes once, in the middle of a fight. */
  private teaching = 0;
  private blows = 0;
  private teach(w: World): void {
    if (this.teaching > 0 && (this.teaching -= 1 / 60) <= 0) this.curtain.hint(null);
    const h = w.hero;
    if (this.teaching > 0 || w.scene || h.unarmed || !w.inCombat || !(this.director instanceof Story) || this.curtain.hinting) return;
    const lesson = !this.flags.taughtHeavy && this.blows > 6 ? 'heavy' : !this.flags.taughtLock && this.blows > 24 && w.foes().length > 1 ? 'lock' : !this.flags.taughtSpecial && h.powers.special ? 'special' : '';
    if (!lesson) return;
    this.flags[{ heavy: 'taughtHeavy', lock: 'taughtLock', special: 'taughtSpecial' }[lesson as 'lock']] = true;
    this.curtain.hint(this.hintText(lesson));
    this.teaching = 6;
  }

  /** What the story may do to the screen. */
  private screen(): Screen {
    return {
      talk: (lines, over, auto = false) => {
        const { hero } = this.world!;
        this.input.release();
        this.touch.setActive(false);
        document.body.classList.add('talking');
        this.talk.start(lines, { who: hero.who, scores: hero.scores, flags: this.flags }, (chose) => {
          document.body.classList.remove('talking');
          this.touch.setActive(this.mode === 'playing' && !document.body.classList.contains('filming'));
          over();
          // Whatever the player has answered is kept
          if (chose && this.world?.hero.alive) this.reach(this.place());
        }, auto);
      },
      black: (words) => {
        // The way out has begun: nothing in the old place may light the picture again
        if (this.leaving === this.turn) return;
        // A black picture inside a chapter must not last forever either
        if (words !== null && !this.passage.running) this.passage.begin(`black in ${this.world?.map.data.id}`);
        this.curtain.black(words);
      },
      film: (on) => {
        if (this.director instanceof Story) this.director.skipped = false;
        if (on) this.beforeScene();
        this.sceneFor = 0;
        this.curtain.film(on);
        if (this.view) this.view.film = on;
        this.input.release();
        this.touch.setActive(!on && this.mode === 'playing');
      },
      sails: (id, set) => this.view?.scenery.sails(id, set),
      caption: (key) => this.curtain.caption(key ? t(key) : null),
      outro: (over) => this.pullBack(over),
      wheels: (k) => this.music.wheels(k),
      show: (film, over) => this.showFilm(film, over),
      wreck: (id, burn) => this.view?.scenery.wreck(id, burn),
      zoom: (far, seconds) => this.view?.zoom(far, seconds),
      side: (id, over) => {
        this.input.release();
        this.touch.setActive(false);
        this.rewards.show(id, this.world!.hero, (yes) => {
          this.touch.setActive(this.mode === 'playing');
          over(yes);
        });
        this.padMenu.settle();
      },
      shop: (kind, over) => {
        this.input.release();
        this.touch.setActive(false);
        this.shop.show(kind, this.world!.hero, this.flags, () => {
          this.touch.setActive(this.mode === 'playing');
          this.redress();
          this.reach(this.place());
          over();
        }, { area: this.world!.map.data.id, day: this.view?.sky.day ?? 0 });
        this.padMenu.settle();
      },
      craft: (at, over) => {
        this.input.release();
        this.touch.setActive(false);
        this.craft.show(at, this.world!.hero, () => {
          this.touch.setActive(this.mode === 'playing');
          this.redress();
          this.reach(this.place());
          over();
        });
        this.padMenu.settle();
      },
      node: (id, full) => this.view?.scenery.node(id, full),
      atlas: (at, over) => this.openAtlas(at, over),
      redress: () => this.redress(),
      banners: (state, kind) => this.view?.scenery.banners(state, kind),
      alarm: (side) => {
        this.hud.alarm(side, this.flags.open !== true);
        this.music.horn();
      },
      place: (name) => this.hud.where(name),
      ahead: (area) => void this.ahead(area),
      sky: (day, dim = 1, slow = false) => {
        const sky = this.view?.sky;
        if (!sky) return;
        if (slow) [sky.fixed, sky.dim] = [day, dim];
        else sky.set(day, dim);
      },
      hour: (day) => {
        if (this.view) this.view.sky.day = day;
      },
      heart: (k) => this.music.heart(k),
      horn: (far) => (far ? this.music.farHorn() : this.music.horn(0.6)),
      finale: () => this.finale(),
      roar: () => this.music.roar(),
      doors: (id, shut, how) => this.view?.scenery.doors(id, shut, how),
      hint: (key) => {
        this.teaching = 0;
        this.curtain.hint(key ? this.hintText(key) : null);
        if (key === 'move') this.teachControls();
      },
      save: (place, area) => this.reach(place, area),
      go: (area, place, film = false) => {
        // Until the next chapter is written, the story pauses here
        if (!this.plan(area, this.flags.open === true)) {
          this.curtain.black(t('story.next'));
          this.later.in(5.2, () => this.toTitle());
          return;
        }
        this.curtain.black('');
        const save = this.reach(place, area);
        this.passage.begin(`${this.world!.map.data.id} to ${area}/${place}`);
        const turn = (this.leaving = ++this.turn);
        this.later.in(0.95, () => {
          // Back at the title in the meantime? Then that is where the player wants to be
          if (turn !== this.turn) return;
          this.passage.step('fade');
          this.go(save, film);
        });
      },
      end: () => {
        this.curtain.black(t('story.next'));
        this.later.in(5.2, () => this.toTitle());
      },
      gate: (squares) => this.view?.scenery.openGate(squares),
      torn: (k) => this.view && (this.view.scenery.torn = k),
      music: (id) => this.music.scene(id),
      card: (pic, title, line) => this.hud.card(null, t(title), t(line), '#ffd978', pic),
      news: (title, line, loud, done) => {
        this.hud.moment(loud ? 'news loud' : done ? 'news done' : 'news', title, line);
        if (done) this.foley.play('quest');
      },
      move: (id, dx, dy) => this.view?.scenery.move(id, dx, dy),
    };
  }

  /** The war is over. Everything the hero has goes with them into the world as it is a year later. */
  private setFree(from: SaveData = this.snapshot('stone:midstad')): SaveData {
    const save = freed(from);
    this.checkpoint = save;
    try {
      this.saves.write('auto', save);
    } catch {
      this.hud.say(t('save.failed'));
    }
    return save;
  }
  /** The last page: the title falls, then what is still to come, and who made this. */
  private finale(): void {
    this.curtain.shut();
    this.music.scene('credits');
    // From here on "Continue" leads into the open world
    const free = this.setFree();
    const page = (): void => {
      this.setMode('paused');
      this.menus.closeAll();
      this.curtain.clear();
      const paths = ['aeriador', 'reichtonia', 'dwarves', 'sundarians', 'silvacin'].map((id) => h('li', {}, h('b', {}, SIDES[id]!.name), h('span', {}, t('end.developing'))));
      this.menus.plain(
        'theend',
        h('h2', {}, t('end.soon')),
        h('ul', { class: 'paths' }, ...paths),
        h('p', { class: 'last' }, t('end.last')),
        h('div', { class: 'credits' }, h('p', {}, t('end.design')), h('p', {}, t('end.build'))),
        h('div', { class: 'row' }, button(t('end.open'), () => this.go(free), 'crimson'), button(t('end.title'), () => this.toTitle()), button(t('end.load'), () => { this.toTitle(); this.menus.slots('load'); })),
      );
    };
    this.curtain.slam(() => {
      this.music.boom();
      this.input.rumble?.(1, 600);
    }, page);
  }

  /** One of the great films. The world stands still for it, and goes on when it is over. */
  private showFilm(id: FilmId, over: () => void): void {
    const { turn } = this;
    this.beforeScene();
    this.sceneFor = 0;
    const end = (): void => {
      if (this.endFilm !== end || turn !== this.turn) return;
      this.endFilm = null;
      this.music.stopPipes();
      this.curtain.caption(null);
      this.curtain.shut();
      this.projector.drop();
      over();
    };
    this.endFilm = end;
    void this.projector.show(id, () => this.passage.moved()).then((shown) => {
      if (this.endFilm !== end) return;
      // Whoever cannot see it hears no more of it, and the story goes on
      if (!shown) return end();
      this.curtain.black(null);
    });
  }

  /** Tripolis for the last time, then black, then the title with the last swell of the menu music. */
  private pullBack(over: () => void): void {
    this.beforeScene();
    this.sceneFor = 0;
    const S = story.slam;
    const { turn } = this;
    let slam: (() => void) | null = null;
    const end = (): void => {
      if (this.endFilm !== step || turn !== this.turn) return;
      this.endFilm = null;
      over();
    };
    const title = (): void => {
      this.curtain.shut();
      this.projector.drop();
      this.filmClocks.push(this.later.in(S.black, () => {
        slam = this.curtain.slam(() => {
          this.music.boom();
          this.input.rumble?.(1, 600);
        }, end);
      }));
    };
    const step = (skipped: boolean): void => {
      if (!skipped) return title();
      for (const stop of this.filmClocks) stop();
      this.curtain.shut();
      this.music.scene('silence');
      this.projector.drop();
      if (slam) slam();
      else end();
    };
    this.endFilm = step;
    void this.projector.show('tripolis', () => this.passage.moved()).then((shown) => {
      if (this.endFilm !== step) return;
      // The last swell of the music has to meet the title
      this.music.ending('menu', (shown ? this.projector.now!.seconds : 0) + S.black + S.rush);
      if (!shown) return title();
      this.curtain.black(null);
    });
  }

  private snapshot(place: string): SaveData {
    const hero = this.world!.hero;
    // In a house the save stands in front of its door
    const { map } = this.land!;
    const at = this.outside ? { x: this.outside.home.door.x, y: this.outside.home.door.y + 0.35 } : hero;
    if (this.explored) this.journal.share.set(map.data.id, this.explored.share((x, y) => !map.blocks(x, y)));
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      ...(this.saves.admin ? { admin: true as const } : {}),
      title: { name: hero.name, place: this.nameOf(map.data.id), level: hero.level },
      area: map.data.id,
      checkpoint: place,
      seed: this.world!.rng.int(0, 1e9),
      player: { job: hero.job.id, character: copyCharacter(hero.who), x: at.x, y: at.y, hp: Math.round(hero.hp), potions: hero.potions, mana: Math.round(hero.mana), unarmed: hero.unarmed, gift: hero.gift, powers: hero.powers.save(), xp: hero.xp, coins: hero.coins, bag: [...hero.bag], worn: { ...hero.worn }, pack: hero.pack.save(), talents: hero.talents.save(), moments: hero.talents.extra, map: { size: settings.minimap, near: this.hud.map.level } },
      flags: { ...this.flags, day: Number(((this.outside?.view ?? this.view)?.sky.day ?? 0.3).toFixed(3)) },
      journal: this.journal.save(),
    };
  }

  /** A checkpoint: saves by itself and becomes the place to get up after a defeat. With `area` it lies in the next part of the story. */
  private reach(place: string, area?: string): SaveData {
    // Nothing is saved by itself while the hero is in a house
    if (this.outside) return this.checkpoint!;
    const save = this.snapshot(place);
    if (area && area !== save.area) {
      save.area = area;
      save.title.place = this.nameOf(area);
      delete save.player.x;
      delete save.player.y;
    }
    if (save.area === this.world!.map.data.id) {
      this.award(save, this.world!.hero.talents.extra);
      save.player.moments = this.world!.hero.talents.extra;
    }
    // Waking up at a checkpoint should never mean waking up nearly dead.
    save.player.hp = Math.max(Number(save.player.hp), Math.round(this.world!.hero.maxHp * 0.75));
    this.checkpoint = save;
    try {
      this.saves.write('auto', save);
      this.curtain.saved();
    } catch {
      this.hud.say(t('save.failed'));
    }
    return save;
  }

  /** Writes a save and makes no fuss when the browser has no room. */
  private keep(slot: Slot, save: SaveData): void {
    try {
      this.saves.write(slot, save);
    } catch {
      this.hud.say(t('save.failed'));
    }
  }
  private save(slot: Slot): string | null {
    if (!this.world) return t('save.failed');
    if (this.world.inCombat) return t('save.blocked');
    try {
      // In the story a save takes you back to the last checkpoint, with everything you carry
      const save = this.snapshot(this.place());
      this.saves.write(slot, save);
      // So that "Continue" goes on from here as well
      if (slot !== 'auto') this.keep('auto', save);
      return null;
    } catch {
      return t('save.failed');
    }
  }

  /** The checkpoint a save would start at. */
  private place(): string {
    const d = this.outside?.director ?? this.director;
    return d instanceof Story ? d.place : String(d?.finished ? 0 : (d?.wave ?? 0));
  }

  private onPress(a: Action): void {
    if (this.notice) {
      if (a === 'pause') this.notice.close();
      return;
    }
    if (this.gate) return;
    if (this.covered && this.mode === 'playing') {
      if (a === 'pause') (this.rewards.open ? this.rewards : this.craft.open ? this.craft : this.shop).back();
      return;
    }
    if (a === 'debug') this.toggleDebug();
    // A film from the admin menu is the only thing on the screen. This is the way out of it
    if (this.alone && a === 'pause') return this.toTitle();
    const tab = ({ map: 'map', inventory: 'bag', sheet: 'sheet', talents: 'talents', journal: 'quests' } as Partial<Record<Action, Tab>>)[a];
    if (tab) return this.openMenu(tab);
    if (this.mode === 'playing' && this.world && !this.talk.open) {
      if (a === 'mapZoom') this.hud.zoomMap(this.input.device === 'keyboard' ? 1 : 0);
      if (a === 'mapOut') this.hud.zoomMap(-1);
      if (a === 'commandCycle' && !this.world.peace && this.world.crew().length) {
        this.world.nextCommand();
        this.hud.say(t(`command.${this.world.command}`));
      }
      if (a === 'commandUse' && !this.world.peace && this.world.crew().length) this.hud.say(t(this.world.giveCommand() ? `command.${this.world.command}` : 'command.none'));
    }
    if (a !== 'pause') return;
    if (this.mode === 'playing') this.pause();
    else if (!this.menus.back() && this.mode === 'paused') this.resume();
  }

  private pause(): void {
    if (this.mode !== 'playing') return;
    this.setMode('paused');
    this.clicks.play('open');
    this.menus.closeAll();
    this.menus.open('options', this.input.device !== 'touch');
  }

  private resume(): void {
    if (this.closing) {
      const end = this.closing;
      this.closing = null;
      return end();
    }
    if (this.menus.tab) this.clicks.play('close');
    this.menus.closeAll();
    this.chartPage?.dispose();
    this.setMode('playing');
    this.redress();
  }

  private fall(): void {
    this.setMode('fallen');
    const hints = barks.death_hints!;
    this.menus.closeAll();
    this.menus.plain(
      'fallen',
      h('h2', {}, t('fallen.title')),
      h('p', { style: 'margin:0;text-align:center;max-width:460px' }, hints[Math.floor(Math.random() * hints.length)]!),
      h('div', { class: 'row' }, button(t('fallen.again'), () => {
        if (!this.outside) return this.go(this.checkpoint!);
        // Whoever falls in a house gets up in front of its door
        this.menus.closeAll();
        this.goOut(true);
      }, 'crimson'), button(t('fallen.title.quit'), () => this.toTitle(), 'blood')),
    );
  }

  private tick(): void {
    const w = this.world;
    if (!w || (this.mode !== 'playing' && this.mode !== 'fallen')) return;
    // A great film has the stage for itself. Nobody moves until it is over
    if (this.projector.now) {
      this.input.sample();
      return;
    }
    w.god = debug.god;
    if (this.view) w.day = this.view.sky.day;
    if (debug.cooldowns) w.hero.powers.cool[0] = w.hero.powers.cool[1] = w.hero.powers.cool[2] = w.hero.heavyCooldown = 0;
    // The world holds its breath while a spell is chosen
    if (this.picker.open || (this.talk.open && !this.talk.auto) || this.covered) {
      this.input.sample();
      return;
    }
    w.tick(this.input.sample(), this.input.device !== 'keyboard');
    if (this.mode === 'playing') {
      this.director?.tick(w);
      if (this.arriving?.(w)) this.arriving = null;
      if (!this.outside && !w.inCombat) this.households?.tick();
    }
    this.look(w);
    this.music.fight(w.inCombat);
    // A phone that cannot keep up gets a smaller battle, not a slower one
    const share = this.loop.fps / this.loop.target;
    if (share < 0.72 && this.loop.fps < 34 && w.actors.length > 45) w.load = Math.max(0.45, w.load - 0.12 / 60);
    else if (share > 0.9 || this.loop.fps > 48) w.load = Math.min(1, w.load + 0.03 / 60);
    this.ease();
    this.teach(w);
    for (const e of w.events) {
      this.view?.react(e);
      if (this.mode === 'playing') this.listenTo(e, w);
      if (e.type === 'swing' && e.actor === w.hero) this.blows++;
      if (e.type === 'hit' && !e.quiet && this.mode === 'playing') {
        // Every blow is felt in the hands, and a big one shakes them
        const hard = e.amount / w.hero.maxHp;
        if (e.target === w.hero && e.amount > 0) this.pad.rumble(hard > 0.06 ? Math.min(1, 0.35 + hard * 2.4) : 0.22, hard > 0.06 ? 200 : 90);
        else if (e.mine && e.crit) this.pad.rumble(0.4, 90);
      }
      if (e.type === 'roll' && e.actor === w.hero) this.pad.rumble(0.16, 110);
      if (e.type === 'block' && e.actor === w.hero) this.pad.rumble(e.parry ? 0.45 : 0.25, e.parry ? 130 : 80);
      if (e.type === 'stomp' && e.r > 2) this.pad.rumble(0.7, 240);
      if (e.type === 'note') this.hud.say(t(e.key));
      if (e.type === 'menu') this.choose(e.slot);
      if (e.type === 'rest') this.rested();
      if (e.type === 'take' && e.spell && !e.coins) this.hud.card(null, spells.get(e.spell)!.name, t('take.scroll'), '#b494ff', `spell_${e.spell}`);
      if (e.type === 'level') this.hud.flourish();
      if (e.type === 'level') this.hud.moment('level', t('level.title', { n: e.level }), t('level.point', { n: e.health }));
      if (e.type === 'reveal') this.explored?.reveal(e.x, e.y, e.r);
      if (e.type === 'full') this.hud.say(t('bag.fullItem', { what: e.name || t('bag.more'), n: w.hero.pack.used, max: w.hero.pack.size }), 3);
      if (e.type === 'take' && e.good) {
        const g = goods.get(e.good)!;
        this.hud.card(null, g.name, (e.n ?? 1) > 1 ? t('take.many', { n: e.n ?? 1 }) : t('take.good'), rarityColour(g), goodPicture(g));
      }
      if (e.type === 'take' && (e.gear || e.good)) this.crowded(w.hero);
      if (e.type === 'take' && e.kind === 'potion') this.hud.card(null, t('take.potion'), `x${w.hero.potions}`, '#ff8fa0');
      if (e.type === 'take' && e.gear && !e.coins) {
        const kind = gearKind(e.gear);
        this.hud.card(e.gear, e.gear.name, t(e.worn ? 'take.worn' : e.better ? 'take.better' : 'take.bag', { kind }), rarityColour(e.gear));
      }
      if (e.type === 'fallen') this.bossDied = t('fight.defeated', { name: bosses[e.actor.kind]?.title ?? e.actor.name });
    }
    w.events.length = 0;
    if (!w.hero.alive && this.mode === 'playing') {
      this.fallenIn += 1 / 60;
      if (this.fallenIn > 1.5) this.fall();
    }
  }

  /** While somebody speaks the camera comes a little closer, in whole steps, so that every point stays as large as its neighbour. */
  private closer = 0;
  private leaning = false;
  private lean(dt: number): void {
    const { view, stage } = this;
    const want = !!view && this.mode === 'playing' && this.talk.open && !this.talk.auto && !view.film && !this.world!.wallTop;
    this.closer = want ? 0.35 : this.closer - dt;
    if (!view) return void (this.leaning = false);
    if (want && !this.leaning && stage.height === 1 && stage.scale >= 3) {
      this.leaning = true;
      view.zoom(stage.scale / (stage.scale + 1), 0.45);
    } else if (this.leaning && this.closer <= 0 && !want) {
      this.leaning = false;
      if (stage.height < 1) view.zoom(1, 0.4);
    }
  }
  /** Seconds in which the pictures came too slowly. After a while the graphics go down one step, if the player has not chosen them. */
  private slow = 0;
  private ease(): void {
    if (!settings.autoQuality || settings.quality === 'low') return;
    const late = this.loop.fps < Math.min(24, this.loop.target * 0.8);
    this.slow = late ? this.slow + 1 / 60 : Math.max(0, this.slow - 1 / 30);
    if (this.slow < 8) return;
    this.slow = -20;
    changeSettings({ quality: settings.quality === 'high' ? 'medium' : 'low' });
    this.hud.say(t('note.easier'), 3);
  }
  /** Says it once when the bag is nearly full, and again only after it has been emptier. */
  private warned = false;
  private crowded(hero: Hero): void {
    const near = hero.pack.used >= bagRules.almostFull;
    if (near && !this.warned) this.hud.say(t(hero.pack.full ? 'bag.full' : 'bag.almost', { n: hero.pack.used, max: hero.pack.size }), 3.2);
    this.warned = near;
  }

  /** Opens the little menu above an ability button. */
  private choose(slot: 0 | 1): void {
    const w = this.world!;
    const P = w.hero.powers;
    this.picker.show(this.hud.anchor(slot), t(`menu.${P.ids[slot]}`), P.choices(slot), this.input.device === 'gamepad' ? (P.choices(slot).length <= 3 ? ['←', '↑', '→'] : false) : this.input.device !== 'touch', (id) => {
      if (id && this.world === w) P.choose(w, slot, id);
    });
  }

  /** Resting by a fire also makes it the place to get up again. */
  private rested(): void {
    this.reach(this.place());
    this.hud.say(t('note.rested'));
  }

  /** Steps, blows and steel. */
  readonly foley = new Foley(() => this.music.context);
  /** A sound somewhere in the world, as loud as it is near. */
  private hear(id: Noise, x: number, y: number, power = 1): void {
    const h = this.world?.hero;
    if (!h) return;
    const far = Math.hypot(x - h.x, y - h.y);
    this.foley.play(id, far, (x - h.x) / 9, power, id === 'step' ? this.groundAt(x, y) : undefined);
  }
  private groundAt(x: number, y: number): Ground {
    const w = this.world!;
    if (w.hero.riding) return 'wood';
    const c = w.map.cell(x, y);
    return ({ grass: 'grass', field: 'grass', thicket: 'grass', straw: 'grass', road: 'earth', planks: 'wood', sand: 'sand', snow: 'snow', shallow: 'water', carpet: 'earth' } as Partial<Record<string, Ground>>)[c] ?? 'stone';
  }
  /** What can be heard of everything that has just happened. */
  private listenTo(e: World['events'][number], w: World): void {
    const h = w.hero;
    switch (e.type) {
      case 'swing': return this.hear(e.heavy ? 'heavy' : 'swing', e.actor.x, e.actor.y, e.actor === h ? 1 : 0.4);
      case 'hit': return e.quiet || e.amount <= 0 ? undefined : this.hear(e.target === h ? 'hurt' : e.crit ? 'crit' : 'hit', e.x, e.y, e.mine ? 1 : 0.35);
      case 'block': return this.hear(e.parry ? 'parry' : 'block', e.actor.x, e.actor.y);
      case 'work': return this.hear(e.sound as 'chop', e.x, e.y);
      case 'shake': return void (e.boom && this.foley.play('stomp', 0, 0, Math.min(1.6, 0.5 + e.power / 5)));
      case 'danger': return this.hear('danger', e.actor.x, e.actor.y, e.actor.boss ? 1 : 0.6);
      case 'ward': return this.hear('block', e.actor.x, e.actor.y, 0.5);
      case 'roll': return this.hear('roll', e.actor.x, e.actor.y);
      case 'shoot': return this.hear(e.kind === 'note' ? 'sing' : e.kind === 'feather' ? 'heavy' : e.kind === 'arrow' ? 'bow' : e.kind === 'fire' ? 'fire' : 'bolt', e.x, e.y);
      case 'spell': return this.hear('spell', e.x, e.y);
      case 'blast': return this.hear('blast', e.x, e.y, e.big ? 1.4 : 0.8);
      case 'burst': return this.hear('blast', e.x, e.y, 0.7);
      case 'crash': return this.hear('blast', e.x, e.y, 1.4), this.hear('crumble', e.x, e.y);
      case 'death': return e.actor.team === 'demon' ? this.hear('death', e.actor.x, e.actor.y) : undefined;
      case 'stomp': return this.hear('stomp', e.x, e.y, Math.min(1.2, 0.5 + e.r * 0.2));
      case 'splash': return this.hear('splash', e.x, e.y);
      case 'roar': return this.hear('growl', e.actor.x, e.actor.y);
      case 'level': return this.foley.play('level');
      case 'heal': return e.actor === h && e.amount > 3 ? this.foley.play('heal') : undefined;
      case 'take': return this.foley.play(e.coins ? 'coin' : e.kind === 'potion' || e.kind === 'vial' ? 'potion' : 'pickup');
      default:
    }
  }

  /** What nature sounds like here: water, wind, fire, and whoever is awake. */
  readonly nature = new Nature(() => this.music.context);
  private listen(dt: number): void {
    const { world: w, view: v } = this;
    if (!w || !v || this.mode !== 'playing') return this.nature.update(dt, null);
    if (!this.nature.due(dt)) return;
    const outside = !!w.map.data.grow || !!w.map.data.city || !!w.map.data.decor;
    let people = 0;
    for (const a of w.actors) if (a.team === 'folk' && a.alive && Math.hypot(a.x - w.hero.x, a.y - w.hero.y) < 15) people += 0.09;
    this.nature.update(0, { ...v.scenery.around(w.hero.x, w.hero.y), people: v.scenery.theme.ash ? 0 : Math.min(1, people), rain: v.rain, wind: wind.power, night: v.scenery.dark, peace: !v.scenery.theme.ash && !w.inCombat && (!!w.map.data.grow || !!w.map.data.open), outside });
  }

  private draw(alpha: number, dt: number): void {
    this.pad.poll(dt);
    const pad = this.input.device === 'gamepad';
    if (pad && (this.padTime += dt) > 2) document.body.classList.add('nocursor');
    if (this.mode !== 'paused') this.later.tick(dt);
    this.guard(Math.min(dt, 0.25));
    this.curtain.holding(dt, pad ? this.pad.down('b') || this.pad.down('a') : this.mode === 'playing' && this.input.holds('Space', 'Enter'), pad ? t('story.hold.pad', { b: this.pad.label('b') }) : t(this.input.device === 'touch' ? 'story.hold.touch' : 'story.hold.pc'));
    if (this.passage.running) {
      if (this.projector.now || (this.mode === 'playing' && !this.curtain.isDark)) {
        this.passage.step('black');
        this.passage.done();
        this.curtain.late(null);
        this.retried = 0;
      } else if (this.mode !== 'paused') this.passage.tick(dt);
    }
    if (this.projector.now) {
      const still = this.mode === 'paused';
      this.projector.sound.mute(still);
      this.projector.draw(still ? 0 : dt);
      if (this.projector.now?.done) this.endFilm?.(false);
      return;
    }
    this.music.duck(this.talk.open || document.body.classList.contains('filming'));
    this.lean(dt);
    this.listen(dt);
    if (this.hidden) return;
    if (this.dive) {
      // Only the finished picture of the room is moved. It lives on underneath, with fewer pictures of its own
      const pace = this.dive(dt);
      this.owed += dt;
      if (this.hidden || this.owed < pace) return;
      dt = this.owed;
      this.owed = 0;
    }
    if (this.world && this.view) {
      const still = this.mode === 'paused' && !this.dive;
      const held = this.picker.open;
      const talk = (this.talk.open && !this.talk.auto) || this.covered;
      this.view.draw(this.world, still || held || talk || this.dive ? 1 : alpha, still ? 0 : held ? dt * 0.15 : talk ? dt * 0.6 : dt);
      const hero = this.world.hero;
      this.input.aimOrigin = this.stage.toPage(hero.px + (hero.x - hero.px) * alpha, hero.py + (hero.y - hero.py) * alpha, 0.75);
      const told = this.outside?.director ?? this.director;
      if (!this.dive) this.hud.update(this.world, told?.goal ?? '', dt, told instanceof Story ? (this.households?.waiting && told.goal && !this.outside ? [...told.tally, { label: t('tally.waiting'), n: this.households.waiting, tone: 'bad' as const }] : told.tally) : [], told instanceof Story && !this.outside ? told.gauges : []);
    } else this.titleScene?.draw(dt);
    const plan = this.world?.map.data.city;
    if (debug.sections && plan && this.mode !== 'loading') (this.parts ??= new Sections(this.root, plan)).at(this.world!.hero.x, this.world!.hero.y);
    else if (this.parts) {
      this.parts.remove();
      this.parts = null;
    }
    this.fps.textContent = debug.fps ? `${Math.round(this.loop.fps)}/${frameCap() || Math.round(this.loop.target)} fps  ${settings.quality}  x${this.stage.scale}  ${this.world?.actors.length ?? 0} alive` : '';
    this.stage.render();
  }
}

/** Packs the weapon pictures, plain and special, and remembers where the hand holds each one. */
function makeWeapons(): Record<string, WeaponArt> {
  const all = WEAPON_IDS.map((id) => ({ id, picture: weaponPicture(id, 17) }));
  const list: Bytes[] = [];
  const at: { body: number; glow: number | null }[] = [];
  for (const { picture } of all) {
    const glow = glowOf(picture);
    at.push({ body: list.push(picture) - 1, glow: glow ? list.push(glow) - 1 : null });
  }
  const textures = pack(list);
  return Object.fromEntries(
    all.map(({ id, picture: p }, i) => {
      const g = at[i]!.glow;
      return [id, { picture: textures[at[i]!.body]!, glow: g === null ? null : textures[g]!, ax: p.ox / p.w, ay: p.oy / p.h }];
    }),
  );
}

function makeLoot(): LootArt {
  const items = [...gear.values()];
  const spin = [0, 0.5, 1.05, 1.45, 2.09, 2.64];
  const t = pack([...spin.map(coin), vial(false), vial(true), scrollPicture(), ...items.map(gearPicture)]);
  const n = spin.length;
  return { coin: t.slice(0, n), vial: t[n]!, potion: t[n + 1]!, scroll: t[n + 2]!, gear: Object.fromEntries(items.map((g, i) => [g.id, t[n + 3 + i]!])), goods: {} };
}
