import { expect, test } from '@playwright/test'
import { newGame } from './helpers'

test('levar dano baixa a vida na tela; vencer o Bolhão sobe ao nível 6 e fica salvo', async ({ page }) => {
  await newGame(page)
  const life = page.getByRole('meter', { name: 'Vida' })
  await expect(life).toHaveAttribute('aria-valuenow', '100')
  await page.evaluate(() => {
    const w = window.__evolve.world()
    Object.assign(w.state, { level: 5, growth: 600, dnaEarned: 200 })
    w.player.hp = 40
    // Sem se recuperar enquanto o teste olha.
    w.player.hurtAt = w.tick + 1e6
  })
  await expect(page.getByText('Nível 5 (máx.)')).toBeVisible()
  await expect(life).toHaveAttribute('aria-valuenow', /^4\d$/)
  await expect(page.getByLabel('Direção do chefe')).toBeVisible()
  await page.evaluate(() => {
    const { boss } = window.__evolve.world()
    boss!.body.hp = 0
    boss!.body.alive = false
  })
  await expect(page.getByText('Nível 6')).toBeVisible()
  await expect(page.getByLabel('Direção do chefe')).toBeHidden()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.getByRole('button', { name: 'Salvar e sair' }).click()
  await page.getByRole('button', { name: /^Continuar.*Nível 6/ }).click()
  expect(await page.evaluate(() => window.__evolve.world().boss)).toBeNull()
  expect(await page.evaluate(() => window.__evolve.world().state.items.filter((i) => i.part === 'cilios').length)).toBe(1)
})
