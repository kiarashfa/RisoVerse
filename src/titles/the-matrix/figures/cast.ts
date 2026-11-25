import type { Look, Material } from '@engine/figure/look';
import { ring } from '@engine/figure/look';
import { ADULT, apply, dot3, mm, norm3, rotY, scaleBody } from '@engine/figure/skeleton';
import type { V3 } from '@engine/iso/iso';

/** Toward the viewer of the dimetric print, for parts that only show from one side. */
const TO_VIEWER = norm3([1, 1, 1]);

const skin: Material = { base: { red: 0.3, green: 0.04 }, shade: { red: 0.28, blue: 0.16 } };
const paleSkin: Material = { base: { red: 0.22, green: 0.03 }, shade: { red: 0.22, blue: 0.18 } };
const darkSkin: Material = {
  base: { red: 0.7, green: 0.3, blue: 0.2, black: 0.04 },
  shade: { blue: 0.3, black: 0.16 },
};
const blackLeather: Material = {
  base: { black: 0.72, green: 0.22 },
  shade: { black: 1 },
  sheen: true,
  folds: 'light',
};
/** Morpheus' crocodile coat reads green-black with a hard sheen. */
const crocLeather: Material = {
  base: { green: 0.55, black: 0.72, blue: 0.25 },
  shade: { black: 0.9 },
  sheen: true,
  folds: 'light',
};
const latex: Material = { base: { black: 0.85, blue: 0.2 }, shade: { black: 1 }, sheen: true };
const blackCloth: Material = { base: { black: 0.62, blue: 0.3 }, shade: { black: 0.6 } };
const darkTee: Material = { base: { green: 0.45, black: 0.55, blue: 0.2 }, shade: { black: 0.6 } };
const suit: Material = { base: { black: 0.82, green: 0.14 }, shade: { black: 1 }, folds: 'light' };
const boots: Material = { base: { black: 0.95 }, shade: null, sheen: true };
const shades: Material = { base: { black: 1 }, shade: null };
const hairBlack: Material = { base: { black: 0.95 }, shade: null };
const hairDark: Material = { base: { black: 0.8, red: 0.2 }, shade: null };
const hairBrown: Material = { base: { black: 0.55, red: 0.35, green: 0.2 }, shade: null };
/** White cotton shades to a cool grey, not to a colour. */
const shirt: Material = { base: {}, shade: { black: 0.12, blue: 0.03 } };
const tie: Material = { base: { black: 1 }, shade: null };
const darkLips = { red: 0.7, blue: 0.35 };
const stubble = { black: 0.12, blue: 0.08 };

const earpiece =
  (): Look['extras'] =>
  ({ J, F }) => [
    // The coiled earpiece wire behind the right ear.
    {
      name: 'earpiece',
      layer: 'face',
      bare: true,
      mat: { base: { black: 0.25, blue: 0.2 }, shade: null },
      rings: [
        ring(J.head, F.head, 0.012, 0.012, [0.085, -0.01, -0.02]),
        ring(J.head, F.head, 0.008, 0.008, [0.07, 0.0, -0.11]),
      ],
    },
  ];

const NEO_BODY = scaleBody(ADULT, 1.02);
/** Keanu Reeves as Neo: long face, strong level brows, dark hair, lean build. */
const NEO_FACE = {
  jaw: 1.05,
  length: 1.08,
  brow: 1.35,
  browLift: 0.85,
  nose: 'long',
  ears: true,
} as const;
const NEO_BUILD = { shoulders: 0.98, waist: 0.9, limbs: 0.95 };

/** Neo inside the Matrix: floor-length black coat with a high collar, small round shades. */
export const NEO: Look = {
  body: NEO_BODY,
  build: NEO_BUILD,
  face: NEO_FACE,
  skin,
  hair: { style: 'slick', mat: hairBlack },
  top: { kind: 'longcoat', mat: blackLeather, length: 0.78, collar: 'high' },
  legs: blackCloth,
  shoes: boots,
  glasses: { kind: 'round', mat: shades },
};

/** Thomas Anderson at home: a dark T-shirt, untidy hair, no glasses. */
export const NEO_FLAT: Look = {
  body: NEO_BODY,
  build: NEO_BUILD,
  face: { ...NEO_FACE, stubble },
  skin,
  hair: { style: 'short', mat: hairBlack },
  top: { kind: 'shirt', mat: darkTee, sleeves: 'short', collar: 'none' },
  legs: { base: { blue: 0.55, black: 0.35 }, shade: { black: 0.5 } },
  shoes: { base: { black: 0.6, blue: 0.2 }, shade: null },
};

/** Asleep at the desk, headphones still on. */
export const NEO_ASLEEP: Look = {
  ...NEO_FLAT,
  face: { ...NEO_FLAT.face, eyes: 'closed' },
  // Near black in the dark of the flat, so he reads against the desk he lies on.
  top: {
    ...NEO_FLAT.top,
    mat: { base: { black: 0.62, blue: 0.5, green: 0.15 }, shade: { black: 0.7 } },
  },
  extras: ({ J, F }) => {
    // Only what is turned toward the viewer prints, so nothing on the far side of the
    // skull shows through it, whichever way the head lies.
    const seen = (local: V3) => dot3(apply(F.head, local), TO_VIEWER) > -0.2;
    // The band arcs from ear to ear over the crown, in short pale segments.
    const arc = Array.from({ length: 9 }, (_, i) => {
      const a = -1.25 + (i / 8) * 2.5;
      return [Math.sin(a) * 0.115, -0.01, 0.015 + Math.cos(a) * 0.128] as V3;
    });
    const band = arc.slice(1).flatMap((p, i) =>
      seen(p)
        ? [
            {
              name: `headband${i}`,
              layer: 'hair' as const,
              mat: { base: { black: 0.3, blue: 0.3 }, shade: null },
              rings: [
                ring(J.head, F.head, 0.012, 0.022, arc[i]),
                ring(J.head, F.head, 0.012, 0.022, p),
              ],
            },
          ]
        : [],
    );
    const cup = mm(F.head, rotY(Math.PI / 2));
    // Big round pads over the ears, the dark cushion ringing a grey shell.
    const cups = ([-1, 1] as const)
      .filter((side) => seen([side, 0, 0]))
      .map((side) => ({
        name: `earcup${side}`,
        layer: 'hair' as const,
        mat: { base: { black: 0.4, blue: 0.35 }, shade: { black: 0.5 } },
        rings: [
          ring(J.head, cup, 0.058, 0.055, [0.005, -0.004, side * 0.082]),
          ring(J.head, cup, 0.05, 0.048, [0.005, -0.004, side * 0.124]),
        ],
      }));
    return [...band, ...cups];
  },
};

/** Newly woken in the pod: hairless, pale from never seeing light, wet with gel. */
const podSkin: Material = {
  base: { red: 0.16, blue: 0.08 },
  shade: { blue: 0.22, red: 0.12 },
  sheen: true,
};
export const NEO_POD: Look = {
  body: NEO_BODY,
  build: { ...NEO_BUILD, limbs: 0.85, chest: 0.9, waist: 0.85 },
  face: { ...NEO_FACE, brow: 0.4, eyes: 'wide', mouth: 'open' },
  skin: podSkin,
  hair: { style: 'shaved', mat: hairBlack },
  top: { kind: 'shirt', mat: podSkin, sleeves: 'none', collar: 'none' },
  legs: podSkin,
  shoes: podSkin,
};

/** Thomas Anderson at the office and in the interrogation: white shirt, black tie. */
export const NEO_OFFICE: Look = {
  ...NEO_FLAT,
  face: { ...NEO_FACE, mouth: 'sealed' },
  hair: { style: 'short', mat: hairBlack },
  top: { kind: 'shirt', mat: shirt, collar: 'shirt', inner: shirt, tie },
  legs: blackCloth,
  shoes: boots,
};

/** Neo the night he meets Morpheus: dark long-sleeved top, shades off. */
export const NEO_RED_PILL: Look = {
  ...NEO_FLAT,
  face: NEO_FACE,
  hair: { style: 'slick', mat: hairBlack },
  top: {
    kind: 'shirt',
    mat: { base: { black: 0.7, blue: 0.25 }, shade: { black: 0.6 } },
    collar: 'none',
  },
  legs: blackCloth,
  shoes: boots,
};

const TRINITY_BODY = scaleBody(ADULT, 0.95);
const TRINITY_BUILD = {
  shoulders: 0.86,
  chest: 0.92,
  waist: 0.8,
  hips: 1.02,
  limbs: 0.84,
  neck: 0.85,
};
/** Carrie-Anne Moss as Trinity: high cheekbones, narrow chin, strong brows. */
const TRINITY_FACE = {
  jaw: 0.85,
  length: 1.02,
  brow: 1.05,
  nose: 'straight',
  lips: { red: 0.4 },
} as const;

/** Trinity in the opening chase: latex catsuit, short leather jacket, slicked hair. */
export const TRINITY: Look = {
  body: TRINITY_BODY,
  build: TRINITY_BUILD,
  face: TRINITY_FACE,
  skin: paleSkin,
  hair: { style: 'tight', mat: hairBlack },
  top: { kind: 'jacket', mat: blackLeather, length: 0.1, collar: 'none' },
  legs: latex,
  shoes: boots,
};

/** Trinity in the long latex coat and small dark glasses. */
export const TRINITY_COAT: Look = {
  ...TRINITY,
  top: { kind: 'longcoat', mat: latex, length: 0.8, collar: 'high' },
  glasses: { kind: 'oval', mat: shades },
};

/** Laurence Fishburne as Morpheus: shaved head, broad face, pince-nez, crocodile coat. */
export const MORPHEUS: Look = {
  body: scaleBody(ADULT, 1.0),
  build: { shoulders: 1.12, chest: 1.12, waist: 1.12, hips: 1.05, limbs: 1.08, neck: 1.25 },
  face: {
    jaw: 1.2,
    length: 0.98,
    brow: 0.9,
    nose: 'broad',
    lips: { red: 0.25, blue: 0.2 },
    creases: 0.6,
  },
  skin: darkSkin,
  hair: { style: 'shaved', mat: hairBlack },
  top: {
    kind: 'longcoat',
    mat: crocLeather,
    length: 0.82,
    collar: 'lapel',
    inner: { base: { red: 0.45, green: 0.35, black: 0.35 }, shade: null },
    tie: { base: { green: 0.5, red: 0.3, black: 0.3 }, shade: null },
  },
  legs: blackCloth,
  shoes: boots,
  glasses: { kind: 'oval', mat: shades },
};

const AGENT_BASE: Omit<Look, 'face' | 'hair'> = {
  skin,
  top: { kind: 'jacket', mat: suit, collar: 'lapel', inner: shirt, tie },
  legs: suit,
  shoes: boots,
  glasses: { kind: 'narrow', mat: shades },
  extras: earpiece(),
};

/** Hugo Weaving as Agent Smith: long face, receding side-parted hair, flat mouth. */
export const SMITH: Look = {
  ...AGENT_BASE,
  body: scaleBody(ADULT, 1.0),
  face: { jaw: 1.0, length: 1.12, brow: 0.9, nose: 'long', creases: 1 },
  hair: { style: 'receding', mat: hairDark },
};

/** Agent Brown: heavier jaw, darker hair, square frames. */
export const BROWN: Look = {
  ...AGENT_BASE,
  body: scaleBody(ADULT, 0.99),
  build: { chest: 1.06, waist: 1.08 },
  face: { jaw: 1.15, length: 0.98, brow: 1.1, nose: 'broad' },
  hair: { style: 'slick', mat: hairBlack },
};

/** Agent Jones: the tallest of the three, with lighter, swept hair. */
export const JONES: Look = {
  ...AGENT_BASE,
  body: scaleBody(ADULT, 1.04),
  face: { jaw: 1.05, length: 1.05, brow: 1, nose: 'straight' },
  hair: { style: 'slick', mat: hairBrown },
};

/** Kept for the catalogue plate: an unnamed agent. */
export const AGENT: Look = SMITH;

/** Choi at Neo's door: goatee, leather jacket. */
export const CHOI: Look = {
  skin,
  face: { jaw: 1.1, stubble: { red: 0.3, black: 0.25 }, brow: 1.1 },
  hair: { style: 'short', mat: { base: { red: 0.55, green: 0.25, black: 0.2 }, shade: null } },
  top: { kind: 'jacket', mat: blackLeather, collar: 'lapel', inner: darkTee, length: 0.15 },
  legs: blackCloth,
  shoes: boots,
};

/** Dujour: a black beehive with a fringe, steel neck rings, and the white rabbit tattoo. */
export const DUJOUR: Look = {
  body: scaleBody(ADULT, 0.93),
  build: TRINITY_BUILD,
  face: { jaw: 0.85, brow: 1, eyes: 'wide', lips: darkLips },
  skin: paleSkin,
  hair: { style: 'beehive', mat: hairBlack },
  top: {
    kind: 'shirt',
    mat: { base: { black: 0.85 }, shade: null },
    sleeves: 'none',
    collar: 'none',
  },
  legs: latex,
  shoes: boots,
  extras: ({ J, F }) => [
    {
      name: 'neckrings',
      layer: 'collar',
      mat: { base: { blue: 0.25, black: 0.25 }, shade: { black: 0.4 }, sheen: true },
      rings: [
        ring(J.neck, F.upper, 0.06, 0.058, [0, 0, 0.0]),
        ring(J.neck, F.upper, 0.055, 0.053, [0, 0.005, 0.08]),
      ],
    },
  ],
};

/** A city patrolman: peaked cap and dark uniform. */
export const COP: Look = {
  skin,
  build: { chest: 1.08, waist: 1.15 },
  face: { jaw: 1.15, mouth: 'open' },
  hair: { style: 'short', mat: hairBrown },
  top: {
    kind: 'jacket',
    mat: { base: { blue: 0.7, black: 0.5 }, shade: { black: 0.6 } },
    collar: 'lapel',
    length: 0.12,
  },
  legs: { base: { blue: 0.7, black: 0.5 }, shade: { black: 0.6 } },
  shoes: boots,
  extras: ({ J, F }) => [
    {
      name: 'cap',
      layer: 'hair',
      bias: 1,
      mat: { base: { blue: 0.6, black: 0.7 }, shade: null },
      rings: [
        ring(J.head, F.head, 0.09, 0.1, [0, -0.005, 0.1]),
        ring(J.head, F.head, 0.1, 0.11, [0, 0.0, 0.14]),
        ring(J.head, F.head, 0.07, 0.04, [0, 0.11, 0.09]),
      ],
    },
  ],
};

// ---- The rest of the trilogy.

const whiteCloth: Material = { base: {}, shade: { black: 0.12, blue: 0.05 } };
const gi: Material = {
  base: { red: 0.13, green: 0.15, black: 0.02 },
  shade: { black: 0.16, red: 0.06 },
  folds: 'dark',
};
const hairWhite: Material = { base: {}, shade: { black: 0.15 } };
const hairGrey: Material = { base: { black: 0.3, blue: 0.1 }, shade: null };
const rags: Material = { base: { red: 0.35, green: 0.4, black: 0.3 }, shade: { black: 0.4 } };

/** Neo in the dojo program: a cream gi over a black vest showing in the V, barefoot. */
export const NEO_GI: Look = {
  ...NEO_FLAT,
  face: NEO_FACE,
  hair: { style: 'slick', mat: hairBlack },
  top: {
    kind: 'robe',
    mat: gi,
    length: 0.22,
    collar: 'lapel',
    inner: { base: { black: 0.9 }, shade: null },
  },
  legs: gi,
  shoes: skin,
};
/** Morpheus in the dojo: a black gi with a cream vest in the V, no glasses, barefoot. */
export const MORPHEUS_GI: Look = {
  ...MORPHEUS,
  top: {
    kind: 'robe',
    mat: { base: { black: 0.8, blue: 0.25 }, shade: { black: 1 }, folds: 'light' },
    length: 0.22,
    collar: 'lapel',
    inner: { base: { red: 0.06, green: 0.08 }, shade: null },
  },
  legs: { base: { black: 0.8, blue: 0.25 }, shade: { black: 1 } },
  shoes: darkSkin,
  glasses: undefined,
};
/** Neo in the Construct and on the ship: a dark sweater, close-cropped hair. */
export const NEO_SHIP: Look = {
  ...NEO_FLAT,
  face: NEO_FACE,
  hair: { style: 'shaved', mat: hairBlack },
  top: { kind: 'shirt', mat: rags, collar: 'none' },
  legs: { base: { black: 0.6, red: 0.2 }, shade: { black: 0.5 } },
  shoes: boots,
};
/** Neo blinded, in Machine City: bandage over the eyes, the long coat in tatters. */
export const NEO_BLIND: Look = {
  ...NEO,
  glasses: undefined,
  extras: ({ J, F }) => [
    {
      name: 'blindfold',
      layer: 'face',
      bias: 5,
      mat: { base: { red: 0.1 }, shade: { black: 0.2 } },
      rings: [
        ring(J.head, F.head, 0.095, 0.105, [0, 0.0, 0.005]),
        ring(J.head, F.head, 0.095, 0.105, [0, 0.0, -0.03]),
      ],
    },
  ],
};

/** Gloria Foster as the Oracle: dark curly hair, a green paisley housedress and a flowered apron. */
export const ORACLE: Look = {
  body: scaleBody(ADULT, 0.92),
  build: { chest: 1.2, waist: 1.3, hips: 1.25, limbs: 1.08 },
  face: {
    jaw: 1.1,
    length: 0.95,
    brow: 0.8,
    nose: 'broad',
    creases: 0.8,
    lips: { red: 0.3, blue: 0.15 },
  },
  skin: { base: { red: 0.55, green: 0.25, blue: 0.12 }, shade: { blue: 0.26, black: 0.1 } },
  hair: { style: 'tousled', mat: { base: { black: 0.75, red: 0.15 }, shade: null } },
  top: {
    kind: 'housecoat',
    mat: {
      base: { green: 0.6, blue: 0.3, black: 0.12 },
      shade: { blue: 0.3, black: 0.2 },
      folds: 'dark',
    },
    length: 0.55,
    collar: 'none',
  },
  apron: { base: { red: 0.35, green: 0.2 }, shade: { red: 0.2, black: 0.1 } },
  legs: darkSkin,
  shoes: { base: { black: 0.6 }, shade: null },
};
/** The spoon boy: a shaved head and a loose cream robe. */
export const SPOON_BOY: Look = {
  body: scaleBody(ADULT, 0.66),
  build: { limbs: 0.9 },
  face: { jaw: 0.85, length: 0.9, brow: 0.6, eyes: 'wide' },
  skin: paleSkin,
  hair: { style: 'shaved', mat: hairBrown },
  top: {
    kind: 'robe',
    mat: { base: { red: 0.1, green: 0.12 }, shade: { red: 0.1, black: 0.12 }, folds: 'dark' },
    length: 0.5,
    collar: 'lapel',
  },
  legs: { base: { red: 0.1, green: 0.12 }, shade: { black: 0.12 } },
  shoes: paleSkin,
};
/** A potential in the waiting room: a girl with her hair in a bob, a plain smock. */
export const POTENTIAL: Look = {
  body: scaleBody(ADULT, 0.68),
  face: { jaw: 0.8, length: 0.9, brow: 0.7, eyes: 'open' },
  skin,
  hair: { style: 'bob', mat: hairBrown },
  top: {
    kind: 'robe',
    mat: { base: { blue: 0.35, green: 0.25 }, shade: { blue: 0.25, black: 0.1 } },
    length: 0.4,
    collar: 'none',
  },
  legs: skin,
  shoes: { base: { black: 0.5, red: 0.2 }, shade: null },
};
/** Neo at the Oracle's: a black jacket over a black shirt. */
export const NEO_JACKET: Look = {
  ...NEO,
  top: {
    kind: 'jacket',
    mat: blackLeather,
    collar: 'lapel',
    length: 0.12,
    inner: { base: { black: 0.85 }, shade: null },
  },
  glasses: undefined,
};
/** Sati: a small girl in a bright dress. */
export const SATI: Look = {
  ...SPOON_BOY,
  body: scaleBody(ADULT, 0.6),
  face: { jaw: 0.8, length: 0.9, brow: 0.7, eyes: 'open', mouth: 'smile' },
  skin: darkSkin,
  hair: { style: 'bun', mat: hairBlack },
  top: {
    kind: 'robe',
    mat: { base: { red: 0.85, green: 0.1 }, shade: { red: 0.4, blue: 0.2 } },
    length: 0.35,
    collar: 'none',
  },
  legs: darkSkin,
  shoes: { base: { red: 0.6 }, shade: null },
};
/** The Twins: white dreadlocks, white suits and long white coats, dark glasses. */
export const TWIN: Look = {
  body: scaleBody(ADULT, 1.02),
  build: { shoulders: 0.95, limbs: 0.92 },
  face: { jaw: 0.95, length: 1.08, brow: 0.5 },
  skin: { base: { red: 0.1 }, shade: { blue: 0.15 } },
  hair: { style: 'dreads', mat: hairWhite },
  top: { kind: 'longcoat', mat: whiteCloth, length: 0.8, collar: 'lapel', inner: whiteCloth },
  legs: whiteCloth,
  shoes: { base: { black: 0.1 }, shade: null },
  glasses: { kind: 'round', mat: shades },
};
/** The Architect: white hair and beard, a pale grey suit. */
export const ARCHITECT: Look = {
  body: scaleBody(ADULT, 1.0),
  face: { jaw: 1.0, length: 1.05, brow: 0.6, creases: 1, nose: 'long' },
  skin: paleSkin,
  hair: { style: 'receding', mat: hairWhite },
  beard: hairWhite,
  top: {
    kind: 'jacket',
    mat: { base: { black: 0.12, blue: 0.06 }, shade: { black: 0.2 } },
    collar: 'lapel',
    inner: whiteCloth,
    tie: { base: { black: 0.25 }, shade: null },
  },
  legs: { base: { black: 0.12, blue: 0.06 }, shade: { black: 0.2 } },
  shoes: { base: { black: 0.4 }, shade: null },
};
/** A Zion citizen at the rave: loose rags, bare arms. */
export const ZION_A: Look = {
  skin: darkSkin,
  hair: { style: 'dreads', mat: hairBlack },
  top: { kind: 'shirt', mat: rags, sleeves: 'none', collar: 'none' },
  legs: { base: { red: 0.4, black: 0.4 }, shade: { black: 0.4 } },
  shoes: skin,
};
export const ZION_B: Look = {
  skin,
  hair: { style: 'long', mat: hairBrown },
  top: {
    kind: 'shirt',
    mat: { base: { red: 0.55, black: 0.2 }, shade: { black: 0.3 } },
    sleeves: 'short',
    collar: 'none',
  },
  legs: { base: { blue: 0.4, black: 0.4 }, shade: { black: 0.4 } },
  shoes: skin,
};
/** Morpheus in Zion: no coat, a sleeveless dark top. */
export const MORPHEUS_ZION: Look = {
  ...MORPHEUS,
  top: { kind: 'shirt', mat: rags, sleeves: 'none', collar: 'none' },
  glasses: undefined,
};
/** A lobby guard: white short-sleeved shirt, black tie, peaked cap, dark trousers. */
export const GUARD: Look = {
  ...COP,
  face: { jaw: 1.1, mouth: 'closed' },
  top: { kind: 'shirt', mat: shirt, sleeves: 'short', collar: 'shirt', tie },
  legs: { base: { black: 0.75, blue: 0.2 }, shade: { black: 0.5 } },
};
/** A tactical officer: black helmet with goggles, black fatigues and vest, boots. */
export const SWAT: Look = {
  skin,
  build: { chest: 1.15, waist: 1.12, shoulders: 1.06 },
  face: { jaw: 1.1, mouth: 'closed' },
  hair: { style: 'shaved', mat: hairBlack },
  top: {
    kind: 'jacket',
    mat: { base: { black: 0.85, blue: 0.2 }, shade: { black: 1 } },
    length: 0.08,
    collar: 'high',
  },
  legs: { base: { black: 0.82, blue: 0.2 }, shade: { black: 1 } },
  shoes: boots,
  glasses: { kind: 'narrow', mat: { base: { black: 0.6, blue: 0.3 }, shade: null } },
  extras: ({ J, F }) => [
    {
      name: 'helmet',
      layer: 'hair',
      bias: 2,
      mat: { base: { black: 0.9, blue: 0.15 }, shade: null, sheen: true },
      rings: [
        ring(J.head, F.head, 0.11, 0.12, [0, -0.01, 0.04]),
        ring(J.head, F.head, 0.105, 0.115, [0, -0.01, 0.1]),
        ring(J.head, F.head, 0.06, 0.07, [0, -0.01, 0.15]),
      ],
    },
  ],
};

/** A narrow beard on the point of the chin, with a thin moustache line over the lip. */
const goatee =
  (mat: Material): NonNullable<Look['extras']> =>
  ({ J, F }) => [
    {
      name: 'goatee',
      layer: 'face',
      bias: 4,
      mat,
      rings: [
        ring(J.head, F.head, 0.022, 0.016, [0, 0.07, -0.1]),
        ring(J.head, F.head, 0.016, 0.012, [0, 0.062, -0.135]),
      ],
    },
    {
      name: 'moustache',
      layer: 'face',
      bias: 4,
      bare: true,
      mat,
      rings: [ring(J.head, F.head, 0.03, 0.006, [0, 0.094, -0.062])],
    },
  ];

const knit: Material = {
  base: { red: 0.3, green: 0.3, black: 0.22 },
  shade: { black: 0.35 },
  folds: 'dark',
};

/** Joe Pantoliano as Cypher on the ship: a bald crown, a dark goatee, a ragged knit sweater. */
export const CYPHER: Look = {
  body: scaleBody(ADULT, 0.96),
  build: { shoulders: 0.96, chest: 1.0, waist: 1.04 },
  face: { jaw: 1.0, length: 1.0, brow: 1.1, browLift: 0.9, nose: 'long', creases: 0.8, stubble },
  skin,
  hair: { style: 'shaved', mat: hairDark },
  top: { kind: 'shirt', mat: knit, collar: 'none' },
  legs: { base: { black: 0.55, red: 0.15 }, shade: { black: 0.5 } },
  shoes: boots,
  extras: goatee(hairDark),
};

/** Marcus Chong as Tank: short black hair, a lean build, a sleeveless ribbed vest. */
export const TANK: Look = {
  body: scaleBody(ADULT, 0.98),
  build: { shoulders: 1.02, chest: 1.0, waist: 0.9, limbs: 0.98 },
  face: { jaw: 1.0, length: 1.02, brow: 1.1, nose: 'straight', mouth: 'smile' },
  skin: { base: { red: 0.45, green: 0.15, blue: 0.06 }, shade: { red: 0.2, blue: 0.24 } },
  hair: { style: 'short', mat: hairBlack },
  top: {
    kind: 'shirt',
    mat: { base: { red: 0.2, green: 0.25, black: 0.3 }, shade: { black: 0.4 } },
    sleeves: 'none',
    collar: 'none',
  },
  legs: { base: { black: 0.55, green: 0.2 }, shade: { black: 0.5 } },
  shoes: boots,
};

/** Jada Pinkett Smith as Niobe: small and wiry, hair cropped close, a dark leather jacket. */
export const NIOBE: Look = {
  body: scaleBody(ADULT, 0.9),
  build: { ...TRINITY_BUILD, shoulders: 0.88, limbs: 0.82 },
  face: {
    jaw: 0.82,
    length: 0.96,
    brow: 1.1,
    nose: 'small',
    eyes: 'narrow',
    lips: { red: 0.35, blue: 0.1 },
  },
  skin: { base: { red: 0.5, green: 0.2, blue: 0.1 }, shade: { blue: 0.24, red: 0.1 } },
  hair: { style: 'tight', mat: hairBlack },
  top: {
    kind: 'jacket',
    mat: { ...blackLeather, base: { black: 0.6, red: 0.25, green: 0.2 } },
    length: 0.08,
    collar: 'high',
    inner: darkTee,
  },
  legs: { base: { black: 0.6, green: 0.25 }, shade: { black: 0.5 } },
  shoes: boots,
};

/** Collin Chou as Seraph: short black hair, small round shades, a white Mandarin-collar suit. */
export const SERAPH: Look = {
  body: scaleBody(ADULT, 1.0),
  build: { shoulders: 1.0, waist: 0.92, limbs: 0.95 },
  face: { jaw: 1.0, length: 1.02, brow: 1.2, nose: 'straight' },
  skin: { base: { red: 0.28, green: 0.08 }, shade: { red: 0.2, blue: 0.16 } },
  hair: { style: 'short', mat: hairBlack },
  top: { kind: 'jacket', mat: { ...whiteCloth, folds: 'dark' }, length: 0.12, collar: 'high' },
  legs: whiteCloth,
  shoes: { base: { black: 0.9 }, shade: null },
  glasses: { kind: 'round', mat: shades },
};

/** Randall Duk Kim as the Keymaker: slight and stooped, grey hair, wire glasses, a ring of keys. */
export const KEYMAKER: Look = {
  body: scaleBody(ADULT, 0.9),
  build: { shoulders: 0.9, chest: 0.94, waist: 1.0, limbs: 0.88 },
  face: { jaw: 0.95, length: 1.0, brow: 0.8, nose: 'small', creases: 1, eyes: 'narrow' },
  skin: { base: { red: 0.26, green: 0.1 }, shade: { red: 0.2, blue: 0.16 } },
  hair: { style: 'receding', mat: hairGrey },
  top: {
    kind: 'jacket',
    mat: { base: { red: 0.25, green: 0.3, black: 0.18 }, shade: { black: 0.3 } },
    length: 0.06,
    collar: 'lapel',
    inner: shirt,
  },
  legs: { base: { black: 0.45, red: 0.15, green: 0.1 }, shade: { black: 0.45 } },
  shoes: { base: { black: 0.7 }, shade: null },
  glasses: { kind: 'round', mat: { base: { black: 0.15 }, shade: null } },
  extras: ({ J, F }) => [
    // The great hoop of keys hanging at his right hip.
    {
      name: 'keyring',
      layer: 'front',
      bare: true,
      mat: { base: { black: 0.55, green: 0.15 }, shade: null, sheen: true },
      rings: [ring(J.pelvis, F.lower, 0.05, 0.07, [0.15, 0.04, -0.12], 10)],
    },
  ],
};

/** Lambert Wilson as the Merovingian: dark hair combed back to the collar, a black suit on a black shirt. */
export const MEROVINGIAN: Look = {
  body: scaleBody(ADULT, 1.01),
  build: { shoulders: 0.98, waist: 0.92, limbs: 0.92 },
  face: { jaw: 0.95, length: 1.1, brow: 1.0, nose: 'long', creases: 0.6 },
  skin: paleSkin,
  hair: { style: 'slick', mat: hairDark },
  top: {
    kind: 'jacket',
    mat: { ...suit, base: { black: 0.78, blue: 0.2 } },
    collar: 'lapel',
    inner: { base: { black: 0.9, red: 0.1 }, shade: null },
  },
  legs: suit,
  shoes: boots,
};

/** Morpheus in the Construct: no coat, an olive-brown suit, a green shirt and tie. */
export const MORPHEUS_SUIT: Look = {
  ...MORPHEUS,
  top: {
    kind: 'jacket',
    mat: { base: { red: 0.45, green: 0.5, black: 0.62 }, shade: { black: 0.6 }, folds: 'light' },
    collar: 'lapel',
    length: 0.12,
    inner: { base: { green: 0.6, black: 0.2 }, shade: null },
    tie: { base: { green: 0.75, black: 0.35, blue: 0.1 }, shade: null },
  },
  legs: { base: { red: 0.45, green: 0.5, black: 0.62 }, shade: { black: 0.6 } },
};

/** Neo's residual self-image: hair grown back, a hip-length dark jacket on a green T-shirt. */
export const NEO_CONSTRUCT: Look = {
  ...NEO_FLAT,
  face: NEO_FACE,
  hair: { style: 'tousled', mat: hairBlack },
  top: {
    kind: 'jacket',
    mat: { base: { black: 0.72, red: 0.3, green: 0.15 }, shade: { black: 0.6 }, folds: 'light' },
    length: 0.14,
    collar: 'lapel',
    inner: { base: { green: 0.7, black: 0.45, blue: 0.2 }, shade: null },
  },
  legs: blackCloth,
  shoes: boots,
};
