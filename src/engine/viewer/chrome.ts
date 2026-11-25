/**
 * Small printed pieces for the page chrome (card stock, rules, the back arrow), drawn
 * with the same press as the sheet so the UI looks printed on the same machine.
 */
import { paperPattern } from '../bake';
import { polyPath, rectPoints, type Pt } from '../geom';
import type { InkSpec } from '../ink/inks';
import { Print } from '../ink/print';
import { runScreen } from '../ink/screen';
import { strokeOutline } from '../line/stroke';

function sizeCanvas(
  c: HTMLCanvasElement,
  w: number,
  h: number,
  dpr: number,
): CanvasRenderingContext2D {
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  return ctx;
}

function screenInto(
  ctx: CanvasRenderingContext2D,
  print: Print,
  withPaper: { w: number; h: number } | null,
): void {
  const out = runScreen(print.toJob(), 'merged');
  if (out.kind !== 'merged') return;
  const img = new ImageData(out.pixels, print.pw, print.ph);
  const tmp = document.createElement('canvas');
  tmp.width = print.pw;
  tmp.height = print.ph;
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (withPaper) {
    ctx.fillStyle = paperPattern(ctx, print.scale, 0, 0);
    ctx.fillRect(0, 0, withPaper.w * print.scale, withPaper.h * print.scale);
  }
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(tmp, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/** Cream card stock with a hard halftone shadow and a double frame in the accent ink. */
export function printCardStock(
  c: HTMLCanvasElement,
  w: number,
  h: number,
  accent: InkSpec,
  key: InkSpec,
  dpr: number,
): void {
  const sh = 7;
  const ctx = sizeCanvas(c, w + sh, h + sh, dpr);
  const print = new Print(w + sh, h + sh, [accent, key], { scale: dpr, seed: 9 });
  print.fill(polyPath(rectPoints(sh, sh, w, h)), { [key.id]: 0.4 });
  print.erase(polyPath(rectPoints(0, 0, w, h)));
  const frame = (inset: number, pw: number, seed: number) =>
    print.ink(
      polyPath(
        strokeOutline(rectPoints(inset, inset, w - inset * 2, h - inset * 2), {
          w: pw,
          closed: true,
          seed,
          amp: 0.25,
          taper: 0,
        }),
      ),
      accent.id,
    );
  frame(8, 0.9, 3);
  frame(12, 0.45, 4);
  screenInto(ctx, print, null);
  // Paper only under the card; the shadow falls on whatever lies behind.
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = paperPattern(ctx, dpr, 0, 0);
  ctx.fillRect(0, 0, w * dpr, h * dpr);
  ctx.globalCompositeOperation = 'source-over';
}

/** A printer's rule: two tapering strokes meeting at a small lozenge. */
export function printOrnament(c: HTMLCanvasElement, w: number, ink: InkSpec, dpr: number): void {
  const h = 18;
  const ctx = sizeCanvas(c, w, h, dpr);
  const print = new Print(w, h, [ink], { scale: dpr, seed: 12 });
  const cx = w / 2;
  const cy = h / 2;
  const diamond: Pt[] = [
    [cx, cy - 5],
    [cx + 7, cy],
    [cx, cy + 5],
    [cx - 7, cy],
  ];
  print.ink(
    polyPath(
      strokeOutline(
        [
          [2, cy],
          [cx - 12, cy],
        ],
        { w: 1.1, seed: 1, amp: 0.15, taper: 0.6 },
      ),
    ),
    ink.id,
  );
  print.ink(
    polyPath(
      strokeOutline(
        [
          [cx + 12, cy],
          [w - 2, cy],
        ],
        { w: 1.1, seed: 2, amp: 0.15, taper: 0.6 },
      ),
    ),
    ink.id,
  );
  print.fill(polyPath(diamond), { [ink.id]: 0.55 });
  print.ink(
    polyPath(strokeOutline(diamond, { w: 0.8, seed: 3, amp: 0.1, closed: true, taper: 0 })),
    ink.id,
  );
  screenInto(ctx, print, null);
}

/** A hand-drawn back arrow in the key ink on a small paper roundel. */
export function printBackArrow(
  c: HTMLCanvasElement,
  size: number,
  key: InkSpec,
  accent: InkSpec,
  dpr: number,
): void {
  const ctx = sizeCanvas(c, size, size, dpr);
  const print = new Print(size, size, [accent, key], { scale: dpr, seed: 21 });
  const m = size / 2;
  const disc: Pt[] = [];
  for (let i = 0; i < 40; i++)
    disc.push([
      m + Math.cos((i / 40) * Math.PI * 2) * (m - 3),
      m + Math.sin((i / 40) * Math.PI * 2) * (m - 3),
    ]);
  print.fill(polyPath(disc), { [accent.id]: 0.18 });
  print.ink(
    polyPath(strokeOutline(disc, { w: 1, seed: 4, amp: 0.2, closed: true, taper: 0 })),
    key.id,
  );
  const s = size / 44;
  print.ink(
    polyPath(
      strokeOutline(
        [
          [31 * s, 22 * s],
          [14 * s, 22 * s],
        ],
        { w: 2.4 * s, seed: 5, amp: 0.25, taper: 0.15 },
      ),
    ),
    key.id,
  );
  print.ink(
    polyPath(
      strokeOutline(
        [
          [21 * s, 14 * s],
          [13 * s, 22 * s],
          [21 * s, 30 * s],
        ],
        { w: 2.4 * s, seed: 6, amp: 0.25, taper: 0.2 },
      ),
    ),
    key.id,
  );
  screenInto(ctx, print, { w: size, h: size });
  // Clip the paper to the roundel.
  ctx.globalCompositeOperation = 'destination-in';
  ctx.beginPath();
  ctx.arc(m * dpr, m * dpr, (m - 1.5) * dpr, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

export type TransportGlyph = 'prev' | 'next' | 'play' | 'pause';

/** A paper roundel carrying a transport glyph, printed like the back arrow. */
export function printTransport(
  c: HTMLCanvasElement,
  glyph: TransportGlyph,
  size: number,
  key: InkSpec,
  accent: InkSpec,
  dpr: number,
): void {
  const ctx = sizeCanvas(c, size, size, dpr);
  const print = new Print(size, size, [accent, key], { scale: dpr, seed: 31 });
  const m = size / 2;
  const disc: Pt[] = [];
  for (let i = 0; i < 40; i++)
    disc.push([
      m + Math.cos((i / 40) * Math.PI * 2) * (m - 2.5),
      m + Math.sin((i / 40) * Math.PI * 2) * (m - 2.5),
    ]);
  print.fill(polyPath(disc), { [accent.id]: 0.18 });
  print.ink(
    polyPath(strokeOutline(disc, { w: 0.9, seed: 4, amp: 0.2, closed: true, taper: 0 })),
    key.id,
  );
  const u = size / 36;
  const tri = (x: number, dir: 1 | -1, h: number): Pt[] => [
    [x * u, (18 - h) * u],
    [(x + dir * h * 1.3) * u, 18 * u],
    [x * u, (18 + h) * u],
  ];
  const solid = (pts: Pt[], seed: number) => {
    print.fill(polyPath(pts), { [key.id]: 1 });
    print.ink(
      polyPath(strokeOutline(pts, { w: 1.1 * u, seed, amp: 0.15, closed: true, taper: 0 })),
      key.id,
    );
  };
  const bar = (x: number, seed: number) =>
    solid(
      [
        [(x - 1.7) * u, 11 * u],
        [(x + 1.7) * u, 11 * u],
        [(x + 1.7) * u, 25 * u],
        [(x - 1.7) * u, 25 * u],
      ],
      seed,
    );
  if (glyph === 'pause') {
    bar(14, 5);
    bar(22, 6);
  } else if (glyph === 'play') solid(tri(13, 1, 7), 5);
  else if (glyph === 'next') {
    solid(tri(12, 1, 6), 5);
    bar(23, 6);
  } else {
    solid(tri(24, -1, 6), 5);
    bar(13, 6);
  }
  screenInto(ctx, print, { w: size, h: size });
  ctx.globalCompositeOperation = 'destination-in';
  ctx.beginPath();
  ctx.arc(m * dpr, m * dpr, (m - 1) * dpr, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
