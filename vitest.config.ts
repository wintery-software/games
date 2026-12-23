import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // '@/…' is src/, as in tsconfig.json.
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['test/**/*.test.ts'],
    // (Hours of a world go by in some, and the machine may be busy with others.)
    testTimeout: 30_000,
  },
})
