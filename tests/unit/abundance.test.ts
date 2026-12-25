import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { spawnTarget } from '../../src/core/spawner'
import type { World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { put } from '../helpers/creatures'
import { newWorld, run } from '../helpers/world'

const A1 = { x: 45, y: 35 }
const at = (x: number, y: number, level = 1): World => {
  const w = newWorld({ level }, GOTA)
  w.player.pos = { x, y }
  return w
}
const alga = (id: number, x: number, y: number) =>
  ({ id, kind: 'alga', pos: { x, y }, radius: 0.2, source: 'a1' }) as const

test('a fartura atrai mais gente que a água aberta', () => {
  expect(spawnTarget(at(-70, 0))).toBe(10)
  expect(spawnTarget(at(A1.x, A1.y))).toBe(18)
})

test('a multidão nunca passa de 60', () => {
  const w = at(A1.x, A1.y)
  w.map = { ...GOTA, abundances: [{ ...GOTA.abundances[0]!, crowd: 50 }] }
  expect(spawnTarget(w)).toBe(60)
})

test.each([1, 3, 5])('no nível %i a comida é de 5 a 8 vezes mais densa que em volta', (level) => {
  const w = at(A1.x, A1.y - 18, level)
  run(w, 1)
  const view = 16 * w.player.radius
  const core = Math.min(18, 1.2 * view)
  const inside = w.foods.filter((f) => f.source === 'a1')
  for (const f of inside) expect(dist(f.pos, A1)).toBeLessThanOrEqual(core)
  const dense = inside.length / (Math.PI * core ** 2)
  const open = 70 / (Math.PI * (2.6 * view) ** 2)
  expect(dense / open).toBeGreaterThan(5)
  expect(dense / open).toBeLessThan(8)
})

test('comida da fartura sai do estoque, seja quem for que coma', () => {
  const w = at(0, 0)
  w.spawning = false
  w.foods = [alga(900, 0.7, 0), alga(901, 10.2, 0)]
  put(w, 'pingo', { x: 10, y: 0 }, 0.3)
  run(w, 1 / 60)
  expect(w.foods).toEqual([])
  expect(w.abundances[0]!.stock).toBe(118)
})

test('com menos de 10% do estoque, esgota e a multidão se dispersa', () => {
  const w = at(A1.x, A1.y)
  w.spawning = false
  w.abundances[0]!.stock = 12
  run(w, 1 / 60)
  expect(w.abundances[0]!.phase).toBe('cheio')
  w.abundances[0]!.stock = 11
  run(w, 1 / 60)
  expect(w.abundances[0]!.phase).toBe('esgotado')
  expect(spawnTarget(w)).toBe(10)
})

test('só se refaz com o jogador longe por 180 s', () => {
  const near = at(A1.x, A1.y)
  near.spawning = false
  near.abundances[0]!.stock = 5
  run(near, 200)
  expect(near.abundances[0]).toMatchObject({ stock: 5, phase: 'esgotado' })

  const far = at(-70, 0)
  far.spawning = false
  far.abundances[0]!.stock = 5
  run(far, 178)
  expect(far.abundances[0]!.stock).toBe(5)
  run(far, 3)
  expect(far.abundances[0]).toMatchObject({ stock: 120, phase: 'cheio' })
})

test('fartura fica longe dos ninhos', () => {
  for (const a of GOTA.abundances)
    for (const n of GOTA.nests) expect(dist(a.at, n.at)).toBeGreaterThan(2 * (a.radius + n.radius))
})

test('presa com fome a até 3 raios vai para a fartura; saciada ou esgotada, não', () => {
  const setup = () => {
    const w = at(-70, 0)
    w.spawning = false
    const prey = put(w, 'pingo', { x: 45, y: -10 }, 0.2)
    return { w, prey }
  }
  const hungry = setup()
  hungry.prey.mind.hunger = 1
  run(hungry.w, 1)
  expect(hungry.prey.mind.state).toBe('fartura')
  run(hungry.w, 20)
  expect(dist(hungry.prey.pos, A1)).toBeLessThan(18)

  const full = setup()
  full.prey.mind.hunger = 0
  run(full.w, 1)
  expect(full.prey.mind.state).toBe('passear')

  const empty = setup()
  empty.prey.mind.hunger = 1
  empty.w.abundances[0]!.phase = 'esgotado'
  empty.w.abundances[0]!.stock = 0
  run(empty.w, 1)
  expect(empty.prey.mind.state).toBe('passear')
})

test('migalhas ficam mais juntas perto da fartura', () => {
  const w = at(A1.x - 45, A1.y, 3)
  w.foods = []
  run(w, 5)
  const loose = w.foods.filter((f) => f.source === null)
  const density = (min: number, max: number) =>
    loose.filter((f) => dist(f.pos, A1) >= min && dist(f.pos, A1) < max).length / (max ** 2 - min ** 2)
  expect(density(18, 32)).toBeGreaterThan(density(40, 54))
})
