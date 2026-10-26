import type { MovieModule } from '@engine/types';

interface MovieData {
  inks: { id: string }[];
  scenes: { id: string }[];
}

/**
 * Fails the build when a film's code and its content entry disagree: different inks,
 * or scenes missing, extra or out of order.
 */
export function validateMovie(id: string, data: MovieData, movie: MovieModule): void {
  const problems: string[] = [];
  if (movie.id !== id) problems.push(`module id "${movie.id}" does not match entry "${id}"`);
  const inks = data.inks.map((i) => i.id).join(',');
  if (inks !== movie.inks.join(','))
    problems.push(`inks differ: content [${inks}] vs code [${movie.inks.join(',')}]`);
  const want = data.scenes.map((s) => s.id);
  const have = movie.scenes.map((s) => s.id);
  if (want.join(',') !== have.join(',')) {
    const missing = want.filter((s) => !have.includes(s));
    const extra = have.filter((s) => !want.includes(s));
    problems.push(
      `scenes differ${missing.length ? `; missing in code: ${missing.join(', ')}` : ''}${extra.length ? `; not in content: ${extra.join(', ')}` : ''}${!missing.length && !extra.length ? '; order differs' : ''}`,
    );
  }
  if (problems.length) throw new Error(`Film "${id}" is inconsistent:\n  - ${problems.join('\n  - ')}`);
}
