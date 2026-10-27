import type { InkSpec } from '@engine/ink/inks';
import { Catalogue, type CataloguePlate } from '@engine/viewer/catalogue';
import { loadTitle } from '@titles/registry';

export interface CatalogueConfig {
  /** Inks for the sheet's own registration marks and colour bar. */
  inks: InkSpec[];
  titles: { id: string; inks: InkSpec[] }[];
}

/** Boots the landing-page catalogue from the JSON config the page embeds. */
export async function startCataloguePage(): Promise<void> {
  const el = document.getElementById('catalogue-config');
  const canvas = document.getElementById('catalogue-canvas');
  const sheet = document.getElementById('catalogue');
  if (!el || !(canvas instanceof HTMLCanvasElement) || !sheet) return;
  const config = JSON.parse(el.textContent ?? '{}') as CatalogueConfig;
  const plates: CataloguePlate[] = [];
  for (const node of sheet.querySelectorAll<HTMLElement>('[data-plate]')) {
    const id = node.dataset.plate ?? '';
    const art = node.querySelector<HTMLElement>('[data-art]') ?? node;
    const swatches = node.querySelector<HTMLElement>('[data-swatches]');
    const title = config.titles.find((f) => f.id === id);
    const scene = title ? (await loadTitle(id)).plate : null;
    plates.push({ el: node, art, swatches, palette: title?.inks ?? null, scene });
  }
  const catalogue = new Catalogue({
    canvas,
    sheet,
    plates,
    palette: config.inks,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
  catalogue.start();
}
