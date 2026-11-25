import { describe, expect, it } from 'vitest';
import {
  coverage,
  dotCoverage,
  linearize,
  overprint,
  spot,
  type ScreenJob,
} from '@engine/ink/screen';

function job(
  width: number,
  height: number,
  inks: { rgb: [number, number, number]; tone: number }[],
): ScreenJob {
  const plane = (alpha: number) => {
    const a = new Uint8ClampedArray(width * height * 4);
    for (let i = 3; i < a.length; i += 4) a[i] = Math.round(alpha * 255);
    return a;
  };
  return {
    width,
    height,
    scale: 2,
    ox: 0,
    oy: 0,
    cell: 2.8,
    seed: 3,
    inks: inks.map((i) => ({ rgb: i.rgb, angle: 45, opacity: 1, misreg: [0, 0] as const })),
    tone: inks.map((i) => plane(i.tone)),
    line: inks.map(() => plane(0)),
  };
}

const mean = (a: Float32Array, scale = 1) => a.reduce((s, v) => s + v, 0) / a.length / scale;

describe('halftone screen', () => {
  it('spot function is 0 at dot centres and 1 between them', () => {
    expect(spot(0, 0)).toBeCloseTo(0);
    expect(spot(0.5, 0.5)).toBeCloseTo(1);
    expect(spot(1, 1)).toBeCloseTo(0);
  });

  it('linearises tone so dot area matches density', () => {
    expect(linearize(0)).toBe(0);
    expect(linearize(1)).toBe(1);
    const N = 200;
    for (const d of [0.1, 0.25, 0.5, 0.75]) {
      let inked = 0;
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) if (spot((i + 0.5) / N, (j + 0.5) / N) < linearize(d)) inked++;
      expect(inked / (N * N)).toBeCloseTo(d, 1);
    }
  });

  it('coverage is exact at paper and solid', () => {
    for (const s of [0, 0.3, 0.7, 1]) {
      expect(dotCoverage(0, s)).toBe(0);
      expect(dotCoverage(1, s)).toBe(1);
    }
  });

  it('screened area tracks the requested tone', () => {
    for (const tone of [0.2, 0.5, 0.8]) {
      const j = job(120, 120, [{ rgb: [0, 0, 0], tone }]);
      j.inks[0]!.opacity = 1;
      const cov = coverage(j, 0);
      // Dropout thins the film a little, so allow for it below the target.
      expect(mean(cov)).toBeGreaterThan(tone * 0.75);
      expect(mean(cov)).toBeLessThan(tone + 0.08);
    }
  });

  it('is deterministic for the same job', () => {
    const a = coverage(job(40, 40, [{ rgb: [0, 0, 0], tone: 0.4 }]), 0);
    const b = coverage(job(40, 40, [{ rgb: [0, 0, 0], tone: 0.4 }]), 0);
    expect(Array.from(a)).toEqual(Array.from(b));
  });
});

describe('overprint', () => {
  it('multiplies inks into secondaries: green over blue makes teal', () => {
    const j = job(8, 8, [
      { rgb: [0, 169, 92], tone: 1 },
      { rgb: [0, 120, 191], tone: 1 },
    ]);
    const covs = [new Float32Array(64).fill(1), new Float32Array(64).fill(1)];
    const px = overprint(j, covs);
    expect(px[0]).toBe(0);
    expect(px[1]).toBe(Math.round((169 / 255) * (120 / 255) * 255));
    expect(px[2]).toBe(Math.round((92 / 255) * (191 / 255) * 255));
    expect(px[3]).toBe(255);
  });

  it('leaves paper white where nothing prints', () => {
    const j = job(4, 4, [{ rgb: [241, 80, 96], tone: 0 }]);
    const px = overprint(j, [new Float32Array(16)]);
    expect(Array.from(px.slice(0, 4))).toEqual([255, 255, 255, 255]);
  });

  it('shifts each ink by its misregistration', () => {
    const j = job(10, 1, [{ rgb: [0, 0, 0], tone: 1 }]);
    j.inks[0]!.misreg = [1, 0];
    const cov = new Float32Array(10);
    cov[3] = 1;
    const px = overprint(j, [cov]);
    // One sheet unit at scale 2 moves the mark two pixels right.
    expect(px[5 * 4]).toBe(0);
    expect(px[3 * 4]).toBe(255);
  });
});
