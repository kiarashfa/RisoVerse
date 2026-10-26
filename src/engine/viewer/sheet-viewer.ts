import { bakeActor, bakeFurniture, bakeScene, BOIL_VARIANTS, type ActorSprites, type Sprite } from '../bake';
import { Camera, type View } from '../camera/camera';
import { rectsIntersect, type Rect } from '../geom';
import type { InkId, Palette } from '../ink/inks';
import { paperScaleFor, paperTile } from '../ink/paper';
import { ScreenPool } from '../ink/pool';
import { clamp, clamp01 } from '../math';
import { sceneExtent, type SceneFrame } from '../scene';
import { cropMarks, edgeTargets, rule, swatchStrip, type FurnitureTile } from '../sheet/furniture';
import { layoutSheet, type SheetLayout } from '../sheet/layout';
import { Tour } from '../tour/tour';
import type { SceneDef } from '../types';
import { attachInput } from './input';
import { viewerState } from './state';

export interface SheetScene {
  def: SceneDef;
  /** Which band (film) the scene belongs to. */
  band: number;
}

export interface SheetViewerOptions {
  canvas: HTMLCanvasElement;
  palette: Palette;
  scenes: readonly SheetScene[];
  /** The dominant ink of each band, used for its rule. */
  bandInks: readonly InkId[];
  columns?: number;
  reducedMotion?: boolean;
  /** Called on Esc. */
  onExit?: () => void;
}

interface SceneSlot {
  index: number;
  def: SceneDef;
  frame: SceneFrame;
  rect: Rect;
  overview: CanvasImageSource[] | null;
  detail: { scale: number; images: CanvasImageSource[] } | null;
  detailPending: number;
  actors: ActorSprites[];
  actorsScale: number;
  revealAt: number;
}

export interface ViewerStats {
  /** Mean CPU time spent drawing a frame, in ms (last 120 drawn frames). */
  frameMs: number;
  /** Frames drawn per second while the view was changing. */
  drawnFps: number;
  /** Time from start until every scene was printed, in ms. */
  printMs: number | null;
  /** Worker time spent screening, in ms. */
  screenMs: number;
  scenesPrinted: number;
  sceneCount: number;
  tourPhase: string;
  focus: number | null;
  view: View;
}

const REVEAL_MS = 900;
const SETTLE_MS = 220;

/**
 * The movie-page canvas program. It owns the render loop, the camera and the bake
 * queue; the page chrome only sees `viewerState`.
 */
export class SheetViewer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly camera = new Camera();
  private readonly pool = new ScreenPool();
  private readonly layout: SheetLayout;
  private readonly slots: SceneSlot[];
  private readonly palette: Palette;
  private readonly reduced: boolean;
  private readonly tour: Tour;
  private readonly onExit: () => void;
  private readonly overviewScale: number;
  private readonly maxDetail: number;
  private furniture: Sprite[] = [];
  private furnitureTiles: FurnitureTile[];
  private dpr = 1;
  private raf = 0;
  private lastNow = 0;
  private dirty = true;
  private lastBoil = -1;
  private lastActorTick = -1;
  private lastMove = 0;
  private settledChecked = false;
  private detach: () => void = () => {};
  private readonly started = performance.now();
  private printDoneAt: number | null = null;
  private frameTimes: number[] = [];
  private drawnStamps: number[] = [];
  private destroyed = false;

  constructor(opts: SheetViewerOptions) {
    this.canvas = opts.canvas;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.palette = opts.palette;
    this.reduced = opts.reducedMotion ?? false;
    this.onExit = opts.onExit ?? (() => {});
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    this.overviewScale = small ? 0.75 : 1;
    this.maxDetail = small ? 2 : 3;

    const extents = opts.scenes.map((s) => sceneExtent(s.def));
    this.layout = layoutSheet(
      opts.scenes.map((s, i) => ({ id: s.def.id, band: s.band, w: extents[i]!.w, h: extents[i]!.h })),
      { columns: opts.columns ?? 4 },
    );
    this.slots = this.layout.items.map((item, i) => {
      const frame = extents[i]!.frameAt(item.rect.x, item.rect.y);
      return {
        index: i,
        def: opts.scenes[i]!.def,
        frame,
        rect: frame.rect,
        overview: null,
        detail: null,
        detailPending: 0,
        actors: [],
        actorsScale: 0,
        revealAt: Infinity,
      };
    });
    this.furnitureTiles = this.buildFurniture(opts.bandInks);
    this.tour = new Tour({ count: this.slots.length, enabled: !this.reduced }, performance.now());
  }

  private buildFurniture(bandInks: readonly InkId[]): FurnitureTile[] {
    const { width, height, block, bands } = this.layout;
    const tiles = [...cropMarks(block, { gap: 14, len: 34 }), ...edgeTargets(width, height, 48)];
    tiles.push(swatchStrip(block.x + block.w - 300, height - 62, this.palette, 13));
    bands.forEach((b, i) => {
      if (i === 0) return;
      const ink = bandInks[b.band] ?? this.palette[0]!.id;
      tiles.push(rule(block.x + block.w * 0.3, block.x + block.w * 0.7, b.rect.y - 45, ink, 990 + i));
    });
    return tiles;
  }

  /** Starts printing, input handling and the render loop. */
  start(): void {
    this.resize();
    this.camera.view = this.camera.fitView(this.sheetRect(), 0.02);
    window.addEventListener('resize', this.onResize);
    this.detach = attachInput(this.canvas, {
      pan: (dx, dy) => {
        this.camera.panBy(dx, dy);
        this.moved();
      },
      release: (vx, vy) => this.camera.fling(vx, vy),
      zoom: (f, x, y) => {
        this.camera.zoomAt(f, x, y);
        this.moved();
      },
      doubleTap: (x, y) => this.flyToPoint(x, y),
      key: (e) => this.onKey(e),
      touched: () => this.interrupt(),
    });
    void this.printAll();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.detach();
    this.pool.dispose();
  }

  get stats(): ViewerStats {
    const ft = this.frameTimes;
    const stamps = this.drawnStamps;
    const span = stamps.length > 1 ? stamps[stamps.length - 1]! - stamps[0]! : 0;
    return {
      frameMs: ft.length ? ft.reduce((a, b) => a + b, 0) / ft.length : 0,
      drawnFps: span > 0 ? ((stamps.length - 1) * 1000) / span : 0,
      printMs: this.printDoneAt === null ? null : this.printDoneAt - this.started,
      screenMs: this.pool.totalMs,
      scenesPrinted: this.slots.filter((s) => s.overview).length,
      sceneCount: this.slots.length,
      tourPhase: this.tour.phase,
      focus: viewerState.get().focus,
      view: { ...this.camera.view },
    };
  }

  // ---------- printing ----------

  private sheetRect(): Rect {
    return { x: 0, y: 0, w: this.layout.width, h: this.layout.height };
  }

  private async printAll(): Promise<void> {
    this.furniture = await bakeFurniture(this.furnitureTiles, this.palette, this.overviewScale, this.pool);
    this.dirty = true;
    // Two scenes in flight keep the workers busy without starving the main thread.
    const queue = [...this.slots];
    const work = async () => {
      for (let slot = queue.shift(); slot && !this.destroyed; slot = queue.shift()) {
        slot.overview = await bakeScene(slot.def, slot.frame, this.palette, this.overviewScale, this.pool);
        slot.revealAt = this.reduced ? 0 : performance.now();
        this.dirty = true;
        await this.bakeActors(slot, this.overviewScale);
      }
    };
    await Promise.all([work(), work()]);
    if (this.destroyed) return;
    this.printDoneAt = performance.now();
    viewerState.update((s) => ({ ...s, printed: true }));
  }

  private async bakeActors(slot: SceneSlot, scale: number): Promise<void> {
    const actors = slot.def.actors ?? [];
    if (!actors.length) return;
    const baked: ActorSprites[] = [];
    for (const a of actors)
      baked.push(await bakeActor(a, slot.def, slot.frame, this.palette, scale, this.pool));
    if (scale >= slot.actorsScale) {
      slot.actors = baked;
      slot.actorsScale = scale;
      this.dirty = true;
    }
  }

  /** Re-prints scenes in view at a finer scale when the camera zooms past the overview. */
  private requestDetail(): void {
    const devicePx = this.camera.view.zoom * this.dpr;
    if (devicePx < this.overviewScale * 1.3) return;
    const want = clamp(Math.ceil(devicePx * 2) / 2, 1.5, this.maxDetail);
    const vis = this.camera.visible();
    for (const slot of this.slots) {
      if (!slot.overview || !rectsIntersect(slot.rect, vis)) continue;
      const have = Math.max(slot.detail?.scale ?? 0, slot.detailPending);
      if (have >= want) continue;
      slot.detailPending = want;
      void (async () => {
        const images = await bakeScene(slot.def, slot.frame, this.palette, want, this.pool);
        if (this.destroyed) return;
        if (!slot.detail || slot.detail.scale < want) slot.detail = { scale: want, images };
        this.dirty = true;
        this.evictDetail(slot);
        await this.bakeActors(slot, want);
      })();
    }
  }

  /** Keeps memory bounded: only the few most recently refined scenes stay sharp. */
  private evictDetail(keep: SceneSlot): void {
    const sharp = this.slots.filter((s) => s.detail && s !== keep);
    const vis = this.camera.visible();
    for (const s of sharp) {
      if (rectsIntersect(s.rect, vis)) continue;
      s.detail = null;
      s.detailPending = 0;
    }
  }

  // ---------- interaction ----------

  private moved(): void {
    this.lastMove = performance.now();
    this.settledChecked = false;
    this.dirty = true;
  }

  private interrupt(): void {
    const focus = viewerState.get().focus ?? this.nearestScene();
    this.tour.interrupt(performance.now(), focus ?? undefined);
    this.camera.stop();
    this.setFocus(null);
  }

  private sceneView(i: number): View {
    const r = this.slots[i]!.rect;
    return this.camera.fitView(r, 0.08);
  }

  private flyTo(view: View): void {
    const now = performance.now();
    this.camera.flyTo(view, now, this.reduced ? 1 : 1700);
    this.moved();
    this.setFocus(null);
  }

  private flyToPoint(x: number, y: number): void {
    const [wx, wy] = this.camera.toSheet(x, y);
    const hit = this.slots.find(
      (s) => wx >= s.rect.x && wx <= s.rect.x + s.rect.w && wy >= s.rect.y && wy <= s.rect.y + s.rect.h,
    );
    if (hit) this.flyTo(this.sceneView(hit.index));
    else this.flyTo({ x: wx, y: wy, zoom: this.camera.view.zoom * 2 });
  }

  private onKey(e: KeyboardEvent): void {
    const step = 90;
    const { width, height } = this.camera.viewport;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft':
        this.interrupt();
        this.camera.fling(step / 220, 0);
        break;
      case 'ArrowRight':
        this.interrupt();
        this.camera.fling(-step / 220, 0);
        break;
      case 'ArrowUp':
        this.interrupt();
        this.camera.fling(0, step / 220);
        break;
      case 'ArrowDown':
        this.interrupt();
        this.camera.fling(0, -step / 220);
        break;
      case '+':
      case '=':
        this.interrupt();
        this.camera.zoomAt(1.25, width / 2, height / 2);
        break;
      case '-':
      case '_':
        this.interrupt();
        this.camera.zoomAt(0.8, width / 2, height / 2);
        break;
      case '0':
        this.interrupt();
        this.flyTo(this.camera.fitView(this.sheetRect(), 0.02));
        break;
      case 'c':
      case 'C':
        viewerState.update((s) => ({ ...s, cardOpen: !s.cardOpen }));
        break;
      case 'Escape':
        this.onExit();
        break;
      default:
        handled = false;
    }
    if (handled) {
      e.preventDefault();
      this.moved();
    }
  }

  private nearestScene(): number | null {
    const { x, y } = this.camera.view;
    let best: number | null = null;
    let bestD = Infinity;
    for (const s of this.slots) {
      const d = Math.hypot(s.rect.x + s.rect.w / 2 - x, s.rect.y + s.rect.h / 2 - y);
      if (d < bestD) {
        bestD = d;
        best = s.index;
      }
    }
    return best;
  }

  /** The scene the settled camera is framing, if it is close enough to count. */
  private framedScene(): number | null {
    const { x, y, zoom } = this.camera.view;
    for (const s of this.slots) {
      const r = s.rect;
      if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) continue;
      const fit = this.camera.fitView(r, 0.08).zoom;
      if (zoom >= fit * 0.7) return s.index;
    }
    return null;
  }

  private setFocus(f: number | null): void {
    viewerState.update((s) => ({
      ...s,
      focus: f,
      touring: this.tour.phase === 'flying' || this.tour.phase === 'holding',
    }));
  }

  // ---------- rendering ----------

  private readonly onResize = () => this.resize();

  private resize(): void {
    const cssW = this.canvas.clientWidth || window.innerWidth;
    const cssH = this.canvas.clientHeight || window.innerHeight;
    // A pixel budget keeps phones and 4K screens within memory and fill-rate limits.
    const budget = Math.min(window.innerWidth, window.innerHeight) < 600 ? 3.2e6 : 9e6;
    const raw = window.devicePixelRatio || 1;
    this.dpr = Math.min(raw, Math.sqrt(budget / (cssW * cssH)));
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    // Keep the same part of the sheet framed when the window changes size.
    const prev = this.camera.viewport;
    if (prev.width > 1) {
      const k = Math.min(cssW / prev.width, cssH / prev.height);
      this.camera.view = { ...this.camera.view, zoom: this.camera.view.zoom * k };
    }
    this.camera.setViewport(cssW, cssH);
    this.camera.minZoom = this.camera.fitView(this.sheetRect(), 0.3).zoom;
    this.camera.maxZoom = 6;
    this.dirty = true;
  }

  private readonly frame = (now: number) => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.lastNow ? Math.min(64, now - this.lastNow) : 16;
    this.lastNow = now;

    const wasFlying = this.camera.flying;
    if (this.camera.update(now, dt)) this.moved();
    if (wasFlying && !this.camera.flying) this.tour.arrived(now);

    const cmd = this.tour.update(now);
    if (cmd.type === 'fly') this.flyTo(this.sceneView(cmd.index));

    if (!this.settledChecked && !this.camera.flying && now - this.lastMove > SETTLE_MS) {
      this.settledChecked = true;
      this.setFocus(this.framedScene());
      this.requestDetail();
    }

    const boil = this.reduced ? 0 : Math.floor(now / 333) % BOIL_VARIANTS;
    const actorTick = this.reduced ? 0 : Math.floor(now / 83);
    const vis = this.camera.visible();
    const visible = this.slots.filter((s) => rectsIntersect(s.rect, vis));
    if (boil !== this.lastBoil && visible.some((s) => s.overview)) this.dirty = true;
    if (actorTick !== this.lastActorTick && visible.some((s) => s.actors.length)) this.dirty = true;
    if (visible.some((s) => now - s.revealAt < REVEAL_MS)) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    this.lastBoil = boil;
    this.lastActorTick = actorTick;
    const t0 = performance.now();
    this.draw(now, boil, visible);
    this.frameTimes.push(performance.now() - t0);
    if (this.frameTimes.length > 120) this.frameTimes.shift();
    this.drawnStamps.push(now);
    if (this.drawnStamps.length > 120) this.drawnStamps.shift();
  };

  private draw(now: number, boil: number, visible: SceneSlot[]): void {
    const { ctx, dpr } = this;
    const { x, y, zoom } = this.camera.view;
    const { width, height } = this.camera.viewport;
    const s = zoom * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#2a2724';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(s, 0, 0, s, (width / 2 - x * zoom) * dpr, (height / 2 - y * zoom) * dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = s < 1 ? 'medium' : 'high';

    // Paper: the sheet with a hard drop shadow onto the press bed.
    const sheet = this.sheetRect();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(sheet.x + 10, sheet.y + 12, sheet.w, sheet.h);
    const tileScale = paperScaleFor(s);
    const pattern = ctx.createPattern(paperTile(tileScale) as CanvasImageSource, 'repeat');
    if (pattern) {
      pattern.setTransform(new DOMMatrix().scaleSelf(1 / tileScale, 1 / tileScale));
      ctx.fillStyle = pattern;
    }
    ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);

    ctx.globalCompositeOperation = 'multiply';
    for (const f of this.furniture) ctx.drawImage(f.image, f.rect.x, f.rect.y, f.rect.w, f.rect.h);
    for (const slot of visible) {
      const imgs = slot.detail?.images ?? slot.overview;
      if (!imgs) continue;
      const img = imgs[boil % imgs.length]!;
      const r = slot.rect;
      const p = this.reduced ? 1 : clamp01((now - slot.revealAt) / REVEAL_MS);
      if (p < 1) {
        // Coming off the press: the image rolls out from the top edge.
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.x, r.y, r.w, r.h * easeRoll(p));
        ctx.clip();
        ctx.drawImage(img, r.x, r.y, r.w, r.h);
        ctx.restore();
      } else ctx.drawImage(img, r.x, r.y, r.w, r.h);
    }
    ctx.globalCompositeOperation = 'source-over';
    const tick = Math.floor(now / 83);
    for (const slot of visible) {
      if (now - slot.revealAt < REVEAL_MS) continue;
      for (const a of slot.actors) {
        const step = a.fps === 12 ? tick : Math.floor(now / 333);
        const fr = a.frames[this.reduced ? 0 : step % a.frames.length]!;
        ctx.drawImage(fr.image, fr.rect.x, fr.rect.y, fr.rect.w, fr.rect.h);
      }
    }
  }
}

const easeRoll = (t: number) => 1 - Math.pow(1 - t, 2.2);
