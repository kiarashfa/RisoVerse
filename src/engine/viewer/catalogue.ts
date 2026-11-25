import { bakeFurniture, bakeSceneLayers, BOIL_VARIANTS, type Sprite } from '../bake';
import type { Pt, Rect } from '../geom';
import { hexToRgb, misregOf, type Palette } from '../ink/inks';
import { paperTile, paperScaleFor } from '../ink/paper';
import { ScreenPool } from '../ink/pool';
import { strokeOutline } from '../line/stroke';
import { clamp01, easeInOutCubic, lerp } from '../math';
import { sceneExtent } from '../scene';
import { swatchStrip } from '../sheet/furniture';
import type { SceneDef } from '../types';

export interface CataloguePlate {
  /** The plate element (a link for live films). */
  el: HTMLElement;
  /** Where the miniature is printed. */
  art: HTMLElement;
  /** Where the film's ink swatches are printed. */
  swatches: HTMLElement | null;
  palette: Palette | null;
  scene: SceneDef | null;
}

export interface CatalogueOptions {
  canvas: HTMLCanvasElement;
  /** The printed sheet area, for crop marks and targets. */
  sheet: HTMLElement;
  plates: CataloguePlate[];
  /** Palette for the sheet's own furniture. */
  palette: Palette;
  reducedMotion?: boolean;
}

interface PlateState {
  plate: CataloguePlate;
  layers: CanvasImageSource[][] | null;
  bakedFor: number;
  aspect: number;
  hover: number;
  hoverTarget: number;
  swatches: Sprite | null;
  revealAt: number;
}

/**
 * The landing page: a printed catalogue sheet behind real HTML plates. The canvas is
 * fixed to the viewport and follows the document scroll; plates are positioned by CSS
 * and the canvas prints into their rectangles.
 */
export class Catalogue {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pool = new ScreenPool(2);
  private readonly plates: PlateState[];
  private dpr = 1;
  private raf = 0;
  private dirty = true;
  private focused: PlateState | null = null;
  private lastBoil = -1;
  private sheetSwatch: Sprite | null = null;
  private resizeTimer = 0;
  private readonly cleanups: (() => void)[] = [];

  constructor(private readonly opts: CatalogueOptions) {
    const ctx = opts.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.plates = opts.plates.map((plate) => ({
      plate,
      layers: null,
      bakedFor: 0,
      aspect: plate.scene ? sceneExtent(plate.scene).h / sceneExtent(plate.scene).w : 0.75,
      hover: 0,
      hoverTarget: 0,
      swatches: null,
      revealAt: Infinity,
    }));
  }

  start(): void {
    this.resize();
    const on = <K extends keyof WindowEventMap>(
      t: EventTarget,
      type: K | string,
      fn: (e: Event) => void,
      o?: AddEventListenerOptions,
    ) => {
      t.addEventListener(type, fn, o);
      this.cleanups.push(() => t.removeEventListener(type, fn, o));
    };
    on(window, 'resize', () => {
      this.resize();
      clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => void this.bakeAll(), 250);
    });
    on(window, 'scroll', () => (this.dirty = true), { passive: true });
    for (const s of this.plates) {
      const el = s.plate.el;
      on(el, 'pointerenter', () => (s.hoverTarget = 1));
      on(el, 'pointerleave', () => (s.hoverTarget = 0));
      on(el, 'focus', () => {
        this.focused = s;
        s.hoverTarget = 1;
        this.dirty = true;
      });
      on(el, 'blur', () => {
        if (this.focused === s) this.focused = null;
        s.hoverTarget = 0;
        this.dirty = true;
      });
      if (el instanceof HTMLAnchorElement) on(el, 'click', (e) => this.enter(e as MouseEvent, s));
    }
    on(window, 'keydown', (e) => this.onKey(e as KeyboardEvent));
    void this.bakeAll();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    for (const c of this.cleanups) c();
    this.pool.dispose();
  }

  /** Arrow keys move focus between live plates in reading order. */
  private onKey(e: KeyboardEvent): void {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
    const links = this.plates
      .map((p) => p.plate.el)
      .filter((el) => el instanceof HTMLAnchorElement);
    if (!links.length) return;
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const next = links[i < 0 ? 0 : (i + dir + links.length) % links.length]!;
    next.focus();
    e.preventDefault();
  }

  /** Eases the whole sheet into the plate, then follows the link. */
  private enter(e: MouseEvent, s: PlateState): void {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    const href = (s.plate.el as HTMLAnchorElement).href;
    if (this.opts.reducedMotion) return;
    e.preventDefault();
    const r = s.plate.art.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const zoom = Math.min(window.innerWidth / r.width, window.innerHeight / r.height) * 1.1;
    const main = this.opts.sheet;
    const mr = main.getBoundingClientRect();
    const ms = 700;
    for (const [el, ox, oy] of [
      [this.opts.canvas, cx, cy],
      [main, cx - mr.left, cy - mr.top],
    ] as const) {
      el.style.transformOrigin = `${ox}px ${oy}px`;
      el.style.transition = `transform ${ms}ms cubic-bezier(.6,0,.2,1), opacity ${ms}ms ease-in`;
      el.style.transform = `translate(${window.innerWidth / 2 - cx}px, ${window.innerHeight / 2 - cy}px) scale(${zoom})`;
    }
    main.style.opacity = '0';
    window.setTimeout(() => window.location.assign(href), ms - 60);
  }

  private resize(): void {
    const c = this.opts.canvas;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(8e6 / (w * h)));
    c.width = Math.round(w * this.dpr);
    c.height = Math.round(h * this.dpr);
    this.dirty = true;
  }

  private async bakeAll(): Promise<void> {
    const sheetR = this.opts.sheet.getBoundingClientRect();
    const sx = sheetR.left + window.scrollX;
    const sy = sheetR.top + window.scrollY;
    const strip = swatchStrip(0, 0, this.opts.palette, 9);
    const [sw] = await bakeFurniture([strip], this.opts.palette, this.dpr, this.pool);
    if (sw)
      this.sheetSwatch = {
        image: sw.image,
        rect: {
          x: sx + sheetR.width - strip.rect.w - 28,
          y: sy + sheetR.height - 30,
          w: strip.rect.w,
          h: strip.rect.h,
        },
      };
    this.dirty = true;
    for (const s of this.plates) {
      const { scene, palette, swatches } = s.plate;
      if (!scene || !palette) continue;
      if (swatches) {
        const tile = swatchStrip(0, 0, palette, 10);
        const [img] = await bakeFurniture([tile], palette, this.dpr, this.pool);
        if (img)
          s.swatches = { image: img.image, rect: { x: 0, y: 0, w: tile.rect.w, h: tile.rect.h } };
      }
      const art = s.plate.art.getBoundingClientRect();
      const ext = sceneExtent(scene);
      const display = Math.min(art.width / ext.w, art.height / ext.h);
      const scale = Math.max(0.5, Math.min(3, display * this.dpr));
      if (s.layers && Math.abs(scale - s.bakedFor) / scale < 0.2) continue;
      s.layers = await bakeSceneLayers(scene, ext.frameAt(0, 0), palette, scale, this.pool);
      s.bakedFor = scale;
      if (s.revealAt === Infinity) s.revealAt = this.opts.reducedMotion ? 0 : performance.now();
      this.dirty = true;
    }
  }

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    let animating = false;
    for (const s of this.plates) {
      const k = this.opts.reducedMotion ? 1 : 0.18;
      const next = s.hover + (s.hoverTarget - s.hover) * k;
      if (Math.abs(next - s.hover) > 0.002) animating = true;
      s.hover = Math.abs(next - s.hoverTarget) < 0.002 ? s.hoverTarget : next;
      if (now - s.revealAt < 1100) animating = true;
    }
    const boil = this.opts.reducedMotion ? 0 : Math.floor(now / 333) % BOIL_VARIANTS;
    if (boil !== this.lastBoil && this.plates.some((p) => p.layers)) {
      this.lastBoil = boil;
      this.dirty = true;
    }
    if (!this.dirty && !animating) return;
    this.dirty = false;
    this.draw(now, boil);
  };

  private draw(now: number, boil: number): void {
    const { ctx, dpr } = this;
    const sx = window.scrollX;
    const sy = window.scrollY;
    const W = window.innerWidth;
    const H = window.innerHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    const tileScale = paperScaleFor(dpr);
    const pattern = ctx.createPattern(paperTile(tileScale) as CanvasImageSource, 'repeat');
    if (pattern) {
      // Paper scrolls with the document, as a printed sheet would.
      pattern.setTransform(
        new DOMMatrix().translateSelf(-sx, -sy).scaleSelf(1 / tileScale, 1 / tileScale),
      );
      ctx.fillStyle = pattern;
    }
    ctx.fillRect(0, 0, W, H);
    ctx.translate(-sx, -sy);
    ctx.globalCompositeOperation = 'multiply';

    const sheetR = this.opts.sheet.getBoundingClientRect();
    const sheet: Rect = {
      x: sheetR.left + sx,
      y: sheetR.top + sy,
      w: sheetR.width,
      h: sheetR.height,
    };
    const pal = this.opts.palette;
    // Sheet registration: crop marks at the corners, crosshairs on the edge midpoints.
    this.cropMarks(sheet, 16, 30, pal, 1);
    for (const [x, y] of [
      [sheet.x + sheet.w / 2, sheet.y + 18],
      [sheet.x + sheet.w / 2, sheet.y + sheet.h - 18],
      [sheet.x + 18, sheet.y + sheet.h / 2],
      [sheet.x + sheet.w - 18, sheet.y + sheet.h / 2],
    ] as const)
      this.crosshair(x, y, 7, pal);
    if (this.sheetSwatch) {
      const r = this.sheetSwatch.rect;
      ctx.drawImage(
        this.sheetSwatch.image,
        sheet.x + sheet.w - r.w - 30,
        sheet.y + sheet.h - 34,
        r.w,
        r.h,
      );
    }

    for (const s of this.plates) {
      const pr = s.plate.el.getBoundingClientRect();
      if (pr.bottom < -50 || pr.top > H + 50) continue;
      const plate: Rect = { x: pr.left + sx, y: pr.top + sy, w: pr.width, h: pr.height };
      const palette = s.plate.palette ?? pal;
      const mis = 1 + s.hover * 2.2;
      this.cropMarks(plate, 6, 14, palette, mis);
      this.frameRule(plate, palette, s.hover);
      if (s.layers) this.drawArt(s, palette, boil, mis, now);
      if (s.swatches && s.plate.swatches) {
        const r = s.plate.swatches.getBoundingClientRect();
        ctx.drawImage(
          s.swatches.image,
          r.left + sx,
          r.top + sy + (r.height - s.swatches.rect.h) / 2,
          s.swatches.rect.w,
          s.swatches.rect.h,
        );
      }
    }
    if (this.focused) this.focusRing(this.focused);
  }

  private drawArt(s: PlateState, palette: Palette, boil: number, mis: number, now: number): void {
    const { ctx } = this;
    const layers = s.layers![boil % s.layers!.length]!;
    const ar = s.plate.art.getBoundingClientRect();
    const sx = window.scrollX;
    const sy = window.scrollY;
    const fitW = Math.min(ar.width, ar.height / s.aspect);
    const fitH = fitW * s.aspect;
    const x = ar.left + sx + (ar.width - fitW) / 2;
    const y = ar.top + sy + (ar.height - fitH) / 2;
    const p = this.opts.reducedMotion ? 1 : clamp01((now - s.revealAt) / 1100);
    ctx.save();
    if (p < 1) {
      ctx.beginPath();
      ctx.rect(x - 10, y - 10, fitW + 20, (fitH + 20) * easeInOutCubic(p));
      ctx.clip();
    }
    // Hover brings up a pale screen of the film's first ink behind the miniature.
    if (s.hover > 0.01) {
      ctx.globalAlpha = s.hover * 0.55;
      ctx.fillStyle = palette[0]!.hex;
      this.dotScreen(x - 8, y - 8, fitW + 16, fitH + 16, palette[0]!.angle);
      ctx.globalAlpha = 1;
    }
    layers.forEach((layer, i) => {
      const [dx, dy] = misregOf(palette, i);
      ctx.drawImage(layer, x + dx * mis, y + dy * mis, fitW, fitH);
    });
    ctx.restore();
  }

  /** A light dot screen filled with the current fill colour. */
  private dotScreen(x: number, y: number, w: number, h: number, angle: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((angle * Math.PI) / 180);
    const step = 5;
    const R = Math.hypot(w, h) / 2;
    ctx.beginPath();
    for (let v = -R; v < R; v += step)
      for (let u = -R; u < R; u += step) {
        ctx.moveTo(u + 1.1, v);
        ctx.arc(u, v, 1.1, 0, Math.PI * 2);
      }
    ctx.fill();
    ctx.restore();
  }

  /** A solid line printed on every drum, each slightly out of register. */
  private registration(pts: Pt[], palette: Palette, mis: number, w = 0.9, seed = 1): void {
    const { ctx } = this;
    const outline = strokeOutline(pts, { w, seed, amp: 0.12, taper: 0.05 });
    palette.forEach((ink, i) => {
      const [dx, dy] = misregOf(palette, i);
      const [r, g, b] = hexToRgb(ink.hex);
      ctx.fillStyle = `rgba(${r},${g},${b},${ink.opacity ?? 0.9})`;
      ctx.beginPath();
      outline.forEach(([x, y], j) =>
        j ? ctx.lineTo(x + dx * mis, y + dy * mis) : ctx.moveTo(x + dx * mis, y + dy * mis),
      );
      ctx.fill();
    });
  }

  private cropMarks(r: Rect, gap: number, len: number, palette: Palette, mis: number): void {
    const corners: [number, number, number, number][] = [
      [r.x, r.y, -1, -1],
      [r.x + r.w, r.y, 1, -1],
      [r.x, r.y + r.h, -1, 1],
      [r.x + r.w, r.y + r.h, 1, 1],
    ];
    corners.forEach(([x, y, a, b], i) => {
      this.registration(
        [
          [x + a * gap, y],
          [x + a * (gap + len), y],
        ],
        palette,
        mis,
        0.8,
        10 + i,
      );
      this.registration(
        [
          [x, y + b * gap],
          [x, y + b * (gap + len)],
        ],
        palette,
        mis,
        0.8,
        20 + i,
      );
    });
  }

  private crosshair(x: number, y: number, r: number, palette: Palette): void {
    const circle: Pt[] = [];
    for (let i = 0; i <= 36; i++)
      circle.push([
        x + Math.cos((i / 36) * Math.PI * 2) * r,
        y + Math.sin((i / 36) * Math.PI * 2) * r,
      ]);
    this.registration(circle, palette, 1, 0.7, 30);
    this.registration(
      [
        [x - r * 1.7, y],
        [x + r * 1.7, y],
      ],
      palette,
      1,
      0.7,
      31,
    );
    this.registration(
      [
        [x, y - r * 1.7],
        [x, y + r * 1.7],
      ],
      palette,
      1,
      0.7,
      32,
    );
  }

  /** A thin frame in the key ink, doubled in the film's first ink as the plate warms up. */
  private frameRule(r: Rect, palette: Palette, hover: number): void {
    const { ctx } = this;
    const key = palette[palette.length - 1]!;
    const accent = palette[0]!;
    const inset = 8;
    const box: Pt[] = [
      [r.x + inset, r.y + inset],
      [r.x + r.w - inset, r.y + inset],
      [r.x + r.w - inset, r.y + r.h - inset],
      [r.x + inset, r.y + r.h - inset],
      [r.x + inset, r.y + inset],
    ];
    const draw = (hex: string, w: number, off: number, alpha: number, seed: number) => {
      const [cr, cg, cb] = hexToRgb(hex);
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha})`;
      const o = strokeOutline(
        box.map(([x, y]) => [x + off, y + off] as const),
        { w, seed, amp: 0.2, taper: 0 },
      );
      ctx.beginPath();
      o.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.fill();
    };
    draw(key.hex, 0.8, 0, 0.85, 40);
    if (hover > 0.01) draw(accent.hex, 1.4, lerp(0, 2.5, hover), 0.9 * hover, 41);
  }

  /** Printed corner brackets in the key ink with an accent-ink ghost, around the focused plate. */
  private focusRing(s: PlateState): void {
    const pr = s.plate.el.getBoundingClientRect();
    const r: Rect = {
      x: pr.left + window.scrollX - 7,
      y: pr.top + window.scrollY - 7,
      w: pr.width + 14,
      h: pr.height + 14,
    };
    const palette = s.plate.palette ?? this.opts.palette;
    const L = 26;
    const corners: [number, number, number, number][] = [
      [r.x, r.y, 1, 1],
      [r.x + r.w, r.y, -1, 1],
      [r.x, r.y + r.h, 1, -1],
      [r.x + r.w, r.y + r.h, -1, -1],
    ];
    const key = [palette[palette.length - 1]!];
    const accent = [palette[0]!];
    corners.forEach(([x, y, a, b], i) => {
      const pts: Pt[] = [
        [x + a * L, y],
        [x, y],
        [x, y + b * L],
      ];
      this.registration(
        pts.map(([px, py]) => [px + 2, py + 2]),
        accent,
        0,
        3,
        60 + i,
      );
      this.registration(pts, key, 0, 2.6, 50 + i);
    });
  }
}
