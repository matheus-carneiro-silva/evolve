import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
import worker from '../../server/worker'
import { memoryD1 } from '../helpers/d1'
import { growTo, newGame } from './helpers'

/** O servidor de verdade, com banco em memória, no lugar da internet. */
async function connect(context: BrowserContext, env: Parameters<typeof worker.fetch>[1]) {
  const net = { down: false, delay: 0, last: 0 }
  await context.route('**/v1/**', async (route) => {
    if (net.down) return route.abort()
    await new Promise((r) => setTimeout(r, net.delay))
    const r = route.request()
    const res = await worker.fetch(new Request(r.url(), { method: r.method(), headers: r.headers(), body: r.postData() }), env)
    if (r.method() === 'PUT' && res.ok) net.last = (r.postDataJSON() as { data: { player: { dnaEarned: number } } }).data.player.dnaEarned
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() })
  })
  return net
}
const cloud = async (page: Page) => {
  await page.getByRole('button', { name: 'Opções' }).click()
  await page.getByRole('button', { name: 'Cópia na nuvem' }).click()
}

test('criar o código num aparelho, continuar em outro e escolher quando os dois mudam', async ({ browser }) => {
  test.setTimeout(180_000)
  const env = { DB: memoryD1().db, LIMIT: { limit: async () => ({ success: true }) }, ASSETS: { fetch: async () => new Response() } }
  const [one, two] = [await browser.newContext(), await browser.newContext()]
  const net = await connect(one, env)
  const other = await connect(two, env)
  const [a, b] = [await one.newPage(), await two.newPage()]

  await newGame(a)
  await growTo(a, 2)
  await a.getByRole('button', { name: 'Pausar' }).click()
  await a.getByRole('button', { name: 'Salvar e sair' }).click()
  await cloud(a)
  await a.getByRole('button', { name: 'Criar meu código' }).click()
  const code = await a.locator('p.code').innerText()
  await expect(a.getByText('Tudo guardado.')).toBeVisible()

  await b.goto('/')
  await cloud(b)
  await b.getByRole('button', { name: 'Já tenho um código' }).click()
  await b.getByLabel('Digite o código').fill('123')
  await b.getByRole('button', { name: 'Usar este código' }).click()
  await expect(b.getByText(/12 letras e números/)).toBeVisible()
  await b.getByLabel('Digite o código').fill(code.toLowerCase().replaceAll('-', ' '))
  await b.getByRole('button', { name: 'Usar este código' }).click()
  await b.getByRole('button', { name: /^Continuar.*Nível 2/ }).click()
  await b.evaluate(() => Object.assign(window.__evolve.world().state, { dnaEarned: 77 }))
  await b.getByRole('button', { name: 'Pausar' }).click()
  await b.getByRole('button', { name: 'Salvar e sair' }).click()
  await b.getByRole('button', { name: /^Continuar.*Nível 2/ }).waitFor()

  // Este aparelho joga sem internet: agora os dois mudaram.
  net.down = true
  await expect.poll(() => other.last).toBe(77)
  await a.getByRole('button', { name: 'Voltar' }).click()
  await a.getByRole('button', { name: 'Voltar' }).click()
  await a.getByRole('button', { name: /^Continuar.*Nível 2/ }).click()
  await a.getByRole('button', { name: 'Pausar' }).click()
  await a.getByRole('button', { name: 'Salvar e sair' }).click()
  await a.getByRole('button', { name: /^Continuar.*Nível 2/ }).waitFor()
  net.down = false
  // Com a internet de volta, ao reabrir o jogo, a pergunta está lá.
  await a.reload()
  await a.getByRole('heading', { name: 'Qual jogo vale no espaço 1?' }).waitFor({ timeout: 40_000 })
  await a.getByRole('button', { name: /Da nuvem/ }).click()
  await a.getByRole('button', { name: /^Continuar.*Nível 2/ }).click()
  await expect.poll(() => a.evaluate(() => window.__evolve.world().state.dnaEarned)).toBe(77)
  await a.getByRole('button', { name: 'Pausar' }).click()
  await a.getByRole('button', { name: 'Salvar e sair' }).click()

  // Quando só o outro mudou, não há pergunta: o jogo continua de onde ele parou.
  // Fechar antes de o envio terminar deixaria mudança dos dois lados.
  await cloud(a)
  await expect(a.getByText('Tudo guardado.')).toBeVisible()
  await a.close()
  await b.reload()
  await b.getByRole('button', { name: /^Continuar.*Nível 2/ }).click()
  await b.evaluate(() => Object.assign(window.__evolve.world().state, { dnaEarned: 99 }))
  await b.getByRole('button', { name: 'Pausar' }).click()
  await b.getByRole('button', { name: 'Salvar e sair' }).click()
  await b.getByRole('button', { name: /^Continuar.*Nível 2/ }).waitFor()
  await expect.poll(() => other.last).toBe(99)
  const again = await one.newPage()
  // Mesmo tocando em Continuar antes de a nuvem responder.
  net.delay = 500
  await again.goto('/')
  await again.getByRole('button', { name: /^Continuar.*Nível 2/ }).click()
  await again.waitForFunction(() => window.__evolve.screen() === 'jogo')
  expect(await again.evaluate(() => window.__evolve.world().state.dnaEarned)).toBe(99)
  await one.close()
  await two.close()
})
