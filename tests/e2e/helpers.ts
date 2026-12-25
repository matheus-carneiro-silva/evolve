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

/** Chama um par e pula a espera, até o editor abrir. */
export async function mate(page: Page) {
  await page.getByRole('button', { name: 'Acasalar' }).click()
  await page.waitForFunction(() => window.__evolve.world().mate)
  await page.evaluate(() => {
    const m = window.__evolve.world().mate
    if (m) Object.assign(m, { phase: 'danca', since: -9999 })
  })
  await page.getByRole('button', { name: 'Pronto' }).waitFor()
}

/** Segura o ponteiro à direita da tela até a criatura andar `far` para lá. Não depende da velocidade da máquina. */
export async function swimRight(page: Page, far = 1) {
  const { width, height } = page.viewportSize()!
  const from = await player(page)
  await page.mouse.move(width * 0.95, height * 0.5)
  await page.mouse.down()
  await page.waitForFunction((x) => window.__evolve.world().player.pos.x > x, from.x + far, { timeout: 20_000 })
  await page.mouse.up()
  const to = await player(page)
  return { x: to.x - from.x, y: to.y - from.y }
}

/** Põe comida na boca do jogador até o crescimento pedido, pelo caminho normal de comer. */
export async function growTo(page: Page, level: number) {
  await page.evaluate(() => {
    const w = window.__evolve.world()
    w.state.growth = 48
    for (let i = 0; i < 4; i++)
      w.foods.push({ id: 90000 + i, kind: 'alga', pos: { ...w.player.pos, x: w.player.pos.x + 0.5 }, radius: 0.5 })
  })
  await page.waitForFunction((l) => window.__evolve.world().state.level >= l, level)
}
