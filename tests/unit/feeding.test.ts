import { expect, test } from 'vitest'
import type { Food, World } from '../../src/core/types'
import { IDLE, newWorld, run } from '../helpers/world'

/** Põe comida parada em relação ao jogador, que está na origem olhando para +x. */
function withFood(kind: Food['kind'], at: { x: number; y: number }, growth = 0): World {
  const w = newWorld({ growth })
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  w.foods = [{ id: 99, kind, pos: at, radius: 0.15, source: null }]
  return w
}

test('a boca come o que toca', () => {
  const w = withFood('alga', { x: 0.7, y: 0 })
  const events = run(w, 1 / 60)
  expect(events).toEqual([
    { type: 'ate', food: 'alga', dna: expect.closeTo(0.7, 5), growth: expect.closeTo(0.7, 5) },
  ])
  expect(w.foods).toEqual([])
  expect(w.state.growth).toBeCloseTo(0.7)
  expect(w.state.dnaEarned).toBeCloseTo(0.7)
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
