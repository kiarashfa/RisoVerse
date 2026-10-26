import type { Rect } from '../geom';

export interface SheetItem {
  id: string;
  band: number;
  /** Bake size in sheet units. */
  w: number;
  h: number;
}

export interface PlacedItem extends SheetItem {
  /** Cell the item is centred in. */
  cell: Rect;
  /** The item itself, in sheet units. */
  rect: Rect;
  index: number;
}

export interface SheetLayout {
  width: number;
  height: number;
  /** The printed block inside the margins. */
  block: Rect;
  items: PlacedItem[];
  bands: { band: number; rect: Rect }[];
}

export interface LayoutOptions {
  columns: number;
  gap?: number;
  bandGap?: number;
  margin?: number;
}

/**
 * Packs scenes into one poster block: bands in order, each band filling rows of equal
 * cells left to right. Cells share one width so the block reads as a grid; each row is
 * as tall as its tallest scene.
 */
export function layoutSheet(items: readonly SheetItem[], opts: LayoutOptions): SheetLayout {
  const { columns, gap = 40, bandGap = 90, margin = 120 } = opts;
  if (columns < 1) throw new RangeError('columns must be at least 1');
  const cellW = Math.max(0, ...items.map((i) => i.w));
  const bandIds = [...new Set(items.map((i) => i.band))].sort((a, b) => a - b);
  const placed: PlacedItem[] = [];
  const bands: SheetLayout['bands'] = [];
  const blockW = columns * cellW + (columns - 1) * gap;
  let y = margin;
  let index = 0;
  bandIds.forEach((band, b) => {
    if (b > 0) y += bandGap;
    const top = y;
    const members = items.filter((i) => i.band === band);
    for (let r = 0; r < members.length; r += columns) {
      const row = members.slice(r, r + columns);
      const rowH = Math.max(...row.map((i) => i.h));
      // Short rows are centred so the block keeps its symmetry.
      const x0 = margin + ((columns - row.length) * (cellW + gap)) / 2;
      row.forEach((item, c) => {
        const cell = { x: x0 + c * (cellW + gap), y, w: cellW, h: rowH };
        const rect = {
          x: cell.x + (cellW - item.w) / 2,
          y: cell.y + (rowH - item.h) / 2,
          w: item.w,
          h: item.h,
        };
        placed.push({ ...item, cell, rect, index: index++ });
      });
      y += rowH + gap;
    }
    y -= gap;
    bands.push({ band, rect: { x: margin, y: top, w: blockW, h: y - top } });
  });
  return {
    width: blockW + margin * 2,
    height: y + margin,
    block: { x: margin, y: margin, w: blockW, h: y - margin },
    items: placed,
    bands,
  };
}
