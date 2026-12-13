import { defineConfig } from 'vite';

// GitHub Pages serves this repo at https://<owner>.github.io/RPG/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/RPG/' : '/',
  optimizeDeps: {
    exclude: ['@babylonjs/havok'],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@babylonjs/inspector')) return 'inspector';
          if (id.includes('@babylonjs')) return 'babylon';
          if (id.includes('@supabase')) return 'supabase';
        },
      },
    },
  },
  server: { host: true, port: 5173 },
}));
