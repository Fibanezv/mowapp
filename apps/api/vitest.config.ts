import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { env: { NODE_ENV: 'test' }, testTimeout: 15_000, hookTimeout: 20_000 },
});
