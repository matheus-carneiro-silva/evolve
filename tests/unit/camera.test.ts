import { expect, test } from 'vitest'
import { cameraDistance, easeZoom, viewSize } from '../../src/render/camera'

const area = (v: { w: number; h: number }) => v.w * v.h

test('em pé e deitado mostram a mesma área', () => {
  expect(area(viewSize(1, 0.5))).toBeCloseTo(area(viewSize(1, 2)))
  expect(viewSize(1, 2).w / viewSize(1, 2).h).toBeCloseTo(2)
})

test('crescer afasta a câmera na mesma proporção', () => {
  expect(viewSize(1.9208, 1).w / viewSize(0.5, 1).w).toBeCloseTo(3.8416)
})

test.each([0.3, 0.46, 1, 1.78, 2.17, 5])('proporção %f nunca mostra além de onde as criaturas nascem', (aspect) => {
  const v = viewSize(1, aspect)
  expect(Math.hypot(v.w, v.h) / 2).toBeLessThanOrEqual(16.001)
})

test('a câmera fica na altura que enquadra a área pedida', () => {
  const h = 2 * cameraDistance(1, 1) * Math.tan((21 * Math.PI) / 180)
  expect(h).toBeCloseTo(viewSize(1, 1).h)
})

test('com movimento reduzido, a câmera acompanha o tamanho bem devagar', () => {
  expect(easeZoom(1, 1.4, 0.1, false)).toBe(1.4)
  const slow = easeZoom(1, 1.4, 0.1, true)
  expect(slow).toBeGreaterThan(1)
  expect(slow).toBeLessThan(1.05)
  let z = 1
  for (let i = 0; i < 600; i++) z = easeZoom(z, 1.4, 1 / 60, true)
  expect(z).toBeCloseTo(1.4, 2)
})
