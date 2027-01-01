import { defineConfig } from 'vitest/config';
// @ts-expect-error: a small tool without types
import { shelf } from './tools/shelf.mjs';

/** The GitHub repository's name, which is also the end of the game's web address. They must match. */
const REPOSITORY = 'phostora-ashes-of-reichtonia';

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? `/${REPOSITORY}/` : '/',
  // Pictures that were drawn once are kept in the browser until there is a new version
  define: { __BUILD__: JSON.stringify(command === 'build' ? Date.now().toString(36) : '') },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rolldownOptions: { input: { main: 'index.html', lanterns: 'lantern-preview/index.html' } } },
  plugins: [shelf()],
  server: { port: 5183, strictPort: true },
  preview: { port: 4183, strictPort: true },
  // A laptop on battery, or a small machine in the cloud, may need a while for the large maps
  test: { include: ['tests/*.test.ts'], testTimeout: 40000 },
}));
