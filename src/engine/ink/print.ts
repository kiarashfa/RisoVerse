import { clamp01 } from '../math';
import { polyPath, type Pt } from '../geom';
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

  constructor(
    readonly w: number,
    readonly h: number,
    palette: Palette,
    { scale = 2, cell = 2.8, seed = 1, ox = 0, oy = 0 }: PrintOptions = {},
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
  }

  /** Solid, unscreened ink: linework and fine marks. */
  ink(path: Path2D, id: InkId = this.key, alpha = 1): void {
    const p = this.planes.get(id);
    if (!p) return;
    p.line.globalCompositeOperation = 'source-over';
    p.line.fillStyle = `rgba(0,0,0,${alpha})`;
    p.line.fill(path);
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
    try {
      draw();
    } finally {
      this.each((ctx) => ctx.restore());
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
