import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/orbita-titan/**/*.test.ts'],
    environment: 'node',
  },
});
