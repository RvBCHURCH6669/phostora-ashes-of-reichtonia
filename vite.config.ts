import { defineConfig } from 'vitest/config';

/** The GitHub repository's name, which is also the end of the game's web address. They must match. */
const REPOSITORY = 'phostora-ashes-of-reichtonia';

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? `/${REPOSITORY}/` : '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { port: 5183, strictPort: true },
  preview: { port: 4183, strictPort: true },
  test: { include: ['tests/*.test.ts'] },
}));
