import { polyPath, type Pt, type Rect } from './geom';
import type { Palette, Tones } from './ink/inks';
import { Print } from './ink/print';
import { Iso, slabBounds, type V3 } from './iso/iso';
import { strokeOutline } from './line/stroke';
import { drawFigure } from './figure/draw';
import { pose as fullPose } from './figure/skeleton';
import { rng, seeder } from './rng';
import type { BoxMaterial, SceneDef, SceneKit } from './types';

export const DEFAULT_K = 48;

/** Where a scene sits on the sheet: its bake rectangle and its projection origin. */
export interface SceneFrame {
  rect: Rect;
  /** Sheet position of the room's world origin. */
  origin: Pt;
  k: number;
}

/** The scene's size in sheet units, relative to its own world origin. */
export function sceneExtent(def: SceneDef): {
  frameAt: (x: number, y: number) => SceneFrame;
  w: number;
  h: number;
} {
  const k = def.k ?? DEFAULT_K;
  const b = slabBounds(k, def.room.w, def.room.d, def.room.h);
  const top = def.pad?.top ?? 24;
  const side = def.pad?.side ?? 16;
  const bottom = def.pad?.bottom ?? 16;
  const w = Math.ceil(b.w + side * 2);
  const h = Math.ceil(b.h + top + bottom);
  return {
    w,
    h,
    frameAt: (x, y) => ({ rect: { x, y, w, h }, origin: [x + side - b.x, y + top - b.y], k }),
  };
}

function shade(t: Tones, f: number): Tones {
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(t)) out[id] = v === undefined ? 0 : Math.min(1, v * f);
  return out;
}

/** Splits a single tone set into lit top, mid left and dark right faces. */
export function boxMaterial(
  m: BoxMaterial,
  key: string,
): { top: Tones; left: Tones; right: Tones } {
  if ('top' in m && typeof m.top === 'object')
    return m as { top: Tones; left: Tones; right: Tones };
  const t = m as Tones;
  const darker = { ...shade(t, 1.15), [key]: Math.min(1, (t[key] ?? 0) * 1.3 + 0.08) };
  return { top: shade(t, 0.72), left: t, right: darker };
}

export interface KitOptions {
  /** Print only this part of the scene's frame (sheet units); the projection is unchanged. */
  rect?: Rect;
  /** Record coverage on the print, for cutting out sprites. */
  cover?: boolean;
  /** Separates the seed sequences of a scene's layers. */
  stream?: number;
}

/** Creates the drawing kit for one boil variant of a scene. */
export function makeKit(
  def: SceneDef,
  frame: SceneFrame,
  palette: Palette,
  variant: number,
  scale: number,
  { rect = frame.rect, cover = false, stream = 0 }: KitOptions = {},
): SceneKit {
  const print = new Print(rect.w, rect.h, palette, {
    scale,
    seed: def.seed,
    ox: rect.x,
    oy: rect.y,
    cover,
  });
  const iso = new Iso(frame.k, frame.origin[0], frame.origin[1]);
  const seed = seeder(def.seed * 31 + variant * 1000003 + stream * 7919);
  const unit = frame.k / DEFAULT_K;
  const kit: SceneKit = {
    print,
    iso,
    room: def.room,
    variant,
    loop: def.loop ?? 1,
    seed,
    fixed: rng(def.seed),
    face(pts, tones, o = {}) {
      return print.shape(pts, tones, {
        seed: seed(),
        amp: o.amp ?? 0.4,
        outline: o.outline ?? 0.95,
        knockout: o.knockout ?? true,
        ...(o.ink ? { ink: o.ink } : {}),
      });
    },
    box(x0, y0, z0, x1, y1, z1, mat, o = {}) {
      const m = boxMaterial(mat, print.key);
      const f = iso.box(x0, y0, z0, x1, y1, z1);
      const outline = o.outline ?? 0.9;
      kit.face(f.left, m.left, { outline });
      kit.face(f.right, m.right, { outline });
      kit.face(f.top, m.top, { outline });
    },
    line(pts, w = 0.9, o = {}) {
      const outline = strokeOutline(pts, {
        w,
        seed: seed(),
        amp: o.amp ?? 0.35 * unit,
        taper: o.taper ?? 0.2,
        closed: o.closed ?? false,
      });
      if (outline.length) print.ink(polyPath(outline), o.ink ?? print.key);
    },
    figure(at: V3, p, look, yaw = 0, select = 'all') {
      return drawFigure(print, iso, at, fullPose({ ...p, yaw: p.yaw + yaw }), look, {
        seed: seed(),
        select,
      });
    },
  };
  return kit;
}
