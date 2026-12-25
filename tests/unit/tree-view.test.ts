import { expect, test } from 'vitest'
import { TREE } from '../../src/content/tree'
import { openingView, pan, pinch, REACH, reveal, toScreen, zoomAt } from '../../src/editor/tree-view'

const SIZES = [{ w: 390, h: 420 }, { w: 400, h: 330 }, { w: 360, h: 300 }]

test('abre no centro, com cada nó a pelo menos 44 px do vizinho', () => {
  for (const size of SIZES) {
    const v = openingView(size)
    expect(toScreen(v, { x: 0, y: 0 })).toEqual({ x: size.w / 2, y: size.h / 2 })
    expect(v.zoom).toBeGreaterThanOrEqual(44)
  }
})

test('nenhum nó fica fora do quadrado da árvore', () => {
  for (const n of Object.values(TREE)) expect(Math.max(Math.abs(n.at.x), Math.abs(n.at.y))).toBeLessThan(REACH)
})

test('arrastar para sempre não perde a árvore de vista', () => {
  for (const size of SIZES) {
    const v = pan(openingView(size), { x: 1e6, y: -1e6 }, size)
    expect(Math.abs(v.x - size.w / 2)).toBeLessThanOrEqual(REACH * v.zoom + 1)
    expect(Math.abs(v.y - size.h / 2)).toBeLessThanOrEqual(REACH * v.zoom + 1)
  }
})

test('aproximar deixa parado o ponto apontado e respeita os limites', () => {
  const size = SIZES[0]!
  const at = { x: 250, y: 200 }
  const v = openingView(size)
  const under = { x: (at.x - v.x) / v.zoom, y: (at.y - v.y) / v.zoom }
  const near = zoomAt(v, at, 1.3, size)
  expect(toScreen(near, under).x).toBeCloseTo(at.x)
  expect(toScreen(near, under).y).toBeCloseTo(at.y)
  expect(zoomAt(v, at, 100, size).zoom).toBe(72)
  const whole = zoomAt(v, at, 0.001, size)
  expect(whole.zoom * REACH * 2).toBeCloseTo(390)
})

test('dedos parados não mexem na vista; juntos, arrastam', () => {
  const size = SIZES[0]!
  const v = openingView(size)
  const two: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 100, y: 100 }, { x: 200, y: 200 }]
  expect(pinch(v, two, two, size)).toEqual(v)
  const moved = pinch(v, two, [{ x: 120, y: 90 }, { x: 220, y: 190 }], size)
  expect(moved.x).toBeCloseTo(v.x + 20)
  expect(moved.y).toBeCloseTo(v.y - 10)
  expect(moved.zoom).toBeCloseTo(v.zoom)
  expect(Number.isFinite(pinch(v, [two[0], two[0]], two, size).zoom)).toBe(true)
})

test('qualquer nó pode ser trazido para dentro da tela, em qualquer tamanho', () => {
  for (const size of SIZES)
    for (const n of Object.values(TREE)) {
      const p = toScreen(reveal(openingView(size), n.at, size), n.at)
      expect(p.x).toBeGreaterThanOrEqual(22)
      expect(p.x).toBeLessThanOrEqual(size.w - 22)
      expect(p.y).toBeGreaterThanOrEqual(22)
      expect(p.y).toBeLessThanOrEqual(size.h - 22)
    }
})
