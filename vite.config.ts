import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, 'src/llm-server-card.ts'),
      formats: ['es'],
      fileName: 'llm-server-card',
    },
    rollupOptions: {
      output: {
        entryFileNames: '[name].js',
      },
    },
    minify: 'terser',
    sourcemap: true,
    target: 'es2021',
  },
  server: {
    strictPort: true,
    port: 3000,
  },
});