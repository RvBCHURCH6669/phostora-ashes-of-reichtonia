import { STRIKE, WINDUP } from '../art/skeleton';
import { peopleOf, plainCharacter, scoresOf, weaponOf, type Character } from '../core/character';
import { abilities, BONUSES, classes, gear, GEAR_SLOTS, levels, loot, need, placesFor, spells, tuning, type Bonus, type ClassData, type GearData, type GearSlot, type Element, type Scores, type SpellData, type WeaponData } from '../core/data';
import { ATTACKS, type Intent } from '../core/input';
import { TICK } from '../core/loop';
import { clamp, SQUASH, turnTo } from '../core/space';
import type { Drop } from '../combat/loot';
import { cast } from '../combat/spells';
import { afflict, stun } from '../combat/status';
import { levelFor, maxHealth, maxMana, maxStamina, modifier, weapon, weaponDamage, worth } from '../combat/stats';
import { bagRules } from '../core/items';
import type { World } from '../combat/world';
import { Actor } from './actor';
import { Pack } from './pack';
import { Powers, type How } from './powers';
import { ATTACK_RULES as R, type Act } from './specials';
import { Talents } from './talents';

const RAD = Math.PI / 180;

/** The player's character. */
export class Hero extends Actor {
  level = 1;
  xp = 0;
  scores: Scores;
  stamina: number;
  maxStamina: number;
  mana: number;
  maxMana: number;
  weapon: WeaponData;
  /** The weapon the class learns first. A weapon in the hand may be of another kind. */
  own: WeaponData;
  /** What the hero carries for somebody else. It makes every step slower. */
  load: '' | 'arrows' | 'wounded' | 'dead' | 'torch' = '';
  coins = 0;
  /** Empty hands: the story has not given out a weapon yet. */
  unarmed = false;
  /** Everything carried, by id. What is worn stays in the bag too. */
  bag: string[] = [];
  worn: Partial<Record<GearSlot, string>> = {};
  /** The sum of everything worn. */
  bonus = Object.fromEntries(BONUSES.map((b) => [b, 0])) as Record<Bonus, number>;
  potions: number = tuning.potion.start;
  potionCooldown = 0;
  dodgeCooldown = 0;
  blocking = false;
  /** How far through the current swing, from 1 down to 0, and which way it goes. */
  swing = 0;
  swingDir = 1;
  swingTime = 0.2;
  wantDodge = 0;
  /** 0 is the weapon in the hand, 1 is the weapon put away. In a peaceful place it stays away. */
  sheath = 0;

  private attackCooldown = 0;
  private combo = 0;
  private comboLeft = 0;
  private staminaDelay = 0;
  private rolling = 0;
  private rollAngle = 0;
  private rollTime: number = tuning.dodge.time;
  private takeoff = { x: 0, y: 0 };
  /** Health on its way: from a potion, or a deep breath. */
  private mends: { left: number; rate: number }[] = [];
  /** Holding still for a moment while an ability starts. */
  private posing = 0;
  private still = '';
  private strikeIn = -1;
  /** A press that came a moment too early: which attack, and how long it still counts. */
  private want: { slot: number; left: number } | null = null;
  /** The blow under way is a heavy one. */
  private heavy = false;
  /** Seconds until the heavy blow that is being drawn back comes down, or below zero. */
  private drawing = -1;
  private drawn = 1;
  /** Seconds until the next heavy blow, and how many that were. */
  heavyCooldown = 0;
  heavyFull = 1;
  /** Whom the hero keeps in sight. */
  lock: Actor | null = null;
  /** How far the body has turned on the spot, for a blade storm. */
  spin = 0;
  /** Seconds in which half of every blow glances off. */
  guarded = 0;
  /** Specials that go on for a while. */
  private readonly acts: Act[] = [];
  begin(act: Act): void {
    this.acts.push(act);
  }
  /** From 0 to 1: how far a heavy blow is drawn back. */
  get drawback(): number {
    return this.drawing >= 0 ? 1 - this.drawing / this.drawn : 0;
  }
  /** Seconds after a roll in which the next blow counts as the first one. */
  fresh = 0;
  /** Seconds left of holding a steady ray. */
  steady = 0;

  /** The lasting gift of the people the hero stands with, or empty. */
  gift = '';
  /** "Highland or Lowland, we all stand on the same land": friends close to the hero take less. */
  sheltered(a: Actor): boolean {
    return this.gift === 'same_land' && a !== this && this.alive && Math.hypot(a.x - this.x, a.y - this.y) < tuning.sameLand.radius;
  }

  readonly job: ClassData;
  readonly powers: Powers;
  readonly pack: Pack;
  readonly talents: Talents;

  constructor(readonly who: Character) {
    const job = need(classes, who.job, 'classes.csv');
    super('hero', 'hero', who.name, 'hero', 1, tuning.hero.radius * peopleOf(who).size, 0, 1.2, job.armour);
    this.job = job;
    this.scores = scoresOf(who);
    this.weapon = this.own = weapon(weaponOf(who));
    this.maxHp = this.hp = this.healthNow();
    this.maxStamina = this.stamina = maxStamina(this.scores);
    this.maxMana = this.mana = maxMana(job, this.scores);
    this.powers = new Powers(this);
    this.pack = new Pack(this);
    this.talents = new Talents(this);
  }

  /** A plain hero of a class, for tests and quick visits. */
  static make(job: string, name: string): Hero {
    return new Hero({ ...plainCharacter(job), name });
  }

  private healthNow(): number {
    return Math.round(maxHealth(this.job, this.level, this.scores) * (1 + peopleOf(this.who).health / 100));
  }

  get isRolling(): boolean {
    return this.rolling > 0;
  }

  setLevel(n: number): void {
    this.level = clamp(Math.round(n), 1, levels.length);
    this.xp = Math.max(this.xp, levels[this.level - 1]!);
    if (levelFor(this.xp) !== this.level) this.xp = levels[this.level - 1]!;
    this.refresh();
    this.hp = this.maxHp;
  }

  /** Something good to eat, a sharp edge, a hot drink: it helps for some minutes. One at a time of each kind. */
  readonly fed = new Map<string, { left: number; bonus: Partial<Record<Bonus, number>> }>();
  private digest(world: World): void {
    for (const [id, m] of this.fed) if ((m.left -= TICK) <= 0) {
      this.fed.delete(id);
      this.refresh();
      world.emit({ type: 'note', key: 'note.mealOver' });
    }
  }
  /** Works out the numbers again after a new level or new gear. */
  refresh(): void {
    for (const b of BONUSES) this.bonus[b] = GEAR_SLOTS.reduce((n, s) => n + (this.worn[s] ? need(gear, this.worn[s]!, 'gear.csv').bonus[b] : 0), 0) + this.talents.gives(b) + [...this.fed.values()].reduce((n, m) => n + (m.bonus[b] ?? 0), 0);
    const hand = this.worn.weapon ? need(gear, this.worn.weapon, 'gear.csv') : null;
    this.weapon = hand?.weapon ? weapon(hand.weapon) : this.own;
    this.edge = hand?.element || null;
    this.maxHp = Math.max(1, this.healthNow() + this.bonus.health);
    this.maxStamina = maxStamina(this.scores) + this.bonus.stamina;
    this.maxMana = this.job.castingStat ? maxMana(this.job, this.scores) + this.bonus.mana : 0;
    this.armour = this.job.armour + this.bonus.armour / 100;
    this.hp = Math.min(this.hp, this.maxHp);
    this.stamina = Math.min(this.stamina, this.maxStamina);
    this.mana = Math.min(this.mana, this.maxMana);
  }

  /** Experience. Enough of it and the hero grows stronger on the spot, wounds and all. */
  /** The story may hold back a level until its moment comes. 0 means it does not. */
  cap = 0;
  learn(world: World, xp: number): void {
    this.xp += xp;
    if (this.cap && this.level >= this.cap && this.level < levels.length) this.xp = Math.min(this.xp, levels[this.level]! - 1);
    while (this.level < levels.length && this.xp >= levels[this.level]!) {
      const before = this.maxHp;
      this.level++;
      this.refresh();
      this.refill();
      world.emit({ type: 'level', level: this.level, health: this.maxHp - before });
    }
  }

  /** Nobody comes to a great battle weaker than this. */
  atLeast(world: World, level: number): void {
    if (this.level < level) this.learn(world, levels[level - 1]! - this.xp);
  }

  /** Another fighting style, bloodline or animal. */
  repath(world: World, path: string): void {
    this.who.path = path;
    this.own = weapon(weaponOf(this.who));
    this.powers.rebind();
    this.talents.count();
    this.refresh();
    if (this.who.job === 'ranger') world.callPet();
  }
  /** The points were spent anew. */
  rescore(): void {
    this.scores = scoresOf(this.who);
    this.refresh();
    this.refill();
  }
  /** What the weapon in the hand leaves in a wound besides steel. */
  private edge: Element | null = null;
  /** Whether somebody of this class can use such a thing at all. */
  mayUse(g: GearData): boolean {
    if (!g.made) return g.fits === 'any' || g.fits === this.own.family;
    const C = bagRules.classes[this.who.job as keyof typeof bagRules.classes];
    if (g.category === 'weapons') return C.subs.includes(g.sub) || (g.hands === 1 && C.subs.includes(`${g.sub}1`));
    return !g.cut || C.cuts.includes(g.cut);
  }
  canWear(g: GearData): boolean {
    return g.level <= this.level && this.mayUse(g);
  }
  /** Puts something on, or takes it off. Returns false when the bag has no room for what comes off. */
  wear(id: string | null, slot: GearSlot): boolean {
    if (!id && this.worn[slot] && this.pack.full) return false;
    const g = id ? need(gear, id, 'gear.csv') : null;
    // Two hands on one weapon leave none for a shield, and the other way round
    const off = this.worn.offhand ? need(gear, this.worn.offhand, 'gear.csv') : null;
    const now = this.worn.weapon ? need(gear, this.worn.weapon, 'gear.csv') : null;
    if (slot === 'weapon' && g?.made && g.hands === 2 && off?.sub === 'shield') delete this.worn.offhand;
    if (slot === 'offhand' && g?.sub === 'shield' && now?.made && now.hands === 2) delete this.worn.weapon;
    // One piece cannot be in two places
    if (id) for (const s of GEAR_SLOTS) if (this.worn[s] === id) delete this.worn[s];
    if (id) this.worn[slot] = id;
    else delete this.worn[slot];
    this.refresh();
    return true;
  }
  /** True when this piece beats the one worn now. */
  betters(g: GearData): boolean {
    return placesFor(g).some((s) => {
      const now = this.worn[s];
      return !now || worth(g) > worth(need(gear, now, 'gear.csv'));
    });
  }

  /** Whether there is room for what lies there. Coins, vials and spells never need any. */
  accepts(d: Drop): boolean {
    if (d.kind === 'potion') return this.pack.fits('potion') > 0;
    if (d.good) return this.pack.fits(d.good) > 0;
    if (!d.gear || this.bag.includes(d.gear.id)) return true;
    return !this.pack.full || (this.canWear(d.gear) && placesFor(d.gear).some((s) => !this.worn[s]));
  }
  /** Picks something up off the ground. */
  take(world: World, d: Drop): void {
    let worn = false;
    let better = false;
    let coins = 0;
    if (d.kind === 'coin') coins = d.n ?? 1;
    else if (d.kind === 'potion') this.pack.give('potion');
    else if (d.good) {
      const n = this.pack.give(d.good, d.n ?? 1);
      // Whatever did not fit stays where it is
      if (n < (d.n ?? 1)) world.drops.push({ ...d, n: (d.n ?? 1) - n, age: 0, held: true });
    }
    else if (d.kind === 'vial') {
      const amount = Math.max(1, Math.round(this.maxHp * loot.vialHeal));
      this.hp = Math.min(this.maxHp, this.hp + amount);
    } else if (d.kind === 'scroll' && d.spell) {
      if (!this.powers.learn(d.spell)) coins = loot.duplicateCoins;
    } else if (d.gear) {
      if (this.bag.includes(d.gear.id)) coins = loot.duplicateCoins;
      else {
        better = this.betters(d.gear);
        this.pack.store(d.gear.id, true);
        // An empty place on the body is filled at once. Swapping is the player's choice.
        const free = this.canWear(d.gear) ? placesFor(d.gear).find((s) => !this.worn[s]) : undefined;
        if (free) {
          this.wear(d.gear.id, free);
          worn = true;
        }
      }
    }
    this.coins += coins;
    world.emit({ type: 'take', kind: d.kind, gear: d.gear, worn, better, coins, spell: d.spell, good: d.good, n: d.n });
  }

  /** Health that comes back over some seconds. */
  mend(world: World, given: number, seconds: number, medicine = false): void {
    const amount = given * (medicine ? 1 + this.talents.gives('potion') / 100 : 1);
    this.mends.push({ left: amount, rate: amount / seconds });
    world.emit({ type: 'heal', actor: this, amount: Math.round(Math.min(amount, this.maxHp - this.hp)) });
  }

  /** Strikes a pose for a moment, unless the feet are moving. */
  pose(clip: string, seconds: number): void {
    this.still = clip;
    this.posing = seconds;
    this.play(clip, 1, true);
  }

  /** By the fire. Wounds close, and everything that needs rest comes back. */
  rest(world: World): void {
    this.refill();
    this.on.clear();
    this.powers.rest();
    if (world.pet) world.pet.hp = world.pet.maxHp;
    world.emit({ type: 'rest' });
  }

  refill(): void {
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.mana = this.maxMana;
  }

  control(world: World, given: Intent, touch: boolean): void {
    const T = tuning;
    // Where nobody fights, aiming only turns the hero. No swings, no spells, no raised shield.
    const peace = world.peace;
    const intent = peace ? { ...given, block: false } : given;
    this.sheath = clamp(this.sheath + (peace ? TICK / T.sheathe.away : -TICK / T.sheathe.draw), 0, 1);
    if (this.led) return;
    this.wx = this.wy = 0;
    const P = this.powers;
    P.tick(world);
    this.posing -= TICK;
    if (this.fed.size) this.digest(world);
    this.attackCooldown -= TICK * P.haste * (1 + this.talents.gives('haste') / 100);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - TICK);
    this.heavyCooldown = Math.max(0, this.heavyCooldown - TICK * P.haste * (1 + this.talents.gives('haste') / 100));
    this.guarded -= TICK;
    this.fresh -= TICK;
    for (let i = this.acts.length - 1; i >= 0; i--) if (this.acts[i]!.next().done) this.acts.splice(i, 1);
    this.watchLock(world);
    this.potionCooldown = Math.max(0, this.potionCooldown - TICK);
    this.wantDodge = Math.max(0, this.wantDodge - TICK);
    if ((this.comboLeft -= TICK) <= 0) this.combo = 0;
    this.swing = Math.max(0, this.swing - TICK / this.swingTime);
    this.steady -= TICK;
    this.staminaDelay -= TICK;
    if (this.staminaDelay <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + T.hero.staminaRegen * (1 + (this.talents.gives('stamina') + (this.maxMana ? 0 : this.talents.gives('regen'))) / 100) * TICK);
    if (this.maxMana) this.mana = Math.min(this.maxMana, this.mana + T.hero.manaRegen * P.manaRate * (1 + this.talents.gives('regen') / 100) * TICK);
    for (const m of this.mends) {
      const step = Math.min(m.left, m.rate * TICK);
      m.left -= step;
      this.hp = Math.min(this.maxHp, this.hp + step);
    }
    this.mends = this.mends.filter((m) => m.left > 0.01);

    const fear = this.on.get('feared');
    if (fear && this.rolling <= 0) {
      // Legs decide now. It passes quickly.
      this.blocking = false;
      this.strikeIn = this.drawing = -1;
      this.want = null;
      this.swing = 0;
      P.hush();
      world.flee(this, fear.from ?? { x: this.x, y: this.y - 1 }, T.hero.speed * 0.8);
      return;
    }

    const mx = intent.move.x;
    const my = intent.move.y;
    const push = Math.min(1, Math.hypot(mx, my));
    const moveAngle = Math.atan2(my / SQUASH, mx);
    const pressed = ATTACKS.findIndex((a) => intent.pressed.has(a));
    // The aim turns the hero, and with sticks the way they walk. Whom they have locked eyes with comes before both
    if (intent.aim) this.angle = Math.atan2(intent.aim.y / SQUASH, intent.aim.x);
    else if (push > 0.1) this.angle = moveAngle;
    if (intent.pressed.has('lock')) this.toggleLock(world);
    if (this.lock) this.angle = Math.atan2(this.lock.y - this.y, this.lock.x - this.x);
    if (pressed >= 0 && !this.lock && touch && !peace) this.angle = this.assist(world, this.angle, !intent.aim);

    if (intent.pressed.has('potion')) this.drink(world);
    if (intent.pressed.has('dodge')) this.wantDodge = 0.15;
    if (!this.unarmed && !peace && pressed >= 0) {
      // The class abilities answer at once. A blow waits its turn for a moment
      if (pressed < 2) this.want = { slot: pressed, left: R.buffer };
      else if (pressed === 2) P.press(world, 0);
      else if (pressed === 3 && P.learned > 1) P.press(world, 1);
      else if (pressed === 4 && P.special) P.press(world, 2);
    }
    if (this.want && (this.want.left -= TICK) < 0) this.want = null;
    const use = intent.pressed.has('interact') ? world.use : null;
    if (use && !use.hold && world.time - world.usedAt > 0.1) {
      world.usedAt = world.time;
      use.act();
    }
    if (push > 0.1 || ((pressed === 0 || pressed === 1 || pressed === 4) && !peace) || intent.block) P.hush();
    if (this.wantDodge > 0 && this.rolling <= 0 && this.dodgeCooldown <= 0) this.roll(world, push > 0.1 ? moveAngle : this.angle);

    if (this.rolling > 0) {
      const k = 1 - this.rolling / this.rollTime;
      const wings = P.glide;
      const speed = ((T.dodge.distance * (wings || 1)) / this.rollTime) * (wings ? 1 : 1.5 - k) * (1 + modifier(this.scores.dex) * T.dodge.perDexterity);
      this.wx = Math.cos(this.rollAngle) * speed;
      this.wy = Math.sin(this.rollAngle) * speed;
      if (wings) this.z = Math.sin(Math.min(1, k) * Math.PI) * 1.3;
      const t = this.rollTime - this.rolling;
      this.untouchable = t >= T.dodge.safeFrom && t <= T.dodge.safeTo;
      this.rolling -= TICK;
      P.move(world, 1, this.rollAngle, true);
      if (this.rolling <= 0) this.touchdown(world);
      return;
    }

    // With an enemy in the eye the shield comes up by itself between two blows
    const wary = !!this.lock && this.swing <= 0 && this.drawing < 0 && this.sinceBlow > 0.4 && this.lock.gap(this.x, this.y) < 5 && this.stamina > this.maxStamina * 0.2;
    this.sinceBlow += TICK;
    this.guardUp = Math.max(0, this.guardUp - TICK);
    this.looks.push(this.angle);
    if (this.looks.length > Hero.LOOKS) this.looks.shift();
    this.holding = intent.block && !peace && this.blockChance > 0;
    this.blocking = (intent.block || wary || this.guardUp > 0) && !peace && !this.unarmed && this.weapon.shield && this.stamina > 0;
    if (this.strikeIn >= 0 && (this.strikeIn -= TICK) < 0) this.cut(world);
    if (this.drawing >= 0 && (this.drawing -= TICK) < 0) this.release(world);
    if (this.want && !this.unarmed && this.drawing < 0 && this.attackCooldown <= 0) {
      const { slot } = this.want;
      if (slot === 0) {
        this.want = null;
        this.attack(world);
      } else if (this.heavyCooldown <= 0) {
        this.want = null;
        this.draw(world);
      } else if (this.heavyCooldown > this.want.left) {
        this.want = null;
        P.denied[3]++;
      }
    }
    P.move(world, push, moveAngle, false);

    const busy = this.swing > 0 || this.attackCooldown > 0.1;
    const speed = T.hero.speed * (1 + (this.bonus.speed + peopleOf(this.who).speed) / 100) * P.pace * push * (this.load === 'wounded' ? 0.55 : this.load === 'torch' ? 0.66 : this.load ? 0.82 : 1) * (this.blocking ? (intent.block ? T.block.moveSpeed : 0.8) : this.drawing >= 0 ? 0.45 : busy ? T.hero.attackMoveSpeed : 1);
    if (push > 0.1) {
      this.wx = Math.cos(moveAngle) * speed;
      this.wy = Math.sin(moveAngle) * speed;
      // Walking away from the aim plays the steps backwards.
      const back = Math.cos(turnTo(this.angle, moveAngle)) < -0.2 ? -1 : 1;
      // A light push of the stick is a walk, a full one a run
      const runs = !this.blocking && !this.load && back > 0 && speed > T.hero.speed * 0.72;
      this.play(this.blocking ? 'guardwalk' : runs ? 'run' : 'walk', back * Math.max(0.6, speed / T.hero.speed));
    } else if (P.on('inspiring_song')) this.play('song');
    else if (this.steady > 0) this.play('cast');
    else if (this.posing > 0) this.play(this.still);
    else if (this.drawing >= 0) {
      this.play('attack', 1);
      this.clipT = Math.min(this.clipT, WINDUP);
    } else if (this.swing > 0) this.play('attack', 1);
    else this.play(this.blocking ? 'guard' : 'idle');
  }

  private sinceBlow = 9;
  /** With sticks a blow leans toward whoever is meant: the closest one in front, or the one right beside. */
  private assist(world: World, angle: number, wide: boolean): number {
    const reach = this.weapon.kind === 'melee' ? 4.2 : this.weapon.reach;
    let best = Infinity;
    let out = angle;
    for (const a of world.actors) {
      if (a.team !== 'demon' || !a.alive || a.shy) continue;
      const d = a.gap(this.x, this.y);
      if (d > reach) continue;
      const off = turnTo(angle, Math.atan2(a.y - this.y, a.x - this.x));
      const most = wide ? (d < 2.6 ? Math.PI : (R.lock.assist * 2 * Math.PI) / 180) : tuning.combat.aimAssistDegrees * RAD;
      if (Math.abs(off) > most) continue;
      const score = Math.abs(off) * 2.2 + d * 0.6;
      if (score < best) [best, out] = [score, angle + off];
    }
    return out;
  }
  /** Locks eyes with the closest enemy in front, or lets go. */
  toggleLock(world: World): void {
    if (this.lock) {
      this.lock = null;
      return;
    }
    this.lock = world.aimed(this, this.angle, R.lock.reach, 75) ?? world.nearestFoe(this, R.lock.reach);
    if (!this.lock) world.emit({ type: 'note', key: 'note.noTarget' });
  }
  private watchLock(world: World): void {
    const a = this.lock;
    if (!a) return;
    if (a.alive && !a.gone && !a.untouchable && Math.hypot(a.x - this.x, a.y - this.y) < R.lock.lose && !world.scene) return;
    // The next one, if there is one close by
    this.lock = world.scene || a.alive ? null : world.nearestFoe(this, R.lock.next);
  }

  /** The end of a roll or a glide. Nobody lands in lava: the wings carry a little further, or back. */
  private touchdown(world: World): void {
    this.untouchable = this.ghost = false;
    this.fresh = 2;
    if (!this.powers.glide) return;
    if (world.map.blocks(this.x, this.y)) {
      if (this.gliding && this.rollTime < 1.2) {
        this.rollTime += 0.1;
        this.rolling = 0.1;
        this.ghost = true;
        return;
      }
      this.put(this.takeoff.x, this.takeoff.y);
    }
    this.gliding = false;
    this.z = 0;
    this.powers.high = this.powers.trait('highTime', 0);
    world.emit({ type: 'stomp', x: this.x, y: this.y, r: 0.5 });
  }

  private roll(world: World, angle: number): void {
    const T = tuning.dodge;
    const free = this.powers.on('action_surge');
    const breath = T.stamina * this.talents.less('roll');
    if (this.stamina < breath && !free) {
      this.wantDodge = 0;
      world.emit({ type: 'note', key: 'note.noStamina' });
      return;
    }
    this.spend(breath);
    this.wantDodge = 0;
    this.rollTime = this.powers.glide ? this.powers.trait('glideTime', T.time) : T.time;
    this.gliding = this.powers.glide > 0;
    this.takeoff = { x: this.x, y: this.y };
    this.powers.hush();
    this.rolling = this.rollTime;
    this.rollAngle = angle;
    this.dodgeCooldown = T.cooldown;
    this.ghost = true;
    this.blocking = false;
    this.swing = 0;
    this.strikeIn = this.drawing = -1;
    this.angle = angle;
    this.play('roll', 1, true);
    world.emit({ type: 'roll', actor: this });
  }

  private spend(stamina: number): void {
    if (this.powers.on('action_surge')) return;
    this.stamina = Math.max(0, this.stamina - stamina);
    this.staminaDelay = tuning.hero.staminaDelay;
  }

  /** Out of the bag, with the game standing still: no waiting for the last one. */
  drinkNow(world: World): void {
    this.potionCooldown = 0;
    this.drink(world);
  }
  private drink(world: World): void {
    if (this.potionCooldown > 0 || this.hp >= this.maxHp) return;
    if (this.powers.on('rage')) {
      world.emit({ type: 'note', key: 'note.raging' });
      return;
    }
    if (this.potions <= 0) {
      world.emit({ type: 'note', key: 'note.noPotions' });
      return;
    }
    this.potions--;
    this.potionCooldown = tuning.potion.cooldown;
    this.mend(world, this.maxHp * tuning.potion.heal, tuning.potion.time, true);
  }

  /** The spell in hand: the one chosen from the book, or the one in the blood. Anyone else holding a staff throws fire. */
  get spell(): SpellData | null {
    return this.weapon.family === 'staff' ? need(spells, this.powers.spell || 'fire', 'spells.csv') : null;
  }

  /** The light blow: quick, cheap, and stronger with the third in a row. */
  private attack(world: World): void {
    const w = this.weapon;
    const L = R.light;
    const spell = this.spell;
    const mana = (spell?.mana ?? w.mana) * this.talents.less('thrift');
    if (mana > this.mana && this.maxMana > 0) {
      this.attackCooldown = 0.3;
      world.emit({ type: 'note', key: 'note.noMana' });
      return;
    }
    if (this.maxMana > 0) this.mana -= mana;
    this.powers.reveal(true);
    this.heavy = false;
    this.sinceBlow = 0;
    this.combo = (this.combo % 3) + 1;
    const wait = L.wait[this.combo - 1]!;
    if (spell) {
      const done = cast(world, this, spell, false);
      this.attackCooldown = done.cooldown;
      this.comboLeft = done.cooldown + L.chain;
      this.swingTime = done.swing;
      if (done.steady) {
        this.steady = 0.22;
        return;
      }
    } else if (w.kind === 'melee') {
      // Quick weapons take less breath for each blow. Nobody is ever too tired for a light one
      const breath = L.stamina * w.cooldown;
      if (this.stamina > breath) this.spend(breath);
      this.attackCooldown = w.cooldown * wait;
      this.comboLeft = this.attackCooldown + L.chain;
      this.swingDir = -this.swingDir;
      this.swingTime = 0.2 / Math.min(1.5, this.powers.haste);
      this.strikeIn = 0.06;
      world.emit({ type: 'swing', actor: this, angle: this.angle, dir: this.swingDir, reach: w.reach, heavy: false });
      if (this.combo === 3 && this.who.job === 'cleric') this.prayer(world);
    } else {
      this.attackCooldown = w.cooldown;
      this.comboLeft = this.attackCooldown + L.chain;
      this.swingTime = 0.2;
      this.loose(world, 'arrow', 'blow', this.power * L.damage[this.combo - 1]! * this.might('light'), w.knock, w.shotSpeed, w.reach, 0);
    }
    this.swing = 1;
    this.play('attack', 1, true);
  }

  /** Draws back for a heavy blow. It costs breath, and there is no going back but a roll. */
  private draw(world: World): void {
    const w = this.weapon;
    const H = R.heavy[w.kind === 'bolt' ? 'fire' : w.kind];
    const spell = this.spell;
    const mana = (spell?.mana ?? 0) * ('mana' in H ? H.mana : 0) * this.talents.less('thrift');
    if (mana > this.mana && this.maxMana > 0) return world.emit({ type: 'note', key: 'note.noMana' });
    if (H.stamina > this.stamina && !this.powers.on('action_surge')) return world.emit({ type: 'note', key: 'note.noStamina' });
    if (this.maxMana > 0) this.mana -= mana;
    this.spend(H.stamina);
    this.drawing = this.drawn = H.windup / Math.min(1.6, this.powers.haste);
    this.heavyCooldown = this.heavyFull = H.cooldown;
    this.sinceBlow = 0;
    this.swingDir = 1;
    this.play('attack', 1, true);
  }
  /** And lets it go. */
  private release(world: World): void {
    const w = this.weapon;
    this.powers.reveal(true);
    this.heavy = true;
    this.combo = 0;
    this.swing = 1;
    this.sinceBlow = 0;
    this.play('attack', 1, true);
    this.clipT = STRIKE;
    const spell = this.spell;
    if (spell) {
      const done = cast(world, this, spell, spell.blast > 0 && spell.kind === 'shot');
      this.attackCooldown = Math.max(R.heavy.fire.again, done.cooldown * 0.8);
      this.swingTime = 0.3;
      if (done.steady) this.steady = 0.3;
      // Rays and chains do not burst: they simply come twice as strong
      if (!(spell.blast > 0 && spell.kind === 'shot')) cast(world, this, spell, false);
      return;
    }
    if (w.kind === 'melee') {
      this.attackCooldown = w.cooldown * 1.25;
      this.swingTime = 0.28;
      this.strikeIn = 0.02;
      world.emit({ type: 'swing', actor: this, angle: this.angle, dir: this.swingDir, reach: w.reach * R.heavy.melee.reach, heavy: true });
      this.kx += Math.cos(this.angle) * 4;
      this.ky += Math.sin(this.angle) * 4;
      if (this.who.job === 'cleric') this.prayer(world);
      return;
    }
    const A = R.heavy.arrow;
    this.attackCooldown = w.cooldown * 1.2;
    this.swingTime = 0.26;
    this.loose(world, 'arrow', 'blow', this.power * A.damage * this.might('heavy'), w.knock * A.knock, w.shotSpeed * A.speed, w.reach * 1.1, 0);
    const s = world.shots.at(-1)!;
    s.through = A.pierce;
    s.big = true;
  }
  /** What talents add to one of the five attacks. */
  might(what: 'light' | 'heavy' | 'special'): number {
    return 1 + this.talents.gives(what) / 100;
  }

  private loose(world: World, kind: 'arrow' | 'bolt', element: Element, damage: number, knock: number, speed: number, reach: number, blast: number): void {
    const a = this.angle;
    const x = this.x + Math.cos(a) * 0.6;
    const y = this.y + Math.sin(a) * 0.6;
    world.shots.push({ kind, element, spell: null, x, y, px: x, py: y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, left: reach / speed, damage, knock, by: this, team: 'hero', blast, big: false });
    world.emit({ type: 'shoot', x, y, angle: a, kind, element });
  }

  /** The third swing of a cleric's mace throws a bolt of holy light. */
  private prayer(world: World): void {
    const B = abilities.holy_bolt;
    if (this.mana < B.mana) return;
    this.mana -= B.mana;
    this.loose(world, 'bolt', 'holy', this.power * B.power * this.talents.more('holy_bolt.power'), 2, B.speed, B.reach, B.blast);
  }

  /** Weapon damage with everything worn counted in. */
  get power(): number {
    return weaponDamage(this.weapon, this.scores, this.job.castingStat) * (1 + this.bonus.damage / 100);
  }

  /** The blade reaches everyone inside the arc in front of the hero. */
  private cut(world: World): void {
    const w = this.weapon;
    const { heavy } = this;
    const T = tuning;
    const H = R.heavy.melee;
    const reach = w.reach * (heavy ? H.reach : 1);
    const arc = this.powers.arc ?? w.arc * (heavy ? H.arc : 1);
    const times = heavy ? H.damage * this.might('heavy') : R.light.damage[Math.max(0, this.combo - 1)]! * this.might('light');
    for (const a of world.actors) {
      if ((a.team !== 'demon' && a.team !== 'wild') || !a.alive || a.high || a.gap(this.x, this.y) > reach) continue;
      const gap = a.gap(this.x, this.y);
      const off = Math.abs(turnTo(this.angle, Math.atan2(a.y - this.y, a.x - this.x)));
      const inArc = off < arc / 2 + Math.asin(clamp(a.r / Math.max(a.r, Math.hypot(a.x - this.x, a.y - this.y)), 0, 1)) + (a.length > 0 ? 0.5 : 0);
      if (!inArc && gap > 0.1) continue;
      if (!world.map.clearPath(this, a)) continue;
      this.land(world, a, this.power * times, w.knock * (heavy ? H.knock : 1), this.x, this.y);
      world.pause(heavy ? T.feel.heavy : T.feel.light);
      if (heavy) {
        world.emit({ type: 'shake', power: 1.8 });
        // A heavy blow knocks the wind out of anybody who is not a giant
        if (!a.boss && a.r < 0.8) stun(world, a, H.stagger);
      }
    }
  }

  /** A blow from the hero: adds critical hits, the bonus for striking the unaware, and everything the hero can do. */
  land(world: World, target: Actor, damage: number, knock: number, x: number, y: number, how: How = {}): void {
    const P = this.powers;
    const sure = !how.spell && P.cutthroat();
    const crit = sure || world.rng.chance(tuning.hero.critChance + this.bonus.crit / 100 + P.critBonus);
    const unaware = !target.alert || P.surprise > 0;
    const sneak = unaware ? 1 + tuning.hero.sneakBonus + (this.who.job === 'rogue' ? abilities.sneak.rogue : 0) : 1;
    const times = sure ? abilities.cutthroat.critDamage * this.talents.more('cutthroat.power') : crit ? tuning.hero.critDamage : 1;
    if (this.edge && !how.element && !how.spell) how = { ...how, element: this.edge };
    const dealt = world.strike(target, { amount: damage * P.damage(world, how) * P.against(target, how, unaware) * sneak * times, x, y, knock, by: this, crit, kind: how.element, pierce: sure });
    this.bite(world, target, dealt, how);
    if (sure) afflict(world, target, 'bleeding', abilities.cutthroat.bleedTime, abilities.cutthroat.bleed, this);
    this.leave(world, target, dealt, how);
  }

  /** Fire, frost and venom that somebody has worked into a blade. */
  private bite(world: World, target: Actor, dealt: number, how: How): void {
    const E = bagRules.gear.edge;
    if (!this.edge || how.spell || dealt <= 0 || how.element !== this.edge || !world.rng.chance(E.chance)) return;
    const status = E.status[this.edge as keyof typeof E.status];
    if (status) afflict(world, target, status as 'burning', E.seconds, E.power * (1 + this.level * 0.08), this);
  }

  /** The edge of a burst, or one touch of a ray: no critical hits, but everything else counts. */
  splash(world: World, target: Actor, damage: number, knock: number, x: number, y: number, how: How): void {
    this.leave(world, target, world.strike(target, { amount: damage * this.powers.damage(world, how) * this.powers.against(target, how, false), x, y, knock, by: this, kind: how.element }), how);
  }

  private leave(world: World, target: Actor, dealt: number, how: How): void {
    const s = how.spell;
    if (s && dealt > 0) {
      if (s.status) afflict(world, target, s.status, s.statusTime, s.statusPower * (1 + (this.level - 1) * 0.15), this);
      else if (s.id === 'lightning' && world.rng.chance(0.4)) stun(world, target, 0.25);
    }
    this.powers.landed(world, target, dealt, how);
  }

  /** How likely the shield on the arm stops a blow from the front, or 0 without one. */
  get blockChance(): number {
    const off = this.worn.offhand ? need(gear, this.worn.offhand, 'gear.csv') : null;
    const worn = off?.sub === 'shield';
    if (this.unarmed || (!this.weapon.shield && !worn)) return 0;
    return tuning.block.blockChance + (worn ? tuning.block.tiers[off.rarity] : 0);
  }
  private price(base: number): number {
    return Math.max(1, base * (1 - modifier(this.scores.str) * tuning.block.perStrength)) * this.powers.trait('blockCost', 1) * this.talents.less('block');
  }
  /** Where the hero looked during the last moments, newest last. A shield that comes round just in time is a parry. */
  private readonly looks: number[] = [];
  private static readonly LOOKS = Math.round(tuning.block.parryTime / TICK);
  /** Seconds the shield stays up after it has stopped something. */
  guardUp = 0;
  private facing(angle: number, from: number): boolean {
    return Math.abs(turnTo(angle, from)) <= (tuning.block.arcDegrees / 2) * RAD;
  }
  /** What the shield makes of a blow from this side: nothing at all, a blow that goes past it but loses its force, or a clean stop. */
  tryBlock(world: World, from: number): 'no' | 'dull' | 'block' | 'parry' {
    const chance = this.blockChance;
    if (!chance || this.rolling > 0 || this.stunned > 0 || this.sheath > 0.5 || !this.facing(this.angle, from)) return 'no';
    const cost = this.price(tuning.block.staminaPerHit);
    if (this.stamina >= cost && world.rng.chance(chance)) {
      this.spend(cost);
      this.guardUp = 0.26;
      return this.looks.some((a) => !this.facing(a, from)) ? 'parry' : 'block';
    }
    const dear = this.price(tuning.block.heldCost);
    if (!this.holding || this.stamina < dear) {
      if (this.holding) world.emit({ type: 'note', key: 'note.guardBroken' });
      return 'no';
    }
    this.spend(dear);
    return 'dull';
  }
  /** The button is held: the shield is up on purpose. */
  private holding = false;
}
