import { expect, test } from 'vitest'
import { FixedClock } from '../../src/core/clock'

test('converte tempo de tela em passos de 1/60 s e guarda a sobra', () => {
  const clock = new FixedClock()
  expect(clock.advance(25)).toEqual({ steps: 1, alpha: expect.closeTo(0.5, 5) })
  expect(clock.advance(25)).toEqual({ steps: 2, alpha: expect.closeTo(0, 5) })
})

test('uma pausa longa dá no máximo 5 passos e o atraso é descartado', () => {
  const clock = new FixedClock()
  expect(clock.advance(10_000).steps).toBe(5)
  expect(clock.advance(0).steps).toBe(0)
})

test('tempo negativo ou inválido não anda', () => {
  const clock = new FixedClock()
  expect(clock.advance(-50).steps).toBe(0)
  expect(clock.advance(NaN).steps).toBe(0)
  expect(clock.advance(17).steps).toBe(1)
})
