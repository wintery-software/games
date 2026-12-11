import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://games.wintery.io',
  integrations: [react()],
  devToolbar: { enabled: false },
  // Phones on the home network open the dev server as http://pi:4400.
  server: { allowedHosts: ['pi'] },
  vite: {
    plugins: [tailwindcss()],
    // Online rooms run in `wrangler dev` on 8787 while the pages come from here.
    server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
  },
});
