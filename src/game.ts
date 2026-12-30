import { glowOf, pack } from './art/atlas';
import type { Bytes } from './art/atlas';
import { makeEffects, type EffectArt } from './art/effects';
import { FIGURES, makeFigure, type Figure } from './art/figures';
import { measure, portrait } from './art/hero';
import { Music } from './audio/music';
import { WEAPON_IDS, weaponPicture } from './art/people';
import { World } from './combat/world';
import { weapon } from './combat/stats';
import { copyCharacter, plainCharacter, readCharacter, weaponOf, type Character } from './core/character';
import { barks, bosses, enemies, gear, spells, weapons, type GearSlot } from './core/data';
import { coin, gearPicture, scrollPicture, vial } from './art/loot';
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
import { View, type LootArt, type WeaponArt } from './render/view';
import { CHAPTERS, LINES } from './story/chapters';
import { Director } from './story/director';
import { Story, type Screen } from './story/story';
import type { Flags } from './story/talk';
import { debug, DebugMenu } from './ui/debug';
import { bagPage, gearKind, rarityColour } from './ui/bag';
import { Creator } from './ui/creator';
import { Curtain } from './ui/curtain';
import { button, h, toast } from './ui/dom';
import { Hud, pictureCanvas } from './ui/hud';
import { icon } from './ui/icons';
import { Menus } from './ui/menus';
import { Picker } from './ui/picker';
import { TalkBox } from './ui/talkbox';
import { TouchControls } from './ui/touch';
import { GameMap } from './world/map';
import { mapData } from './world/maps';

type Mode = 'title' | 'loading' | 'playing' | 'paused' | 'fallen';

/** Ready-made heroes for a quick look at one place from the title screen. */
const READY: [string, string, 'm' | 'f'][] = [['fighter', 'reichtonian', 'm'], ['ranger', 'brandari', 'f'], ['wizard', 'lowell', 'm']];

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
  readonly music = new Music();
  readonly root = document.getElementById('ui')!;
  mode: Mode = 'title';
  world: World | null = null;
  /** Sends in the waves of a practice place, or tells the story. */
  director: Director | Story | null = null;

  private readonly touch: TouchControls;
  private readonly menus: Menus;
  private readonly debugMenu: DebugMenu;
  private readonly loop: Loop;
  private readonly hud: Hud;
  private readonly corner: HTMLElement;
  private readonly picker = new Picker(document.getElementById('ui')!);
  private readonly curtain = new Curtain(document.getElementById('ui')!, () => {
    if (this.director instanceof Story) this.director.skipped = true;
  });
  readonly talk = new TalkBox(document.getElementById('ui')!);
  private flags: Flags = {};
  private readonly fps = h('div', { class: 'fps' });
  private view: View | null = null;
  private titleScene: TitleScene | null = null;
  private effects!: EffectArt;
  private weaponArt: Record<string, WeaponArt> = {};
  private lootArt: LootArt | null = null;
  private readonly figures: Record<string, Figure> = {};
  private checkpoint: SaveData | null = null;
  private creator: Creator | null = null;
  private fallenIn = 0;
  private bossDied = '';

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.touch = new TouchControls(this.input);
    this.hud = new Hud(this.input, this.touch);
    this.corner = h('div', { class: 'corner' }, h('button', { class: 'btn icon-btn', 'aria-label': t('bag.title'), onclick: () => this.openBag() }, icon('bag')), h('button', { class: 'btn icon-btn', 'aria-label': t('pause.title'), onclick: () => this.pause() }, icon('menu')));
    this.root.append(this.hud.el, this.touch.el, this.corner, this.fps, h('div', { class: 'rotate' }, t('rotate')));
    this.menus = new Menus({
      root: this.root,
      saves: this.saves,
      newGame: () => this.create(),
      places: () => PLACES.map((p) => ({ name: t(`area.${p.id}`), go: () => this.chooseWeapon(p.id) })),
      load: (d) => this.go(d),
      save: (slot) => this.save(slot),
      resume: () => this.resume(),
      bag: () => bagPage(this.world!.hero),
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
      places: () => [...Object.values(CHAPTERS).map((c) => ({ id: c.area, name: t(`area.${c.area}`), ready: true })), ...PLACES.map((p) => ({ id: p.id, name: t(`area.${p.id}`), ready: true }))],
      goTo: (id) => this.go(this.fresh(this.world?.hero.who ?? plainCharacter(), id)),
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
    this.picker.close();
    this.music.muffle(mode === 'paused' || mode === 'fallen');
    this.input.release();
    this.input.enabled = mode === 'playing';
    this.touch.setActive(mode === 'playing');
    this.corner.style.display = mode === 'playing' ? '' : 'none';
    this.hud.show(mode === 'playing' || mode === 'paused' || mode === 'fallen');
  }

  private toTitle(): void {
    this.world = this.view = null;
    this.director = null;
    this.talk.close();
    this.curtain.clear();
    this.stage.clear();
    this.titleScene = new TitleScene(this.stage, this.effects);
    this.setMode('title');
    this.music.scene('title');
    this.menus.title();
  }

  private openBag(): void {
    if (this.mode !== 'playing') return;
    this.setMode('paused');
    this.menus.closeAll();
    this.menus.bag();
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
    return { version: SAVE_VERSION, savedAt: Date.now(), title: { name: who.name || t('trial.name'), place: t(`area.${p.area}`), level: 1 }, area: p.area, checkpoint: String(p.wave), seed: Math.floor(Math.random() * 1e9), player: { job: who.job, character: copyCharacter(who) }, flags: {} };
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
      const who = readCharacter(d.player.character, String(d.player.job ?? 'fighter'));
      who.name ||= d.title.name;
      const jobs: [string, () => Promise<Figure>][] = Object.values(FIGURES).filter((f) => !this.figures[f.id]).map((f) => [f.id, () => makeFigure(f.id)]);
      jobs.push(['hero', () => makeFigure(who)]);
      const chapter = CHAPTERS[d.area];
      for (const id of chapter?.cast ?? []) if (!this.figures[id]) jobs.push([id, () => makeFigure(id)]);
      this.talk.prepare(chapter?.speakers ?? []);
      let ready = 0;
      await Promise.all(
        jobs.map(async ([id, make]) => {
          this.figures[id] = await make();
          fill.style.transform = `scaleX(${++ready / jobs.length})`;
        }),
      );
      if (!Object.keys(this.weaponArt).length) this.weaponArt = makeWeapons();
      this.lootArt ??= makeLoot();

      const map = new GameMap(mapData(d.area));
      const hero = new Hero(who);
      const p = d.player;
      hero.xp = Number(p.xp) || 0;
      hero.coins = Number(p.coins) || 0;
      // Gear that no longer exists in the data folder is left behind quietly
      hero.bag = (Array.isArray(p.bag) ? p.bag.map(String) : []).filter((id) => gear.has(id));
      for (const [slot, id] of Object.entries((p.worn ?? {}) as Record<string, string>)) if (hero.bag.includes(id)) hero.worn[slot as GearSlot] = id;
      hero.setLevel(d.title.level);
      hero.unarmed = p.unarmed === true;
      hero.powers.load(p.powers);
      if (typeof p.mana === 'number' && hero.maxMana) hero.mana = Math.min(hero.maxMana, Math.max(0, p.mana));
      if (typeof p.hp === 'number') hero.hp = Math.min(hero.maxHp, Math.max(1, p.hp));
      if (typeof p.potions === 'number') hero.potions = p.potions;
      hero.put(typeof p.x === 'number' ? p.x : map.data.start.x, typeof p.y === 'number' ? p.y : map.data.start.y);
      hero.angle = -Math.PI / 2;
      this.titleScene = null;
      this.stage.clear();
      const scenery = new Scenery(this.stage, map, this.effects, this.figures, 3);
      this.world = new World(map, d.seed, hero);
      this.view = new View(this.stage, scenery, this.effects, this.figures, this.weaponArt, this.lootArt);
      this.view.sky.day = typeof d.flags.day === 'number' ? d.flags.day : this.view.sky.day;
      const { day: _day, ...told } = d.flags;
      this.flags = { ...told };
      this.talk.close();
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
      this.checkpoint = d;
      this.fallenIn = 0;
      for (const id of ['interact', 'command']) this.touch.setShown(id, false);
      this.hud.portrait(who);
      this.view.gripUp = Math.round((13 * measure(who, false).grip) / 0.95);
      this.hud.drawMapBase(map);
      this.setMode('playing');
      this.music.scene(map.data.id);
      if (chapter && d.checkpoint === 'start') this.curtain.shut();
      if (!chapter) this.hud.banner(t(`area.${map.data.id}`), t(`area.${map.data.id}.line`), t('banner.checkpoint'));
    } finally {
      cover.remove();
    }
  }

  /** What the story may do to the screen. */
  private screen(): Screen {
    const pc = (): string => (this.input.device === 'touch' ? 'touch' : 'pc');
    return {
      talk: (lines, over) => {
        const { hero } = this.world!;
        this.input.release();
        this.touch.setActive(false);
        this.talk.start(lines, { who: hero.who, scores: hero.scores, flags: this.flags }, () => {
          this.touch.setActive(this.mode === 'playing');
          over();
        });
      },
      black: (words) => this.curtain.black(words),
      film: (on) => {
        if (this.director instanceof Story) this.director.skipped = false;
        this.curtain.film(on);
        if (this.view) this.view.film = on;
        this.input.release();
        this.touch.setActive(!on && this.mode === 'playing');
      },
      sails: (id, set) => this.view?.scenery.sails(id, set),
      hint: (key) => this.curtain.hint(key ? t(`hint.${key}.${pc()}`) : null),
      save: (place) => this.reach(place),
      go: (area, place) => {
        // Until the next chapter is written, the story pauses here
        if (!CHAPTERS[area]) {
          this.curtain.black(t('story.next'));
          setTimeout(() => this.toTitle(), 5200);
          return;
        }
        this.curtain.black('');
        const save = this.snapshot(place);
        save.area = area;
        save.title.place = t(`area.${area}`);
        delete save.player.x;
        delete save.player.y;
        setTimeout(() => this.go(save), 950);
      },
      end: () => {
        this.curtain.black(t('story.next'));
        setTimeout(() => this.toTitle(), 5200);
      },
      gate: (squares) => this.view?.scenery.openGate(squares),
      torn: (k) => this.view && (this.view.scenery.torn = k),
      music: (id) => this.music.scene(id),
      news: (title, line) => this.hud.moment('news', title, line),
      move: (id, dx, dy) => this.view?.scenery.move(id, dx, dy),
    };
  }

  private snapshot(place: string): SaveData {
    const hero = this.world!.hero;
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      title: { name: hero.name, place: t(`area.${this.world!.map.data.id}`), level: hero.level },
      area: this.world!.map.data.id,
      checkpoint: place,
      seed: this.world!.rng.int(0, 1e9),
      player: { job: hero.job.id, character: copyCharacter(hero.who), x: hero.x, y: hero.y, hp: Math.round(hero.hp), potions: hero.potions, mana: Math.round(hero.mana), unarmed: hero.unarmed, powers: hero.powers.save(), xp: hero.xp, coins: hero.coins, bag: [...hero.bag], worn: { ...hero.worn } },
      flags: { ...this.flags, day: Number((this.view?.sky.day ?? 0.3).toFixed(3)) },
    };
  }

  /** A checkpoint: saves by itself and becomes the place to get up after a defeat. */
  private reach(place: string): void {
    const save = this.snapshot(place);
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
      // In the story a save takes you back to the last checkpoint, with everything you carry
      this.saves.write(slot, this.snapshot(this.place()));
      return null;
    } catch {
      return t('save.failed');
    }
  }

  /** The checkpoint a save would start at. */
  private place(): string {
    const d = this.director;
    return d instanceof Story ? d.place : String(d?.finished ? 0 : (d?.wave ?? 0));
  }

  private onPress(a: Action): void {
    if (a === 'debug') this.debugMenu.toggle();
    if (a === 'inventory') {
      if (this.mode === 'playing') this.openBag();
      else if (this.mode === 'paused' && this.root.querySelector('.bagpanel')) this.menus.back() || this.resume();
    }
    if (a !== 'pause' || this.talk.open) return;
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
    if (debug.cooldowns) w.hero.powers.cool[0] = w.hero.powers.cool[1] = 0;
    // The world holds its breath while a spell is chosen
    if (this.picker.open || this.talk.open) {
      this.input.sample();
      return;
    }
    w.tick(this.input.sample(), this.input.device === 'touch');
    if (this.mode === 'playing') this.director?.tick(w);
    this.music.fight(w.inCombat);
    for (const e of w.events) {
      this.view?.react(e);
      if (e.type === 'note') this.hud.say(t(e.key));
      if (e.type === 'menu') this.choose(e.slot);
      if (e.type === 'rest') this.rested();
      if (e.type === 'take' && e.spell && !e.coins) this.hud.card(null, spells.get(e.spell)!.name, t('take.scroll'), '#b494ff', `spell_${e.spell}`);
      if (e.type === 'level') this.hud.moment('level', t('level.title', { n: e.level }), t('level.gain', { n: e.health }));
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

  /** Opens the little menu above an ability button. */
  private choose(slot: 0 | 1): void {
    const w = this.world!;
    const P = w.hero.powers;
    this.picker.show(this.hud.anchor(slot), t(`menu.${P.ids[slot]}`), P.choices(slot), this.input.device !== 'touch', (id) => {
      if (id && this.world === w) P.choose(w, slot, id);
    });
  }

  /** Resting by a fire also makes it the place to get up again. */
  private rested(): void {
    this.reach(this.place());
    this.hud.say(t('note.rested'));
  }

  private draw(alpha: number, dt: number): void {
    if (this.world && this.view) {
      const still = this.mode === 'paused';
      const held = this.picker.open;
      const talk = this.talk.open;
      this.view.draw(this.world, still || held || talk ? 1 : alpha, still ? 0 : held ? dt * 0.15 : talk ? dt * 0.6 : dt);
      const hero = this.world.hero;
      this.input.aimOrigin = this.stage.toPage(hero.px + (hero.x - hero.px) * alpha, hero.py + (hero.y - hero.py) * alpha, 0.75);
      this.hud.update(this.world, this.director?.goal ?? '', dt);
    } else this.titleScene?.draw(dt);
    this.fps.textContent = debug.fps ? `${Math.round(this.loop.fps)} fps  ${settings.quality}  x${this.stage.scale}  ${this.world?.actors.length ?? 0} alive` : '';
    this.stage.render();
  }
}

/** Packs the weapon pictures, plain and special, and remembers where the hand holds each one. */
function makeWeapons(): Record<string, WeaponArt> {
  const all = WEAPON_IDS.map((id) => ({ id, picture: weaponPicture(id, 17) }));
  // A better weapon comes in every shape of its family: found steel becomes an axe for whoever fights with axes
  for (const g of gear.values()) {
    if (g.slot !== 'weapon') continue;
    for (const p of new Set([...weapons.values()].filter((w) => w.family === g.fits).map((w) => w.picture))) all.push({ id: `${g.id}/${p}`, picture: weaponPicture(p, 17, g.colour) });
  }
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
  return { coin: t.slice(0, n), vial: t[n]!, potion: t[n + 1]!, scroll: t[n + 2]!, gear: Object.fromEntries(items.map((g, i) => [g.id, t[n + 3 + i]!])) };
}
