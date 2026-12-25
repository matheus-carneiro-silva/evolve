import { expect, test } from '@playwright/test'
import { newGame, swimRight } from './helpers'

test('girar o celular no meio do jogo mantém imagem e controles', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await newGame(page)
  await page.setViewportSize({ width: 780, height: 390 })
  await page.waitForTimeout(300)
  const canvas = page.locator('canvas')
  expect(await canvas.boundingBox()).toMatchObject({ x: 0, y: 0, width: 780, height: 390 })
  const drawn = await canvas.evaluate((c: HTMLCanvasElement) => c.width / c.height)
  expect(drawn).toBeCloseTo(2, 1)
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeInViewport({ ratio: 1 })

  const moved = await swimRight(page)
  expect(Math.abs(moved.y)).toBeLessThan(moved.x)
})
