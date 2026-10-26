import type { Pt } from '../geom';

/**
 * Vertical foreshortening of the 2:1 dimetric camera. The camera sits 30 degrees above
 * the ground, so horizontal lengths project at k * sqrt(2) and verticals at that times
 * cos(30 deg). Using 1.0 here makes every body look squat.
 */
export const Z_SCALE = Math.SQRT2 * Math.cos(Math.PI / 6);

export type V3 = readonly [number, number, number];

/** 2:1 dimetric projection. World units are metres; k is sheet units per metre along an axis. */
export class Iso {
  constructor(
    readonly k: number,
    readonly ox: number,
    readonly oy: number,
  ) {}

  p(x: number, y: number, z = 0): Pt {
    return [this.ox + (x - y) * this.k, this.oy + (x + y) * this.k * 0.5 - z * this.k * Z_SCALE];
  }

  pv(v: V3): Pt {
    return this.p(v[0], v[1], v[2]);
  }

  /** Depth toward the viewer: larger is nearer. The camera looks along (-1, -1, -1). */
  static depth(x: number, y: number, z = 0): number {
    return x + y + z;
  }

  /** A quad on the wall plane y = y0 (facing +y), spanning x0..x1 and z0..z1. */
  wallX(y0: number, x0: number, x1: number, z0: number, z1: number): Pt[] {
    return [this.p(x0, y0, z0), this.p(x1, y0, z0), this.p(x1, y0, z1), this.p(x0, y0, z1)];
  }

  /** A quad on the wall plane x = x0 (facing +x), spanning y0..y1 and z0..z1. */
  wallY(x0: number, y0: number, y1: number, z0: number, z1: number): Pt[] {
    return [this.p(x0, y0, z0), this.p(x0, y1, z0), this.p(x0, y1, z1), this.p(x0, y0, z1)];
  }

  /** A horizontal quad at height z. */
  floor(x0: number, y0: number, x1: number, y1: number, z = 0): Pt[] {
    return [this.p(x0, y0, z), this.p(x1, y0, z), this.p(x1, y1, z), this.p(x0, y1, z)];
  }

  /** The three faces of a box visible from the +x+y side. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): BoxFaces {
    return {
      top: this.floor(x0, y0, x1, y1, z1),
      left: this.wallX(y1, x0, x1, z0, z1),
      right: this.wallY(x1, y0, y1, z0, z1),
    };
  }

  /** Points of a circle of radius r lying in a world plane, centred at c. */
  circle(c: V3, r: number, plane: 'xy' | 'xz' | 'yz', n = 48, ry = r): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const u = Math.cos(a) * r;
      const v = Math.sin(a) * ry;
      if (plane === 'xy') out.push(this.p(c[0] + u, c[1] + v, c[2]));
      else if (plane === 'xz') out.push(this.p(c[0] + u, c[1], c[2] + v));
      else out.push(this.p(c[0], c[1] + u, c[2] + v));
    }
    return out;
  }
}

export interface BoxFaces {
  top: Pt[];
  /** Face toward +y. */
  left: Pt[];
  /** Face toward +x. */
  right: Pt[];
}

/**
 * Screen-space bounds (relative to the projection origin) of a slab of footprint w x d,
 * walls h high, wall thickness t and slab depth s.
 */
export function slabBounds(k: number, w: number, d: number, h: number, t = 0.16, s = 0.4) {
  const iso = new Iso(k, 0, 0);
  const pts = [
    iso.p(-t, -t, h),
    iso.p(w, -t, h),
    iso.p(-t, d, h),
    iso.p(w, d, -s),
    iso.p(-t, d, -s),
    iso.p(w, -t, -s),
  ];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}
