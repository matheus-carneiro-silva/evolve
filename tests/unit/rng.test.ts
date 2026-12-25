import { expect, test } from 'vitest'
import { nextFloat } from '../../src/core/rng'

const sequence = (seed: number) => {
  const rng = { state: seed }
  return Array.from({ length: 100 }, () => nextFloat(rng))
}

test('mesma semente repete a sequência e semente diferente muda', () => {
  expect(sequence(7)).toEqual(sequence(7))
  expect(sequence(7)).not.toEqual(sequence(8))
})

test('valores ficam em [0, 1) e bem espalhados, inclusive com semente 0', () => {
  const values = sequence(0)
  expect(values.every((v) => v >= 0 && v < 1)).toBe(true)
  const mean = values.reduce((a, b) => a + b) / 100
  expect(mean).toBeGreaterThan(0.35)
  expect(mean).toBeLessThan(0.65)
})
