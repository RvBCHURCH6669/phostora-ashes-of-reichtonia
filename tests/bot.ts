import type { Action, Intent } from '../src/core/input';
import { SQUASH } from '../src/core/space';
import { inside, type Warning } from '../src/combat/hazards';
import { World, type WorldEvent } from '../src/combat/world';
import { plainCharacter } from '../src/core/character';
import { abilities } from '../src/core/data';
import { Hero } from '../src/entities/hero';
import { Director } from '../src/story/director';
import { GameMap } from '../src/world/map';
import { mapData } from '../src/world/maps';

export interface Skill {
  /** Seconds before the bot reacts to a new warning. */
  react: number;
  /** How often it drinks in time, dodges well and so on, from 0 to 1. */
  care: number;
  /** Updates between two presses of the same button: nobody's thumb is a machine. */
  thumb: number;
}
export const SKILLS: Record<string, Skill> = { new: { react: 0.6, care: 0.45, thumb: 19 }, normal: { react: 0.36, care: 0.8, thumb: 16 }, good: { react: 0.22, care: 1, thumb: 11 } };

export function arena(job: string, wave = 0, seed = 1, people = 'reichtonian'): { world: World; director: Director } {
  const map = new GameMap(mapData('proving_ground'));
  const who = plainCharacter(job, people);
  who.job = job;
  // A sorcerer has to have something in the blood
  if (job === 'sorcerer') who.path = Object.keys(abilities.bloodlines)[seed % 5]!;
  const hero = new Hero(who).put(map.data.start.x, map.data.start.y);
  return { world: new World(map, seed, hero), director: new Director('proving_ground', wave) };
}

/** Plays like a person: aims at the nearest demon, keeps its distance, steps out of warnings a little late. */
export function think(w: World, skill: Skill, home = { x: 23, y: 17 }, reach = 99): Intent {
  const h = w.hero;
  const pressed = new Set<Action>();
  let mx = 0;
  let my = 0;
  let dodge = false;
  const add = (x: number, y: number, k: number): void => {
    const n = Math.hypot(x, y) || 1;
    mx += (x / n) * k;
    my += (y / n) * k;
  };
  const melee = h.weapon.kind === 'melee';
  const foes = w.foes().filter((a) => !a.shy && !(melee && a.high && w.foes().length > 1) && !a.untouchable && a.gap(h.x, h.y) < reach).sort((a, b) => a.gap(h.x, h.y) - b.gap(h.x, h.y));
  const f = foes[0];
  if (f) {
    const gap = f.gap(h.x, h.y);
    if (gap > (melee ? 0.9 : 6)) add(f.x - h.x, f.y - h.y, 1);
    else if (!melee && gap < 4) add(h.x - f.x, h.y - f.y, 1);
    if (!melee) add(-(f.y - h.y), f.x - h.x, 0.7);
    const mid = Math.hypot(home.x - h.x, home.y - h.y);
    add(home.x - h.x, home.y - h.y, mid > 9 ? 1.2 : 0.1);
  }
  const careful = (id: number): boolean => ((id * 7919) % 100) / 100 < skill.care;
  const out = (v: Warning): void => {
    if (v.shape === 'pool') {
      // To the nearest leaf that has come up
      const p = [...(v.safe ?? [])].sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
      if (p) add(p.x - h.x, p.y - h.y, 9);
      return;
    }
    const c = Math.cos(v.angle);
    const s = Math.sin(v.angle);
    const across = -(h.x - v.x) * s + (h.y - v.y) * c;
    if (v.shape === 'circle') add(h.x - v.x || 1, h.y - v.y, 5);
    else add(-s * (across < 0 ? -1 : 1), c * (across < 0 ? -1 : 1), 5);
  };
  for (const v of w.warnings) {
    if (v.time < skill.react || !careful(Math.round(v.x * 100))) continue;
    if (!inside(v, h.x, h.y, h.r + 0.7)) continue;
    out(v);
    if (v.shape !== 'pool' && inside(v, h.x, h.y, h.r) && v.windup - v.time < 0.3 && v.windup > v.time) dodge = true;
  }
  for (const a of foes) if (a.ghost && a.gap(h.x, h.y) < 2.4 && careful(Math.floor(w.time))) dodge = true;
  for (const z of w.hazards) {
    const d = Math.hypot(h.x - z.x, h.y - z.y);
    if (z.kind === 'patch' && d < z.r + 0.5) add(h.x - z.x || 1, h.y - z.y, 3);
    if (!careful(z.seed)) continue;
    if (z.kind === 'ring' && z.r < d && d - z.r < 1.2) {
      add(z.x - h.x, z.y - h.y, 7);
      dodge ||= d - z.r < 1;
    }
    if (z.kind === 'wall') {
      const ahead = (h.x - z.x) * Math.cos(z.angle) + (h.y - z.y) * Math.sin(z.angle);
      if (ahead > 0 && ahead < 1.5) {
        add(-Math.cos(z.angle), -Math.sin(z.angle), 7);
        dodge ||= ahead < 1;
      }
    }
  }
  // On a leaf one stays where one is until the water has fallen again
  const leaf = w.warnings.find((v) => v.shape === 'pool' && v.time < v.windup && v.time > skill.react && careful(Math.round(v.x * 100)));
  if (leaf && !inside(leaf, h.x, h.y, h.r)) mx = my = 0;
  // Notes and feathers: a step to the side, if they would hit
  for (const s of w.shots) {
    if (s.team !== 'demon' || !careful(Math.floor(w.time * 2))) continue;
    const [dx, dy] = [h.x - s.x, h.y - s.y];
    const v = Math.hypot(s.vx, s.vy) || 1;
    const along = (dx * s.vx + dy * s.vy) / v;
    const across = (-dx * s.vy + dy * s.vx) / v;
    if (along > 0 && along < 3.2 && Math.abs(across) < 0.75) add((-s.vy / v) * (across < 0 ? -1 : 1), (s.vx / v) * (across < 0 ? -1 : 1), leaf ? 0 : 2.5);
  }
  if (f && careful(Math.floor(w.time * 1.3))) {
    const P = h.powers;
    const share = h.hp / h.maxHp;
    const near = foes.filter((a) => a.gap(h.x, h.y) < 5).length;
    const fight = !!w.boss() || near >= 3;
    const wants: Record<string, boolean> = {
      second_wind: share < 0.3, action_surge: fight && near > 0, rage: fight && near > 0 && share > 0.45, reckless_attack: near > 0 && share > 0.6, lay_on_hands: share < 0.6, holy_smite: P.charges > 0 && near > 0 && !P.on('holy_smite'),
      cutthroat: near > 0, vanish: share < 0.3, animal_companion: true, wildsight: false, arcane_recovery: h.mana < h.maxMana * 0.25, innate_sorcery: fight, channel_divinity: near >= 2 || (!!w.boss() && near > 0), healing_word: share < 0.7,
      inspiring_song: false, vicious_mockery: true, metamagic: false, spellbook: false,
    };
    if (wants[P.ids[0]] && P.cool[0] <= 0) pressed.add('attack3');
    if (wants[P.ids[1]] && P.cool[1] <= 0) pressed.add('attack4');
    if (P.ids[0] === 'metamagic' && !P.bent && P.cool[0] <= 0 && h.mana > 30) P.choose(w, 0, near > 2 ? 'bigger' : 'faster');
    if (P.ids[0] === 'spellbook' && share < 0.7 && P.wardIn <= 0 && h.mana > 30) P.choose(w, 0, 'ward');
  }
  if (f && !dodge) {
    const gap = f.gap(h.x, h.y);
    const reach = melee ? h.weapon.reach * 1.02 : h.weapon.reach * 0.92;
    const crowd = foes.filter((a) => a.gap(h.x, h.y) < (melee ? 3 : 8)).length;
    const danger = w.warnings.some((v) => inside(v, h.x, h.y, h.r + 0.4));
    if (gap < reach && w.ticks % skill.thumb === 0) {
      // A heavy blow when there is time for it, a light one otherwise
      if (h.heavyCooldown <= 0 && !danger && (h.stamina > 48 || h.weapon.kind === 'fire') && careful(Math.floor(w.time))) pressed.add('attack2');
      else pressed.add('attack1');
    }
    if (h.powers.special && h.powers.cool[2] <= 0 && gap < (melee ? 3 : 9) && (crowd >= 2 || !!w.boss() || f.hp > h.power * 6) && w.ticks % skill.thumb === 5) pressed.add('attack5');
  }
  if (dodge) pressed.add('dodge');
  if (h.hp < h.maxHp * 0.45 * (0.6 + skill.care * 0.4)) pressed.add('potion');
  const n = Math.hypot(mx, my) || 1;
  return {
    move: { x: mx / n, y: (my / n) * SQUASH },
    aim: f ? { x: f.x - h.x, y: (f.y - h.y) * SQUASH } : null,
    block: false,
    pressed,
  };
}

export interface Result {
  won: boolean;
  time: number;
  health: number;
  potions: number;
  waves: number[];
  taken: number;
  bossLeft: number;
}

/** Plays until the end, a defeat, or the time limit. */
export function play(job: string, skill: Skill, seed = 1, wave = 0, limit = 400, each?: (w: World, events: WorldEvent[]) => void, people = 'reichtonian'): Result {
  const { world: w, director: d } = arena(job, wave, seed, people);
  const waves: number[] = [];
  let taken = 0;
  let from = 0;
  d.onWave = () => {
    waves.push(Math.round(w.time - from));
    from = w.time;
  };
  while (w.time < limit && w.hero.alive && !d.finished) {
    w.tick(think(w, skill), false);
    d.tick(w);
    for (const e of w.events) if (e.type === 'hit' && e.target === w.hero) taken += e.amount;
    each?.(w, w.events);
    w.events.length = 0;
  }
  waves.push(Math.round(w.time - from));
  return { won: d.finished, time: Math.round(w.time), health: Math.round((w.hero.hp / w.hero.maxHp) * 100), potions: w.hero.potions, waves, taken, bossLeft: w.boss()?.hp ?? 0 };
}
