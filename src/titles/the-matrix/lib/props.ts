/**
 * Furniture and hardware shared by the Matrix rooms. Each prop draws itself in iso space
 * through the scene kit; callers order them back to front (smaller x + y first).
 */
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import type { SceneKit } from '@engine/types';

export type Facing = '+x' | '+y';

/** Bilinear map over a quad given as bottom-left, bottom-right, top-right, top-left. */
export function quadMap(q: readonly Pt[]): (u: number, v: number) => Pt {
  const [a, b, c, d] = q as [Pt, Pt, Pt, Pt];
  return (u, v) => {
    // v runs top to bottom, like reading.
    const t = 1 - v;
    const x0 = a[0] + (b[0] - a[0]) * u;
    const y0 = a[1] + (b[1] - a[1]) * u;
    const x1 = d[0] + (c[0] - d[0]) * u;
    const y1 = d[1] + (c[1] - d[1]) * u;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };
}

/** A face on the plane of a box side, from the viewer's left to right, bottom to top. */
export function sideQuad(
  kit: SceneKit,
  facing: Facing,
  plane: number,
  a0: number,
  a1: number,
  z0: number,
  z1: number,
): Pt[] {
  const { iso } = kit;
  // Seen from the front, a +x face runs from low y to high y; a +y face from high x to low x.
  return facing === '+x'
    ? [iso.p(plane, a0, z0), iso.p(plane, a1, z0), iso.p(plane, a1, z1), iso.p(plane, a0, z1)]
    : [iso.p(a1, plane, z0), iso.p(a0, plane, z0), iso.p(a0, plane, z1), iso.p(a1, plane, z1)];
}

/** Centre of a CRT's glass in world metres, for lighting placed before the monitor is drawn. */
export function crtGlass(at: readonly [number, number, number], facing: Facing, size = 0.38): V3 {
  const [cx, cy, z] = at;
  const zc = z + size * 0.86 * 0.51;
  return facing === '+x' ? [cx + size * 0.95 * 0.42, cy, zc] : [cx, cy + size * 0.95 * 0.42, zc];
}

export interface Crt {
  /** The glass, as a unit map for drawing what is on screen. */
  screen: (u: number, v: number) => Pt;
  glass: Pt[];
}

/**
 * A beige CRT monitor: a deep tapering case with a bezel and an inset screen. `at` is
 * the centre of its footprint on the surface it stands on; `size` is the screen diagonal
 * class in metres (about 0.36 for a 15-inch tube).
 */
export function crt(
  kit: SceneKit,
  at: readonly [number, number, number],
  facing: Facing,
  size = 0.38,
  {
    body = { red: 0.1, green: 0.14, black: 0.06 } as Tones,
    glass = { green: 0.55, black: 0.6, blue: 0.3 } as Tones,
  } = {},
): Crt {
  const w = size;
  const h = size * 0.86;
  const d = size * 0.95;
  const [cx, cy, z] = at;
  const shade = { ...body, black: (body.black ?? 0) + 0.12 };
  if (facing === '+x') {
    // The tube's back narrows away from the screen.
    kit.box(cx - d / 2, cy - w * 0.32, z + h * 0.12, cx, cy + w * 0.32, z + h * 0.82, {
      top: body,
      left: body,
      right: shade,
    });
    kit.box(cx, cy - w / 2, z, cx + d * 0.42, cy + w / 2, z + h, {
      top: body,
      left: shade,
      right: body,
    });
    const g = sideQuad(
      kit,
      '+x',
      cx + d * 0.42,
      cy - w * 0.38,
      cy + w * 0.38,
      z + h * 0.16,
      z + h * 0.86,
    );
    kit.face(g, glass, { outline: 0.6 });
    return { glass: g, screen: quadMap(g) };
  }
  kit.box(cx - w * 0.32, cy - d / 2, z + h * 0.12, cx + w * 0.32, cy, z + h * 0.82, {
    top: body,
    left: body,
    right: shade,
  });
  kit.box(cx - w / 2, cy, z, cx + w / 2, cy + d * 0.42, z + h, {
    top: body,
    left: body,
    right: shade,
  });
  const g = sideQuad(
    kit,
    '+y',
    cy + d * 0.42,
    cx - w * 0.38,
    cx + w * 0.38,
    z + h * 0.16,
    z + h * 0.86,
  );
  kit.face(g, glass, { outline: 0.6 });
  return { glass: g, screen: quadMap(g) };
}

/** A flat keyboard with rows of keys, its long side along `facing`'s cross axis. */
export function keyboard(
  kit: SceneKit,
  at: readonly [number, number, number],
  facing: Facing,
  tones: Tones = { red: 0.08, green: 0.1, black: 0.05 },
): void {
  const [cx, cy, z] = at;
  const long = 0.44;
  const deep = 0.16;
  const [x0, x1, y0, y1] =
    facing === '+x'
      ? [cx - deep / 2, cx + deep / 2, cy - long / 2, cy + long / 2]
      : [cx - long / 2, cx + long / 2, cy - deep / 2, cy + deep / 2];
  kit.box(x0, y0, z, x1, y1, z + 0.03, tones, { outline: 0.5 });
  const { iso } = kit;
  for (let r = 1; r < 5; r++) {
    const t = r / 5;
    const pts =
      facing === '+x'
        ? [iso.p(x0 + deep * t, y0 + 0.02, z + 0.031), iso.p(x0 + deep * t, y1 - 0.02, z + 0.031)]
        : [iso.p(x0 + 0.02, y0 + deep * t, z + 0.031), iso.p(x1 - 0.02, y0 + deep * t, z + 0.031)];
    kit.line(pts, 0.25, { amp: 0.05 });
  }
}

/** A swivel office chair seen empty or under a sitter; the seat top is at 0.47 m. */
export function officeChair(kit: SceneKit, x: number, y: number, tones: Tones): void {
  const { iso } = kit;
  const base = { black: 0.85 };
  // A five-spoke base on casters, drawn heavy enough to read against floorboards.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const end = iso.p(x + Math.cos(a) * 0.28, y + Math.sin(a) * 0.28, 0.05);
    kit.line([iso.p(x, y, 0.07), end], 1.5, { taper: 0.1 });
    kit.face(ellipsePoints(end[0], end[1] + 1, 1.3, 0.9, 8), base, { outline: 0.4 });
  }
  kit.box(x - 0.025, y - 0.025, 0.05, x + 0.025, y + 0.025, 0.42, base);
  kit.face(iso.circle([x, y, 0.47], 0.25, 'xy', 24), tones, { outline: 0.7 });
}

/** Pen-thin cables wandering between two points over a surface at height z. */
export function cable(
  kit: SceneKit,
  from: readonly [number, number],
  to: readonly [number, number],
  z = 0.005,
  sag = 0.25,
  w = 0.35,
): void {
  const r = kit.fixed;
  const pts: Pt[] = [];
  const n = 9;
  const bend = (r() - 0.5) * sag * 2;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = from[0] + (to[0] - from[0]) * t + Math.sin(t * Math.PI) * bend;
    const y = from[1] + (to[1] - from[1]) * t + Math.sin(t * Math.PI * 2) * bend * 0.5;
    pts.push(kit.iso.p(x, y, z));
  }
  kit.line(pts, w, { amp: 0.15, taper: 0.05 });
}

/** Loose sheets of paper lying on a surface, as bare paper with a fine outline. */
export function papers(kit: SceneKit, x: number, y: number, z: number, n = 3, spread = 0.25): void {
  const r = kit.fixed;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI;
    const px = x + (r() - 0.5) * spread;
    const py = y + (r() - 0.5) * spread;
    const hw = 0.105;
    const hh = 0.148;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const corner = (u: number, v: number) =>
      kit.iso.p(px + u * c - v * s, py + u * s + v * c, z + i * 0.002);
    kit.face(
      [corner(-hw, -hh), corner(hw, -hh), corner(hw, hh), corner(-hw, hh)],
      {},
      { outline: 0.35, amp: 0.1 },
    );
    for (let l = 0; l < 5; l++) {
      const v = -hh * 0.7 + (l / 5) * hh * 1.4;
      kit.line([corner(-hw * 0.7, v), corner(hw * (0.2 + r() * 0.5), v)], 0.18, { amp: 0.02 });
    }
  }
}

/** Vertical tongue-and-groove planks across a wall face given as a quad map. */
export function planks(
  kit: SceneKit,
  wall: (u: number, v: number) => Pt,
  count: number,
  w = 0.3,
): void {
  for (let i = 1; i < count; i++) {
    const u = i / count;
    kit.line([wall(u, 0), wall(u, 1)], w, { amp: 0.2, taper: 0.02 });
  }
}

/**
 * A brushed-aluminium chair: seat at 0.45 m. `face` is the direction a sitter looks; the
 * back stands on the opposite side. When that side is toward the viewer the back must
 * cover the sitter, so it is returned to be drawn after them.
 */
export function aluminiumChair(
  kit: SceneKit,
  x: number,
  y: number,
  face: '+x' | '-x' | '+y' | '-y',
  tones: Tones = { blue: 0.12, black: 0.1 },
): () => void {
  const s = 0.21;
  const leg = 0.022;
  const dark = { ...tones, black: (tones.black ?? 0) + 0.15 };
  const legs: [number, number][] = [
    [x - s, y - s],
    [x + s - leg, y - s],
    [x - s, y + s - leg],
    [x + s - leg, y + s - leg],
  ];
  const back = (): void => {
    const b = 0.03;
    if (face === '+y') kit.box(x - s, y - s - b, 0.45, x + s, y - s, 0.86, tones);
    else if (face === '-y') kit.box(x - s, y + s, 0.45, x + s, y + s + b, 0.86, tones);
    else if (face === '+x') kit.box(x - s - b, y - s, 0.45, x - s, y + s, 0.86, tones);
    else kit.box(x + s, y - s, 0.45, x + s + b, y + s, 0.86, tones);
  };
  // A back on the far side is drawn first so the seat overlaps it.
  const far = face === '+y' || face === '+x';
  if (far) back();
  for (const [lx, ly] of legs) kit.box(lx, ly, 0, lx + leg, ly + leg, 0.42, dark, { outline: 0.4 });
  kit.box(x - s, y - s, 0.42, x + s, y + s, 0.45, tones, { outline: 0.6 });
  return far ? () => {} : back;
}

export type BoxSide = '+x' | '-x' | '+y' | '-y' | 'top';

/**
 * A box turned by `yaw` about its centre, for furniture that does not sit square to the
 * room. Only the faces turned toward the viewer are printed, farthest first, shaded by
 * how they face the key light. Returns the printed faces by local side, for detailing.
 */
export function rbox(
  kit: SceneKit,
  cx: number,
  cy: number,
  z0: number,
  w: number,
  d: number,
  h: number,
  yaw: number,
  tones: Tones,
  { outline = 0.7, dark = 0.18 } = {},
): Partial<Record<BoxSide, Pt[]>> {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (u: number, v: number, z: number): Pt =>
    kit.iso.p(cx + u * c - v * s, cy + u * s + v * c, z);
  const hw = w / 2;
  const hd = d / 2;
  const sides: { side: BoxSide; n: readonly [number, number]; q: Pt[] }[] = [
    {
      side: '+x',
      n: [c, s],
      q: [at(hw, -hd, z0), at(hw, hd, z0), at(hw, hd, z0 + h), at(hw, -hd, z0 + h)],
    },
    {
      side: '-x',
      n: [-c, -s],
      q: [at(-hw, hd, z0), at(-hw, -hd, z0), at(-hw, -hd, z0 + h), at(-hw, hd, z0 + h)],
    },
    {
      side: '+y',
      n: [-s, c],
      q: [at(hw, hd, z0), at(-hw, hd, z0), at(-hw, hd, z0 + h), at(hw, hd, z0 + h)],
    },
    {
      side: '-y',
      n: [s, -c],
      q: [at(-hw, -hd, z0), at(hw, -hd, z0), at(hw, -hd, z0 + h), at(-hw, -hd, z0 + h)],
    },
  ];
  const out: Partial<Record<BoxSide, Pt[]>> = {};
  const key = kit.print.key;
  // Visible from the (+1, +1) camera; the side most toward +x is the shadowed one.
  const seen = sides
    .filter((f) => f.n[0] + f.n[1] > 0.01)
    .sort((a, b) => a.n[0] + a.n[1] - (b.n[0] + b.n[1]));
  for (const f of seen) {
    const shade = Math.max(0, f.n[0] - f.n[1]) * dark;
    kit.face(f.q, { ...tones, [key]: Math.min(1, (tones[key] ?? 0) + shade) }, { outline });
    out[f.side] = f.q;
  }
  const top = [at(-hw, -hd, z0 + h), at(hw, -hd, z0 + h), at(hw, hd, z0 + h), at(-hw, hd, z0 + h)];
  const lit: Record<string, number> = {};
  for (const [id, v] of Object.entries(tones)) lit[id] = (v ?? 0) * 0.75;
  kit.face(top, lit, { outline });
  out.top = top;
  return out;
}

/** The local-to-room map used by `rbox`, for placing parts relative to a turned piece. */
export function turned(
  cx: number,
  cy: number,
  yaw: number,
): (u: number, v: number) => readonly [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
}

/** The backrest of an office chair, on the side away from where the sitter faces. */
export function officeChairBack(
  kit: SceneKit,
  x: number,
  y: number,
  yaw: number,
  tones: Tones,
): void {
  const at = turned(x, y, yaw);
  // A low back: it should hide the small of the back, never the sitter.
  const [bx, by] = at(0, -0.26);
  kit.line([kit.iso.p(...at(0, -0.2), 0.47), kit.iso.p(bx, by, 0.56)], 1.0, { amp: 0 });
  rbox(kit, bx, by, 0.56, 0.36, 0.05, 0.2, yaw, tones, { outline: 0.6 });
}

/** A cardboard box with its flaps open, things poking out. */
export function openBox(
  kit: SceneKit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
): void {
  const card: Tones = { red: 0.32, green: 0.3, black: 0.08 };
  const inside: Tones = { red: 0.35, green: 0.35, black: 0.4 };
  const { iso } = kit;
  kit.face(iso.floor(x, y, x + w, y + d, z + h), inside, { outline: 0.4 });
  kit.box(x, y, z, x + w, y + d, z + h * 0.999, {
    top: inside,
    left: card,
    right: { ...card, black: 0.2 },
  });
  kit.face(iso.floor(x + 0.02, y + 0.02, x + w - 0.02, y + d - 0.02, z + h), inside, {
    outline: 0.3,
  });
  // Flaps folded out on the near sides.
  kit.face(
    [
      iso.p(x, y + d, z + h),
      iso.p(x + w, y + d, z + h),
      iso.p(x + w, y + d + d * 0.45, z + h * 0.8),
      iso.p(x, y + d + d * 0.45, z + h * 0.8),
    ],
    card,
    { outline: 0.4 },
  );
  kit.face(
    [
      iso.p(x + w, y, z + h),
      iso.p(x + w, y + d, z + h),
      iso.p(x + w + w * 0.4, y + d, z + h * 0.8),
      iso.p(x + w + w * 0.4, y, z + h * 0.8),
    ],
    { ...card, black: 0.15 },
    { outline: 0.4 },
  );
}

/** A mug on a surface at height z. */
export function mug(
  kit: SceneKit,
  x: number,
  y: number,
  z: number,
  tones: Tones = { red: 0.05 },
): void {
  const { iso } = kit;
  const r = 0.042;
  const side = [
    ...iso.circle([x, y, z], r, 'xy', 16).slice(0, 9),
    ...iso
      .circle([x, y, z + 0.1], r, 'xy', 16)
      .slice(0, 9)
      .reverse(),
  ];
  kit.face(side, tones, { outline: 0.4 });
  kit.face(
    iso.circle([x, y, z + 0.1], r, 'xy', 16),
    { red: 0.5, green: 0.6, black: 0.5 },
    { outline: 0.4 },
  );
  kit.line(
    [
      iso.p(x + r, y + 0.01, z + 0.08),
      iso.p(x + r + 0.03, y + 0.01, z + 0.06),
      iso.p(x + r, y + 0.01, z + 0.025),
    ],
    0.5,
    { amp: 0 },
  );
}

/** A stack of jewel cases, slightly out of true. */
export function discStack(kit: SceneKit, x: number, y: number, z: number, n = 5): void {
  const r = kit.fixed;
  for (let i = 0; i < n; i++) {
    const dx = (r() - 0.5) * 0.02;
    const dy = (r() - 0.5) * 0.02;
    kit.box(
      x + dx,
      y + dy,
      z + i * 0.012,
      x + dx + 0.14,
      y + dy + 0.125,
      z + (i + 1) * 0.012,
      i % 2 ? { blue: 0.25 } : { blue: 0.12, black: 0.1 },
      { outline: 0.25 },
    );
  }
}

/** A desk telephone: base, keypad and the handset across it. */
export function deskPhone(
  kit: SceneKit,
  x: number,
  y: number,
  z: number,
  tones: Tones = { black: 0.65, green: 0.15 },
): void {
  kit.box(x, y, z, x + 0.2, y + 0.22, z + 0.06, tones, { outline: 0.4 });
  const { iso } = kit;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const p = iso.p(x + 0.12 + i * 0.022, y + 0.08 + j * 0.03, z + 0.061);
      kit.print.erase(polyPath(ellipsePoints(p[0], p[1], 0.35, 0.2, 6)));
    }
  kit.box(x + 0.02, y + 0.02, z + 0.06, x + 0.07, y + 0.2, z + 0.1, tones, { outline: 0.4 });
}

/** A computer mouse on its pad, cable trailing back. */
export function mouse(kit: SceneKit, x: number, y: number, z: number): void {
  kit.face(
    kit.iso.floor(x - 0.1, y - 0.08, x + 0.1, y + 0.08, z + 0.003),
    { green: 0.45, blue: 0.3, black: 0.2 },
    { outline: 0.3 },
  );
  const p = kit.iso.p(x, y, z + 0.02);
  kit.face(
    ellipsePoints(p[0], p[1], 1.8 * (kit.iso.k / 48), 1.2 * (kit.iso.k / 48), 14, 0.45),
    BEIGE_PART,
    {
      outline: 0.3,
    },
  );
}

const BEIGE_PART: Tones = { red: 0.16, green: 0.22, black: 0.1 };

/** Magazines lying in a fan. */
export function magazines(kit: SceneKit, x: number, y: number, z: number, n = 4): void {
  const r = kit.fixed;
  const covers: Tones[] = [
    { red: 0.6 },
    { blue: 0.5 },
    { green: 0.4, red: 0.2 },
    { red: 0.3, black: 0.3 },
  ];
  for (let i = 0; i < n; i++) {
    const a = (r() - 0.5) * 0.6;
    const at = turned(x + (r() - 0.5) * 0.05, y + (r() - 0.5) * 0.05, a);
    const q = [at(-0.11, -0.15), at(0.11, -0.15), at(0.11, 0.15), at(-0.11, 0.15)].map(([u, v]) =>
      kit.iso.p(u, v, z + i * 0.008),
    );
    kit.face(q, covers[i % covers.length]!, { outline: 0.35 });
    const m = quadMap(q);
    kit.line([m(0.15, 0.2), m(0.8, 0.2)], 0.4, { amp: 0 });
  }
}

/** A small box of electronics with a row of status lamps; lit lamps are passed as a mask. */
export function gearBox(
  kit: SceneKit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  lamps = 4,
): Pt[] {
  kit.box(
    x,
    y,
    z,
    x + w,
    y + d,
    z + h,
    { top: { black: 0.6, blue: 0.2 }, left: { black: 0.7 }, right: { black: 0.8 } },
    { outline: 0.4 },
  );
  const m = quadMap(sideQuad(kit, '+y', y + d, x, x + w, z, z + h));
  const out: Pt[] = [];
  for (let i = 0; i < lamps; i++) out.push(m(0.15 + (i / Math.max(1, lamps - 1)) * 0.3, 0.35));
  for (let i = 0; i < 5; i++)
    kit.line([m(0.55, 0.3 + i * 0.1), m(0.9, 0.3 + i * 0.1)], 0.2, { amp: 0 });
  return out;
}

export interface WingChairOptions {
  leather?: Tones;
  wood?: Tones;
  /** Which faces carry the buttoned tufting. */
  tufts?: readonly BoxSide[];
  /** Radius of each button in sheet units. */
  tuft?: number;
  /**
   * Whether a part prints over the sitter, from its name and its depth toward the viewer
   * relative to the chair's centre. By default everything low and nearer than the centre.
   */
  inFront?: (name: string, depth: number) => boolean;
}

/**
 * A red leather wing chair turned to `yaw` (the way its sitter looks), as the parts
 * behind the sitter and the parts in front of them, drawn separately around the sitter.
 * Seat top at 0.5 m, back to 1.2 m.
 */
export function wingChair(
  kit: SceneKit,
  cx: number,
  cy: number,
  yaw: number,
  {
    leather = { red: 0.85, blue: 0.15, black: 0.1 },
    wood = { red: 0.4, green: 0.5, black: 0.4 },
    tufts = ['+x', '-x'],
    tuft = 0.45,
    inFront = (name, depth) => !(depth < 0.05 || name === 'back'),
  }: WingChairOptions = {},
): { behind: () => void; front: () => void; all: () => void } {
  const at = turned(cx, cy, yaw);
  type Part = {
    name: string;
    u: number;
    v: number;
    z: number;
    w: number;
    d: number;
    h: number;
    t: Tones;
  };
  const parts: Part[] = [
    ...[-0.33, 0.33].flatMap((u) =>
      [-0.3, 0.3].map((v) => ({ name: 'leg', u, v, z: 0, w: 0.07, d: 0.07, h: 0.1, t: wood })),
    ),
    { name: 'base', u: 0, v: 0, z: 0.1, w: 0.8, d: 0.74, h: 0.32, t: leather },
    {
      name: 'cushion',
      u: 0,
      v: 0.04,
      z: 0.42,
      w: 0.58,
      d: 0.6,
      h: 0.08,
      t: { ...leather, black: 0.05 },
    },
    { name: 'back', u: 0, v: -0.3, z: 0.42, w: 0.8, d: 0.16, h: 0.78, t: leather },
    { name: 'wingL', u: -0.33, v: -0.12, z: 0.62, w: 0.14, d: 0.42, h: 0.5, t: leather },
    { name: 'wingR', u: 0.33, v: -0.12, z: 0.62, w: 0.14, d: 0.42, h: 0.5, t: leather },
    { name: 'armL', u: -0.33, v: 0.04, z: 0.42, w: 0.15, d: 0.66, h: 0.26, t: leather },
    { name: 'armR', u: 0.33, v: 0.04, z: 0.42, w: 0.15, d: 0.66, h: 0.26, t: leather },
  ];
  const depth = (p: Part) => {
    const [x, y] = at(p.u, p.v);
    return x + y - (cx + cy);
  };
  const draw = (p: Part) => {
    const [x, y] = at(p.u, p.v);
    const faces = rbox(kit, x, y, p.z, p.w, p.d, p.h, yaw, p.t, { outline: 0.55, dark: 0.3 });
    // Buttoned leather: a grid of deep tufts on the big faces.
    for (const side of tufts) {
      const q = faces[side];
      if (!q || p.h < 0.3) continue;
      const m = quadMap(q);
      for (let i = 1; i < 4; i++)
        for (let j = 1; j < 4; j++) {
          const [bx, by] = m(i / 4 + (j % 2) * 0.08, j / 4);
          // Smaller than a halftone cell: printed as solid ink, not a screen.
          kit.print.ink(polyPath(ellipsePoints(bx, by, tuft, tuft * 0.78, 8)), kit.print.key, 0.7);
        }
    }
  };
  const sorted = [...parts].sort((a, b) => depth(a) - depth(b));
  const before = sorted.filter((p) => inFront(p.name, depth(p)));
  const behind = sorted.filter((p) => !before.includes(p));
  return {
    behind: () => behind.forEach(draw),
    front: () => before.forEach(draw),
    all: () => sorted.forEach(draw),
  };
}
