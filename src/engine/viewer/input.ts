/**
 * Pointer, wheel and keyboard handling for a pan/zoom canvas. Translates raw events
 * into camera intents; knows nothing about scenes.
 */
export interface InputHandlers {
  pan(dx: number, dy: number): void;
  release(vx: number, vy: number): void;
  zoom(factor: number, x: number, y: number): void;
  doubleTap(x: number, y: number): void;
  key(e: KeyboardEvent): void;
  /** Any deliberate interaction: pauses the tour. */
  touched(): void;
}

export function attachInput(el: HTMLElement, h: InputHandlers): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  let last = { x: 0, y: 0, t: 0 };
  let vel = { x: 0, y: 0 };
  let pinch: { d: number } | null = null;
  let lastTap = { t: 0, x: 0, y: 0 };

  const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e: PointerEvent) => {
    el.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.set(e.pointerId, p);
    last = { ...p, t: e.timeStamp };
    vel = { x: 0, y: 0 };
    h.touched();
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
    }
    if (e.pointerType === 'touch' && pointers.size === 1) {
      if (e.timeStamp - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24)
        h.doubleTap(p.x, p.y);
      lastTap = { t: e.timeStamp, ...p };
    }
  };

  const move = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    const p = local(e);
    if (pointers.size >= 2 && pinch) {
      pointers.set(e.pointerId, p);
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0 && pinch.d > 0) h.zoom(d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch.d = d;
      return;
    }
    const prev = pointers.get(e.pointerId)!;
    pointers.set(e.pointerId, p);
    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    h.pan(dx, dy);
    const dt = Math.max(1, e.timeStamp - last.t);
    vel = { x: 0.7 * vel.x + 0.3 * (dx / dt), y: 0.7 * vel.y + 0.3 * (dy / dt) };
    last = { ...p, t: e.timeStamp };
  };

  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0 && e.timeStamp - last.t < 80) h.release(vel.x, vel.y);
  };

  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    h.touched();
    const p = local(e);
    // Trackpad pinches arrive as ctrl+wheel with small deltas; lines need scaling up.
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const k = e.ctrlKey ? 0.01 : 0.0015;
    h.zoom(Math.exp(-e.deltaY * unit * k), p.x, p.y);
  };

  const dbl = (e: MouseEvent) => {
    h.touched();
    const p = local(e);
    h.doubleTap(p.x, p.y);
  };

  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
    h.key(e);
  };

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('dblclick', dbl);
  window.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('dblclick', dbl);
    window.removeEventListener('keydown', key);
  };
}
