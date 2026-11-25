import type { TitleModule } from '@engine/types';

/**
 * Every title folder under `src/titles/<id>/index.ts` registers itself. Loaders are lazy so
 * each page only ships the title it shows.
 */
const modules = import.meta.glob<{ default: TitleModule }>('./*/index.ts');

const loaders = new Map<string, () => Promise<TitleModule>>(
  Object.entries(modules).map(([path, load]) => [
    path.split('/')[1]!,
    async () => (await load()).default,
  ]),
);

export const titleIds = (): string[] => [...loaders.keys()];

export async function loadTitle(id: string): Promise<TitleModule> {
  const load = loaders.get(id);
  if (!load) throw new Error(`No title module for "${id}". Expected src/titles/${id}/index.ts`);
  return load();
}
