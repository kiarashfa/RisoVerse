import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadTitle, titleIds } from '@titles/registry';
import { validateTitle } from '@lib/validate';

/** Reads the scene and ink ids from a title's MDX frontmatter without a YAML parser. */
function contentIds(id: string) {
  const src = readFileSync(new URL(`../../src/content/titles/${id}.mdx`, import.meta.url), 'utf8');
  const front = src.split('---')[1] ?? '';
  const scenes = [...front.matchAll(/^ {2}- id: ([a-z0-9-]+)$/gm)].map((m) => ({ id: m[1]! }));
  const inks = [...front.matchAll(/^ {2}- \{ id: ([a-z-]+),/gm)].map((m) => ({ id: m[1]! }));
  return { scenes, inks };
}

describe('title registry', () => {
  const contentFiles = readdirSync(new URL('../../src/content/titles/', import.meta.url)).map((f) =>
    f.replace(/\.mdx$/, ''),
  );

  it('has a module for every content entry and vice versa', () => {
    expect([...titleIds()].sort()).toEqual([...contentFiles].sort());
  });

  for (const id of contentFiles) {
    it(`${id}: code and content agree`, async () => {
      const mod = await loadTitle(id);
      expect(() => validateTitle(id, contentIds(id), mod)).not.toThrow();
      expect(new Set(mod.scenes.map((s) => s.seed)).size).toBe(mod.scenes.length);
    });
  }

  it('rejects a title whose scenes are out of order', async () => {
    const mod = await loadTitle(contentFiles[0]!);
    const data = contentIds(contentFiles[0]!);
    const swapped = {
      ...data,
      scenes: [data.scenes[1]!, data.scenes[0]!, ...data.scenes.slice(2)],
    };
    expect(() => validateTitle(contentFiles[0]!, swapped, mod)).toThrow(/order/);
  });
});
