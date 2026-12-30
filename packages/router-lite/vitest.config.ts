import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    // Test against the fare-engine source, not its build output.
    alias: { '@biyaheko/fare-engine': path.resolve(__dirname, '../fare-engine/src/index.ts') },
  },
});
