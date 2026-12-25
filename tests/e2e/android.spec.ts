import { expect, test } from '@playwright/test'
import { growTo } from './helpers'

/** Imita a ponte que o Capacitor injeta no app, com Preferences e o botão voltar. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const store = JSON.parse(sessionStorage.getItem('prefs') ?? '{}') as Record<string, string>
    const keep = () => sessionStorage.setItem('prefs', JSON.stringify(store))
    Object.assign(window, {
      minimized: 0,
      Capacitor: { isNativePlatform: () => true },
      __evolveNative: {
        storage: {
          get: async (k: string) => store[k] ?? null,
          set: async (k: string, v: string) => ((store[k] = v), keep()),
          remove: async (k: string) => (delete store[k], keep()),
        },
        onBack: (fn: () => void) => Object.assign(window, { pressBack: fn }),
        minimize: () => Object.assign(window, { minimized: 1 }),
      },
    })
  })
})

const back = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { pressBack(): void }).pressBack())

test('voltar: pausa o jogo, volta ao jogo, e no início sai do app', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Novo jogo' }).click()
  await back(page)
  await expect(page.getByRole('heading', { name: 'Evolve' })).toBeVisible()
  await back(page)
  expect(await page.evaluate(() => (window as unknown as { minimized: number }).minimized)).toBe(1)

  await page.getByRole('button', { name: 'Novo jogo' }).click()
  await page.getByRole('button', { name: /Espaço 1/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).waitFor()
  await back(page)
  await expect(page.getByRole('button', { name: 'Continuar nadando' })).toBeVisible()
  await back(page)
  await expect(page.getByRole('button', { name: 'Continuar nadando' })).toBeHidden()
})

test('no app, o progresso vai para o armazenamento do Android', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Novo jogo' }).click()
  await page.getByRole('button', { name: /Espaço 1/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).waitFor()
  await growTo(page, 2)
  await page.reload()
  await expect(page.getByRole('button', { name: /^Continuar.*Nível 2/ })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('evolve.save.1'))).toBeNull()
})
