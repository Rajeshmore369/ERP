import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.spec.ts', '**/*.test.ts'],
    pool: 'threads',
    maxWorkers: 4,
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
});
