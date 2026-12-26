import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { newGame } from './helpers'

/** Vence o chefe daqui de uma vez. */
const beat = (page: Page) =>
  page.evaluate(() => {
    const { boss } = window.__evolve.world()
    boss!.body.hp = 0
    boss!.body.alive = false
  })
const map = (page: Page) => page.evaluate(() => window.__evolve.world().map.id)

test('vencer o Bolhão abre a Poça; dá para ir, sair do jogo e voltar no mesmo lugar', async ({ page }) => {
  await newGame(page)
  await expect(page.getByRole('button', { name: 'Viajar' })).toBeHidden()
  await page.evaluate(() => Object.assign(window.__evolve.world().state, { level: 5, growth: 540 }))
  await beat(page)
  await expect(page.getByText(/A Poça se abriu/)).toBeVisible()
  // Um cisto aberto na Gota continua aberto depois de viajar.
  await page.evaluate(() => Object.assign(window.__evolve.world().cysts.find((c) => c.id === 'calma')!, { open: true, hits: 3 }))
  await page.getByRole('button', { name: 'Viajar' }).click()
  await expect(page.getByRole('button', { name: /Gota.*aqui/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Poça' }).click()
  await expect.poll(() => map(page)).toBe('poca')
  await expect(page.getByText(/Bem-vindo à Poça/)).toBeVisible()

  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.getByRole('button', { name: 'Salvar e sair' }).click()
  await page.reload()
  await page.getByRole('button', { name: /^Continuar.*Nível 6/ }).click()
  await expect.poll(() => map(page)).toBe('poca')

  await page.getByRole('button', { name: 'Viajar' }).click()
  await page.getByRole('button', { name: 'Gota' }).click()
  await expect.poll(() => map(page)).toBe('gota')
  expect(await page.evaluate(() => window.__evolve.world().cysts.find((c) => c.id === 'calma')!.open)).toBe(true)
  expect(await page.evaluate(() => window.__evolve.world().boss)).toBeNull()
})

test('vencer o Sugador mostra o fim da jornada, e dá para continuar jogando', async ({ page }) => {
  await newGame(page)
  await page.evaluate(() => Object.assign(window.__evolve.world().state, { level: 5, growth: 540 }))
  await beat(page)
  await page.getByRole('button', { name: 'Viajar' }).click()
  await page.getByRole('button', { name: 'Poça' }).click()
  await expect.poll(() => map(page)).toBe('poca')
  await page.evaluate(() => Object.assign(window.__evolve.world().state, { level: 10, growth: 1840 }))
  await beat(page)
  await expect(page.getByText(/Você venceu o Sugador/)).toBeVisible()
  // Sair antes da cena não a perde.
  await page.evaluate(() => void (window.__evolve.world().tick = 0))
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.getByRole('button', { name: 'Salvar e sair' }).click()
  await page.getByRole('button', { name: /^Continuar.*Nível 10/ }).click()
  await page.waitForFunction(() => window.__evolve.screen() === 'jogo')
  await page.evaluate(() => void (window.__evolve.world().tick += 180))
  await expect(page.getByRole('heading', { name: 'Você chegou ao fim da jornada' })).toBeVisible({ timeout: 15_000 })
  const [now, then] = [page.getByAltText('Sua criatura agora'), page.getByAltText('Sua criatura no começo')]
  expect((await now.boundingBox())!.width).toBeGreaterThan(15 * (await then.boundingBox())!.width)
  await page.getByRole('button', { name: 'Continuar explorando' }).click()
  expect(await page.evaluate(() => window.__evolve.screen())).toBe('jogo')
  expect(await page.evaluate(() => window.__evolve.world().state.items.some((i) => i.part === 'ferrao'))).toBe(true)
})

test('a antena aponta para a comida e o ninho', async ({ page }) => {
  await newGame(page)
  await page.evaluate(() => {
    const w = window.__evolve.world()
    w.spawning = false
    w.foods = [{ id: 9e5, kind: 'alga', pos: { x: w.player.pos.x + 30, y: 0 }, radius: 0.2 }]
    w.stats = { ...w.stats, points: true }
  })
  await expect(page.getByRole('img', { name: 'Direção da comida' })).toBeVisible()
  // O ninho está na tela: não precisa de seta.
  await expect(page.getByRole('img', { name: 'Direção do ninho' })).toBeHidden()
})
