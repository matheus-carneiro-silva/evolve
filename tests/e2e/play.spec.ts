import { expect, test } from '@playwright/test'
import { growTo, hold, newGame, player, tick } from './helpers'

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
})

test('abre, começa um jogo e nada', async ({ page }) => {
  await newGame(page)
  const before = await player(page)
  await hold(page, 0.95, 0.5, 2000)
  expect((await player(page)).x).toBeGreaterThan(before.x + 1)
  await expect(page.getByText('Nível 1')).toBeVisible()
})

test('tela oculta por um minuto volta em pausa, sem avançar o jogo', async ({ page }) => {
  await newGame(page)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const before = await tick(page)
  await page.evaluate(() => {
    const now = performance.now.bind(performance)
    performance.now = () => now() + 60_000
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(400)
  await expect(page.getByRole('button', { name: 'Continuar nadando' })).toBeVisible()
  expect((await tick(page)) - before).toBeLessThanOrEqual(5)
  await page.getByRole('button', { name: 'Continuar nadando' }).click()
  await expect.poll(() => tick(page)).toBeGreaterThan(before + 5)
})

test('subir de nível salva: recarregar e continuar volta ao ninho no nível 2', async ({ page }) => {
  await newGame(page)
  await growTo(page, 2)
  await page.reload()
  await page.getByRole('button', { name: /^Continuar/ }).click()
  await expect(page.getByText('Nível 2')).toBeVisible()
  const at = await player(page)
  expect(Math.hypot(at.x + 70, at.y)).toBeLessThan(8)
})

test('novo jogo por cima de outro pede confirmação', async ({ page }) => {
  await newGame(page)
  await growTo(page, 2)
  await page.reload()
  await page.getByRole('button', { name: 'Novo jogo' }).click()
  await page.getByRole('button', { name: /Espaço 1/ }).click()
  await expect(page.getByText(/Isso apaga/)).toBeVisible()
  await page.getByRole('button', { name: 'Voltar' }).click()
  await page.getByRole('button', { name: 'Voltar' }).click()
  await expect(page.getByRole('button', { name: /^Continuar.*Nível 2/ })).toBeVisible()
})

test('salvamento corrompido: abre com aviso e não apaga', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('evolve.save.1', '{lixo'))
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('não consegui ler')
  await expect(page.getByRole('button', { name: 'Novo jogo' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('evolve.save.1'))).toBe('{lixo')
})

test('sem armazenamento dá para jogar, com aviso', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('bloqueado', 'SecurityError')
      },
    }),
  )
  await newGame(page)
  await expect(page.getByRole('status')).toContainText('não vai ficar salvo')
  await hold(page, 0.95, 0.5, 600)
  expect(await tick(page)).toBeGreaterThan(5)
})

test('opções ficam guardadas e a pausa abre com Esc', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Opções' }).click()
  await page.getByLabel('Mostrar quadros por segundo').check()
  await page.getByLabel('Modo leve').check()
  await page.reload()
  await page.getByRole('button', { name: 'Opções' }).click()
  await expect(page.getByLabel('Modo leve')).toBeChecked()
  await page.getByRole('button', { name: 'Voltar' }).click()
  await page.getByRole('button', { name: 'Novo jogo' }).click()
  await page.getByRole('button', { name: /Espaço 1/ }).click()
  await expect(page.getByText(/quadros\/s/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Continuar nadando' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Continuar nadando' })).toBeHidden()
})

test('botões têm pelo menos 44 px', async ({ page }) => {
  await newGame(page)
  const box = (await page.getByRole('button', { name: 'Pausar' }).boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
})

test('dá para usar a pausa mesmo logo depois de ser engolido', async ({ page }) => {
  await newGame(page)
  await page.evaluate(() => {
    const w = window.__evolve.world()
    w.player.alive = false
    w.respawnAt = w.tick + 100_000
  })
  await page.evaluate(() => document.querySelector('.veil')!.classList.add('on'))
  await page.keyboard.press('Escape')
  const button = page.getByRole('button', { name: 'Continuar nadando' })
  const box = (await button.boundingBox())!
  const top = await page.evaluate(
    ([x, y]) => {
      const veil = document.querySelector<HTMLElement>('.veil')!
      veil.style.pointerEvents = 'auto'
      return document.elementFromPoint(x!, y!)?.textContent
    },
    [box.x + box.width / 2, box.y + box.height / 2],
  )
  expect(top).toBe('Continuar nadando')
})
