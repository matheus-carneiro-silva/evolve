import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Item, PlayerState } from '../../src/core/types'
import { mate, newGame } from './helpers'

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
})

const jaw: Item = { uid: 1, part: 'mandibula', tier: 'comum', bonuses: [], favorite: false, keep: false }
const fin: Item = { ...jaw, uid: 2, part: 'nadadeira' }

async function openTree(page: Page, more: Partial<PlayerState>, tab = 'Árvore') {
  await newGame(page)
  await page.evaluate((m) => void Object.assign(window.__evolve.world().state, m), more)
  await mate(page)
  await page.getByRole('tab', { name: tab, exact: true }).click()
}
const node = (page: Page, id: string) => page.locator(`.tree [data-id="${id}"]`)
const at = async (page: Page, id: string) => {
  const b = (await node(page, id).locator('path').boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
const pick = async (page: Page, id: string) => {
  const p = await at(page, id)
  await page.mouse.click(p.x, p.y)
}
const dna = async (page: Page) => Number((await page.locator('.ed-dna').textContent())!.replace(/\D/g, ''))
const owned = (page: Page) => page.locator('.tree .own[data-id]').evaluateAll((all) => all.map((e) => (e as SVGElement).dataset.id).sort())
const buy = (page: Page) => page.getByRole('button', { name: /^Comprar/ })

test('comprar um nó distante leva o caminho junto; sem DNA, não compra', async ({ page }) => {
  await openTree(page, { dnaEarned: 24 })
  await pick(page, 't-c2')
  await expect(page.getByText('Falta 1 de DNA.')).toBeVisible()
  await expect(buy(page)).toBeDisabled()
  await page.getByRole('button', { name: 'Pronto' }).click()
  await page.evaluate(() => {
    window.__evolve.world().state.dnaEarned = 26
    window.__evolve.world().mateReadyAt = 0
  })
  await mate(page)
  await page.getByRole('tab', { name: 'Árvore' }).click()
  await pick(page, 't-c2')
  await buy(page).click()
  expect(await owned(page)).toEqual(['t-c1', 't-c2'])
  expect(await dna(page)).toBe(1)
})

test('da peça apagada até o corpo, e continua depois de recarregar', async ({ page }) => {
  await openTree(page, { dnaEarned: 30, items: [jaw] }, 'Corpo')
  await page.locator('.ed-tray').getByRole('button', { name: /Mandíbula/ }).click()
  await page.waitForTimeout(500)
  await buy(page).click()
  await page.getByRole('button', { name: 'Ir para o corpo' }).click({ delay: 500 })
  await page.locator('.ed-tray').getByRole('button', { name: 'Mandíbula', exact: true }).click()
  await page.getByRole('button', { name: 'Pronto' }).click()
  await page.waitForFunction(() => localStorage.getItem('evolve.save.1')?.includes('m-c1'))
  await page.reload()
  await page.getByRole('button', { name: /^Continuar/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).waitFor()
  const state = await page.evaluate(() => window.__evolve.world().state)
  expect(state.tree).toEqual(['m-c1'])
  expect(state.body.parts.map((p) => p.part)).toContain('mandibula')
})

test('nó do meio não pode ser devolvido; o de uma peça em uso trava a saída e mostra a solução', async ({ page }) => {
  await openTree(page, { dnaEarned: 100, tree: ['t-c1', 't-c2'], items: [fin] }, 'Corpo')
  await page.getByRole('tab', { name: 'Nado' }).click()
  await page.locator('.ed-tray').getByRole('button', { name: 'Nadadeira', exact: true }).click()
  await page.getByRole('tab', { name: 'Árvore' }).click()
  await pick(page, 't-c1')
  await expect(page.getByText('Outra passiva depende desta. Devolva ela antes.')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Refazer tudo' }).click()
  expect(await owned(page)).toEqual([])
  await expect(page.getByRole('button', { name: 'Pronto' })).toBeDisabled()
  await page.getByRole('button', { name: /pede mais do que a sua árvore dá/ }).click()
  await page.waitForTimeout(500)
  await buy(page).click()
  await expect(page.getByRole('button', { name: 'Pronto' })).toBeEnabled()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  expect(await owned(page)).toEqual(['t-c1', 't-c2'])
})

test('dois dedos aproximam, e soltar um deles não escolhe nem compra', async ({ page }) => {
  await openTree(page, { dnaEarned: 100 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 })
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const p = await at(page, 't-c1')
  const a = { ...p, id: 0 }
  const b = { x: p.x - 80, y: p.y - 60, id: 1 }
  const wide = async () => (await node(page, 't-c1').locator('path').boundingBox())!.width
  const before = await wide()
  await touch('touchStart', [a])
  await touch('touchStart', [a, b])
  await touch('touchMove', [a, { ...b, x: b.x - 60, y: b.y - 40 }])
  await touch('touchEnd', [a])
  await touch('touchEnd', [])
  expect(await wide()).toBeGreaterThan(before * 1.2)
  await expect(page.locator('.tree .on')).toHaveCount(0)
  expect(await owned(page)).toEqual([])
})

test('só pelo teclado, do centro até Olhar aguçado', async ({ page }) => {
  await openTree(page, { dnaEarned: 400 })
  await node(page, 'n-c1').focus()
  for (const id of ['n-c1', 'n-c2', 'n-a1', 'n-a2', 'n-a3', 'n-A']) {
    // Anda pelas setas até o próximo nó, vindo do anterior.
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight']) {
      if (await node(page, id).evaluate((e) => e === document.activeElement)) break
      const from = await page.evaluate(() => (document.activeElement as SVGElement).dataset.id!)
      await page.keyboard.press(key)
      if (!(await node(page, id).evaluate((e) => e === document.activeElement))) await node(page, from).focus()
    }
    await page.keyboard.press('Enter')
    await page.waitForTimeout(460)
    await page.keyboard.press('Enter')
  }
  expect(await owned(page)).toEqual(['n-A', 'n-a1', 'n-a2', 'n-a3', 'n-c1', 'n-c2'])
})

test('girar com o cartão aberto mantém o nó escolhido à vista', async ({ page }) => {
  await openTree(page, { dnaEarned: 100 })
  await pick(page, 't-c2')
  for (const size of [{ width: 780, height: 390 }, { width: 360, height: 640 }, { width: 390, height: 780 }]) {
    await page.setViewportSize(size)
    await expect(async () => {
      const area = (await page.locator('.tree-area').boundingBox())!
      const p = await at(page, 't-c2')
      expect(p.x).toBeGreaterThan(area.x)
      expect(p.x).toBeLessThan(area.x + area.width)
      expect(p.y).toBeGreaterThan(area.y)
      expect(p.y).toBeLessThan(area.y + area.height)
    }).toPass({ timeout: 5000 })
    await expect(buy(page)).toBeInViewport()
  }
})

test('toque duplo em Comprar não compra e devolve', async ({ page }) => {
  await openTree(page, { dnaEarned: 100 })
  await pick(page, 'm-c1')
  await buy(page).dblclick()
  expect(await owned(page)).toEqual(['m-c1'])
  expect(await dna(page)).toBe(89)
})

test('toque duplo na peça apagada só abre a árvore, sem comprar', async ({ page }) => {
  await openTree(page, { dnaEarned: 100, items: [jaw] }, 'Corpo')
  await page.locator('.ed-tray').getByRole('button', { name: /Mandíbula/ }).click()
  await buy(page).evaluate((el: HTMLElement) => el.click())
  expect(await owned(page)).toEqual([])
  await page.waitForTimeout(500)
  await buy(page).click()
  expect(await owned(page)).toEqual(['m-c1'])
})

test('segurar Enter num nó compra no máximo uma vez, e o cartão é anunciado', async ({ page }) => {
  await openTree(page, { dnaEarned: 100 })
  await expect(page.locator('.tree-card')).toHaveAttribute('role', 'status')
  await node(page, 'm-c1').focus()
  for (let i = 0; i < 24; i++) {
    await page.keyboard.down('Enter')
    await page.waitForTimeout(60)
  }
  await page.keyboard.up('Enter')
  expect(await owned(page)).toEqual([])
})
