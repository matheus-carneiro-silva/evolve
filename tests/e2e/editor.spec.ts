import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Item, PartId } from '../../src/core/types'
import { mate, newGame } from './helpers'

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
})

const item = (uid: number, part: PartId): Item => ({ uid, part, tier: 'comum', bonuses: [], favorite: false, keep: false })
const ITEMS = [item(1, 'nadadeira'), item(2, 'mandibula'), item(3, 'jato'), item(4, 'jato')]

/** Passivas que bastam para as peças comuns. */
const TREE = ['t-c1', 't-c2', 'm-c1', 'n-c1']

async function openEditor(page: Page, items = ITEMS, tree = TREE, dnaEarned = 200) {
  await newGame(page)
  await page.evaluate((more) => void Object.assign(window.__evolve.world().state, more), { items, tree, dnaEarned })
  await mate(page)
}
const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click()
const tray = (page: Page, name: RegExp | string) => page.locator('.ed-tray').getByRole('button', { name })
const onBody = (page: Page, name: string) => page.locator('.ed-spots').getByRole('button', { name })
const parts = (page: Page) =>
  page.evaluate(() => window.__evolve.world().state.body.parts.map(({ part, item }) => ({ part, item })))
const bar = async (page: Page, name: string) => Number(await page.getByRole('meter', { name }).getAttribute('aria-valuenow'))
const center = async (_: Page, target: ReturnType<typeof tray>) => {
  const b = (await target.first().boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
/** Ponto da tela ao lado do corpo, onde uma nadadeira encaixa. */
const beside = async (page: Page) => {
  const b = (await page.locator('.ed-stage').boundingBox())!
  return { x: b.x + b.width / 2 - 45, y: b.y + b.height / 2 - 40 }
}

test('longe do ninho, chamar um par abre o editor, e o mundo para enquanto se monta', async ({ page }) => {
  await newGame(page)
  await page.evaluate(() => {
    window.__evolve.world().player.pos = { x: -90, y: 0 }
  })
  const call = page.getByRole('button', { name: 'Acasalar' })
  await call.click()
  await expect(call).toBeDisabled()
  // Sem atalho: o par nada até aqui, dança, e só então o editor abre.
  await page.waitForFunction(() => window.__evolve.world().mate?.phase === 'danca', null, { timeout: 40_000 })
  await page.getByRole('button', { name: 'Pronto' }).waitFor({ timeout: 40_000 })
  await expect(call).toBeHidden()
  const at = await page.evaluate(() => window.__evolve.world().tick)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__evolve.world().tick)).toBe(at)
  await page.getByRole('button', { name: 'Pronto' }).click()
  await expect(call).toBeEnabled()
})

test('pausar no meio do encontro não abre o editor por cima da pausa', async ({ page }) => {
  await newGame(page)
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__evolve.world().mate)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(800)
  expect(await page.evaluate(() => window.__evolve.screen())).toBe('pausa')
  await page.getByRole('button', { name: 'Continuar nadando' }).click()
  await page.getByRole('button', { name: 'Pronto' }).waitFor({ timeout: 60_000 })
})

test('arrastar uma nadadeira até o lado melhora o giro, e sair guarda tudo', async ({ page }) => {
  await openEditor(page)
  await tab(page, 'Nado')
  const turn = await bar(page, 'Giro')
  const from = await center(page, tray(page, /Nadadeira/))
  const to = await beside(page)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, from.y - 60, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 6 })
  await page.mouse.up()
  expect(await bar(page, 'Giro')).toBeGreaterThan(turn)
  await expect(tray(page, /Nadadeira/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Pronto' }).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  expect(await parts(page)).toContainEqual({ part: 'nadadeira', item: 1 })
  await page.waitForFunction(() => localStorage.getItem('evolve.save.1')?.includes('"part":"nadadeira","at"'))
  await page.reload()
  await page.getByRole('button', { name: /^Continuar/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).waitFor()
  expect(await parts(page)).toContainEqual({ part: 'nadadeira', item: 1 })
})

test('tocar na peça, ou usar o teclado, põe no melhor lugar', async ({ page }) => {
  await openEditor(page)
  await tray(page, /Mandíbula/).click()
  await expect(onBody(page, 'Mandíbula')).not.toHaveCount(0)
  await tab(page, 'Habilidade')
  await tray(page, /Jato/).first().focus()
  await page.keyboard.press('Enter')
  await expect(onBody(page, 'Jato')).not.toHaveCount(0)
  // Só cabe uma habilidade: a nova troca de lugar com a antiga.
  await tray(page, /Jato/).first().click()
  await expect(tray(page, /Jato/)).toHaveCount(1)
  await page.getByRole('button', { name: 'Pronto' }).click()
  expect((await parts(page)).filter((p) => p.part === 'jato')).toHaveLength(1)
})

test('o cartão explica o que uma peça aberrante faz', async ({ page }) => {
  const tromba: Item = { ...item(9, 'tromba'), tier: 'aberrante', bonuses: [{ id: 'comprida', value: 0.3 }, { id: 'sifao', value: 1 }] }
  await openEditor(page, [tromba], [...TREE, 'n-c2', 'n-a1', 'm-c2'])
  await tray(page, 'Tromba comprida com sifão').click()
  await expect(page.getByText(/Carne \+70%.*Puxa a comida de perto/)).toBeVisible()
})

test('soltar fora do corpo tira a peça e a devolve para a bolsa', async ({ page }) => {
  await openEditor(page)
  await tray(page, /Mandíbula/).click()
  const from = await center(page, onBody(page, 'Mandíbula'))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, 130, { steps: 5 })
  const stage = (await page.locator('.ed-stage').boundingBox())!
  await page.mouse.move(stage.x + 8, stage.y + 8, { steps: 5 })
  await page.mouse.up()
  await expect(onBody(page, 'Mandíbula')).toHaveCount(0)
  await expect(tray(page, /Mandíbula/)).toHaveCount(1)
})

for (const how of ['pointercancel', 'blur', 'segundo dedo', 'girar a tela'])
  test(`arrasto interrompido (${how}) deixa tudo como estava`, async ({ page }) => {
    await openEditor(page)
    await tab(page, 'Nado')
    const from = await center(page, tray(page, /Nadadeira/))
    const to = await beside(page)
    const finger = (type: string, id: number, x: number, y: number) =>
      page.evaluate(
        ([type, id, x, y]) => {
          const el = document.elementFromPoint(x as number, y as number) ?? document.body
          el.dispatchEvent(
            new PointerEvent(type as string, {
              pointerId: id as number, pointerType: 'touch', clientX: x as number, clientY: y as number, bubbles: true, cancelable: true,
            }),
          )
        },
        [type, id, x, y] as const,
      )
    const turn = await bar(page, 'Giro')
    await finger('pointerdown', 7, from.x, from.y)
    await finger('pointermove', 7, from.x, from.y - 40)
    await finger('pointermove', 7, to.x, to.y + 48)
    await expect.poll(() => bar(page, 'Giro')).toBeGreaterThan(turn)
    if (how === 'pointercancel') await finger('pointercancel', 7, to.x, to.y)
    if (how === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    if (how === 'segundo dedo') await finger('pointerdown', 8, to.x + 60, to.y)
    if (how === 'girar a tela') {
      const turned = page.evaluate(() => new Promise<void>((done) => addEventListener('resize', () => done(), { once: true })))
      await page.setViewportSize({ width: 780, height: 390 })
      await turned
    }
    await finger('pointerup', 7, to.x, to.y)
    expect(await bar(page, 'Giro')).toBe(turn)
    await expect(onBody(page, 'Nadadeira')).toHaveCount(0)
    await expect(tray(page, /Nadadeira/)).toHaveCount(1)
  })

test('sem boca não sai, explica por quê, e recarregar mantém o corpo anterior', async ({ page }) => {
  await openEditor(page)
  await onBody(page, 'Filtro').first().click()
  await page.getByRole('button', { name: 'Tirar' }).click()
  await expect(page.getByRole('button', { name: 'Pronto' })).toBeDisabled()
  await expect(page.getByText(/precisa de uma boca/)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Pronto' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /^Continuar/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).waitFor()
  expect((await parts(page)).map((p) => p.part)).toEqual(['filtro', 'olho', 'cauda'])
})

test('tamanho, giro, desfazer e refazer', async ({ page }) => {
  await openEditor(page)
  await tab(page, 'Nado')
  await tray(page, /Nadadeira/).click()
  const turn = await bar(page, 'Giro')
  await page.getByRole('button', { name: 'Aumentar' }).click()
  const bigger = await bar(page, 'Giro')
  expect(bigger).toBeGreaterThan(turn)
  await page.getByRole('button', { name: 'Girar para a direita' }).click()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  expect(await bar(page, 'Giro')).toBe(turn)
  await page.getByRole('button', { name: 'Refazer' }).click()
  expect(await bar(page, 'Giro')).toBe(bigger)
})

test('a alça gira e aumenta de uma vez', async ({ page }) => {
  await openEditor(page)
  await tab(page, 'Nado')
  await tray(page, /Nadadeira/).click()
  const turn = await bar(page, 'Giro')
  const from = await center(page, page.locator('.ed-handle'))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 40, from.y - 20, { steps: 4 })
  await page.mouse.up()
  expect(await bar(page, 'Giro')).toBeGreaterThan(turn)
  await page.getByRole('button', { name: 'Pronto' }).click()
  const fin = await page.evaluate(() => window.__evolve.world().state.body.parts.find((p) => p.part === 'nadadeira')!)
  expect(fin.scale).toBeGreaterThan(1)
})

test('cor e forma do corpo', async ({ page }) => {
  await openEditor(page)
  await tab(page, 'Forma')
  const speed = await bar(page, 'Velocidade')
  await page.getByLabel('Comprimento').fill('1.3')
  expect(await bar(page, 'Velocidade')).toBeGreaterThan(speed)
  await page.getByRole('button', { name: 'Pintas' }).click()
  await page.getByRole('button', { name: /^Cor principal/ }).nth(3).click()
  await page.getByRole('button', { name: 'Pronto' }).click()
  const body = await page.evaluate(() => window.__evolve.world().state.body)
  expect(body).toMatchObject({ length: 1.3, pattern: 'pintas' })
  expect(body.color1).not.toBe('#ff8a5c')
})

for (const size of [{ width: 390, height: 780 }, { width: 780, height: 390 }, { width: 360, height: 640 }])
  test(`em ${size.width}×${size.height} todos os botões cabem e têm 44 px`, async ({ page }) => {
    await openEditor(page)
    await tray(page, /Mandíbula/).click()
    await page.setViewportSize(size)
    for (const name of ['Bocas', 'Forma']) {
      await tab(page, name)
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.editor button, .editor input')].flatMap((el) => {
          if (el.closest('.ed-tray') || !el.offsetParent) return []
          const r = el.getBoundingClientRect()
          const small = Math.min(r.width, r.height) < 43.5
          const outside = r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5
          return small || outside ? [`${el.getAttribute('aria-label') ?? el.textContent} ${JSON.stringify(r)}`] : []
        }),
      )
      expect(bad).toEqual([])
    }
    const stage = (await page.locator('.ed-stage').boundingBox())!
    expect(Math.min(stage.width, stage.height)).toBeGreaterThan(200)
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('.ed-tray button')].filter((b) => Math.min((b as HTMLElement).offsetWidth, (b as HTMLElement).offsetHeight) < 43.5).length,
    )
    expect(small).toBe(0)
  })

test('Testar nada com o corpo em edição e volta com o rascunho', async ({ page }) => {
  await openEditor(page)
  await tab(page, 'Nado')
  await tray(page, /Nadadeira/).click()
  const real = await page.evaluate(() => window.__evolve.world().tick)
  await page.getByRole('button', { name: 'Testar' }).click()
  const back = page.getByRole('button', { name: 'Voltar ao editor' })
  await expect(back).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeHidden()
  await page.waitForFunction(() => window.__evolve.world().tick > 20)
  expect((await parts(page)).map((p) => p.part)).toContain('nadadeira')
  await back.click()
  await expect(onBody(page, 'Nadadeira')).not.toHaveCount(0)
  expect(await page.evaluate(() => window.__evolve.world().tick)).toBe(real)
  expect((await parts(page)).map((p) => p.part)).not.toContain('nadadeira')
})

test('voltar: solta a peça, depois sai', async ({ page }) => {
  await openEditor(page)
  await tray(page, /Mandíbula/).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Tirar' })).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  expect((await parts(page)).map((p) => p.part)).toContain('mandibula')
})

test('dois toques rápidos em Continuar abrem um jogo só', async ({ page }) => {
  await newGame(page)
  await page.waitForFunction(() => localStorage.getItem('evolve.save.1'))
  await page.reload()
  const button = page.getByRole('button', { name: /^Continuar/ })
  await button.waitFor()
  const worlds = await button.evaluate(async (el: HTMLElement) => {
    const seen = new Set<unknown>()
    el.click()
    el.click()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 10))
      if (window.__evolve.screen() === 'jogo') seen.add(window.__evolve.world())
    }
    return seen.size
  })
  expect(worlds).toBe(1)
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
})

/** Toque de verdade, pelo navegador, e não eventos fabricados. */
async function realTouch(page: Page, points: { x: number; y: number }[]) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const [first, ...rest] = points
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first!] })
  for (const p of rest) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

for (const [dx, dy] of [[0, 9], [9, 0], [0, -9], [16, 16], [-30, 0]] as const)
  test(`toque tremido (${dx}, ${dy}) numa peça do corpo não a arranca`, async ({ page }) => {
    await openEditor(page)
    const at = await center(page, onBody(page, 'Filtro'))
    await realTouch(page, [at, { x: at.x + dx / 2, y: at.y + dy / 2 }, { x: at.x + dx, y: at.y + dy }])
    await page.waitForTimeout(200)
    await expect(onBody(page, 'Filtro')).not.toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Pronto' })).toBeEnabled()
  })

test('com o dedo, puxar a peça para longe ainda a tira', async ({ page }) => {
  await openEditor(page)
  const at = await center(page, onBody(page, 'Cauda'))
  const steps = Array.from({ length: 8 }, (_, i) => ({ x: at.x - i * 24, y: at.y }))
  await realTouch(page, steps)
  await expect(onBody(page, 'Cauda')).toHaveCount(0)
})

test('a dica do par some ao abrir o editor', async ({ page }) => {
  await newGame(page)
  await page.evaluate((list) => {
    window.__evolve.world().state.items = list
  }, ITEMS)
  await expect(page.locator('.notice.on')).toContainText('chamar um par', { timeout: 30_000 })
  await mate(page)
  await expect(page.locator('.notice.on')).toHaveCount(0, { timeout: 1000 })
})

test('desfazer com a régua mexida pela metade mostra o corpo que será salvo', async ({ page }) => {
  await openEditor(page)
  await tab(page, 'Forma')
  const speed = await bar(page, 'Velocidade')
  await page.getByRole('button', { name: 'Pintas' }).click()
  await page.getByLabel('Comprimento').evaluate((el: HTMLInputElement) => {
    el.value = '1.3'
    el.dispatchEvent(new Event('input'))
  })
  expect(await bar(page, 'Velocidade')).toBeGreaterThan(speed)
  // Os botões acompanham o corpo desenhado.
  const nose = () => page.locator('.ed-spots button').first().evaluate((el: HTMLElement) => el.style.transform)
  await page.waitForTimeout(300)
  const long = await nose()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await page.waitForTimeout(300)
  expect(await nose()).not.toBe(long)
  expect(await bar(page, 'Velocidade')).toBe(speed)
})

const mode = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click()
const dna = async (page: Page) => Number((await page.locator('.ed-dna').textContent())!.replace(/\D/g, ''))
const items = (page: Page) => page.evaluate(() => window.__evolve.world().state.items.map((i) => i.uid))

test('peça sem requisito diz o que falta e leva à árvore, sem ir para o corpo', async ({ page }) => {
  await openEditor(page, ITEMS, [])
  await tray(page, /Mandíbula.*faltam 2 de Membrana/).click()
  await expect(page.getByRole('tab', { name: 'Árvore' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Para usar: Mandíbula')).toBeVisible()
  await mode(page, 'Corpo')
  await expect(onBody(page, 'Mandíbula')).toHaveCount(0)
})

test('virar DNA soma o valor, desfazer devolve a peça, e só vale ao sair', async ({ page }) => {
  await openEditor(page)
  await mode(page, 'Bolsa')
  const before = await dna(page)
  await page.getByRole('button', { name: 'Virar DNA (+3)' }).first().click()
  expect(await dna(page)).toBe(before + 3)
  expect(await items(page)).toEqual([1, 2, 3, 4])
  await page.getByRole('button', { name: 'Desfazer' }).click()
  expect(await dna(page)).toBe(before)
  await expect(page.locator('.bag-item')).toHaveCount(4)
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Virar DNA (+3)' }).first().click()
  await page.getByRole('button', { name: 'Pronto' }).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  expect(await items(page)).toEqual([2, 3, 4])
})

test('favorita não vira DNA, e a bolsa filtra e usa a peça', async ({ page }) => {
  await openEditor(page)
  await mode(page, 'Bolsa')
  await page.getByRole('button', { name: 'Favoritar Mandíbula' }).click()
  await page.getByRole('button', { name: 'Bocas', exact: true }).click()
  await expect(page.locator('.bag-item')).toHaveCount(1)
  await expect(page.locator('.bag-item').getByRole('button', { name: /Virar DNA/ })).toHaveCount(0)
  await page.locator('.bag-item').getByRole('button', { name: 'Usar' }).click()
  await expect(onBody(page, 'Mandíbula')).not.toHaveCount(0)
})

test('bolsa vazia explica onde achar peças', async ({ page }) => {
  await openEditor(page, [])
  await mode(page, 'Bolsa')
  await expect(page.getByText(/Morda as bolhas com peças dentro/)).toBeVisible()
})

for (const size of [{ width: 390, height: 780 }, { width: 780, height: 390 }, { width: 360, height: 640 }])
  test(`bolsa e árvore em ${size.width}×${size.height}: tudo cabe e tem 44 px`, async ({ page }) => {
    await openEditor(page, ITEMS, ['t-c1'])
    await page.setViewportSize(size)
    for (const name of ['Bolsa', 'Árvore']) {
      await mode(page, name)
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.editor button')].flatMap((el) => {
          if (!el.offsetParent) return []
          const r = el.getBoundingClientRect()
          const below = !el.closest('.bag-list') && r.bottom > innerHeight + 0.5
          const small = Math.min(r.width, r.height) < 43.5
          return small || below || r.left < -0.5 || r.right > innerWidth + 0.5 ? [`${el.textContent} ${JSON.stringify(r)}`] : []
        }),
      )
      expect(bad, name).toEqual([])
    }
    const area = (await page.locator('.tree-area').boundingBox())!
    expect(Math.min(area.width, area.height)).toBeGreaterThan(200)
  })

test('as setas mexem na régua do corpo', async ({ page }) => {
  await openEditor(page)
  await tab(page, 'Forma')
  const ruler = page.getByLabel('Comprimento')
  const from = Number(await ruler.inputValue())
  await ruler.focus()
  await page.keyboard.press('ArrowRight')
  expect(Number(await page.getByLabel('Comprimento').inputValue())).toBeGreaterThan(from)
})

test('Esc no meio de um arrasto com o mouse não põe a peça, e Enter depois de arrastar funciona', async ({ page }) => {
  await openEditor(page)
  const from = await center(page, tray(page, /Mandíbula/))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 20, from.y, { steps: 3 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(onBody(page, 'Mandíbula')).toHaveCount(0)
  await tray(page, /Mandíbula/).focus()
  await page.keyboard.press('Enter')
  await expect(onBody(page, 'Mandíbula')).not.toHaveCount(0)
})

test('refazer não derrete uma peça que virou favorita', async ({ page }) => {
  await openEditor(page)
  await mode(page, 'Bolsa')
  await page.getByRole('button', { name: 'Virar DNA (+3)' }).first().click()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await page.getByRole('button', { name: 'Favoritar Nadadeira' }).click()
  await expect(page.getByRole('button', { name: 'Refazer' })).toBeDisabled()
})

test('toque duplo em Virar DNA desfaz uma peça só', async ({ page }) => {
  await openEditor(page)
  await mode(page, 'Bolsa')
  const b = (await page.getByRole('button', { name: 'Virar DNA (+3)' }).first().boundingBox())!
  await page.mouse.dblclick(b.x + 20, b.y + 20)
  await expect(page.locator('.bag-item')).toHaveCount(3)
})

test('abrir o editor já salva o que se comeu até ali', async ({ page }) => {
  await openEditor(page, ITEMS, [], 43)
  await page.waitForFunction(() => localStorage.getItem('evolve.save.1')?.includes('"dnaEarned":43'), null, { timeout: 5000 })
})
