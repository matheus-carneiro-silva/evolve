import { expect, test } from '@playwright/test'
import { newGame, player } from './helpers'

test.skip(({ isMobile }) => !isMobile, 'só faz sentido com toque')

for (const [width, height] of [[390, 780], [780, 390], [360, 640]] as const)
  test(`em ${width}×${height}, um polegar nada e o outro chama o par`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await newGame(page)
    const cdp = await page.context().newCDPSession(page)
    const send = (type: string, ...touchPoints: { x: number; y: number; id: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints })
    const rest = (await page.locator('.stick i').boundingBox())!
    const thumb = { x: rest.x + rest.width / 2, y: rest.y + rest.height / 2, id: 1 }
    expect(thumb.x).toBeLessThan(width / 2)
    const from = await player(page)
    await send('touchStart', thumb)
    await send('touchMove', { ...thumb, x: thumb.x + 50 })
    await expect(page.locator('.stick.on')).toHaveCount(1)
    await page.waitForFunction((x) => window.__evolve.world().player.pos.x > x, from.x + 1)

    const heart = (await page.getByRole('button', { name: 'Acasalar' }).boundingBox())!
    expect(Math.min(heart.width, heart.height)).toBeGreaterThanOrEqual(44)
    await send('touchStart', { ...thumb, x: thumb.x + 50 }, { x: heart.x + 36, y: heart.y + 36, id: 2 })
    await page.waitForFunction(() => window.__evolve.world().mate)
    await expect(page.locator('.stick.on')).toHaveCount(1)
    await send('touchEnd')
    await expect(page.locator('.stick.on')).toHaveCount(0)
  })

for (const [width, height] of [[390, 780], [780, 390], [360, 640]] as const)
  test(`em ${width}×${height}, controles e aviso não se sobrepõem`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await newGame(page)
    await page.evaluate(() => {
      window.__evolve.world().stats.ability = { part: 'jato', seconds: 0.4, recharge: 4 }
      const n = document.querySelector('.notice')!
      n.textContent = 'Você tem uma peça guardada. Toque no coração para chamar um par e evoluir.'
      n.classList.add('on')
    })
    await page.getByRole('button', { name: 'Usar: Jato' }).waitFor()
    await page.waitForTimeout(400)
    const boxes = await page.evaluate(() => {
      const box = (q: string, grow = 0) => {
        const r = document.querySelector(q)!.getBoundingClientRect()
        return { q, l: r.left - grow, r: r.right + grow, t: r.top - grow, b: r.bottom + grow }
      }
      return [box('.stick', 56), box('.mate'), box('.ability'), box('.pause'), box('.stats'), box('.notice')]
    })
    for (const [i, a] of boxes.entries()) {
      expect(a.l >= 0 && a.t >= 0 && a.r <= width && a.b <= height, `${a.q} dentro de ${width}×${height}`).toBe(true)
      for (const c of boxes.slice(i + 1))
        expect(a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b, `${a.q} sobre ${c.q} em ${width}×${height}`).toBe(false)
    }
  })
