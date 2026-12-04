import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_VERSION__: '"test"', __DEV__: 'true' },
  test: {
    include: ['test/**/*.test.js'],
    environment: 'node',
    coverage: { include: ['src/core/**', 'src/services/**', 'src/platform/**', 'src/ui/**'], reporter: ['text'] },
  },
});
