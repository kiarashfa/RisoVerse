import { defineSite } from './standards/site.ts';

// The build uses the Pages path from BASE_PATH (astro.config.mjs), /RisoVerse by default.
export default defineSite({
  name: 'RisoVerse',
  dir: 'dist',
  base: process.env['BASE_PATH'] || '/RisoVerse/',
});
