import type { InkSpec } from '@engine/ink/inks';
import { SheetViewer } from '@engine/viewer/sheet-viewer';
import { loadTitle } from '@titles/registry';

export interface SheetPageConfig {
  id: string;
  inks: InkSpec[];
  bandInks: string[];
  sceneBands: number[];
  back: string;
}

declare global {
  interface Window {
    /** Read-only handle for measuring the running viewer (frame time, print time). */
    risoverse?: { readonly stats: SheetViewer['stats'] };
  }
}

/** Boots the mod-page viewer from the JSON config the page embeds. */
export async function startSheetPage(): Promise<void> {
  const el = document.getElementById('sheet-config');
  const canvas = document.getElementById('sheet');
  if (!el || !(canvas instanceof HTMLCanvasElement)) return;
  const config = JSON.parse(el.textContent ?? '{}') as SheetPageConfig;
  const mod = await loadTitle(config.id);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const viewer = new SheetViewer({
    canvas,
    palette: config.inks,
    scenes: mod.scenes.map((def, i) => ({ def, band: config.sceneBands[i] ?? 0 })),
    bandInks: config.bandInks,
    reducedMotion: reduced,
    onExit: () => window.location.assign(config.back),
  });
  viewer.start();
  window.risoverse = viewer;
  canvas.focus({ preventScroll: true });
}
