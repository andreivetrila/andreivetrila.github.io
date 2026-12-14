import { defineConfig } from 'astro/config';

// User site (repo andreivetrila.github.io): served at the root, so keep base as '/'.
export default defineConfig({
  site: 'https://andreivetrila.github.io',
  base: '/',
  // keep author whitespace between inline elements
  compressHTML: false,
  // never inline bundled <script type=module> into HTML: the CSP (public/_headers) then only needs one hash
  vite: {
    build: {
      assetsInlineLimit: 0,
      // older iOS/Android browsers: makes esbuild emit -webkit- prefixes (e.g. -webkit-backdrop-filter for Safari < 18)
      cssTarget: ['chrome107', 'edge107', 'firefox104', 'safari15', 'ios15'],
    },
  },
});
