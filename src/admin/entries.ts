import json from '../../data/admin.json';
import { bosses } from '../core/data';
import { midstad } from '../core/midstadData';
import { t } from '../core/strings';
import { FILM_IDS, type FilmId } from '../film/projector';
import { CHAPTERS } from '../story/chapters';
import { houses } from '../world/home';
import { mapData } from '../world/maps';
import { OPEN } from '../world/open';
import { VILLAGES } from '../world/village';
import { LINE, type Point } from './line';
import type { Jump } from './state';

export const ADMIN_TABS = ['story', 'points', 'bosses', 'scenes', 'maps'] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];
/** The same place during the story, and a year after the war. */
export type Version = 'campaign' | 'open';
/** One line of the admin menu. Nothing in here is written down twice: all of it comes from the chapters, the maps and the data folder. */
export interface Entry {
  id: string;
  tab: AdminTab;
  /** The heading it stands under. */
  group: string;
  title: string;
  note: string;
  /** Where it leads. Only maps have two versions. */
  to: Partial<Record<Version, Jump>>;
  /** Maps show a switch for the two versions, and say why if there is only one. */
  both?: boolean;
  why?: string;
  /** A great film. It runs by itself, without the game around it. */
  film?: FilmId;
}

const campaign = (p: Point, more: Partial<Jump> = {}): Jump => ({ area: p.area, place: p.place, point: p, ...more });
const placeName = (area: string): string => t(`area.${area}`);

/** Places for practice. They have waves of enemies instead of a story. */
export const PRACTICE: { id: string; area: string; wave: number }[] = [
  { id: 'proving_ground', area: 'proving_ground', wave: 0 },
  { id: 'gravemaw', area: 'proving_ground', wave: 3 },
  { id: 'old_road', area: 'old_road', wave: 0 },
];

function story(): Entry[] {
  return LINE.filter((p) => p.mission).map((p, i) => ({ id: `story/${p.id}`, tab: 'story', group: p.part, title: `${i + 1}. ${p.mission}`, note: `${placeName(p.area)} · ${p.name}`, to: { campaign: campaign(p) } }));
}
function points(): Entry[] {
  return LINE.map((p) => ({ id: `points/${p.id}`, tab: 'points', group: placeName(p.area), title: p.name, note: p.id, to: { campaign: campaign(p) } }));
}
function fights(): Entry[] {
  return Object.entries(bosses).filter(([, b]) => b.at).map(([id, b]) => {
    const at = b.at!;
    const point = LINE.find((p) => p.area === at.area && p.place === at.place);
    return { id: `bosses/${id}`, tab: 'bosses', group: t(at.open ? 'admin.bosses.world' : 'admin.bosses.story'), title: b.title, note: (at.open && OPEN[at.area]?.name) || placeName(at.area), to: { [at.open ? 'open' : 'campaign']: { ...at, point } } } satisfies Entry;
  });
}
function scenes(): Entry[] {
  return [
    ...FILM_IDS.map((film): Entry => ({ id: `scenes/${film}`, tab: 'scenes', group: t('admin.films'), title: t(`admin.film.${film}`), note: t('admin.films.note'), to: {}, film })),
    ...LINE.filter((p) => p.scene).map((p): Entry => ({ id: `scenes/${p.id}`, tab: 'scenes', group: t('admin.scenes'), title: p.scene!, note: placeName(p.area), to: { campaign: campaign(p) } })),
  ];
}
/** A point of an area where nobody has to watch a film first, if there is one. */
const calm = (area: string, still = false): Point | undefined => {
  const here = LINE.filter((p) => p.area === area);
  const free = here.filter((p) => !CHAPTERS[area]?.films?.[p.place]);
  return (still ? free.find((p) => !p.scene) : undefined) ?? free[0] ?? here[0];
};

function maps(): Entry[] {
  const list: Entry[] = [];
  const add = (id: string, group: string, title: string, note: string, to: Entry['to'], why = ''): void => {
    list.push({ id: `maps/${id}`, tab: 'maps', group, title, note, to, both: true, why: to.campaign && to.open ? '' : why || t(to.open ? 'admin.onlyOpen' : 'admin.onlyCampaign') });
  };
  const all = new Set([...LINE.map((p) => p.area), ...PRACTICE.map((p) => p.area), ...Object.keys(OPEN)]);
  for (const area of all) {
    const p = calm(area);
    const practice = PRACTICE.find((q) => q.area === area);
    add(area, t('admin.areas'), OPEN[area] && !CHAPTERS[area] && !practice ? OPEN[area]!.name : placeName(area), OPEN[area]?.name ?? '', {
      campaign: p ? campaign(p) : practice ? { area, place: String(practice.wave), level: 4, tier: 2 } : undefined,
      open: OPEN[area] ? { area, place: 'start', open: true } : undefined,
    }, practice && !OPEN[area] ? t('admin.onlyPractice') : '');
  }
  for (const n of Object.keys(midstad.nights).map(Number).filter((x) => x > 0)) {
    const p = LINE.filter((q) => q.area === 'midstad' && q.night <= n).at(-1)!;
    add(`midstad/${n}`, t('admin.nights'), t('midstad.after', { n }), t(`midstad.night.${n}`), { campaign: campaign(p, { place: 'siege', night: n }), open: { area: 'midstad', place: 'start', open: true } });
  }
  for (const [id, v] of Object.entries(VILLAGES)) {
    const at: [number, number] = [v.x, v.y];
    const old = [...new Set(LINE.map((p) => p.area))].find((a) => mapData(a).villages?.includes(id));
    const now = Object.keys(OPEN).find((a) => OPEN[a]!.villages?.includes(id) || mapData(a).villages?.includes(id));
    // On the long road the story has to have come near the village already
    const near = LINE.filter((p) => p.area === old);
    const S = (id0: string): number => near.findIndex((p) => p.place === id0);
    const p = old === 'march' ? near[Math.max(0, v.x > 131 ? 0 : v.y > 90 ? (v.x > 86 ? S('kornau') : S('middle')) : S('hills'))] : near[0];
    add(`village/${id}`, t('admin.villages'), v.name, now ? OPEN[now]!.name : '', { campaign: p ? campaign(p, { at }) : undefined, open: now ? { area: now, place: 'here', open: true, at } : undefined });
  }
  for (const [land, where] of Object.entries(json.houses)) for (const house of Object.keys(houses.layouts)) {
    const p = calm(where.campaign, true)!;
    add(`house/${land}/${house}`, t('admin.houses'), t(`admin.house.${house}`), t(`area.home.${land}`), { campaign: campaign(p, { house }), open: { area: where.open, place: 'start', open: true, house } });
  }
  return list;
}

let all: Entry[] | null = null;
/** Everything one can jump to. Made once, when somebody opens the menu for the first time. */
export const entries = (): readonly Entry[] => (all ??= [...story(), ...points(), ...fights(), ...scenes(), ...maps()]);
