import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  // As simulações longas demoram mais quando a máquina está ocupada.
  test: { testTimeout: 30_000, include: ['tests/unit/**/*.test.ts', 'tests/sim/**/*.test.ts'] },
})
