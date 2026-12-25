import { expect, test } from 'vitest'
import { baseSpeed, canEngulf, foodYield, levelForGrowth, radiusForLevel } from '../../src/core/growth'

test('raio e velocidade seguem a tabela do techspec', () => {
  expect(radiusForLevel(1)).toBe(0.5)
  expect(radiusForLevel(5)).toBeCloseTo(1.92, 2)
  expect(baseSpeed(0.5)).toBe(5)
  expect(baseSpeed(1.9208)).toBeCloseTo(12.8, 1)
})

test('níveis sobem em 50, 150, 310 e 540, e param no 5', () => {
  expect([0, 49, 50, 150, 310, 539, 540, 9999].map((g) => levelForGrowth(g, 5))).toEqual([1, 1, 2, 3, 4, 4, 5, 5])
})

test('comida rende por inteiro a partir de 15% do raio, e pelo menos 5%', () => {
  expect(foodYield(0.075, 0.5)).toBe(1)
  expect(foodYield(0.3, 0.5)).toBe(1)
  expect(foodYield(0.15, 2)).toBeCloseTo(0.5)
  expect(foodYield(0.001, 0.5)).toBe(0.05)
})

test('só engole quem tem até 55% do próprio raio', () => {
  expect(canEngulf(1, 0.55)).toBe(true)
  expect(canEngulf(1, 0.56)).toBe(false)
  expect(canEngulf(3.6, 1.9208)).toBe(true)
})
