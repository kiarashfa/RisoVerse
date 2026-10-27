import { describe, expect, it } from 'vitest';
import { Camera } from '@engine/camera/camera';
import { Tour } from '@engine/tour/tour';

describe('camera', () => {
  const cam = () => {
    const c = new Camera();
    c.setViewport(800, 600);
    c.view = { x: 0, y: 0, zoom: 1 };
    return c;
  };

  it('zooming keeps the point under the cursor fixed', () => {
    const c = cam();
    const before = c.toSheet(200, 150);
    c.zoomAt(2.5, 200, 150);
    const after = c.toSheet(200, 150);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
    expect(c.view.zoom).toBeCloseTo(2.5);
  });

  it('screen and sheet coordinates round-trip', () => {
    const c = cam();
    c.view = { x: 120, y: -40, zoom: 0.7 };
    const [sx, sy] = c.toScreen(300, 200);
    const [wx, wy] = c.toSheet(sx, sy);
    expect(wx).toBeCloseTo(300);
    expect(wy).toBeCloseTo(200);
  });

  it('fits a rect inside the viewport', () => {
    const c = cam();
    const v = c.fitView({ x: 0, y: 0, w: 1600, h: 600 }, 0);
    expect(v.zoom).toBeCloseTo(0.5);
    expect(v.x).toBe(800);
  });

  it('a flight lands exactly on its target', () => {
    const c = cam();
    c.flyTo({ x: 500, y: 300, zoom: 2 }, 0, 1000);
    for (let t = 0; t <= 1000; t += 16) c.update(t, 16);
    c.update(1001, 1);
    expect(c.view).toEqual({ x: 500, y: 300, zoom: 2 });
    expect(c.flying).toBe(false);
  });

  it('inertia decays to rest', () => {
    const c = cam();
    c.fling(1, 0);
    let t = 0;
    while (c.update(t, 16) && t < 10000) t += 16;
    expect(t).toBeLessThan(5000);
    expect(c.view.x).toBeLessThan(0);
  });
});

describe('tour', () => {
  it('waits for the intro, then flies to the first scene', () => {
    const tour = new Tour({ count: 3, introMs: 1000, hold: () => 500 }, 0);
    expect(tour.update(500)).toEqual({ type: 'none' });
    expect(tour.update(1000)).toEqual({ type: 'fly', index: 0 });
    expect(tour.phase).toBe('flying');
  });

  it('holds after arriving, then moves on and wraps', () => {
    const tour = new Tour({ count: 2, introMs: 0, hold: () => 500 }, 0);
    tour.update(0);
    tour.arrived(100);
    expect(tour.update(400)).toEqual({ type: 'none' });
    expect(tour.update(600)).toEqual({ type: 'fly', index: 1 });
    tour.arrived(700);
    expect(tour.update(1200)).toEqual({ type: 'fly', index: 0 });
  });

  it('stays paused after input until play, and steps keep the mode', () => {
    const tour = new Tour({ count: 5, introMs: 0, hold: () => 500 }, 0);
    tour.update(0);
    tour.interrupt(100, 3);
    expect(tour.phase).toBe('paused');
    expect(tour.update(1e6)).toEqual({ type: 'none' });
    expect(tour.go(3, 1, 200)).toEqual({ type: 'fly', index: 4 });
    tour.arrived(300);
    expect(tour.phase).toBe('paused');
    expect(tour.go(0, -1, 400)).toEqual({ type: 'fly', index: 4 });
    expect(tour.play(500)).toEqual({ type: 'fly', index: 0 });
    tour.arrived(600);
    expect(tour.phase).toBe('holding');
    tour.pause(700);
    expect(tour.update(1e6)).toEqual({ type: 'none' });
  });

  it('asks the hold for each scene', () => {
    const tour = new Tour({ count: 2, introMs: 0, hold: (i) => (i === 0 ? 100 : 900) }, 0);
    tour.update(0);
    tour.arrived(0);
    expect(tour.update(100)).toEqual({ type: 'fly', index: 1 });
    tour.arrived(100);
    expect(tour.update(800)).toEqual({ type: 'none' });
    expect(tour.update(1000)).toEqual({ type: 'fly', index: 0 });
  });

  it('never starts with reduced motion', () => {
    const tour = new Tour({ count: 5, enabled: false }, 0);
    expect(tour.update(1e6)).toEqual({ type: 'none' });
    expect(tour.phase).toBe('off');
  });
});
