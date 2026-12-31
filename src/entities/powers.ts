import { abilities as A, barks, classChoices, looks, need, spells, type Element, type SpellData, type Status } from '../core/data';
import { TICK } from '../core/loop';
import { t } from '../core/strings';
import { afflict, stun } from '../combat/status';
import { modifier } from '../combat/stats';
import type { World } from '../combat/world';
import type { Actor } from './actor';
import type { Hero } from './hero';
import { ATTACK_RULES, specialOf, SPECIALS, type Special } from './specials';

const PEOPLES = A.peoples as Record<string, Record<string, number>>;
const BLOOD = A.bloodlines as Record<string, Record<string, number | string>>;
/** Below this share of health somebody is nearly done: the hero or an enemy. */
const LOW = 0.34;
/** Seconds between two last steps. */
const AGAIN = 120;
const BENDS = A.metamagic.options as { id: string; name: string; text: string; casts: number; blast?: number; damage?: number; haste?: number; speed?: number }[];

/** What a blow is made of and how it was thrown. */
export interface How {
  element?: Element;
  spell?: SpellData | null;
  ranged?: boolean;
  /** A follow-up of another blow, so it does not set off more of them. */
  echo?: boolean;
}
/** What the buttons need to know about an ability. */
export interface SlotView {
  id: string;
  icon: string;
  /** From 1 (just used) to 0 (ready), and the seconds left. */
  cool: number;
  left: number;
  live: boolean;
  count: string;
}
/** 0 and 1 are the class abilities, 2 is the special of the class. */
export type Slot = 0 | 1 | 2;

/** Everything special about one hero: the two class abilities, the gift of their people, and a sorcerer's blood. */
export class Powers {
  readonly ids: readonly [string, string, string];
  /** Seconds until each ability is ready again. */
  readonly cool: [number, number, number] = [0, 0, 0];
  private readonly full: [number, number, number] = [1, 1, 1];
  /** What is switched on right now, and for how many seconds. */
  readonly live = new Map<string, number>();
  /** Holy Smite: charges, and blows toward the next one. */
  charges = 0;
  private blows = 0;
  /** Lay on Hands: what is left in the pool, as a share of full health. */
  pool: number = A.lay_on_hands.pool;
  /** Arcane Recovery works once per rest. */
  rested = true;
  /** Metamagic: how the next spells are bent. */
  bent: { id: string; casts: number } | null = null;
  spell = '';
  readonly book: string[] = [];
  wardIn = 0;
  /** How many of the two abilities are awake. The second one comes in Tripolis. */
  learned = 2;
  /** Clan Fury. */
  stacks = 0;
  private stacksLeft = 0;
  private savedIn = 0;
  /** Seconds until "one more step" works again. */
  lastIn = 0;
  /** Seconds in which a kill still drives the hero on. */
  private momentum = 0;
  private running = 0;
  private runAngle = 0;
  private chargeIn = 0;
  /** Seconds of shooting from above, after a glide. */
  high = 0;
  /** Seconds in which blows out of hiding still surprise. */
  surprise = 0;
  /** Counts refused presses, so the button can shake. */
  denied: [number, number, number, number] = [0, 0, 0, 0];
  /** The special of the class, once the hero is far enough. */
  get special(): Special | null {
    return this.hero.level >= ATTACK_RULES.special ? specialOf(this.hero.who.job) : null;
  }

  constructor(private readonly hero: Hero) {
    const [one, two] = hero.job.abilities;
    this.ids = [one!.id, two!.id, specialOf(hero.who.job).id];
    if (hero.who.job === 'wizard') {
      this.book.push(...A.spellbook.start);
      this.spell = this.book[0]!;
    } else if (hero.who.job === 'sorcerer') this.spell = String(this.line.spell ?? 'ember');
  }

  /** Another bloodline has woken up: another spell comes with it. */
  rebind(): void {
    if (this.hero.who.job === 'sorcerer') this.spell = String(this.line.spell ?? 'ember');
  }

  // ---- Numbers from the data folder ----

  trait(name: string, plain: number): number {
    return PEOPLES[this.hero.who.people]?.[name] ?? plain;
  }
  private get line(): Record<string, number | string> {
    return this.hero.who.job === 'sorcerer' ? (BLOOD[this.hero.who.path] ?? {}) : {};
  }
  private blood(name: string, plain: number): number {
    return Number(this.line[name] ?? plain);
  }
  private mod(stat: 'str' | 'wis' | 'cha' | 'con'): number {
    return modifier(this.hero.scores[stat]);
  }
  /** The element of a dragonborn's ancestor. */
  get ember(): string {
    return this.hero.who.people === 'dragonborn' ? (looks.ancestry[this.hero.who.features.ancestry ?? 0]?.id ?? '') : '';
  }
  private emberFits(kind: Element): boolean {
    const own = { red: ['fire'], white: ['cold'], green: ['poison'], black: ['acid'], blue: ['lightning', 'magic'] }[this.ember];
    return !!own?.includes(kind);
  }

  on(id: string): boolean {
    return this.live.has(id);
  }
  /** How fast swings and casts follow each other. */
  get haste(): number {
    return (this.on('action_surge') ? A.action_surge.haste : 1) * (this.on('reckless_attack') ? A.reckless_attack.haste : 1) * (this.on('innate_sorcery') ? A.innate_sorcery.haste : 1) * (1 + this.stacks * this.trait('hitSpeed', 0));
  }
  get pace(): number {
    return (this.on('action_surge') ? A.action_surge.pace : 1) * (this.on('rage') ? A.rage.pace : 1) * this.blood('pace', 1) * (1 + this.stacks * this.trait('hitSpeed', 0));
  }
  /** How fast abilities come back. */
  get recharge(): number {
    return this.trait('recharge', 1) * (1 + this.hero.talents.gives('recharge') / 100) * (this.hero.inspired > 0 ? A.inspiring_song.recharge : 1) * (this.on('innate_sorcery') ? A.innate_sorcery.recharge : 1);
  }
  get healing(): number {
    return this.trait('healing', 1) * this.blood('healing', 1) * this.hero.talents.more('healing');
  }
  get manaRate(): number {
    return this.trait('manaRegen', 1);
  }
  /** How close demons must come to notice. Less is better. */
  get stealth(): number {
    return this.trait('stealth', 1) * this.blood('stealth', 1);
  }
  get critBonus(): number {
    return this.on('wildsight') ? A.wildsight.crit : 0;
  }
  get surgeChance(): number {
    const own = this.blood('surge', 0);
    return own && own + this.hero.talents.gives('surge') / 100;
  }
  get arc(): number | null {
    return this.on('reckless_attack') ? (A.reckless_attack.arcDegrees * Math.PI) / 180 : null;
  }
  get glide(): number {
    return this.trait('glide', 0);
  }

  /** What every blow of the hero is multiplied with. */
  damage(world: World, how: How): number {
    const h = this.hero;
    let k = 1;
    if (!how.spell) {
      if (this.on('rage')) k *= A.rage.damage * h.talents.more('rage.power');
      if (this.on('reckless_attack')) k *= A.reckless_attack.damage;
    } else k *= (this.on('innate_sorcery') ? A.innate_sorcery.damage : 1) * h.talents.more('spell');
    if (this.momentum > 0) k *= h.talents.more('momentum');
    if (h.hp < h.maxHp * this.trait('bleedingBelow', 0) || h.on.has('bleeding')) k *= this.trait('bleedingDamage', 1);
    if (world.enclosed) k *= this.trait('enclosed', 1);
    if (this.high > 0 && how.ranged) k *= this.trait('highGround', 1);
    if (this.emberFits(how.element ?? 'blow')) k *= this.trait('boost', 1);
    return k;
  }

  /** What the hero takes of a blow, as a share. */
  taken(world: World, kind: Element): number {
    const h = this.hero;
    let k = this.blood('taken', 1) * (h.guarded > 0 ? 0.5 : 1);
    if (this.on('rage')) k *= A.rage.taken;
    if (this.on('reckless_attack')) k *= A.reckless_attack.taken;
    if (h.hp < h.maxHp * LOW) k *= h.talents.less('lastwall');
    if (kind === 'poison') k *= this.trait('poison', 1);
    if (this.emberFits(kind)) k *= this.trait('resist', 1);
    else if (this.ember === 'blue' && kind !== 'blow' && kind !== 'poison') k *= this.trait('resistMagic', 1);
    const near = this.trait('nearFriend', 1);
    if (near < 1 && world.friends().some((f) => f !== h && !f.aloft && Math.hypot(f.x - h.x, f.y - h.y) < 2.6)) k *= near;
    return k;
  }

  /** A goblin is not always where the blow lands. */
  slips(world: World): boolean {
    const chance = this.trait('evade', 0) + this.hero.talents.gives('slip') / 100;
    return chance > 0 && world.rng.chance(chance);
  }

  /** How long something sticks to the hero, as a share. */
  shrugs(world: World, what: Status): number {
    if (what === 'feared') return Math.max(0.2, 1 - this.mod('wis') * 0.12) * this.lantern(this.hero) * (world.god ? 0 : 1);
    if (what === 'poisoned') return Math.max(0.4, 1 - this.mod('con') * 0.08) * this.trait('poison', 1);
    if (what === 'burning') return Math.max(0.5, 1 - this.mod('con') * 0.06);
    return 1;
  }
  /** The Half-Elf's lantern: fear lasts less long for everyone near it. */
  lantern(a: Actor): number {
    const h = this.hero;
    return Math.hypot(a.x - h.x, a.y - h.y) <= this.trait('fearReach', -1) ? this.trait('fear', 1) : 1;
  }

  /** The blow that should have killed. A Sundarian gets up again now and then. */
  cheats(world: World): boolean {
    const last = this.hero.talents.gives('undying');
    if (last && this.lastIn <= 0) {
      this.lastIn = AGAIN;
      this.hero.hp = Math.round((this.hero.maxHp * last) / 100);
      world.emit({ type: 'words', text: t('power.undying'), x: this.hero.x, y: this.hero.y, tone: 'gold' });
      world.emit({ type: 'spell', x: this.hero.x, y: this.hero.y, r: 2.4, element: 'holy', big: true });
      return true;
    }
    const chance = this.trait('saveChance', 0);
    if (!chance || this.savedIn > 0) return false;
    this.savedIn = this.trait('saveEvery', 30);
    if (!world.rng.chance(chance)) return false;
    this.hero.hp = Math.round(this.hero.maxHp * this.trait('saveHeal', 0.25));
    world.emit({ type: 'words', text: t('power.sun'), x: this.hero.x, y: this.hero.y, tone: 'gold' });
    world.emit({ type: 'spell', x: this.hero.x, y: this.hero.y, r: 3, element: 'holy', big: true });
    return true;
  }

  // ---- Every update ----

  tick(world: World): void {
    const rate = TICK * this.recharge;
    this.cool[0] = Math.max(0, this.cool[0] - rate);
    this.cool[1] = Math.max(0, this.cool[1] - rate);
    this.cool[2] = Math.max(0, this.cool[2] - rate);
    this.wardIn = Math.max(0, this.wardIn - rate);
    this.savedIn -= TICK;
    this.lastIn = Math.max(0, this.lastIn - TICK);
    this.momentum = Math.max(0, this.momentum - TICK);
    this.chargeIn -= TICK;
    this.high = Math.max(0, this.high - TICK);
    this.surprise = Math.max(0, this.surprise - TICK);
    if ((this.stacksLeft -= TICK) <= 0) this.stacks = 0;
    for (const [id, left] of this.live) {
      if (left > TICK) this.live.set(id, left - TICK);
      else {
        this.live.delete(id);
        if (id === 'vanish') this.reveal(false);
      }
    }
    if (this.on('inspiring_song')) this.sing(world);
  }

  /** Remembers how long the hero has been running straight, and runs into people if horns allow it. */
  move(world: World, push: number, angle: number, rolling: boolean): void {
    const power = this.trait('charge', 0);
    if (!power) return;
    const h = this.hero;
    const straight = push > 0.9 && Math.cos(angle - this.runAngle) > 0.8;
    this.running = straight ? this.running + TICK : 0;
    if (!straight) this.runAngle = angle;
    if (this.chargeIn > 0 || (!rolling && this.running < this.trait('chargeAfter', 1))) return;
    for (const a of world.foes()) {
      if (a.gap(h.x, h.y) > h.r + 0.3 || Math.cos(Math.atan2(a.y - h.y, a.x - h.x) - angle) < 0.35) continue;
      this.chargeIn = this.trait('chargeEvery', 2);
      this.running = 0;
      world.strike(a, { amount: power + this.mod('str') * this.trait('perStat', 0), x: h.x, y: h.y, knock: this.trait('chargeKnock', 10), by: h });
      stun(world, a, this.trait('chargeStun', 0));
      world.emit({ type: 'stomp', x: a.x, y: a.y, r: 1.4 });
      world.emit({ type: 'shake', power: 3 });
      return;
    }
  }

  private sing(world: World): void {
    const S = A.inspiring_song;
    const h = this.hero;
    for (const a of world.actors) {
      if (!a.alive || Math.hypot(a.x - h.x, a.y - h.y) > S.radius) continue;
      if (a.team === h.team) a.inspired = 0.4;
      // Demons cannot help listening
      else afflict(world, a, 'slowed', 0.4, 0, h);
    }
  }
  /** Moving or fighting ends the song. */
  hush(): void {
    this.live.delete('inspiring_song');
  }

  /** Steps out of hiding. The first blow after it still surprises. */
  reveal(striking: boolean): void {
    if (!this.hero.hidden) return;
    this.hero.hidden = false;
    this.live.delete('vanish');
    if (striking) this.surprise = A.vanish.surprise;
  }

  /** Uses up one bent spell and says how it is bent. */
  bend(): (typeof BENDS)[number] | null {
    if (!this.bent) return null;
    const b = BENDS.find((x) => x.id === this.bent!.id) ?? null;
    if (--this.bent.casts <= 0) this.bent = null;
    return b;
  }

  /** An enemy of the hero has died. */
  killed(): void {
    const G = this.hero.talents;
    if (G.gives('momentum')) this.momentum = 4;
    const less = G.gives('killcool');
    if (less) for (const i of [0, 1, 2] as const) this.cool[i] = Math.max(0, this.cool[i] - less);
  }
  /** What the talents add to one blow, when it is known who it hits. */
  against(target: Actor, how: How, unaware: boolean): number {
    const G = this.hero.talents;
    let k = 1;
    if (target.hp < target.maxHp * LOW) k *= G.more('execute');
    if (unaware) k *= G.more('sneak');
    if (this.hero.fresh > 0 && !how.echo) {
      k *= G.more('riposte');
      this.hero.fresh = 0;
    }
    return k;
  }

  /** Called for every blow of the hero that landed. */
  landed(world: World, target: Actor, dealt: number, how: How): void {
    const h = this.hero;
    if (dealt <= 0 || how.echo) return;
    const max = this.trait('hitStacks', 0);
    if (max) {
      this.stacks = Math.min(max, this.stacks + 1);
      this.stacksLeft = this.trait('hitTime', 3);
    }
    const G = h.talents;
    const drain = (this.blood('drain', 0) + G.gives('drink') / 100) * dealt + (how.spell ? this.blood('perHit', 0) : 0);
    if (drain && h.alive) h.hp = Math.min(h.maxHp, h.hp + drain);
    if (how.spell?.id === 'storm') {
      const next = world.nearestFoe(target, 4, new Set([target.id]));
      if (next) {
        world.emit({ type: 'arc', x: target.x, y: target.y, tx: next.x, ty: next.y, element: 'lightning', straight: false });
        world.strike(next, { amount: dealt * 0.5, x: target.x, y: target.y, knock: 1, by: h, kind: 'lightning' });
      }
    }
    const sticks = (what: string): boolean => !!G.gives(what) && world.rng.chance(G.gives(what) / 100);
    if (how.spell) {
      if (sticks('chill')) afflict(world, target, 'chilled', 2.5, 0, h);
      return;
    }
    if (sticks('venom')) afflict(world, target, 'poisoned', 4, 3 + h.level * 0.4, h);
    if (sticks('bleed')) afflict(world, target, 'bleeding', 4, 3 + h.level * 0.4, h);
    if (this.ids[1] === 'holy_smite') {
      if (this.on('holy_smite')) this.smite(world, target);
      else if (this.charges < A.holy_smite.charges && ++this.blows >= A.holy_smite.hitsPerCharge) {
        this.blows = 0;
        this.charges++;
      }
    }
    if (this.ember && world.rng.chance(this.trait('emberChance', 0))) this.breathe(world, target);
  }

  /** Now and then a dragonborn's blow carries what their ancestor breathed. */
  private breathe(world: World, a: Actor): void {
    const element = ({ red: 'fire', white: 'cold', green: 'poison', black: 'acid', blue: 'lightning' } as const)[this.ember as 'red'] ?? 'fire';
    world.emit({ type: 'spell', x: a.x, y: a.y, r: 0.8, element, big: false });
    if (element === 'fire') afflict(world, a, 'burning', 3, 4, this.hero);
    else if (element === 'cold') afflict(world, a, 'chilled', 2);
    else if (element === 'poison') afflict(world, a, 'poisoned', 4, 3, this.hero);
    else if (element === 'acid') afflict(world, a, 'bleeding', 3, 4, this.hero);
    else stun(world, a, 0.35);
  }

  private smite(world: World, target: Actor): void {
    const S = A.holy_smite;
    this.live.delete('holy_smite');
    world.emit({ type: 'spell', x: target.x, y: target.y, r: S.radius, element: 'holy', big: true });
    world.emit({ type: 'shake', power: 3 });
    const amount = (S.damage + this.mod('cha') * S.perStat) * S.demons * this.hero.talents.more('holy_smite.power');
    for (const a of world.foes()) if (a.gap(target.x, target.y) < S.radius) world.strike(a, { amount: a === target ? amount : amount * 0.6, x: target.x, y: target.y, knock: 5, by: this.hero, kind: 'holy' });
  }

  /** Takes the sure critical hit of Cutthroat, if it is ready. */
  cutthroat(): boolean {
    return this.live.delete('cutthroat');
  }

  // ---- Pressing the buttons ----

  press(world: World, slot: Slot): void {
    const id = this.ids[slot];
    const deny = (key = ''): void => {
      this.denied[slot]++;
      if (key) world.emit({ type: 'note', key });
    };
    if (id === 'spellbook') return world.emit({ type: 'menu', slot: slot as 0 });
    if (id === 'metamagic') return this.cool[slot] > 0 && !this.bent ? deny() : world.emit({ type: 'menu', slot: slot as 0 });
    if (this.cool[slot] > 0) return deny();
    if (slot === 2) return this.unleash(world, deny);
    const rules = (A as unknown as Record<string, { cooldown?: number; mana?: number }>)[id]!;
    if ((rules.mana ?? 0) > this.hero.mana && this.hero.maxMana > 0 && id !== 'arcane_recovery') return deny('note.noMana');
    const problem = this.use(world, id);
    if (problem !== null) return deny(problem);
    if (id !== 'arcane_recovery') this.hero.mana = Math.max(0, this.hero.mana - (this.hero.maxMana > 0 ? (rules.mana ?? 0) : 0));
    this.cool[slot] = this.full[slot] = (rules.cooldown ?? 0) * this.hero.talents.less(`${id}.cool`);
    world.emit({ type: 'power', id, actor: this.hero });
  }

  /** The special of the class. */
  private unleash(world: World, deny: (key?: string) => void): void {
    const h = this.hero;
    const s = this.special;
    if (!s) return deny();
    const mana = h.maxMana > 0 ? (s.mana ?? 0) : 0;
    if (mana > h.mana) return deny('note.noMana');
    h.mana -= mana;
    this.cool[2] = this.full[2] = s.cooldown * h.talents.less('special.cool');
    this.reveal(true);
    h.pose('power', 0.35);
    h.begin(SPECIALS[s.id]!(world, h, h.power * h.might('special')));
    world.emit({ type: 'power', id: s.id, actor: h });
  }

  /** Does the thing. Returns null when it worked, or the note that says why it did not. */
  private use(world: World, id: string): string | null {
    const h = this.hero;
    switch (id) {
      case 'second_wind':
        if (h.hp >= h.maxHp) return 'note.unhurt';
        h.mend(world, h.maxHp * A.second_wind.heal, A.second_wind.time);
        h.pose('power', 0.7);
        return null;
      case 'action_surge':
      case 'wildsight':
      case 'innate_sorcery':
        this.live.set(id, A[id].lasts * h.talents.more(`${id}.time`));
        h.pose('power', 0.45);
        return null;
      case 'rage':
        this.live.set(id, A.rage.lasts * h.talents.more('rage.time'));
        h.say(world.rng.pick(barks.rage ?? []), 1.6);
        world.emit({ type: 'roar', actor: h });
        h.pose('power', 0.55);
        return null;
      case 'reckless_attack':
        this.live.set(id, A.reckless_attack.lasts * h.talents.more('reckless_attack.time'));
        return null;
      case 'lay_on_hands': {
        if (this.pool <= 0.005) return 'note.poolEmpty';
        // The most hurt friend within reach, or yourself
        const who = this.mostHurt(world, A.lay_on_hands.reach);
        if (!who) return 'note.unhurt';
        const share = Math.min(this.pool, A.lay_on_hands.heal, (who.maxHp - who.hp) / h.maxHp);
        this.pool -= share;
        world.heal(who, share * h.maxHp * this.healing * h.talents.more('lay_on_hands.power'));
        h.pose('power', 0.4);
        return null;
      }
      case 'holy_smite':
        if (this.on(id)) return '';
        if (this.charges <= 0) return 'note.noCharge';
        this.charges--;
        this.live.set(id, A.holy_smite.ready);
        return null;
      case 'cutthroat':
        this.live.set(id, A.cutthroat.ready);
        return null;
      case 'vanish':
        this.live.set(id, A.vanish.lasts * h.talents.more('vanish.time'));
        h.hidden = true;
        for (const a of world.foes()) {
          if (a.boss) continue;
          a.alert = false;
          a.brain?.interrupt?.(a, world);
        }
        return null;
      case 'animal_companion':
        if (!world.pet?.brain?.order) return '';
        return world.pet.brain.order(world.pet, world, world.aimed(h, h.angle, 12, 60) ?? world.nearestFoe(h, 9));
      case 'arcane_recovery':
        if (!this.rested) return 'note.needRest';
        if (h.mana >= h.maxMana * 0.95) return 'note.manaFull';
        this.rested = false;
        h.mana = Math.min(h.maxMana, h.mana + h.maxMana * A.arcane_recovery.mana * h.talents.more('arcane_recovery.power'));
        h.pose('power', 0.4);
        return null;
      case 'channel_divinity': {
        const C = A.channel_divinity;
        h.pose('power', 0.5);
        world.emit({ type: 'spell', x: h.x, y: h.y, r: C.radius, element: 'holy', big: true });
        world.emit({ type: 'shake', power: 3.5 });
        for (const a of world.foes()) {
          if (a.gap(h.x, h.y) > C.radius) continue;
          world.strike(a, { amount: (C.damage + this.mod('wis') * C.perStat) * h.talents.more('channel_divinity.power'), x: h.x, y: h.y, knock: 3, by: h, kind: 'holy' });
          afflict(world, a, 'feared', C.fear, 0, h);
        }
        return null;
      }
      case 'healing_word': {
        const W = A.healing_word;
        const who = this.mostHurt(world, W.reach);
        if (!who) return 'note.unhurt';
        if (who !== h) world.emit({ type: 'arc', x: h.x, y: h.y, tx: who.x, ty: who.y, element: 'holy', straight: true });
        world.heal(who, (W.heal + this.mod('wis') * W.perStat) * this.healing);
        h.pose('power', 0.3);
        return null;
      }
      case 'inspiring_song':
        this.live.set(id, A.inspiring_song.lasts * h.talents.more('inspiring_song.time'));
        return null;
      case 'vicious_mockery': {
        const V = A.vicious_mockery;
        const who = world.aimed(h, h.angle, V.reach, 80) ?? world.nearestFoe(h, V.reach);
        if (!who) return 'note.noTarget';
        h.say(world.rng.pick(barks.insults ?? []), 3);
        world.emit({ type: 'arc', x: h.x, y: h.y, tx: who.x, ty: who.y, element: 'magic', straight: true });
        world.strike(who, { amount: (V.damage + this.mod('cha') * V.perStat) * h.talents.more('vicious_mockery.power'), x: h.x, y: h.y, knock: 2, by: h, kind: 'magic' });
        afflict(world, who, 'weakened', V.time, V.weaken, h, V.hits);
        stun(world, who, V.stun);
        h.pose('power', 0.35);
        return null;
      }
      default:
        return '';
    }
  }

  private mostHurt(world: World, reach: number): Actor | null {
    const h = this.hero;
    let best: Actor | null = null;
    let share = 0.985;
    for (const a of world.friends()) {
      if (a.aloft || Math.hypot(a.x - h.x, a.y - h.y) > reach || a.hp / a.maxHp >= share) continue;
      share = a.hp / a.maxHp;
      best = a;
    }
    return best;
  }

  /** What the little menu above the button offers. */
  choices(slot: Slot): { id: string; icon: string; name: string; text: string; now: boolean }[] {
    if (this.ids[slot] === 'spellbook') return this.book.map((id) => ({ id, icon: `spell_${id}`, name: need(spells, id, 'spells.csv').name, text: need(spells, id, 'spells.csv').text, now: id === this.spell }));
    if (this.ids[slot] === 'metamagic') return BENDS.map((b) => ({ id: b.id, icon: `bend_${b.id}`, name: b.name, text: b.text, now: this.bent?.id === b.id }));
    return [];
  }

  /** Something was picked from that menu. */
  choose(world: World, slot: Slot, id: string): void {
    const h = this.hero;
    if (this.ids[slot] === 'metamagic') {
      const M = A.metamagic;
      const b = BENDS.find((x) => x.id === id);
      if (!b || this.cool[slot] > 0) return;
      if (h.mana < M.mana) return world.emit({ type: 'note', key: 'note.noMana' });
      h.mana -= M.mana;
      this.bent = { id, casts: b.casts + h.talents.gives('metamagic.casts') };
      this.cool[slot] = this.full[slot] = M.cooldown * h.talents.less('metamagic.cool');
      world.emit({ type: 'power', id: 'metamagic', actor: h });
      return;
    }
    if (!this.book.includes(id)) return;
    if (id !== 'ward') {
      this.spell = id;
      return;
    }
    // The ward is spoken at once, and the spell in hand stays
    const s = need(spells, 'ward', 'spells.csv');
    if (this.wardIn > 0) return world.emit({ type: 'note', key: 'note.wardLater' });
    const mana = s.mana * h.talents.less('thrift');
    if (h.mana < mana) return world.emit({ type: 'note', key: 'note.noMana' });
    h.mana -= mana;
    this.wardIn = s.cooldown;
    h.shell = Math.round(h.power * s.power * 1.6 * h.talents.more('ward.power'));
    h.shellLeft = s.statusTime;
    h.pose('power', 0.4);
    world.emit({ type: 'power', id: 'ward', actor: h });
  }

  learn(id: string): boolean {
    if (this.hero.who.job !== 'wizard' || this.book.includes(id) || !spells.get(id)?.book) return false;
    this.book.push(id);
    return true;
  }

  /** A campfire or a bed: everything that needs rest comes back. */
  rest(): void {
    this.pool = A.lay_on_hands.pool;
    this.rested = true;
    this.charges = Math.max(this.charges, 1);
    this.cool[0] = this.cool[1] = this.cool[2] = this.wardIn = 0;
  }

  view(slot: Slot): SlotView {
    const id = this.ids[slot];
    const left = this.cool[slot];
    let count = '';
    let icon = id;
    let live = this.on(id);
    let cool = this.full[slot] > 0 ? left / this.full[slot] : 0;
    if (id === 'holy_smite') {
      count = String(this.charges);
      if (!this.charges && !live) cool = 1 - this.blows / A.holy_smite.hitsPerCharge;
    } else if (id === 'lay_on_hands') count = `${Math.round(this.pool * 100)}%`;
    else if (id === 'arcane_recovery') cool = this.rested ? 0 : 1;
    else if (id === 'spellbook') icon = `spell_${this.spell}`;
    else if (id === 'metamagic' && this.bent) {
      icon = `bend_${this.bent.id}`;
      count = String(this.bent.casts);
      live = true;
      cool = 0;
    } else if (id === 'animal_companion') icon = this.hero.who.path === 'hawk' ? 'hawk' : 'wolf';
    // A button stays bright while its power runs
    if (live) cool = 0;
    return { id, icon, cool: Math.max(0, Math.min(1, cool)), left: id === 'metamagic' && this.bent ? 0 : left, live, count };
  }

  save(): Record<string, unknown> {
    return { learned: this.learned, cool: this.cool.map((c) => Math.round(c)), charges: this.charges, pool: Number(this.pool.toFixed(3)), rested: this.rested, last: Math.round(this.lastIn), spell: this.spell, book: [...this.book] };
  }
  load(value: unknown): void {
    if (!value || typeof value !== 'object') return;
    const v = value as Record<string, unknown>;
    const n = (x: unknown, low: number, high: number, plain: number): number => (Number.isFinite(Number(x)) ? Math.min(high, Math.max(low, Number(x))) : plain);
    if (Array.isArray(v.cool)) for (const i of [0, 1, 2] as const) this.cool[i] = this.full[i] = n(v.cool[i], 0, 200, 0);
    this.learned = n(v.learned, 1, 2, 2);
    this.charges = n(v.charges, 0, A.holy_smite.charges, 0);
    this.pool = n(v.pool, 0, A.lay_on_hands.pool, A.lay_on_hands.pool);
    this.rested = v.rested !== false;
    this.lastIn = n(v.last, 0, AGAIN, 0);
    if (Array.isArray(v.book)) for (const id of v.book) this.learn(String(id));
    if (this.book.includes(String(v.spell)) && v.spell !== 'ward') this.spell = String(v.spell);
  }
}

/** The colours of a sorcerer's blood, for light around the hero. */
export const bloodColours = (path: string): number[] => (classChoices.sorcerer!.options.find((o) => o.id === path)?.colours ?? []).map((c) => parseInt(c, 16));
