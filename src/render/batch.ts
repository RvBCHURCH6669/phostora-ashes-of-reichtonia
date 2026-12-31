import { Sprite, type BLEND_MODES, type Container, type Texture } from 'pixi.js';

export interface DrawOptions {
  /** Which point of the picture sits on the spot, from 0 to 1. */
  ax?: number;
  ay?: number;
  sx?: number;
  sy?: number;
  turn?: number;
  /** Bends the picture sideways, around the spot it stands on. */
  skew?: number;
  tint?: number;
  alpha?: number;
  z?: number;
}

/** Draws sprites that change every frame. It reuses old sprites, so nothing is thrown away while you play. */
export class Batch {
  private readonly pool: Sprite[] = [];
  private used = 0;

  constructor(
    private readonly layer: Container,
    private readonly blend: BLEND_MODES = 'normal',
  ) {}

  begin(): void {
    this.used = 0;
  }

  draw(texture: Texture, x: number, y: number, o: DrawOptions = {}): void {
    let s = this.pool[this.used];
    if (!s) {
      s = new Sprite();
      s.blendMode = this.blend;
      this.pool.push(s);
      this.layer.addChild(s);
    }
    this.used++;
    s.visible = true;
    s.texture = texture;
    s.anchor.set(o.ax ?? 0.5, o.ay ?? 0.5);
    s.position.set(x, y);
    s.scale.set(o.sx ?? 1, o.sy ?? o.sx ?? 1);
    s.skew.set(o.skew ?? 0, 0);
    s.rotation = o.turn ?? 0;
    s.tint = o.tint ?? 0xffffff;
    s.alpha = o.alpha ?? 1;
    if (o.z !== undefined) s.zIndex = o.z;
  }

  end(): void {
    for (let i = this.used; i < this.pool.length; i++) this.pool[i]!.visible = false;
  }
}
