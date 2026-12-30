import { survey, type City } from '../world/city';
import { h } from './dom';

const TINTS = ['#e0584a', '#e8a13c', '#d8d04c', '#6cc05a', '#4ab8c8', '#6a7ce8', '#b868d8', '#e878b0', '#a8764a', '#8ad8a8', '#c8c8d8', '#f0e0a0', '#58a0e8', '#f8f0d0'];

/** A test picture for the debug menu: every part of the city that the walls really cut off, counted ring by ring. */
export class Sections {
  private readonly el: HTMLElement;
  private readonly dot: HTMLElement;
  constructor(root: HTMLElement, private readonly city: City) {
    const { label, areas } = survey(city);
    const c = document.createElement('canvas');
    c.width = city.w;
    c.height = city.h;
    const g = c.getContext('2d')!;
    for (let y = 0; y < city.h; y++) for (let x = 0; x < city.w; x++) {
      const n = label[y * city.w + x]!;
      const area = n ? areas[n - 1]! : null;
      g.fillStyle = area ? (area.ring ? TINTS[areas.filter((a) => a.ring).indexOf(area) % TINTS.length]! : '#1c2a1c') : '#100c18';
      g.fillRect(x, y, 1, 1);
    }
    g.textAlign = 'center';
    g.font = 'bold 11px sans-serif';
    g.lineWidth = 3;
    const nth: Record<string, number> = {};
    for (const a of areas) if (a.ring) {
      const text = String((nth[a.ring] = (nth[a.ring] ?? 0) + 1));
      g.strokeText(text, a.x, a.y + 4);
      g.fillStyle = '#fff';
      g.fillText(text, a.x, a.y + 4);
    }
    const rows = city.fort.rings.map((r) => `${r.id}: ${areas.filter((a) => a.ring === r.id).length} of ${r.sections.length}`);
    this.dot = h('i', {});
    this.el = h('div', { class: 'sections' }, h('div', { class: 'plan' }, c, this.dot), ...rows.map((x) => h('p', {}, x)));
    root.append(this.el);
  }
  at(x: number, y: number): void {
    this.dot.style.left = `${(x / this.city.w) * 100}%`;
    this.dot.style.top = `${(y / this.city.h) * 100}%`;
  }
  remove(): void {
    this.el.remove();
  }
}
