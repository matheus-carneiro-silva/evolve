import type { Page } from '@playwright/test'
import type { World } from '../../src/core/types'

declare global {
  interface Window {
    __evolve: { world(): World; screen(): string }
  }
}

export const newGame = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Novo jogo' }).click()
  await page.getByRole('button', { name: /Espaço 1/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).waitFor()
}

export const player = (page: Page) => page.evaluate(() => ({ ...window.__evolve.world().player.pos }))
export const tick = (page: Page) => page.evaluate(() => window.__evolve.world().tick)

/** Segura o ponteiro num ponto da tela, em fração da largura e da altura. */
export async function hold(page: Page, fx: number, fy: number, ms: number) {
  const { width, height } = page.viewportSize()!
  await page.mouse.move(width * fx, height * fy)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
}

/** Põe carne na boca do jogador até o crescimento pedido, pelo caminho normal de comer. */
export async function growTo(page: Page, level: number) {
  await page.evaluate(() => {
    const w = window.__evolve.world()
    w.state.growth = 49
    for (let i = 0; i < 4; i++)
      w.foods.push({ id: 90000 + i, kind: 'carne', pos: { ...w.player.pos, x: w.player.pos.x + 0.5 }, radius: 0.5, source: null })
  })
  await page.waitForFunction((l) => window.__evolve.world().state.level >= l, level)
}
