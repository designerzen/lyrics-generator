import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The composer ships TypeScript source, so Vite must transform it rather than Node loading it directly.
    server: { deps: { inline: ['audiobus-input-composer'] } },
  },
});
