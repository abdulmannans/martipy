import { defineConfig } from 'vite';

/* Absolute site address for the social share card (og:image must be a full URL).
   Set SITE_URL yourself, or on Vercel it comes from the production domain. */
const site = (process.env.SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')
).replace(/\/$/, '');

export default defineConfig({
  // static files (og.png) live in static/ rather than public/: a public/ folder makes
  // Laravel Valet serve that folder as the site root and martipy.test breaks
  publicDir: 'static',
  plugins: [{
    name: 'site-url',
    transformIndexHtml: { order: 'pre', handler: html => html.replaceAll('%SITE_URL%', site) },
  }],
  server: {
    port: 5173,
    // allow the page to be reached through Valet's martipy.test proxy
    allowedHosts: ['martipy.test'],
  },
});
