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
    text: z
      .string()
      .refine((s) => words(s) <= 10, { message: 'Quoted dialogue must be ten words or fewer' }),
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

/**
 * Every title is told in a bounded number of rooms, its important scenes, with no
 * seasons or other splits. Six is the fewest that still reads as a sheet rather than a
 * single picture; twenty-four is about where one sheet stops being explorable on a phone.
 */
const MIN_ROOMS = 6;
const MAX_ROOMS = 24;

const titles = defineCollection({
  loader: glob({ base: './src/content/titles', pattern: '*.mdx' }),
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
      /**
       * Optional rows on the sheet, in order, each with its dominant ink: one per film
       * of a trilogy, say. Without bands a title prints as a single band named after it.
       */
      bands: z
        .array(z.object({ title: z.string(), year: z.number().int().optional(), ink: z.string() }))
        .min(1)
        .optional(),
      /** The title's rooms, in story order. */
      scenes: z
        .array(
          z.object({
            id: z.string().regex(/^[a-z0-9-]+$/),
            title: z.string(),
            band: z.number().int().min(0).default(0),
            /** The chapter card's accent ink. */
            ink: z.string(),
            pull,
          }),
        )
        .min(MIN_ROOMS)
        .max(MAX_ROOMS),
    })
    .transform((m) => ({ ...m, bands: m.bands ?? [{ title: m.title, ink: m.inks[0]!.id }] }))
    .superRefine((m, ctx) => {
      const inkIds = new Set(m.inks.map((i) => i.id));
      m.bands.forEach((b, i) => {
        if (!inkIds.has(b.ink))
          ctx.addIssue({
            code: 'custom',
            path: ['bands', i, 'ink'],
            message: `Unknown ink "${b.ink}"`,
          });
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
          ctx.addIssue({
            code: 'custom',
            path: ['scenes', i, 'ink'],
            message: `Unknown ink "${s.ink}"`,
          });
        if (s.band >= m.bands.length)
          ctx.addIssue({
            code: 'custom',
            path: ['scenes', i, 'band'],
            message: `No band ${s.band}`,
          });
      });
    }),
});

export const collections = { titles };
