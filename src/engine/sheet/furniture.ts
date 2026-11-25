import { ellipsePoints, polyPath, rectPoints, type Rect } from '../geom';
import type { InkId, Palette } from '../ink/inks';
import type { Print } from '../ink/print';
import { strokeOutline } from '../line/stroke';

/** A small printed mark in the sheet margin, baked as its own tile. */
export interface FurnitureTile {
  rect: Rect;
  draw(print: Print): void;
}

const pen = { amp: 0.15, taper: 0.05 };

function regLine(
  print: Print,
  a: readonly [number, number],
  b: readonly [number, number],
  seed: number,
  w = 0.8,
) {
  print.registration(polyPath(strokeOutline([a, b], { ...pen, w, seed })));
}

/** Corner crop marks around a block, printed on every drum. */
export function cropMarks(block: Rect, { gap = 10, len = 26 } = {}): FurnitureTile[] {
  const corners: [number, number, number, number][] = [
    [block.x, block.y, -1, -1],
    [block.x + block.w, block.y, 1, -1],
    [block.x, block.y + block.h, -1, 1],
    [block.x + block.w, block.y + block.h, 1, 1],
  ];
  return corners.map(([x, y, sx, sy], i) => {
    const ext = gap + len;
    const rect = {
      x: sx < 0 ? x - ext - 4 : x - 4,
      y: sy < 0 ? y - ext - 4 : y - 4,
      w: ext + 8,
      h: ext + 8,
    };
    return {
      rect,
      draw(print) {
        regLine(print, [x + sx * gap, y], [x + sx * ext, y], 900 + i * 2);
        regLine(print, [x, y + sy * gap], [x, y + sy * ext], 901 + i * 2);
      },
    };
  });
}

/** A crosshair registration target: circle and cross on every drum. */
export function target(cx: number, cy: number, r = 9, seed = 950): FurnitureTile {
  const R = r * 1.7;
  return {
    rect: { x: cx - R - 3, y: cy - R - 3, w: R * 2 + 6, h: R * 2 + 6 },
    draw(print) {
      print.registration(
        polyPath(
          strokeOutline(ellipsePoints(cx, cy, r, r, 40), {
            w: 0.7,
            seed,
            amp: 0.12,
            closed: true,
            taper: 0,
          }),
        ),
      );
      regLine(print, [cx - R, cy], [cx + R, cy], seed + 1, 0.7);
      regLine(print, [cx, cy - R], [cx, cy + R], seed + 2, 0.7);
    },
  };
}

/** Targets at the midpoints of the four sheet edges. */
export function edgeTargets(width: number, height: number, inset = 40): FurnitureTile[] {
  return [
    target(width / 2, inset, 9, 960),
    target(width / 2, height - inset, 9, 965),
    target(inset, height / 2, 9, 970),
    target(width - inset, height / 2, 9, 975),
  ];
}

/** The colour bar: each ink solid, at half and at quarter tone, then every overprint pair. */
export function swatchStrip(x: number, y: number, palette: Palette, size = 12): FurnitureTile {
  const ids = palette.map((p) => p.id);
  const pairs: [InkId, InkId][] = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) pairs.push([ids[i]!, ids[j]!]);
  const step = size + 3;
  const w = ids.length * (3 * step + 5) + pairs.length * step;
  return {
    rect: { x: x - 2, y: y - 2, w: w + 4, h: size + 4 },
    draw(print) {
      let cx = x;
      const box = (tones: Record<string, number>) => {
        print.fill(polyPath(rectPoints(cx, y, size, size)), tones);
        cx += step;
      };
      for (const id of ids) {
        box({ [id]: 1 });
        box({ [id]: 0.5 });
        box({ [id]: 0.25 });
        cx += 5;
      }
      for (const [a, b] of pairs) box({ [a]: 1, [b]: 1 });
    },
  };
}

/** A thin rule in one ink, used between bands. */
export function rule(x0: number, x1: number, y: number, ink: InkId, seed = 990): FurnitureTile {
  return {
    rect: { x: x0 - 2, y: y - 4, w: x1 - x0 + 4, h: 8 },
    draw(print) {
      print.ink(
        polyPath(
          strokeOutline(
            [
              [x0, y],
              [x1, y],
            ],
            { w: 1.1, seed, amp: 0.3, taper: 0.08 },
          ),
        ),
        ink,
      );
    },
  };
}
