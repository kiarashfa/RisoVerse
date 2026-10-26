/** Spot inks and the palette a film prints with. */

export type InkId = string;

/** One spot ink as printed: colour, screen angle and how far its drum sits out of register. */
export interface InkSpec {
  id: InkId;
  name: string;
  /** `#rrggbb`. */
  hex: string;
  /** Halftone screen angle in degrees. */
  angle: number;
  /** Film opacity of a solid; riso inks are slightly translucent. */
  opacity?: number;
  /** Misregistration offset of this drum in sheet units. */
  misreg?: readonly [number, number];
}

export type Palette = readonly InkSpec[];

/** Tone (0..1) per ink for one fill. Missing inks print nothing. */
export type Tones = Readonly<Partial<Record<InkId, number>>>;

export type Rgb = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Invalid ink colour: ${hex}`);
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

/** Warm cream stock. */
export const PAPER_RGB: Rgb = [243, 236, 221];

/** Default drum offsets, in sheet units, assigned by print order when an ink has none. */
export const DEFAULT_MISREG: readonly (readonly [number, number])[] = [
  [0.7, -0.4],
  [-0.5, 0.35],
  [0.3, 0.75],
  [0, 0],
];

export function misregOf(palette: Palette, index: number): readonly [number, number] {
  return palette[index]?.misreg ?? DEFAULT_MISREG[index % DEFAULT_MISREG.length]!;
}
