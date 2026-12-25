import { expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import type { BodyPlan, Food, PartId, World } from '../../src/core/types'
import { setBuild } from '../../src/core/world'
import { EMPTY, IDLE, newWorld, run } from '../helpers/world'

/** Põe comida parada em relação ao jogador, que está na origem olhando para +x. */
function withFood(kind: Food['kind'], at: { x: number; y: number }, growth = 0): World {
  const w = newWorld({ growth })
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  w.foods = [{ id: 99, kind, pos: at, radius: 0.15 }]
  return w
}

test('a boca come o que toca', () => {
  const w = withFood('alga', { x: 0.7, y: 0 })
  const events = run(w, 1 / 60)
  expect(events).toEqual([
    { type: 'ate', food: 'alga', dna: expect.closeTo(0.35, 5), growth: expect.closeTo(0.7, 5) },
  ])
  expect(w.foods).toEqual([])
  expect(w.state.growth).toBeCloseTo(0.7)
  expect(w.state.dnaEarned).toBeCloseTo(0.35)
})

test('carne rende três vezes mais que alga', () => {
  const w = withFood('carne', { x: 0.7, y: 0 })
  run(w, 1 / 60)
  expect(w.state.growth).toBeCloseTo(2.1)
})

test('a cauda e o lado do corpo não comem', () => {
  for (const at of [{ x: -0.7, y: 0 }, { x: 0, y: 0.45 }]) {
    const w = withFood('alga', at)
    expect(run(w, 1 / 60, IDLE)).toEqual([])
    expect(w.foods).toHaveLength(1)
  }
})

test('passar de dois limiares numa mordida sobe dois níveis, em ordem', () => {
  const w = withFood('carne', { x: 0.7, y: 0 }, 149)
  w.state.level = 1
  expect(run(w, 1 / 60).filter((e) => e.type === 'levelUp')).toEqual([
    { type: 'levelUp', level: 2 },
    { type: 'levelUp', level: 3 },
  ])
  expect(w.state.level).toBe(3)
})

test('o corpo cresce aos poucos e chega ao tamanho novo em 1,5 s', () => {
  const w = withFood('carne', { x: 0.7, y: 0 }, 49)
  run(w, 0.1)
  expect(w.player.radius).toBeLessThan(0.65)
  run(w, 1.4)
  expect(w.player.radius).toBeCloseTo(0.7, 2)
})

const starter = (w: World) => {
  setBuild(w, { body: STARTER_BODY })
  return w
}
const side = (part: PartId): BodyPlan => ({
  ...STARTER_BODY,
  parts: [{ ...STARTER_BODY.parts[0]!, part, at: { on: 'edge', angle: Math.PI / 2 } }],
})

test('só com filtro: alga rende inteira e carne é ignorada', () => {
  const alga = starter(withFood('alga', { x: 0.7, y: 0 }))
  run(alga, 1 / 60)
  expect(alga.state.growth).toBeCloseTo(1)
  const meat = starter(withFood('carne', { x: 0.7, y: 0 }))
  run(meat, 1 / 60)
  expect(meat.foods).toHaveLength(1)
})

test('boca de lado come dos dois lados e não de frente', () => {
  const eats = (at: { x: number; y: number }) => {
    const w = withFood('alga', at)
    setBuild(w, { body: side('filtro') })
    run(w, 1 / 60)
    return w.foods.length === 0
  }
  expect(eats({ x: 0, y: 0.55 })).toBe(true)
  expect(eats({ x: 0, y: -0.55 })).toBe(true)
  expect(eats({ x: 0.75, y: 0 })).toBe(false)
})

test('cada boca rende o que é dela', () => {
  const w = withFood('alga', { x: 0.7, y: 0 })
  setBuild(w, { body: { ...STARTER_BODY, parts: [
    { ...STARTER_BODY.parts[0]!, part: 'tromba' },
    { ...STARTER_BODY.parts[0]!, uid: 9, at: { on: 'edge', angle: Math.PI / 2 } },
  ] } })
  run(w, 1 / 60)
  expect(w.state.growth).toBeCloseTo(0.7)
})

test('quimiotaxia traz a comida de até 3 raios, mas não através de pedra', () => {
  const taxi = (x: number, map = EMPTY) => {
    const w = newWorld({ body: STARTER_BODY, tree: ['n-mut'] }, map)
    w.spawning = false
    w.player.pos = { x: 0, y: 0 }
    w.foods.push({ id: 1, kind: 'alga', pos: { x: x * w.player.radius, y: 0 }, radius: 0.1 })
    run(w, 3)
    return w.foods[0]?.pos.x
  }
  expect(taxi(2.5)).toBeUndefined()
  expect(taxi(-2.5)).toBeUndefined()
  expect(taxi(4)).toBe(2)
  const rock = { ...EMPTY, rocks: [{ at: { x: 1, y: 0 }, radius: 0.2 }] }
  expect(taxi(2.9, rock)).toBeGreaterThan(1.2)
})

test('comida debaixo do corpo desliza até a boca, mesmo encostado numa pedra', () => {
  const w = withFood('alga', { x: -0.2, y: 0.25 })
  w.map = { ...EMPTY, rocks: [{ at: { x: 1.45, y: 0 }, radius: 1 }] }
  run(w, 0.8)
  expect(w.foods).toEqual([])
})

test('comida ao lado do corpo não vem sozinha', () => {
  const w = withFood('alga', { x: -0.2, y: 0.7 })
  run(w, 0.8)
  expect(w.foods).toHaveLength(1)
})
