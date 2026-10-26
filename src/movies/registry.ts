import type { MovieModule } from '@engine/types';

/**
 * Every film folder under `src/movies/<id>/index.ts` registers itself. Loaders are lazy so
 * each page only ships the film it shows.
 */
const modules = import.meta.glob<{ default: MovieModule }>('./*/index.ts');

const loaders = new Map<string, () => Promise<MovieModule>>(
  Object.entries(modules).map(([path, load]) => [path.split('/')[1]!, async () => (await load()).default]),
);

export const movieIds = (): string[] => [...loaders.keys()];

export async function loadMovie(id: string): Promise<MovieModule> {
  const load = loaders.get(id);
  if (!load) throw new Error(`No film module for "${id}". Expected src/movies/${id}/index.ts`);
  return load();
}
