import { peopleOf, plainCharacter, scoresOf, weaponOf, type Character } from '../core/character';
import { BONUSES, classes, gear, GEAR_SLOTS, levels, loot, need, tuning, type Bonus, type ClassData, type GearData, type GearSlot, type Scores, type WeaponData } from '../core/data';
import type { Intent } from '../core/input';
import { TICK } from '../core/loop';
import { clamp, SQUASH, turnTo } from '../core/space';
import type { Drop } from '../combat/loot';
import { levelFor, maxHealth, maxMana, maxStamina, modifier, weapon, weaponDamage, worth } from '../combat/stats';
import type { World } from '../combat/world';
import { Actor } from './actor';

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
  coins = 0;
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

  private attackCooldown = 0;
  private combo = 0;
  private comboLeft = 0;
  private staminaDelay = 0;
  private rolling = 0;
  private rollAngle = 0;
  private healing = 0;
  private strikeIn = -1;

  readonly job: ClassData;

  constructor(readonly who: Character) {
    const job = need(classes, who.job, 'classes.csv');
    super('hero', 'hero', who.name, 'hero', 1, tuning.hero.radius * peopleOf(who).size, 0, 1.2, job.armour);
    this.job = job;
    this.scores = scoresOf(who);
    this.weapon = weapon(weaponOf(who));
    this.maxHp = this.hp = this.healthNow();
    this.maxStamina = this.stamina = maxStamina(this.scores);
    this.maxMana = this.mana = maxMana(job, this.scores);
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
    for (const b of BONUSES) this.bonus[b] = GEAR_SLOTS.reduce((n, s) => n + (this.worn[s] ? need(gear, this.worn[s]!, 'gear.csv').bonus[b] : 0), 0);
    this.maxHp = Math.max(1, this.healthNow() + this.bonus.health);
    this.maxStamina = maxStamina(this.scores) + this.bonus.stamina;
    this.maxMana = this.job.castingStat ? maxMana(this.job, this.scores) + this.bonus.mana : 0;
    this.armour = this.job.armour + this.bonus.armour / 100;
    this.hp = Math.min(this.hp, this.maxHp);
    this.stamina = Math.min(this.stamina, this.maxStamina);
    this.mana = Math.min(this.mana, this.maxMana);
  }

  /** Experience. Enough of it and the hero grows stronger on the spot, wounds and all. */
  learn(world: World, xp: number): void {
    this.xp += xp;
    while (this.level < levels.length && this.xp >= levels[this.level]!) {
      const before = this.maxHp;
      this.level++;
      this.refresh();
      this.refill();
      world.emit({ type: 'level', level: this.level, health: this.maxHp - before });
    }
  }

  canWear(g: GearData): boolean {
    return g.fits === 'any' || g.fits === this.weapon.family;
  }
  wear(id: string | null, slot: GearSlot): void {
    if (id) this.worn[slot] = id;
    else delete this.worn[slot];
    this.refresh();
  }
  /** True when this piece beats the one worn now. */
  betters(g: GearData): boolean {
    const now = this.worn[g.slot];
    return !now || worth(g) > worth(need(gear, now, 'gear.csv'));
  }

  /** Picks something up off the ground. */
  take(world: World, d: Drop): void {
    let worn = false;
    let better = false;
    let coins = 0;
    if (d.kind === 'coin') coins = 1;
    else if (d.kind === 'potion') this.potions++;
    else if (d.kind === 'vial') {
      const amount = Math.max(1, Math.round(this.maxHp * loot.vialHeal));
      this.hp = Math.min(this.maxHp, this.hp + amount);
    } else if (d.gear) {
      if (this.bag.includes(d.gear.id)) coins = loot.duplicateCoins;
      else {
        better = this.betters(d.gear);
        this.bag.push(d.gear.id);
        // An empty place on the body is filled at once. Swapping is the player's choice.
        if (!this.worn[d.gear.slot]) {
          this.wear(d.gear.id, d.gear.slot);
          worn = true;
        }
      }
    }
    this.coins += coins;
    world.emit({ type: 'take', kind: d.kind, gear: d.gear, worn, better, coins });
  }

  refill(): void {
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.mana = this.maxMana;
  }

  control(world: World, intent: Intent, touch: boolean): void {
    const T = tuning;
    this.wx = this.wy = 0;
    this.attackCooldown -= TICK;
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - TICK);
    this.potionCooldown = Math.max(0, this.potionCooldown - TICK);
    this.wantDodge = Math.max(0, this.wantDodge - TICK);
    if ((this.comboLeft -= TICK) <= 0) this.combo = 0;
    this.swing = Math.max(0, this.swing - TICK / this.swingTime);
    this.staminaDelay -= TICK;
    if (this.staminaDelay <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + T.hero.staminaRegen * TICK);
    if (this.maxMana) this.mana = Math.min(this.maxMana, this.mana + T.hero.manaRegen * TICK);
    if (this.healing > 0) {
      const step = Math.min(this.healing, (this.maxHp * T.potion.heal * TICK) / T.potion.time);
      this.healing -= step;
      this.hp = Math.min(this.maxHp, this.hp + step);
    }

    const mx = intent.move.x;
    const my = intent.move.y;
    const push = Math.min(1, Math.hypot(mx, my));
    const moveAngle = Math.atan2(my / SQUASH, mx);
    if (intent.aim) this.angle = this.assist(world, Math.atan2(intent.aim.y / SQUASH, intent.aim.x), touch && intent.attack);
    else if (touch && push > 0.1) this.angle = moveAngle;

    if (intent.pressed.has('potion')) this.drink(world);
    if (intent.pressed.has('dodge')) this.wantDodge = 0.15;
    if (this.wantDodge > 0 && this.rolling <= 0 && this.dodgeCooldown <= 0) this.roll(world, push > 0.1 ? moveAngle : this.angle);

    if (this.rolling > 0) {
      const k = 1 - this.rolling / T.dodge.time;
      const speed = (T.dodge.distance / T.dodge.time) * (1.5 - k) * (1 + modifier(this.scores.dex) * T.dodge.perDexterity);
      this.wx = Math.cos(this.rollAngle) * speed;
      this.wy = Math.sin(this.rollAngle) * speed;
      const t = T.dodge.time - this.rolling;
      this.untouchable = t >= T.dodge.safeFrom && t <= T.dodge.safeTo;
      this.rolling -= TICK;
      if (this.rolling <= 0) {
        this.untouchable = false;
        this.ghost = false;
      }
      return;
    }

    this.blocking = intent.block && this.weapon.shield && this.stamina > 0;
    if (this.strikeIn >= 0 && (this.strikeIn -= TICK) < 0) this.cut(world);
    if (intent.attack && !this.blocking && this.attackCooldown <= 0) this.attack(world);

    const busy = this.swing > 0 || this.attackCooldown > 0.1;
    const speed = T.hero.speed * (1 + (this.bonus.speed + peopleOf(this.who).speed) / 100) * push * (this.blocking ? T.block.moveSpeed : busy ? T.hero.attackMoveSpeed : 1);
    if (push > 0.1) {
      this.wx = Math.cos(moveAngle) * speed;
      this.wy = Math.sin(moveAngle) * speed;
      // Walking away from the aim plays the steps backwards.
      const back = Math.cos(turnTo(this.angle, moveAngle)) < -0.2 ? -1 : 1;
      this.play(this.blocking ? 'guardwalk' : 'walk', back * Math.max(0.6, speed / T.hero.speed));
    } else if (this.swing > 0) this.play('attack', 1);
    else this.play(this.blocking ? 'guard' : 'idle');
  }

  /** On a phone the aim leans a little toward the nearest demon, because thumbs are not mice. */
  private assist(world: World, angle: number, on: boolean): number {
    if (!on) return angle;
    let best = tuning.combat.aimAssistDegrees * RAD;
    let out = angle;
    for (const a of world.actors) {
      if (a.team === this.team || !a.alive) continue;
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

  private roll(world: World, angle: number): void {
    const T = tuning.dodge;
    if (this.stamina < T.stamina) {
      this.wantDodge = 0;
      world.emit({ type: 'note', key: 'note.noStamina' });
      return;
    }
    this.spend(T.stamina);
    this.wantDodge = 0;
    this.rolling = T.time;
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
    this.stamina = Math.max(0, this.stamina - stamina);
    this.staminaDelay = tuning.hero.staminaDelay;
  }

  private drink(world: World): void {
    if (this.potionCooldown > 0 || this.hp >= this.maxHp) return;
    if (this.potions <= 0) {
      world.emit({ type: 'note', key: 'note.noPotions' });
      return;
    }
    this.potions--;
    this.potionCooldown = tuning.potion.cooldown;
    this.healing = this.maxHp * tuning.potion.heal;
    world.emit({ type: 'heal', actor: this, amount: Math.round(this.healing) });
  }

  private attack(world: World): void {
    const w = this.weapon;
    if (w.mana > this.mana && this.maxMana > 0) {
      this.attackCooldown = 0.3;
      world.emit({ type: 'note', key: 'note.noMana' });
      return;
    }
    if (this.maxMana > 0) this.mana -= w.mana;
    this.attackCooldown = w.cooldown;
    if (w.kind === 'melee') {
      this.combo = (this.combo % 3) + 1;
      this.comboLeft = w.cooldown + 0.5;
      const heavy = this.combo === 3;
      if (heavy) this.attackCooldown *= 1.45;
      this.swingDir = -this.swingDir;
      this.swingTime = heavy ? 0.28 : 0.2;
      this.strikeIn = 0.06;
      world.emit({ type: 'swing', actor: this, angle: this.angle, dir: this.swingDir, reach: w.reach, heavy });
    } else {
      // Every third cast of a staff is a great ball of fire
      const fire = w.kind === 'fire';
      this.combo = (this.combo % 3) + 1;
      this.comboLeft = w.cooldown + 0.6;
      const big = fire && this.combo === 3;
      if (big) this.attackCooldown *= 1.4;
      this.swingTime = big ? 0.3 : 0.2;
      const a = this.angle;
      const x = this.x + Math.cos(a) * (fire ? 0.9 : 0.6);
      const y = this.y + Math.sin(a) * (fire ? 0.9 : 0.6);
      world.shots.push({
        kind: w.kind, x, y, px: x, py: y, vx: Math.cos(a) * w.shotSpeed, vy: Math.sin(a) * w.shotSpeed, left: w.reach / w.shotSpeed, damage: this.power * (big ? 1.6 : 1), knock: w.knock * (big ? 1.8 : 1), by: this, team: 'hero', blast: w.blast * (big ? 1.7 : 1), big,
      });
      world.emit({ type: 'shoot', x, y, angle: a, kind: w.kind });
    }
    this.swing = 1;
    this.play('attack', 1, true);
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
    for (const a of world.actors) {
      if (a.team === this.team || !a.alive || a.gap(this.x, this.y) > reach) continue;
      const gap = a.gap(this.x, this.y);
      const off = Math.abs(turnTo(this.angle, Math.atan2(a.y - this.y, a.x - this.x)));
      const inArc = off < w.arc / 2 + Math.asin(clamp(a.r / Math.max(a.r, Math.hypot(a.x - this.x, a.y - this.y)), 0, 1)) + (a.length > 0 ? 0.5 : 0);
      if (!inArc && gap > 0.1) continue;
      if (!world.map.clearPath(this, a)) continue;
      this.land(world, a, this.power * (heavy ? 1.6 : 1), w.knock * (heavy ? 2 : 1), this.x, this.y);
      if (heavy) world.emit({ type: 'shake', power: 1.4 });
    }
  }

  /** A blow from the hero: adds critical hits and the bonus for striking the unaware. */
  land(world: World, target: Actor, damage: number, knock: number, x: number, y: number): void {
    const crit = world.rng.chance(tuning.hero.critChance + this.bonus.crit / 100);
    const sneak = target.alert ? 1 : 1 + tuning.hero.sneakBonus;
    world.strike(target, { amount: damage * sneak * (crit ? tuning.hero.critDamage : 1), x, y, knock, by: this, crit });
  }

  /** True when a raised shield faces the blow. Costs stamina. */
  tryBlock(world: World, from: number): boolean {
    if (!this.blocking || Math.abs(turnTo(this.angle, from)) > (tuning.block.arcDegrees / 2) * RAD) return false;
    this.spend(tuning.block.staminaPerHit);
    if (this.stamina <= 0) {
      this.blocking = false;
      world.emit({ type: 'note', key: 'note.guardBroken' });
    }
    return true;
  }
}
