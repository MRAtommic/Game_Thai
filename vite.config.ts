import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules[\\/]three[\\/]examples[\\/]jsm/.test(id)) {
            return 'three-addons';
          }
          if (/node_modules[\\/]three/.test(id)) {
            return 'three-vendor';
          }
          if (id.includes('/src/art/') || id.includes('\\src\\art\\')) {
            return 'shared-art';
          }
          if (id.includes('/src/audio/') || id.includes('\\src\\audio\\')) {
            return 'shared-audio';
          }
          if (id.includes('/src/ui/') || id.includes('\\src\\ui\\')) {
            return 'shared-ui';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    hmr: false,
    watch: {
      ignored: ['**/dist/**'],
    },
  },
});
