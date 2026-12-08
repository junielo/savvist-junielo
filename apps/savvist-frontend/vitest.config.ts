const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    globals: true,
    setupFiles: ['./apps/savvist-frontend/src/test-setup.ts'],
    environment: 'jsdom',
  },
});
