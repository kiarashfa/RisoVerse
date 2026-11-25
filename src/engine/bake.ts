import type { Rect } from './geom';
import type { Palette } from './ink/inks';
import { paperTile, PAPER_TILE } from './ink/paper';
import { Print } from './ink/print';
import type { ScreenPool } from './ink/pool';
import type { ScreenOutput } from './ink/screen';
import { context2d, createCanvas, type AnyCanvas } from './ink/surface';
import { makeKit, type SceneFrame } from './scene';
import type { FurnitureTile } from './sheet/furniture';
import type { MotionDef, SceneDef } from './types';

export const BOIL_VARIANTS = 3;

/**
 * Yields to the event loop between heavy steps so input and painting stay responsive.
 * A message-channel hop is used rather than rAF, which stalls entirely in hidden tabs.
 */
export function yieldToFrame(): Promise<void> {
  if (typeof MessageChannel === 'undefined') return new Promise((r) => setTimeout(r, 0));
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(null);
  });
}

async function toImage(
  px: Uint8ClampedArray<ArrayBuffer>,
  w: number,
  h: number,
): Promise<CanvasImageSource> {
  const data = new ImageData(px, w, h);
  if (typeof createImageBitmap === 'function') return createImageBitmap(data);
  const c = createCanvas(w, h);
  context2d(c).putImageData(data, 0, 0);
  return c;
}

function merged(o: ScreenOutput): Uint8ClampedArray<ArrayBuffer> {
  if (o.kind !== 'merged') throw new Error('Expected a merged screen output');
  return o.pixels;
}

/** Bakes a scene's static set: one multiply-ready image per boil variant. */
export async function bakeScene(
  def: SceneDef,
  frame: SceneFrame,
  palette: Palette,
  scale: number,
  pool: ScreenPool,
  variants = BOIL_VARIANTS,
): Promise<CanvasImageSource[]> {
  const jobs = [];
  for (let v = 0; v < variants; v++) {
    const kit = makeKit(def, frame, palette, v, scale);
    def.draw(kit);
    jobs.push(kit.print.toJob());
    await yieldToFrame();
  }
  const out = await pool.screen(jobs, 'merged');
  const w = jobs[0]!.width;
  const h = jobs[0]!.height;
  return Promise.all(out.map((o) => toImage(merged(o), w, h)));
}

/** Bakes a scene as separate ink layers per variant, for live misregistration (plates). */
export async function bakeSceneLayers(
  def: SceneDef,
  frame: SceneFrame,
  palette: Palette,
  scale: number,
  pool: ScreenPool,
  variants = BOIL_VARIANTS,
): Promise<CanvasImageSource[][]> {
  const jobs = [];
  for (let v = 0; v < variants; v++) {
    const kit = makeKit(def, frame, palette, v, scale);
    def.draw(kit);
    jobs.push(kit.print.toJob());
    await yieldToFrame();
  }
  const out = await pool.screen(jobs, 'layers');
  const w = jobs[0]!.width;
  const h = jobs[0]!.height;
  return Promise.all(
    out.map((o) => {
      if (o.kind !== 'layers') throw new Error('Expected layered output');
      return Promise.all(o.layers.map((l) => toImage(l, w, h)));
    }),
  );
}

/** A sprite frame: an opaque, paper-backed cut-out at a sheet position. */
export interface Sprite {
  rect: Rect;
  image: CanvasImageSource;
}

/** The baked frames of one moving layer. A null frame paints nothing. */
export interface MotionSprites {
  frames: (Sprite | null)[];
  /** Frames per second; boiling-only layers cycle three frames at 3. */
  fps: number;
  scale: number;
}

/** Scale of the cheap first pass that finds what a frame covers. */
const PROBE_SCALE = 0.25;
/** Screening batch: bounds the pixel buffers held in flight. */
const BATCH = 12;

/**
 * Bakes a moving layer. Each frame is drawn twice: once small, to find the area it
 * covers, then at full scale on a print just that size, so a figure crossing a big room
 * costs a figure-sized sprite. Frames are baked at their sheet position, which keeps their
 * dots aligned with the set's screen. With `poster`, only the scene's poster moment is
 * baked, as three boil frames.
 */
export async function bakeMotion(
  layer: MotionDef,
  index: number,
  def: SceneDef,
  frame: SceneFrame,
  palette: Palette,
  scale: number,
  pool: ScreenPool,
  { poster = false } = {},
): Promise<MotionSprites> {
  const period = layer.period ?? def.loop ?? 1;
  const moving = (layer.fps ?? 12) > 0 && !poster;
  const fps = moving ? (layer.fps ?? 12) : 3;
  const count = moving ? Math.max(BOIL_VARIANTS, Math.round(period * fps)) : BOIL_VARIANTS;
  const posterT = (def.poster ?? 0) % period;
  const frames: (Sprite | null)[] = [];
  let batch: { print: Print; slot: number }[] = [];
  const flush = async () => {
    if (!batch.length) return;
    const outs = await pool.screen(
      batch.map((b) => b.print.toJob()),
      'merged',
    );
    for (let i = 0; i < batch.length; i++) {
      const { print, slot } = batch[i]!;
      const ink = await toImage(merged(outs[i]!), print.pw, print.ph);
      frames[slot] = {
        rect: { x: print.ox, y: print.oy, w: print.w, h: print.h },
        image: cutOut(ink, print, scale),
      };
    }
    batch = [];
  };
  for (let f = 0; f < count; f++) {
    const t = moving ? f / fps : posterT;
    const variant = f % BOIL_VARIANTS;
    const probe = makeKit(def, frame, palette, variant, PROBE_SCALE, {
      cover: true,
      stream: index + 1,
    });
    layer.draw(probe, t);
    const b = probe.print.coverBounds();
    frames.push(null);
    if (!b) continue;
    const pad = 3;
    const x0 = Math.max(frame.rect.x, Math.floor((b.x - pad) * scale) / scale);
    const y0 = Math.max(frame.rect.y, Math.floor((b.y - pad) * scale) / scale);
    const x1 = Math.min(frame.rect.x + frame.rect.w, b.x + b.w + pad);
    const y1 = Math.min(frame.rect.y + frame.rect.h, b.y + b.h + pad);
    const kit = makeKit(def, frame, palette, variant, scale, {
      rect: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
      cover: true,
      stream: index + 1,
    });
    layer.draw(kit, t);
    batch.push({ print: kit.print, slot: f });
    if (batch.length >= BATCH) await flush();
    else if (f % 4 === 3) await yieldToFrame();
  }
  await flush();
  return { frames, fps, scale };
}

/** Paper under the marks, inks multiplied on top, everything the layer did not paint cleared. */
function cutOut(ink: CanvasImageSource, print: Print, scale: number): AnyCanvas {
  const c = createCanvas(print.pw, print.ph);
  const ctx = context2d(c);
  ctx.fillStyle = paperPattern(ctx, scale, print.ox, print.oy);
  ctx.fillRect(0, 0, print.pw, print.ph);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(ink, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(print.cover!.canvas, 0, 0);
  return c;
}

/** A paper pattern aligned to sheet coordinates for a surface whose pixel (0,0) is (ox, oy). */
export function paperPattern(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  scale: number,
  ox: number,
  oy: number,
): CanvasPattern {
  const tileScale = Math.max(1, Math.min(4, Math.round(scale)));
  const pattern = ctx.createPattern(paperTile(tileScale), 'repeat');
  if (!pattern) throw new Error('Could not create paper pattern');
  const k = scale / tileScale;
  const m = new DOMMatrix()
    .translateSelf(-(ox % PAPER_TILE) * scale, -(oy % PAPER_TILE) * scale)
    .scaleSelf(k, k);
  pattern.setTransform(m);
  return pattern;
}

/** Bakes margin furniture (crop marks, targets, colour bar) into small multiply tiles. */
export async function bakeFurniture(
  tiles: readonly FurnitureTile[],
  palette: Palette,
  scale: number,
  pool: ScreenPool,
): Promise<Sprite[]> {
  const prints = tiles.map((t) => {
    const p = new Print(t.rect.w, t.rect.h, palette, {
      scale,
      ox: t.rect.x,
      oy: t.rect.y,
      seed: 5,
    });
    t.draw(p);
    return p;
  });
  const outs = await pool.screen(
    prints.map((p) => p.toJob()),
    'merged',
  );
  return Promise.all(
    prints.map(async (p, i) => ({
      rect: { x: p.ox, y: p.oy, w: p.w, h: p.h },
      image: await toImage(merged(outs[i]!), p.pw, p.ph),
    })),
  );
}
