import { runScreen, type ScreenCache, type ScreenJob, type ScreenOutput } from './screen';
import type { ScreenRequest, ScreenResponse } from './screen.worker';

interface Pending {
  resolve: (r: ScreenResponse) => void;
  reject: (e: unknown) => void;
}

/**
 * A small pool of screening workers. Screening is the expensive, pure part of printing a
 * tile, so it runs off the main thread; drawing the planes stays on the main thread
 * where Path2D is universally available. Falls back to inline work without workers.
 */
export class ScreenPool {
  private readonly workers: Worker[] = [];
  private readonly idle: Worker[] = [];
  private readonly queue: { req: ScreenRequest; p: Pending; transfer: Transferable[] }[] = [];
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;
  /** Total worker milliseconds spent screening, for performance reporting. */
  totalMs = 0;

  constructor(size = ScreenPool.defaultSize()) {
    if (typeof Worker === 'undefined') return;
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./screen.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<ScreenResponse>) => {
        const p = this.pending.get(e.data.id);
        this.pending.delete(e.data.id);
        this.totalMs += e.data.ms;
        this.release(w);
        p?.resolve(e.data);
      };
      w.onerror = (e) => {
        this.release(w);
        console.error('Screen worker failed', e);
      };
      this.workers.push(w);
      this.idle.push(w);
    }
  }

  static defaultSize(): number {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    return Math.max(1, Math.min(4, cores - 1));
  }

  /** Screens a batch of jobs that share geometry (typically the boil variants of a tile). */
  async screen(jobs: ScreenJob[], mode: 'merged' | 'layers' = 'merged'): Promise<ScreenOutput[]> {
    if (!this.workers.length) {
      const caches = new Map<string, ScreenCache>();
      return jobs.map((j) => runScreen(j, mode, caches));
    }
    const req: ScreenRequest = { id: this.nextId++, jobs, mode };
    const transfer: Transferable[] = [];
    for (const j of jobs) for (const b of [...j.tone, ...j.line]) transfer.push(b.buffer);
    const res = await new Promise<ScreenResponse>((resolve, reject) => {
      this.queue.push({ req, p: { resolve, reject }, transfer });
      this.pump();
    });
    return res.outputs;
  }

  private release(w: Worker): void {
    this.idle.push(w);
    this.pump();
  }

  private pump(): void {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!;
      const item = this.queue.shift()!;
      this.pending.set(item.req.id, item.p);
      w.postMessage(item.req, item.transfer);
    }
  }

  get busy(): boolean {
    return this.queue.length > 0 || this.pending.size > 0;
  }

  dispose(): void {
    for (const w of this.workers) w.terminate();
    for (const p of this.pending.values()) p.reject(new Error('Screen pool disposed'));
    this.pending.clear();
    this.queue.length = 0;
  }
}
