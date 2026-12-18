import { defineConfig } from 'vite';

export default defineConfig({
  optimizeDeps: { exclude: ['audiobus-output-chimera'] },
  base: './',
  // The composer ships TypeScript source; Vite transforms it like our own files.
  ssr: { noExternal: ['audiobus-input-composer'] },
  build: { target: 'es2023' },
});
