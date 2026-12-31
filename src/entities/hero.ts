import { peopleOf, plainCharacter, scoresOf, weaponOf, type Character } from '../core/character';
import { abilities, BONUSES, classes, gear, GEAR_SLOTS, levels, loot, need, placesFor, spells, tuning, type Bonus, type ClassData, type GearData, type GearSlot, type Element, type Scores, type SpellData, type WeaponData } from '../core/data';
import type { Intent } from '../core/input';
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
  readonly own: WeaponData;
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

  /** Works out the numbers again after a new level or new gear. */
  refresh(): void {
    for (const b of BONUSES) this.bonus[b] = GEAR_SLOTS.reduce((n, s) => n + (this.worn[s] ? need(gear, this.worn[s]!, 'gear.csv').bonus[b] : 0), 0) + this.talents.gives(b);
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
    const intent = peace ? { ...given, attack: false, block: false } : given;
    this.sheath = clamp(this.sheath + (peace ? TICK / T.sheathe.away : -TICK / T.sheathe.draw), 0, 1);
    if (this.led) return;
    this.wx = this.wy = 0;
    const P = this.powers;
    P.tick(world);
    this.posing -= TICK;
    this.attackCooldown -= TICK * P.haste * (1 + this.talents.gives('haste') / 100);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - TICK);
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
      this.strikeIn = -1;
      this.swing = 0;
      P.hush();
      world.flee(this, fear.from ?? { x: this.x, y: this.y - 1 }, T.hero.speed * 0.8);
      return;
    }

    const mx = intent.move.x;
    const my = intent.move.y;
    const push = Math.min(1, Math.hypot(mx, my));
    const moveAngle = Math.atan2(my / SQUASH, mx);
    if (intent.aim) this.angle = this.assist(world, Math.atan2(intent.aim.y / SQUASH, intent.aim.x), touch && intent.attack);
    else if (touch && push > 0.1) this.angle = moveAngle;

    if (intent.pressed.has('potion')) this.drink(world);
    if (intent.pressed.has('dodge')) this.wantDodge = 0.15;
    if (!this.unarmed && !peace) {
      if (intent.pressed.has('ability1')) P.press(world, 0);
      if (intent.pressed.has('ability2') && P.learned > 1) P.press(world, 1);
    }
    const use = intent.pressed.has('interact') ? world.use : null;
    if (use && !use.hold && world.time - world.usedAt > 0.1) {
      world.usedAt = world.time;
      use.act();
    }
    if (push > 0.1 || intent.attack || intent.block) P.hush();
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

    this.blocking = intent.block && !this.unarmed && this.weapon.shield && this.stamina > 0;
    if (this.strikeIn >= 0 && (this.strikeIn -= TICK) < 0) this.cut(world);
    if (intent.attack && !this.unarmed && !this.blocking && this.attackCooldown <= 0) this.attack(world);
    P.move(world, push, moveAngle, false);

    const busy = this.swing > 0 || this.attackCooldown > 0.1;
    const speed = T.hero.speed * (1 + (this.bonus.speed + peopleOf(this.who).speed) / 100) * P.pace * push * (this.load === 'wounded' ? 0.55 : this.load === 'torch' ? 0.66 : this.load ? 0.82 : 1) * (this.blocking ? T.block.moveSpeed : busy ? T.hero.attackMoveSpeed : 1);
    if (push > 0.1) {
      this.wx = Math.cos(moveAngle) * speed;
      this.wy = Math.sin(moveAngle) * speed;
      // Walking away from the aim plays the steps backwards.
      const back = Math.cos(turnTo(this.angle, moveAngle)) < -0.2 ? -1 : 1;
      this.play(this.blocking ? 'guardwalk' : 'walk', back * Math.max(0.6, speed / T.hero.speed));
    } else if (P.on('inspiring_song')) this.play('song');
    else if (this.steady > 0) this.play('cast');
    else if (this.posing > 0) this.play(this.still);
    else if (this.swing > 0) this.play('attack', 1);
    else this.play(this.blocking ? 'guard' : 'idle');
  }

  /** On a phone the aim leans a little toward the nearest demon, because thumbs are not mice. */
  private assist(world: World, angle: number, on: boolean): number {
    if (!on) return angle;
    let best = tuning.combat.aimAssistDegrees * RAD;
    let out = angle;
    for (const a of world.actors) {
      if (a.team !== 'demon' || !a.alive) continue;
      const d = Math.hypot(a.x - this.x, a.y - this.y);
      if (d > (this.weapon.kind === 'melee' ? 4 : this.weapon.reach)) continue;
      const off = turnTo(angle, Math.atan2(a.y - this.y, a.x - this.x));
      if (Math.abs(off) < best) {
        best = Math.abs(off);
        out = angle + off;
      }
    }
    return out;
  }

  /** The end of a roll or a glide. Nobody lands in lava: the wings carry a little further, or back. */
  private touchdown(world: World): void {
    this.untouchable = this.ghost = false;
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
    if (this.stamina < T.stamina && !free) {
      this.wantDodge = 0;
      world.emit({ type: 'note', key: 'note.noStamina' });
      return;
    }
    this.spend(T.stamina);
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
    this.strikeIn = -1;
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

  private attack(world: World): void {
    const w = this.weapon;
    const spell = this.spell;
    const mana = spell?.mana ?? w.mana;
    if (mana > this.mana && this.maxMana > 0) {
      this.attackCooldown = 0.3;
      world.emit({ type: 'note', key: 'note.noMana' });
      return;
    }
    if (this.maxMana > 0) this.mana -= mana;
    this.powers.reveal(true);
    if (spell) {
      // Every third fireball, and everything else that bursts, is a great one
      this.combo = (this.combo % 3) + 1;
      const done = cast(world, this, spell, spell.blast > 0 && spell.kind === 'shot' && this.combo === 3);
      this.attackCooldown = done.cooldown;
      this.comboLeft = done.cooldown + 0.6;
      this.swingTime = done.swing;
      if (done.steady) {
        this.steady = 0.22;
        return;
      }
    } else if (w.kind === 'melee') {
      this.attackCooldown = w.cooldown;
      this.combo = (this.combo % 3) + 1;
      this.comboLeft = w.cooldown + 0.5;
      const heavy = this.combo === 3;
      if (heavy) this.attackCooldown *= 1.45;
      this.swingDir = -this.swingDir;
      this.swingTime = (heavy ? 0.28 : 0.2) / Math.min(1.5, this.powers.haste);
      this.strikeIn = 0.06;
      world.emit({ type: 'swing', actor: this, angle: this.angle, dir: this.swingDir, reach: w.reach, heavy });
      if (heavy && this.who.job === 'cleric') this.prayer(world);
    } else {
      this.attackCooldown = w.cooldown;
      this.swingTime = 0.2;
      this.loose(world, 'arrow', 'blow', this.power, w.knock, w.shotSpeed, w.reach, 0);
    }
    this.swing = 1;
    this.play('attack', 1, true);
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
    this.loose(world, 'bolt', 'holy', this.power * B.power, 2, B.speed, B.reach, B.blast);
  }

  /** Weapon damage with everything worn counted in. */
  get power(): number {
    return weaponDamage(this.weapon, this.scores, this.job.castingStat) * (1 + this.bonus.damage / 100);
  }

  /** The blade reaches everyone inside the arc in front of the hero. */
  private cut(world: World): void {
    const w = this.weapon;
    const heavy = this.combo === 3;
    const reach = w.reach * (heavy ? 1.18 : 1);
    const arc = this.powers.arc ?? w.arc;
    for (const a of world.actors) {
      if ((a.team !== 'demon' && a.team !== 'wild') || !a.alive || a.high || a.gap(this.x, this.y) > reach) continue;
      const gap = a.gap(this.x, this.y);
      const off = Math.abs(turnTo(this.angle, Math.atan2(a.y - this.y, a.x - this.x)));
      const inArc = off < arc / 2 + Math.asin(clamp(a.r / Math.max(a.r, Math.hypot(a.x - this.x, a.y - this.y)), 0, 1)) + (a.length > 0 ? 0.5 : 0);
      if (!inArc && gap > 0.1) continue;
      if (!world.map.clearPath(this, a)) continue;
      this.land(world, a, this.power * (heavy ? 1.6 : 1), w.knock * (heavy ? 2 : 1), this.x, this.y);
      if (heavy) world.emit({ type: 'shake', power: 1.4 });
    }
  }

  /** A blow from the hero: adds critical hits, the bonus for striking the unaware, and everything the hero can do. */
  land(world: World, target: Actor, damage: number, knock: number, x: number, y: number, how: How = {}): void {
    const P = this.powers;
    const sure = !how.spell && P.cutthroat();
    const crit = sure || world.rng.chance(tuning.hero.critChance + this.bonus.crit / 100 + P.critBonus);
    const unaware = !target.alert || P.surprise > 0;
    const sneak = unaware ? 1 + tuning.hero.sneakBonus + (this.who.job === 'rogue' ? abilities.sneak.rogue : 0) : 1;
    const times = sure ? abilities.cutthroat.critDamage : crit ? tuning.hero.critDamage : 1;
    if (this.edge && !how.element && !how.spell) how = { ...how, element: this.edge };
    const dealt = world.strike(target, { amount: damage * P.damage(world, how) * sneak * times, x, y, knock, by: this, crit, kind: how.element, pierce: sure });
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
    this.leave(world, target, world.strike(target, { amount: damage * this.powers.damage(world, how), x, y, knock, by: this, kind: how.element }), how);
  }

  private leave(world: World, target: Actor, dealt: number, how: How): void {
    const s = how.spell;
    if (s && dealt > 0) {
      if (s.status) afflict(world, target, s.status, s.statusTime, s.statusPower * (1 + (this.level - 1) * 0.15), this);
      else if (s.id === 'lightning' && world.rng.chance(0.4)) stun(world, target, 0.25);
    }
    this.powers.landed(world, target, dealt, how);
  }

  /** True when a raised shield faces the blow. Costs stamina. */
  tryBlock(world: World, from: number): boolean {
    if (!this.blocking || Math.abs(turnTo(this.angle, from)) > (tuning.block.arcDegrees / 2) * RAD) return false;
    this.spend(tuning.block.staminaPerHit * this.powers.trait('blockCost', 1));
    if (this.stamina <= 0) {
      this.blocking = false;
      world.emit({ type: 'note', key: 'note.guardBroken' });
    }
    return true;
  }
}
