import { clamp01 } from '../math';
import { polyPath, type Pt, type Rect } from '../geom';
import { strokeOutline, wobble, type StrokeOptions } from '../line/stroke';
import { hexToRgb, misregOf, type InkId, type Palette, type Tones } from './inks';
import type { ScreenJob } from './screen';
import { context2d, createCanvas, type AnyContext2D } from './surface';

export interface PrintOptions {
  /** Pixels per sheet unit. */
  scale?: number;
  /** Halftone cell size in sheet units. */
  cell?: number;
  seed?: number;
  /** Sheet-unit origin of this surface, so tiles share one screen and one paper. */
  ox?: number;
  oy?: number;
  /** Also record everything painted, ink or paper, as a mask for cutting out sprites. */
  cover?: boolean;
}

export interface FillOptions {
  /** Clear every ink beneath the shape first (default), or print on top of it. */
  knockout?: boolean;
  rule?: CanvasFillRule;
}

interface Planes {
  tone: AnyContext2D;
  line: AnyContext2D;
}

/**
 * An ink-separated drawing surface in sheet units. Each ink owns a screened tone plane
 * and a solid line plane, stored as alpha. A fill knocks out everything beneath it
 * unless it overprints, which is how a riso job is separated by hand.
 */
export class Print {
  readonly pw: number;
  readonly ph: number;
  readonly scale: number;
  readonly cell: number;
  readonly seed: number;
  readonly ox: number;
  readonly oy: number;
  readonly palette: Palette;
  /** The key ink (printed last, carries the linework): the palette's final entry. */
  readonly key: InkId;
  private readonly planes = new Map<InkId, Planes>();
  /** Union of every mark made, when the surface records coverage. */
  readonly cover: AnyContext2D | null;

  constructor(
    readonly w: number,
    readonly h: number,
    palette: Palette,
    { scale = 2, cell = 2.8, seed = 1, ox = 0, oy = 0, cover = false }: PrintOptions = {},
  ) {
    if (!palette.length) throw new Error('Print needs at least one ink');
    this.palette = palette;
    this.key = palette[palette.length - 1]!.id;
    this.scale = scale;
    this.cell = cell;
    this.seed = seed;
    this.ox = ox;
    this.oy = oy;
    this.pw = Math.ceil(w * scale);
    this.ph = Math.ceil(h * scale);
    for (const ink of palette) this.planes.set(ink.id, { tone: this.plane(), line: this.plane() });
    this.cover = cover ? this.plane() : null;
  }

  private covered(path: Path2D, rule: CanvasFillRule = 'nonzero'): void {
    if (!this.cover) return;
    this.cover.fillStyle = '#000';
    this.cover.fill(path, rule);
  }

  private plane(): AnyContext2D {
    const ctx = context2d(createCanvas(this.pw, this.ph), true);
    ctx.setTransform(this.scale, 0, 0, this.scale, -this.ox * this.scale, -this.oy * this.scale);
    return ctx;
  }

  private each(fn: (ctx: AnyContext2D) => void): void {
    for (const p of this.planes.values()) {
      fn(p.tone);
      fn(p.line);
    }
  }

  /** Fills a shape with a tone per ink. */
  fill(path: Path2D, tones: Tones, { knockout = true, rule = 'nonzero' }: FillOptions = {}): void {
    if (knockout) this.erase(path, rule);
    else this.covered(path, rule);
    for (const id in tones) {
      const t = tones[id];
      const p = this.planes.get(id);
      if (!t || !p) continue;
      p.tone.globalCompositeOperation = 'source-over';
      p.tone.fillStyle = `rgba(0,0,0,${clamp01(t)})`;
      p.tone.fill(path, rule);
    }
  }

  overprint(path: Path2D, tones: Tones, rule: CanvasFillRule = 'nonzero'): void {
    this.fill(path, tones, { knockout: false, rule });
  }

  /** Knocks a shape out of every ink, down to bare paper. */
  erase(path: Path2D, rule: CanvasFillRule = 'nonzero'): void {
    this.each((ctx) => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.fill(path, rule);
      ctx.globalCompositeOperation = 'source-over';
    });
    this.covered(path, rule);
  }

  /** Solid, unscreened ink: linework and fine marks. */
  ink(path: Path2D, id: InkId = this.key, alpha = 1): void {
    const p = this.planes.get(id);
    if (!p) return;
    p.line.globalCompositeOperation = 'source-over';
    p.line.fillStyle = `rgba(0,0,0,${alpha})`;
    p.line.fill(path);
    this.covered(path);
  }

  /** Printed on every drum, as registration marks are, so misregistration shows on it. */
  registration(path: Path2D): void {
    for (const ink of this.palette) this.ink(path, ink.id);
  }

  clip(path: Path2D, draw: () => void, rule: CanvasFillRule = 'nonzero'): void {
    this.each((ctx) => {
      ctx.save();
      ctx.clip(path, rule);
    });
    this.cover?.save();
    this.cover?.clip(path, rule);
    try {
      draw();
    } finally {
      this.each((ctx) => ctx.restore());
      this.cover?.restore();
    }
  }

  /** A tapered, wobbling line in solid ink. */
  stroke(pts: readonly Pt[], opts: StrokeOptions = {}, id: InkId = this.key): void {
    const outline = strokeOutline(pts, opts);
    if (outline.length) this.ink(polyPath(outline), id);
  }

  /** A filled shape whose edge wobbles, with an optional wobbling outline. Returns the edge. */
  shape(
    pts: readonly Pt[],
    tones: Tones,
    { seed = 1, amp = 0.45, outline = 1, knockout = true, ink = this.key }: ShapeOptions = {},
  ): Pt[] {
    const edge = wobble(pts, { amp, seed, closed: true });
    this.fill(polyPath(edge), tones, { knockout });
    if (outline > 0)
      this.stroke(edge, { w: outline, seed: seed + 1, amp: 0.25, closed: true, taper: 0 }, ink);
    return edge;
  }

  /**
   * The sheet-unit bounds of everything painted so far, from the coverage mask, or null
   * when nothing was. Needs `cover`.
   */
  coverBounds(): Rect | null {
    if (!this.cover) return null;
    const { data } = this.cover.getImageData(0, 0, this.pw, this.ph);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < this.ph; y++)
      for (let x = 0; x < this.pw; x++) {
        if (data[(y * this.pw + x) * 4 + 3]! < 8) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    if (x1 < 0) return null;
    const k = 1 / this.scale;
    return { x: this.ox + x0 * k, y: this.oy + y0 * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k };
  }

  /** Reads the planes out as a screening job. */
  toJob(): ScreenJob {
    const tone: Uint8ClampedArray[] = [];
    const line: Uint8ClampedArray[] = [];
    for (const ink of this.palette) {
      const p = this.planes.get(ink.id)!;
      tone.push(p.tone.getImageData(0, 0, this.pw, this.ph).data);
      line.push(p.line.getImageData(0, 0, this.pw, this.ph).data);
    }
    return {
      width: this.pw,
      height: this.ph,
      scale: this.scale,
      ox: this.ox,
      oy: this.oy,
      cell: this.cell,
      seed: this.seed,
      inks: this.palette.map((ink, i) => ({
        rgb: hexToRgb(ink.hex),
        angle: ink.angle,
        opacity: ink.opacity ?? 0.9,
        misreg: misregOf(this.palette, i),
      })),
      tone,
      line,
    };
  }
}

export interface ShapeOptions {
  seed?: number;
  amp?: number;
  /** Outline pen width; 0 for none. */
  outline?: number;
  knockout?: boolean;
  ink?: InkId;
}
