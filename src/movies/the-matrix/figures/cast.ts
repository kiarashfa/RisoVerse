import type { Look, Material } from '@engine/figure/look';
import { ring } from '@engine/figure/look';

const skin: Material = { base: { red: 0.3, green: 0.04 }, shade: { red: 0.28, blue: 0.16 } };
const blackLeather: Material = {
  base: { black: 0.72, green: 0.22 },
  shade: { black: 1 },
  sheen: true,
  folds: 'light',
};
const blackCloth: Material = { base: { black: 0.62, blue: 0.3 }, shade: { black: 0.6 } };
const suit: Material = { base: { black: 0.82, green: 0.14 }, shade: { black: 1 }, folds: 'light' };
const boots: Material = { base: { black: 0.95 }, shade: null, sheen: true };
const shades: Material = { base: { black: 1 }, shade: null };
const hairBlack: Material = { base: { black: 0.95 }, shade: null };
const paper: Material = { base: {}, shade: { blue: 0.12 } };

/** Neo inside the Matrix: floor-length black coat with a high collar, small round shades. */
export const NEO: Look = {
  skin,
  hair: { style: 'slick', mat: hairBlack },
  top: { kind: 'longcoat', mat: blackLeather, length: 0.78, collar: 'high' },
  legs: blackCloth,
  shoes: boots,
  glasses: { kind: 'round', mat: shades },
};

/** An Agent: black suit, white shirt, narrow tie, earpiece and narrow sunglasses. */
export const AGENT: Look = {
  skin,
  hair: { style: 'slick', mat: { base: { black: 0.85 }, shade: null } },
  top: { kind: 'jacket', mat: suit, collar: 'lapel', inner: paper, tie: { base: { black: 1 }, shade: null } },
  legs: suit,
  shoes: boots,
  glasses: { kind: 'narrow', mat: shades },
  extras: ({ J, F }) => [
    // The earpiece: a small coil behind the right ear.
    {
      name: 'earpiece',
      layer: 'face',
      bare: true,
      mat: { base: { black: 0.4 }, shade: null },
      rings: [
        ring(J.head, F.head, 0.012, 0.012, [0.085, -0.01, -0.02]),
        ring(J.head, F.head, 0.008, 0.008, [0.07, 0.0, -0.11]),
      ],
    },
  ],
};
