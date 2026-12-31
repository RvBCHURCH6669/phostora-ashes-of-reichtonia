import openJson from '../../data/open.json';
import type { Flags } from '../story/talk';

/** What has happened to one small task: taken (`on`), and on which day it was finished. */
export interface TaskState {
  s: 'on' | 'found' | 'done';
  /** The day it was taken or finished. */
  day: number;
  /** How many of the things are done, such as wolves. */
  n: number;
}
/** A place where demons break in for a while. */
export interface Rift {
  area: string;
  at: [number, number];
  /** When it closes by itself, in days. */
  until: number;
  wave: number;
}
/** Everything the open world remembers. It lies in the save file as one line of text. */
export class OpenState {
  /** Whole days since the war was over. */
  days = 0;
  tasks: Record<string, TaskState> = {};
  /** Camps, packs, chests and shops: the day they were emptied. */
  gone: Record<string, number> = {};
  rift: Rift | null = null;
  nextRift = openJson.rift.every[0]!;
  /** How many rifts were closed. */
  closed = 0;
  /** Who walks with the hero. */
  crew: string[] = ['decimus', 'ewan'];

  static load(flags: Flags): OpenState {
    const o = new OpenState();
    try {
      const d = JSON.parse(String(flags.world ?? '{}')) as Partial<OpenState>;
      if (typeof d.days === 'number') o.days = d.days;
      if (typeof d.nextRift === 'number') o.nextRift = d.nextRift;
      if (typeof d.closed === 'number') o.closed = d.closed;
      if (d.tasks && typeof d.tasks === 'object') o.tasks = d.tasks;
      if (d.gone && typeof d.gone === 'object') o.gone = d.gone;
      if (d.rift && typeof d.rift === 'object') o.rift = d.rift;
      if (Array.isArray(d.crew)) o.crew = d.crew.map(String);
    } catch {
      // A damaged line is worth less than the journey: the world begins anew
    }
    return o;
  }
  keep(flags: Flags): void {
    const { days, tasks, gone, rift, nextRift, closed, crew } = this;
    flags.world = JSON.stringify({ days, tasks, gone, rift, nextRift, closed, crew });
  }
}
export const openRules = openJson;
