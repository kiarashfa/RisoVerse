import type { BrandConfig } from './brand.ts';

/**
 * Social card of RisoVerse: the one image used for link previews and for the GitHub social preview.
 * Edit the values below and run `npm run brand`; the layout itself is in brand.ts.
 * Paths are relative to the folder that holds `public/`.
 */
export default {
  name: 'RisoVerse',
  // The wordmark as HTML. The families are the ones listed in `fonts`; an accent letter is a coloured span.
  wordmark: `<span style="font-family:Grotesk;font-weight:700;letter-spacing:-.02em"><span style="color:#ea4c5a">Riso</span>Verse</span>`,
  wordmarkSize: 150,
  // One short creative line, specific to this project.
  line: 'Every scene, a tiny printed room.',
  background: '#1b1917',
  // Accent: rules, diamonds, first glow and most lights. Secondary: second glow and some lights.
  primary: '#ea4c5a',
  secondary: '#2a86a8',
  // The icon tile shown on the card.
  icon: 'public/icon-512.png',
  bodyFont: 'Grotesk',
  fonts: [
    { family: 'Grotesk', file: 'scripts/brand/fonts/space-grotesk-700-normal.woff', weight: 700 },
    { family: 'Grotesk', file: 'scripts/brand/fonts/space-grotesk-500-normal.woff', weight: 500 },
  ],
  output: 'public/og-image.jpg',
} satisfies BrandConfig;
