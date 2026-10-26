/**
 * The public contract between the engine and a film. A film supplies data and draw
 * functions that satisfy these types; the engine never knows which film it prints.
 */
import type { Pt } from './geom';
import type { InkId, Tones } from './ink/inks';
import type { Print } from './ink/print';
import type { Iso, V3 } from './iso/iso';
import type { Look } from './figure/look';
import type { Pose, PoseClip } from './figure/skeleton';
import type { Rng } from './rng';

/** What a scene's draw function receives for one boil variant. */
export interface SceneKit {
  print: Print;
  iso: Iso;
  /** The room footprint and wall height in metres. */
  room: { w: number; d: number; h: number };
  /** 0, 1 or 2: which boil variant is being drawn. */
  variant: number;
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
  figure(at: V3, pose: Pose, look: Look, yaw?: number): Path2D;
}

export type BoxMaterial = Tones | { top: Tones; left: Tones; right: Tones };

/** Somebody moving through a scene on a loop. Baked as knock-out sprite frames. */
export interface ActorDef {
  look: Look;
  clip: PoseClip;
  /** Seconds per loop of the clip. */
  cycle: number;
  /** World path (metres) walked once per `period`; a single point stands still. */
  path: readonly V3[];
  /** Seconds to travel the path; ignored when standing still. */
  period?: number;
  /** Facing in radians when standing still (0 faces +y). */
  yaw?: number;
  /** Close the path into a loop (default) or ping-pong along it. */
  mode?: 'loop' | 'pingpong';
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
  draw(kit: SceneKit): void;
  actors?: readonly ActorDef[];
}

/** Everything a film's code provides. Metadata and pull lines live in its content entry. */
export interface MovieModule {
  id: string;
  /** Ink ids the scene code uses, in print order (key ink last). Must match the content palette. */
  inks: readonly InkId[];
  scenes: readonly SceneDef[];
  /** The miniature printed on the film's landing-page plate. */
  plate: SceneDef;
}
