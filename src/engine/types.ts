/**
 * The public contract between the engine and a title (a film or a series). A title
 * supplies data and draw functions that satisfy these types; the engine never knows
 * which title it prints.
 */
import type { Pt } from './geom';
import type { InkId, Tones } from './ink/inks';
import type { Print } from './ink/print';
import type { Iso, V3 } from './iso/iso';
import type { Look } from './figure/look';
import type { Pose } from './figure/skeleton';
import type { Rng } from './rng';

/** What a scene's draw function receives for one boil variant. */
export interface SceneKit {
  print: Print;
  iso: Iso;
  /** The room footprint and wall height in metres. */
  room: { w: number; d: number; h: number };
  /** 0, 1 or 2: which boil variant is being drawn. */
  variant: number;
  /** Seconds in one loop of the scene's action, for layers timed against it. */
  loop: number;
  /** Next seed in this variant's sequence; same call order gives the same picture. */
  seed: () => number;
  /** A generator seeded independently of the variant, for layout that must not boil. */
  fixed: Rng;
  /** A face in iso space with wobbling edge and outline. */
  face(
    pts: readonly Pt[],
    tones: Tones,
    opts?: { outline?: number; amp?: number; knockout?: boolean; ink?: InkId },
  ): Pt[];
  /** The three visible faces of a box, from per-face materials or one tone set. */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    mat: BoxMaterial,
    opts?: { outline?: number },
  ): void;
  /** A wobbling, tapered line through iso-projected points. */
  line(
    pts: readonly Pt[],
    w?: number,
    opts?: { amp?: number; taper?: number; ink?: InkId; closed?: boolean },
  ): void;
  /** A posed figure placed in the room. */
  figure(at: V3, pose: Pose, look: Look, yaw?: number, select?: 'all' | 'lower' | 'upper'): Path2D;
}

export type BoxMaterial = Tones | { top: Tones; left: Tones; right: Tones };

/**
 * A part of a scene drawn as a function of time: a person acting, a lid opening, arcs
 * of current, rain. Each frame is baked as a knock-out sprite sized to whatever the layer
 * paints, and printed over the static set in the order layers are listed, so a layer can
 * also redraw set pieces that must stand in front of the action.
 */
export interface MotionDef {
  /** Draws the layer at `t` seconds into its period. Everything it paints, ink or paper, covers the set. */
  draw(kit: SceneKit, t: number): void;
  /** Frames per second; 0 for a layer that never moves and only boils. Default 12. */
  fps?: number;
  /** Seconds before the layer repeats; defaults to the scene's loop. Short periods save memory. */
  period?: number;
}

export interface SceneDef {
  id: string;
  /** Room footprint (w along x, d along y) and wall height, in metres. */
  room: { w: number; d: number; h: number };
  /** Sheet units per metre. Larger rooms use smaller k so every scene fits its cell. */
  k?: number;
  /** Extra margin in sheet units for things that rise above the walls or overhang. */
  pad?: { top?: number; side?: number; bottom?: number };
  seed: number;
  /** Draws the static set: everything that does not move. */
  draw(kit: SceneKit): void;
  /** Seconds in one loop of the scene's action. */
  loop?: number;
  /** Moment of the loop shown before the motion is baked, and under reduced motion. */
  poster?: number;
  motion?: readonly MotionDef[];
}

/** Everything a title's code provides. Metadata and pull lines live in its content entry. */
export interface TitleModule {
  id: string;
  /** Ink ids the scene code uses, in print order (key ink last). Must match the content palette. */
  inks: readonly InkId[];
  scenes: readonly SceneDef[];
  /** The miniature printed on the title's landing-page plate. */
  plate: SceneDef;
}
