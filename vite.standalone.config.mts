import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  build: {
    lib: {
      entry: path.resolve(import.meta.dirname, 'src/standalone.tsx'),
      name: 'QianTiStandalone',
      formats: ['iife'],
      fileName: () => 'app.js'
    },
    cssCodeSplit: false,
    outDir: 'dist-standalone/assets',
    emptyOutDir: true
  }
});
