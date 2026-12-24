import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

import { flashShell } from './scripts/flash-shell.mjs';
import { ruffle } from './scripts/ruffle.mjs';
import { settings } from './scripts/settings.mjs';
import { sourceMaps } from './scripts/source-maps.mjs';
import { version } from './scripts/version.mjs';

export default defineConfig({
  site: 'https://games.wintery.io',
  // Ruffle, the Flash games' player, served from the site (scripts/ruffle.mjs), and the shell each game is
  // played in (scripts/flash-shell.mjs). The source maps taken out of it (scripts/source-maps.mjs). Last, the version of it all (scripts/version.mjs).
  integrations: [react(), ruffle(), flashShell(), sourceMaps(), version()],
  devToolbar: { enabled: false },
  // Phones on the home network open the dev server by the machine's name: http://pi:4399 or http://winter-pc:4399.
  server: { port: 4399, allowedHosts: ['pi', 'winter-pc'] },
  vite: {
    // The settings files: checked against their schemas, and written by the dev server's panel (see scripts/settings.mjs).
    plugins: [tailwindcss(), settings()],
    // Online rooms run in `wrangler dev` on 8787 while the pages come from here.
    server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
    // Bundled up front with React: one found later is bundled on its own with a second React, and
    // the page it is on goes blank ("Invalid hook call") until the dev server starts again.
    optimizeDeps: {
      include: [
        'accordion', 'alert-dialog', 'button', 'checkbox', 'command', 'date-input', 'dialog', 'field', 'input',
        'menu', 'popover', 'segmented-control', 'select', 'slider', 'switch', 'time-input', 'toast', 'toolbar',
      ].map((part) => `@ui-sdk/react/${part}`),
    },
  },
});
