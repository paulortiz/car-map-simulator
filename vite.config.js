import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works from any folder, such as username.github.io/car-map-simulator/
  worker: { format: 'es' },
  build: {
    chunkSizeWarningLimit: 1500,
    // The map library is most of the download and rarely changes, so let browsers cache it on its own.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'maplibre', test: /node_modules/ }] } } },
  },
});
