import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// Neste ambiente o navegador já vem instalado; no GitHub, o Playwright baixa o dele.
const local = '/opt/pw-browsers/chromium'
const launchOptions = {
  ...(existsSync(local) ? { executablePath: local } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
}

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  // Sem placa de vídeo, como no GitHub, cada quadro pode levar quase um segundo.
  expect: { timeout: 20_000 },
  workers: 4,
  use: { baseURL: 'http://localhost:4199', trace: 'off', launchOptions },
  webServer: {
    command: 'npx vite build --mode test --outDir dist-test && npx vite preview --outDir dist-test --port 4199 --strictPort',
    url: 'http://localhost:4199',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'celular', use: { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } },
    { name: 'computador', use: { ...devices['Desktop Chrome'], viewport: { width: 1100, height: 700 } } },
  ],
})
