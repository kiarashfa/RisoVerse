import { clamp, easeInOutCubic, lerp } from '../math';
import type { Rect } from '../geom';

/** Where the camera looks: a sheet-unit centre and a zoom in CSS pixels per sheet unit. */
export interface View {
  x: number;
  y: number;
  zoom: number;
}

export interface Viewport {
  width: number;
  height: number;
}

interface Flight {
  from: View;
  to: View;
  t0: number;
  duration: number;
}

/**
 * Camera maths without the DOM: drag with inertia, wheel zoom anchored on a point,
 * fit, and eased fly-to. Times are in milliseconds and supplied by the caller.
 */
export class Camera {
  view: View = { x: 0, y: 0, zoom: 1 };
  viewport: Viewport = { width: 1, height: 1 };
  minZoom = 0.05;
  maxZoom = 8;
  private vx = 0;
  private vy = 0;
  private flight: Flight | null = null;

  setViewport(width: number, height: number): void {
    this.viewport = { width: Math.max(1, width), height: Math.max(1, height) };
  }

  /** Screen (CSS px) to sheet units. */
  toSheet(sx: number, sy: number): [number, number] {
    const { x, y, zoom } = this.view;
    return [x + (sx - this.viewport.width / 2) / zoom, y + (sy - this.viewport.height / 2) / zoom];
  }

  /** Sheet units to screen (CSS px). */
  toScreen(wx: number, wy: number): [number, number] {
    const { x, y, zoom } = this.view;
    return [(wx - x) * zoom + this.viewport.width / 2, (wy - y) * zoom + this.viewport.height / 2];
  }

  /** The visible sheet rectangle. */
  visible(): Rect {
    const [x0, y0] = this.toSheet(0, 0);
    const [x1, y1] = this.toSheet(this.viewport.width, this.viewport.height);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** The view that fits a rect with a margin fraction around it. */
  fitView(r: Rect, margin = 0.06): View {
    const zoom = clamp(
      Math.min(
        this.viewport.width / (r.w * (1 + 2 * margin)),
        this.viewport.height / (r.h * (1 + 2 * margin)),
      ),
      this.minZoom,
      this.maxZoom,
    );
    return { x: r.x + r.w / 2, y: r.y + r.h / 2, zoom };
  }

  /** Drags by a screen delta. */
  panBy(dx: number, dy: number): void {
    this.flight = null;
    this.view = {
      ...this.view,
      x: this.view.x - dx / this.view.zoom,
      y: this.view.y - dy / this.view.zoom,
    };
  }

  /** Releases a drag with a screen velocity in px/ms. */
  fling(vx: number, vy: number): void {
    this.vx = vx;
    this.vy = vy;
  }

  stop(): void {
    this.vx = 0;
    this.vy = 0;
    this.flight = null;
  }

  /** Zooms by a factor keeping the sheet point under (sx, sy) fixed on screen. */
  zoomAt(factor: number, sx: number, sy: number): void {
    this.flight = null;
    const [wx, wy] = this.toSheet(sx, sy);
    const zoom = clamp(this.view.zoom * factor, this.minZoom, this.maxZoom);
    this.view = {
      zoom,
      x: wx - (sx - this.viewport.width / 2) / zoom,
      y: wy - (sy - this.viewport.height / 2) / zoom,
    };
  }

  flyTo(to: View, now: number, duration = 1600): void {
    this.vx = this.vy = 0;
    this.flight = { from: { ...this.view }, to, t0: now, duration: Math.max(1, duration) };
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  get flightTarget(): View | null {
    return this.flight?.to ?? null;
  }

  /**
   * Advances inertia and flights. Returns true while the view is still changing.
   * Flights travel in log-zoom so a zoom-out-and-in reads as one smooth move.
   */
  update(now: number, dt: number): boolean {
    if (this.flight) {
      const f = this.flight;
      const t = clamp((now - f.t0) / f.duration, 0, 1);
      const e = easeInOutCubic(t);
      const z = Math.exp(lerp(Math.log(f.from.zoom), Math.log(f.to.zoom), e));
      // A gentle pull-back mid-flight keeps long moves legible.
      const dist =
        Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y) * Math.min(f.from.zoom, f.to.zoom);
      const span = Math.min(this.viewport.width, this.viewport.height);
      const dip = 1 - Math.min(0.45, dist / (span * 4)) * Math.sin(Math.PI * e);
      this.view = { x: lerp(f.from.x, f.to.x, e), y: lerp(f.from.y, f.to.y, e), zoom: z * dip };
      if (t >= 1) {
        this.view = { ...f.to };
        this.flight = null;
      }
      return true;
    }
    if (this.vx !== 0 || this.vy !== 0) {
      this.panBy(this.vx * dt, this.vy * dt);
      const decay = Math.pow(0.0035, dt / 1000);
      this.vx *= decay;
      this.vy *= decay;
      if (Math.hypot(this.vx, this.vy) < 0.01) this.vx = this.vy = 0;
      return true;
    }
    return false;
  }
}
