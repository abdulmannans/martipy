import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    // allow the page to be reached through Valet's martipy.test proxy
    allowedHosts: ['martipy.test'],
  },
});
