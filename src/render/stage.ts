import { autoDetectRenderer, Container, RenderTexture, Sprite, type Renderer } from 'pixi.js';
import { settings, type Point, type Quality } from '../core/settings';
import { toPicture } from '../core/space';
import { Grade } from './grade';

export interface QualityLevel {
  bloom: number;
  /** The colours of the place are laid over the finished picture. */
  grade: boolean;
  particles: number;
  lightScale: number;
}
export const QUALITY: Record<Quality, QualityLevel> = {
  low: { bloom: 0, grade: false, particles: 0.35, lightScale: 0.25 },
  medium: { bloom: 0.8, grade: true, particles: 0.7, lightScale: 0.5 },
  high: { bloom: 1, grade: true, particles: 1, lightScale: 0.5 },
};

/**
 * Draws the world small, at true pixel size, then blows it up with sharp edges.
 * The passes are: world, light (darkens it), glow (brightens it), then a soft bloom on top.
 */
export class Stage {
  renderer!: Renderer;
  /** Art pixels to real screen pixels. */
  scale = 3;
  private page = { x: 0, y: 0, dpr: 1 };
  viewW = 480;
  viewH = 270;
  /** Centre of the view, in art pixels. */
  readonly cam = { x: 0, y: 0 };
  readonly shake = { x: 0, y: 0 };
  /** Colour of the dark, from 0 to 1 for red, green and blue. */
  ambient: [number, number, number] = [1, 1, 1];

  readonly world = new Container();
  readonly ground = new Container();
  readonly decals = new Container();
  readonly warnings = new Container();
  readonly shadows = new Container();
  readonly sorted = new Container({ sortableChildren: true });
  readonly above = new Container();
  readonly lights = new Container();
  readonly glow = new Container();
  /** Sharp text and markers that light does not touch. */
  readonly labels = new Container();

  /** How much more than usual the camera sees: 1 is normal, 2 twice as far each way. Only films use it. */
  private far = 1;
  /** The largest `far` the textures have room for. */
  private room = 1;
  private readonly screen = new Container();
  private readonly lightHolder = new Container();
  private readonly glowHolder = new Container();
  private readonly worldSprite = new Sprite();
  private readonly lightSprite = new Sprite();
  private readonly glowSprite = new Sprite();
  private readonly bloomSprite = new Sprite();
  /** The colours of the place. */
  readonly grade = new Grade();
  private readonly gradeHolder = new Container();
  private readonly rawSprite = new Sprite();
  private gradeRT: RenderTexture | null = null;
  private worldRT!: RenderTexture;
  private lightRT!: RenderTexture;
  private glowRT!: RenderTexture;
  private bloomRT!: RenderTexture;

  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.renderer = await autoDetectRenderer({
      canvas,
      preference: 'webgl',
      antialias: false,
      autoDensity: false,
      resolution: 1,
      backgroundColor: 0x0b0612,
      powerPreference: 'high-performance',
    });
    this.world.addChild(this.ground, this.decals, this.warnings, this.shadows, this.sorted, this.above);
    this.lightHolder.addChild(this.lightSprite);
    this.glowHolder.addChild(this.glowSprite);
    this.gradeHolder.addChild(this.rawSprite);
    this.rawSprite.filters = [this.grade.filter];
    this.glow.sortableChildren = true;
    this.lightSprite.blendMode = 'multiply';
    this.bloomSprite.blendMode = 'add';
    this.screen.addChild(this.worldSprite, this.bloomSprite, this.labels);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /** Picks a whole-number pixel size so the art stays crisp on any screen. */
  resize(): void {
    const dpr = Math.min(4, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.round(innerWidth * dpr));
    const h = Math.max(200, Math.round(innerHeight * dpr));
    this.renderer.resize(w, h);
    // Asking the page for its size every frame would make it work everything out again
    this.page = { x: innerWidth / 2, y: innerHeight / 2, dpr };
    const target = { near: 350, normal: 430, far: 540 }[settings.camera];
    const byArea = Math.round(Math.sqrt(w * h) / target);
    const byHeight = Math.ceil(h / 420);
    this.scale = Math.max(1, byArea, settings.camera === 'far' ? 1 : byHeight);
    // Two spare pixels each way let the camera slide smoothly between whole pixels.
    this.base = this.scale;
    this.viewW = Math.ceil((w * this.room) / this.scale) + 4;
    this.viewH = Math.ceil((h * this.room) / this.scale) + 4;
    const q = QUALITY[settings.quality];
    for (const rt of [this.worldRT, this.lightRT, this.glowRT, this.bloomRT, this.gradeRT]) rt?.destroy(true);
    this.gradeRT = q.grade ? RenderTexture.create({ width: this.viewW, height: this.viewH, scaleMode: 'nearest', antialias: false }) : null;
    this.worldRT = RenderTexture.create({ width: this.viewW, height: this.viewH, scaleMode: 'nearest', antialias: false });
    this.lightRT = RenderTexture.create({ width: Math.ceil(this.viewW * q.lightScale), height: Math.ceil(this.viewH * q.lightScale), scaleMode: 'linear' });
    this.glowRT = RenderTexture.create({ width: this.viewW, height: this.viewH, scaleMode: 'linear', antialias: false });
    this.bloomRT = RenderTexture.create({ width: Math.ceil(this.viewW / 4), height: Math.ceil(this.viewH / 4), scaleMode: 'linear' });
    this.worldSprite.texture = this.gradeRT ?? this.worldRT;
    this.rawSprite.texture = this.worldRT;
    this.lightSprite.texture = this.lightRT;
    this.glowSprite.texture = this.glowRT;
    this.bloomSprite.texture = this.bloomRT;
    this.see(1);
  }
  private see(far: number): void {
    this.far = far;
    this.scale = this.base / far;
    this.viewW = Math.ceil(this.renderer.width / this.scale) + 4;
    this.viewH = Math.ceil(this.renderer.height / this.scale) + 4;
  }
  private base = 3;
  /** Lets the camera rise (more than 1) or come closer (less than 1). When it goes higher than before, new textures are made. */
  zoom(far: number): void {
    // Down on the ground again the large textures are not needed any more
    const room = far <= 1 ? 1 : Math.max(this.room, far);
    if (room !== this.room) {
      this.room = room;
      this.resize();
    }
    this.see(far);
  }
  get height(): number {
    return this.far;
  }

  /** Where a ground position is on the web page, in page pixels. Used to aim with the mouse. */
  toPage(x: number, y: number, z = 0): Point {
    const p = toPicture(x, y, z);
    const k = this.scale / this.page.dpr;
    return { x: this.page.x + (p.x - this.cam.x) * k, y: this.page.y + (p.y - this.cam.y) * k };
  }

  /** True when something at this picture position could be on screen. */
  sees(px: number, py: number, margin: number): boolean {
    return Math.abs(px - this.cam.x) < this.viewW / 2 + margin && Math.abs(py - this.cam.y) < this.viewH / 2 + margin;
  }

  render(): void {
    const r = this.renderer;
    const left = this.cam.x + this.shake.x - this.viewW / 2;
    const top = this.cam.y + this.shake.y - this.viewH / 2;
    const ox = Math.floor(left);
    const oy = Math.floor(top);
    const q = QUALITY[settings.quality];
    const ls = q.lightScale;

    this.world.position.set(-ox, -oy);
    r.render({ container: this.world, target: this.worldRT, clear: true, clearColor: [0.02, 0.01, 0.035, 1] });

    this.lights.scale.set(ls);
    this.lights.position.set(-ox * ls, -oy * ls);
    r.render({ container: this.lights, target: this.lightRT, clear: true, clearColor: [...this.ambient, 1] });
    this.lightSprite.scale.set(1 / ls);
    r.render({ container: this.lightHolder, target: this.worldRT, clear: false });

    // Glows are drawn on black first, with dark shapes for bodies and walls, so fire behind something stays behind it.
    this.glow.position.set(-ox, -oy);
    r.render({ container: this.glow, target: this.glowRT, clear: true, clearColor: [0, 0, 0, 1] });
    this.glowSprite.scale.set(1);
    this.glowSprite.blendMode = 'add';
    r.render({ container: this.glowHolder, target: this.worldRT, clear: false });
    this.bloomSprite.visible = q.bloom > 0;
    if (q.bloom > 0) {
      this.glowSprite.scale.set(0.25);
      this.glowSprite.blendMode = 'normal';
      r.render({ container: this.glowHolder, target: this.bloomRT, clear: true, clearColor: [0, 0, 0, 1] });
    }

    if (this.gradeRT) {
      // A camera that is far up fills more of the sheet than one on the ground
      const { source } = this.worldRT;
      this.grade.apply([Math.min(1, this.viewW / source.width), Math.min(1, this.viewH / source.height)]);
      r.render({ container: this.gradeHolder, target: this.gradeRT, clear: true });
    }
    const s = this.scale;
    const fx = Math.round((ox - left - 0) * s) + (this.renderer.width - this.viewW * s) / 2;
    const fy = Math.round((oy - top - 0) * s) + (this.renderer.height - this.viewH * s) / 2;
    this.worldSprite.scale.set(s);
    this.worldSprite.position.set(Math.round(fx), Math.round(fy));
    this.bloomSprite.scale.set(s * 4);
    this.bloomSprite.position.set(Math.round(fx), Math.round(fy));
    this.bloomSprite.alpha = q.bloom * 0.55;
    this.labels.scale.set(s);
    this.labels.position.set(Math.round(fx) - ox * s, Math.round(fy) - oy * s);
    r.render({ container: this.screen, clear: true });
  }

  /** Up on a wall the ground is part of the picture that is sorted: stains, warnings and shadows go right on top of the walls. */
  raise(on: boolean): void {
    const low = [this.decals, this.warnings, this.shadows];
    low.forEach((c, i) => {
      if (on) {
        c.zIndex = -4e3 + i;
        this.sorted.addChild(c);
      } else this.world.addChildAt(c, 1 + i);
    });
  }
  /** Takes everything off the stage without throwing it away. What it returns brings all of it back, or, with `false`, lets it go for good. */
  aside(): (back: boolean) => void {
    const layers = [this.ground, this.decals, this.warnings, this.shadows, this.sorted, this.above, this.lights, this.glow, this.labels];
    const kept = layers.map((c) => c.removeChildren());
    return (back) => layers.forEach((c, i) => {
      for (const q of kept[i]!) if (back) c.addChild(q);
      else q.destroy({ children: true });
    });
  }
  /** Empties every layer when the player goes somewhere new. */
  clear(): void {
    if (this.decals.parent !== this.world) this.raise(false);
    for (const c of [this.ground, this.decals, this.warnings, this.shadows, this.sorted, this.above, this.lights, this.glow, this.labels]) {
      for (const child of c.removeChildren()) child.destroy({ children: true });
    }
  }
}
