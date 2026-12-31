import peopleJson from '../../data/people.json';
import { hash2 } from './rng';

/** What is known about one job: who does it and what they wear. */
interface Role {
  body: 'm' | 'f';
  names: Record<string, string>;
  weight: string;
  clips: string[];
  figure?: Record<string, string>;
  helm?: string;
  weapon?: string;
  carries?: string;
  size?: number;
  beard?: number;
  grey?: boolean;
  shawl?: boolean;
  cloak?: boolean;
  wear?: string[];
}
interface Look {
  skins: [number, number];
  eyes: string[];
  hair: string[];
  cut: string;
  wear: string[][];
}
const P = peopleJson as unknown as { mix: Record<string, Record<string, number>>; looks: Record<string, Look>; roles: Record<string, Role> };
export const people = peopleJson;
export const ROLES = Object.keys(P.roles);

/** Somebody nobody has written down: `folk_reichtonian_farmer_3` is the fourth farmer of the Reichtonians. They always look the same. */
export function folkEntry(id: string): Record<string, unknown> | null {
  const m = /^folk_(.+)_([a-z]+)_(\d+)$/.exec(id);
  if (!m) return null;
  const [, who, job, no] = m as unknown as [string, string, string, string];
  const role = P.roles[job];
  const look = P.looks[who];
  if (!role || !look) return null;
  const n = Number(no);
  const roll = (k: number): number => hash2(n * 7 + k, who.length * 31 + job.charCodeAt(0) * 3 + job.length, 77);
  const pick = <T>(list: readonly T[], k: number): T => list[Math.min(list.length - 1, Math.floor(roll(k) * list.length))]!;
  const wear = role.wear ?? pick(look.wear, 1);
  const child = (role.size ?? 1) < 0.8;
  const old = !!role.grey;
  return {
    name: role.names[who] ?? job, people: who, body: role.body,
    look: {
      skin: look.skins[0] + Math.floor(roll(2) * (look.skins[1] - look.skins[0] + 1)), eyes: pick(look.eyes, 3), face: old ? 4 : child ? Math.floor(roll(4) * 2) : [0, 1, 2, 3, 5][Math.floor(roll(4) * 5)],
      hair: old && role.body === 'm' ? (roll(5) > 0.5 ? 7 : 0) : role.body === 'f' ? [1, 3, 4, 5][Math.floor(roll(5) * 4)] : [0, 1, 2, 6][Math.floor(roll(5) * 4)],
      hairColour: old ? ['d8d4d0', 'b8b4b0', 'e4e0dc'][n % 3] : pick(look.hair, 6),
      ...(role.body === 'm' && !child && who !== 'wood_elf' && roll(7) < (role.beard ?? 0) ? { features: { beard: old ? 5 : 1 + Math.floor(roll(8) * 4) } } : {}),
    },
    dress: {
      plain: true, weight: role.weight, cut: look.cut === 'wood_elf' ? 'half_elf' : look.cut,
      ...(role.helm && (role.helm !== 'scarf' || roll(9) > 0.35) ? { helm: role.helm } : {}), ...(role.weapon ? { weapon: role.weapon, armed: true } : {}), ...(role.carries ? { carries: role.carries } : {}),
      ...(role.size ? { size: role.size } : {}), ...(role.shawl ? { shawl: pick(['7a5a38', '7a2a44', '4a5a3a', '5a4a6a', '8a4a2a'], 10) } : {}), ...(role.cloak ? { cloak: true } : {}),
      wear: { main: wear[0], second: wear[1], trim: wear[2], metal: '98a4b4', leather: '5a3c28', light: 'e0d8c4' }, clips: role.clips,
    },
  };
}
/** Who does this job here. `roll` (0 to 1) picks the people by the mix of the region, `no` which one of them it is. */
export function folkFigure(mix: string, job: string, roll: number, no: number): string {
  const list = Object.entries(P.mix[mix] ?? P.mix.reichtonia!).filter(([w]) => P.looks[w]);
  let left = roll * list.reduce((n, [, k]) => n + k, 0);
  const who = (list.find(([, k]) => (left -= k) < 0) ?? list[0]!)[0];
  return P.roles[job]?.figure?.[who] ?? `folk_${who}_${job}_${no}`;
}
