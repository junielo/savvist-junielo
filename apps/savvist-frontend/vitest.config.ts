import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    setupFiles: ['./apps/savvist-frontend/src/test-setup.ts'],
    environment: 'jsdom',
  },
});
