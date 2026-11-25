import { describe, expect, it } from 'vitest';
import { LEAN_BACK, STAND, WALK } from '@engine/figure/poses';
import { ADULT, lerpPose, mirrorPose, pose, sampleClip, solve, sub } from '@engine/figure/skeleton';
import { rectsIntersect } from '@engine/geom';
import { layoutSheet } from '@engine/sheet/layout';

const len = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(...sub(a as never, b as never));

describe('skeleton', () => {
  it('keeps bone lengths in every pose', () => {
    for (const p of [STAND, LEAN_BACK, sampleClip(WALK, 0.3)]) {
      const { J } = solve(p);
      expect(len(J.lHip, J.lKn)).toBeCloseTo(ADULT.thigh);
      expect(len(J.rKn, J.rAn)).toBeCloseTo(ADULT.shin);
      expect(len(J.lSh, J.lEl)).toBeCloseTo(ADULT.upperArm);
      expect(len(J.rEl, J.rWr)).toBeCloseTo(ADULT.foreArm);
    }
  });

  it('stands on the ground at about adult height', () => {
    const { J } = solve(STAND);
    const minFoot = Math.min(J.lToe[2], J.rToe[2], J.lHeel[2], J.rHeel[2]);
    expect(minFoot).toBeCloseTo(0);
    expect(J.head[2] + ADULT.headR).toBeGreaterThan(1.7);
    expect(J.head[2] + ADULT.headR).toBeLessThan(1.9);
  });

  it('the lean-back drops the torso toward horizontal', () => {
    const { J } = solve(LEAN_BACK);
    const dz = J.neck[2] - J.pelvis[2];
    const dxy = Math.hypot(J.neck[0] - J.pelvis[0], J.neck[1] - J.pelvis[1]);
    expect(dxy).toBeGreaterThan(dz);
  });

  it('interpolates poses at the endpoints and mirrors symmetrically', () => {
    const start = lerpPose(STAND, LEAN_BACK, 0);
    const end = lerpPose(STAND, LEAN_BACK, 1);
    for (const k of Object.keys(STAND) as (keyof typeof STAND)[]) {
      expect(start[k]).toBeCloseTo(STAND[k]);
      expect(end[k]).toBeCloseTo(LEAN_BACK[k]);
    }
    const p = pose({ lSwing: 0.5, rSwing: -0.2, yaw: 0.3 });
    const m = mirrorPose(p);
    expect(m.rSwing).toBe(0.5);
    expect(m.lSwing).toBe(-0.2);
    expect(m.yaw).toBe(-0.3);
  });

  it('clips hit their keys and loop smoothly', () => {
    expect(sampleClip(WALK, 0)).toEqual(WALK.keys[0]!.pose);
    expect(sampleClip(WALK, 0.5)).toEqual(WALK.keys[2]!.pose);
    const a = sampleClip(WALK, 0.999);
    const b = sampleClip(WALK, 0);
    expect(Math.abs(a.lHip - b.lHip)).toBeLessThan(0.01);
  });
});

describe('sheet layout', () => {
  const items = Array.from({ length: 19 }, (_, i) => ({
    id: `s${i}`,
    band: i < 11 ? 0 : i < 15 ? 1 : 2,
    w: 500 + (i % 3) * 20,
    h: 400 + (i % 4) * 15,
  }));
  const layout = layoutSheet(items, { columns: 4 });

  it('places every scene once, in order, without overlaps', () => {
    expect(layout.items.map((i) => i.id)).toEqual(items.map((i) => i.id));
    for (let i = 0; i < layout.items.length; i++)
      for (let j = i + 1; j < layout.items.length; j++)
        expect(rectsIntersect(layout.items[i]!.rect, layout.items[j]!.rect)).toBe(false);
  });

  it('stacks bands top to bottom inside the margins', () => {
    expect(layout.bands.map((b) => b.band)).toEqual([0, 1, 2]);
    for (let b = 1; b < layout.bands.length; b++)
      expect(layout.bands[b]!.rect.y).toBeGreaterThan(
        layout.bands[b - 1]!.rect.y + layout.bands[b - 1]!.rect.h,
      );
    for (const it of layout.items) {
      expect(it.rect.x).toBeGreaterThanOrEqual(layout.block.x);
      expect(it.rect.x + it.rect.w).toBeLessThanOrEqual(layout.block.x + layout.block.w + 1e-6);
    }
  });

  it('is deterministic', () => {
    expect(layoutSheet(items, { columns: 4 })).toEqual(layout);
  });
});
