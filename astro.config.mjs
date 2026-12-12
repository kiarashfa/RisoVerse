// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import svelte from '@astrojs/svelte';
import tailwindcss from '@tailwindcss/vite';

/*
 * The site is published as a GitHub Pages project site, so every route lives under
 * BASE_PATH. CI fills SITE_URL and BASE_PATH from the Pages configuration; override
 * them to host elsewhere (for example at the root of a custom domain, BASE_PATH=/).
 */
const site = process.env.SITE_URL || 'https://kiarashfa.github.io';
const base = process.env.BASE_PATH || '/RisoVerse';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  output: 'static',
  integrations: [svelte(), mdx(), sitemap()],
  build: {
    // Keeps the deployed folder self-describing; Pages serves `_astro/` fine.
    assets: '_astro',
  },
  vite: {
    plugins: [tailwindcss()],
    worker: { format: 'es' },
  },
});
