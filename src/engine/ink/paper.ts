import { hash2 } from '../rng';
import { rng } from '../rng';
import { PAPER_RGB } from './inks';
import { context2d, createCanvas, type AnyCanvas } from './surface';

/** Paper tile edge in sheet units. Every noise period below divides it, so tiles join. */
export const PAPER_TILE = 192;

/** Value noise that repeats every `period` lattice cells. */
function tiledNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = (n: number) => ((n % period) + period) % period;
  const a = hash2(w(xi), w(yi), seed);
  const b = hash2(w(xi + 1), w(yi), seed);
  const c = hash2(w(xi), w(yi + 1), seed);
  const d = hash2(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const tiles = new Map<number, AnyCanvas>();

/**
 * One seamless tile of warm stock (tooth, faint blotching, rare flecks and fibres) at a
 * given pixels-per-unit scale. Repeated as a pattern, it is the paper of every page.
 */
export function paperTile(scale: number): AnyCanvas {
  const cached = tiles.get(scale);
  if (cached) return cached;
  const T = PAPER_TILE;
  const W = Math.round(T * scale);
  const c = createCanvas(W, W);
  const ctx = context2d(c);
  const img = ctx.createImageData(W, W);
  const d = img.data;
  for (let py = 0; py < W; py++) {
    const Y = (py + 0.5) / scale;
    for (let px = 0; px < W; px++) {
      const X = (px + 0.5) / scale;
      const tooth =
        tiledNoise(X / 2, Y / 2, T / 2, 71) * 0.6 +
        tiledNoise(X / 0.75, Y / 0.75, T / 0.75, 72) * 0.4;
      // Two offset octaves of blotching hide the square lattice of value noise.
      const blot =
        tiledNoise(X / 64 + 0.37, Y / 64 + 0.71, T / 64, 73) * 0.55 +
        tiledNoise(X / 24 + 0.5, Y / 24 + 0.2, T / 24, 76) * 0.45;
      let k = (tooth - 0.5) * 9 + (blot - 0.5) * 3.2;
      if (hash2(Math.floor(X * 1.25) % (T * 1.25), Math.floor(Y * 1.25) % (T * 1.25), 74) > 0.9993)
        k -= 40;
      const i = (py * W + px) * 4;
      d[i] = PAPER_RGB[0] + k;
      d[i + 1] = PAPER_RGB[1] + k;
      d[i + 2] = PAPER_RGB[2] + k * 1.1;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Fibres, drawn into all nine neighbouring copies so those crossing an edge wrap.
  const r = rng(75);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineWidth = 0.25;
  const count = Math.round((T * T) / 900);
  for (let i = 0; i < count; i++) {
    const x = r() * T;
    const y = r() * T;
    const a = r() * Math.PI * 2;
    const l = 3 + r() * 8;
    ctx.strokeStyle = `rgba(120,100,70,${0.05 + r() * 0.07})`;
    for (const ox of [-T, 0, T])
      for (const oy of [-T, 0, T]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(
          x + ox + Math.cos(a + 0.6) * l * 0.6,
          y + oy + Math.sin(a + 0.6) * l * 0.6,
          x + ox + Math.cos(a) * l,
          y + oy + Math.sin(a) * l,
        );
        ctx.stroke();
      }
  }
  tiles.set(scale, c);
  return c;
}

/** Picks the paper tile resolution for a device-pixels-per-unit zoom. */
export function paperScaleFor(devicePxPerUnit: number): number {
  return devicePxPerUnit > 2.5 ? 4 : devicePxPerUnit > 1.2 ? 2 : 1;
}
