import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
  test: { include: ['tests/unit/**/*.test.ts'] },
} as never);
