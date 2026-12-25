import { expect, test } from '@playwright/test'
import { growTo, newGame, player, swimRight, tick } from './helpers'

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
})

test('abre, começa um jogo e nada', async ({ page }) => {
  await newGame(page)
  await swimRight(page)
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
  await swimRight(page)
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

test('salvar e sair com o armazenamento cheio avisa e não descarta o jogo', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError')
    }
  })
  await newGame(page)
  await growTo(page, 2)
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.getByRole('button', { name: 'Salvar e sair' }).click()
  await expect(page.getByText(/progresso desde o último salvamento/)).toBeVisible()
  await page.getByRole('button', { name: 'Voltar' }).click()
  await page.getByRole('button', { name: 'Continuar nadando' }).click()
  await expect(page.getByText('Nível 2')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Salvar e sair' }).click()
  await page.getByRole('button', { name: 'Sair sem salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Evolve' })).toBeVisible()
})

test('se um espaço não puder ser lido, os outros aparecem e ele pede confirmação', async ({ page }) => {
  await newGame(page)
  await growTo(page, 2)
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem
    Storage.prototype.getItem = function (key) {
      if (key.startsWith('evolve.save.2')) throw new Error('falha de leitura')
      return read.call(this, key)
    }
  })
  await page.reload()
  await expect(page.getByRole('button', { name: /^Continuar.*Nível 2/ })).toBeVisible()
  await page.getByRole('button', { name: 'Novo jogo' }).click()
  await page.getByRole('button', { name: /Espaço 2/ }).click()
  await expect(page.getByText(/Isso apaga/)).toBeVisible()
})

test('avisos durante o jogo não cobrem o botão de pausa', async ({ page }) => {
  await newGame(page)
  await growTo(page, 2)
  await page.reload()
  await page.getByRole('button', { name: /^Continuar/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).waitFor()
  await page.evaluate(() => {
    const notice = document.querySelector('.notice')!
    notice.textContent = 'aviso'
    notice.classList.add('on')
  })
  await page.waitForTimeout(400)
  const box = (await page.locator('.notice').boundingBox())!
  expect(box.y).toBeGreaterThan(page.viewportSize()!.height / 2)
})

test('dá para abrir o teste de desempenho pelas opções e voltar', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Opções' }).click()
  await page.getByRole('button', { name: 'Testar desempenho' }).click()
  await expect(page.getByTestId('medidas')).toContainText('quadros/s')
  await page.getByRole('button', { name: 'Sair do teste' }).click()
  await expect(page.getByRole('heading', { name: 'Evolve' })).toBeVisible()
})

test('botão do jato só aparece com a peça e não interrompe o nado', async ({ page }) => {
  await newGame(page)
  const button = page.getByRole('button', { name: 'Usar: Jato' })
  await expect(button).toBeHidden()
  await page.evaluate(() => {
    window.__evolve.world().stats.ability = { part: 'jato', seconds: 0.4, recharge: 4 }
  })
  await expect(button).toBeVisible()
  const box = (await button.boundingBox())!
  expect(box.width).toBeGreaterThanOrEqual(64)
  const far = await page.evaluate(
    async ([x, y]) => {
      const world = window.__evolve.world
      const canvas = document.querySelector('canvas')!
      const finger = (el: Element, id: number, clientX: number, clientY: number) =>
        el.dispatchEvent(
          new PointerEvent('pointerdown', { pointerId: id, pointerType: 'touch', clientX, clientY, bubbles: true, cancelable: true }),
        )
      finger(canvas, 1, innerWidth - 5, innerHeight / 2)
      finger(document.elementFromPoint(x!, y!)!, 2, x!, y!)
      const from = world().tick
      while (world().tick < from + 90) await new Promise(requestAnimationFrame)
      return { used: world().ability.readyAt > from, speed: world().player.vel.x }
    },
    [box.x + 36, box.y + 36],
  )
  expect(far.used).toBe(true)
  expect(far.speed).toBeGreaterThan(3)
})

test('no último nível de agora, a tela avisa que é o máximo', async ({ page }) => {
  await newGame(page)
  await expect(page.getByText('Nível 1', { exact: true })).toBeVisible()
  await page.evaluate(() => Object.assign(window.__evolve.world().state, { level: 5, growth: 600 }))
  await expect(page.getByText('Nível 5 (máx.)', { exact: true })).toBeVisible()
})
