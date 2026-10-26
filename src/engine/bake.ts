import type { Rect } from './geom';
import type { Palette } from './ink/inks';
import { paperTile, PAPER_TILE } from './ink/paper';
import { Print } from './ink/print';
import type { ScreenPool } from './ink/pool';
import type { ScreenOutput } from './ink/screen';
import { context2d, createCanvas, type AnyCanvas } from './ink/surface';
import { Iso, type V3 } from './iso/iso';
import { drawFigure, figureBounds, place } from './figure/draw';
import { pose as fullPose, sampleClip } from './figure/skeleton';
import { makeKit, type SceneFrame } from './scene';
import type { FurnitureTile } from './sheet/furniture';
import type { ActorDef, SceneDef } from './types';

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

async function toImage(px: Uint8ClampedArray<ArrayBuffer>, w: number, h: number): Promise<CanvasImageSource> {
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

/** A sprite frame: an opaque, paper-backed cut-out of a figure at a sheet position. */
export interface Sprite {
  rect: Rect;
  image: CanvasImageSource;
}

export interface ActorSprites {
  frames: Sprite[];
  fps: number;
}

function pathPoint(path: readonly V3[], u: number, mode: 'loop' | 'pingpong'): { at: V3; dir: V3 } {
  const pts = mode === 'loop' ? [...path, path[0]!] : path;
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    lens.push(l);
    total += l;
  }
  let t = ((u % 1) + 1) % 1;
  let reverse = false;
  if (mode === 'pingpong') {
    t *= 2;
    if (t > 1) {
      t = 2 - t;
      reverse = true;
    }
  }
  let d = t * total;
  for (let i = 0; i < lens.length; i++) {
    const l = lens[i]!;
    if (d <= l || i === lens.length - 1) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const k = l ? Math.min(1, d / l) : 0;
      const dir: V3 = reverse ? [a[0] - b[0], a[1] - b[1], 0] : [b[0] - a[0], b[1] - a[1], 0];
      return { at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], dir };
    }
    d -= l;
  }
  return { at: path[0]!, dir: [0, 1, 0] };
}

/**
 * Bakes an actor's frames as knock-out sprites. Moving actors animate at 12 fps on a
 * shared clock; standing ones cycle three boil frames at 3 Hz. Each frame is baked at its
 * exact sheet position so its dots line up with the room's screen.
 */
export async function bakeActor(
  actor: ActorDef,
  def: SceneDef,
  frame: SceneFrame,
  palette: Palette,
  scale: number,
  pool: ScreenPool,
): Promise<ActorSprites> {
  const moving = actor.path.length > 1 && (actor.period ?? 0) > 0;
  const fps = moving || actor.clip.keys.length > 1 ? 12 : 3;
  const seconds = moving ? actor.period! : actor.clip.keys.length > 1 ? actor.cycle : 1;
  const count = Math.max(BOIL_VARIANTS, Math.min(48, Math.round(seconds * fps)));
  const iso = new Iso(frame.k, frame.origin[0], frame.origin[1]);
  const prints: { print: Print; silhouette: Path2D; rect: Rect }[] = [];
  for (let f = 0; f < count; f++) {
    const time = f / fps;
    const p = sampleClip(actor.clip, time / actor.cycle);
    let at = actor.path[0]!;
    let yaw = actor.yaw ?? 0;
    if (moving) {
      const pp = pathPoint(actor.path, time / actor.period!, actor.mode ?? 'loop');
      at = pp.at;
      // Facing follows the direction of travel; an unrotated figure faces +y.
      yaw = Math.atan2(-pp.dir[0], pp.dir[1]);
    }
    const posed = fullPose({ ...p, yaw: p.yaw + yaw });
    const b = figureBounds(place(iso, at, posed, actor.look), 4);
    const ox = Math.floor(b.x * scale) / scale;
    const oy = Math.floor(b.y * scale) / scale;
    const print = new Print(b.w + (b.x - ox) + 1, b.h + (b.y - oy) + 1, palette, {
      scale,
      seed: def.seed,
      ox,
      oy,
    });
    const silhouette = drawFigure(print, iso, at, posed, actor.look, {
      seed: def.seed + (f % BOIL_VARIANTS) * 17 + f * 3,
    });
    prints.push({ print, silhouette, rect: { x: ox, y: oy, w: print.w, h: print.h } });
    if (f % 6 === 5) await yieldToFrame();
  }
  const outs = await pool.screen(
    prints.map((p) => p.print.toJob()),
    'merged',
  );
  const frames: Sprite[] = [];
  for (let i = 0; i < prints.length; i++) {
    const { print, silhouette, rect } = prints[i]!;
    const ink = await toImage(merged(outs[i]!), print.pw, print.ph);
    frames.push({ rect, image: cutOut(ink, silhouette, print, scale) });
  }
  return { frames, fps };
}

/** Paper under the figure, inks multiplied on top, everything outside the silhouette cleared. */
function cutOut(ink: CanvasImageSource, silhouette: Path2D, print: Print, scale: number): AnyCanvas {
  const c = createCanvas(print.pw, print.ph);
  const ctx = context2d(c);
  ctx.fillStyle = paperPattern(ctx, scale, print.ox, print.oy);
  ctx.fillRect(0, 0, print.pw, print.ph);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(ink, 0, 0);
  const mask = createCanvas(print.pw, print.ph);
  const m = context2d(mask);
  m.setTransform(scale, 0, 0, scale, -print.ox * scale, -print.oy * scale);
  m.lineWidth = 1.2;
  m.fill(silhouette);
  m.stroke(silhouette);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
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
    const p = new Print(t.rect.w, t.rect.h, palette, { scale, ox: t.rect.x, oy: t.rect.y, seed: 5 });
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
