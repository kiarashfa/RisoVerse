/**
 * Screening worker. A batch holds the boil variants of one tile, which share position-only
 * screen data; the cache lives for the batch and is dropped afterwards to bound memory.
 */
import { runScreen, type ScreenCache, type ScreenJob, type ScreenOutput } from './screen';

export interface ScreenRequest {
  id: number;
  jobs: ScreenJob[];
  mode: 'merged' | 'layers';
}

export interface ScreenResponse {
  id: number;
  outputs: ScreenOutput[];
  ms: number;
}

/** The worker global, typed narrowly so this file compiles alongside the DOM library. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ScreenRequest>) => void) | null;
  postMessage(message: ScreenResponse, transfer: Transferable[]): void;
};

scope.onmessage = (e: MessageEvent<ScreenRequest>) => {
  const { id, jobs, mode } = e.data;
  const t0 = performance.now();
  const caches = new Map<string, ScreenCache>();
  const outputs = jobs.map((job) => runScreen(job, mode, caches));
  const transfer: Transferable[] = [];
  for (const o of outputs) {
    if (o.kind === 'merged') transfer.push(o.pixels.buffer);
    else for (const l of o.layers) transfer.push(l.buffer);
  }
  const res: ScreenResponse = { id, outputs, ms: performance.now() - t0 };
  scope.postMessage(res, transfer);
};
