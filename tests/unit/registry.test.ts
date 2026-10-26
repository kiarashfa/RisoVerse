import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadMovie, movieIds } from '@movies/registry';
import { validateMovie } from '@lib/validate';

/** Reads the scene and ink ids from a film's MDX frontmatter without a YAML parser. */
function contentIds(id: string) {
  const src = readFileSync(new URL(`../../src/content/movies/${id}.mdx`, import.meta.url), 'utf8');
  const front = src.split('---')[1] ?? '';
  const scenes = [...front.matchAll(/^ {2}- id: ([a-z0-9-]+)$/gm)].map((m) => ({ id: m[1]! }));
  const inks = [...front.matchAll(/^ {2}- \{ id: ([a-z-]+),/gm)].map((m) => ({ id: m[1]! }));
  return { scenes, inks };
}

describe('film registry', () => {
  const contentFiles = readdirSync(new URL('../../src/content/movies/', import.meta.url)).map((f) =>
    f.replace(/\.mdx$/, ''),
  );

  it('has a module for every content entry and vice versa', () => {
    expect([...movieIds()].sort()).toEqual([...contentFiles].sort());
  });

  for (const id of contentFiles) {
    it(`${id}: code and content agree`, async () => {
      const movie = await loadMovie(id);
      expect(() => validateMovie(id, contentIds(id), movie)).not.toThrow();
      expect(new Set(movie.scenes.map((s) => s.seed)).size).toBe(movie.scenes.length);
    });
  }

  it('rejects a film whose scenes are out of order', async () => {
    const movie = await loadMovie(contentFiles[0]!);
    const data = contentIds(contentFiles[0]!);
    const swapped = { ...data, scenes: [data.scenes[1]!, data.scenes[0]!, ...data.scenes.slice(2)] };
    expect(() => validateMovie(contentFiles[0]!, swapped, movie)).toThrow(/order/);
  });
});
