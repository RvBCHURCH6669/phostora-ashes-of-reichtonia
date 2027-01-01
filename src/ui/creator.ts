import { portrait } from '../art/hero';
import { studio } from '../art/studio';
import { dim } from '../art/colour';
import {
  canLower, canRaise, copyCharacter, dressAs, FACES, featureCount, featuresOf, HAIRS, looksOf, mayBe, needsPath, peopleOf, plainCharacter, pointsLeft, randomCharacter, randomName, recommended, scoresOf, setJob, settle, skinsOf, type Character,
} from '../core/character';
import { classChoices, classes, looks, peoples, STATS, type FeatureData, type PeopleData, type Stat } from '../core/data';
import { PRESETS, readPresets, writePreset } from '../core/presets';
import type { Store } from '../core/save';
import { settings } from '../core/settings';
import { t } from '../core/strings';
import { Preview, toCanvas } from './creatorPreview';
import { button, h, toast } from './dom';
import { CreatorRows } from './focusRows';
import { icon } from './icons';

const TABS = ['race', 'body', 'face', 'hair', 'features', 'marks', 'class', 'stats'] as const;
type Tab = (typeof TABS)[number];
const SCARS = ['eye', 'cheek', 'lip', 'nose'];
const hex = (s: string): number => parseInt(s, 16);
const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const random = (): number => Math.random();

export interface CreatorHost {
  readonly root: HTMLElement;
  readonly store: Store;
  start(c: Character): void;
  back(): void;
}

/** The character creator: one screen, eight tabs, and a figure that shows every change at once. */
export class Creator {
  readonly el = h('div', { class: 'creator' });
  private readonly rows = new CreatorRows(this.el, () => this.tab);
  private c: Character;
  private tab: Tab = 'race';
  private readonly preview = new Preview(settings.quality === 'low');
  private readonly panel = h('div', { class: 'panel cpanel' });
  private readonly tabs = h('div', { class: 'ctabs', role: 'tablist' });
  private readonly name = h('input', { type: 'text', class: 'cname', maxLength: 28, placeholder: t('creator.name'), 'aria-label': t('creator.name'), autocomplete: 'off', spellcheck: 'false' });
  /** False until the player changes a look, so picking another people can show it at its best. */
  private touched = false;
  private ownPaint = false;
  private luckyName = false;
  private warned = false;
  private homeland = 'reichtonian';
  private statShown: Stat = 'str';
  private readonly pictures = new Map<string, HTMLCanvasElement>();
  private readonly slots = new Map<string, HTMLCanvasElement>();
  /** Counts how often the tab was drawn. Pictures asked for by an older one are no longer needed. */
  private drawn = 0;
  private clock = 0;

  constructor(private readonly host: CreatorHost) {
    this.c = plainCharacter();
    this.name.oninput = () => {
      this.c.name = this.name.value;
      this.luckyName = false;
    };
    this.name.onkeydown = (e) => {
      // Up and down leave the field, everything else belongs to it
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') e.stopPropagation();
      if (e.key === 'Enter' || e.key === 'Escape') this.name.blur();
    };
    const top = h(
      'div',
      { class: 'ctop' },
      button(t('back'), () => host.back(), 'cback'),
      h('div', { class: 'cnamebox' }, this.name, button(t('creator.random'), () => this.luckyDip(), 'purple crandom')),
      h('button', { class: 'btn icon-btn cdice', type: 'button', 'aria-label': t('creator.dice'), title: t('creator.dice'), onclick: () => this.roll() }, icon('dice')),
      button(t('creator.looks'), () => this.presets(), 'cpreset'),
      button(t('done'), () => this.done(), 'crimson cdone'),
    );
    const arrow = (way: 1 | -1, name: string): HTMLElement => h('button', { class: 'btn plain cturn', type: 'button', 'aria-label': t(`creator.turn.${name}`), onclick: () => this.preview.turn(way) }, way < 0 ? '◀' : '▶');
    const view = h('div', { class: 'cview' }, this.preview.canvas, arrow(-1, 'left'), arrow(1, 'right'));
    this.el.append(top, view, this.panel, this.tabs);
    for (const [i, e] of [...top.querySelectorAll<HTMLElement>('button, input')].entries()) e.dataset.key = `top-${i}`;
    // Keys and controllers press without a pointer. For them the highlight moves on by itself.
    this.panel.addEventListener('click', (e) => {
      const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
      if (e.detail === 0 && key) this.rows.picked(key);
    });
    this.preview.show(this.c);
    this.open('race');
  }

  /** Starts drawing again after the screen was closed and opened once more. */
  wake(): void {
    this.clock = 0;
    this.warned = false;
    requestAnimationFrame((now) => this.frame(now));
  }

  private frame(now: number): void {
    if (this.clock && !this.el.isConnected) return;
    const dt = this.clock ? Math.min(0.1, (now - this.clock) / 1000) : 0.016;
    this.clock = now;
    if (this.el.offsetParent !== null || this.el.getClientRects().length) {
      this.preview.draw(dt);
    }
    requestAnimationFrame((n) => this.frame(n));
  }

  // ---- Changes ----

  private change(fn: (c: Character) => void, look = true): void {
    fn(this.c);
    if (look) this.touched = true;
    this.preview.show(this.c);
    if (look && this.tab !== 'hair') this.preview.face();
    this.draw();
  }

  private setPeople(id: string): void {
    const was = this.c.job;
    if (peoples.get(id)!.race === 'human') this.homeland = id;
    if (this.touched) {
      this.c.people = id;
      settle(this.c);
      if (!this.ownPaint) this.c.markColour = hex(looksOf(this.c).start.paint);
    } else dressAs(this.c, id, this.c.body);
    if (was === 'paladin' && this.c.job !== 'paladin') toast(this.host.root, t('creator.reichtonians'));
    this.fitName();
    this.change(() => {}, false);
    this.preview.face();
  }

  private setBody(body: 'm' | 'f'): void {
    if (this.touched) {
      this.c.body = body;
      settle(this.c);
    } else dressAs(this.c, this.c.people, body);
    this.fitName();
    this.change(() => {}, false);
    this.preview.face();
  }

  private setClass(job: string): void {
    if (!mayBe(this.c.people, job)) {
      toast(this.host.root, t('creator.reichtonians'));
      return;
    }
    if (job === this.c.job) return;
    // Points follow the class until the player spends their own
    const plain = STATS.every((s) => this.c.points[s] === recommended(this.c.job)[s]);
    this.change((c) => {
      setJob(c, job);
      if (plain) c.points = recommended(job);
    }, false);
    this.preview.face();
  }

  private setName(name: string, lucky: boolean): void {
    this.c.name = name;
    this.name.value = name;
    this.luckyName = lucky;
  }
  private luckyDip(): void {
    this.setName(randomName(this.c, random), true);
  }
  /** A name from the Random button changes along with the people it belongs to. */
  private fitName(): void {
    if (this.luckyName) this.luckyDip();
  }

  private roll(): void {
    this.c = randomCharacter(random);
    if (peopleOf(this.c).race === 'human') this.homeland = this.c.people;
    this.setName(this.c.name, true);
    this.touched = true;
    this.preview.show(this.c);
    this.preview.face();
    this.draw();
  }

  /** Start on a controller: on with it, from wherever one is. */
  confirm(): void {
    const begin = this.el.querySelector<HTMLButtonElement>('.cover .cbegin');
    if (begin) return begin.click();
    if (this.el.querySelector('.cover')) return;
    this.done();
  }
  private done(): void {
    if (needsPath(this.c)) {
      this.open('class');
      toast(this.host.root, t('creator.pickBlood'));
      return;
    }
    const left = pointsLeft(this.c.points);
    if (left > 0 && !this.warned) {
      this.warned = true;
      this.open('stats');
      toast(this.host.root, t('creator.unspent', { n: left }));
      return;
    }
    if (this.c.name.trim()) this.finish();
    else this.askName();
  }
  private finish(): void {
    this.c.name = this.c.name.trim();
    this.host.start(copyCharacter(this.c));
  }

  private overlay(title: string, cls: string, ...body: HTMLElement[]): () => void {
    const el = h('div', { class: 'screen shade cover' }, h('div', { class: `panel ${cls}` }, h('h2', {}, title), ...body));
    this.el.append(el);
    return () => el.remove();
  }

  private askName(): void {
    const field = h('input', { type: 'text', class: 'cname', maxLength: 28, placeholder: t('creator.name'), 'aria-label': t('creator.name'), autocomplete: 'off', spellcheck: 'false' });
    const go = (): void => {
      if (!field.value.trim()) return field.focus();
      this.setName(field.value, false);
      close();
      this.finish();
    };
    // A good name is there already. Nobody needs a keyboard to begin
    field.value = randomName(this.c, random);
    field.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') go();
    };
    const close = this.overlay(
      t('creator.askName'),
      'casks',
      h('div', { class: 'cnamebox' }, field, button(t('creator.random'), () => (field.value = randomName(this.c, random)), 'purple')),
      h('div', { class: 'row' }, button(t('back'), () => close()), button(t('creator.begin'), go, 'crimson cbegin')),
    );
    if (document.body.classList.contains('usingpad')) this.el.querySelector<HTMLElement>('.cover .cbegin')?.focus();
    else {
      field.focus();
      field.select();
    }
  }

  private presets(): void {
    const list = h('div', { class: 'cslots' });
    const draw = (): void => {
      const saved = readPresets(this.host.store);
      list.replaceChildren(
        ...Array.from({ length: PRESETS }, (_, i) => {
          const s = saved[i] ?? null;
          const face = h('canvas', { class: 'thumb' });
          if (s) put(face, toCanvas(portrait(s, 44)));
          else face.width = face.height = 44;
          return h(
            'div',
            { class: 'cslot' },
            face,
            h('span', {}, s ? s.name || t('creator.noName') : t('creator.empty')),
            h('small', {}, s ? `${peopleOf(s).name} ${classes.get(s.job)!.name}` : ''),
            button(t('creator.keep'), () => {
              const ok = writePreset(this.host.store, i, copyCharacter(this.c));
              toast(this.host.root, t(ok ? 'creator.kept' : 'save.failed'));
              draw();
            }),
            s
              ? button(t('creator.use'), () => {
                  this.c = s;
                  this.touched = true;
                  if (peopleOf(s).race === 'human') this.homeland = s.people;
                  this.setName(s.name, false);
                  this.preview.show(this.c);
                  this.preview.face();
                  this.draw();
                  close();
                }, 'crimson')
              : null,
          );
        }),
      );
    };
    draw();
    const close = this.overlay(t('creator.looksTitle'), 'cpresets', h('p', { class: 'cnote' }, t('creator.looksNote')), list, h('div', { class: 'row' }, button(t('back'), () => close())));
  }

  // ---- Tabs ----

  private open(tab: Tab): void {
    this.tab = tab;
    const head = tab === 'face' || tab === 'hair' || tab === 'features' || tab === 'marks';
    this.preview.look(head ? 'head' : 'body', !head || tab === 'hair');
    this.panel.querySelector('.cbody')?.remove();
    this.draw();
  }

  private draw(): void {
    this.drawn++;
    if (this.pictures.size > 400) this.pictures.clear();
    this.tabs.replaceChildren(
      ...TABS.map((id) => {
        const b = h('button', { class: `btn ctab ${id === this.tab ? 'on' : ''}`, type: 'button', role: 'tab', 'data-key': `tab-${id}`, 'aria-selected': String(id === this.tab), onclick: () => this.open(id) }, t(`creator.${id}`));
        return b;
      }),
    );
    const old = this.panel.querySelector('.cbody');
    const places = old ? [old, ...old.querySelectorAll('.scroll')].map((e) => e.scrollTop) : [];
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.key;
    const body = h('div', { class: `cbody scroll ${this.tab}` }, ...this[this.tab]());
    this.panel.replaceChildren(body);
    [body, ...body.querySelectorAll('.scroll')].forEach((e, i) => (e.scrollTop = places[i] ?? 0));
    if (focus) this.el.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** A small picture of a hero, drawn as soon as there is time. */
  private thumb(slot: string, c: Character, whole = false, size = whole ? 56 : 48): HTMLCanvasElement {
    const el = h('canvas', { class: 'thumb', width: size, height: size });
    const { name: _n, points: _p, ...look } = c;
    const key = JSON.stringify([look, whole, size]);
    const ready = this.pictures.get(key);
    if (ready) {
      this.slots.set(slot, ready);
      put(el, ready);
    } else {
      const before = this.slots.get(slot);
      if (before) put(el, before);
      const now = this.drawn;
      void studio.portrait(copyCharacter(c), size, whole, () => now === this.drawn).then((p) => {
        if (!p) return;
        const done = toCanvas(p);
        this.pictures.set(key, done);
        this.slots.set(slot, done);
        put(el, done);
      });
    }
    return el;
  }

  private card(key: string, on: boolean, label: string, picture: Node | null, pick: () => void, cls = ''): HTMLElement {
    return h('button', { class: `btn pick ${on ? 'on' : ''} ${cls}`, type: 'button', 'data-key': key, 'aria-label': label, 'aria-pressed': String(on), onclick: pick }, picture, cls.includes('bare') ? null : h('span', {}, label));
  }

  /** A row of pictures of the hero, each with one thing changed. */
  private shapes(key: string, label: string, count: number, now: number, set: (c: Character, i: number) => void): HTMLElement {
    return group(
      label,
      h(
        'div',
        { class: 'cshapes' },
        ...Array.from({ length: count }, (_, i) => {
          const v = copyCharacter(this.c);
          set(v, i);
          return this.card(`${key}${i}`, i === now, `${label} ${i + 1}`, this.thumb(`${key}${i}`, v), () => this.change((c) => set(c, i)), 'bare');
        }),
      ),
    );
  }

  private swatches(key: string, label: string, colours: readonly number[], now: number, set: (c: number) => void, any = false): HTMLElement {
    const row = h('div', { class: 'cswatches' });
    for (const c of colours) {
      const b = h('button', { class: `swatch ${c === now ? 'on' : ''}`, type: 'button', 'data-key': `${key}${c}`, 'aria-label': `${label} ${css(c)}`, 'aria-pressed': String(c === now), onclick: () => set(c) });
      b.style.setProperty('--c', css(c));
      b.style.setProperty('--d', css(dim(c, 0.62)));
      row.append(b);
    }
    if (any) {
      const own = !colours.includes(now);
      const input = h('input', { type: 'color', 'aria-label': t('creator.anyColour'), 'data-key': `${key}wheel` });
      // No browser opens its colour window for a controller, so there the wheel spins
      input.onclick = (e) => {
        if (e.isTrusted) return;
        e.preventDefault();
        set(Math.floor(random() * 0xffffff));
      };
      input.value = css(now);
      input.onchange = () => set(hex(input.value.slice(1)));
      const el = h('label', { class: `swatch wheel ${own ? 'on' : ''}`, title: t('creator.anyColour') }, input);
      if (own) el.style.setProperty('--c', css(now));
      row.append(el);
    }
    return group(label, row);
  }

  private skins(): HTMLElement {
    const kind = { dragonborn: 'scales', aarakocra: 'feathers', minotaur: 'fur' }[this.c.people] ?? 'skin';
    return this.swatches('skin', t(`creator.${kind}`), skinsOf(this.c), this.c.skin, (v) => this.change((c) => (c.skin = v)));
  }

  private race(): HTMLElement[] {
    const now = peopleOf(this.c);
    const cards = [...new Set([...peoples.values()].map((p) => p.race))].map((race) => {
      const id = race === 'human' ? this.homeland : race;
      const p = peoples.get(id)!;
      const face = this.thumb(`race-${race}`, plainCharacter('fighter', id, this.c.body));
      return this.card(`race-${race}`, now.race === race, race === 'human' ? t('creator.human') : p.name, face, () => this.setPeople(id));
    });
    const info = h('div', { class: 'cinfo scroll' });
    if (now.race === 'human') {
      info.append(
        h('div', { class: 'chome' }, ...[...peoples.values()].filter((p) => p.race === 'human').map((p) => {
          const b = button(p.name, () => this.setPeople(p.id), p.id === now.id ? 'on' : '');
          b.dataset.key = `home-${p.id}`;
          return b;
        })),
      );
    }
    info.append(h('b', {}, now.name), h('p', {}, now.about), h('div', { class: 'cchips' }, ...bonusChips(now)), h('p', { class: 'cpassive' }, h('b', {}, now.passive), ` ${now.passiveText}`));
    if (now.id === 'dragonborn') info.append(h('p', { class: 'cnote' }, t('creator.dragonHint')));
    return [h('div', { class: 'cgrid' }, ...cards), info];
  }

  private body(): HTMLElement[] {
    const pick = (b: 'm' | 'f', label: string): HTMLElement => h('button', { class: `btn pick csex ${this.c.body === b ? 'on' : ''}`, type: 'button', 'data-key': `body-${b}`, 'aria-label': label, 'aria-pressed': String(this.c.body === b), onclick: () => this.setBody(b) }, icon(label));
    return [h('div', { class: 'row csexes' }, pick('m', 'male'), pick('f', 'female')), this.skins()];
  }

  private face(): HTMLElement[] {
    return [
      this.shapes('face', t('creator.face'), FACES, this.c.face, (c, i) => (c.face = i)),
      this.swatches('eyes', t('creator.eyes'), looks.eyes.map(hex), this.c.eyes, (v) => this.change((c) => (c.eyes = v)), true),
    ];
  }

  private hair(): HTMLElement[] {
    const p = this.c.people;
    const kind = { dragonborn: 'spikes', aarakocra: 'crest', minotaur: 'hornShape' }[p] ?? 'hair';
    const out = [this.shapes('hair', t(`creator.${kind}`), HAIRS, this.c.hair, (c, i) => (c.hair = i))];
    // A dragonborn's crest has the colour of its scales
    if (p === 'dragonborn') return out;
    const set = (v: number): void => this.change((c) => (c.hairColour = v));
    const list = p === 'aarakocra' ? 'creator.crestColour' : 'creator.hairColour';
    out.push(this.swatches('hc', t(list), looks.hairNatural.map(hex), this.c.hairColour, set), this.swatches('hf', t('creator.fantasy'), looks.hairFantasy.map(hex), this.c.hairColour, set, true));
    // The first row has no wheel, so an own colour lights up the wheel only when it is in neither row
    if (looks.hairNatural.map(hex).includes(this.c.hairColour)) out.at(-1)!.querySelector('.wheel')?.classList.remove('on');
    return out;
  }

  private feature(f: FeatureData): HTMLElement {
    const label = t(`feature.${f.key}`);
    if (f.kind === 'ancestry') {
      return group(
        label,
        h('div', { class: 'cblood' }, ...looks.ancestry.map((a, i) => {
          const b = this.card(`anc-${a.id}`, this.c.features.ancestry === i, `${a.name}: ${a.text}`, dot(hex(a.skins[0]!)), () => this.change((c) => {
            c.features.ancestry = i;
            settle(c);
          }));
          return b;
        })),
      );
    }
    if (f.kind === 'colour') return this.swatches(f.key, label, f.colours!.map(hex), this.c.features[f.key] ?? 0, (v) => this.change((c) => (c.features[f.key] = v)));
    return this.shapes(f.key, label, featureCount(f), this.c.features[f.key] ?? 0, (c, i) => (c.features[f.key] = i));
  }

  private features(): HTMLElement[] {
    const p = this.c.people;
    const list = featuresOf(this.c);
    const out: HTMLElement[] = [];
    if (p === 'minotaur') out.push(this.shapes('hair', t('creator.hornShape'), HAIRS, this.c.hair, (c, i) => (c.hair = i)));
    for (const f of list) {
      if (f.key === 'beads' && !this.c.features.beard) continue;
      out.push(this.feature(f));
      if (f.kind === 'ancestry') out.push(this.skins());
    }
    if (p === 'minotaur' || p === 'aarakocra' || p === 'goblin') out.splice(1, 0, this.skins());
    if (!out.length) out.push(h('p', { class: 'cnote big' }, t('creator.noFeatures')));
    if (this.c.job === 'sorcerer') out.push(h('p', { class: 'cnote' }, t(this.c.path ? 'creator.bloodHint' : 'creator.pickBlood')));
    return out;
  }

  private marks(): HTMLElement[] {
    const list = ['', ...looksOf(this.c).marks];
    const wear = group(
      t('creator.marks'),
      h('div', { class: 'cshapes' }, ...list.map((id) => {
        const v = copyCharacter(this.c);
        v.mark = id;
        return this.card(`mark-${id}`, this.c.mark === id, id ? t(`mark.${id}`) : t('creator.none'), this.thumb(`mark-${id}`, v), () => this.change((c) => (c.mark = id)));
      })),
    );
    const paint = this.swatches('paint', t('creator.paint'), looks.paint.map(hex), this.c.markColour, (v) => {
      this.ownPaint = true;
      this.change((c) => {
        c.markColour = v;
        // Choosing a colour with nothing painted yet means: paint me
        if (!c.mark) c.mark = looksOf(c).marks[0]!;
      });
    }, true);
    const scars = group(
      t('creator.scars'),
      h('div', { class: 'cshapes' }, ...SCARS.map((id) => {
        const on = this.c.scars.includes(id);
        const v = copyCharacter(this.c);
        v.scars = [id];
        return this.card(`scar-${id}`, on, t(`scar.${id}`), this.thumb(`scar-${id}`, v), () => this.change((c) => (c.scars = on ? c.scars.filter((s) => s !== id) : [...c.scars, id])));
      })),
    );
    return [wear, paint, scars];
  }

  private class(): HTMLElement[] {
    const c = this.c;
    const cards = [...classes.values()].map((j) => {
      const v = copyCharacter(c);
      // On a people that cannot take the oath, the picture still shows the armour
      setJob(v, j.id);
      return this.card(`job-${j.id}`, c.job === j.id, j.name, this.thumb(`job-${j.id}`, v, true), () => this.setClass(j.id));
    });
    const j = classes.get(c.job)!;
    const info = h('div', { class: 'cinfo scroll' }, h('b', {}, j.name), h('em', {}, j.line));
    const choice = classChoices[c.job];
    if (choice) {
      const now = choice.options.find((o) => o.id === c.path);
      info.append(
        h('span', { class: 'cask' }, choice.title),
        h('div', { class: `cblood ${c.job}` }, ...choice.options.map((o) => this.card(`path-${o.id}`, o.id === c.path, o.name, o.colours ? dot(...o.colours.map(hex)) : null, () => {
          this.change((x) => (x.path = o.id), false);
          this.preview.face();
        }))),
        h('p', { class: 'cnote' }, now ? now.text : t('creator.pickBlood')),
      );
    }
    for (const a of j.abilities) info.append(h('p', {}, h('b', {}, a.name), ` ${a.text}`));
    return [h('div', { class: 'cgrid' }, ...cards), info];
  }

  private stats(): HTMLElement[] {
    const p = this.c.points;
    const bonus = peopleOf(this.c).bonus;
    const total = scoresOf(this.c);
    const left = pointsLeft(p);
    const step = (s: Stat, d: 1 | -1): HTMLElement => {
      const ok = d > 0 ? canRaise(p, s) : canLower(p, s);
      const b = h('button', { class: 'btn cstep', type: 'button', 'data-key': `${s}${d}`, 'aria-label': `${t(`stat.${s}`)} ${d > 0 ? '+' : '−'}1`, 'aria-disabled': String(!ok), onclick: () => {
        this.statShown = s;
        if (ok) this.change((c) => (c.points[s] += d), false);
        else this.draw();
      } }, d > 0 ? '+' : '−');
      return b;
    };
    return [
      h('div', { class: 'cstattop' }, button(t('creator.recommended'), () => this.change((c) => (c.points = recommended(c.job)), false), 'purple'), h('div', { class: `cleft ${left ? 'some' : ''}` }, h('b', {}, String(left)), ` ${t('creator.left')}`)),
      h('div', { class: 'cstats' }, ...STATS.map((s) => {
        const b = bonus[s];
        return h(
          'div',
          { class: `cstat ${this.statShown === s ? 'on' : ''}` },
          h('button', { class: 'cstatname', type: 'button', 'data-key': `name-${s}`, onclick: () => {
            this.statShown = s;
            this.draw();
          } }, t(`stat.${s}`)),
          h('span', { class: 'cscore' }, h('b', {}, String(total[s])), b ? h('i', { class: b > 0 ? 'up' : 'down' }, `${p[s]} ${b > 0 ? '+' : '−'}${Math.abs(b)}`) : h('i', {}, '')),
          step(s, -1),
          step(s, 1),
        );
      })),
      h('p', { class: 'cnote cexplain' }, h('b', {}, t(`stat.${this.statShown}`)), ` ${t(`stat.${this.statShown}.text`)}`),
      h('p', { class: 'cnote' }, h('i', { class: 'up' }, '+'), ` ${t('creator.bonusNote', { people: peopleOf(this.c).name })}`),
    ];
  }
}

function put(el: HTMLCanvasElement, from: HTMLCanvasElement): void {
  el.width = from.width;
  el.height = from.height;
  el.getContext('2d')!.drawImage(from, 0, 0);
}
const group = (label: string, ...body: HTMLElement[]): HTMLElement => h('section', { class: 'cgroup' }, h('span', {}, label), ...body);
/** A drop of one or more colours. */
function dot(...colours: number[]): HTMLElement {
  const el = h('i', { class: 'drop' });
  const n = colours.length;
  el.style.background = n === 1 ? css(colours[0]!) : `linear-gradient(120deg, ${colours.map((c, i) => `${css(c)} ${(i / n) * 100}% ${((i + 1) / n) * 100}%`).join(', ')})`;
  return el;
}
function bonusChips(p: PeopleData): HTMLElement[] {
  const chips = STATS.filter((s) => p.bonus[s]).map((s) => h('span', { class: p.bonus[s] > 0 ? 'up' : 'down' }, `${p.bonus[s] > 0 ? '+' : '−'}${Math.abs(p.bonus[s])} ${t(`stat.${s}`)}`));
  if (p.speed) chips.push(h('span', { class: p.speed > 0 ? 'up' : 'down' }, t(p.speed > 0 ? 'creator.fast' : 'creator.slow')));
  return chips;
}
