/** Canvas creation that works on the main thread, in workers and (via a guard) in tests. */

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type AnyContext2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function createCanvas(width: number, height: number): AnyCanvas {
  const w = Math.max(1, Math.ceil(width));
  const h = Math.max(1, Math.ceil(height));
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  throw new Error('No canvas implementation available');
}

export function context2d(c: AnyCanvas, readback = false): AnyContext2D {
  const ctx = c.getContext('2d', { willReadFrequently: readback }) as AnyContext2D | null;
  if (!ctx) throw new Error('2D canvas context unavailable');
  return ctx;
}
