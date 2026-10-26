import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/**
 * A pull line is either a very short, accurately remembered line of dialogue with its
 * speaker, or an original one-sentence description. Quotes are capped at ten words.
 */
const pull = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('quote'),
    text: z.string().refine((s) => words(s) <= 10, { message: 'Quoted dialogue must be ten words or fewer' }),
    by: z.string().min(1),
  }),
  z.object({
    kind: z.literal('description'),
    text: z.string().min(1),
  }),
]);

const ink = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  name: z.string(),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** Screen angle in degrees. */
  angle: z.number().min(0).max(90),
});

const movies = defineCollection({
  loader: glob({ base: './src/content/movies', pattern: '*.mdx' }),
  schema: z
    .object({
      title: z.string(),
      /** Page heading, e.g. "The Matrix, scene by scene". */
      heading: z.string(),
      years: z.string(),
      description: z.string().max(200),
      /** Position on the catalogue sheet. */
      order: z.number().int(),
      /** Inks in print order; the last is the key ink that carries the linework. */
      inks: z.array(ink).min(2).max(4),
      /** One band per film in a series, in order, each with its dominant ink. */
      bands: z.array(z.object({ title: z.string(), year: z.number().int(), ink: z.string() })).min(1),
      scenes: z
        .array(
          z.object({
            id: z.string().regex(/^[a-z0-9-]+$/),
            title: z.string(),
            band: z.number().int().min(0),
            /** The chapter card's accent ink. */
            ink: z.string(),
            pull,
          }),
        )
        .min(1),
    })
    .superRefine((m, ctx) => {
      const inkIds = new Set(m.inks.map((i) => i.id));
      m.bands.forEach((b, i) => {
        if (!inkIds.has(b.ink))
          ctx.addIssue({ code: 'custom', path: ['bands', i, 'ink'], message: `Unknown ink "${b.ink}"` });
      });
      const seen = new Set<string>();
      m.scenes.forEach((s, i) => {
        if (seen.has(s.id))
          ctx.addIssue({
            code: 'custom',
            path: ['scenes', i, 'id'],
            message: `Duplicate scene id "${s.id}"`,
          });
        seen.add(s.id);
        if (!inkIds.has(s.ink))
          ctx.addIssue({ code: 'custom', path: ['scenes', i, 'ink'], message: `Unknown ink "${s.ink}"` });
        if (s.band >= m.bands.length)
          ctx.addIssue({ code: 'custom', path: ['scenes', i, 'band'], message: `No band ${s.band}` });
      });
    }),
});

export const collections = { movies };
