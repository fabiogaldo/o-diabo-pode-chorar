import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
  test: {
    include: ['src/core/__tests__/**/*.test.ts'],
    environment: 'node',
  },
});
