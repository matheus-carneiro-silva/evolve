import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { expect, test } from '@playwright/test'

const numbers = async (page: import('@playwright/test').Page) => {
  const text = await page.getByTestId('medidas').innerText()
  const find = (label: string) => Number(new RegExp(`${label}\\D*([\\d.]+)`).exec(text)![1]!.replaceAll('.', ''))
  return { calls: find('Chamadas'), triangles: find('Triângulos'), creatures: find('Criaturas'), foods: find('Comidas') }
}

for (const place of ['gota', 'poca'])
  test(`${place}: a fartura cheia respeita o orçamento de desenho nos dois modos`, async ({ page }) => {
    await page.goto(`/?cena=fartura&mapa=${place}`)
    await expect(page.getByTestId('medidas')).toContainText('quadros/s')
    const pretty = await numbers(page)
    expect(pretty.creatures).toBe(60)
    expect(pretty.foods).toBe(250)
    expect(pretty.calls).toBeLessThanOrEqual(60)
    expect(pretty.triangles).toBeLessThanOrEqual(150_000)

    await page.getByRole('button', { name: 'Testar modo leve' }).click()
    await expect(page.getByTestId('medidas')).toContainText('Modo leve')
    await page.waitForTimeout(800)
    const light = await numbers(page)
    expect(light.calls).toBeLessThanOrEqual(40)
    expect(light.triangles).toBeLessThanOrEqual(70_000)
  })

test('a primeira carga cabe em 400 KB comprimidos', () => {
  const dir = 'dist-test/assets'
  const size = readdirSync(dir)
    .filter((f) => /\.(js|css|woff2)$/.test(f))
    .reduce((sum, f) => sum + gzipSync(readFileSync(`${dir}/${f}`)).length, 0)
  expect(size).toBeGreaterThan(50_000)
  expect(size).toBeLessThanOrEqual(400_000)
})
