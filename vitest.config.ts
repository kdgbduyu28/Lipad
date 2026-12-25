import { defineConfig } from 'vitest/config';

export default defineConfig({
  // e2e/ holds the Playwright browser tests (npm run test:e2e).
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
});
